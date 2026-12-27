// How much room the name of the site takes in its typeface, for the large name in the footer. It is worked out when the site is built,
// so the box of the name has its size before the typeface is there, and nothing moves when it arrives.
import { existsSync, readFileSync } from 'node:fs';
import { create } from 'fontkitten';
import { decompress } from 'wawoff2';

/** Widths of the letters of Arial, in thousandths, for a typeface that has no file. */
const PLAIN = { default: 556, ' ': 278, I: 278, J: 500, M: 833, W: 944, f: 278, i: 222, j: 222, l: 222, m: 833, r: 333, t: 278, w: 722, k: 500, s: 500, v: 500, x: 500, y: 500, z: 500, c: 500, A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, K: 667, L: 556, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, X: 667, Y: 667, Z: 611 };

/** The custom properties on :root, with every var() put in its place. */
function valuesOf( css ) {
	const found = new Map();
	for ( const [ , selector, body ] of css.replace( /\/\*[\s\S]*?\*\//g, '' ).matchAll( /([^{}]+)\{([^{}]*)\}/g ) ) {
		if ( selector.split( ',' ).some( ( item ) => item.trim() === ':root' ) ) {
			for ( const [ , name, value ] of body.matchAll( /(--[\w-]+)\s*:\s*([^;]+)/g ) ) {
				found.set( name, value.trim() );
			}
		}
	}
	const read = ( value, depth = 0 ) => ( depth > 9 ? value : value.replace( /var\(\s*(--[\w-]+)\s*(?:,[^()]*)?\)/g, ( match, name ) => read( found.get( name ) ?? '', depth + 1 ) ) );
	return ( name ) => read( found.get( name ) ?? '' );
}

const facesOf = ( css ) => [ ...css.matchAll( /@font-face\s*\{([^}]*)\}/g ) ].map( ( [ , body ] ) => {
	const get = ( name ) => body.match( new RegExp( `(?:^|[;\\s])${ name }\\s*:\\s*([^;]+)` ) )?.[ 1 ].trim() ?? '';
	return { family: get( 'font-family' ).replace( /["']/g, '' ), style: get( 'font-style' ), width: parseFloat( get( 'font-stretch' ) ) || 100, file: get( 'src' ).match( /url\(\s*["']?([^"')]+)/ )?.[ 1 ] };
} );

/** The typeface in a file, in the weight and width that a rule asks for. */
async function fontOf( path, wanted ) {
	const file = readFileSync( path );
	const font = create( path.endsWith( '.woff2' ) ? Buffer.from( await decompress( file ) ) : file );
	return Object.keys( font.variationAxes ?? {} ).length ? font.getVariation( wanted ) : font;
}

/**
 * The name in the footer: its text, how long the line is without the space behind the last letter, and the box that its letters fill, in parts of the size of the type.
 *
 * @param {string} name
 * @param {string} css The design of the site.
 * @param {( address: string ) => string} fileOf Where the file of an address is.
 */
export async function measureName( name, css, fileOf ) {
	const value = valuesOf( css );
	const text = value( '--wordmark-case' ) === 'uppercase' ? name.toUpperCase() : name;
	const letters = [ ...text ];
	const spacing = parseFloat( value( '--display-tracking' ) ) || 0;
	const family = value( '--wordmark-font' ).split( ',' )[ 0 ].replace( /["']/g, '' ).trim();
	const boxOf = ( advance, left, right, top, bottom ) => ( { text, length: advance + spacing * ( letters.length - 1 ), box: { x: left, y: -top, width: advance + spacing * ( letters.length - 1 ) - left - right, height: top - bottom } } );
	for ( const face of facesOf( css ).filter( ( item ) => item.family === family && item.style !== 'italic' && item.file && existsSync( fileOf( item.file ) ) ) ) {
		const font = await fontOf( fileOf( face.file ), { wght: parseFloat( value( '--wordmark-weight' ) ) || 400, wdth: face.width } );
		if ( letters.every( ( letter ) => font.hasGlyphForCodePoint( letter.codePointAt( 0 ) ) ) ) {
			const part = ( number ) => number / font.unitsPerEm;
			const glyphs = letters.map( ( letter ) => font.glyphForCodePoint( letter.codePointAt( 0 ) ) );
			const drawn = glyphs.map( ( { bbox } ) => bbox ).filter( ( { maxY } ) => Number.isFinite( maxY ) );
			return boxOf( part( glyphs.reduce( ( sum, { advanceWidth } ) => sum + advanceWidth, 0 ) ), part( drawn[ 0 ].minX ), part( glyphs.at( -1 ).advanceWidth - drawn.at( -1 ).maxX ), part( Math.max( ...drawn.map( ( { maxY } ) => maxY ) ) ), part( Math.min( 0, ...drawn.map( ( { minY } ) => minY ) ) ) );
		}
	}
	return boxOf( letters.reduce( ( sum, letter ) => sum + ( PLAIN[ letter ] ?? PLAIN.default ), 0 ) / 1000, 0.06, 0.04, 0.74, /[gjpqyQ,;()]/.test( text ) ? -0.22 : -0.02 );
}
