// What the scripts of a site need before they write anything, and how they replace what they wrote before.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { loadSite, readJson, root } from './config.mjs';

const { sources } = await loadSite();

/** The folder of a product: the one in site.config.mjs, or a copy that "site sources" makes. */
export const folderOf = ( name ) => join( root, sources[ name ]?.folder ?? 'sources/' + name );

/** Stops before anything is written when a product or a file of it is not there. */
export function needFiles( files ) {
	const missing = Object.entries( files ).flatMap( ( [ name, paths ] ) => paths.map( ( path ) => join( folderOf( name ), path ) ) ).filter( ( path ) => ! existsSync( path ) );
	if ( missing.length ) {
		console.error( 'Nothing was changed. These are missing:\n' + missing.join( '\n' ) + '\nFetch the products with "npm run sources".' );
		process.exit( 1 );
	}
}

/** An empty folder for what replaces another one. The old one stays until `use` is called. */
export function replacement( path ) {
	const target = join( root, path );
	const folder = join( root, 'generated/.new', path.replaceAll( '/', '-' ) );
	rmSync( folder, { recursive: true, force: true } );
	mkdirSync( folder, { recursive: true } );
	return {
		folder,
		use() {
			if ( ! existsSync( folder ) ) {
				throw new Error( folder + ' is gone. The old files are unchanged.' );
			}
			rmSync( target, { recursive: true, force: true } );
			mkdirSync( dirname( target ), { recursive: true } );
			renameSync( folder, target );
		},
		drop: () => rmSync( folder, { recursive: true, force: true } ),
	};
}

/** Collects what a script writes into generated/, so that nothing is written until everything has been read. */
export function collect() {
	const results = new Map();
	return {
		save: ( path, data ) => results.set( path, typeof data === 'string' || data instanceof Uint8Array ? data : JSON.stringify( data, null, '\t' ) + '\n' ),
		/** Copies a typeface with its license, and returns the address of the file. */
		saveFont( file, license, family ) {
			results.set( 'public/fonts/' + basename( file ), readFileSync( file ) );
			results.set( `public/fonts/${ family }-OFL.txt`, readFileSync( license ) );
			return '/fonts/' + basename( file );
		},
		/** Replaces the styles and typefaces, and notes the commits of the products. */
		write( names ) {
			for ( const folder of [ 'styles', 'public/fonts' ] ) {
				rmSync( join( root, 'generated', folder ), { recursive: true, force: true } );
			}
			for ( const [ path, data ] of results ) {
				mkdirSync( dirname( join( root, 'generated', path ) ), { recursive: true } );
				writeFileSync( join( root, 'generated', path ), data );
			}
			stamp( 'generate', names );
		},
	};
}

const RECORD = 'generated/data/made-from.json';
/** Notes which commit of each product a part of generated/ was made from. */
export function stamp( part, names ) {
	const versions = readJson( 'generated/data/sources.json', {} );
	const made = readJson( RECORD, {} );
	made[ part ] = { ...made[ part ], ...Object.fromEntries( names.filter( ( name ) => versions[ name ] ).map( ( name ) => [ name, versions[ name ] ] ) ) };
	mkdirSync( join( root, 'generated/data' ), { recursive: true } );
	writeFileSync( join( root, RECORD ), JSON.stringify( made, null, '\t' ) + '\n' );
}

/** The parts of generated/ that are older than the products they show. */
export function outdated() {
	const versions = readJson( 'generated/data/sources.json', {} );
	return Object.entries( readJson( RECORD, {} ) ).filter( ( [ command ] ) => command !== 'demos' ).flatMap( ( [ command, made ] ) => Object.entries( made ).filter( ( [ name, version ] ) => version !== versions[ name ] ).map( ( [ name, version ] ) => `generated/ shows ${ name } ${ version }, and the source is ${ versions[ name ] }: run "npm run ${ command }"` ) );
}

/** What a build is made from, as one value. A build that carries another one is older than the source. */
export function fingerprint() {
	const hash = createHash( 'sha256' );
	const skipped = /^(node_modules|dist|dist-draft|dist-old|compare|sources|scripts)$|^\./;
	const visit = ( folder ) => readdirSync( folder, { withFileTypes: true } ).filter( ( { name } ) => folder !== root ? name !== '.DS_Store' : ! skipped.test( name ) ).sort( ( a, b ) => ( a.name < b.name ? -1 : 1 ) ).forEach( ( item ) => {
		const path = join( folder, item.name );
		if ( item.isDirectory() ) {
			visit( path );
		} else {
			hash.update( path.slice( root.length ) + '\0' ).update( readFileSync( path ) );
		}
	} );
	visit( root );
	return hash.digest( 'hex' );
}
/** Where a build that passed its checks says what it was made from. */
export const passFile = join( root, 'node_modules/.documentation-site/passed' );

/** The people that the headers of the products name. Visitors do not need them, also not in the source of a page. */
export const authors = ( names ) => [ ...new Set( names.flatMap( ( name ) => [ 'style.css', name + '.php' ].map( ( file ) => join( folderOf( name ), file ) ).filter( existsSync ).flatMap( ( file ) => [ ...readFileSync( file, 'utf8' ).matchAll( /^[\s*]*Author:\s*(.+)$/gm ) ].map( ( match ) => match[ 1 ].trim() ) ) ) ) ];
export const withoutHeaders = ( text ) => text.replace( /\/\*(?:(?!\*\/)[\s\S])*?\b(?:Theme|Plugin) Name:[\s\S]*?\*\/\s*/g, '' );
