// Lets a site live in a folder of an address, such as https://me.github.io/my-site. Pages and docs write their links from the top of the
// site, and this puts the folder in front of them when a page is made.

/** What Astro writes has the folder already. */
const isDone = ( path, base ) => path.startsWith( base + '/' ) && /^(_astro|_image|@|src\/|node_modules\/|\.astro)/.test( path.slice( base.length + 1 ) );
const put = ( path, base ) => ( isDone( path, base ) ? path : base + path );

export const styleWithBase = ( css, base ) => css.replace( /url\((["']?)(\/(?!\/)[^"')]*)/g, ( match, quote, path ) => `url(${ quote }${ put( path, base ) }` );

export const withBase = ( html, base ) => html
	.replace( /<[a-z][^\s>]*(?:\s(?:"[^"]*"|'[^']*'|[^"'>])*)?>/gi, ( tag ) => styleWithBase( tag, base )
		.replace( /(\s(?:href|src|action|poster)=)(["']?)(\/(?!\/)[^"'\s>]*)/gi, ( match, name, quote, path ) => name + quote + put( path, base ) )
		.replace( /(\ssrcset=)(["'])([^"']*)/gi, ( match, name, quote, list ) => name + quote + list.replace( /(^|,\s*)(\/(?!\/)[^\s,]*)/g, ( item, before, path ) => before + put( path, base ) ) ) )
	.replace( /(<style[^>]*>)([\s\S]*?)(<\/style>)/gi, ( match, open, css, close ) => open + styleWithBase( css, base ) + close );
