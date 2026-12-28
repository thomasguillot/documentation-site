// Turns the config of a site into one for Astro: the pages, the design, and the files for the host.
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { styleWithBase, withBase } from './address.mjs';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { lookFile, nameOf, ownFile } from './name.mjs';
import { complete, isDraft, output, readJson, root } from './config.mjs';
import { neutral } from './look.mjs';
import { writeText } from './text.mjs';

const here = ( path ) => fileURLToPath( new URL( path, import.meta.url ) );
const textOf = ( file ) => ( existsSync( join( root, file ) ) ? readFileSync( join( root, file ), 'utf8' ) : '' );
const bytesOf = ( file ) => ( existsSync( join( root, file ) ) ? readFileSync( join( root, file ), 'base64' ) : '' );
/** The pictures beside site.config.mjs. The favicons and the header fall back on mark.svg. */
const pictures = () => ( { mark: textOf( 'mark.svg' ), markDark: textOf( 'mark-dark.svg' ), favicon: { svg: textOf( 'favicon.svg' ), ico: bytesOf( 'favicon.ico' ), touch: bytesOf( 'apple-touch-icon.png' ) } } );
const PAGES = { '/404': '404.astro', '/docs': 'docs.astro', '/[...page]': 'page.astro', '/favicon.ico': 'favicon.ico.ts', '/favicon.svg': 'favicon.svg.ts', '/robots.txt': 'robots.txt.ts', '/search.json': 'search.json.ts' };

/** Everything that the components know about the site. */
const facts = async ( site ) => ( {
	site,
	isDraft,
	...pictures(),
	name: await nameOf( site ),
	product: readJson( 'generated/data/product.json', site.product ?? {} ),
	versions: readJson( 'generated/data/versions.json', [] ),
	choices: readJson( 'generated/data/choices.json', null ),
	duotones: readJson( 'generated/data/duotones.json', [] ),
	blocks: readJson( 'generated/data/blocks.json', [] ),
	heights: readJson( 'generated/data/heights.json', {} ),
} );

const vite = ( site ) => ( {
	name: 'documentation-site',
	enforce: 'pre',
	resolveId: ( id ) => ( id === 'virtual:documentation-site' ? '\0' + id : undefined ),
	load: async ( id ) => ( id === '\0virtual:documentation-site' ? 'export default ' + JSON.stringify( await facts( site ) ) : undefined ),
	// Tailwind looks for class names by path, and npm decides where the package is.
	transform: ( code, id ) => ( id.split( '?' )[ 0 ] === here( './styles/site.css' ) ? code.replaceAll( "@source 'fumadocs-ui/", `@source '${ dirname( createRequire( import.meta.url ).resolve( 'fumadocs-ui/package.json' ) ) }/` ) : undefined ),
} );

const integration = ( site ) => ( {
	name: 'documentation-site',
	hooks: {
		'astro:config:setup': ( { addMiddleware, injectRoute } ) => {
			if ( site.base ) {
				addMiddleware( { entrypoint: new URL( './middleware.mjs', import.meta.url ), order: 'pre' } );
			}
			const { mark, markDark, favicon } = pictures();
			const own = { ...( mark && favicon.svg && { '/mark.svg': 'mark.svg.ts' } ), ...( mark && markDark && { '/mark-dark.svg': 'mark-dark.svg.ts' } ), ...( favicon.touch && { '/apple-touch-icon.png': 'apple-touch-icon.png.ts' } ) };
			for ( const [ pattern, file ] of Object.entries( { ...PAGES, ...own, ...( isDraft && { '/draft/components': 'components.astro' } ) } ) ) {
				injectRoute( { pattern, entrypoint: here( './pages/' + file ), prerender: true } );
			}
		},
		'astro:build:done': async ( { dir } ) => {
			if ( site.base && existsSync( new URL( 'examples', dir ) ) ) {
				for ( const file of readdirSync( new URL( 'examples', dir ), { recursive: true } ).map( ( path ) => new URL( 'examples/' + path, dir ) ).filter( ( { pathname } ) => /\.(html|css)$/.test( pathname ) ) ) {
					const text = readFileSync( file, 'utf8' );
					writeFileSync( file, file.pathname.endsWith( '.css' ) ? styleWithBase( text, site.base ) : withBase( text, site.base ) );
				}
			}
			// Netlify, Cloudflare Pages and Spacefast read both files at the root of what is published, and serve neither.
			copyFileSync( here( './headers' ), new URL( '_headers', dir ) );
			await writeText( site, dir );
			if ( Object.keys( site.moved ).length ) {
				writeFileSync( new URL( '_redirects', dir ), Object.entries( site.moved ).map( ( [ from, to ] ) => `${ site.base }${ from } ${ site.base }${ to } 301\n` ).join( '' ) );
			}
		},
	},
} );

/** @param {import('./config.mjs').Config} config */
export function website( config ) {
	const site = complete( config );
	const look = readFileSync( lookFile(), 'utf8' );
	const missing = Object.keys( neutral ).filter( ( name ) => ! look.includes( `\t--${ name }:` ) );
	if ( missing.length ) {
		throw new Error( `The design in generated/styles/look.css has no ${ missing.map( ( name ) => '--' + name ).join( ', ' ) }. Write it again, for example with npm run generate.` );
	}
	return {
		site: new URL( site.address ).origin,
		base: site.base || '/',
		publicDir: './generated/public',
		outDir: './' + output,
		trailingSlash: 'always',
		integrations: [ react(), mdx(), sitemap( { filter: ( page ) => ! page.includes( '/draft/' ) } ), integration( site ) ],
		// Code takes the side of the page, also when a visitor tries another style.
		markdown: { shikiConfig: { themes: { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' }, defaultColor: 'light-dark()' } },
		vite: {
			plugins: [ vite( site ), tailwindcss() ],
			resolve: { alias: [
				{ find: 'documentation-site/look.css', replacement: lookFile() },
				{ find: 'documentation-site/own.css', replacement: ownFile() },
				{ find: /^documentation-site\/(components|slots)\//, replacement: here( './' ) + '$1/' },
				{ find: 'documentation-site/site', replacement: here( './lib/site.ts' ) },
				{ find: 'documentation-site/content', replacement: here( './content.ts' ) },
			] },
			ssr: { noExternal: [ 'documentation-site' ] },
		},
	};
}
