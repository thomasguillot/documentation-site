for ( const button of document.querySelectorAll< HTMLButtonElement >( '[data-copy]' ) ) {
	button.hidden = false;
	button.addEventListener( 'click', async () => {
		await navigator.clipboard.writeText( button.closest( 'figure' )!.querySelector( 'pre' )!.textContent!.trimEnd() );
		button.textContent = 'Copied';
		setTimeout( () => ( button.textContent = 'Copy' ), 2000 );
	} );
}

document.querySelectorAll< HTMLElement >( '[data-tabs]' ).forEach( ( box, index ) => {
	const panels = [ ...box.querySelectorAll< HTMLElement >( ':scope > [data-tab]' ) ];
	const list = document.createElement( 'div' );
	list.className = 'picker tabs__list';
	list.setAttribute( 'role', 'tablist' );
	const tabs = panels.map( ( panel, position ) => {
		const tab = document.createElement( 'button' );
		tab.type = 'button';
		tab.id = `tab-${ index }-${ position }`;
		tab.textContent = panel.dataset.tab!;
		tab.setAttribute( 'role', 'tab' );
		panel.id = `panel-${ index }-${ position }`;
		tab.setAttribute( 'aria-controls', panel.id );
		panel.setAttribute( 'role', 'tabpanel' );
		panel.setAttribute( 'aria-labelledby', tab.id );
		return tab;
	} );
	const pick = ( chosen: number ) => tabs.forEach( ( tab, position ) => {
		tab.setAttribute( 'aria-selected', String( position === chosen ) );
		tab.tabIndex = position === chosen ? 0 : -1;
		panels[ position ].hidden = position !== chosen;
	} );
	list.addEventListener( 'click', ( event ) => {
		const position = tabs.indexOf( event.target as HTMLButtonElement );
		if ( position !== -1 ) {
			pick( position );
		}
	} );
	list.addEventListener( 'keydown', ( event ) => {
		const step = { ArrowRight: 1, ArrowLeft: -1 }[ event.key ];
		if ( step ) {
			const next = ( tabs.indexOf( document.activeElement as HTMLButtonElement ) + step + tabs.length ) % tabs.length;
			pick( next );
			tabs[ next ].focus();
		}
	} );
	list.append( ...tabs );
	box.prepend( list );
	box.classList.add( 'is-ready' );
	pick( 0 );
} );

document.querySelector( '.docs-nav' )?.addEventListener( 'toggle', ( event ) => {
	if ( ( event as ToggleEvent ).newState === 'open' ) {
		( event.target as HTMLElement ).querySelector( '[aria-current]' )?.scrollIntoView( { block: 'center' } );
	}
} );

const links = new Map( [ ...document.querySelectorAll< HTMLAnchorElement >( '#nd-toc a' ) ].map( ( link ) => [ decodeURIComponent( link.hash.slice( 1 ) ), link ] ) );
const headings = [ ...links.keys() ].map( ( id ) => document.getElementById( id )! ).filter( Boolean );
if ( headings.length ) {
	const mark = () => {
		const passed = headings.filter( ( heading ) => heading.getBoundingClientRect().top < innerHeight / 3 );
		const now = innerHeight + scrollY >= document.documentElement.scrollHeight - 2 ? headings.at( -1 ) : passed.at( -1 ) ?? headings[ 0 ];
		links.forEach( ( link, id ) => ( id === now!.id ? link.setAttribute( 'aria-current', 'location' ) : link.removeAttribute( 'aria-current' ) ) );
	};
	new IntersectionObserver( mark, { threshold: [ 0, 1 ], rootMargin: '0px 0px -66% 0px' } ).observe( headings[ 0 ] );
	addEventListener( 'scroll', mark, { passive: true } );
	mark();
}
