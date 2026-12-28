// Reads the facts and the design of a WordPress theme or plugin, for the script of a site that writes generated/.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { compile } from 'sass';
import { completeLook, rules, tokenRules } from './look.mjs';

export const read = ( ...path ) => readFileSync( join( ...path ), 'utf8' );
export const json = ( ...path ) => JSON.parse( read( ...path ) );
export const files = ( folder, ending ) => readdirSync( folder ).filter( ( file ) => file.endsWith( ending ) ).sort();
/** The CSS of a Sass file. */
export const sass = ( ...path ) => compile( join( ...path ) ).css;
export const notice = ( from ) => `/* Written from ${ from }. Do not edit. */\n`;
const kebab = ( text ) => text.replace( /([a-z0-9])([A-Z])/g, '$1-$2' ).toLowerCase();
const header = ( text, name ) => text.match( new RegExp( '^[\\s*]*' + name + ':\\s*(.+)$', 'm' ) )?.[ 1 ].trim();

/* Facts */

function changelog( readme ) {
	const [ , body = '' ] = readme.split( '== Changelog ==' );
	return body.split( /\n== / )[ 0 ].split( /^= /m ).slice( 1 ).map( ( part ) => {
		const [ version, ...lines ] = part.split( '\n' );
		return { version: version.replace( / =$/, '' ).trim(), changes: lines.filter( ( line ) => /^\* /.test( line ) ).map( ( line ) => line.slice( 2 ) ) };
	} );
}

function whole( facts ) {
	const missing = [ 'name', 'version', 'requires', 'tested', 'php' ].filter( ( key ) => ! facts[ key ] );
	if ( missing.length ) {
		throw new Error( `${ facts.name ?? 'A product' } has no ${ missing.join( ', ' ) }` );
	}
	return facts;
}

const patternsOf = ( folder ) => files( join( folder, 'patterns' ), '.php' )
	.map( ( file ) => {
		const text = read( folder, 'patterns', file );
		return { slug: basename( file, '.php' ), title: header( text, 'Title' ), description: header( text, 'Description' ), categories: ( header( text, 'Categories' ) ?? '' ).split( /,\s*/ ), inserter: header( text, 'Inserter' ) !== 'no' };
	} )
	.filter( ( pattern ) => pattern.inserter && ! pattern.slug.startsWith( 'hidden-' ) );

const variationsIn = ( folder, path ) => ( existsSync( join( folder, path ) ) ? files( join( folder, path ), '.json' ) : [] ).map( ( name ) => ( { slug: basename( name, '.json' ).replace( /^\d+-/, '' ), title: json( folder, path, name ).title, file: join( path, name ) } ) );
export const stylesOf = ( folder ) => variationsIn( folder, 'styles' );
export const palettesOf = ( folder ) => variationsIn( folder, 'styles/colors' );

/** Name, versions, patterns, templates and changelog of a theme, from its own files. */
export function themeFacts( folder ) {
	const css = read( folder, 'style.css' );
	return whole( {
		name: header( css, 'Theme Name' ),
		version: header( css, 'Version' ),
		requires: header( css, 'Requires at least' ),
		tested: header( css, 'Tested up to' ),
		php: header( css, 'Requires PHP' ),
		patterns: patternsOf( folder ),
		templates: files( join( folder, 'templates' ), '.html' ).map( ( file ) => basename( file, '.html' ) ),
		changelog: changelog( read( folder, 'readme.txt' ) ),
	} );
}

/** Name, versions and changelog of a plugin. `main` is its main file. */
export function pluginFacts( folder, main ) {
	const file = read( folder, main );
	const readme = read( folder, 'readme.txt' );
	return whole( {
		name: header( file, 'Plugin Name' ),
		version: header( file, 'Version' ),
		requires: header( file, 'Requires at least' ),
		tested: header( readme, 'Tested up to' ),
		php: header( file, 'Requires PHP' ),
		changelog: changelog( readme ),
	} );
}

