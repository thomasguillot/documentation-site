// Shows the draft while somebody writes. PORT takes another port than that of the site.
import { loadSite } from '../src/config.mjs';
import { needName } from '../src/name.mjs';
import { astro } from './astro.mjs';

const site = await loadSite();
const { port } = site;
await needName( site );
process.exit( astro( 'dev', '--port', String( process.env.PORT ?? port ) ) );
