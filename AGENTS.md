# Agent instructions

An npm package that turns the docs of a product into a website. A site is a small Astro project of its own that depends on this package, by tag, from GitHub. The README says what it does for somebody who makes a site.

## Work on it

```sh
npm install
npm run example    # the example site as a draft, on http://localhost:4400
npm test           # builds it, audits it, and tests the comparison. Needs: npx playwright-core install chromium
```

`example/` is a made-up product. It shows every part and tests the package, so give a new part a place in it.

To see a change in a real site before it has a tag, install the folder there: `npm install ../documentation-site`. Do not commit that.

## Where things live

| Path | What it holds |
| --- | --- |
| `src/index.mjs` | The integration for Astro: pages, design, and the files for the host |
| `src/config.mjs` | What a site can set in `site.config.mjs`, with types. Every command reads the site from here |
| `src/lib/site.ts` | The facts about the site, for the components |
| `src/components/`, `src/pages/` | Every component and page. A site can use any component: `documentation-site/components/Lead.astro` |
| `src/slots/` | What a page in Markdown can ask for with `<!-- site: Name -->`. A site adds its own in its `src/slots/` |
| `src/styles/site.css` | The one stylesheet. It uses tokens, never a value of a site |
| `src/styles/neutral.css` | Every token, with a plain value |
| `src/wordpress.mjs` | Facts and design from a WordPress theme or plugin |
| `src/letters.mjs`, `src/name.mjs` | Measure the name of the site in its typeface, for the large name in the footer |
| `src/markdown.mjs` | Turns a page in Markdown into MDX |
| `src/text.mjs` | Writes the built pages again as Markdown, `llms.txt` and `llms-full.txt` |
| `src/address.mjs`, `src/middleware.mjs` | Puts the folder of an address in front of every link |
| `src/files.mjs` | How a script checks what it needs, and replaces what it wrote before |
| `bin/site.mjs`, `scripts/` | The commands. Each is one file |

## Rules

- Nothing here is about one product: no name, no picture, no text, no color of a site. What only one site needs belongs to that site.
- A page in Markdown is text, whoever wrote it. MDX is code, so nothing of a page may reach it as it is: `src/markdown.mjs` writes the page anew from what the parser found, and `runs` reads the result with the parser of the build and refuses everything that would run. A new thing that a page can have goes through both, with a hostile page in `scripts/test.mjs`. The search is another way out: `searchText` keeps HTML out of the index, and `src/lib/results.ts` draws only plain elements.
- The text for programs is made from the built pages, never from the source of a page, so that nothing hidden gets in. A new part that a page can show needs its text in `src/text.mjs`. All of it passes `seen` there, which uses `src/hidden.mjs`: put no text in a file another way.
- The site makes no promise that its config does not make, such as a price or a license.
- A link in a component starts at the top of the site, such as `/docs/`. To compare with the address of a page, use `here( Astro.url )`: the site can be in a folder.
- The servers are for this computer only.
- A new token gets a plain value in `neutral.css`, so that the sites that do not know it stay as they are.
- Every page reads without JavaScript. The sidebar on a phone is a popover that the browser opens. Fumadocs renders at build time, and React is only sent when somebody searches. Do not add `client:` to a component.
- Motion has a purpose, and takes its time and curve from the `--motion-` values at the top of `site.css`. Colors change under a mouse only. A jump on the page and the search never move, and with reduced motion nothing does.
- Text has a contrast of WCAG AA. The audit measures it, also on paper.
- No tracking, no cookies, no pop-ups, no request to another server.
- A script checks what it needs before it changes anything, and replaces its old output only when the new one is complete.
- No script named `prepare`, `build` or `install` in `package.json`. npm would install everything a second time inside a site that takes the package from GitHub.
- US English, short plain sentences. No comments in CSS, and in code only where a line needs a reason.

## Release a version

1. Run `npm test`.
2. Try it in a site: `npm install ../documentation-site` there, then `npx site build` and `npx site compare` with the build from before.
3. Raise `version` in `package.json`. A change that a visitor can see, or that a site has to follow, is at least a minor version.
4. Commit, and tag the commit with the version, such as `1.1.0`.

A site takes it with `npm run update`, which says what changed for visitors. Dependabot opens the same update as a pull request.
