// Turns a page in Markdown into MDX. A page is text, also when it comes from somebody else: nothing in it may run on the computer that
// builds the site. So the page is written anew from what the parser found in it, and `runs` reads the result once more.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { findHidden, isSeen } from './hidden.mjs';

// The parser of the build itself: another version could read a page in another way, and miss what runs.
const ofBuild = [ '@astrojs/mdx/package.json', '@astrojs/markdown-satteri', 'satteri' ].reduce( ( from, name ) => createRequire( from ).resolve( name ), import.meta.url );
const { markdownToMdast, mdxToMdast } = await import( pathToFileURL( ofBuild ).href );

const ALERTS = { NOTE: [ 'info', 'Note' ], TIP: [ 'idea', 'Tip' ], IMPORTANT: [ 'info', 'Important' ], WARNING: [ 'warning', 'Warning' ], CAUTION: [ 'error', 'Caution' ] };
/** The HTML that a page can use, without attributes. The rest shows as text. */
const TAGS = [ 'b', 'br', 'details', 'em', 'i', 'kbd', 'mark', 's', 'small', 'strong', 'sub', 'summary', 'sup', 'u' ];
const HTML = new RegExp( `(<!--[\\s\\S]*?-->|</?(?:${ TAGS.join( '|' ) })\\s*/?>)` );
const SLOT = /^<!--\s*site:\s*([A-Za-z]\w*)((?:\s+[A-Za-z][\w-]*=(?:"[^"]*"|\{\s*\d+\s*\}))*)\s*-->$/;

const attribute = ( value ) => '"' + String( value ).replaceAll( '&', '&amp;' ).replaceAll( '"', '&quot;' ) + '"';
const destination = ( url ) => url.replace( /[\s"'()<>\\{}]/g, ( letter ) => '%' + letter.charCodeAt( 0 ).toString( 16 ).toUpperCase().padStart( 2, '0' ) );
/** What a reader sees of a node, without its marks. */
const words = ( node ) => ( node.type === 'html' ? '' : node.value ?? node.alt ?? ( node.children ?? [] ).map( words ).join( '' ) ).replace( /\s*\n\s*/g, ' ' );
/** Braces, tags, and the words that start a line of code, as letters. */
const letters = ( text ) => text
	.replace( /(\\*)([{<])/g, ( match, before, mark ) => ( before.length % 2 ? match : before + '\\' + mark ) )
	.replace( /^([\s>*+|\d.)-]*)(import|export)\b/gm, ( match, before, word ) => `${ before }&#${ word.charCodeAt( 0 ) };${ word.slice( 1 ) }` );

/** HTML that shows as text. An address in it must not become a link, which would end behind the tag. */
const asText = ( html ) => letters( html ).replaceAll( '://', ':<span />//' ).replace( /www\./gi, ( match ) => match.slice( 0, 3 ) + '<span />.' );

/** For the search, which reads Markdown and would draw HTML in it. Code shows as it is. */
export function searchText( text ) {
	const spans = [];
	const collect = ( node ) => {
		if ( [ 'code', 'inlineCode' ].includes( node.type ) ) {
			spans.push( node.position );
		}
		node.children?.forEach( collect );
	};
	collect( markdownToMdast( text, { features: { frontmatter: false } } ) );
	return text.replaceAll( '<', ( match, at ) => ( spans.some( ( { start, end } ) => at >= start.offset && at < end.offset ) ? match : '&lt;' ) );
}
/** The same for a text that is not Markdown, such as a title. */
export const searchWords = ( text ) => text.replaceAll( '&', '&amp;' ).replaceAll( '<', '&lt;' );

/** Where a page can lead in a slot: another site, a page or a section. */
const isAddress = ( value ) => /^(https:\/\/[^\s]*|\/(?!\/)[^\s\\]*|#[^\s]*|\.{0,2}[\w%~-][\w%~./-]*(#[^\s]*)?)$/.test( value );
const ADDRESSES = /^(action|address|data|formaction|href|link|path|poster|src|srcdoc|srcset|to|url)$/i;

/** A tag or a comment shows nothing. Other HTML shows as text. */
const shows = ( node ) => ( node.type === 'html' ? isSeen( node.value.split( HTML ).filter( ( part, index ) => ! ( index % 2 ) ).join( '' ) ) : [ 'image', 'imageReference' ].includes( node.type ) || isSeen( node.value ?? '' ) || Boolean( node.children?.some( shows ) ) );
/** A link to a section that shows no words, as some editors leave behind. It is taken out of the page. */
const isLeftOver = ( node, url ) => Boolean( url?.startsWith( '#' ) && ! node.children.some( shows ) );

/** The tags that make words smaller. One inside itself shrinks them further each time. */
const SMALLER = [ 'small', 'sub', 'sup' ];
const nested = ( name ) => `has <${ name }> inside <${ name }>, which shrinks words until nobody reads them`;

/** Words that are in a page, and that nobody gets to see on it: too small, or far to the right of their line of code. */
export function outOfSight( source ) {
	const found = [];
	const depth = new Map();
	const visit = ( node, at ) => {
		const line = node.position?.start.line ?? at;
		if ( node.type === 'html' ) {
			for ( const [ , close, name, alone ] of node.value.replace( /<!--[\s\S]*?-->/g, ( comment ) => comment.replace( /[^\n]/g, '' ) ).matchAll( new RegExp( `<(/?)(${ SMALLER.join( '|' ) })\\s*(/?)>`, 'g' ) ) ) {
				if ( ! alone ) {
					depth.set( name, Math.max( 0, ( depth.get( name ) ?? 0 ) + ( close ? -1 : 1 ) ) );
					if ( ! close && depth.get( name ) > 1 ) {
						found.push( { line, problem: nested( name ) } );
					}
				}
			}
		}
		if ( [ 'code', 'inlineCode' ].includes( node.type ) ) {
			const start = line + ( node.type === 'code' && /^(```|~~~)/.test( source.slice( node.position.start.offset ).trimStart() ) ? 1 : 0 );
			node.value.split( '\n' ).forEach( ( text, index ) => {
				if ( /[^\S\n]{201}/.test( text ) ) {
					found.push( { line: start + index, problem: 'has a line of code with more than 200 spaces in a row, which hides what follows' } );
				}
			} );
		}
		node.children?.forEach( ( child ) => visit( child, line ) );
	};
	visit( markdownToMdast( source, { features: { frontmatter: false } } ), 1 );
	return found.filter( ( item, index ) => found.findIndex( ( other ) => other.problem === item.problem && other.line === item.line ) === index );
}

/** What a maintainer has to see in a pull request: hidden characters, also written as &#...; and links that show nothing to click. */
export function hiddenIn( text ) {
	const source = text.replace( /\r\n?/g, '\n' ).replace( /^\u{feff}/u, '' );
	const found = [ ...findHidden( source ), ...outOfSight( source ) ];
	const defined = new Map();
	const define = ( node ) => {
		if ( node.type === 'definition' ) {
			defined.set( node.identifier, node.url );
		}
		node.children?.forEach( define );
	};
	const visit = ( node, at ) => {
		const line = node.position?.start.line ?? at;
		for ( const value of [ node.value, node.url, node.alt, node.title ] ) {
			found.push( ...findHidden( value ?? '' ).map( ( item ) => ( { ...item, line } ) ) );
		}
		if ( [ 'link', 'linkReference' ].includes( node.type ) && ! node.children.some( shows ) && ! isLeftOver( node, node.url ?? defined.get( node.identifier ) ) ) {
			found.push( { line, problem: 'has a link without words, which nobody sees' } );
		}
		node.children?.forEach( ( child ) => visit( child, line ) );
	};
	const tree = markdownToMdast( source, { features: { frontmatter: false } } );
	define( tree );
	visit( tree, 1 );
	// What is in the source is found on its line, and again in what the parser read.
	return found.filter( ( item, index ) => found.findIndex( ( other ) => other.problem === item.problem && other.line === item.line ) === index );
}

/** The title of a page, the line on what it is about, and the rest. */
export function readPage( text ) {
	const source = ( text.charCodeAt( 0 ) === 0xfeff ? text.slice( 1 ) : text ).replace( /\r\n?/g, '\n' );
	const { children } = markdownToMdast( source, { features: { frontmatter: false } } );
	const [ title, about, ...nodes ] = children;
	if ( title?.type !== 'heading' || title.depth !== 1 || about?.type !== 'paragraph' ) {
		return null;
	}
	return { source, nodes, start: about.position.end.offset, title: words( title ), description: words( about ) };
}

/**
 * @param {ReturnType<typeof readPage>} page
 * @param {object} options
 * @param {( name: string ) => boolean} options.hasSlot
 * @param {( name: string, values: Map< string, string > ) => string | undefined} options.checkSlot What is wrong with the values.
 * @param {( url: string, alt: string, line: number ) => string | null} options.picture Returns the name of an import.
 * @param {( url: string, line: number ) => { href: string } | { to: string, path: string }} options.link
 * @param {( address: string ) => string | undefined} options.demo Where the static copy of a demo in WordPress Playground is.
 * @param {( href: string ) => string} options.about The description of a page.
 * @param {boolean} options.isReference Every table is wide.
 * @param {( problem: string, line: number ) => void} options.say
 */
export function renderPage( page, options ) {
	const { source, nodes, start } = page;
	const used = new Set();
	const definitions = new Map();
	const collect = ( node ) => {
		if ( node.type === 'definition' ) {
			definitions.set( node.identifier, node );
		}
		node.children?.forEach( collect );
	};
	nodes.forEach( collect );

	/** With isSearch, only the words that the search needs, and as plain Markdown. */
	const writer = ( isSearch ) => {
		// In a link or a heading a picture has no link of its own.
		let isInside = false;
		const within = ( write ) => {
			const before = isInside;
			isInside = true;
			const out = write();
			isInside = before;
			return out;
		};
		const line = ( node ) => node.position.start.line;
		const from = ( node ) => node.position.start.offset;
		const to = ( node ) => node.position.end.offset;
		const gap = ( a, b ) => ( isSearch ? source.slice( a, b ) : letters( source.slice( a, b ) ) );
		const inside = ( children, a, b ) => {
			let out = '';
			let at = a;
			for ( const child of children ) {
				out += gap( at, from( child ) ) + render( child );
				at = to( child );
			}
			return out + gap( at, b );
		};
		const whole = ( node ) => inside( node.children ?? [], from( node ), to( node ) );

		function slot( comment, node ) {
			if ( ! /^<!--\s*site\b/.test( comment ) ) {
				return '';
			}
			const [ , name, attributes ] = comment.match( SLOT ) ?? [];
			if ( ! name ) {
				options.say( `has a comment that starts with "site" and cannot be read, ${ comment.replace( /\s+/g, ' ' ).slice( 0, 90 ) }. Write it as <!-- site: Name key="text" -->`, line( node ) );
				return '';
			}
			if ( ! options.hasSlot( name ) ) {
				options.say( 'asks for an unknown slot, ' + name, line( node ) );
				return '';
			}
			const pairs = [ ...attributes.matchAll( /([A-Za-z][\w-]*)=(?:"([^"]*)"|\{\s*(\d+)\s*\})/g ) ].map( ( [ , key, text, number ] ) => [ key, text ?? number ] );
			const values = new Map( pairs );
			if ( values.size < pairs.length ) {
				options.say( `gives ${ name } the same key twice`, line( node ) );
			}
			for ( const [ key, value ] of pairs ) {
				if ( ADDRESSES.test( key ) ? ! isAddress( value ) : /^\W*(javascript|vbscript|data)\W*:/i.test( value ) ) {
					options.say( `gives ${ name } an address that a page cannot have, ${ value }`, line( node ) );
				}
			}
			const wrong = options.checkSlot( name, values );
			if ( wrong ) {
				options.say( wrong, line( node ) );
			}
			used.add( name );
			return isSearch ? '' : `<${ name }${ pairs.map( ( [ key, value ] ) => ` ${ key }=${ attribute( value ) }` ).join( '' ) } />`;
		}

		function html( node ) {
			const isBlock = nodes.includes( node );
			return node.value.split( HTML ).map( ( part ) => {
				if ( part.startsWith( '<!--' ) ) {
					if ( ! part.endsWith( '-->' ) ) {
						options.say( 'has a comment that does not end', line( node ) );
					}
					return slot( part, node );
				}
				const [ , close, name ] = part.match( /^<(\/?)(\w+)\s*\/?>$/ ) ?? [];
				if ( ! TAGS.includes( name ) ) {
					return isSearch ? part : asText( part );
				}
				if ( isSearch ) {
					return '';
				}
				const tag = name === 'br' ? '<br />' : `<${ close }${ name }>`;
				const isEdge = isBlock && ( name === 'details' || ( name === 'summary' && close ) );
				return isEdge ? `\n\n${ tag }\n\n`.slice( name === 'summary' ? 2 : 0 ) : tag;
			} ).join( '' );
		}

		function picture( url, alt, node ) {
			const name = options.picture( url, alt, line( node ) );
			if ( ! name || isSearch ) {
				return '';
			}
			used.add( 'Shot' );
			return `<Shot src={ ${ name.src } } alt=${ attribute( name.alt ) }${ isInside ? ' inline' : '' } />`;
		}

		function link( node ) {
			const { children } = node;
			const raw = source.slice( from( node ), to( node ) );
			const last = children.length ? to( children.at( -1 ) ) : from( node ) + 1;
			if ( isSearch ) {
				return raw.startsWith( '[' ) ? inside( children, from( node ) + 1, last ) : words( node );
			}
			const target = options.link( node.url, line( node ) );
			if ( ! raw.startsWith( '[' ) ) {
				return `[${ letters( words( node ) ) }](${ destination( target.href ?? node.url ) })`;
			}
			const label = within( () => inside( children, from( node ) + 1, last ) );
			if ( target.to ) {
				used.add( 'CrossLink' );
				return `<CrossLink to=${ attribute( target.to ) } path=${ attribute( target.path ) }>${ label }</CrossLink>`;
			}
			return target.href === node.url ? '[' + label + gap( last, to( node ) ) : `[${ label }](${ destination( target.href ) })`;
		}

		function code( node ) {
			const raw = source.slice( from( node ), to( node ) );
			if ( isSearch ) {
				return '';
			}
			if ( /^\s*(```|~~~)/.test( raw ) ) {
				return raw;
			}
			if ( ! nodes.includes( node ) ) {
				options.say( 'has code in a list or a quote that is only indented. Put it between two lines of ```', line( node ) );
				return '';
			}
			const fence = '`'.repeat( Math.max( 3, ...[ ...node.value.matchAll( /`+/g ) ].map( ( [ run ] ) => run.length + 1 ) ) );
			return `${ fence }\n${ node.value }\n${ fence }`;
		}

		/** A line that offers a demo in WordPress Playground. The site has a copy that opens at once, which comes first. */
		function demoLine( node ) {
			const [ first, ...rest ] = node.children;
			const href = ! isSearch && first?.type === 'link' && options.demo( first.url );
			return href ? `**${ inside( first.children, from( first ) + 1, to( first.children.at( -1 ) ) ) }**${ inside( rest, to( first ), to( node ) ) }: [View the demo](${ destination( href ) }) or [Try it in your browser](${ destination( first.url ) })` : '';
		}

		function render( node ) {
			switch ( node.type ) {
				case 'code': return code( node );
				case 'inlineCode': return source.slice( from( node ), to( node ) );
				case 'html': return html( node );
				case 'image': return picture( node.url, node.alt ?? '', node );
				case 'imageReference': return picture( definitions.get( node.identifier )?.url ?? '', node.alt ?? '', node );
				case 'link': return isLeftOver( node, node.url ) ? '' : link( node );
				case 'linkReference': return isLeftOver( node, definitions.get( node.identifier )?.url ) ? '' : within( () => whole( node ) );
				case 'heading': {
					if ( ! words( { ...node, children: node.children.filter( ( { type } ) => ! type.startsWith( 'image' ) ) } ).trim() ) {
						options.say( 'has a heading without words', line( node ) );
					}
					return within( () => whole( node ) );
				}
				case 'definition': {
					const target = isSearch ? {} : options.link( node.url, line( node ) );
					return target.href && target.href !== node.url ? `[${ letters( node.label ) }]: ${ destination( target.href ) }` : gap( from( node ), to( node ) );
				}
				case 'listItem': {
					const [ first, ...rest ] = node.children;
					const demo = first?.type === 'paragraph' && demoLine( first );
					return demo ? gap( from( node ), from( first ) ) + demo + inside( rest, to( first ), to( node ) ) : whole( node );
				}
				default: return whole( node );
			}
		}

		function alert( node ) {
			const [ first, ...lines ] = whole( node ).split( '\n' );
			const [ type, title ] = ALERTS[ first.match( /^>\s*\[!(\w+)\]\s*$/ )?.[ 1 ] ] ?? [];
			if ( ! type ) {
				return whole( node );
			}
			return isSearch ? lines.join( '\n' ) : `<Callout type="${ type }" title="${ title }">\n\n${ lines.map( ( text ) => text.replace( /^\s{0,3}> ?/, '' ) ).join( '\n' ).trim() }\n\n</Callout>`;
		}

		/** The list that ends a page. */
		function cards( node ) {
			const links = node.children.map( ( { children: [ first ] } ) => first?.type === 'paragraph' && first.children[ 0 ]?.type === 'link' && first.children[ 0 ] );
			const targets = links.map( ( item ) => ( item ? options.link( item.url, line( item ) ) : {} ) );
			return targets.every( ( { href } ) => href ) && `<Cards>\n${ links.map( ( item, index ) => `<Card title=${ attribute( words( item ) ) } href=${ attribute( targets[ index ].href ) } description=${ attribute( options.about( targets[ index ].href.split( '#' )[ 0 ] ) ) } />` ).join( '\n' ) }\n</Cards>`;
		}

		const labels = new Map();
		/** A wide table scrolls in its own box, so the page does not scroll sideways on a phone. */
		function table( node, heading ) {
			if ( isSearch || ( ! options.isReference && node.children[ 0 ].children.length < 4 ) ) {
				return whole( node );
			}
			labels.set( heading, ( labels.get( heading ) ?? 0 ) + 1 );
			const label = labels.get( heading ) > 1 ? heading + ' ' + labels.get( heading ) : heading;
			return `<div class="scroll${ options.isReference ? ' scroll--wide' : '' }" role="region" aria-label=${ attribute( label ) } tabindex="0">\n\n${ whole( node ) }\n\n</div>`;
		}

		const tabOf = ( node ) => ( node?.type === 'code' && node.meta?.match( /^tab="([^"]+)"$/ )?.[ 1 ] );
		const isContents = ( node ) => node.type === 'list' && node.children.length > 2 && node.children.every( ( { children } ) => children.length === 1 && children[ 0 ].children?.length === 1 && children[ 0 ].children[ 0 ].url?.startsWith( '#' ) );
		let contents = nodes.find( isContents );
		let heading = 'Table';
		let out = '';
		let at = start;
		for ( let index = 0; index < nodes.length; index++ ) {
			const node = nodes[ index ];
			out += gap( at, from( node ) );
			at = to( node );
			if ( node === contents ) {
				contents = null;
			} else if ( node.type === 'heading' ) {
				heading = [ 2, 3 ].includes( node.depth ) ? words( node ) : heading;
				out += render( node );
			} else if ( node.type === 'blockquote' ) {
				out += alert( node );
			} else if ( node.type === 'table' ) {
				out += table( node, heading );
			} else if ( ! isSearch && node.type === 'list' && nodes[ index - 1 ]?.type === 'heading' && words( nodes[ index - 1 ] ) === 'Next' ) {
				out += cards( node ) || whole( node );
			} else if ( ! isSearch && tabOf( node ) ) {
				out += '<Tabs>\n';
				for ( ; tabOf( nodes[ index ] ); index++ ) {
					const [ first, ...rest ] = code( nodes[ index ] ).split( '\n' );
					out += `<Tab title=${ attribute( tabOf( nodes[ index ] ) ) }>\n\n${ [ first.replace( /\s*tab="[^"]+"\s*$/, '' ), ...rest ].join( '\n' ) }\n\n</Tab>\n`;
				}
				index--;
				at = to( nodes[ index ] );
				out += '</Tabs>';
			} else {
				out += render( node );
			}
		}
		return ( out + gap( at, source.length ) ).trim() + '\n';
	};
	return { body: writer( false ), readable: writer( true ), used };
}

const ELEMENTS = new Set( [ 'Callout', 'Card', 'Cards', 'Tab', 'Tabs', 'div', 'span', ...TAGS ] );
/** Everything in a finished page that would run as code, read with the parser that builds it. `imports` is what this package adds itself. */
export function runs( mdx, imports, used ) {
	const found = [];
	let tree;
	try {
		tree = mdxToMdast( mdx, { features: { frontmatter: false } } );
	} catch ( error ) {
		// The places in the message are those of the finished page, which nobody sees.
		return [ 'cannot be read: ' + String( error.message ).split( '\n' )[ 0 ].replace( /^\d+:\d+: /, '' ).replace( / \([\w:-]*:[\w-]+\)/g, '' ) ];
	}
	const visit = ( node, within = [] ) => {
		if ( SMALLER.includes( node.name ) && within.includes( node.name ) ) {
			found.push( nested( node.name ) );
		}
		if ( node.type === 'mdxjsEsm' ) {
			if ( node !== tree.children[ 0 ] || node.value.trim() !== imports ) {
				found.push( 'has a line that would run as code, ' + node.value.slice( 0, 80 ) );
			}
		} else if ( [ 'mdxFlowExpression', 'mdxTextExpression' ].includes( node.type ) ) {
			found.push( 'has braces that would run as code, {' + node.value.slice( 0, 80 ) + '}' );
		} else if ( [ 'image', 'imageReference' ].includes( node.type ) ) {
			// Astro imports the file of a picture, whatever it holds.
			found.push( 'has a picture that was not checked, ' + ( node.url ?? node.alt ) );
		} else if ( [ 'mdxJsxFlowElement', 'mdxJsxTextElement' ].includes( node.type ) ) {
			if ( ! ELEMENTS.has( node.name ) && ! used.has( node.name ) ) {
				found.push( 'has a tag that a page cannot use, ' + node.name );
			}
			for ( const { type, name, value } of node.attributes ) {
				const isText = value === null || typeof value === 'string';
				const isPicture = node.name === 'Shot' && name === 'src' && /^picture\d+$/.test( value?.value?.trim() ?? '' );
				if ( type !== 'mdxJsxAttribute' || ! /^[A-Za-z][\w-]*$/.test( name ) || ! ( isText || isPicture ) ) {
					found.push( `gives ${ node.name } something that would run as code, ${ name ?? value }` );
				}
			}
		}
		node.children?.forEach( ( child ) => visit( child, [ ...within, node.name ] ) );
	};
	visit( tree );
	return found;
}
