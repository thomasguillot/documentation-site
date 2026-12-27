// Sites that know each other have the same family.json, and may share a few files: `alike` in site.config.mjs. Each site is a repository
// of its own, so this compares them with the sites in the folders beside this one. With "copy" it writes what this site has to them.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root } from '../src/config.mjs';

const configOf = async ( folder ) => ( await import( pathToFileURL( join( folder, 'site.config.mjs' ) ).href ) ).default;
const isCopy = process.argv.includes( 'copy' );
const { alike = [] } = await configOf( root );
const members = JSON.parse( readFileSync( join( root, 'family.json' ), 'utf8' ) ).map( ( { slug } ) => slug );
const seen = [];
let different = 0;
for ( const entry of readdirSync( dirname( root ) ) ) {
	const folder = join( dirname( root ), entry );
	if ( folder === root || ! existsSync( join( folder, 'site.config.mjs' ) ) || ! existsSync( join( folder, 'family.json' ) ) ) {
		continue;
	}
	const other = await configOf( folder );
	if ( ! members.includes( other.slug ) ) {
		continue;
	}
	seen.push( other.slug );
	const shared = alike.filter( ( item ) => other.alike?.includes( item ) ).flatMap( ( item ) => ( statSync( join( root, item ) ).isDirectory() ? [ ...new Set( [ root, folder ].flatMap( ( place ) => readdirSync( join( place, item ) ) ) ) ].map( ( name ) => join( item, name ) ) : [ item ] ) );
	for ( const file of [ 'family.json', ...shared ] ) {
		const [ mine, theirs ] = [ root, folder ].map( ( place ) => ( existsSync( join( place, file ) ) ? readFileSync( join( place, file ), 'utf8' ) : '' ) );
		if ( mine === theirs ) {
			continue;
		}
		if ( isCopy ) {
			mkdirSync( dirname( join( folder, file ) ), { recursive: true } );
			writeFileSync( join( folder, file ), mine );
			console.log( `Copied ${ file } to ${ basename( folder ) }` );
		} else {
			different++;
			console.error( `${ file } is not the same in ${ basename( folder ) }` );
		}
	}
}
console.log( `Compared with ${ seen.length ? seen.join( ', ' ) : 'no site: put the repositories in one folder' }. ${ different } differences` );
process.exit( different ? 1 : 0 );
