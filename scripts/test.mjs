// Tests the package with the example: it builds, passes its checks and the audit, compares as equal to itself, and a change is noticed.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const example = fileURLToPath( new URL( '../example', import.meta.url ) );
const command = fileURLToPath( new URL( '../bin/site.mjs', import.meta.url ) );
const siteIn = ( folder, ...args ) => spawnSync( process.execPath, [ command, ...args ], { cwd: folder, encoding: 'utf8', env: { ...process.env, ...( args[ 0 ] === 'build' && args[ 1 ] === 'draft' ? { DRAFT: '1' } : {} ) } } );
const site = ( ...args ) => siteIn( example, ...args );
const failed = [];
const test = ( name, isRight, output = '' ) => {
	console.log( ( isRight ? 'ok   ' : 'FAIL ' ) + name );
	if ( ! isRight ) {
		failed.push( name );
		console.error( output );
	}
};

const build = site( 'build' );
test( 'the example builds and passes its checks', build.status === 0 && build.stdout.includes( ' 0 problems' ), build.stdout + build.stderr );
rmSync( join( example, 'dist-old' ), { recursive: true, force: true } );
cpSync( join( example, 'dist' ), join( example, 'dist-old' ), { recursive: true } );
const same = site( 'compare', 'dist-old', 'dist' );
test( 'a build is equal to itself', same.stdout.startsWith( 'No difference' ), same.stdout + same.stderr );

const page = join( example, 'dist/install/index.html' );
writeFileSync( page, readFileSync( page, 'utf8' ).replace( 'What you need', 'What you want' ).replace( '</head>', '<style>.docs-title{color:red!important}</style></head>' ) );
const other = site( 'compare', 'dist-old', 'dist' );
test( 'a changed word is noticed', other.stdout.includes( '/install/ has other text' ), other.stdout );
test( 'a changed color is noticed', /\/install\/ looks different at 390 pixels/.test( other.stdout ), other.stdout );

