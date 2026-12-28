// Checks what a build promises about the world outside, before it is published: downloads, blueprints, sources on GitHub, the other sites
// of the family, and the addresses that the published site has today. Run "npm run build" first.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadSite, root } from '../src/config.mjs';
import { fingerprint, passFile } from '../src/files.mjs';

const { address, base, out, moved, family } = await loadSite();
const dist = join( root, 'dist' );
const passed = existsSync( passFile ) && readFileSync( passFile, 'utf8' );
if ( passed !== fingerprint() || ! existsSync( dist ) ) {
	console.error( ( passed ? 'The build is older than the source.' : 'There is no build that passed its checks.' ) + ' Run "npm run build" and read its last line.' );
	process.exit( 1 );
}

const get = ( url ) => fetch( url, { signal: AbortSignal.timeout( 30000 ) } ).then( async ( response ) => ( { status: response.status, body: family.some( ( member ) => url.startsWith( member.address ) ) ? await response.text() : void response.body?.cancel() } ), () => ( { status: 0 } ) );
const problems = [];
if ( ! out ) {
	problems.push( 'The site is not marked as out in family.json' );
}
const outside = new Map();
for ( const file of readdirSync( dist, { recursive: true } ).map( String ).filter( ( name ) => name.endsWith( '.html' ) && ! name.startsWith( 'examples/' ) ) ) {
	for ( const [ , href ] of readFileSync( join( dist, file ), 'utf8' ).matchAll( /<a\s[^>]*?href="(https?:[^"]+)"/g ) ) {
		const url = new URL( href.replaceAll( '&amp;', '&' ) );
		if ( ! url.href.startsWith( address + '/' ) ) {
			const { hash } = url;
			url.hash = '';
			const blueprint = url.searchParams.get( 'blueprint-url' );
			for ( const item of [ url.href, ...( blueprint ? [ blueprint ] : [] ) ] ) {
				outside.set( item, { file, hashes: new Set( [ ...( outside.get( item )?.hashes ?? [] ), ...( hash ? [ hash.slice( 1 ) ] : [] ) ] ) } );
			}
		}
	}
}
const queue = [ ...outside ];
await Promise.all( Array.from( { length: 6 }, async () => {
	for ( let next = queue.shift(); next; next = queue.shift() ) {
		const [ url, { file, hashes } ] = next;
		let answer = await get( url );
		answer = answer.status ? answer : await get( url );
		if ( answer.status !== 200 ) {
			problems.push( `${ url } answers ${ answer.status || 'nothing' }, on ${ file }` );
		} else if ( answer.body ) {
			[ ...hashes ].filter( ( id ) => ! answer.body.includes( `id="${ decodeURIComponent( id ) }"` ) ).forEach( ( id ) => problems.push( `${ url } has no section #${ id }, on ${ file }` ) );
		}
	}
} ) );
const live = await fetch( address + '/sitemap-0.xml' ).then( ( response ) => ( response.ok ? response.text() : '' ), () => '' );
for ( const [ , page ] of live.matchAll( /<loc>([^<]+)/g ) ) {
	const pathname = new URL( page ).pathname.slice( base.length );
	if ( ! existsSync( join( dist, pathname, 'index.html' ) ) && ! moved[ pathname ] ) {
		problems.push( `${ pathname } is on the published site and not in this build. Add it to "moved" in site.config.mjs` );
	}
}
problems.forEach( ( problem ) => console.error( problem ) );
console.log( `${ outside.size } addresses outside, ${ problems.length } problems` );
process.exit( problems.length ? 1 : 0 );
