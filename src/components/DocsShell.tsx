import { Fragment, type ReactNode } from 'react';
import type { Root } from 'fumadocs-core/page-tree';
import type { TOCItemType } from 'fumadocs-core/toc';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { DocsPage } from 'fumadocs-ui/layouts/docs/page';
import { SidebarProvider, SidebarTrigger, useSidebar } from 'fumadocs-ui/layouts/docs/slots/sidebar';
import { RootProvider } from 'fumadocs-ui/provider/astro';
import { useTreeContext } from 'fumadocs-ui/contexts/tree';
import { usePathname } from 'fumadocs-core/framework';

/** One list of links for every screen: a column when there is room, and a panel that the browser opens without a script when there is not. */
function Sidebar() {
	const { root } = useTreeContext();
	const pathname = usePathname();
	const groups: { name?: ReactNode; pages: { name: ReactNode; url: string }[] }[] = [ { pages: [] } ];
	for ( const item of root.children ) {
		if ( item.type === 'separator' ) {
			groups.push( { name: item.name, pages: [] } );
		} else if ( item.type === 'page' ) {
			groups.at( -1 )!.pages.push( item );
		}
	}
	return (
		<nav id="docs-nav" className="docs-nav" popover="auto" aria-label="Documentation">
			<button type="button" className="docs-nav__close" popoverTarget="docs-nav" popoverTargetAction="hide">Close</button>
			{ groups.map( ( { name, pages }, index ) => (
				<Fragment key={ index }>
					{ name && <h2>{ name }</h2> }
					<ul>
						{ pages.map( ( page ) => <li key={ page.url }><a href={ page.url } aria-current={ page.url === pathname ? 'page' : undefined }>{ page.name }</a></li> ) }
					</ul>
				</Fragment>
			) ) }
		</nav>
	);
}

export function DocsShell( { tree, pathname, toc, children }: { tree: Root; pathname: string; toc: TOCItemType[]; children?: ReactNode } ) {
	return (
		<RootProvider pathname={ pathname } params={ {} } theme={ { enabled: false } } search={ { enabled: false } }>
			<DocsLayout tree={ tree } tabs={ false } nav={ { enabled: false } } themeSwitch={ { enabled: false } } slots={ { sidebar: { provider: SidebarProvider, root: Sidebar, trigger: SidebarTrigger, useSidebar } } }>
				<DocsPage toc={ toc } tableOfContentPopover={ { enabled: false } } breadcrumb={ { enabled: false } }>
					{ children }
				</DocsPage>
			</DocsLayout>
		</RootProvider>
	);
}
