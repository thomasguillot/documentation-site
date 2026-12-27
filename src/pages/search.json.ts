import type { APIRoute } from 'astro';
import { site } from '../lib/site';
import { createSearchAPI, type AdvancedIndex } from 'fumadocs-core/search/server';

const files = import.meta.glob< { default: AdvancedIndex[] } >( '/generated/search.json', { eager: true } );

export const GET: APIRoute = () => createSearchAPI( 'advanced', { language: 'english', indexes: ( Object.values( files )[ 0 ]?.default ?? [] ).map( ( page ) => ( { ...page, url: site.base + page.url, id: page.url } ) ) } ).staticGET();
