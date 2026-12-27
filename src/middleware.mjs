import { withBase } from './address.mjs';

const base = import.meta.env.BASE_URL.replace( /\/$/, '' );
export async function onRequest( context, next ) {
	const response = await next();
	return response.headers.get( 'content-type' )?.startsWith( 'text/html' ) ? new Response( withBase( await response.text(), base ), response ) : response;
}
