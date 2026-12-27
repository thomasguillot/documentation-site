import sharp from 'sharp';
import { favicon, mark, markDark, site } from './site';

const { color, path } = site.icon ?? { color: '#1f1f1f', path: 'M9 6h14v4H13v5h8v4h-8v8H9z' };
const svg = favicon.svg || mark || `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="${ color }" d="M0 0h32v32H0z"/><path fill="#fff" d="${ path }"/></svg>`;

const drawing = ( text: string ) => new Response( text, { headers: { 'Content-Type': 'image/svg+xml' } } );
const file = ( base64: string, type: string ) => new Response( new Uint8Array( Buffer.from( base64, 'base64' ) ), { headers: { 'Content-Type': type } } );

export const svgIcon = () => drawing( svg );
export const markIcon = () => drawing( mark );
export const darkMarkIcon = () => drawing( markDark );
export const touchIcon = () => file( favicon.touch, 'image/png' );

const SIZES = [ 16, 32, 48 ];

/** An ICO file for what asks for /favicon.ico, with a PNG for each size, so that a browser does not have to scale one. */
export async function icoIcon() {
	if ( favicon.ico ) {
		return file( favicon.ico, 'image/x-icon' );
	}
	const pictures = await Promise.all( SIZES.map( ( size ) => sharp( Buffer.from( svg ), { density: 576 } ).resize( size, size ).png().toBuffer() ) );
	const head = Buffer.alloc( 6 + 16 * SIZES.length );
	head.writeUInt16LE( 1, 2 );
	head.writeUInt16LE( SIZES.length, 4 );
	let start = head.length;
	SIZES.forEach( ( size, index ) => {
		const at = 6 + 16 * index;
		head.set( [ size, size, 0, 0, 1, 0, 32, 0 ], at );
		head.writeUInt32LE( pictures[ index ].length, at + 8 );
		head.writeUInt32LE( start, at + 12 );
		start += pictures[ index ].length;
	} );
	return new Response( new Uint8Array( Buffer.concat( [ head, ...pictures ] ) ), { headers: { 'Content-Type': 'image/x-icon' } } );
}
