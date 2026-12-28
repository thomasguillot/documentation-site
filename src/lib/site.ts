import type { Root } from 'fumadocs-core/page-tree';
import facts from 'virtual:documentation-site';

/** The facts that the scripts of a site wrote, or an empty value. */
export const { site, isDraft, mark, markDark, favicon, name, product, versions, choices, duotones, blocks, heights } = facts;
export const { repository } = site;

/** Where a page is in the site, whatever folder the site is in. */
export const here = ( { pathname }: URL ) => pathname.slice( site.base.length );

const repositoryOf = ( slug: string ) => repository.replace( /[^/]+$/, slug );

/** A site that is out leads to another one once that is out too. Before that, they show each other. */
export const isOut = ( slug: string ) => slug === site.slug || ! site.out || Boolean( site.family.find( ( member ) => member.slug === slug )?.out );

export const family = site.family.filter( ( { slug } ) => isOut( slug ) );
/** What the footer names. */
export const seeAlso = family.filter( ( { slug } ) => site.seeAlso.includes( slug ) );
export const related = site.related && family.find( ( { slug } ) => slug === site.related!.slug );

/** Where a page of another site is. Until that site is out, that is the file of the page on GitHub. */
export function linkTo( slug: string, path = '/' ) {
	if ( slug === site.slug ) {
		return path;
	}
	if ( ! isOut( slug ) ) {
		const file = site.related?.slug === slug && site.related.pages?.find( ( { there } ) => there === path.split( '#' )[ 0 ] )?.file;
		return repositoryOf( slug ) + ( file ? `/blob/${ site.branch }/` + file : '' );
	}
	const member = site.family.find( ( item ) => item.slug === slug );
	if ( ! member ) {
		throw new Error( `There is no ${ slug } in family.json` );
	}
	return ( isDraft ? `http://localhost:${ member.port }${ new URL( member.address ).pathname.replace( /\/$/, '' ) }` : member.address ) + path;
}

/** The page of the related site that matches a page here, or its home. */
export const counterpart = ( pathname: string ) => linkTo( site.related!.slug, site.related!.pages?.find( ( { here } ) => here.split( '#' )[ 0 ] === pathname )?.there );

export const groups = site.docs;
export const pages = groups.flatMap( ( group ) => group.pages );
export const install = pages.find( ( { doc } ) => doc?.endsWith( 'install.md' ) )?.href;
export const hasPlanned = pages.some( ( page ) => ! page.href );
export const menu = [ ...( site.menu ? [ site.menu ] : [] ), { text: 'Docs', href: '/docs/' }, { text: 'GitHub', href: repository } ];

/** "Free and open source", or as much of it as site.config.mjs says. */
export const terms = [ site.free && 'free', site.license && 'open source' ].filter( Boolean ).join( ' and ' ).replace( /^./, ( letter ) => letter.toUpperCase() );

/** The page about contributing, or the repository. */
export const contribute = pages.find( ( page ) => page.doc === 'CONTRIBUTING.md' )?.href ?? repository;

/** Several demos with a name each, such as three magazines, are listed by name. Otherwise the first is the button. */
export const isListed = ( demos: { name?: string }[] ) => demos.length > 1 && demos.every( ( { name } ) => name );

/** What the button of a demo says, and what happens when somebody presses it. */
export const tryIt = 'Try it in WordPress';
export const tryNote = 'Opens a WordPress of your own with the demo content. It takes about half a minute to start, and runs only in your browser.';

/** The demo of a product in the visitor's browser, with WordPress Playground. */
export const playground = ( blueprint: string ) => `https://playground.wordpress.net/?blueprint-url=${ repository.replace( 'https://github.com/', 'https://raw.githubusercontent.com/' ) }/${ site.branch }/${ blueprint }`;

/** The sidebar, in the form that Fumadocs takes. */
export const tree: Root = {
	name: site.name + ' docs',
	children: [
		{ type: 'page', name: 'Overview', url: '/docs/' },
		...groups.flatMap( ( group ) => [
			{ type: 'separator' as const, name: group.title },
			...group.pages.filter( ( page ) => page.href ).map( ( page ) => ( { type: 'page' as const, name: page.text, url: page.href! } ) ),
		] ),
	],
};
