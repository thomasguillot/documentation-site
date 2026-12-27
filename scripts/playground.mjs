// Throwaway WordPress sites and a browser for the scripts that take pictures.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

export { default as sharp } from 'sharp';
export { chromium };

const port = process.env.PORT ?? '9474';
export const origin = `http://127.0.0.1:${ port }`;

let server;
let folder;
let browser;
const stop = () => {
	try {
		process.kill( -server.pid );
	} catch {}
	if ( folder ) {
		rmSync( folder, { recursive: true, force: true, maxRetries: 5 } );
	}
};
process.on( 'exit', stop );

/** Starts a site. Mounts are pairs of a path here and one in wp-content. */
export async function open( steps, mounts, { login = true } = {} ) {
	folder = mkdtempSync( join( tmpdir(), 'site-' ) );
	const blueprint = join( folder, 'blueprint.json' );
	writeFileSync( blueprint, JSON.stringify( { steps } ) );
	server = spawn( 'npx', [ '-y', '@wp-playground/cli@3.1.72', 'server', '--port=' + port, '--php=8.3', '--wp=7.2', '--login=' + login, '--blueprint=' + blueprint, ...mounts.map( ( [ from, to ] ) => `--mount=${ from }:/wordpress/wp-content/${ to }` ) ], { stdio: [ 'ignore', 'pipe', 'inherit' ], detached: true, env: { ...process.env, TMPDIR: folder, NODE_OPTIONS: `${ process.env.NODE_OPTIONS ?? '' } --import=${ new URL( './localhost.mjs', import.meta.url ).href }` } } );
	await new Promise( ( ready, fail ) => {
		server.stdout.on( 'data', ( data ) => String( data ).includes( 'Ready!' ) && ready() );
		server.on( 'exit', () => fail( new Error( 'WordPress did not start' ) ) );
	} );
}

export async function close() {
	server.removeAllListeners( 'exit' );
	stop();
	while ( await fetch( origin, { redirect: 'manual' } ).then( () => true, () => false ) ) {
		await new Promise( ( done ) => setTimeout( done, 500 ) );
	}
}

export async function visit( width, height, scale, task ) {
	browser ??= await chromium.launch();
	const context = await browser.newContext( { viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce' } );
	const page = await context.newPage();
	page.setDefaultTimeout( 15000 );
	try {
		await page.goto( origin + '/wp-admin/' );
		return await task( page, context );
	} finally {
		await context.close();
	}
}

export const finish = ( failed ) => {
	if ( failed.length ) {
		console.error( 'Not taken: ' + failed.join( ', ' ) );
	}
	process.exit( failed.length ? 1 : 0 );
};

/** Opens a page of the site as a visitor sees it, with everything loaded. */
export async function show( page, path ) {
	await page.goto( new URL( path, origin ).href );
	await page.addStyleTag( { content: '#wpadminbar{display:none!important}html{margin-top:0!important}' } );
	await page.evaluate( async () => {
		for ( let y = 0; y < document.body.scrollHeight; y += 500 ) {
			scrollTo( 0, y );
			await new Promise( ( done ) => setTimeout( done, 60 ) );
		}
		scrollTo( 0, 0 );
		await document.fonts.ready;
	} );
	await page.waitForTimeout( 400 );
}

export const api = ( page, path, method = 'GET', data ) => page.evaluate( ( request ) => window.wp.apiFetch( request ), { path, method, data } );

/** Opens an editor without its guides and without the admin bar. */
export async function editor( page, path ) {
	await page.goto( origin + path );
	await page.waitForFunction( () => window.wp?.data?.select( 'core/block-editor' ), null, { timeout: 60000 } );
	await page.addStyleTag( { content: '#wpadminbar{display:none!important}html.wp-toolbar{padding-top:0!important}.interface-interface-skeleton,.edit-site-layout{top:0!important}:root{--wp-admin--admin-bar--height:0px!important}' } );
	await page.waitForTimeout( 3000 );
	await page.evaluate( () => {
		const { set } = window.wp.data.dispatch( 'core/preferences' );
		for ( const scope of [ 'core/edit-post', 'core/edit-site' ] ) {
			for ( const guide of [ 'welcomeGuide', 'welcomeGuideStyles', 'welcomeGuidePage', 'welcomeGuideTemplate' ] ) {
				set( scope, guide, false );
			}
		}
		set( 'core', 'enableChoosePatternModal', false );
	} );
	await page.keyboard.press( 'Escape' );
	await page.waitForTimeout( 3000 );
}
