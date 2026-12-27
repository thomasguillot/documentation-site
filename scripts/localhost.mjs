// Loaded into WordPress Playground, which has no option for this: its server signs everybody in as the administrator, so it must not be
// open to the network.
import { Server } from 'node:net';

const { listen } = Server.prototype;
Server.prototype.listen = function ( first, ...rest ) {
	if ( first && typeof first === 'object' && 'port' in first ) {
		return listen.call( this, { ...first, host: '127.0.0.1' }, ...rest );
	}
	return /^\d+$/.test( first ) ? listen.call( this, first, '127.0.0.1', ...rest.filter( ( item ) => typeof item !== 'string' ) ) : listen.call( this, first, ...rest );
};
