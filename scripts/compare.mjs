// Says what differs for a visitor between two builds: site compare <old folder> <new folder>. It opens every page of both on a phone and
// on a desktop, and compares the text, the links, the metadata and the picture of the page. compare/ gets a summary, and the two pictures
// of each page that looks different. The names of hashed files do not count.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { root } from '../src/config.mjs';
import { serve } from './server.mjs';

const folders = process.argv.slice( 2, 4 ).map( ( folder ) => resolve( root, folder ) );
if ( folders.length < 2 || ! folders.every( existsSync ) ) {
	console.error( 'Name two folders with a build: site compare old new' );
	process.exit( 1 );
}
const out = join( root, 'compare' );
rmSync( out, { recursive: true, force: true } );
mkdirSync( out, { recursive: true } );
const WIDTHS = [ 390, 1440 ];
const findings = [];
/** A hashed file goes by its content, because its name says nothing. */
const plain = ( text, folder ) => text.replace( /\/_astro\/[^"'\s)]+/g, ( path ) => ( existsSync( folder + path ) ? '/_astro/' + createHash( 'sha256' ).update( readFileSync( folder + path ) ).digest( 'hex' ).slice( 0, 12 ) : path ) );
const filesIn = ( folder ) => readdirSync( folder, { recursive: true, withFileTypes: true } ).filter( ( item ) => item.isFile() ).map( ( item ) => join( item.parentPath, item.name ).slice( folder.length + 1 ) ).sort();
const lists = folders.map( ( folder ) => filesIn( folder ).filter( ( file ) => ! file.startsWith( '_astro/' ) ) );
const both = lists[ 0 ].filter( ( file ) => lists[ 1 ].includes( file ) );
lists[ 0 ].filter( ( file ) => ! both.includes( file ) ).forEach( ( file ) => findings.push( `${ file } is gone` ) );
lists[ 1 ].filter( ( file ) => ! both.includes( file ) ).forEach( ( file ) => findings.push( `${ file } is new` ) );
const isPage = ( file ) => file.endsWith( '.html' ) && ! /^(demo|examples)\//.test( file );
for ( const file of both.filter( ( item ) => ! isPage( item ) ) ) {
	const [ before, after ] = folders.map( ( folder ) => readFileSync( join( folder, file ) ) );
	if ( ! before.equals( after ) ) {
		findings.push( `${ file } has other content` );
	}
}

/** Runs in the browser. What a page says, apart from how it looks. */
const read = () => {
	const clean = ( text ) => text.replace( /\s+/g, ' ' ).trim();
	const all = ( selector, map ) => [ ...document.querySelectorAll( selector ) ].map( map );
	const copy = document.body.cloneNode( true );
	copy.querySelectorAll( 'script, style, template' ).forEach( ( node ) => node.remove() );
	return {
		title: [ document.title ],
		metadata: [ document.documentElement.lang, ...all( 'meta', ( node ) => node.outerHTML ), ...all( 'link:not([rel="stylesheet"]):not([rel="modulepreload"])', ( node ) => node.outerHTML ) ],
		text: clean( copy.innerHTML.replace( /<[^>]+>/g, '\n' ).replace( /&nbsp;/g, ' ' ) ).split( /(?<=[.!?]) / ),
		links: all( 'a, button, iframe', ( node ) => `${ clean( node.getAttribute( 'aria-label' ) ?? node.title ?? '' ) } ${ clean( node.textContent ) } ${ node.getAttribute( 'href' ) ?? node.getAttribute( 'src' ) ?? '' }` ),
		pictures: all( 'img, svg', ( node ) => `${ node.getAttribute( 'alt' ) } ${ node.getAttribute( 'width' ) } ${ node.getAttribute( 'height' ) }` ),
		headings: all( 'h1, h2, h3, h4', ( node ) => `${ node.tagName } ${ node.id } ${ clean( node.textContent ) }` ),
	};
};
const settle = async ( page ) => {
	await page.evaluate( async () => {
		document.querySelectorAll( '[loading="lazy"]' ).forEach( ( node ) => ( node.loading = 'eager' ) );
		for ( let y = 0; y < document.body.scrollHeight; y += 700 ) {
			scrollTo( 0, y );
			await new Promise( ( done ) => setTimeout( done, 15 ) );
		}
		scrollTo( 0, 0 );
		await document.fonts.ready;
		await Promise.all( [ ...document.images ].map( ( image ) => image.decode().catch( () => {} ) ) );
	} );
	await page.waitForTimeout( 350 );
	await page.evaluate( () => document.fonts.ready );
};

/** How two pictures of a page differ: the pixels, and where they start. */
async function difference( shots ) {
	const [ a, b ] = await Promise.all( shots.map( ( shot ) => sharp( shot ).removeAlpha().raw().toBuffer( { resolveWithObject: true } ) ) );
	if ( a.info.height !== b.info.height ) {
		return `${ a.info.height } and ${ b.info.height } pixels high`;
	}
	let changed = 0;
	let top = Infinity;
	for ( let at = 0; at < a.data.length; at += 3 ) {
		if ( Math.max( Math.abs( a.data[ at ] - b.data[ at ] ), Math.abs( a.data[ at + 1 ] - b.data[ at + 1 ] ), Math.abs( a.data[ at + 2 ] - b.data[ at + 2 ] ) ) > 6 ) {
			changed++;
			top = Math.min( top, Math.floor( at / 3 / a.info.width ) );
		}
	}
	return changed ? `${ changed } pixels, from ${ top } down` : '';
}

const servers = await Promise.all( folders.map( ( folder ) => serve( folder ) ) );
const browser = await chromium.launch();
const queue = both.filter( isPage );
const total = queue.length;
let looks = 0;
await Promise.all( Array.from( { length: 4 }, async () => {
	const contexts = await Promise.all( WIDTHS.flatMap( ( width ) => servers.map( () => browser.newContext( { viewport: { width, height: 900 }, reducedMotion: 'reduce' } ) ) ) );
	const pages = await Promise.all( contexts.map( ( context ) => context.newPage() ) );
	for ( let file = queue.shift(); file; file = queue.shift() ) {
		const path = '/' + ( file === '404.html' ? file : file.replace( /index\.html$/, '' ) );
		for ( const [ index, width ] of WIDTHS.entries() ) {
			const pair = [ pages[ index * 2 ], pages[ index * 2 + 1 ] ];
			await Promise.all( pair.map( async ( page, side ) => {
				await page.goto( servers[ side ].address + path );
				await settle( page );
			} ) );
			if ( ! index ) {
				const [ before, after ] = await Promise.all( pair.map( ( page ) => page.evaluate( read ) ) );
				for ( const [ kind, list ] of Object.entries( before ) ) {
					const [ old, now ] = [ list, after[ kind ] ].map( ( items, side ) => items.map( ( item ) => plain( item, folders[ side ] ) ) );
					const lost = old.filter( ( item ) => ! now.includes( item ) );
					const added = now.filter( ( item ) => ! old.includes( item ) );
					if ( lost.length || added.length || old.join() !== now.join() ) {
						findings.push( `${ path } has other ${ kind }${ lost.length ? ', without: ' + lost.slice( 0, 3 ).join( ' | ' ).slice( 0, 300 ) : '' }${ added.length ? ', with: ' + added.slice( 0, 3 ).join( ' | ' ).slice( 0, 300 ) : '' }` );
					}
				}
			}
			const shoot = () => Promise.all( pair.map( ( page ) => page.screenshot( { fullPage: true } ) ) );
			let shots = await shoot();
			let found = await difference( shots );
			// A typeface or a picture can arrive late. Only what stays different counts.
			for ( let more = 0; found && more < 3; more++ ) {
				await pair[ 0 ].waitForTimeout( 700 );
				await Promise.all( pair.map( settle ) );
				shots = await shoot();
				found = await difference( shots );
			}
			looks++;
			if ( found ) {
				const name = `${ file.replace( /\/?index\.html$/, '' ).replaceAll( '/', '-' ) || 'home' }-${ width }`;
				shots.forEach( ( shot, side ) => writeFileSync( join( out, `${ name }-${ side ? 'new' : 'old' }.png` ), shot ) );
				findings.push( `${ path } looks different at ${ width } pixels: ${ found }` );
			}
		}
	}
	await Promise.all( contexts.map( ( context ) => context.close() ) );
} ) );
await browser.close();
servers.forEach( ( { stop } ) => stop() );
const summary = findings.length ? `${ findings.length } differences on ${ total } pages:\n\n${ findings.sort().map( ( item ) => '- ' + item ).join( '\n' ) }` : `No difference for visitors on ${ total } pages, each looked at ${ looks / total } times.`;
writeFileSync( join( out, 'summary.md' ), summary + '\n' );
console.log( summary );
process.exit( 0 );
