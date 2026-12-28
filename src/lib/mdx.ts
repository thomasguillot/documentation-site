import { Callout } from 'fumadocs-ui/components/callout';
import { Card, Cards } from 'fumadocs-ui/components/card';
import H2 from '../components/docs/H2.astro';
import H3 from '../components/docs/H3.astro';
import Link from '../components/docs/Link.astro';
import Pre from '../components/docs/Pre.astro';
import Tab from '../components/docs/Tab.astro';
import Tabs from '../components/docs/Tabs.astro';

/** What every documentation page can use without an import. */
export const components = { a: Link, Callout, Card, Cards, Tab, Tabs, h2: H2, h3: H3, pre: Pre };
