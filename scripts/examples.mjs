// Renders every file in examples/ as a static page in each theme that site.config.mjs lists in `examples`. The files hold block markup of
// the plugin. An examples/setup.php can prepare the site for them. Themes that are not in `sources` come from WordPress.org.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSite, root } from '../src/config.mjs';
import { authors, folderOf, needFiles, replacement, stamp, withoutHeaders } from '../src/files.mjs';
import { close, open, origin } from './playground.mjs';

const { examples: { plugin, themes, styles = '' }, sources } = await loadSite();
const own = themes.map( ( { slug } ) => slug ).filter( ( slug ) => sources[ slug ] );
needFiles( { [ plugin ]: [ plugin + '.php' ], ...Object.fromEntries( own.map( ( slug ) => [ slug, [ 'style.css' ] ] ) ) } );
const { folder: out, use } = replacement( 'generated/public/examples' );
const people = authors( [ plugin, ...own ] );
const names = readdirSync( join( root, 'examples' ) ).filter( ( file ) => file.endsWith( '.html' ) ).map( ( file ) => basename( file, '.html' ) );
const blocks = JSON.parse( readFileSync( join( root, 'generated/data/blocks.json' ), 'utf8' ) );
const blockOf = ( name ) => blocks.map( ( { slug } ) => slug ).filter( ( slug ) => name === slug || name.startsWith( slug + '-' ) ).sort( ( a, b ) => b.length - a.length )[ 0 ];

await open( themes.filter( ( { slug } ) => ! sources[ slug ] ).map( ( { slug } ) => ( { step: 'installTheme', themeData: { resource: 'wordpress.org/themes', slug }, options: { activate: false } } ) ), [
	[ folderOf( plugin ), 'plugins/' + plugin ],
	...own.map( ( slug ) => [ folderOf( slug ), 'themes/' + slug ] ),
	[ join( root, 'examples' ), 'examples' ],
	[ fileURLToPath( new URL( './example.php', import.meta.url ) ), 'mu-plugins/example.php' ],
	...( existsSync( join( root, 'examples/setup.php' ) ) ? [ [ join( root, 'examples/setup.php' ), 'mu-plugins/setup.php' ] ] : [] ),
], { login: false } );

const saved = new Map();
async function asset( url ) {
	const clean = new URL( url, origin );
	const path = clean.pathname.replace( /^\/wp-(content|includes)\//, '' );
	if ( ! saved.has( path ) ) {
		// The site may serve this typeface already. A second address would load it twice.
		const shared = 'fonts/' + basename( path );
		if ( path.includes( '/assets/fonts/' ) && existsSync( join( root, 'generated/public', shared ) ) ) {
			saved.set( path, '/' + shared );
			return saved.get( path );
		}
		const response = await fetch( clean );
		if ( ! response.ok ) {
			throw new Error( `${ response.status } for ${ clean }` );
		}
		const target = join( out, 'assets', path );
		mkdirSync( dirname( target ), { recursive: true } );
		writeFileSync( target, Buffer.from( await response.arrayBuffer() ) );
		saved.set( path, '/examples/assets/' + path );
	}
	return saved.get( path );
}

async function rewrite( text, base, pattern ) {
	const found = new Set( [ ...text.matchAll( pattern ) ].map( ( match ) => match[ 1 ] ) );
	for ( const url of found ) {
		if ( ! url.startsWith( 'data:' ) && ! url.startsWith( '#' ) ) {
			text = text.replaceAll( url, await asset( new URL( url, base ).href ) );
		}
	}
	return text;
}

async function render( name, theme ) {
	const response = await fetch( `${ origin }/?example=${ name }&theme=${ theme }&plugin=${ plugin }` );
	let html = await response.text();
	if ( ! response.ok || ! html.includes( `wp-block-${ plugin }-${ blockOf( name ) }` ) ) {
		throw new Error( `${ name } did not render in ${ theme } (${ response.status })` );
	}
	html = html.replace( /<script[\s\S]*?<\/script>/g, '' ).replace( /<link(?![^>]*rel=['"]stylesheet)[^>]*>/g, '' );
	for ( const [ tag, href ] of html.matchAll( /<link[^>]*href=['"]([^'"]+)['"][^>]*>/g ) ) {
		const url = new URL( href.replaceAll( '&#038;', '&' ).replaceAll( '&amp;', '&' ), origin );
		const css = await rewrite( withoutHeaders( await ( await fetch( url ) ).text() ), url, /url\(['"]?([^'")]+)['"]?\)/g );
		html = html.replace( tag, () => `<style>${ css }</style>` );
	}
	html = await rewrite( html, origin, /url\(['"]?([^'")]+)['"]?\)/g );
	html = await rewrite( html, origin, /<img[^>]*src=['"]([^'"]+)['"]/g );
	const frame = `<style>html,body{min-height:0}body .wp-site-blocks{min-height:0!important;display:block;padding:0}.example{box-sizing:border-box;padding:clamp(1rem,4vw,2.5rem);max-width:none;margin:0!important}.example>*{margin:0 auto!important;max-width:60rem}${ styles }</style>`;
	const page = withoutHeaders( html ).replaceAll( origin, '' ).replace( '</head>', () => frame + '</head>' );
	const person = people.find( ( item ) => page.includes( item ) );
	if ( person ) {
		throw new Error( `The example ${ name } in ${ theme } names an author, ${ person }` );
	}
	mkdirSync( join( out, theme ), { recursive: true } );
	writeFileSync( join( out, theme, name + '.html' ), page );
}

for ( const { slug } of themes ) {
	for ( const name of names ) {
		await render( name, slug );
	}
}
await close();
use();
stamp( 'examples', [ plugin, ...own ] );
console.log( `${ names.length } examples in ${ themes.length } themes, ${ saved.size } assets` );
process.exit( 0 );
