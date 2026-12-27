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

/** A space between letters in parts of the size of the type. The name is drawn at 100 pixels, whatever size it gets on the page. */
function spacingOf( value ) {
	const [ , number, unit ] = value.match( /^([+-]?(?:\d+\.?\d*|\.\d+))(em|rem|px)?$/ ) ?? [];
	if ( ! value || value === 'normal' || ( ! unit && Number( number ) === 0 ) ) {
		return 0;
	}
	if ( ! unit ) {
		throw new Error( `--display-tracking is "${ value }". Write it in em, rem or px, such as -0.03em.` );
	}
	return number * { em: 1, rem: 0.16, px: 0.01 }[ unit ];
}

/** What a reader takes for one letter: an accent goes with its letter, and an emoji can be made of several. */
const lettersOf = ( text ) => [ ...new Intl.Segmenter( 'en', { granularity: 'grapheme' } ).segment( text ) ].map( ( { segment } ) => segment );
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const plainWidth = ( letter ) => ( EMOJI.test( letter ) ? 1250 : PLAIN[ letter.normalize( 'NFD' )[ 0 ] ] ?? PLAIN.default );

/**
 * The name in the footer: its letters, with the last one apart, how long the line is without the space behind that one, and the box that
 * the letters fill, in parts of the size of the type.
 *
 * @param {string} name
 * @param {string} css The design of the site.
 * @param {( address: string ) => string} fileOf Where the file of an address is.
 */
export async function measureName( name, css, fileOf ) {
	const value = valuesOf( css );
	const text = ( value( '--wordmark-case' ) === 'uppercase' ? name.toUpperCase() : name ).normalize( 'NFC' );
	const letters = lettersOf( text );
	const spacing = spacingOf( value( '--display-tracking' ) );
	const family = value( '--wordmark-font' ).split( ',' )[ 0 ].replace( /["']/g, '' ).trim();
	const boxOf = ( advance, left, right, top, bottom ) => {
		const length = advance + spacing * ( letters.length - 1 );
		return { start: letters.slice( 0, -1 ).join( '' ), last: letters.at( -1 ), length, box: { x: left, y: -top, width: length - left - right, height: top - bottom } };
	};
	for ( const face of facesOf( css ).filter( ( item ) => item.family === family && item.style !== 'italic' && item.file && existsSync( fileOf( item.file ) ) ) ) {
		try {
			const font = await fontOf( fileOf( face.file ), { wght: parseFloat( value( '--wordmark-weight' ) ) || 400, wdth: face.width } );
			const points = [ ...text ].map( ( letter ) => letter.codePointAt( 0 ) );
			if ( points.every( ( point ) => font.hasGlyphForCodePoint( point ) ) ) {
				const part = ( number ) => number / font.unitsPerEm;
				const glyphs = points.map( ( point ) => font.glyphForCodePoint( point ) );
				const drawn = glyphs.map( ( { bbox } ) => bbox ).filter( ( { maxY } ) => Number.isFinite( maxY ) );
				return boxOf( part( glyphs.reduce( ( sum, { advanceWidth } ) => sum + advanceWidth, 0 ) ), part( drawn[ 0 ].minX ), part( glyphs.at( -1 ).advanceWidth - drawn.at( -1 ).maxX ), part( Math.max( ...drawn.map( ( { maxY } ) => maxY ) ) ), part( Math.min( 0, ...drawn.map( ( { minY } ) => minY ) ) ) );
			}
		} catch ( error ) {
			throw new Error( `The typeface ${ fileOf( face.file ) } cannot be read. The file may be damaged: replace it, or run the command again that copied it, such as "npm run generate".`, { cause: error } );
		}
	}
	const isHigh = /\p{M}/u.test( text.normalize( 'NFD' ) ) || EMOJI.test( text );
	return boxOf( letters.reduce( ( sum, letter ) => sum + plainWidth( letter ), 0 ) / 1000, 0.06, 0.04, isHigh ? 0.95 : 0.74, isHigh || /[gjpqyQ,;()]/.test( text ) ? -0.22 : -0.02 );
}
