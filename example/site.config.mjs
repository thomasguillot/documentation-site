import { defineSite } from 'documentation-site/config';

export default defineSite( {
	slug: 'lampwick',
	name: 'Lampwick',
	address: 'https://lampwick.example',
	tagline: 'A small app that turns your desk lamp off when it is time to stop.',
	port: 4400,
	out: false,
	kind: 'app',
	repository: 'https://github.com/example/lampwick',
	scheme: 'light',
	icon: { color: '#1b1b1b', path: 'M12 5h8l4 11H8zM15 16h2v7h4v3H11v-3h4z' },
	readers: 'For the people who use the lamp, and for those who build on the app.',
	note: 'Lampwick is made up, to show what a site can look like.',
	product: { version: '2.1.0', changelog: [
		{ version: '2.1.0', changes: [ 'The lamp fades over a minute in place of going out at once.', 'Quiet hours can cross midnight.' ] },
		{ version: '2.0.0', changes: [ 'A second lamp.' ] },
	] },
	sources: { lampwick: { folder: '.' } },
	docs: [
		{
			title: 'Getting started',
			pages: [
				{ text: 'Install Lampwick', href: '/install/', doc: 'install.md', keywords: 'download set up lamp' },
				{ text: 'Your first evening', href: '/first-evening/', doc: 'first-evening.md', keywords: 'start timer stop' },
			],
		},
		{
			title: 'Guides',
			pages: [
				{ text: 'Quiet hours', href: '/quiet-hours/', doc: 'quiet-hours.md', keywords: 'night schedule weekend' },
			],
		},
		{
			title: 'Developers',
			pages: [
				{ text: 'Control it from a script', href: '/develop/commands/', doc: 'develop/commands.md', keywords: 'command line api' },
			],
		},
		{
			title: 'Project',
			pages: [
				{ text: 'Changelog', href: '/changelog/', doc: 'changelog.md', keywords: 'version release' },
			],
		},
	],
} );
