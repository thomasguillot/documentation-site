// Measures every example in the width it has beside its text at 1440 pixels, for generated/data/heights.json. The page keeps room for the
// tallest theme, so that nothing moves when somebody switches.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';
import { loadSite, root } from '../src/config.mjs';

const { examples: { themes } } = await loadSite();
const files = join( root, 'generated/public' );
const types = { '.html': 'text/html', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const browser = await chromium.launch();
const page = await browser.newPage( { viewport: { width: 731, height: 800 } } );
await page.route( 'http://examples.test/**', ( route ) => {
	const path = join( files, decodeURIComponent( new URL( route.request().url() ).pathname ) );
	return existsSync( path ) ? route.fulfill( { body: readFileSync( path ), contentType: types[ extname( path ) ] } ) : route.abort();
} );
const heights = {};
for ( const slug of readdirSync( join( root, 'examples' ) ).filter( ( file ) => file.endsWith( '.html' ) ).map( ( file ) => file.replace( '.html', '' ) ) ) {
	const found = [];
	for ( const theme of themes ) {
		await page.goto( `http://examples.test/examples/${ theme.slug }/${ slug }.html` );
		await page.evaluate( () => document.fonts.ready );
		found.push( await page.evaluate( () => Math.ceil( document.querySelector( '.example' ).getBoundingClientRect().height ) ) );
	}
	heights[ slug ] = { first: found[ 0 ], tallest: Math.max( ...found ) };
	console.log( slug, found.join( ' ' ) );
}
await browser.close();
writeFileSync( join( root, 'generated/data/heights.json' ), JSON.stringify( heights, null, '\t' ) + '\n' );
