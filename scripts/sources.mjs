// Fetches the products of site.config.mjs into sources/, which Git ignores, and notes their commits. Names after the command limit it.
// For a version that is not there, MY_PRODUCT_FROM takes another repository or a folder, and MY_PRODUCT_REF a branch or tag.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { loadSite, readJson, root } from '../src/config.mjs';

const { sources } = await loadSite();
const only = process.argv.slice( 2 );
const unknown = only.filter( ( name ) => ! sources[ name ]?.repository );
if ( unknown.length ) {
	throw new Error( `There is no repository for ${ unknown.join( ', ' ) } in site.config.mjs. Nothing was changed.` );
}
const versions = readJson( 'generated/data/sources.json', {} );
const run = ( command, args, cwd ) => execFileSync( command, args, { cwd, stdio: [ 'ignore', 'pipe', 'inherit' ] } ).toString().trim();

for ( const [ name, { repository, ref, build = [] } ] of Object.entries( sources ).filter( ( [ key, { repository } ] ) => repository && ( ! only.length || only.includes( key ) ) ) ) {
	const variable = name.toUpperCase().replaceAll( '-', '_' );
	const folder = mkdtempSync( join( tmpdir(), 'source-' ) );
	try {
		const from = process.env[ variable + '_FROM' ] ?? repository;
		const wanted = process.env[ variable + '_REF' ] ?? ref;
		run( 'git', [ '-c', 'advice.detachedHead=false', 'clone', '--quiet', '--depth=1', ...( wanted ? [ '--branch=' + wanted ] : [] ), existsSync( from ) ? 'file://' + resolve( from ) : from, folder ] );
		versions[ name ] = run( 'git', [ 'log', '-1', '--format=%h %cs' ], folder );
		rmSync( join( folder, '.git' ), { recursive: true } );
		build.forEach( ( command ) => run( 'sh', [ '-c', command ], folder ) );
		rmSync( join( folder, 'node_modules' ), { recursive: true, force: true } );
		const target = join( root, 'sources', name );
		rmSync( target, { recursive: true, force: true } );
		cpSync( folder, target, { recursive: true, verbatimSymlinks: true } );
		mkdirSync( join( root, 'generated/data' ), { recursive: true } );
		writeFileSync( join( root, 'generated/data/sources.json' ), JSON.stringify( versions, null, '\t' ) + '\n' );
		console.log( name, versions[ name ] );
	} catch {
		console.error( `${ name } was not fetched${ process.env[ variable + '_REF' ] ?? ref ? ' at ' + ( process.env[ variable + '_REF' ] ?? ref ) : '' } from ${ process.env[ variable + '_FROM' ] ?? repository }. The copy that was here before is unchanged. Look at "sources" in site.config.mjs.` );
		process.exitCode = 1;
	} finally {
		rmSync( folder, { recursive: true, force: true } );
	}
}
