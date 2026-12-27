// Runs a command of Astro in the folder of the site, wherever npm put it.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire( import.meta.url );
export function astro( ...args ) {
	const path = require.resolve( 'astro/package.json' );
	const { bin } = require( path );
	return spawnSync( process.execPath, [ join( dirname( path ), bin.astro ?? bin ), ...args ], { stdio: 'inherit', env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' } } ).status ?? 1;
}
