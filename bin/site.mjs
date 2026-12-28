#!/usr/bin/env node
// The one command of the package: site <command>. Run it in the folder of a site.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const COMMANDS = {
	new: 'Makes a new site in a folder: site new my-site',
	draft: 'Builds and checks a draft, and serves it',
	dev: 'Shows the draft while you write: a page reloads after every change',
	serve: 'Serves the last draft',
	build: 'Builds and checks what gets published, into dist/',
	audit: 'Opens every page of the last draft: accessibility, broken pictures, sideways scrolling',
	types: 'Checks the TypeScript',
	ready: 'Before publishing: requests every address outside the site, and compares the build with the published site',
	live: 'After publishing: opens the site as a new visitor, and looks for cookies, other servers and missing headers',
	sources: 'Fetches the products from their repositories into sources/',
	docs: 'Turns the docs of the product into pages',
	parts: 'Takes live parts and pictures of patterns from a WordPress theme',
	examples: 'Renders blocks of a WordPress plugin in themes',
	social: 'Draws images/social.png from social.mjs',
	family: 'Compares family.json, and the files that sites share, with the sites in the folders beside this one',
	compare: 'Compares two builds, page by page: site compare old new',
	update: 'Takes the newest version of this package, and says what it changes for visitors',
};
const [ command, ...names ] = process.argv.slice( 2 );
if ( command === 'demos' ) {
	console.error( 'There are no static demos any more. A demo opens in WordPress Playground: take "demos" out of the scripts in package.json.' );
	process.exit( 1 );
}
if ( ! COMMANDS[ command ] ) {
	console.log( 'site <command>\n\n' + Object.entries( COMMANDS ).map( ( [ name, text ] ) => `  ${ name.padEnd( 10 ) }${ text }` ).join( '\n' ) );
	process.exit( command ? 1 : 0 );
}
if ( command !== 'new' ) {
	if ( ! existsSync( 'site.config.mjs' ) ) {
		console.error( 'There is no site.config.mjs here. Run this in the folder of a site, or make one: site new my-site' );
		process.exit( 1 );
	}
	try {
		await ( await import( '../src/config.mjs' ) ).loadSite();
	} catch ( error ) {
		console.error( 'site.config.mjs: ' + error.message );
		process.exit( 1 );
	}
}
const run = ( script, env = {} ) => spawnSync( process.execPath, [ fileURLToPath( new URL( `../scripts/${ script }.mjs`, import.meta.url ) ), ...names ], { stdio: 'inherit', env: { ...process.env, ...env } } ).status ?? 1;
if ( command === 'draft' ) {
	process.exit( run( 'build', { DRAFT: '1' } ) || run( 'serve', { DRAFT: '1' } ) );
}
if ( command === 'examples' ) {
	process.exit( run( 'examples' ) || run( 'measure' ) );
}
process.exit( run( command, [ 'dev', 'serve', 'audit', 'social' ].includes( command ) ? { DRAFT: '1' } : {} ) );
