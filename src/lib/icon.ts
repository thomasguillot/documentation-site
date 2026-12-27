import sharp from 'sharp';
import { mark, site } from './site';

const { color, path } = site.icon ?? { color: '#1f1f1f', path: 'M9 6h14v4H13v5h8v4h-8v8H9z' };
const svg = mark || `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="${ color }" d="M0 0h32v32H0z"/><path fill="#fff" d="${ path }"/></svg>`;

export const svgIcon = () => new Response( svg, { headers: { 'Content-Type': 'image/svg+xml' } } );

/** An ICO file that holds one 32 pixel PNG, for what asks for /favicon.ico. */
export async function icoIcon() {
	const png = await sharp( Buffer.from( svg ), { density: 288 } ).resize( 32, 32 ).png().toBuffer();
	const head = Buffer.from( [ 0, 0, 1, 0, 1, 0, 32, 32, 0, 0, 1, 0, 32, 0, 0, 0, 0, 0, 22, 0, 0, 0 ] );
	head.writeUInt32LE( png.length, 14 );
	return new Response( new Uint8Array( Buffer.concat( [ head, png ] ) ), { headers: { 'Content-Type': 'image/x-icon' } } );
}
