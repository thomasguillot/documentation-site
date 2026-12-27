// Draws images/social.png, 1200 by 630 pixels, in the design of the site. social.mjs of the site exports `html`, and may export
// `arrange`, which runs in the browser with the home page still there and returns nodes to put in place of elements with data-put.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { output, root } from '../src/config.mjs';
import { serve } from './server.mjs';

const { html, arrange } = await import( pathToFileURL( join( root, 'social.mjs' ) ).href );
const { address } = await serve( join( root, output ) );
const browser = await chromium.launch();
const page = await browser.newPage( { viewport: { width: 1200, height: 630 } } );
await page.goto( address + '/' );
const nodes = await page.evaluateHandle( arrange ?? ( () => ( {} ) ) );
await page.evaluate( ( [ markup, found ] ) => {
	const filters = document.querySelector( 'svg.duotones' );
	document.body.innerHTML = markup;
	for ( const [ name, node ] of Object.entries( found ) ) {
		document.querySelector( `[data-put="${ name }"]` ).replaceWith( node );
	}
	if ( filters ) {
		document.body.prepend( filters );
	}
}, [ html, nodes ] );
await page.evaluate( () => document.fonts.ready );
await page.waitForTimeout( 900 );
await page.screenshot( { path: join( root, 'images/social.png' ) } );
await browser.close();
process.exit( 0 );
