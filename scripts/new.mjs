// Copies the example into a new folder, as a site of its own.
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [ name ] = process.argv.slice( 2 );
if ( ! name || existsSync( resolve( name ) ) ) {
	console.error( name ? `${ name } is there already` : 'Name the folder: site new my-site' );
	process.exit( 1 );
}
const folder = resolve( name );
const { version, repository, engines } = JSON.parse( readFileSync( new URL( '../package.json', import.meta.url ), 'utf8' ) );
cpSync( fileURLToPath( new URL( '../example', import.meta.url ) ), folder, { recursive: true, filter: ( path ) => ! /\/example\/(generated|dist|dist-draft|compare|\.astro)(\/|$)/.test( path ) } );
writeFileSync( join( folder, 'package.json' ), JSON.stringify( {
	name: basename( folder ),
	private: true,
	type: 'module',
	engines,
	scripts: Object.fromEntries( [ 'draft', 'dev', 'serve', 'build', 'audit', 'types', 'sources', 'docs', 'social', 'ready', 'live', 'update', 'family' ].map( ( command ) => [ command, 'site ' + command ] ) ),
	dependencies: { 'documentation-site': `${ repository }#${ version }` },
}, null, '\t' ) + '\n' );
writeFileSync( join( folder, 'tsconfig.json' ), '{ "extends": "documentation-site/tsconfig.json", "include": [ ".astro/types.d.ts", "src" ] }\n' );
writeFileSync( join( folder, '.gitignore' ), 'node_modules/\n/dist/\n/dist-draft/\n/dist-old/\n/compare/\n/generated/.new/\n/sources/\n.astro/\n.DS_Store\n' );
console.log( `Made ${ name }. Now run:\n\n  cd ${ name }\n  npm install\n  npm run draft` );
