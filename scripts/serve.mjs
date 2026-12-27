// Serves the last draft on the port of the site. PORT takes another one.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadSite, output, root } from '../src/config.mjs';
import { serve } from './server.mjs';

const { name, port } = await loadSite();
const folder = join( root, output );
if ( ! existsSync( folder ) ) {
	console.error( 'There is no draft. Run "npm run draft".' );
	process.exit( 1 );
}
const { address } = await serve( folder, Number( process.env.PORT ?? port ) );
console.log( `${ name }: ${ address }/` );