/* Design */

/** What a look calls the values of a theme, such as `theme.color( 'base' )`. */
export const theme = {
	color: ( slug ) => `var(--wp--preset--color--${ slug })`,
	custom: ( path ) => `var(--wp--custom--${ path })`,
	font: ( slug ) => `var(--wp--preset--font-family--${ slug })`,
	size: ( slug ) => `var(--wp--preset--font-size--${ slug })`,
	radius: ( slug ) => `var(--wp--preset--border-radius--${ slug })`,
	shadow: ( slug ) => `var(--wp--preset--shadow--${ slug })`,
};

export function customVars( value, path = '--wp--custom' ) {
	return Object.entries( value ).flatMap( ( [ key, item ] ) =>
		typeof item === 'object' ? customVars( item, path + '--' + kebab( key ) ) : [ [ path + '--' + kebab( key ), item ] ]
	);
}
export const paletteVars = ( palette ) => palette.map( ( { slug, color } ) => [ '--wp--preset--color--' + slug, color ] );

/** A fluid size grows from a screen of 320 pixels to one as wide as the wide size of the theme, as in WordPress. */
function fluid( { min, max }, wide ) {
	const unit = min.endsWith( 'rem' ) ? 'rem' : 'px';
	const pixels = unit === 'rem' ? 16 : 1;
	const [ from, to ] = [ parseFloat( min ), parseFloat( max ) ];
	const slope = ( to - from ) / ( ( wide - 320 ) / pixels );
	return `clamp(${ min }, ${ ( from - slope * 320 / pixels ).toFixed( 3 ) }${ unit } + ${ ( slope * 100 ).toFixed( 3 ) }vw, ${ max })`;
}

/** The typefaces of a theme as @font-face rules. */
export function themeFonts( folder, { typography }, saveFont ) {
	return typography.fontFamilies.flatMap( ( family ) => family.fontFace ).map( ( face ) => {
		const file = join( folder, face.src[ 0 ].replace( 'file:./', '' ) );
		return rules( '@font-face', [
			[ 'font-family', '"' + face.fontFamily.replaceAll( '"', '' ) + '"' ],
			[ 'font-style', face.fontStyle ],
			[ 'font-weight', face.fontWeight ],
			...( face.fontStretch ? [ [ 'font-stretch', face.fontStretch ] ] : [] ),
			[ 'font-display', face.fontDisplay ?? 'swap' ],
			[ 'unicode-range', face.unicodeRange ],
			[ 'src', `url("${ saveFont( file, join( dirname( file ), 'OFL.txt' ), basename( dirname( file ) ) ) }") format("woff2")` ],
		] );
	} ).join( '' );
}

/** Everything in a theme.json that is not a color, as the custom properties WordPress makes of it. */
export const designVars = ( { typography, spacing, border, shadow, custom = {}, layout } ) => [
	...( typography?.fontFamilies ?? [] ).map( ( { slug, fontFamily } ) => [ '--wp--preset--font-family--' + slug, fontFamily ] ),
	...( typography?.fontSizes ?? [] ).map( ( { slug, size, fluid: range } ) => [ '--wp--preset--font-size--' + slug, range ? fluid( range, parseFloat( layout.wideSize ) * ( layout.wideSize.endsWith( 'rem' ) ? 16 : 1 ) ) : size ] ),
	...( spacing?.spacingSizes ?? [] ).map( ( { slug, size } ) => [ '--wp--preset--spacing--' + slug, size ] ),
	...( border?.radiusSizes ?? [] ).map( ( { slug, size } ) => [ '--wp--preset--border-radius--' + slug, size ] ),
	...( shadow?.presets ?? [] ).map( ( item ) => [ '--wp--preset--shadow--' + item.slug, item.shadow ] ),
	...customVars( custom ).filter( ( [ name ] ) => ! name.startsWith( '--wp--custom--color--' ) ),
];
export const colorVars = ( { color, custom = {} } ) => [ ...customVars( custom ).filter( ( [ name ] ) => name.startsWith( '--wp--custom--color--' ) ), ...paletteVars( color?.palette ?? [] ) ];

