// Builds the site and checks it. With DRAFT=1 it is a draft.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDraft, loadSite } from '../src/config.mjs';
import { fingerprint, passFile } from '../src/files.mjs';
import { needName } from '../src/name.mjs';
import { astro } from './astro.mjs';

const run = ( script ) => spawnSync( process.execPath, [ fileURLToPath( new URL( script, import.meta.url ) ) ], { stdio: 'inherit' } ).status ?? 1;
const site = await loadSite();
const { slug, sources } = site;
await needName( site );
// Docs in this very folder have no version to wait for.
if ( sources[ slug ]?.folder && run( 'docs.mjs' ) ) {
	process.exit( 1 );
}
const source = fingerprint();
if ( ! isDraft ) {
	rmSync( passFile, { force: true } );
}
const status = astro( 'build', '--silent' ) || run( 'check.mjs' );
if ( ! status && ! isDraft ) {
	mkdirSync( dirname( passFile ), { recursive: true } );
	writeFileSync( passFile, source );
}
process.exit( status );
