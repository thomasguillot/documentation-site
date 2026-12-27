// Fails when a page is missing something, a link is dead, a picture is not taken, or generated/ is older than the product.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { isDraft, loadSite, output, root } from '../src/config.mjs';
import { outdated } from '../src/files.mjs';
import { findHidden } from '../src/hidden.mjs';
import { outOfSight } from '../src/markdown.mjs';

const site = await loadSite();
const dist = join( root, output );
const problems = [ ...outdated(), ...( site.check?.() ?? [] ) ];
const missing = new Set();
const files = readdirSync( dist, { recursive: true } ).map( String );
const local = isDraft ? /\/\/127\.0\.0\.1[:/"]/ : /\/\/(localhost|127\.0\.0\.1)[:/"]/;
const readIn = ( file ) => readFileSync( join( dist, file ), 'utf8' );

// A build reads the pages that are committed, which `site docs` may have written some time ago.
const inGenerated = existsSync( join( root, 'generated/docs' ) ) ? readdirSync( join( root, 'generated/docs' ), { recursive: true } ).map( String ).filter( ( name ) => name.endsWith( '.mdx' ) ).map( ( name ) => 'generated/docs/' + name ) : [];
for ( const file of [ ...inGenerated, 'generated/data/product.json' ].filter( ( name ) => existsSync( join( root, name ) ) ) ) {
	const text = readFileSync( join( root, file ), 'utf8' );
	[ ...findHidden( text ), ...( file.endsWith( '.mdx' ) ? outOfSight( text ) : [] ) ].forEach( ( { line, problem } ) => problems.push( `${ file }:${ line }: ${ problem }` ) );
}