/** The custom properties that the first :root rule of a stylesheet sets under a prefix. */
const sheetVars = ( css, prefix ) => [ ...css.slice( css.indexOf( ':root {' ), css.indexOf( '\n}', css.indexOf( ':root {' ) ) ).matchAll( /(--[\w-]+):\s*([^;]+);/g ) ].filter( ( [ , name, value ] ) => name.startsWith( prefix ) && ! value.includes( 'url(' ) ).map( ( [ , name, value ] ) => [ name, value.replace( /\s+/g, ' ' ) ] );

const names = ( value ) => [ ...String( value ).matchAll( /var\((--[\w-]+)/g ) ].map( ( match ) => match[ 1 ] );

/** The values that tokens and live parts need from the theme, and what those need in turn. */
export function needed( tokens, vars, parts = '' ) {
	const known = new Map( vars );
	const own = new Set( Object.keys( tokens ).map( ( name ) => '--' + name ) );
	const used = new Set();
	const visit = ( value ) => {
		for ( const name of names( value ) ) {
			if ( own.has( name ) || used.has( name ) || name === '--callout-color' || name.startsWith( '--motion-' ) ) {
				continue;
			}
			if ( ! known.has( name ) ) {
				throw new Error( 'The look asks for a value the theme does not have: ' + name );
			}
			used.add( name );
			visit( known.get( name ) );
		}
	};
	Object.values( tokens ).forEach( visit );
	names( parts ).filter( ( name ) => known.has( name ) ).forEach( ( name ) => visit( `var(${ name })` ) );
	return vars.filter( ( [ name ] ) => used.has( name ) );
}

/**
 * The stylesheets of a site that wears a theme: its design, and the styles and palettes of the theme for visitors to try.
 *
 * @param {object} options
 * @param {string} options.folder The theme.
 * @param {import('./look.mjs').Look} options.look Tokens that point to the values of the theme.
 * @param {string} options.scheme The custom property with the side of the design.
 * @param {string} [options.prefix] Of the custom properties in style.css that the look uses too.
 * @param {string} [options.parts] The live parts of the home page, which may need more values.
 * @param {Function} options.saveFont
 */
export function themeDesign( { folder, look, scheme, prefix, parts, saveFont } ) {
	const { colors, design } = completeLook( look );
	const { settings } = json( folder, 'theme.json' );
	const all = [ ...designVars( settings ), ...( prefix ? sheetVars( read( folder, 'style.css' ), prefix ) : [] ), ...colorVars( settings ) ];
	const vars = needed( { ...colors, ...design, scheme }, all, parts );
	// A sample of a style starts from the default again, whatever the page wears.
	const everywhere = ':root, [data-swatch]';
	const defaults = new Map( vars );
	const changes = ( file ) => {
		const { settings: own } = json( folder, file );
		return [ ...designVars( own ), ...colorVars( own ) ].filter( ( [ key, value ] ) => defaults.has( key ) && defaults.get( key ) !== value );
	};
	return {
		look: notice( 'look.mjs and the theme' ) + themeFonts( folder, settings, saveFont ) + rules( everywhere, [ [ 'color-scheme', scheme ], ...vars ] ) + tokenRules( design, everywhere ) + tokenRules( colors, everywhere ),
		choices: notice( 'the theme' )
			+ stylesOf( folder ).map( ( { slug, file } ) => rules( `:root[data-style="${ slug }"], [data-swatch][data-swatch="${ slug }"]`, changes( file ) ) ).join( '' )
			+ palettesOf( folder ).map( ( { slug, file } ) => rules( `:root[data-palette="${ slug }"], [data-swatch][data-palette="${ slug }"]`, changes( file ) ) ).join( '' ),
	};
}