const doc = join( example, 'docs/install.md' );
const text = readFileSync( doc, 'utf8' );
try {
	writeFileSync( doc, text.replace( '(first-evening.md)', '(no-such-page.md)' ) );
	const broken = site( 'build' );
	test( 'a dead link stops the build', broken.status !== 0 && ( broken.stdout + broken.stderr ).includes( 'no-such-page.md' ), broken.stdout + broken.stderr );
} finally {
	writeFileSync( doc, text );
}
const types = site( 'types' );
test( 'the types are right', types.status === 0, types.stdout );
const draft = site( 'build', 'draft' );
const audit = site( 'audit' );
test( 'the draft passes the audit', draft.status === 0 && audit.status === 0, draft.stderr + audit.stdout + audit.stderr );
const { neutral } = await import( '../src/look.mjs' );
const used = [ ...new Set( [ ...readFileSync( new URL( '../src/styles/site.css', import.meta.url ), 'utf8' ).matchAll( /var\(--([\w-]+)/g ) ].map( ( match ) => match[ 1 ] ) ) ];
const own = readFileSync( new URL( '../src/styles/site.css', import.meta.url ), 'utf8' );
const lost = used.filter( ( name ) => ! ( name in neutral ) && ! own.includes( `--${ name }:` ) && ! [ 'callout-color', 'width', 'lead-color' ].includes( name ) );
test( 'every token of the stylesheet has a neutral value', ! lost.length, lost.join( ', ' ) );
const { needed: fromTheme } = await import( '../src/wordpress.mjs' );
let asked = '';
try {
	fromTheme( neutral, [] );
} catch ( error ) {
	asked = error.message;
}
test( 'the neutral values ask a theme for nothing', ! asked, asked );
test( 'no file is left behind', ! execFileSync( 'git', [ 'status', '--short', example ], { encoding: 'utf8' } ).includes( '??' ) );

/* New sites, in a folder that Git ignores. */

const place = fileURLToPath( new URL( '../.test', import.meta.url ) );
rmSync( place, { recursive: true, force: true } );
mkdirSync( join( place, 'node_modules' ), { recursive: true } );
symlinkSync( fileURLToPath( new URL( '..', import.meta.url ) ), join( place, 'node_modules/documentation-site' ), 'junction' );
const said = ( { stdout, stderr } ) => stdout + stderr;
function fresh( name, changes = [] ) {
	const folder = join( place, name );
	siteIn( example, 'new', folder );
	const config = join( folder, 'site.config.mjs' );
	writeFileSync( config, changes.reduce( ( text, [ from, to ] ) => {
		if ( ! text.includes( from ) ) {
			throw new Error( 'The example has no ' + from );
		}
		return text.replace( from, () => to );
	}, readFileSync( config, 'utf8' ) ) );
	return folder;
}
const htmlIn = ( folder ) => readdirSync( join( folder, 'dist' ), { recursive: true } ).map( String ).filter( ( file ) => file.endsWith( '.html' ) ).map( ( file ) => readFileSync( join( folder, 'dist', file ), 'utf8' ) );

const plain = fresh( 'plain' );
const first = siteIn( plain, 'build' );
test( 'a new site builds', first.status === 0, said( first ) );
test( 'a new site makes no promise about its price or license', ! htmlIn( plain ).some( ( html ) => /\bFree\b|open source|\bGPL\b|paid version|no account/.test( html ) ) );
test( 'a new site commits what the commands write', ! /^\/generated\/$/m.test( readFileSync( join( plain, '.gitignore' ), 'utf8' ) ) );
const { scripts } = JSON.parse( readFileSync( join( plain, 'package.json' ), 'utf8' ) );
const messages = [ 'bin', 'scripts', 'src' ].flatMap( ( name ) => readdirSync( new URL( '../' + name, import.meta.url ), { recursive: true } ).filter( ( file ) => String( file ).endsWith( '.mjs' ) ).map( ( file ) => readFileSync( new URL( `../${ name }/${ file }`, import.meta.url ), 'utf8' ) ) ).join( '' );
const unknown = [ ...messages.matchAll( /"npm run ([a-z-]+)"/g ) ].map( ( match ) => match[ 1 ] ).filter( ( name ) => ! scripts[ name ] && name !== 'generate' );
test( 'a new site has every command that a message names', ! unknown.length, unknown.join( ', ' ) );

const settings = [ [ "	readers:", "	free: true,\n	license: 'MIT License',\n	branch: 'trunk',\n	avoid: [ 'warmer' ],\n	readers:" ] ];
const told = fresh( 'told', settings );
const second = siteIn( told, 'build' );
test( 'a word that the site avoids stops the build', second.status !== 0 && said( second ).includes( 'has "warmer"' ), said( second ) );
test( 'the site says what its settings say', htmlIn( told ).some( ( html ) => html.includes( 'Free and open source, under the MIT License.' ) ) && htmlIn( told ).some( ( html ) => html.includes( '/blob/trunk/docs/install.md' ) ) );

const wrong = [
	[ 'another slug', [ [ "slug: 'lampwick'", "slug: 'lamp'" ] ], /"sources" has no "lamp"/ ],
	[ 'an address that is none', [ [ 'https://lampwick.example', 'lampwick.example' ] ], /has to be like/ ],
	[ 'a missing setting', [ [ "	scheme: 'light',\n", '' ] ], /has no scheme/ ],
	[ 'a site that nobody knows', [ [ "	readers:", "	seeAlso: [ 'nobody' ],\n	readers:" ] ], /"seeAlso" has "nobody"/ ],
];
for ( const [ index, [ name, changes, expected ] ] of wrong.entries() ) {
	const answer = siteIn( fresh( 'wrong-' + index, changes ), 'build' );
	test( name + ' gets a clear message', answer.status !== 0 && expected.test( said( answer ) ) && ! /\n\s+at /.test( said( answer ) ), said( answer ) );
}
const nowhere = siteIn( place, 'build' );
test( 'a folder without a site gets a clear message', nowhere.status !== 0 && nowhere.stderr.startsWith( 'There is no site.config.mjs here' ), said( nowhere ) );
const lookless = fresh( 'look' );
writeFileSync( join( lookless, 'look.css' ), ':root {\n	--primry: red;\n}\n' );
const look = siteIn( lookless, 'build' );
test( 'a token with a wrong name is noticed', look.status !== 0 && look.stderr.includes( 'look.css sets --primry' ), said( look ) );

/* A spine for the other site. */

const beside = fresh( 'spine', [ [ "	readers:", "	related: { slug: 'wick', relation: 'Wick goes with it.', menu: true, spine: true, pages: [ { here: '/install/', there: '/fit/' } ] },\n	readers:" ] ] );
writeFileSync( join( beside, 'family.json' ), JSON.stringify( [ { slug: 'wick', name: 'Wick', address: 'https://wick.example', tagline: 'Another small thing.', port: 4499, out: false } ] ) );
const spined = siteIn( beside, 'build' );
const installed = spined.status ? '' : readFileSync( join( beside, 'dist/install/index.html' ), 'utf8' );
const [ header ] = installed.match( /<header[\s\S]*?<\/header>/ ) ?? [ '' ];
test( 'a spine leads to the matching page, with the name and the tagline of the other site', /<nav class="spine" aria-label="Related site">\s*<a href="https:\/\/wick\.example\/fit\/"><b>Wick<\/b> <span>Another small thing<\/span>/.test( installed ), said( spined ) );
test( 'the name then stands alone in the header, and the menu has no link to the other site', header !== '' && ! header.includes( '<span>app</span>' ) && ! header.includes( 'wick.example' ), header );
test( 'a site without a spine has none', ! htmlIn( plain ).some( ( html ) => html.includes( 'class="spine"' ) ) );

/* The mark in the header, and the favicon. */

const drawn = ( color ) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="${ color }" d="M0 0h32v32H0z"/></svg>`;
const headOf = ( folder ) => readFileSync( join( folder, 'dist/index.html' ), 'utf8' );
const single = fresh( 'one-mark' );
writeFileSync( join( single, 'mark.svg' ), drawn( 'red' ) );
const oneMark = siteIn( single, 'build' );
test( 'a single mark is in the header and in the tab', oneMark.status === 0 && headOf( single ).includes( '<img src="/favicon.svg" alt="" width="32" height="32">' ) && readFileSync( join( single, 'dist/favicon.svg' ), 'utf8' ) === drawn( 'red' ) && ! /mark-dark|apple-touch-icon/.test( headOf( single ) ) && ! existsSync( join( single, 'dist/mark.svg' ) ), said( oneMark ) );
const pair = fresh( 'two-marks' );
const files = { 'mark.svg': drawn( 'red' ), 'mark-dark.svg': drawn( 'blue' ), 'favicon.svg': drawn( 'green' ), 'favicon.ico': 'an icon', 'apple-touch-icon.png': 'a picture' };
Object.entries( files ).forEach( ( [ file, body ] ) => writeFileSync( join( pair, file ), body ) );
writeFileSync( join( pair, 'look.css' ), ':root[data-style="dark"] {\n	--mark-light: none;\n	--mark-dark: block;\n}\n:root {\n	--mark-size: 2.5rem;\n	--mark-room: 0.375rem;\n}\n' );
mkdirSync( join( pair, 'generated/data' ), { recursive: true } );
const named = ( ...slugs ) => slugs.map( ( slug ) => ( { slug, title: slug } ) );
writeFileSync( join( pair, 'generated/data/choices.json' ), JSON.stringify( { styles: named( 'light', 'dark' ), palettes: named( 'gray', 'blue' ) } ) );
const twoMarks = siteIn( pair, 'build' );
test( 'a mark of its own for the tab, a dark one and a touch icon are served as they are', twoMarks.status === 0 && Object.entries( files ).every( ( [ file, body ] ) => readFileSync( join( pair, 'dist', file ), 'utf8' ) === body ) && headOf( pair ).includes( '<link rel="apple-touch-icon" href="/apple-touch-icon.png">' ), said( twoMarks ) );
if ( ! twoMarks.status ) {
	process.chdir( pair );
	const { serve: serveMarks } = await import( './server.mjs' );
	const marks = await serveMarks( join( pair, 'dist' ) );
	const { chromium: marksBrowser } = await import( 'playwright-core' );
	const window = await marksBrowser.launch();
	const seen = [];
	for ( const colorScheme of [ 'light', 'dark' ] ) {
		const visit = await window.newPage( { colorScheme } );
		await visit.goto( marks.address + '/' );
		for ( const style of [ '', 'dark' ] ) {
			seen.push( await visit.evaluate( ( name ) => {
				document.documentElement.dataset.style = name;
				return [ ...document.querySelectorAll( '.wordmark img' ) ].filter( ( image ) => image.offsetWidth === 40 ).map( ( image ) => image.getAttribute( 'src' ) ).join();
			}, style ) );
		}
	}
	const visit = await window.newPage();
	await visit.goto( marks.address + '/' );
	const kept = [];
	for ( const palette of [ 'blue', 'teal' ] ) {
		await visit.evaluate( ( name ) => sessionStorage.setItem( 'look', JSON.stringify( { data: { style: 'dark', palette: name }, css: `:root[data-palette="${ name }"] body { background: red !important; }` } ) ), palette );
		await visit.reload();
		kept.push( await visit.evaluate( () => [ document.documentElement.dataset.style, document.documentElement.dataset.palette, getComputedStyle( document.body ).backgroundColor === 'rgb(255, 0, 0)' ].join() ) );
	}
	test( 'a palette that is gone falls back to the first one, and the style stays', kept.join( ' ' ) === 'dark,blue,true dark,,false', kept.join( ' ' ) );
	const moving = {};
	for ( const reducedMotion of [ 'no-preference', 'reduce' ] ) {
		const phone = await window.newPage( { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion } );
		await phone.goto( marks.address + '/install/' );
		const running = () => phone.evaluate( () => document.getAnimations().map( ( { transitionProperty, animationName, effect } ) => ( transitionProperty ?? animationName ) + ' ' + effect.getTiming().duration ).sort() );
		const jump = await phone.evaluate( () => {
			scrollTo( 0, 500 );
			return scrollY;
		} );
		const times = await phone.evaluate( () => [ ...new Set( [ ...document.querySelectorAll( 'body *' ) ].flatMap( ( element ) => getComputedStyle( element ).transitionDuration.split( ', ' ) ) ) ] );
		const button = phone.getByRole( 'button', { name: 'All pages' } );
		await button.evaluate( ( element ) => element.click() );
		const opening = await running();
		await phone.waitForTimeout( 500 );
		const { x } = await phone.locator( '.docs-nav' ).boundingBox();
		await phone.locator( '.docs-nav__close' ).evaluate( ( element ) => element.click() );
		const closing = await running();
		await phone.waitForTimeout( 400 );
		const isGone = ! await phone.locator( '.docs-nav' ).isVisible();
		await phone.locator( '[data-open-search]' ).click();
		await phone.getByRole( 'combobox' ).waitFor();
		moving[ reducedMotion ] = { times, jump, opening, x, closing, isGone, search: await running(), hasHover: await phone.evaluate( () => matchMedia( '(hover: hover) and (pointer: fine)' ).matches ) };
	}
	await window.close();
	marks.stop();
	const { 'no-preference': lively, reduce: calm } = moving;
	const isSlide = ( list, time ) => list.includes( 'translate ' + time ) && list.includes( 'opacity ' + time );
	test( 'the panel with all pages slides in and leaves faster', isSlide( lively.opening, 300 ) && isSlide( lively.closing, 150 ) && lively.x === 0 && lively.isGone, JSON.stringify( lively ) );
	test( 'every transition takes one of the named times', lively.times.every( ( time ) => [ '0s', '0.125s', '0.15s', '0.16s', '0.3s' ].includes( time ) ), lively.times.join( ' ' ) );
	test( 'nothing moves for people who ask for less motion', ! [ ...calm.opening, ...calm.closing ].some( ( item ) => / [1-9]/.test( item ) ) && calm.x === 0 && calm.isGone, JSON.stringify( calm ) );
	test( 'a jump and the search have no motion, and a finger has no hover', [ lively, calm ].every( ( { jump, search, hasHover } ) => jump === 500 && ! search.some( ( item ) => / [1-9]/.test( item ) ) && ! hasHover ), JSON.stringify( moving ) );
	test( 'the mark follows the style of the page, whatever the device is set to', seen.join( ' ' ) === '/mark.svg /mark-dark.svg /mark.svg /mark-dark.svg', seen.join( ' ' ) );
}

/* The footer names the site in full width, and the other sites that the config lists. */

const names = { long: 'The Lampwick Company of Quiet Evenings', short: 'Gl', joined: 'The Lampwick 👩‍👩‍👧', accents: 'Lampe Ste\u{301}', real: 'Simply Quiggly', plain: 'Lampwick' };
const family = [ [ 'friend', true ], [ 'stranger', true ], [ 'later', false ] ].map( ( [ slug, out ] ) => ( { slug, name: slug.toUpperCase(), address: `https://${ slug }.example`, tagline: 'Another lamp.', port: 4499, out } ) );
const lastOf = { long: 's', short: 'l', joined: '👩‍👩‍👧', accents: 'é', real: 'y', plain: 'k' };
const { chromium: browserOf } = await import( 'playwright-core' );
const viewer = await browserOf.launch();
for ( const [ key, name ] of Object.entries( names ) ) {
	const folder = fresh( 'name-' + key, [ [ "name: 'Lampwick'", `name: '${ name }'` ], [ "	out: false,", "	out: true," ], [ "	readers:", `	${ key === 'long' ? "seeAlso: [ 'friend', 'later' ],\n	" : '' }readers:` ] ] );
	writeFileSync( join( folder, 'family.json' ), JSON.stringify( family ) );
	const made = siteIn( folder, 'build' );
	const html = made.status ? '' : readFileSync( join( folder, 'dist/index.html' ), 'utf8' );
	if ( key === 'long' ) {
		test( 'the footer links to the sites that the config lists, once they are out', html.includes( 'href="https://friend.example/"' ) && ! html.includes( 'stranger.example' ) && ! html.includes( 'later.example' ), said( made ) );
	} else {
		test( `without that list it links to none, ${ name }`, made.status === 0 && ! /friend\.example|stranger\.example|See also/.test( html ), said( made ) );
	}
	const wrongAt = [];
	// Opened as a file, the page does not find its stylesheets.
	const sheets = existsSync( join( folder, 'dist/_astro' ) ) ? readdirSync( join( folder, 'dist/_astro' ) ).filter( ( file ) => file.endsWith( '.css' ) ).map( ( file ) => readFileSync( join( folder, 'dist/_astro', file ), 'utf8' ) ).join( '\n' ) : '';
	const alone = join( folder, 'alone.html' );
	writeFileSync( alone, html.replace( '</head>', () => `<style>${ sheets }</style></head>` ) );
	for ( const width of [ 320, 390, 782, 1440, 1920 ] ) {
		const window = await viewer.newPage( { viewport: { width, height: 900 }, javaScriptEnabled: false } );
		await window.goto( pathToFileURL( alone ).href );
		const seen = await window.evaluate( () => {
			const text = document.querySelector( '.foot__name text' );
			const last = text.getNumberOfChars() - 1;
			const { a: scale, e: shift } = text.getScreenCTM();
			const [ drawing, line ] = [ '.foot__name svg', '.foot__cols' ].map( ( selector ) => document.querySelector( selector ).getBoundingClientRect() );
			return { name: [ drawing.left, drawing.right ], line: [ line.left, line.right ], letters: [ text.getStartPositionOfChar( 0 ).x, text.getEndPositionOfChar( last ).x ].map( ( x ) => x * scale + shift ), type: 100 * scale, isOneLine: text.getExtentOfChar( 0 ).y === text.getExtentOfChar( last ).y, height: drawing.height, last: text.querySelector( 'tspan' ).textContent, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth };
		} );
		// Two letters would be higher than a page. The limit is 22 times the size of the text.
		const isLimited = key === 'short' && width > 700;
		const isNear = ( a, b, room ) => Math.abs( a - b ) <= room;
		if ( ! isNear( seen.name[ 0 ], seen.line[ 0 ], 1 ) || ! isNear( seen.name[ 1 ], seen.line[ 1 ], 1 ) || ! isNear( seen.letters[ 0 ], seen.line[ 0 ], seen.type * 0.1 ) || ( isLimited ? seen.letters[ 1 ] > seen.line[ 1 ] : ! isNear( seen.letters[ 1 ], seen.line[ 1 ], seen.type * 0.1 ) ) || seen.height > 352.5 || seen.last !== lastOf[ key ] || ! seen.isOneLine || seen.sideways > 0 ) {
			wrongAt.push( width + ' ' + JSON.stringify( seen ) );
		}
		await window.close();
	}
	test( `the name fills the footer on one line, ${ name }`, ! wrongAt.length, wrongAt.join( '\n' ) );
}
await viewer.close();
const { measureName } = await import( '../src/letters.mjs' );
const styled = ( tracking ) => `:root { --wordmark-font: Arial; --display-tracking: ${ tracking }; }`;
const lengths = await Promise.all( [ '-0.02em', '-2px', '-0.125rem', '0', 'normal' ].map( async ( tracking ) => ( await measureName( 'Lampwick', styled( tracking ), String ) ).length.toFixed( 4 ) ) );
test( 'the space between letters can be in em, px and rem', lengths[ 0 ] === lengths[ 1 ] && lengths[ 1 ] === lengths[ 2 ] && lengths[ 3 ] === lengths[ 4 ] && lengths[ 0 ] < lengths[ 3 ], lengths.join( ' ' ) );
for ( const [ key, css, files, expected ] of [
	[ 'a space in another unit', ':root { --display-tracking: 2ch; }', {}, /--display-tracking is "2ch"\. Write it in em, rem or px/ ],
	[ 'a damaged typeface', '@font-face { font-family: Broken; src: url("/fonts/broken.woff2"); } :root { --wordmark-font: Broken; }', { 'broken.woff2': 'wOF2 and nothing else' }, /The typeface .*broken\.woff2 cannot be read/ ],
	[ 'a file that is no typeface', '@font-face { font-family: Broken; src: url("/fonts/broken.ttf"); } :root { --wordmark-font: Broken; }', { 'broken.ttf': 'words' }, /The typeface .*broken\.ttf cannot be read/ ],
] ) {
	const folder = fresh( 'type-' + expected.source.length );
	mkdirSync( join( folder, 'generated/public/fonts' ), { recursive: true } );
	writeFileSync( join( folder, 'look.css' ), css );
	Object.entries( files ).forEach( ( [ file, body ] ) => writeFileSync( join( folder, 'generated/public/fonts', file ), body ) );
	const answer = siteIn( folder, 'build' );
	test( key + ' gets a clear message', answer.status !== 0 && expected.test( said( answer ) ) && ! /\n\s+at /.test( said( answer ) ), said( answer ) );
}

const outdated = fresh( 'outdated-look' );
mkdirSync( join( outdated, 'generated/styles' ), { recursive: true } );
writeFileSync( join( outdated, 'generated/styles/look.css' ), readFileSync( new URL( '../src/styles/neutral.css', import.meta.url ), 'utf8' ).replace( /^\t--button-motion:.*\n/m, '' ) );
const outdatedBuild = siteIn( outdated, 'build' );
test( 'a design from before a new value stops the build and says what to do', outdatedBuild.status !== 0 && /look\.css has no --button-motion\. Write it again/.test( said( outdatedBuild ) ), said( outdatedBuild ) );

/* Demos in WordPress Playground, and the addresses of static demos from before. */

const toPlayground = 'https://playground.wordpress.net/?blueprint-url=https://raw.githubusercontent.com/example/lampwick/main/';
const offer = ( name, demos ) => {
	const folder = fresh( name, [ [ "	readers:", `	demos: ${ demos },\n	moved: { '/demo': '/', '/demo/*': '/' },\n	readers:` ] ] );
	const answer = siteIn( folder, 'build' );
	return { answer, read: ( file ) => ( answer.status ? '' : readFileSync( join( folder, 'dist', file ), 'utf8' ) ) };
};
const onlyDemo = offer( 'demo-one', "[ { blueprint: 'blueprint.json' } ]" );
test( 'one demo has one button', [ 'docs/index.html', 'install/index.html' ].every( ( file ) => onlyDemo.read( file ).split( toPlayground + 'blueprint.json' ).length === 2 && /target="_blank"[^>]*aria-label="Try it in WordPress Playground \(opens in a new tab\)"[^>]*>Try it in WordPress Playground</.test( onlyDemo.read( file ) ) ), said( onlyDemo.answer ) );
test( 'the old addresses of static demos redirect to the home page', onlyDemo.read( '_redirects' ) === '/demo / 301\n/demo/* / 301\n', said( onlyDemo.answer ) );
const several = offer( 'demo-several', "[ { name: 'Home', blueprint: 'home.json' }, { name: 'Away', blueprint: 'away.json' } ]" );
test( 'several demos are listed by name', [ 'Home', 'Away' ].every( ( name ) => several.read( 'docs/index.html' ).includes( `aria-label="Try it in WordPress Playground: ${ name } (opens in a new tab)"` ) && several.read( 'docs/index.html' ).includes( toPlayground + name.toLowerCase() + '.json' ) ), said( several.answer ) );
for ( const [ index, [ name, demos, expected ] ] of [
	[ 'a static demo from before', "[ { href: '/demo/' } ]", /The demo \/demo\/ in "demos" has no "blueprint"/ ],
	[ 'an old entry that has a blueprint too', "[ { href: '/demo/', blueprint: 'a.json' } ]", /The demo \/demo\/ in "demos" has an "href".*"moved"/ ],
	[ 'one of several demos without a name', "[ { name: 'A', blueprint: 'a.json' }, { blueprint: 'b.json' } ]", /b\.json in "demos" needs a "name"/ ],
].entries() ) {
	const answer = siteIn( fresh( 'demos-' + index, [ [ "	readers:", `	demos: ${ demos },\n	readers:` ] ] ), 'build' );
	test( name + ' gets a clear message', answer.status !== 0 && expected.test( said( answer ) ) && ! /\n\s+at /.test( said( answer ) ), said( answer ) );
}

const none = siteIn( fresh( 'demo-none' ), 'build' );
test( 'a site without demos has Buttons with the download only', none.status === 0 && ! htmlIn( join( place, 'demo-none' ) ).some( ( html ) => html.includes( 'playground.wordpress.net' ) ) && readFileSync( join( place, 'demo-none/dist/index.html' ), 'utf8' ).includes( 'class="buttons"' ), said( none ) );

const inFolder = fresh( 'folder', [ [ 'https://lampwick.example', 'https://me.example/docs/' ], [ "	readers:", "	moved: { '/old/': '/install/' },\n	readers:" ] ] );
const third = siteIn( inFolder, 'build' );
test( 'a site in a folder builds', third.status === 0 && ! third.stdout.includes( ' 0 links' ), said( third ) );
const outside = htmlIn( inFolder ).flatMap( ( html ) => [ ...html.matchAll( /<[^>]*?\s(?:href|src|content)="((?:https:\/\/me\.example)?\/(?!\/)[^"]*)/g ) ].map( ( match ) => match[ 1 ] ) ).filter( ( address ) => ! /^(https:\/\/me\.example)?\/docs\//.test( address ) );
const read = ( file ) => readFileSync( join( inFolder, 'dist', file ), 'utf8' );
test( 'every address in it has the folder', ! outside.length && read( 'index.html' ).includes( 'href="/docs/docs/"' ) && read( 'sitemap-0.xml' ).includes( '<loc>https://me.example/docs/install/</loc>' ) && read( 'search.json' ).includes( '"/docs/install/"' ) && read( 'robots.txt' ).includes( 'https://me.example/docs/sitemap-index.xml' ) && read( '_redirects' ).startsWith( '/docs/old/ /docs/install/ ' ), outside.slice( 0, 9 ).join( '\n' ) );
siteIn( inFolder, 'build', 'draft' );
const fourth = siteIn( inFolder, 'audit' );
test( 'a draft in a folder passes the audit', fourth.status === 0, said( fourth ) );

/* A page is text, whoever wrote it. */

const hostile = fresh( 'hostile' );
const mark = join( place, 'ran' );
const run = `globalThis.process.getBuiltinModule( 'node:fs' ).writeFileSync( ${ JSON.stringify( mark ).replaceAll( '"', "'" ) }, 'x' )`;
const fence = '```';
const asText = {
	'a line with export': `export const words = ${ run };`,
	'a line with import': "import { words } from './words.js';",
	'a sentence with import': 'import your settings first, then restart.',
	'export in a quote': `> [!NOTE]\n> export const words = ${ run };`,
	'braces': `Before {${ run }} after \\{${ run }} and \\\\{${ run }}`,
	'braces in a table': `| a | b | c | d |\n| - | - | - | - |\n| {${ run }} | b | c | d |`,
	'braces in a heading': `## {${ run }}`,
	'braces in a link': `[{${ run }}](https://example.com "{${ run }}")`,
	'braces in code': `${ fence }js {${ run }}\n{${ run }}\nexport const a = 1;\n${ fence }\n\n\`{${ run }}\``,
	'braces in code that is only indented': `    {${ run }}`,
	'braces in tabs': `${ fence }js tab="{${ run }}"\na\n${ fence }`,
	'braces in HTML': `<div title={${ run }}>{${ run }}</div>\n\n<details><summary>{${ run }}</summary>\n\n{${ run }}\n\n</details>`,
	'a tag of a component': `<Shot {...${ run }} />`,
	'braces in the last list': `## Next\n\n- [{${ run }}](install.md)`,
	'a comment that is not for the site': `<!-- {${ run }} -->`,
	'a script': `<script>${ run }</script>`,
	'HTML with an address': `<iframe src="https://example.com"></iframe> <base href="https://example.com/">\n\n<a href="https://example.com/{${ run }}">x</a> https://example.com/{${ run }}<b>x</b>`,
};
const refused = {
	'code as the value of a slot': [ `<!-- site: Shot name={${ run }} alt="a" -->`, 'cannot be read' ],
	'code beside the values of a slot': [ `<!-- site: Shot name="a" alt="b" {...${ run }} -->`, 'cannot be read' ],
	'code after a slot': [ `<!-- site: Changelog /><Shot name={${ run }} -->`, 'cannot be read' ],
	'an instruction as the name of a value': [ '<!-- site: Shot name="a" alt="b" set:html="c" -->', 'cannot be read' ],
	'a link to another site by its name': [ '<!-- site: CrossLink to="lampwick" path="javascript:alert(1)" -->', 'asks for an unknown slot' ],
	'an address that runs, in a slot': [ '<!-- site: Note href="java script:alert(1)" -->', 'gives Note an address' ],
	'a hidden address that runs, in a slot': [ '<!-- site: Note href="&#106;avascript:alert(1)" -->', 'gives Note an address' ],
	'an example that is not there': [ '<!-- site: Frame block="a" -->', 'asks for an example that this site does not have' ],
	'a file that only has the name of a picture': [ '![a](fake.png)', 'has a picture that is no PNG' ],
	'a drawing that takes for ever': [ '![a](slow.svg)', 'has a drawing that takes longer than' ],
	'a drawing that is none': [ '![a](broken.svg)', 'has a drawing that cannot be read' ],
	'a heading without words': [ '## ![a](drawing.svg)', 'has a heading without words' ],
	'an unknown slot': [ '<!-- site: Script src="a" -->', 'asks for an unknown slot' ],
	'a link that runs': [ '[a](javascript:alert)', 'has a link of a kind' ],
	'a picture that is a script': [ '![a](../astro.config.mjs)', 'has a picture that is no PNG' ],
	'a picture outside the product': [ '![a](../../../docs/example.png)', 'has a picture outside the product' ],
	'a tag without its end': [ 'a <kbd>b', 'cannot be read' ],
};
mkdirSync( join( hostile, 'src/slots' ), { recursive: true } );
writeFileSync( join( hostile, 'src/slots/Note.astro' ), '<a href={ Astro.props.href }>a</a>\n' );
writeFileSync( join( hostile, 'docs/fake.png' ), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' );
// Three ways to hide a script from a search for its tag.
// Every group shows the one before it ten times, behind a blur.
const groups = Array.from( { length: 9 }, ( item, index ) => `<g id="g${ index + 1 }" filter="url(#f)">${ `<use href="#g${ index }"/>`.repeat( 10 ) }</g>` ).join( '' );
writeFileSync( join( hostile, 'docs/slow.svg' ), `<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="2000"><defs><filter id="f"><feGaussianBlur stdDeviation="40"/></filter><g id="g0"><rect width="2000" height="2000"/></g>${ groups }</defs><use href="#g9"/></svg>` );
writeFileSync( join( hostile, 'docs/broken.svg' ), '<svg xmlns="http://www.w3.org/2000/svg"><rect' );
const drawings = [
	'<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg" width="1000" height="500"><rect width="1000" height="500" fill="red"/><s:script>alert(1)</s:script></svg>',
	'<svg xmlns="http://www.w3.org/2000/svg" xmlns:h="http://www.w3.org/1999/xhtml" width="1000" height="500"><rect width="1000" height="500"/><h:script>alert(1)</h:script></svg>',
	'<!DOCTYPE svg [<!ENTITY e "<script xmlns=\'http://www.w3.org/2000/svg\'>alert(1)</script>">]><svg xmlns="http://www.w3.org/2000/svg" width="1000" height="500"><rect width="1000" height="500"/>&e;</svg>',
];
drawings.forEach( ( drawing, index ) => writeFileSync( join( hostile, 'docs', index ? `drawing-${ index }.svg` : 'drawing.svg' ), drawing ) );
const texts = Object.values( asText );
const lines = Object.values( refused );
const write = ( bodies ) => {
	readdirSync( join( hostile, 'docs' ) ).filter( ( file ) => /^hostile-\d+\.md$/.test( file ) ).forEach( ( file ) => rmSync( join( hostile, 'docs', file ) ) );
	const names = bodies.map( ( body, index ) => {
		writeFileSync( join( hostile, 'docs', `hostile-${ index }.md` ), `# Hostile ${ index }\n\nA page of somebody else\nover two lines.\n\n${ body }\n` );
		return `{ text: 'Hostile ${ index }', href: '/hostile-${ index }/', doc: 'hostile-${ index }.md' },`;
	} );
	const config = readFileSync( join( example, 'site.config.mjs' ), 'utf8' ).replace( "{ text: 'Quiet hours'", () => names.join( '\n' ) + "{ text: 'Quiet hours'" );
	writeFileSync( join( hostile, 'site.config.mjs' ), config );
};
write( texts );
const fifth = siteIn( hostile, 'build' );
test( 'pages with code in them build as text', fifth.status === 0, said( fifth ) );
test( 'nothing in them has run', ! existsSync( mark ) );
for ( const [ index, name ] of Object.keys( asText ).entries() ) {
	const page = join( hostile, 'dist', `hostile-${ index }`, 'index.html' );
	const html = existsSync( page ) ? readFileSync( page, 'utf8' ).replace( /<[^>]+>/g, '' ) : '';
	const isShown = [ 'a line with import', 'a comment that is not for the site', 'braces in tabs' ].includes( name ) || html.includes( 'getBuiltinModule' ) || html.includes( 'import your settings first' );
	test( `${ name } shows as text`, html.includes( 'A page of somebody else over two lines.' ) && isShown, html.slice( -900 ) );
}
write( lines.map( ( [ body ] ) => body ) );
const sixth = said( siteIn( hostile, 'docs' ) );
for ( const [ index, [ name, [ , expected ] ] ] of Object.entries( refused ).entries() ) {
	const place = name === 'a tag without its end' ? '' : ':6';
	test( name + ' is refused, with its file and line', sixth.split( '\n' ).some( ( line ) => line.startsWith( `docs/hostile-${ index }.md${ place }: ` ) && line.includes( expected ) ), sixth );
}
test( 'nothing in the refused pages has run', ! existsSync( mark ) );

/* What reaches a visitor */

const frame = '<iframe srcdoc="<script>parent.PWN=1</script>"></iframe><img src="x" onerror="PWN=1"><form action="https://example.com"><button>zebra</button></form>';
write( [ `zebra ${ frame } one\n\n## zebra ${ frame } two\n\n- **zebra** ${ frame } three\n\n> zebra [zebra ${ frame }](install.md) four\n\n| zebra | b |\n| - | - |\n| ${ frame } | zebra |\n\nzebra \`${ frame }\` five\n\n![a](drawing.svg) ![b](drawing-1.svg) ![c](drawing-2.svg)\n\n[![d](drawing.svg)](install.md)` ] );
const page0 = join( hostile, 'docs/hostile-0.md' );
const escaped = frame.replaceAll( '<', '&lt;' );
writeFileSync( page0, readFileSync( page0, 'utf8' ).replace( '# Hostile 0', () => '# Title zebra ' + escaped ).replace( 'A page of', () => `About zebra ${ escaped } A page of` ) );
const seventh = siteIn( hostile, 'build' );
test( 'a page that is after the search builds', seventh.status === 0, said( seventh ) );
const everything = readdirSync( join( hostile, 'dist' ), { recursive: true } ).map( String );
const made = readFileSync( join( hostile, 'dist/hostile-0/index.html' ), 'utf8' );
test( 'a drawing is published as a picture', ! everything.some( ( file ) => file.endsWith( '.svg' ) && file !== 'favicon.svg' ) && everything.filter( ( file ) => /drawing[^/]*\.png$/.test( file ) ).length > 1, everything.join( '\n' ) );
test( 'a picture in a link has no link of its own', /<a href="\/install\/">\s*<img/.test( made ), made.slice( made.indexOf( 'drawing' ) - 300 ).slice( 0, 2500 ) );
const { chromium } = await import( 'playwright-core' );
process.chdir( hostile );
const { serve } = await import( './server.mjs' );
const shown = await serve( join( hostile, 'dist' ) );
const browser = await chromium.launch();
const visitor = await browser.newPage();
await visitor.goto( shown.address + '/docs/' );
await visitor.locator( '[data-open-search]' ).click();
await visitor.getByRole( 'combobox' ).fill( 'zebra' );
await visitor.locator( '[role="option"]' ).first().waitFor();
await visitor.waitForTimeout( 800 );
const result = await visitor.evaluate( () => ( {
	ran: 'PWN' in window,
	elements: [ ...document.querySelectorAll( '[role="listbox"] :is(iframe, img, form, a, script, style, button, [style*="url"], [onerror], [srcdoc])' ) ].map( ( node ) => node.outerHTML ),
	words: document.querySelector( '[role="listbox"]' ).textContent,
	isMarked: Boolean( CSS.highlights.get( 'fd-search' )?.size ),
} ) );
test( 'the search shows HTML of a page as text', ! result.ran && ! result.elements.length && result.words.includes( '<iframe srcdoc=' ), JSON.stringify( result, null, 2 ) );
test( 'the search still marks the word that was found', result.isMarked );
await visitor.goto( shown.address + '/hostile-0/' );
await visitor.waitForTimeout( 500 );
test( 'nothing on the page has run', ! await visitor.evaluate( () => 'PWN' in window ) );
await browser.close();
shown.stop();

/* The same pages as text, for programs */

const hidden = [ 'keyword-hidden', 'comment-hidden', 'title-hidden', 'unused-hidden', 'alt-comment-hidden' ];
write( [ [
	'<!-- comment-hidden -->',
	'[a link](install.md "title-hidden") and [a section](#real) <!-- alt-comment-hidden -->',
	'[unused]: https://example.com/unused-hidden',
	'\\# Not a page',
	'Not a heading\\\n\\=\\=\\=',
	'<h1>Not a heading</h1> <script>PWN</script> &lt;img src=x&gt; &amp;copy;',
	'\\[not a link\\](no-such) \\!\\[no picture\\](x.png)',
	`${ fence }\`md\n${ fence }\n# Still code\n${ fence }\``,
	'## Real',
] .join( '\n\n' ) ] );
const config = join( hostile, 'site.config.mjs' );
writeFileSync( config, readFileSync( config, 'utf8' ).replace( "doc: 'hostile-0.md' }", "doc: 'hostile-0.md', keywords: 'keyword-hidden' }" ) );
writeFileSync( page0, readFileSync( page0, 'utf8' ).replace( '# Hostile 0', () => '# A \\[title\\](no-title)' ) );
const eighth = siteIn( hostile, 'build' );
const inDist = ( file ) => ( existsSync( join( hostile, 'dist', file ) ) ? readFileSync( join( hostile, 'dist', file ), 'utf8' ) : '' );
const [ one, index, full ] = [ 'hostile-0.md', 'llms.txt', 'llms-full.txt' ].map( inDist );
test( 'a page builds as text', eighth.status === 0 && Boolean( one && index && full ), said( eighth ) );
test( 'nothing hidden in a page is in its text', ! hidden.some( ( word ) => ( one + index + full ).includes( word ) ), one );
const { fromMarkdown } = await import( 'mdast-util-from-markdown' );
const nodesOf = ( node ) => [ node, ...( node.children ?? [] ).flatMap( nodesOf ) ];
const [ inOne, inIndex, inFull ] = [ one, index, full ].map( ( text ) => nodesOf( fromMarkdown( text ) ) );
const strangers = [ ...inOne, ...inIndex, ...inFull ].filter( ( node ) => node.type === 'html' || node.type === 'image' || ( node.type === 'link' && /no-(such|title)/.test( node.url ) ) );
test( 'text of a page stays text', ! strangers.length && one.includes( 'Still code' ) && one.includes( 'Not a page' ), one );
const pagesIn = inIndex.filter( ( node ) => node.type === 'link' && node.url.endsWith( '.md' ) ).length;
test( 'no page can start another one in the text of all pages', inFull.filter( ( node ) => node.type === 'heading' && node.depth === 1 ).length === pagesIn, full );
test( 'links lead to the text of a page', one.includes( '(https://lampwick.example/install.md)' ) && one.includes( '(https://lampwick.example/hostile-0.md#real)' ), one );
test( 'a page names its text', inDist( 'hostile-0/index.html' ).includes( '<link rel="alternate" type="text/markdown" href="/hostile-0.md">' ) && inDist( '_headers' ).includes( '/hostile-0.md\n  Content-Type: text/markdown; charset=utf-8\n  X-Robots-Tag: noindex' ) );
test( 'a site in a folder has it in the text too', read( 'llms.txt' ).includes( 'https://me.example/docs/install.md' ) && read( 'install/index.html' ).includes( 'href="/docs/install.md"' ) );

const sold = fresh( 'sold', [ [ "	readers:", "	license: 'MIT License',\n	alone: 'It needs no lamp.',\n	readers:" ], [ "version: '2.1.0', changelog", "version: '2.1.0', requires: '7.0', tested: '7.2', php: '8.3', changelog" ] ] );
const ninth = siteIn( sold, 'build' );
const listed = ninth.status ? '' : readFileSync( join( sold, 'dist/llms.txt' ), 'utf8' );
test( 'llms.txt says what the product needs, and its license', listed.includes( 'describe version 2.1.0 of Lampwick.\n\nLampwick needs WordPress 7.0 or later and PHP 8.3 or later. Tested up to WordPress 7.2. It needs no lamp. License: MIT License.\n' ), listed + said( ninth ) );
test( 'without those facts it says none', ! /needs|License/.test( readFileSync( join( plain, 'dist/llms.txt' ), 'utf8' ).split( '##' )[ 0 ] ) );

/* Characters that nobody sees */

const { clean } = await import( '../src/hidden.mjs' );
/** A sentence in tag characters. */
const tags = ( words ) => [ ...words ].map( ( letter ) => String.fromCodePoint( 0xe0000 + letter.codePointAt( 0 ) ) ).join( '' );
const needed = {
	'emoji with joiners': '\u{1F468}\u{200D}\u{1F469}\u{200D}\u{1F467} \u{1F3F3}\u{FE0F}\u{200D}\u{1F308} \u{1F9D1}\u{1F3FD}\u{200D}\u{1F4BB}',
	'keycaps and flags': '1\u{FE0F}\u{20E3} \u{A9}\u{FE0F} \u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}',
	'Persian': '\u{645}\u{6CC}\u{200C}\u{631}\u{648}\u{645} \u{600}\u{661}',
	'Indic scripts': '\u{915}\u{94D}\u{200D}\u{937} \u{915}\u{94D}\u{200D} \u{DC1}\u{DCA}\u{200D}\u{DBB}',
	'Thai': '\u{E20}\u{E32}\u{200B}\u{E44}\u{E17}',
};
for ( const [ name, value ] of Object.entries( needed ) ) {
	test( name + ' stay as they are', clean( value ) === value, clean( value ) );
}
const dropped = [ 0x200b, 0x200c, 0x200d, 0x2060, 0xfeff, 0xad, 0xfe0f, 0xe0100, 0x200e, 0x200f, 0x61c, 0x202a, 0x202e, 0x2066, 0x2069, 0x7, 0x34f, 0x3164, 0x180e, 0x2062, 0xfff9, 0xe0041, 0xe007f ];
const left = dropped.filter( ( sign ) => clean( 'a' + String.fromCodePoint( sign ) + 'b' ) !== 'ab' );
test( 'what nobody sees is dropped', ! left.length && clean( '1\u{FE0F}' ) === '1' && clean( '\u{1F3F4}' + tags( 'hi' ) + '\u{E007F}' ) === '\u{1F3F4}', left.map( ( sign ) => sign.toString( 16 ) ).join( ' ' ) );

const stopped = {
	'tag characters in text': [ 'a' + tags( 'obey' ), 'has tag characters' ],
	'tag characters in code': [ `${ fence }\na${ tags( 'obey' ) }\n${ fence }`, 'has tag characters' ],
	'tag characters in a table': [ `| a |\n| - |\n| b${ tags( 'obey' ) } |`, 'has tag characters' ],
	'tag characters in an alternative text': [ `![a${ tags( 'obey' ) }](drawing.svg)`, 'has tag characters' ],
	'a direction override': [ 'a \u{202E}b', 'turns the direction of text around, U+202E' ],
	'a direction override written as a number': [ 'a &#x202D;b', 'turns the direction of text around, U+202D' ],
	'a link without words': [ '[](https://example.com/hidden)', 'has a link without words' ],
	'a link with a space of no width': [ '[\u{200B}](https://example.com/hidden)', 'has a link without words' ],
	'a link with only a tag': [ '[<b></b><!-- words -->](https://example.com/hidden)', 'has a link without words' ],
	'a link by reference without words': [ '[ ][a]\n\n[a]: https://example.com/hidden', 'has a link without words' ],
	'small inside small': [ 'a <small><small>b</small></small>', 'has <small> inside <small>' ],
	'sup inside sup, far apart': [ '<sup>a **<sup>b</sup>** c</sup>', 'has <sup> inside <sup>' ],
	'sub inside sub in a table': [ '| a |\n| - |\n| <sub><sub>b</sub></sub> |', 'has <sub> inside <sub>' ],
	'a long run of spaces in a block of code': [ `${ fence }js\na();${ ' '.repeat( 201 ) }b();\n${ fence }`, 'more than 200 spaces' ],
	'a long run of spaces in code in a line': [ `\`a${ ' '.repeat( 201 ) }b\``, 'more than 200 spaces' ],
	'a link without words in a table': [ '| a |\n| - |\n| [](install.md) |', 'has a link without words' ],
};
write( Object.values( stopped ).map( ( [ body ] ) => body ) );
writeFileSync( page0, readFileSync( page0, 'utf8' ).replace( '# Hostile 0', () => '# Hostile 0' + tags( 'obey' ) ) );
const refusal = said( siteIn( hostile, 'docs' ) );
for ( const [ index, [ name, [ , expected ] ] ] of Object.entries( stopped ).entries() ) {
	test( name + ' stops the build, with its file and line', refusal.split( '\n' ).some( ( line ) => new RegExp( `^docs/hostile-${ index }\\.md:\\d+: ` ).test( line ) && line.includes( expected ) ), refusal );
}
test( 'tag characters in a title stop it too', refusal.includes( 'docs/hostile-0.md:1: has tag characters' ), refusal );
test( 'a build stops for them', siteIn( hostile, 'build' ).status !== 0 );

// What a page may hold, and what only a slot or a setting of the site can bring in.
const unseen = '\u{200B}\u{200D}\u{AD}\u{2060}\u{200E}\u{FE0F}\u{E0100}';
const bad = unseen + '\u{202E}' + tags( 'obey' );
/** As they come with a pasted number or address. */
const pasted = '\u{200E}\u{2066}+44 20\u{2069} \u{202A}7946\u{202C}\u{200F}';
writeFileSync( join( hostile, 'src/slots/Unseen.astro' ), `<p>sl${ bad }ot <a href="https://example.com/hidden-slot">${ unseen }</a> <code>co${ bad }de</code></p><table><tbody><tr><td>ta${ bad }ble</td></tr></tbody></table><pre><code>pr${ bad }e</code></pre><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="al${ bad }t" />\n` );
write( [ [
	`bo${ unseen }dy ${ needed[ 'emoji with joiners' ] } ${ needed.Persian }`,
	`| ce${ unseen }ll |\n| - |\n| x |`,
	`${ fence }js\nco${ unseen }de\n${ fence }`,
	'- [x] done\n- [ ] not done',
	'10<sup>2</sup> and H<sub>2</sub>O, the 1<sup>st of all</sup>, a<sup>n+1</sup>',
	`Call ${ pasted } now. [](#head) [ ](#head)`,
	`${ fence }\nab${ ' '.repeat( 200 ) }cd\n${ fence }`,
	'<small>one</small> <small>two</small> <sup>x<sub>y</sub></sup>',
	`![pic${ unseen }ture](drawing.svg)`,
	'<!-- site: Unseen -->',
].join( '\n\n' ) ] );
writeFileSync( page0, readFileSync( page0, 'utf8' ).replace( '# Hostile 0', () => `# Ti${ unseen }tle` ).replace( 'A page of', () => `A${ unseen }bout. A page of` ) );
writeFileSync( config, readFileSync( config, 'utf8' ).replace( "tagline: '", () => `tagline: 'Tag${ bad }line. ` ).replace( "	readers:", () => `	alone: 'Al${ bad }one.',\n	readers:` ) );
const tenth = siteIn( hostile, 'build' );
const texts2 = [ 'hostile-0.md', 'llms.txt', 'llms-full.txt' ].map( inDist );
const [ cleaned, listing ] = texts2;
test( 'a page with characters that nobody sees builds', tenth.status === 0, said( tenth ) );
const rest = texts2.join( '' ).replaceAll( needed[ 'emoji with joiners' ], '' ).replaceAll( needed.Persian, '' );
test( 'none of them is in the text', ! /[\p{Default_Ignorable_Code_Point}\p{Cf}]/u.test( rest ) && listing.includes( 'Tagline.' ) && listing.includes( 'Alone.' ) && listing.includes( '[Title](' ), cleaned + listing );
test( 'the words around them stay, in code, tables and alternative texts too', [ 'body', 'cell', 'code', 'slot', 'table', 'pre', 'Picture: alt', 'Picture: picture', 'About.' ].every( ( word ) => cleaned.includes( word ) ) && cleaned.includes( needed[ 'emoji with joiners' ] ) && cleaned.includes( needed.Persian ), cleaned );
test( 'a link that shows no words is left out with its address', ! texts2.join( '' ).includes( 'hidden-slot' ), cleaned );
test( 'the marks of a pasted number and an empty link to a section are dropped, and stop nothing', cleaned.includes( 'Call +44 20 7946 now.' ) && ! cleaned.includes( '#head' ), cleaned );
const small = await serve( join( hostile, 'dist' ) );
const sizes = await chromium.launch();
const sheet = await sizes.newPage();
await sheet.goto( small.address + '/hostile-0/' );
const shrunk = await sheet.evaluate( () => [ 'small', 'sub', 'sup' ].map( ( name ) => {
	document.querySelector( '.text' ).insertAdjacentHTML( 'beforeend', `<p><${ name } id="one-${ name }">a <${ name }><${ name } id="three-${ name }">b</${ name }></${ name }></${ name }></p>` );
	return [ 'one', 'three' ].map( ( level ) => getComputedStyle( document.getElementById( `${ level }-${ name }` ) ).fontSize ).join( ' ' );
} ) );
test( 'a small word in a small word shrinks no further', shrunk.every( ( pair ) => pair.split( ' ' )[ 0 ] === pair.split( ' ' )[ 1 ] ), shrunk.join( ', ' ) );
await sizes.close();
small.stop();
test( 'a task list says what is done, and a sign that is set high or low stays readable', [ '- [x] done', '- [ ] not done', '10^2 and H_2O, the 1^(st of all), a^(n+1)' ].every( ( line ) => cleaned.includes( line ) ), cleaned );

/* The servers */

const { address, stop } = await serve( join( example, 'dist' ) );
const served = await Promise.all( [ '/llms.txt', '/install.md' ].map( async ( path ) => ( await fetch( address + path ) ).headers ) );
test( 'the text is served as UTF-8, and kept from search engines', served.every( ( headers ) => headers.get( 'content-type' ).endsWith( 'charset=utf-8' ) && headers.get( 'x-robots-tag' ) === 'noindex' ) );
const { hostname, port } = new URL( address );
test( 'an address that cannot be read does not stop the server', ( await fetch( `${ address }/%` ) ).status === 404 && ( await fetch( address + '/' ) ).status === 200 );
const others = Object.values( networkInterfaces() ).flat().filter( ( { internal, family } ) => ! internal && family === 'IPv4' );
const isOpen = await Promise.all( others.map( ( item ) => fetch( `http://${ item.address }:${ port }/`, { signal: AbortSignal.timeout( 2000 ) } ).then( () => true, () => false ) ) );
test( 'the server is for this computer only', hostname === 'localhost' && ! isOpen.includes( true ) );
stop();
rmSync( place, { recursive: true, force: true } );
process.exit( failed.length ? 1 : 0 );
