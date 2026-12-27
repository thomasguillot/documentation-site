// Turns the Markdown in the docs/ folder of the product into pages, and into what the search reads. The prose stays in the product.
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, posix, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { structure } from 'fumadocs-core/mdx-plugins/remark-structure';
import { loadSite, readJson, root } from '../src/config.mjs';
import { folderOf, needFiles, replacement, stamp } from '../src/files.mjs';
import { hiddenIn, readPage, renderPage, runs, searchText, searchWords } from '../src/markdown.mjs';

const site = await loadSite();
needFiles( { [ site.slug ]: [ 'docs' ] } );
const slotsIn = ( folder, address ) => ( existsSync( folder ) ? readdirSync( folder ).filter( ( file ) => file.endsWith( '.astro' ) ).map( ( file ) => [ file.replace( '.astro', '' ), address + file ] ) : [] );
const slots = new Map( [ ...slotsIn( fileURLToPath( new URL( '../src/slots', import.meta.url ) ), 'documentation-site/slots/' ), ...slotsIn( join( root, 'src/slots' ), '/src/slots/' ) ] );
/** Only this script puts a link to another site in a page: a page writes it as any other link. */
const canAsk = ( name ) => slots.has( name ) && name !== 'CrossLink';
/** How a file starts that a browser shows as a picture and nothing else. */
const PICTURES = { png: /^\x89PNG/, jpg: /^\xff\xd8\xff/, jpeg: /^\xff\xd8\xff/, gif: /^GIF8/, webp: /^RIFF.{4}WEBP/s, avif: /^.{4}ftypavi[fs]/s };
const problems = [];
const docsFolder = replacement( 'generated/docs' );
const out = docsFolder.folder;

const pages = site.docs.flatMap( ( group ) => group.pages ).filter( ( page ) => page.doc );
const folder = folderOf( site.slug );
const product = realpathSync( folder );
/** A path or a link in the repository of the product must not lead to another file of this computer. */
const isIn = ( path, parent = product ) => realpathSync( path ).startsWith( parent + sep );
/** Every file below a folder. A link to another folder is not followed. */
const filesIn = ( path, start = '' ) => readdirSync( path, { withFileTypes: true } ).flatMap( ( item ) => ( item.isDirectory() ? filesIn( join( path, item.name ), start + item.name + '/' ) : [ start + item.name ] ) );
for ( const file of filesIn( join( folder, 'docs' ) ).filter( ( name ) => name.endsWith( '.md' ) && name !== 'README.md' ) ) {
	if ( ! pages.some( ( page ) => page.doc === file ) ) {
		problems.push( `docs/${ file }: is in no sidebar. Add it to site.config.mjs` );
	}
}

/** What is wrong with the values that a page gives to a slot of this package. A slot of the site gets text, and looks after itself. */
function checkSlot( name, values ) {
	if ( name === 'Shot' && ! ( /^[\w.-]+$/.test( values.get( 'name' ) ) && values.get( 'alt' ) && values.size === 2 ) ) {
		return 'has a picture that needs a name, an alternative text, and nothing else';
	}
	if ( name === 'Changelog' && values.size ) {
		return 'gives Changelog a value, and it takes none';
	}
	if ( name === 'Frame' ) {
		const block = values.get( 'block' );
		const theme = values.get( 'theme' ) ?? site.examples?.themes[ 0 ].slug;
		if ( ! readJson( 'generated/data/blocks.json', [] ).some( ( { slug } ) => slug === block ) || ! existsSync( join( root, 'generated/public/examples', theme ?? '', ( values.get( 'example' ) ?? block ) + '.html' ) ) || ! site.examples.themes.some( ( { slug } ) => slug === theme ) || ! /^\d*$/.test( values.get( 'maxHeight' ) ?? '' ) ) {
			return `asks for an example that this site does not have, ${ [ ...values.values() ].join( ' ' ) }`;
		}
	}
}

