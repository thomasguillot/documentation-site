// Opens the published site as a new visitor, and fails when it sets a cookie, asks another server for something, runs a script of the
// host, lacks the security headers, or hides from search engines.
import { chromium } from 'playwright-core';
import { loadSite } from '../src/config.mjs';

const { address, demos } = await loadSite();
const browser = await chromium.launch();
const problems = new Set();
const context = await browser.newContext();
const page = await context.newPage();
page.on( 'request', ( request ) => {
	const url = new URL( request.url() );
	if ( url.protocol.startsWith( 'http' ) && url.origin !== new URL( address ).origin ) {
		problems.add( 'It asks another server, ' + url.origin );
	} else if ( /^\/_*(spacefast|vercel|netlify)\//.test( url.pathname ) || url.pathname.startsWith( '/cdn-cgi/' ) ) {
		problems.add( 'It runs something of the host, ' + url.pathname );
	}
} );
for ( const path of [ '/', '/docs/', ...demos.map( ( { href } ) => href ) ] ) {
	const response = await page.goto( address + path ).catch( () => null );
	if ( ! response?.ok() ) {
		problems.add( `${ path } answers ${ response?.status() ?? 'nothing' }` );
		continue;
	}
	const headers = response.headers();
	if ( ! headers[ 'content-security-policy' ]?.includes( "frame-ancestors 'self'" ) ) {
		problems.add( path + ' has no security headers' );
	}
	if ( headers[ 'x-robots-tag' ]?.includes( 'noindex' ) && path === '/' ) {
		problems.add( 'It tells search engines to stay away' );
	}
	await page.evaluate( () => scrollTo( 0, document.body.scrollHeight ) );
	await page.waitForTimeout( 4000 );
}
// One page of the text for programs: it is there, and search engines are asked to leave it.
const index = await context.request.get( address + '/llms.txt' ).catch( () => null );
const first = index?.ok() && ( await index.text() ).match( /\]\((\S+?\.md)\)/ )?.[ 1 ];
const text = first && await context.request.get( first ).catch( () => null );
if ( ! text?.ok() ) {
	problems.add( first ? first + ' does not answer' : '/llms.txt does not answer, or names no page' );
} else if ( ! text.headers()[ 'x-robots-tag' ]?.includes( 'noindex' ) ) {
	problems.add( first + ' can be found by search engines' );
}
( await context.cookies() ).forEach( ( { name } ) => problems.add( 'It sets a cookie, ' + name ) );
await browser.close();
problems.forEach( ( problem ) => console.error( problem ) );
console.log( `${ problems.size } problems on ${ address }` );
process.exit( problems.size ? 1 : 0 );
