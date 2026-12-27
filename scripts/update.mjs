// Takes the newest version of this package, or the one named after the command, and says what it changes for visitors.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../src/config.mjs';

const { version } = JSON.parse( readFileSync( new URL( '../package.json', import.meta.url ), 'utf8' ) );
const { dependencies = {}, devDependencies = {} } = JSON.parse( readFileSync( join( root, 'package.json' ), 'utf8' ) );
const [ , repository ] = ( dependencies[ 'documentation-site' ] ?? devDependencies[ 'documentation-site' ] ?? '' ).match( /^github:([^#]+)/ ) ?? [];
if ( ! repository ) {
	console.error( 'package.json does not take documentation-site from GitHub, so there is nothing to update.' );
	process.exit( 1 );
}
const tags = execFileSync( 'git', [ 'ls-remote', '--tags', '--refs', `https://github.com/${ repository }.git` ] ).toString().match( /(?<=refs\/tags\/)\d+\.\d+\.\d+$/gm ) ?? [];
const newest = process.argv[ 2 ] ?? tags.sort( new Intl.Collator( 'en', { numeric: true } ).compare ).at( -1 );
if ( ! newest || newest === version ) {
	console.log( `This site has the newest version, ${ version }` );
	process.exit( 0 );
}
let isInstalled = false;
const run = ( command, ...args ) => {
	const { status } = spawnSync( command, args, { stdio: 'inherit', cwd: root } );
	if ( status ) {
		if ( isInstalled ) {
			console.error( `\nThe site does not build with ${ newest }. Look at the message above, or go back with: npx site update ${ version }` );
		}
		process.exit( status );
	}
};
const old = join( root, 'dist-old' );
run( 'npx', 'site', 'build' );
rmSync( old, { recursive: true, force: true } );
cpSync( join( root, 'dist' ), old, { recursive: true } );
run( 'npm', 'install', `documentation-site@github:${ repository }#${ newest }` );
isInstalled = true;
run( 'npx', 'site', 'build' );
console.log( `\nFrom ${ version } to ${ newest }:` );
run( 'npx', 'site', 'compare', 'dist-old', 'dist' );
if ( existsSync( old ) ) {
	rmSync( old, { recursive: true } );
}
