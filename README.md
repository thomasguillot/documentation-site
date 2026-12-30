# Documentation site

A website for your product, made from the Markdown you already have: a home page, documentation with a sidebar and a search, and nothing that follows visitors around. It is one npm package on top of [Astro](https://astro.build) and [Fumadocs](https://fumadocs.dev). It was made for WordPress themes and plugins, and has extra tools for them, but any product with docs in Markdown will do.

![The home page and a documentation page of the example site](docs/example.png)

## What you get

- **A home page** from ready parts: a title with a picture above it, figures, steps, facts, and where to start.
- **Documentation** with a sidebar, a table of contents, a search, steps, callouts, tabs, copy buttons and pictures that open in full size. It reads the docs/ folder of your product, so the text stays where the code is, and still reads well on GitHub.
- **Your design.** Colors, typefaces, corners and spacing are one list of tokens. Without any, the site is plain black on white. The example changes three.
- **Pages that are light and work for everybody.** Every page reads without JavaScript. The search arrives when somebody searches. The audit checks accessibility on every page, in four widths.
- **Text for programs:** every page as Markdown, and [llms.txt](https://llmstxt.org) to find them.
- **Checks that stop mistakes:** a dead link, a missing picture, a page that is in no menu, a download that does not answer.
- **For WordPress:** the design taken from a theme.json, live blocks and patterns, styles that visitors can try, and demos in WordPress Playground.

## Start

You need [Node.js](https://nodejs.org) 22.23 or later.

```sh
npx github:thomasguillot/documentation-site new my-site
cd my-site
npm install
npm run draft
```

The first command takes about a minute, and says nothing until it is done. You get a copy of the example site, on http://localhost:4400. Then change these:

| File | What it holds |
| --- | --- |
| `site.config.mjs` | The name, the address, and the sidebar. When you change `slug`, change its name under `sources` too |
| `docs/` | The pages, in Markdown |
| `src/pages/index.astro` | The home page |
| `images/` | The pictures of the documentation |
| `look.css` | The colors and shapes you want to change |

To publish it, run `npm run build` and put the folder `dist/` on any host for static files. An address with a folder works too, such as `https://me.github.io/my-site`.

The site says nothing about a price or a license until you do:

```js
free: true,             // "There is no paid version, and no account to create."
license: 'MIT License', // "Open source, under the MIT License."
```

`branch` is the branch that people read on GitHub, if it is not `main`. `avoid` is a list of words and signs that no page may have. Every setting has a description in [`src/config.mjs`](src/config.mjs), and your editor shows it.

## Write a page

A page starts with a title and one line on what it is about. The rest is Markdown.

| In the Markdown | On the site |
| --- | --- |
| A numbered list | Steps |
| `> [!NOTE]`, `TIP`, `IMPORTANT`, `WARNING` or `CAUTION` | A callout |
| A list of links under `## Next` | Cards, with the first line of each page |
| Code blocks in a row that start with ` ```css tab="CSS" ` | Tabs |
| `<!-- site: Shot name="settings" alt="What it shows" -->` | The picture `images/settings.png`. JPG and WebP work too |
| `<!-- site: Changelog -->` | The changes of each version |

GitHub does not show the comments. In a draft, a picture that is not taken yet is an empty frame with its name.

These HTML tags work, without attributes: `b`, `br`, `details`, `em`, `i`, `kbd`, `mark`, `s`, `small`, `strong`, `sub`, `summary`, `sup` and `u`. Other tags show as text.

### Pages from somebody else

A page is only text. It cannot run a script, on your computer or in the browser of a visitor, and it cannot send a form or load something from another server. Braces, other HTML, and lines with `import` or `export` show as they are. A comment that is more than a name with values stops the build, and a drawing in SVG is published as a PNG.

A page can still say anything, and link to any address on the web under any name. So read what changes in it before you publish. A slot that your site adds in `src/slots/` gets the values that a page writes: treat them as text there, and never as HTML or as an address.

## Change the design

The tokens and their plain values are in [`src/styles/neutral.css`](src/styles/neutral.css). Put the ones you want to change in `look.css` of your site:

```css
:root {
	--primary: #9c3d1c;
	--font-text: Georgia, serif;
}
```

A site for a WordPress theme can take its design from the theme, and follow it. `themeDesign` in `documentation-site/wordpress` writes `generated/styles/look.css`, which replaces the plain values.

The mark of the site is `mark.svg` beside `site.config.mjs`. It is in the header and in the browser tab. These files are optional:

| File | What it is for |
| --- | --- |
| `mark-dark.svg` | The mark in the header on a dark design |
| `favicon.svg`, `favicon.ico` | The browser tab, in place of the mark. The SVG can follow the color scheme of the browser |
| `apple-touch-icon.png` | A home screen, 180 pixels wide |

With `mark-dark.svg`, the rules of a dark style have to say so in `look.css`, because the header follows the design and not the device of the visitor:

```css
:root[data-style="dark"] {
	--mark-light: none;
	--mark-dark: block;
}
```

`--mark-size` is the size of the mark, and `--mark-room` the empty room around the drawing, which the header does not count.

`--foot-name-height` is the largest height of the name in the footer, which fills the width until it gets there. `--display-tracking` takes em, rem or px.

Open `/draft/components/` in a draft to see every part of a page at once.

## Docs in another repository

Name the repository in `site.config.mjs`, and `npx site sources` fetches it. `npx site docs` then turns its docs/ folder into pages. Commit what they write to `generated/`, so that a build needs nothing else.

```js
sources: {
	'my-product': { repository: 'https://github.com/me/my-product.git', ref: '1.0.0' },
},
```

## Every command

Run `npx site` for the list. The most useful ones:

| Command | What it does |
| --- | --- |
| `site dev` | Shows the draft while you write |
| `site draft` | Builds and checks a draft, and serves it |
| `site build` | Builds and checks what gets published |
| `site audit` | Opens every page of the draft in a browser and looks for problems |
| `site ready` | Before publishing: asks every address that the site leads to |
| `site live` | After publishing: looks for cookies, other servers and missing headers |
| `site compare old new` | Says what differs for a visitor between two builds, page by page |
| `site update` | Takes the newest version of this package, and compares the site before and after |

The ones that open a browser need it once: `npx playwright-core install chromium`.

`parts` and `examples` are for WordPress products, and for people who read the code: the start of each script says which files it needs. `sources` runs the commands under `build` in your config. Use them only with products that you trust.

## Demos in WordPress Playground

A WordPress product can offer its demo as a WordPress of the visitor's own, with [WordPress Playground](https://wordpress.org/playground/). Put a blueprint in the repository of the product, on its main `branch`, and name it in `site.config.mjs`:

```js
demos: [ { blueprint: 'blueprint.json' } ],
```

It is the button "Try it in WordPress Playground", beside the download, and above the docs. It opens in a new tab, as does every link to Playground in a page.

With several, such as for three magazines, give each a `name`. The docs list them by name, and the home page shows them itself: `playground` and `tryIt` in `documentation-site/site` are what it needs. A page that offers one demo only can name it on the button, as `<Buttons blueprint="blueprint.json" />`.

A site that had static copies in `generated/demo/` can delete them. Take `demos` out of the scripts in `package.json`, and send the old addresses somewhere:

```js
moved: { '/demo': '/', '/demo/*': '/' },
```

Take version 2.0.0 with `npm install documentation-site@github:thomasguillot/documentation-site#2.0.0`, not with `npm run update`: that builds with the old package first, which stops on a config without static demos.

## Text for programs

Somebody who uses your product may ask a coding assistant or a chat to help. A build writes the docs for it, as a reader sees them:

| File | What it holds |
| --- | --- |
| `/llms.txt` | The name, the tagline, the version, and a list of the pages for each group of the sidebar |
| `/install.md` | The page at `/install/` as Markdown, with links to the other Markdown pages. A picture is its alternative text |
| `/llms-full.txt` | All pages, in the order of the sidebar |

Each docs page links to its Markdown, under the text and in its head. These files are made from the built pages, so a comment or the keywords of a page are not in them. Nor are characters that nobody sees, such as tag characters, spaces of no width, soft hyphens and marks for the direction of text, or links without words. What emoji and languages need stays: a joiner between two emoji, between letters of Arabic and Indic scripts, or a break between Thai words. Which it is, its neighbors decide. `site docs` and `site build` stop for a page with tag characters, direction overrides or a link without words, and name the file and the line. They also stop for `<small>`, `<sub>` or `<sup>` inside itself, and for a line of code with more than 200 spaces in a row. Other marks for the direction of text, and an empty link to a section of the same page, are only left out of the text files. `llms.txt` also says which WordPress and PHP the product needs, what it needs besides, and its license, where the site has these facts. `site dev` does not make the files, and shows no link to them. A draft and a build have both.

`site build` checks that every address in `llms.txt` exists. Through `_headers` the files are served as UTF-8, and search engines are asked to stay away, so that nothing is found twice. `site live` checks both on `llms.txt` and on one page.

## Headers

`dist/_headers` holds a strict content security policy, for hosts that read this file, such as Netlify, Cloudflare Pages and Spacefast. The footer says "This site does not track you." Turn off the statistics of your host, or it is not true. `site live` tells you.

## Several sites that know each other

Give each one the same `family.json`: a list with `slug`, `name`, `address`, `tagline`, `port` and `out`. A site names those that belong with it in `seeAlso` in `site.config.mjs`, such as `seeAlso: [ 'my-other-product' ]`, and its footer links to them once they are out. Without `seeAlso` it links to none. Set `out` when the website is published, not when the product is: `site family copy` then gives the file to the others. `site family` says when the lists differ.

Two sites that belong together can name each other in `related` in `site.config.mjs`. The footer then leads to the matching page of the other one, and with `menu: true` its name is the last link in the header.

With `spine: true` the other site has a spine of its own: a strip along the left edge of every page, with its name and its tagline, that leads to the matching page. On a phone it is a bar along the bottom, which leaves while somebody scrolls down and comes back when they scroll up. The name of this site then stands alone in the header, without its kind, and the search is at the far end. The spine takes the place of the menu link. Its colors are `--spine-background` and `--spine-foreground`, and without them it takes those of the text, turned around.

## Take part

Found something wrong? [Open an issue](https://github.com/thomasguillot/documentation-site/issues). To change something, see [AGENTS.md](AGENTS.md) for how the package is built and tested.

## License

GPL-2.0-or-later. See [LICENSE](LICENSE). The drawings of the example were made for it, and have the same license.
