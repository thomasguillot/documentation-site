// The design of a site is one set of tokens, such as { background: '#fff' }. A token that a site leaves out keeps its value here.
import { readFileSync } from 'node:fs';

const css = readFileSync( new URL( './styles/neutral.css', import.meta.url ), 'utf8' );
/** Every token there is, with a plain light value. */
export const neutral = Object.fromEntries( [ ...css.matchAll( /^\t--([\w-]+): (.+);$/gm ) ].map( ( [ , name, value ] ) => [ name, value ] ) );

/** @typedef {{ colors: Record< string, string >, design: Record< string, string > }} Look */

/**
 * All tokens of a look, in the two groups it has. The colors can change with a style that a visitor tries.
 *
 * @param {Look} look
 */
export function completeLook( { colors = {}, design = {} } ) {
	const unknown = Object.keys( { ...colors, ...design } ).filter( ( name ) => ! ( name in neutral ) );
	if ( unknown.length ) {
		throw new Error( 'There is no token called ' + unknown.join( ', ' ) );
	}
	const rest = Object.fromEntries( Object.entries( neutral ).filter( ( [ name ] ) => ! ( name in colors ) && ! ( name in design ) ) );
	return { colors, design: { ...rest, ...design } };
}

export const rules = ( selector, vars ) => selector + ' {\n' + vars.map( ( [ name, value ] ) => '\t' + name + ': ' + value + ';' ).join( '\n' ) + '\n}\n';
export const tokenRules = ( tokens, selector = ':root' ) => rules( selector, Object.entries( tokens ).map( ( [ name, value ] ) => [ '--' + name, value ] ) );
