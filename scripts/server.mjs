// Serves a build the way a host does: with its headers, and with the not-found page.
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { loadSite } from '../src/config.mjs';

const { base } = await loadSite();

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.ico': 'image/x-icon' };

function headersOf( folder ) {
	const file = join( folder, '_headers' );
	const blocks = existsSync( file ) ? readFileSync( file, 'utf8' ).trim().split( /\n\n+/ ) : [];
	const rules = blocks.map( ( block ) => {
		const [ source, ...lines ] = block.split( '\n' );
		return [ new RegExp( '^' + source.split( '*' ).map( ( part ) => part.replace( /[.+?^${}()|[\]\\]/g, '\\$&' ) ).join( '.*' ) + '$' ), lines.map( ( line ) => line.trim().split( /:\s+(.*)/ ).slice( 0, 2 ) ) ];
	} );
	return ( path ) => Object.fromEntries( rules.filter( ( [ source ] ) => source.test( path ) ).flatMap( ( [ , headers ] ) => headers ) );
}

/** For this computer only. Port 0 takes a free one. Returns the address and a way to stop. */
export function serve( folder, port = 0 ) {
	const headers = headersOf( folder );
	const server = createServer( async ( request, response ) => {
		try {
			const address = normalize( decodeURIComponent( new URL( request.url, 'http://localhost' ).pathname ) );
			if ( ! address.startsWith( base + '/' ) ) {
				throw new Error( 'Outside the site' );
			}
			const path = address.slice( base.length );
			const file = join( folder, path.endsWith( '/' ) ? path + 'index.html' : path );
			const body = await readFile( file );
			response.writeHead( 200, { 'Content-Type': TYPES[ extname( file ) ] ?? 'application/octet-stream', ...headers( path ) } ).end( body );
		} catch {
			response.writeHead( 404, { 'Content-Type': TYPES[ '.html' ] } ).end( await readFile( join( folder, '404.html' ) ).catch( () => 'The site is being rebuilt.' ) );
		}
	} );
	return new Promise( ( ready, fail ) => server.once( 'error', fail ).listen( port, 'localhost', () => ready( { address: 'http://localhost:' + server.address().port + base, stop: () => server.close() } ) ) );
}
