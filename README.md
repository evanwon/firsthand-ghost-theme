# Firsthand

Firsthand is a clean, minimal theme for [Ghost](https://github.com/TryGhost/Ghost) that is built for long-form writing. Its typography is set with the care of a well-made book, so even your longest articles are comfortable to read, on both mobile devices and desktop.

![The homepage of a site with Firsthand on a phone and on a desktop](docs/images/homepage.png)

**Live site: https://evanw.com**

## Features

![An article on a phone and on a desktop](docs/images/article.png)

- **Thoughtful typography.** Articles are set in Literata, which was made for reading books on screens, with headings in Schibsted Grotesk. Text size, line height and spacing are tuned separately for phones and desktops.
- **Photos that take up the page.** Wide photos run off the edge of the window on a desktop. Tapping any photo opens it full screen, and swiping moves through a gallery.
- **A table of contents without any setup.** Longer articles get one automatically from their headings. It sits beside the text on a desktop and folds away under the title on a phone.
- **Readers can share the exact part they liked.** Tapping a heading on a phone opens the share menu with a link to that section, and clicking it on a computer copies the link. Whoever opens the link lands on that section, with its heading highlighted.
- **Your accent color works in light and dark.** Firsthand adjusts its brightness for each, so buttons and links stay readable whichever color you choose. Readers can match their device or pick light or dark themselves.
- **Tested every week with the newest Ghost.** Automated tests open every kind of page on a real Ghost site, at phone and desktop sizes, to catch problems that a Ghost update could cause.
- **Footnotes that keep your reader's place.** Tapping a number leads to the note, and **Back** returns to the sentence they were reading.

![An article with a table of contents, in dark mode, on a phone and on a desktop](docs/images/contents.png)

## Installation

Firsthand requires Ghost 6.85 or later.

1. [Download this theme](https://github.com/evanwon/firsthand-ghost-theme/archive/main.zip)
2. In Ghost Admin, go to **Settings → Theme → Change theme → Upload theme**, upload the zip file, and activate the theme

To update, download the theme again and upload it under the same file name. Ghost replaces the old version and keeps your settings.

Ghost's guide to [installing a theme](https://ghost.org/help/installing-a-theme/) has more details.

## Customization

Everything is in Ghost Admin under **Settings → Design & branding → Customize**.

### Your introduction

The homepage opens with a photo, a headline and a sentence or two about you, as in the picture at the top of this page.

1. On the **Brand** tab, upload a photo of yourself as the **Publication cover**. It is cropped to a portrait on wide screens and to a square on phones, so leave some room around your face.
2. On the **Theme** tab, write your name or a short greeting in **Intro headline**, and a sentence or two about yourself in **Intro text**.

Until you fill these in, the homepage shows your site's title and description. The photo on your articles, and the bio beside the email form that follows them, are from your profile, under **Settings → Staff**.

### Theme settings

| Setting | Description |
|---|---|
| Color scheme | Match each reader's device, or always show the site in light or dark |
| Dark logo | A version of your logo for dark backgrounds |
| Subscribe heading | The heading above the email form at the end of every page |
| Intro headline | The large heading at the top of the homepage |
| Intro text | The text under the headline. Links are written in HTML: `<a href="https://example.com/about/">About me</a>` |
| Show featured posts | List up to four featured posts at the top of the homepage |
| Show contents | Show a table of contents in articles with three or more second-level headings |

Your accent color, logo and fonts are on the **Brand** tab, as in any Ghost theme. See Ghost's guide to [design settings](https://ghost.org/help/design-settings/).

### Footnotes

Write footnotes in a Markdown card, as Ghost's [Markdown guide](https://ghost.org/help/using-markdown) shows.

### Syntax highlighting

You can color code blocks that have a language set with [Prism](https://prismjs.com/). These colors work in both light and dark.

<details>
<summary>Show the code to add</summary>

In **Settings → Code injection**, add this to **Site header**:

```html
<style>
.token.comment { color: light-dark(#5c5c5c, #a6a6a6); }
.token:is(.keyword, .tag, .boolean, .number) { color: light-dark(#9a2c00, #ffb38a); }
.token:is(.string, .attr-value) { color: light-dark(#1a5e20, #a5d6a7); }
.token:is(.function, .property, .attr-name) { color: light-dark(#0b4a9e, #a8c7fa); }
</style>
```

Add this to **Site footer**:

```html
<script src="https://cdn.jsdelivr.net/npm/prismjs@1.30.0/components/prism-core.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/prismjs@1.30.0/plugins/autoloader/prism-autoloader.min.js"></script>
```

</details>

### Languages

Firsthand uses Ghost's [shared theme translations](https://github.com/TryGhost/Themes/tree/main/packages/theme-translations). Choose your language in **Settings → Publication language**. Text that hasn't been translated yet appears in English.

## Development

The theme is in `theme/`. Its templates, CSS and JavaScript are served as written, so there is no build step. You'll need [Node](https://nodejs.org/) 24.2 or later and [Docker](https://www.docker.com/) to run it on a local Ghost.

```bash
# Install the development tools
npm ci

# Run Ghost with the theme and demo content at http://localhost:2368
npm run site

# Run the tests
npm test

# Check the theme with Ghost's validator
npm run lint:theme
```

Changes to templates and CSS show when you reload the page. [CLAUDE.md](CLAUDE.md) covers the tools and tests in detail, and [docs/design.md](docs/design.md) explains the design. If you're new to Ghost themes, start with Ghost's [theme documentation](https://docs.ghost.org/themes).

Issues and pull requests are welcome.

## Copyright & License

Copyright (c) 2026 Evan Wondrasek - Released under the [MIT license](LICENSE). The fonts, Ghost's translations and Ghost's social icons have their own licenses, included in `theme/assets/fonts/`, `theme/locales/` and `theme/partials/social/`.
