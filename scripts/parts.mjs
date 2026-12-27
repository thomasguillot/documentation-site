// Takes real parts of a WordPress theme from its patterns, as site.config.mjs lists them in `parts`: markup and styles for the top of the
// home page, and pictures of patterns. Run "npm run generate" after it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { loadSite, root } from '../src/config.mjs';
import { folderOf, needFiles, stamp } from '../src/files.mjs';
import { close, finish, open, origin, visit } from './playground.mjs';

const { slug, parts: { values, stage, pictures } } = await loadSite();
needFiles( { [ slug ]: [ 'style.css', 'patterns' ] } );
const failed = [];

/** Runs in the browser. Leaves the parts alone on the page, and returns their markup and the styles the page had. */
async function extract( selectors ) {
	const parts = selectors.map( ( selector ) => document.querySelector( selector ) );
	if ( parts.includes( null ) ) {
		throw new Error( 'There is no part for ' + selectors[ parts.indexOf( null ) ] );
	}
	const css = await Promise.all( [ ...document.styleSheets ].map( ( { ownerNode, href } ) => ( href ? fetch( href ).then( ( response ) => response.text() ) : ownerNode.textContent ) ) );
	document.body.replaceChildren( ...parts );
	for ( const link of document.body.querySelectorAll( 'a[href="#"]' ) ) {
		// A sample leads nowhere, so it is not a link. It still goes down when it is pressed.
		const span = document.createElement( 'span' );
		span.className = link.className;
		span.append( ...link.childNodes );
		link.replaceWith( span );
	}
	document.body.querySelectorAll( '[tabindex]' ).forEach( ( element ) => element.removeAttribute( 'tabindex' ) );
	return { html: parts.map( ( part ) => part.outerHTML.replace( />\s+</g, '><' ) ), css };
}

/** Runs in the browser. Says which selectors apply to what is on the page. */
const matching = ( selectors ) => selectors.filter( ( selector ) => {
	try {
		return document.querySelector( selector.replace( /::[\w-]+(\([^)]*\))?/g, '' ).replace( /:(hover|active|focus-visible|focus|visited|user-invalid)/g, '' ).replace( /:(not|where)\(\s*\)/g, '' ) || '*' ) !== null;
	} catch {
		return false;
	}
} );

/** The rules that apply to the parts, for a shadow root. The page has the values of the theme already, and changes them when a visitor tries a style. */
async function stylesFor( page, sheets ) {
	const css = postcss.parse( sheets.join( '\n' ) );
	const selectors = new Set();
	css.walkRules( ( rule ) => rule.selectors.forEach( ( selector ) => selectors.add( selector ) ) );
	const used = new Set( await page.evaluate( matching, [ ...selectors ] ) );
	css.walkComments( ( comment ) => comment.remove() );
	css.walkAtRules( /^(?!media$|supports$)/, ( rule ) => {
		rule.remove();
	} );
	css.walkRules( ( rule ) => {
		rule.selectors = rule.selectors.filter( ( selector ) => used.has( selector ) ).map( ( selector ) => selector.replace( /(^|[\s,(>])(html|body)(?![\w-])/g, '$1:host' ).replaceAll( ':root', ':host' ) );
		rule.walkDecls( /^--/, ( { prop, value, parent } ) => {
			if ( /^--wp--(preset|custom)/.test( prop ) || ( values && prop.startsWith( values ) && ! value.includes( 'url(' ) && parent.selector === ':host' ) ) {
				parent.nodes.find( ( node ) => node.prop === prop && node.value === value ).remove();
			}
		} );
		if ( ! rule.selector || ! rule.nodes.length ) {
			rule.remove();
		}
	} );
	css.walkAtRules( ( rule ) => {
		if ( ! rule.nodes?.length ) {
			rule.remove();
		}
	} );
	return css.nodes.map( ( node ) => node.toString().replace( /\s+/g, ' ' ).trim() );
}

await open( [ { step: 'activateTheme', themeFolderName: slug } ], [ [ folderOf( slug ), 'themes/' + slug ], [ fileURLToPath( new URL( './part.php', import.meta.url ) ), 'mu-plugins/part.php' ] ] );
await visit( 1280, 900, 1, async ( page, context ) => {
	await context.clearCookies();
	const parts = [];
	const rules = new Set();
	for ( const { pattern, select } of stage ) {
		await page.goto( `${ origin }/?part=${ pattern }` );
		const found = await page.evaluate( extract, select );
		parts.push( ...found.html );
		( await stylesFor( page, found.css ) ).forEach( ( rule ) => rules.add( rule ) );
	}
	writeFileSync( join( root, 'generated/parts.json' ), JSON.stringify( { parts, css: [ ...rules ].join( '\n' ) }, null, '\t' ) + '\n' );
	console.log( parts.length, 'parts,', Math.round( [ ...rules ].join( '' ).length / 1024 ), 'KB of styles' );
} );
await visit( 980, 735, 1.5, async ( page, context ) => {
	await context.clearCookies();
	mkdirSync( join( root, 'images' ), { recursive: true } );
	for ( const { pattern } of pictures ) {
		try {
			await page.goto( `${ origin }/?part=${ pattern }` );
			// Every picture has the same shape. A low pattern sits in its middle, and a high one runs off the bottom.
			await page.addStyleTag( { content: 'body{min-height:100vh;display:grid;grid-template-columns:minmax(0,1fr);align-content:safe center;box-sizing:border-box;padding:24px!important}main{padding:0!important}main>*{margin-block:0!important}' } );
			await page.evaluate( () => document.fonts.ready );
			await page.screenshot( { path: join( root, 'images', `part-${ pattern }.jpg` ), quality: 90, type: 'jpeg' } );
		} catch ( error ) {
			failed.push( pattern + ': ' + error.message.split( '\n' )[ 0 ] );
		}
	}
} );
await close();
stamp( 'parts', [ slug ] );
finish( failed );
