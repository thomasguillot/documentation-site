// The docs as text, for a program that reads them: each page as Markdown, llms.txt and llms-full.txt. They are made from the built pages,
// so they say what a reader sees and nothing else, and the Markdown is written anew, so that text of a page stays text.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import rehypeParse from 'rehype-parse';
import rehypeRemark from 'rehype-remark';
import remarkGfm from 'remark-gfm';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';
import { readJson } from './config.mjs';

/** Where the Markdown of a page is: /blocks/standings/ has /blocks/standings.md. */
export const markdownOf = ( href ) => href.replace( /\/?$/, '.md' );

const writer = unified().use( remarkGfm, { tablePipeAlign: false } ).use( remarkStringify, { bullet: '-', rule: '-', fences: true } );
const reader = unified().use( rehypeRemark );
const parser = unified().use( rehypeParse );

const element = ( tagName, children, properties = {} ) => ( { type: 'element', tagName, properties, children } );
const text = ( value ) => ( { type: 'text', value } );
const textOf = ( node ) => node.value ?? ( node.type === 'comment' ? '' : ( node.children ?? [] ).map( textOf ).join( '' ) );
const hasClass = ( node, name ) => node.properties?.className?.includes( name );
const find = ( node, test ) => ( test( node ) ? node : ( node.children ?? [] ).reduce( ( found, child ) => found ?? find( child, test ), null ) );
const picture = ( alt ) => ( alt ? [ element( 'em', [ text( 'Picture: ' + alt ) ] ) ] : [] );

/** One node of a page as the nodes that the text keeps. `address` rewrites a link. */
function plain( node, address ) {
	if ( node.type !== 'element' ) {
		return node.type === 'text' ? [ node ] : [];
	}
	const { tagName, properties } = node;
	const within = () => node.children.flatMap( ( child ) => plain( child, address ) );
	// The names of the themes that a live example is shown in.
	if ( properties.dataThemePicker !== undefined ) {
		const names = node.children.filter( ( child ) => child.tagName === 'label' ).map( textOf );
		return [ element( 'p', [ text( 'Shown in: ' + names.join( ', ' ) ) ] ) ];
	}
	if ( [ 'button', 'input', 'noscript', 'script', 'style', 'svg', 'template' ].includes( tagName ) || properties.hidden || properties.ariaHidden === 'true' ) {
		return [];
	}
	if ( properties.dataMissing ) {
		return [ element( 'p', picture( textOf( { children: find( node, ( item ) => item.tagName === 'p' ).children.filter( ( item ) => item.tagName !== 'b' ) } ) ) ) ];
	}
	if ( tagName === 'img' ) {
		return picture( properties.alt );
	}
	if ( tagName === 'iframe' ) {
		return properties.title ? [ element( 'p', [ element( 'em', [ text( 'Live example: ' + properties.title ) ] ) ] ) ] : [];
	}
	if ( tagName === 'pre' ) {
		const language = properties.dataLanguage;
		return [ element( 'pre', [ element( 'code', [ text( textOf( node ) ) ], language && language !== 'plaintext' ? { className: [ 'language-' + language ] } : {} ) ] ) ];
	}
	// A callout of Fumadocs: a bar, an icon, and a box with the title and the text.
	if ( String( properties.style ?? '' ).startsWith( '--callout-color' ) ) {
		const box = node.children.findLast( ( child ) => child.tagName === 'div' );
		const [ title, ...body ] = box.children.filter( ( child ) => child.type === 'element' );
		return [ element( 'blockquote', [ element( 'p', [ element( 'strong', plain( title, address ).flatMap( ( item ) => item.children ) ) ] ), ...body.flatMap( ( child ) => plain( child, address ) ) ] ) ];
	}
	if ( node.children.some( ( child ) => child.properties?.dataCard !== undefined ) ) {
		return [ element( 'ul', node.children.filter( ( child ) => child.type === 'element' ).map( ( card ) => {
			const [ title, about ] = [ 'h3', 'p' ].map( ( name ) => textOf( find( card, ( item ) => item.tagName === name ) ?? text( '' ) ) );
			return element( 'li', [ card.properties.href ? element( 'a', [ text( title ) ], { href: address( card.properties.href ) } ) : text( title ), text( about && ': ' + about ) ] );
		} ) ) ];
	}
	if ( tagName === 'a' ) {
		// A link to a picture in full size, and the link of a heading to itself, are only what they hold.
		if ( hasClass( node, 'zoom' ) || hasClass( node, 'anchor' ) || ! properties.href ) {
			return within();
		}
		return [ element( 'a', within(), { href: address( properties.href ) } ), ...( hasClass( node, 'button' ) ? [ text( ' ' ) ] : [] ) ];
	}
	if ( hasClass( node, 'tabs__title' ) ) {
		return [ element( 'p', [ element( 'strong', within() ) ] ) ];
	}
	return [ element( tagName === 'figure' ? 'div' : tagName === 'figcaption' ? 'p' : tagName, within(), properties ) ];
}

