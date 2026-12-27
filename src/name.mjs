// The large name in the footer, in the design of the site in the current folder.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { root } from './config.mjs';
import { measureName } from './letters.mjs';

const inPackage = ( path ) => fileURLToPath( new URL( path, import.meta.url ) );
const ofSite = ( path, instead ) => ( existsSync( join( root, path ) ) ? join( root, path ) : inPackage( instead ) );
/** The two stylesheets with the design: what the scripts of a site write, and what somebody changes by hand. */
export const lookFile = () => ofSite( 'generated/styles/look.css', './styles/neutral.css' );
export const ownFile = () => ofSite( 'look.css', './styles/empty.css' );

/** The name of a site in its own design. */
export const nameOf = ( site ) => measureName( site.name, [ lookFile(), ownFile() ].map( ( file ) => readFileSync( file, 'utf8' ) ).join( '\n' ), ( address ) => join( root, 'generated/public', address ) );

/** Stops a command with one sentence when the name cannot be measured, before Astro shows an error of its own. */
export const needName = ( site ) => nameOf( site ).catch( ( { message } ) => {
	console.error( message );
	process.exit( 1 );
} );
