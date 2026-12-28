// Characters that are in a text and are not seen. A program that reads the text takes them in, so they can carry words that no visitor and no
// maintainer sees. This says which to drop, and which to stop a build for.

/** The flags of England, Scotland and Wales are a black flag and tag characters. No other use of tag characters is left. */
const FLAGS = /(\u{1F3F4}\u{E0067}\u{E0062}(?:\u{E0065}\u{E006E}\u{E0067}|\u{E0073}\u{E0063}\u{E0074}|\u{E0077}\u{E006C}\u{E0073})\u{E007F})/u;
/** Format and control characters, all that Unicode says can be ignored, and halves of a character. */
const UNSEEN = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cc}\p{Cs}]/gu;
/** Format characters that do show, such as the sign before an Arabic number, and those that arrange Egyptian signs. */
const SHOWN = /[\t\n\u{600}-\u{605}\u{6DD}\u{70F}\u{890}\u{891}\u{8E2}\u{110BD}\u{110CD}\u{13430}-\u{1345F}]/u;
/** The scripts in which a joiner changes how the letters around it look. */
const JOINING = [ 'Arabic', 'Syriac', 'Nko', 'Thaana', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Sinhala', 'Myanmar', 'Khmer', 'Mongolian' ].map( ( name ) => `\\p{Script=${ name }}` ).join( '' );
const LETTER_BEFORE = new RegExp( `(?=[\\p{L}\\p{M}])[${ JOINING }]$`, 'u' );
const LETTER_AFTER = new RegExp( `^(?=[\\p{L}\\p{M}])[${ JOINING }]`, 'u' );
/** The sign that takes the vowel of an Indic letter away. A joiner after it can end a word. */
const VIRAMA = /[\u{94D}\u{9CD}\u{A4D}\u{ACD}\u{B4D}\u{BCD}\u{C4D}\u{CCD}\u{D4D}\u{DCA}\u{1039}\u{17D2}]$/u;
/** Scripts without spaces, which mark the end of a word with a space of no width. */
const UNSPACED = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/** Whether a character stays, which its neighbors decide. */
function isNeeded( mark, before, after ) {
	if ( SHOWN.test( mark ) ) {
		return true;
	}
	// The choice between the two looks of an emoji. A digit takes it only in a keycap.
	if ( mark === '\u{FE0E}' || mark === '\u{FE0F}' ) {
		return /\p{Emoji}$/u.test( before ) && ( ! /[0-9#*]$/.test( before ) || after.startsWith( '\u{20E3}' ) );
	}
	if ( /[\u{180B}-\u{180D}\u{180F}]/u.test( mark ) ) {
		return /\p{Script=Mongolian}$/u.test( before );
	}
	if ( mark === '\u{200D}' && /(?:\p{Extended_Pictographic}|\p{Emoji_Modifier})\u{FE0F}?$/u.test( before ) ) {
		return /^\p{Extended_Pictographic}/u.test( after );
	}
	if ( mark === '\u{200C}' || mark === '\u{200D}' ) {
		return LETTER_BEFORE.test( before ) && ( VIRAMA.test( before ) || LETTER_AFTER.test( after ) );
	}
	return mark === '\u{200B}' && UNSPACED.test( before.slice( -1 ) ) && UNSPACED.test( after.slice( 0, 1 ) );
}

/** The text without what nobody sees, and with what languages and emoji need. */
export const clean = ( text ) => text.split( FLAGS ).map( ( part, index ) => ( index % 2 ? part : part.replace( UNSEEN, ( mark, at ) => ( isNeeded( mark, part.slice( Math.max( 0, at - 4 ), at ), part.slice( at + mark.length, at + mark.length + 4 ) ) ? mark : '' ) ) ) ).join( '' );

/** Whether a reader sees anything of this text. */
export const isSeen = ( text ) => /[^\s\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cc}\u{2800}]/u.test( text );

/** An address writes a hidden character as numbers. */
export const cleanAddress = ( address ) => address.replace( /(?:%[\da-f]{2})+/gi, ( codes ) => {
	try {
		const text = decodeURIComponent( codes );
		return clean( text ) === text ? codes : encodeURIComponent( clean( text ) );
	} catch {
		return codes;
	}
} );

/** Tag characters, which can spell a whole sentence, and the marks that write text backwards. Other marks for the direction come with a
 * pasted number or address, and are only dropped. Each with the line it is on. */
export function findHidden( text ) {
	const without = text.split( FLAGS ).filter( ( part, index ) => ! ( index % 2 ) ).join( '' );
	return without.split( '\n' ).flatMap( ( line, index ) => [ [ /[\u{E0000}-\u{E007F}]/u, 'tag characters, which are not seen and can spell words' ], [ /[\u{202D}\u{202E}]/u, 'a mark that turns the direction of text around' ] ]
		.flatMap( ( [ signs, what ] ) => {
			const found = line.match( signs )?.[ 0 ];
			return found ? [ { line: index + 1, problem: `has ${ what }, U+${ found.codePointAt( 0 ).toString( 16 ).toUpperCase() }` } ] : [];
		} ) );
}
