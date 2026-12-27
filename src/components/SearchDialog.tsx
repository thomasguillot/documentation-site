import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useStaticSearch } from 'fumadocs-core/search/client/orama-static';
import {
	SearchDialog,
	SearchDialogClose,
	SearchDialogContent,
	SearchDialogHeader,
	SearchDialogIcon,
	SearchDialogInput,
	SearchDialogList,
	SearchDialogOverlay,
} from 'fumadocs-ui/components/dialog/search';
import { RootProvider } from 'fumadocs-ui/provider/astro';
import { plainResults } from '../lib/results';

let show: ( ( open: boolean ) => void ) | undefined;

function Search( { name }: { name: string } ) {
	const [ open, setOpen ] = useState( true );
	const search = useStaticSearch( { from: import.meta.env.BASE_URL.replace( /\/$/, '' ) + '/search.json' } );
	show = setOpen;
	// The words that help to find a page are not for reading.
	const items = search.data?.items && plainResults( search.data.items.filter( ( item ) => ! JSON.stringify( item ).includes( 'Keywords: ' ) ) );
	return (
		<SearchDialog { ...search } open={ open } onOpenChange={ setOpen }>
			<SearchDialogOverlay className="search-overlay" />
			<SearchDialogContent className="search">
				<SearchDialogHeader>
					<SearchDialogIcon />
					<SearchDialogInput placeholder={ 'Search ' + name } />
					<SearchDialogClose>Close</SearchDialogClose>
				</SearchDialogHeader>
				<SearchDialogList items={ items } />
			</SearchDialogContent>
		</SearchDialog>
	);
}

export function openSearch( name: string ) {
	if ( show ) {
		show( true );
		return;
	}
	const root = document.body.appendChild( document.createElement( 'div' ) );
	createRoot( root ).render(
		<RootProvider pathname={ location.pathname } params={ {} } navigate={ ( url ) => location.assign( url ) } theme={ { enabled: false } } search={ { enabled: false } }>
			<Search name={ name } />
		</RootProvider>
	);
}