/** The text of one built page, or null when it is no page of the docs. */
function readHtml( html, address ) {
	const tree = parser.parse( html );
	const [ title, lead, body ] = [ 'docs-title', 'docs-lead', 'text' ].map( ( name ) => find( tree, ( node ) => hasClass( node, name ) ) );
	return body && { title: textOf( title ).trim(), description: textOf( lead ).trim(), nodes: body.children.flatMap( ( child ) => plain( child, address ) ) };
}

const markdown = async ( children ) => writer.stringify( { type: 'root', children } );
const paragraph = ( ...children ) => ( { type: 'paragraph', children } );
const link = ( url, value ) => ( { type: 'link', url, children: [ text( value ) ] } );
const heading = ( depth, value ) => ( { type: 'heading', depth, children: [ text( value ) ] } );
const firstSentence = ( value ) => value.split( /(?<=[.!?])\s+(?=\p{Lu})/u )[ 0 ];

/** Writes the files into the built site. Returns their paths, from the top of the site. */
export async function writeText( site, folder ) {
	const product = readJson( 'generated/data/product.json', site.product ?? {} );
	const { version } = product;
	// The facts of the versions table and the footer, and no promise that the config does not make.
	const needs = [
		product.requires && `${ site.name } needs WordPress ${ product.requires } or later and PHP ${ product.php } or later.`,
		product.requires && product.tested && `Tested up to WordPress ${ product.tested }.`,
		site.alone,
		site.license && `License: ${ site.license }.`,
	].filter( Boolean ).join( ' ' );
	const groups = site.docs.map( ( { title, pages } ) => ( { title, pages: pages.filter( ( { href } ) => href && href !== '/' && existsSync( new URL( '.' + href + 'index.html', folder ) ) ) } ) );
	const hrefs = new Set( groups.flatMap( ( { pages } ) => pages.map( ( { href } ) => href ) ) );
	const files = [];
	const full = [];
	const lists = [];
	for ( const group of groups ) {
		const items = [];
		for ( const { href } of group.pages ) {
			const here = new URL( site.address + href );
			const address = ( to ) => {
				const url = new URL( to, here );
				const path = url.pathname.slice( site.base.length );
				if ( url.origin !== here.origin || ! url.pathname.startsWith( site.base + '/' ) ) {
					return url.href;
				}
				return hrefs.has( path ) ? site.address + markdownOf( path ) + url.hash : path === '/docs/' ? site.address + '/llms.txt' : url.href;
			};
			const page = readHtml( readFileSync( new URL( '.' + href + 'index.html', folder ), 'utf8' ), address );
			if ( ! page ) {
				continue;
			}
			const body = await reader.run( { type: 'root', children: page.nodes } );
			const about = [ version && `For ${ site.name } ${ version }. `, 'Web page: ' ].filter( Boolean ).join( '' );
			const out = await markdown( [ heading( 1, page.title ), paragraph( text( page.description ) ), paragraph( text( about ), link( here.href, here.href ) ), ...body.children ] );
			writeFileSync( new URL( '.' + markdownOf( href ), folder ), out );
			files.push( markdownOf( href ) );
			full.push( out );
			items.push( { type: 'listItem', spread: false, children: [ paragraph( link( site.address + markdownOf( href ), page.title ), text( ': ' + firstSentence( page.description ) ) ) ] } );
		}
		if ( items.length ) {
			lists.push( heading( 2, group.title ), { type: 'list', ordered: false, spread: false, children: items } );
		}
	}
	const index = [
		heading( 1, site.name ),
		{ type: 'blockquote', children: [ paragraph( text( site.tagline ) ) ] },
		...( version ? [ paragraph( text( `These pages describe version ${ version } of ${ site.name }.` ) ) ] : [] ),
		...( needs ? [ paragraph( text( needs ) ) ] : [] ),
		paragraph( text( 'Each link below is a page in Markdown. All of them in one file: ' ), link( site.address + '/llms-full.txt', 'llms-full.txt' ) ),
		...lists,
	];
	writeFileSync( new URL( 'llms.txt', folder ), await markdown( index ) );
	writeFileSync( new URL( 'llms-full.txt', folder ), full.join( '\n' ) );
	files.push( '/llms.txt', '/llms-full.txt' );
	// The web pages are what search engines show. A host takes 100 rules, so a large site gets one rule for its pages.
	const rules = files.length > 90 ? [ '/*.md', '/llms.txt', '/llms-full.txt' ] : files;
	appendFileSync( new URL( '_headers', folder ), rules.map( ( path ) => `\n${ path }\n  Content-Type: text/${ path.endsWith( '.md' ) ? 'markdown' : 'plain' }; charset=utf-8\n  X-Robots-Tag: noindex\n` ).join( '' ) );
	return files;
}
