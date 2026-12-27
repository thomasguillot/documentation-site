// Shows the draft while somebody writes. PORT takes another port than that of the site.
import { loadSite } from '../src/config.mjs';
import { astro } from './astro.mjs';

const { port } = await loadSite();
process.exit( astro( 'dev', '--port', String( process.env.PORT ?? port ) ) );
