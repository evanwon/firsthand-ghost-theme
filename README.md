# Firsthand

A [Ghost](https://ghost.org/) theme for one person who writes. The homepage opens with your photo and an introduction in your own words, and every article opens with your name and photo. It has light and dark colors, links to the sections of an article, footnotes, and pictures that open full screen.

<img src="tests/pictures/home-1440-light.png" width="640" alt="The homepage of a fictional writer on a desktop: her portrait, a sentence about what she writes, an email form, and her posts"> <img src="tests/pictures/home-390-dark.png" width="185" alt="The same homepage on a phone, in dark colors">

## Installing the theme

Firsthand needs Ghost 6.85 or later. On Ghost(Pro), the [Starter plan](https://ghost.org/pricing/) can't use uploaded themes; the other plans can.

1. On this repository's page on GitHub, choose **Code**, then **Download ZIP**, and unpack the file.
2. Find the folder `theme` in it and rename it to `firsthand`.
3. Compress that folder to a file called `firsthand.zip`. On Windows 11, right-click it and choose **Compress to**, then **ZIP File**; on Windows 10, **Send to**, then **Compressed (zipped) folder**. On a Mac, right-click it and choose **Compress “firsthand”**.
4. In Ghost Admin, go to **Settings → Theme → Change theme → Upload theme**, choose `firsthand.zip`, then **Activate theme**.

To update the theme, upload a newer `firsthand.zip` and let Ghost overwrite the one it has. Your settings stay.

Don't change the name `firsthand`. Ghost names a theme after its zip file and stores the theme's settings under that name, so under another name they start out empty. Check the file's name before you upload it: with an older `firsthand.zip` in the same folder, your computer may call the new file `firsthand (2).zip`, which Ghost installs as a separate theme.

## Writing your introduction

The introduction at the top of the homepage is a normal Ghost page. Its title is the headline, its feature image is the photo, and its text follows below.

1. In Ghost Admin, go to **Pages → New page**. Give the page a short title, such as your name or a greeting: the headline is in large type, and a whole sentence there pushes your posts off a phone's first screen.
2. Write the text. A sentence or two about who you are and what you write about are enough.
3. In the page's settings, set **Page URL** to `intro`.
4. Under **Meta data** in the same settings, set **Canonical URL** to the address of your homepage, such as `https://example.com/`. The page keeps an address of its own, and this tells search engines to list the homepage instead.
5. Publish the page.
6. Go to **Settings → Design & branding → Customize → Theme**, write `intro` in **Intro page**, and save.

Until you choose a page, the homepage shows your site's title, its description and its publication cover.

On the homepage, footnotes and code in the introduction look the way Ghost makes them, without the theme's additions described below.

## Settings

All seven are in Ghost Admin under **Settings → Design & branding → Customize → Theme**.

| Setting | What it does |
|---|---|
| Color scheme | **Match device** follows each reader's device and lets readers choose light or dark themselves. **Light** and **Dark** show everybody the same. |
| Dark logo | A logo for dark pages. Without one, they show your normal logo. |
| Subscribe heading | The heading above the email form at the bottom of the page. If it is empty, the heading is “New posts by email”. |
| Intro page | The last part of your introduction page's address, such as `intro`. |
| Intro image | **Portrait** puts the photo beside the introduction on wide screens. **Wide** is for landscape pictures. **None** shows no image. |
| Show featured posts | Lists up to four posts that you marked with **Feature this post** above the others. |
| Show contents | Lists the sections of an article beside it, or under its title on a phone. Only articles with three or more second-level headings (**Heading 2** in the editor) have the list. |

The accent color, logo, publication cover and fonts are on the **Brand** tab. The heading font you choose there is used for your site's name, headings and titles, and the body font for everything else.

## Writing articles

**Your photo.** Each article opens with its author's profile photo, which you add under **Settings → Staff**.

**Summary.** What you write in **Excerpt** in a post's settings shows under its title, and in lists of posts.

**Links to sections.** Clicking a heading copies a link to that section. On a phone, tapping it opens the share menu. Ghost makes the link from the words of the heading, so rewording a heading breaks the links that people already have.

**Footnotes.** Ghost has footnotes only in its Markdown card. Type `/markdown` on an empty line, press Enter, and paste this example into the card:

```markdown
The shop closed in 1994.[^1] Nobody told the regulars.[^2]

[^1]: The sign stayed up until 1999.
[^2]: Two of them still meet outside on Fridays.
```

Only the passage with footnotes has to be in the card; the rest of the article can stay in the normal editor. The notes appear at the end of the card. If an article has several such cards, the numbers start at 1 again in each, and every number still leads to its own note.

**Pictures.** Clicking a picture in an image or gallery card opens it full screen. A picture that you made a link opens the link.

If you have a script of your own that enlarges pictures, both open at once. Remove yours, or add this under **Settings → Code injection → Site footer** so that the theme leaves clicks on pictures to your script:

```html
<script>
document.addEventListener('click', event => {
  const picture = event.target.matches('.kg-image-card img, .kg-gallery-card img');
  if (picture && !event.target.closest('a')) event.preventDefault();
});
</script>
```

**Sound and film.** On phones, audio and video cards have a play and pause button but no slider to skip ahead, as in Ghost's own themes.

**Code.** Blocks of code have a Copy button. The code is in one color, and you can add a highlighter with Ghost's code injection. This example uses [Prism](https://prismjs.com/), which your readers' browsers load from jsDelivr, a public file server. It colors code blocks that have a language set in the editor. Under **Settings → Code injection**, add this to **Site header**:

```html
<style>
.token.comment { color: light-dark(#5c5c5c, #a6a6a6); }
.token:is(.keyword, .tag, .boolean, .number) { color: light-dark(#9a2c00, #ffb38a); }
.token:is(.string, .attr-value) { color: light-dark(#1a5e20, #a5d6a7); }
.token:is(.function, .property, .attr-name) { color: light-dark(#0b4a9e, #a8c7fa); }
</style>
```

And this to **Site footer**:

```html
<script src="https://cdn.jsdelivr.net/npm/prismjs@1.30.0/components/prism-core.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/prismjs@1.30.0/plugins/autoloader/prism-autoloader.min.js"></script>
```

**Without scripts.** The theme's scripts are files at your site's address and a few lines in the pages themselves. If your site has a content security policy, its `script-src` needs `'self'` and `'unsafe-inline'` for these, beside what Ghost itself needs. Where a policy or a very old browser stops the scripts, articles stay readable, without section links, the contents list, full-screen pictures or Copy buttons.

## Subscribing

Readers who aren't signed in see an email form on the homepage and at the bottom of each page. On an article for members, a message with a subscribe button takes its place. The forms follow **Settings → Access**: if only paying members can subscribe, a button opens your plans instead, and if nobody can, there is no form.

Ghost's floating subscribe button repeats these forms and covers part of the text on a phone. To turn it off, go to **Settings → Signup portal → Customize → Look & feel** and switch off **Show portal button**.

## Languages

Choose your site's language under **Settings → Publication language**. Firsthand comes with Ghost's own translations for Chinese (simplified and traditional), Dutch, French, German, Irish, Italian, Portuguese (Brazil), Scottish Gaelic, Swedish, Swiss German, Turkish, Ukrainian and Vietnamese. For Irish, choose **Other...** and enter `ga`. Words that Ghost hasn't translated, and every other language, appear in English.

You can improve these translations for all of Ghost's themes in [Ghost's shared translations](https://github.com/TryGhost/Themes/tree/main/packages/theme-translations).

To translate the remaining words on your own site:

1. Go to **Settings → Theme → Change theme → Installed**, open the menu beside Firsthand, and choose **Edit code**.
2. Open the folder `locales`. `en.json` has all the words, and the other files are named after their languages, such as `de.json` for German.
3. Copy the lines that your language lacks from `en.json` into its file, and translate the part after the colon. Every line but the last ends with a comma, and words in braces, such as `{number}`, stay as they are. If you translate all of them, change `"en": "en"` to your language's code, as in `"en": "de"`.
4. Choose **Save**, then **Replace theme**.

If your language has no file, add one named after its code, such as `locales/pl.json` for Polish. Keep a copy of your file: updating the theme replaces it.

## Working on the theme's code

`theme/` is everything Ghost receives: templates, CSS and JavaScript as they are written, with no build step. The rest of the repository tests it. You need [Node](https://nodejs.org/) 24.2 or later and [Docker](https://www.docker.com/).

```bash
npm ci              # install the test tools
npm run site        # keep a Ghost with the theme and a demo writer at http://localhost:2368
npm test            # run every test against real Ghosts
npm run lint:theme  # run Ghost's theme validator
npm run locales     # copy Ghost's shared translations into the theme
```

[CLAUDE.md](CLAUDE.md) describes the commands and the tests in full, and [docs/design.md](docs/design.md) describes what the theme does and why.

Changes are welcome as pull requests. GitHub runs every test on them, and a change that is meant to look different needs new pictures, from `npm run pictures`.

## License

Firsthand is released under the [MIT license](LICENSE), by Evan Wondrasek. The fonts have their own licenses, in `theme/assets/fonts/`, and so do Ghost's translations, in `theme/locales/`.
