declare module 'virtual:documentation-site' {
	import type { Config, Member } from 'documentation-site/config';
	type Choice = { slug: string; title: string };
	type Versions = { slug?: string; name: string; version: string; requires: string; tested: string; php: string; note?: string };
	const facts: {
		site: Config & Required< Pick< Config, 'name' | 'address' | 'tagline' | 'port' | 'branch' | 'links' | 'demos' | 'seeAlso' > > & { base: string; family: Member[] };
		isDraft: boolean;
		mark: string;
		markDark: string;
		favicon: { svg: string; ico: string; touch: string };
		name: { start: string; last: string; length: number; box: { x: number; y: number; width: number; height: number } };
		product: Partial< Versions > & { changelog?: { version: string; changes: string[] }[]; [ key: string ]: any };
		versions: Versions[];
		choices: { styles: Choice[]; palettes: Choice[] } | null;
		duotones: { id: string; colors: string[] }[];
		blocks: { slug: string; title: string }[];
		heights: Record< string, { first: number; tallest: number } >;
	};
	export default facts;
}
declare module 'documentation-site/look.css';
declare module 'documentation-site/own.css';