const written = [];
for ( const page of pages ) {
	const path = resolve( folder, 'docs', page.doc );
	const file = posix.join( 'docs', page.doc );
	const say = ( text, line ) => problems.push( `${ file }${ line ? ':' + line : '' }: ${ text }` );
	if ( ! existsSync( path ) ) {
		say( 'is missing' );
		continue;
	}
	if ( ! isIn( path ) ) {
		say( 'is a link to a file outside the product' );
		continue;
	}
	// Without a page for the changelog, the site prints the one in readme.txt.
	const source = [ 'CHANGELOG.md', 'readme.txt' ].includes( file ) ? '# Changelog\n\nWhat changed in each version.\n\n<!-- site: Changelog -->\n' : readFileSync( path, 'utf8' );
	const hidden = hiddenIn( source );
	hidden.forEach( ( { problem, line } ) => say( problem, line ) );
	const read = readPage( source );
	if ( ! read ) {
		say( 'must start with a title, and then a paragraph on what the page is about', 1 );
		continue;
	}
	site.checkDoc?.( page, source, say );
	written.push( { hidden, page, path, file, say, title: read.title, description: read.description, read } );
}

const demos = new Map( site.demos.filter( ( { blueprint } ) => blueprint ).map( ( { href, blueprint } ) => [ `/${ site.repository.split( '/' ).at( -1 ) }/${ site.branch }/${ blueprint }`, href ] ) );
const about = new Map( written.map( ( { page, description } ) => [ page.href, description ] ) );
const search = [];
/** For one drawing. */
const SECONDS = 20;
const taken = new Map();
const drawings = [];
for ( const { hidden, page, path, file, say, title, description, read } of written ) {
	const here = posix.dirname( page.doc );
	const target = join( out, page.doc.replace( /^(\.\.\/)+/, '' ).replace( /\.(md|txt)$/, '.mdx' ) );
	const pictures = [];
	const said = new Set();
	const once = ( text, line ) => said.has( text + line ) || ( said.add( text + line ), say( text, line ) );

	function picture( address, alt, line ) {
		if ( /^([a-z][a-z0-9+.-]*:|\/\/)/i.test( address ) ) {
			once( `has a picture on another server, ${ address }. Put it in the repository`, line );
			return null;
		}
		const name = decode( address );
		const own = join( root, 'images', posix.basename( name ) );
		const isOwn = posix.dirname( name ).endsWith( 'images' ) && existsSync( own );
		const from = isOwn ? own : name.startsWith( '/' ) ? join( folder, name ) : resolve( dirname( path ), name );
		if ( ! name || ! existsSync( from ) || ! statSync( from ).isFile() ) {
			once( 'has a picture that does not exist, ' + address, line );
			return null;
		}
		if ( ! isIn( from, isOwn ? realpathSync( root ) : product ) ) {
			once( 'has a picture outside the product, ' + address, line );
			return null;
		}
		const type = extname( from ).toLowerCase().slice( 1 );
		const isDrawing = type === 'svg';
		if ( ! isDrawing && ! PICTURES[ type ]?.test( readFileSync( from ).subarray( 0, 16 ).toString( 'latin1' ) ) ) {
			once( `has a picture that is no PNG, JPG, GIF, WebP, AVIF or SVG, ${ address }`, line );
			return null;
		}
		// A drawing can hold a script, in more ways than a search for it finds. As a PNG it cannot, on any host.
		let copy = posix.basename( name ).replace( /[^\w.-]/g, '-' ).replace( /\.svg$/i, '.svg.png' );
		for ( let count = 2; taken.has( copy ) && taken.get( copy ) !== from; count++ ) {
			copy = copy.replace( /(-\d+)?(\.\w+)$/, `-${ count }$2` );
		}
		if ( ! taken.has( copy ) ) {
			taken.set( copy, from );
			mkdirSync( join( out, 'images' ), { recursive: true } );
			if ( isDrawing ) {
				drawings.push( new Promise( ( done ) => execFile( process.execPath, [ fileURLToPath( new URL( './drawing.mjs', import.meta.url ) ), from, join( out, 'images', copy ) ], { timeout: SECONDS * 1000, killSignal: 'SIGKILL' }, ( error ) => done( error && once( error.killed ? `has a drawing that takes longer than ${ SECONDS } seconds to convert, ${ address }` : 'has a drawing that cannot be read, ' + address, line ) ) ) ) );
			} else {
				copyFileSync( from, join( out, 'images', copy ) );
			}
		}
		if ( ! pictures.includes( copy ) ) {
			pictures.push( copy );
		}
		return { src: 'picture' + ( pictures.indexOf( copy ) + 1 ), alt: site.alt?.[ posix.basename( name ) ] ?? alt };
	}

	function link( address, line ) {
		if ( ! address || address.startsWith( '#' ) ) {
			return { href: address };
		}
		const kind = address.match( /^([a-z][a-z0-9+.-]*):/i )?.[ 1 ].toLowerCase();
		if ( kind && ! [ 'http', 'https', 'mailto', 'tel' ].includes( kind ) ) {
			once( 'has a link of a kind that a page cannot have, ' + address, line );
			return { href: '#' };
		}
		if ( kind || address.startsWith( '//' ) ) {
			const member = site.family.find( ( item ) => address === item.address || address.startsWith( item.address + '/' ) );
			return member ? { to: member.slug, path: address.slice( member.address.length ) } : { href: address };
		}
		const [ , route, hash = '' ] = address.match( /^([^#]*)(#.*)?$/ );
		if ( pages.some( ( { href } ) => href === route ) ) {
			return { href: address };
		}
		const inProduct = route.startsWith( '/' ) ? posix.normalize( decode( route ).slice( 1 ) ) : posix.join( 'docs', here, decode( route ) );
		const known = pages.find( ( item ) => posix.join( 'docs', item.doc ) === inProduct );
		if ( known?.href ) {
			return { href: known.href + hash };
		}
		if ( inProduct.startsWith( '..' ) || ! existsSync( join( folder, inProduct ) ) ) {
			once( 'links to a file that does not exist, ' + route, line );
		}
		return { href: `${ site.repository }/blob/${ site.branch }/${ inProduct }${ hash }` };
	}

	const { body, readable, used } = renderPage( read, {
		hasSlot: canAsk,
		checkSlot,
		picture,
		link,
		demo: ( address ) => demos.get( address.match( /^https:\/\/playground\.wordpress\.net\/\?blueprint-url=https:\/\/raw\.githubusercontent\.com\/[^/]+(.+)$/ )?.[ 1 ] ),
		about: ( href ) => about.get( href ) ?? '',
		isReference: file === 'docs/reference.md',
		say: once,
	} );
	const toImages = posix.relative( dirname( target ).split( sep ).join( '/' ), join( out, 'images' ).split( sep ).join( '/' ) );
	const imports = [
		...[ ...used ].map( ( name ) => `import ${ name } from '${ slots.get( name ) }';` ),
		...pictures.map( ( name, index ) => `import picture${ index + 1 } from '${ toImages.startsWith( '.' ) ? toImages : './' + toImages }/${ name }';` ),
	].join( '\n' );
	const content = `${ imports }${ imports ? '\n\n' : '' }${ body }`;
	runs( content, imports, used ).filter( ( problem ) => ! hidden.some( ( item ) => item.problem === problem ) ).forEach( ( problem ) => say( problem ) );
	const front = { title, description, path: page.href.replace( /^\/|\/$/g, '' ), source: file };
	mkdirSync( dirname( target ), { recursive: true } );
	writeFileSync( target, `---\n${ Object.entries( front ).map( ( [ key, value ] ) => key + ': ' + JSON.stringify( value ) ).join( '\n' ) }\n---\n\n${ content }` );

	const structuredData = structure( readable );
	for ( const item of [ ...structuredData.contents, ...structuredData.headings ] ) {
		item.content = searchText( item.content );
	}
	structuredData.contents.unshift( { content: 'Keywords: ' + ( page.keywords ?? '' ) } );
	search.push( { title: searchWords( title ), description: searchWords( description ), url: page.href, structuredData } );
}
await Promise.all( drawings );
if ( problems.length ) {
	docsFolder.drop();
	console.error( problems.join( '\n' ) + '\nThe pages that were here before are unchanged.' );
	process.exit( 1 );
}
docsFolder.use();
writeFileSync( join( root, 'generated/search.json' ), JSON.stringify( search, null, '\t' ) + '\n' );
console.log( written.length + ' pages' );
stamp( 'docs', [ site.slug ] );

/** A file name may have spaces and accents, which an address writes as numbers. */
function decode( text ) {
	try {
		return decodeURIComponent( text );
	} catch {
		return text;
	}
}
