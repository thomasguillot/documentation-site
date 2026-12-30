// Reads site.config.mjs and family.json of the site in the current folder. The build and the commands use the same values.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * @typedef {{ text: string, href?: string, doc?: string, keywords?: string, [ key: string ]: unknown }} Page
 * @typedef {{ blueprint: string, name?: string }} Demo
 * @typedef {{ slug: string, name: string, address: string, tagline: string, port: number, out: boolean }} Member
 *
 * @typedef {object} Config
 * @property {string} slug The name of the product in addresses, and of its folder with sources.
 * @property {string} [name] This and the next four come from family.json when the site is in it.
 * @property {string} [address] Such as https://example.com, or https://example.com/my-site for a site in a folder.
 * @property {string} [tagline]
 * @property {number} [port] Of the draft on your computer.
 * @property {boolean} [out] Until it is true, search engines are asked to stay away, and the download leads to the page of releases.
 * @property {string} [kind] What the product is, such as "plugin". It is under the name in the header. Without it, the name is alone there.
 * @property {string} repository Its address on GitHub.
 * @property {string} [branch] The one that people read and change on GitHub: "main" if you leave it out.
 * @property {string} [license] Such as "GPL" or "MIT License", with which the site says that the product is open source, under the ... It says nothing without it.
 * @property {boolean} [free] With true, the site says that the product is free, that there is no paid version, and no account to create.
 * @property {'light' | 'dark'} scheme The side of the design.
 * @property {{ color: string, path: string }} [icon] A shape on a square of 32 by 32. A mark.svg beside this file replaces it, and is in the header too. The README has more about the mark.
 * @property {string} readers Who the documentation is for, in a sentence. It is the description of the page with all docs.
 * @property {string} [alone] What the product does not need.
 * @property {string} [everything] What is free, in one sentence, when `free` is true.
 * @property {string} [note] The last line of the footer, before "This site does not track you."
 * @property {string} [social] The alternative text of images/social.png.
 * @property {{ text: string, href: string }} [menu] The first link in the header.
 * @property {{ text: string, href: string }[]} [links] More links in the footer.
 * @property {string[]} [seeAlso] The slugs of other sites in family.json that belong with this one. The footer links to those that are out. Without it, it links to none.
 * @property {{ slug: string, relation: string, menu?: boolean, spine?: boolean, pages?: { here: string, there: string, file?: string }[] }} [related] Another site of the family. With `menu`, its name is the last link in the header once it is out. With `spine`, once it is out, it is a spine along the left edge of every page instead, and a bar along the bottom of a phone. The name of this site then stands alone in the header, without its kind, and the search is at the far end. `pages` match, and `file` is where to read a page before that site is out.
 * @property {Demo[]} [demos] Demos that open in WordPress Playground: `blueprint` is the path of a blueprint in the repository. One is a button. Several need a `name` each, and are listed by name.
 * @property {Record< string, string >} [moved] Addresses that a page had before, such as { '/old/': '/new/' }. They redirect.
 * @property {{ title: string, pages: Page[] }[]} docs The sidebar. `doc` is a file in the docs/ folder of the product. A page without `href` is planned: it is listed, but not linked.
 * @property {Record< string, unknown >} [product] Facts such as the version, for a site that does not generate them.
 * @property {Record< string, { folder?: string, repository?: string, ref?: string, build?: string[] } >} [sources] Where the products come from. The one with the slug of the site holds the docs.
 * @property {{ values?: string, stage: { pattern: string, select: string[] }[], pictures: { pattern: string, text: string, href: string }[] }} [parts] What a home page shows of a theme. `values` is how the names of the values start that the page has too, such as `--shop-`: the parts then follow a style that a visitor tries.
 * @property {{ plugin: string, themes: { slug: string, name: string }[], styles?: string }} [examples] Blocks of a plugin, live in themes.
 * @property {Record< string, string >} [alt] Alternative texts for pictures that the site has in place of those of the product.
 * @property {string[]} [alike] Files and folders that another site of the family has too. `site family` compares them.
 * @property {( page: Page, source: string, say: ( problem: string ) => void ) => void} [checkDoc] Looks at the Markdown of a page.
 * @property {string[]} [avoid] Words and signs that no page may have.
 * @property {() => string[]} [check] Returns what is wrong with the site, for the checks after a build.
 */

/** @param {Config} config */
export const defineSite = ( config ) => config;

export const root = process.cwd();
/** Set by the draft commands. A draft has a page with every component, links the family on this computer, and never lands in dist/. */
export const isDraft = Boolean( process.env.DRAFT );
export const output = isDraft ? 'dist-draft' : 'dist';

export const readJson = ( path, fallback ) => ( existsSync( join( root, path ) ) ? JSON.parse( readFileSync( join( root, path ), 'utf8' ) ) : fallback );

/** The address without a slash at its end, and the folder in it: "/my-site", or nothing. */
function addressOf( text ) {
	const { protocol, origin, pathname, search, hash } = URL.canParse( text ) ? new URL( text ) : {};
	if ( ! /^https?:$/.test( protocol ) || search || hash ) {
		throw new Error( `The address ${ text } has to be like https://example.com or https://example.com/my-site.` );
	}
	const base = pathname.replace( /\/+$/, '' );
	return { address: origin + base, base };
}

/** The config, with what family.json says about the site. */
export function complete( config ) {
	/** @type {Member[]} */
	const family = readJson( 'family.json', [] );
	const site = { branch: 'main', avoid: [], free: false, links: [], seeAlso: [], demos: [], moved: {}, sources: {}, ...family.find( ( { slug } ) => slug === config.slug ), ...config };
	for ( const key of [ 'slug', 'name', 'address', 'tagline', 'port', 'repository', 'scheme', 'readers', 'docs' ] ) {
		if ( ! site[ key ] ) {
			throw new Error( `The site has no ${ key }. It goes in site.config.mjs${ family.length ? ' or family.json' : '' }.` );
		}
	}
	const { address, base } = addressOf( site.address );
	if ( site.docs.some( ( { pages } ) => pages.some( ( { doc } ) => doc ) ) && ! site.sources[ site.slug ] ) {
		throw new Error( `"sources" has no "${ site.slug }". The docs come from the source with the slug of the site, so change both together.` );
	}
	site.demos.forEach( ( { blueprint, href, name }, index ) => {
		if ( ! blueprint || href !== undefined ) {
			throw new Error( `The demo ${ name ?? href ?? index + 1 } in "demos" ${ blueprint ? 'has an "href"' : 'has no "blueprint"' }. There are no static demos any more: give it a "blueprint" and no "href", and send the old address somewhere with "moved", such as moved: { '/demo': '/', '/demo/*': '/' }.` );
		}
	} );
	const unnamed = site.demos.length > 1 && site.demos.find( ( { name } ) => ! name );
	if ( unnamed ) {
		throw new Error( `The demo ${ unnamed.blueprint } in "demos" needs a "name", such as "Away": several demos are listed by name.` );
	}
	const stranger = site.seeAlso.find( ( slug ) => slug === site.slug || ! family.some( ( member ) => member.slug === slug ) );
	if ( stranger ) {
		throw new Error( `"seeAlso" has "${ stranger }", which is no other site in family.json.` );
	}
	return { ...site, address, base, family: family.filter( ( { slug } ) => slug !== site.slug ) };
}

export const loadSite = async () => complete( ( await import( pathToFileURL( join( root, 'site.config.mjs' ) ).href ) ).default );
