// Makes the static demos of a WordPress theme. The theme brings demo/seed.php, which fills a site, and demo/export-static.py, which saves
// one as files. This starts each demo site, saves it, and fits the copy into its folder under /demo/. Needs Python 3.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import sharp from 'sharp';
import { loadSite, root } from '../src/config.mjs';
import { authors, folderOf, needFiles, replacement, stamp, withoutHeaders } from '../src/files.mjs';
import { close, finish, open, origin } from './playground.mjs';

const { slug, name, demos } = await loadSite();
needFiles( { [ slug ]: [ 'style.css', 'demo/seed.php', 'demo/export-static.py' ] } );

// The export takes the address of a site, not of a folder in one. This stands in for it, and becomes the folder afterwards.
const STAND_IN = 'demo.invalid';
// WordPress saves every picture in five sizes. Three are enough here: the widest, 1024 pixels, and the small one.
const WIDEST = 1400;
const DROPPED = /-(768|1536|2048)x\d+\.\w+$/;
const TEXT = [ '.html', '.css', '.js', '.json', '.svg', '.txt' ];
const filesIn = ( folder ) => readdirSync( folder, { recursive: true } ).map( String ).filter( ( file ) => statSync( join( folder, file ) ).isFile() );

/** The way back. It has a shadow root and no color of the theme, so nothing of the theme reaches it, and it does not pass for a part of it. */
const wayBack = ( note = '' ) => `<aside aria-label="About this demo"><template shadowrootmode="open"><style>:host{all:initial;position:fixed;inset:auto 12px 12px auto;z-index:99999}a{align-items:center;margin-inline-start:auto;width:max-content;background:#1e1e1e;border:1px solid #8c8c8c;border-radius:4px;color:#fff;display:flex;font:13px/1.2 system-ui,sans-serif;min-height:32px;padding:0 10px;text-decoration:none}a:hover{text-decoration:underline}a:focus-visible{outline:3px solid #fff;outline-offset:0;box-shadow:0 0 0 6px #1e1e1e}@media print{:host{display:none}}p{background:#1e1e1e;border-radius:4px;color:#fff;font:13px/1.4 system-ui,sans-serif;margin:0 0 6px auto;max-width:15rem;padding:8px 10px}</style>${ note && `<p>${ note }</p>` }<a href="/">Demo. Back to ${ name }</a></template></aside>`;
// A search opens the sample page of results. Nothing that a visitor types is sent.
const quietForms = ( prefix ) => `<script>addEventListener('submit',(event)=>{event.preventDefault();if(event.target.getAttribute('role')==='search')location.assign('${ prefix }/search/')},true)</script>`;

