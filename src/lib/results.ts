type Node = { type: string; tagName?: string; value?: string; properties?: Record< string, unknown >; children?: Node[] };

const TAGS = [ 'blockquote', 'br', 'code', 'del', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ol', 'p', 'pre', 'span', 'strong', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'ul' ];

/** Fumadocs draws every element and attribute that it finds in a result. A result needs a few plain ones, and of the rest only the words. */
function words( node: Node ): Node[] {
	if ( node.type === 'text' ) {
		return [ { type: 'text', value: node.value } ];
	}
	const children = ( node.children ?? [] ).flatMap( words );
	if ( node.type === 'root' ) {
		return [ { type: 'root', children } ];
	}
	return node.type === 'element' && TAGS.includes( node.tagName! ) ? [ { type: 'element', tagName: node.tagName, properties: {}, children } ] : children;
}

type Drawn = { hastContent?: Node; header?: Node; rows?: Drawn[] };
export const plainResults = < Item >( items: Item[] ) => ( items as Drawn[] ).map( function plain( item ): Drawn {
	return {
		...item,
		...( item.hastContent && { hastContent: words( item.hastContent )[ 0 ] } ),
		...( item.header && { header: words( item.header )[ 0 ] } ),
		...( item.rows && { rows: item.rows.map( plain ) } ),
	};
} ) as Item[];