for ( const file of files.filter( ( name ) => name.startsWith( 'examples/' ) && name.endsWith( '.html' ) ) ) {
	const html = readIn( file );
	if ( /^[\s*]*(Author|Author URI):/m.test( html ) ) {
		problems.push( file + ': names an author' );
	}
	if ( /\/\/(localhost|127\.0\.0\.1)[:/"]/.test( html ) ) {
		problems.push( file + ': has a local address' );
	}
}

const inDemo = new Set( files.filter( ( name ) => name.startsWith( 'demo/' ) ).map( ( name ) => '/' + name ) );
for ( const file of [ ...inDemo ].filter( ( name ) => /\.(html|css|js)$/.test( name ) ) ) {
	const text = readIn( file );
	const say = ( problem ) => problems.push( `${ file }: ${ problem }` );
	if ( /^[\s*]*(Author|Author URI):/m.test( text ) ) {
		say( 'names an author' );
	}
	if ( /\/\/(localhost|127\.0\.0\.1)[:/"]|\/Users\/|demo\.invalid/.test( text ) ) {
		say( 'has a local address' );
	}
	if ( ! file.endsWith( '.html' ) ) {
		continue;
	}
	if ( ! /<meta name="robots" content="noindex/.test( text ) || ! text.includes( 'About this demo' ) ) {
		say( 'can be found by search engines, or has no way back' );
	}
	if ( /<form[^>]*\saction=/.test( text ) ) {
		say( 'has a form that sends' );
	}
	for ( const [ , address ] of text.matchAll( /\s(?:href|src|poster)=["'](\/[^"'#?]*)/g ) ) {
		const route = address.slice( site.base.length );
		if ( route !== '/' && ! inDemo.has( route.endsWith( '/' ) ? route + 'index.html' : route ) ) {
			say( 'leads nowhere, ' + address );
		}
	}
	for ( const [ , list ] of text.matchAll( /\ssrcset=["']([^"']+)/g ) ) {
		list.split( /,\s+/ ).map( ( item ) => item.trim().split( ' ' )[ 0 ] ).filter( ( address ) => ! inDemo.has( address.slice( site.base.length ) ) ).forEach( ( address ) => say( 'has no picture ' + address ) );
	}
}

const lookFile = join( root, 'look.css' );
if ( existsSync( lookFile ) ) {
	const inPackage = [ 'neutral', 'site' ].map( ( name ) => readFileSync( new URL( `../src/styles/${ name }.css`, import.meta.url ), 'utf8' ) ).join( '' );
	const inSite = [ lookFile, ...( existsSync( join( root, 'src' ) ) ? readdirSync( join( root, 'src' ), { recursive: true } ).map( ( name ) => join( root, 'src', String( name ) ) ).filter( ( name ) => /\.(css|astro)$/.test( name ) ) : [] ) ].map( ( name ) => readFileSync( name, 'utf8' ) ).join( '' );
	for ( const name of new Set( [ ...readFileSync( lookFile, 'utf8' ).matchAll( /(?:^|[{;\s])(--[\w-]+)\s*:/g ) ].map( ( match ) => match[ 1 ] ) ) ) {
		if ( ! inPackage.includes( name + ':' ) && ! ( inPackage + inSite ).includes( `var(${ name }` ) ) {
			problems.push( `look.css sets ${ name }, which nothing uses` );
		}
	}
}

for ( const to of Object.values( site.moved ) ) {
	if ( ! files.includes( to.slice( 1 ) + 'index.html' ) ) {
		problems.push( 'A page redirects to one that does not exist, ' + to );
	}
}

const notOut = site.out ? site.family.filter( ( { out } ) => ! out ) : [];
const pages = files.filter( ( file ) => file.endsWith( '.html' ) && ! /^(examples|demo)\//.test( file ) );
const titles = new Set();
let links = 0;
for ( const file of pages ) {
	const html = readIn( file );
	/** The tags alone. Text can look like one, also in a description. */
	const markup = html.replace( /<script[\s\S]*?<\/script>/g, '' ).match( /<[a-z][^\s>]*(?:\s(?:"[^"]*"|'[^']*'|[^"'>])*)?>/gi ).join( '\n' );
	const say = ( text ) => problems.push( file + ': ' + text );
	if ( ( markup.match( /^<h1[\s>]/gm ) ?? [] ).length !== 1 ) {
		say( 'needs one h1' );
	}
	const title = html.match( /<title>([^<]+)/ )?.[ 1 ];
	if ( ! title || titles.has( title ) ) {
		say( 'needs a title of its own' );
	}
	titles.add( title );
	if ( ! /^<meta name="description" content="[^"]{20,}"/m.test( markup ) ) {
		say( file === 'docs/index.html' ? 'needs a longer description, which is "readers" in site.config.mjs' : 'needs a description of at least 20 letters' );
	}
	site.avoid.filter( ( word ) => html.includes( word ) ).forEach( ( word ) => say( `has "${ word }", which site.config.mjs avoids` ) );
	if ( site.out && html.includes( 'data-placeholder' ) ) {
		say( 'still has a placeholder' );
	}
	if ( /^<img(?!.*\salt[=\s>])/m.test( markup ) ) {
		say( 'has an image without alternative text' );
	}
	for ( const [ , name ] of markup.matchAll( /^<figure[^>]*\sdata-missing="([^"]+)"/gm ) ) {
		if ( isDraft ) {
			missing.add( name );
		} else {
			say( `needs a picture, images/${ name }.png` );
		}
	}
	if ( local.test( html ) ) {
		say( 'has a local address' );
	}
	for ( const [ , src ] of markup.matchAll( /^<iframe\s[^>]*?src="(\/[^"]+)"/gm ) ) {
		if ( ! existsSync( join( dist, src.slice( site.base.length ) ) ) ) {
			say( 'frames a page that does not exist, ' + src );
		}
	}
	for ( const [ , href ] of markup.matchAll( /^<a\s[^>]*?href="([^"]+)"/gm ) ) {
		if ( ! URL.canParse( href, site.address ) || /%(?![\da-f]{2})/i.test( href.split( '?' )[ 0 ] ) ) {
			say( 'has a link that cannot be read, ' + href );
			continue;
		}
		const url = new URL( href, site.address + '/' + file.replace( /index\.html$/, '' ) );
		if ( notOut.some( ( { address } ) => url.href === address || url.href.startsWith( address + '/' ) ) ) {
			say( 'leads to a site that is not out, ' + href );
		}
		const isInside = url.href.startsWith( site.address + '/' );
		if ( ! isInside && ! href.startsWith( '/' ) ) {
			continue;
		}
		links++;
		const route = decodeURIComponent( url.pathname.slice( site.base.length ) );
		const path = join( dist, extname( route ) ? route : join( route, 'index.html' ) );
		if ( ! isInside || ! existsSync( path ) ) {
			say( 'dead link ' + href );
		} else if ( url.hash && ! readFileSync( path, 'utf8' ).includes( `id="${ decodeURIComponent( url.hash.slice( 1 ) ) }"` ) ) {
			say( 'no section for ' + href );
		}
	}
}
const addresses = ( node ) => [ ...( node.type === 'link' ? [ node.url ] : [] ), ...( node.children ?? [] ).flatMap( addresses ) ];
for ( const address of files.includes( 'llms.txt' ) ? addresses( fromMarkdown( readIn( 'llms.txt' ) ) ) : [] ) {
	if ( ! address.startsWith( site.address + '/' ) || ! existsSync( join( dist, decodeURIComponent( new URL( address ).pathname.slice( site.base.length ) ) ) ) ) {
		problems.push( 'llms.txt: dead link ' + address );
	}
}
if ( ! files.includes( 'llms.txt' ) ) {
	problems.push( 'llms.txt is missing' );
}
const planned = site.docs.flatMap( ( group ) => group.pages ).filter( ( page ) => ! page.href );
if ( site.out ) {
	planned.forEach( ( page ) => problems.push( 'A page is not written, ' + page.text ) );
}

problems.forEach( ( problem ) => console.error( problem ) );
console.log( `${ pages.length } pages, ${ links } links, ${ planned.length } pages planned, ${ missing.size } pictures to take, ${ problems.length } problems` );
process.exitCode = problems.length ? 1 : 0;