async function fit( folder, prefix ) {
	for ( const file of [ 'robots.txt', '404.html' ] ) {
		rmSync( join( folder, file ) );
	}
	const renamed = [];
	const icons = new Set( [ ...readFileSync( join( folder, 'index.html' ), 'utf8' ).matchAll( /<link rel="(?:icon|apple-touch-icon)"[^>]*href="[^"]*?(\/wp-content[^"]+)/g ) ].map( ( match ) => match[ 1 ] ) );
	for ( const file of filesIn( folder ).filter( ( name ) => /uploads\/.*\.(jpe?g|png|webp)$/.test( name ) && ! icons.has( '/' + name ) ) ) {
		if ( DROPPED.test( file ) ) {
			rmSync( join( folder, file ) );
			continue;
		}
		const to = file.replace( /\.\w+$/, '.avif' );
		writeFileSync( join( folder, to ), await sharp( join( folder, file ) ).resize( { width: WIDEST, withoutEnlargement: true } ).avif( { quality: 52 } ).toBuffer() );
		rmSync( join( folder, file ) );
		renamed.push( [ '/' + file, '/' + to ] );
	}
	const people = authors( [ slug ] );
	for ( const file of filesIn( folder ).filter( ( name ) => TEXT.includes( extname( name ) ) ) ) {
		let text = withoutHeaders( readFileSync( join( folder, file ), 'utf8' ) );
		if ( file.endsWith( '.html' ) ) {
			text = text
				.replace( /<link rel=['"]dns-prefetch['"][^>]*>\n?/g, '' )
				.replace( /\s(href|src|poster|srcset)=(["'])\/(?!\/)/g, ( match, name, quote ) => ` ${ name }=${ quote }${ prefix }/` )
				.replaceAll( `"http://${ STAND_IN }"`, `"${ prefix }/"` );
		}
		text = text
			.replaceAll( 'http://' + STAND_IN, prefix )
			.replaceAll( 'http:\\/\\/' + STAND_IN, prefix.replaceAll( '/', '\\/' ) )
			.replaceAll( 'http%3A%2F%2F' + STAND_IN, encodeURIComponent( prefix ) );
		if ( file.endsWith( '.html' ) ) {
			text = text
				.replace( /<form\b[^>]*>/g, ( tag ) => tag.replace( /\saction="[^"]*"/, '' ) )
				.replace( /\ssrcset="([^"]*)"/g, ( match, list ) => ` srcset="${ list.split( /,\s+/ ).filter( ( item ) => ! DROPPED.test( item.split( ' ' )[ 0 ] ) ).map( ( item ) => item.replace( / (\d+)w$/, ( size, width ) => ` ${ Math.min( width, WIDEST ) }w` ) ).join( ', ' ) }"` )
				// First on the page, so that a keyboard reaches it at once.
				.replace( /<body\b[^>]*>/, ( tag ) => tag + wayBack( file === 'search/index.html' ? 'This is a copy without WordPress, so every search opens this page.' : '' ) )
				.replace( '</body>', () => quietForms( prefix ) + '</body>' );
		}
		for ( const [ from, to ] of renamed ) {
			text = text.replaceAll( from, to ).replaceAll( from.replaceAll( '/', '\\/' ), to.replaceAll( '/', '\\/' ) );
		}
		if ( file.endsWith( '.html' ) ) {
			// Every page repeats the same styles. In a file of their own, a visitor loads them once.
			text = text.replace( /<style([^>]*)>((?:(?!<\/style)[\s\S]){1000,})<\/style>/g, ( match, attributes, css ) => {
				const name = `wp-content/styles/${ createHash( 'sha256' ).update( css ).digest( 'hex' ).slice( 0, 16 ) }.css`;
				mkdirSync( join( folder, 'wp-content/styles' ), { recursive: true } );
				writeFileSync( join( folder, name ), css );
				return `<link rel="stylesheet"${ attributes } href="${ prefix }/${ name }">`;
			} );
		}
		for ( const left of [ STAND_IN, new URL( origin ).hostname, ...people ] ) {
			if ( text.includes( left ) ) {
				throw new Error( `${ file } still has "${ left }"` );
			}
		}
		writeFileSync( join( folder, file ), text );
	}
}

const output = replacement( 'generated/demo' );
for ( const { href, seed, search } of demos ) {
	const prefix = href.replace( /\/$/, '' );
	const target = join( output.folder, prefix.replace( /^\/demo\/?/, '' ) );
	const copy = join( root, 'generated/.new/copy' );
	rmSync( copy, { recursive: true, force: true } );
	await open( [
		// WordPress asks a server of its own for emoji.
		{ step: 'writeFile', path: '/wordpress/wp-content/mu-plugins/no-emoji.php', data: "<?php remove_action( 'wp_head', 'print_emoji_detection_script', 7 ); remove_action( 'wp_print_styles', 'print_emoji_styles' );" },
		{ step: 'activateTheme', themeFolderName: slug },
		{ step: 'installPlugin', pluginData: { resource: 'wordpress.org/plugins', slug: 'simple-local-avatars' }, options: { activate: true } },
		{ step: 'wp-cli', command: `wp eval-file /wordpress/wp-content/themes/${ slug }/demo/seed.php ${ seed ?? '' }`.trim() },
	], [ [ folderOf( slug ), 'themes/' + slug ] ], { login: false } );
	execFileSync( 'python3', [ join( folderOf( slug ), 'demo/export-static.py' ), origin, 'http://' + STAND_IN, copy, ...( search ? [ '--search', search ] : [] ) ], { stdio: [ 'ignore', 'ignore', 'inherit' ] } );
	await close();
	await fit( copy, prefix );
	mkdirSync( target, { recursive: true } );
	for ( const file of readdirSync( copy ) ) {
		renameSync( join( copy, file ), join( target, file ) );
	}
	const files = filesIn( target );
	console.log( `${ href }: ${ files.filter( ( file ) => file.endsWith( '.html' ) ).length } pages, ${ files.length } files, ${ ( files.reduce( ( sum, file ) => sum + statSync( join( target, file ) ).size, 0 ) / 1048576 ).toFixed( 1 ) } MB` );
}
output.use();
stamp( 'demos', [ slug ] );
rmSync( join( root, 'generated/.new' ), { recursive: true, force: true } );
finish( [] );
