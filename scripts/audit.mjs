// Opens every page of the last draft at 1440, 768, 390 and 320 pixels and looks for accessibility problems (axe), sideways scrolling,
// broken pictures, console errors and cut examples. Then it looks at the contrast on paper, and opens a page of each without JavaScript. Run "npm run draft" first.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { loadSite, output, root } from '../src/config.mjs';
import { serve } from './server.mjs';

const { name, base, demos } = await loadSite();
const folder = join( root, output );
if ( ! existsSync( folder ) ) {
	console.error( 'There is no draft. Run "npm run draft".' );
	process.exit( 1 );
}
const { address: origin } = await serve( folder );
const axe = createRequire( import.meta.url ).resolve( 'axe-core/axe.min.js' );
const browser = await chromium.launch();
let checked = 0;
let problems = 0;
const report = ( where, problem ) => {
	problems++;
	console.error( `${ where }: ${ problem }` );
};
const sitemap = await ( await fetch( origin + '/sitemap-0.xml' ) ).text();
const paths = [ ...[ ...sitemap.matchAll( /<loc>([^<]+)/g ) ].map( ( match ) => new URL( match[ 1 ] ).pathname.slice( base.length ) ), '/draft/components/' ];
for ( const width of [ 1440, 768, 390, 320 ] ) {
	const context = await browser.newContext( { viewport: { width, height: 900 }, reducedMotion: 'reduce' } );
	const page = await context.newPage();
	const errors = [];
	page.on( 'console', ( message ) => message.type() === 'error' && errors.push( message.text() ) );
	page.on( 'pageerror', ( error ) => errors.push( String( error ) ) );
	for ( const path of paths ) {
		await page.goto( origin + path );
		await page.evaluate( async () => {
			for ( let y = 0; y < document.body.scrollHeight; y += 600 ) {
				scrollTo( 0, y );
				await new Promise( ( done ) => setTimeout( done, 25 ) );
			}
		} );
		await page.waitForTimeout( 400 );
		await page.addScriptTag( { path: axe } );
		const found = await page.evaluate( async () => [
			...( document.documentElement.scrollWidth > innerWidth ? [ 'scrolls sideways' ] : [] ),
			...[ ...document.images ].filter( ( image ) => image.complete && ! image.naturalWidth ).map( ( image ) => 'broken picture ' + image.src ),
			...[ ...document.querySelectorAll( 'iframe.frame:not([data-max])' ) ].filter( ( frame ) => frame.contentDocument.querySelector( '.example' ).getBoundingClientRect().bottom - frame.clientHeight > 1 ).map( ( frame ) => 'cut example ' + frame.dataset.example ),
			...( await window.axe.run( document, { iframes: false } ) ).violations.map( ( { id, nodes } ) => `${ id } (${ nodes.length }) ${ nodes[ 0 ].target }` ),
		] );
		checked++;
		for ( const problem of [ ...found, ...errors.splice( 0 ) ] ) {
			report( `${ width } ${ path }`, problem );
		}
	}
	await context.close();
}
const paper = await ( await browser.newContext( { viewport: { width: 720, height: 1000 }, reducedMotion: 'reduce' } ) ).newPage();
await paper.emulateMedia( { media: 'print' } );
for ( const path of [ '/', '/docs/', '/draft/components/' ] ) {
	await paper.goto( origin + path );
	await paper.addScriptTag( { path: axe } );
	const { violations } = await paper.evaluate( () => window.axe.run( document, { iframes: false, runOnly: [ 'color-contrast' ] } ) );
	checked++;
	for ( const { nodes } of violations ) {
		report( `on paper ${ path }`, `text without contrast (${ nodes.length }) ${ nodes[ 0 ].target }` );
	}
}
await paper.context().close();
for ( const width of [ 1440, 390 ] ) {
	const visitor = await browser.newContext( { viewport: { width, height: 900 }, reducedMotion: 'reduce' } );
	const page = await visitor.newPage();
	for ( const { href } of demos ) {
		const say = ( problem ) => report( `${ width } ${ href }`, problem );
		page.removeAllListeners();
		page.on( 'console', ( message ) => message.type() === 'error' && say( message.text() ) );
		page.on( 'request', ( request ) => /^https?:/.test( request.url() ) && ! request.url().startsWith( origin ) && say( 'asks another server, ' + request.url() ) );
		await page.goto( origin + href );
		await page.waitForTimeout( 800 );
		if ( await page.evaluate( () => document.documentElement.scrollWidth > innerWidth ) ) {
			say( 'scrolls sideways' );
		}
		if ( ! await page.getByRole( 'link', { name: 'Back to ' + name } ).isVisible() ) {
			say( 'has no way back' );
		}
		if ( ( await visitor.cookies() ).length ) {
			say( 'sets a cookie' );
		}
		checked++;
	}
	await visitor.close();
}
for ( const width of [ 1440, 390 ] ) {
	const context = await browser.newContext( { viewport: { width, height: 900 }, javaScriptEnabled: false } );
	const page = await context.newPage();
	await page.goto( origin + '/draft/components/' );
	if ( width === 390 ) {
		await page.getByRole( 'button', { name: 'All pages' } ).click();
	}
	if ( ! await page.locator( '#docs-nav a' ).first().isVisible() ) {
		report( `${ width }`, 'has no list of pages without JavaScript' );
	}
	if ( ! await page.getByText( 'add_action' ).isVisible() ) {
		report( `${ width }`, 'hides the second tab without JavaScript' );
	}
	checked++;
	await context.close();
}
await browser.close();
console.log( `${ checked } checks, ${ problems } problems` );
process.exit( problems ? 1 : 0 );
