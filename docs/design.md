# Firsthand: design for a new Ghost theme

Status: approved by Evan.

Searches of the web, Ghost's theme directory, GitHub and WordPress.org found no other theme called Firsthand. The name should be final before the first upload, because Ghost stores a theme's settings under its name and a rename loses them.

## What this is and why

Firsthand is a new Ghost theme for one person who writes. It should read as a role model for a Ghost theme in 2026, as if the Ghost team had made it: calm, minimal, excellent to read, with the writer present from the first screen. It exists because the good minimal Ghost themes are mass-produced, and a personal site should look like someone chose it.

It is designed for any writer, not around one site's content. The demo content is a fictional writer. evanw.com is the first site to use it, and one of several test cases.

## Goals

- A visitor on a phone sees who the writer is, what they write about and how to subscribe without scrolling, on a common phone size (390 x 844) with a short introduction.
- Reading is the best part: comfortable type, nothing floating over the text, precise links to any section.
- Every normal Ghost feature, setting and editor card works and looks intentional. What the owner sees in the editor is what readers get.
- Phones come first. Desktop gets a layout of its own, not a stretched phone page.
- It keeps working as Ghost changes, with almost no hands-on upkeep.

## Non-goals

- Magazine or news layouts, and features built for publications with many writers. Several authors on a post still display correctly.
- Reading progress bars, back-to-top buttons, pop-ups on selected text, text-size controls and infinite scrolling. They are overused, or the browser already does the job.
- Built-in syntax highlighting. Owners who want it can add a highlighter with Ghost's code injection.
- Selling the theme or submitting it to Ghost's marketplace.
- Footnotes in the margin, for the first version. They are the hardest part of the layout to get right, and Ghost offers footnotes only inside its Markdown card.

## What would make it a failure

- It looks generated or templated: identical rounded cards, gradients, small capital labels above headings, decoration without a job.
- An owner turns on a Ghost feature and it looks broken or does nothing.
- It only looks good with one person's photo, name length, accent color or posts.

## Approach

**A theme written from scratch, in its own private GitHub repository, with no build step.** Ghost serves the CSS, JavaScript and font files as written. Current browsers handle everything the design needs from plain CSS and JavaScript, so a build tool would add dependencies to keep patched and give readers nothing. npm is used only for test tools, and none of its packages reach the live site.

The alternatives were:

- **Extend the Solo fork.** Least work at first, but it stays recognizably Solo and carries upstream merges forever.
- **Start from Ghost's Source theme.** It covers every feature from day one, but brings a Gulp build and a layout system designed for magazines, most of which would be replaced.

Source is still the reference for how the Ghost team uses each helper.

## The design

### The idea

One vertical line runs through every page. Everything you read hangs to its right. The writer, dates, captions and contents sit to its left, in the margin. On a phone the line is the left edge of the text, and margin material moves inline.

The theme's second signature is the writer's portrait. It opens the homepage at full size, and the author's photo is part of the opening of every article, so a reader who arrives from a link sees who is writing.

There are no shadows, outlines or gradients. Editor cards that need a box all share one plain fill with 4px corners.

### Color

| Name | Light | Dark | Used for |
|---|---|---|---|
| Background | `#ffffff` | `#161616` | Page |
| Text | `#000000` | `#f0f0f0` | Everything read |
| Soft | `#5c5c5c` | `#a6a6a6` | Dates, captions, summaries |
| Fill | `#f2f2f2` | `#262626` | Inputs, callouts, footer |
| Accent | Owner's Ghost accent, adjusted | Owner's Ghost accent, adjusted | Buttons, link underlines, highlights |

The owner's accent keeps its hue, and its lightness is limited so it stays readable: at most 0.51 in OKLCH on light, at least 0.78 on dark, with chroma capped at 0.14 on dark. Across 4,096 accents spread over all colors, button text contrast measured at least 4.6:1 on light, where bright green is the lowest, and 8.3:1 on dark. Browsers without relative color support get the owner's accent unadjusted, with black or white button text from Ghost's `contrast_text_color` helper.

Links in text use the text color with a 2px accent underline, so they never depend on color alone.

### Light and dark

The site matches the reader's device until they choose otherwise. The choice is three words, "Match device", "Light" and "Dark", with the current one underlined in the accent color like a link. It has no icon, and nothing in the header or floating over the page.

- It appears once per screen: in the menu on phones, at the bottom of the page on desktop, which has no menu.
- The page changes in place with a 0.18 second fade, or at once for readers who ask their device for less motion.
- The browser remembers the choice on that device and applies it before the page is drawn, so a page never flashes the wrong colors. "Match device" clears it.
- The dark logo, and Ghost's comments, follow the choice.
- When the owner sets the color scheme to Light or Dark, or when scripts are off, the words are not shown.

### Type

- Headings and interface: Schibsted Grotesk.
- Reading text: Literata, which was made for reading books on screens. It was chosen for comfort over a long article: open, even letters that don't call attention to themselves.

Both have open licenses (SIL OFL) and are served from the theme, so no reader's browser contacts a font company. Font files are cut down to Latin and Latin Extended character sets and committed with the script that produced them. An English article that uses italics downloads at most 230 KB of fonts; Latin Extended files load only on pages that need them. Other alphabets use the system fonts. Until the fonts arrive, a font of the device stands in, scaled so that lines break at the same words: Arial and Georgia on Windows, macOS and iOS, Roboto and Noto Serif on Android, Liberation on Linux.

The owner can pick others in Ghost's own font settings, as in Ghost's Source theme: the heading font (`--gh-font-heading`) for the site's name, headings and titles, and the body font (`--gh-font-body`) for everything else, the interface included. In a heading font of the owner's, the homepage headline and article titles have a line height of 1.15, because its letters may be longer.

| Text | Phone | Desktop |
|---|---|---|
| Homepage headline | 34 to 44px, weight 500, line height 1.06 | 40 to 72px |
| Article title | 36 to 48px, weight 600, line height 1.03 | 44 to 64px |
| Summary under the title | 20px | 22px |
| Article text | 18px, line height 1.62 | 19px, line height 1.68 |
| Post title in a list | 26px, weight 600 | 26px |
| Dates and captions | 15px | 15px |

### Layout

- **Under 800px:** one column with 20px edges. Photos and article images run edge to edge.
- **800px and up:** the line sits at 30% of the window width, between 260px and 540px from the left. Text is up to 40rem wide. The margin column ends 40px before the line. Wide images and cards run from the line off the right edge of the window. Full-width ones span the whole window, and are the only thing in an article that crosses the line.
- Everything tappable is at least 44px high on phones, except links inside sentences.
- Spacing uses logical properties, so right-to-left sites mirror correctly.

## Pages

### On every page

**Phone header:** site name or logo, search, Menu. Menu opens a sheet from the bottom of the screen with the main navigation in large type, then the light and dark choice, then Sign in or Account, and Close. A menu longer than the screen scrolls, with that last row always in view. **Desktop header:** site name or logo in the margin, navigation starting at the line, search and Sign in or Account at the right. The header scrolls away with the page. Navigation that doesn't fit wraps to a second line rather than hiding.

**Footer:** a "New posts by email" form, the secondary navigation, the owner's social accounts, the copyright line with "Published with Ghost", and on desktop the light and dark choice. **Subscribe forms**, here and on the homepage, follow Ghost's access setting: the email form when anyone can sign up, a Subscribe button that opens Ghost's plans window when the site is paid-only, and nothing when it is invite-only or subscriptions are off. Signed-in members don't see them.

### Homepage

From top to bottom:

1. **Introduction.** The photo, the headline, a short text and the subscribe form. On a phone the photo comes first, square, edge to edge, up to 52% of the screen height. On desktop it bleeds off the left edge and fills the margin column, ending 40px before the line, at 4:5.
2. **Featured posts**, if the owner turns them on: up to four titles in a compact list under the heading "Featured". They also stay in their normal place below.
3. **Posts**, newest first: date and main tag, title, summary. The list has no images, because feature images on personal sites vary too much in style and shape to sit well together, and titles are what people scan. The whole row is tappable. Posts limited to members or paying members say so beside the date.
4. A link to older posts. The second page and later show the list without the introduction.

An owner's `routes.yaml` can give the posts, or a selection of them, another address, such as `/blog/`. The list there opens with the heading "Latest", and a homepage without posts of its own shows no list.

**The introduction is a normal Ghost page.** The owner writes a page in the editor and puts its slug in the "Intro page" setting. The page's title becomes the headline, its feature image the photo, its content the text. This gives owners the real editor, with links and any card, instead of a one-line settings box.

Until a page is chosen, or if the slug matches no published page, the introduction uses what Ghost already has: the site description as the headline (or the site title if there is no description), and the publication cover as a wide image. A new install looks finished with no setup.

The introduction page also keeps its own address. The theme's README tells owners to set that page's canonical URL to the homepage, so search engines show one of them.

### Article

- Title and summary (only when the owner wrote a custom excerpt).
- The author's Ghost profile photo, always shown. On phones it sits below the summary: 80px square, lined up with the text, with the author's name, then the date beside it, and Share at the right in the accent color. On phones narrower than 360px the photo is 64px. On desktop the same things stack at the top of the margin, beside the title.
- Without a profile photo, the name and details line up with the text on their own. A post with several authors shows each one's photo and name.
- The feature image with its caption. The image keeps its own shape, never cropped, and is no taller than the window. It runs edge to edge on phones and from the line off the right edge on desktop, like a wide image.
- The article.
- All public tags. They appear only here, and the comment count only with the comments, so nothing at the top is repeated further down.
- Each author's name and bio, linked to their author page.
- Comments, when they are on.
- The next and previous posts.
- The footer.

### Other pages

- **Page:** the article layout without date, tags, author or next and previous posts. It follows Ghost's "Show title and feature image" setting.
- **Topic:** name, description and image if set, then the post list.
- **Author:** photo, name, bio, location, website and social accounts, then the post list.
- **Not found:** a plain sentence saying the page doesn't exist, a search button and the five newest posts.
- **Server error:** a self-contained page that depends on no Ghost data, because Ghost may not be able to supply any.

## Reading features

All of these are additions made by one small script. Without it, every article still reads correctly: headings keep their addresses, footnotes still link to their notes, images display.

### Links to sections

- Every heading written directly in the article (levels 1 to 6) links to itself, using the address Ghost already gives it. Existing section links to any Ghost site keep working after switching to Firsthand.
- **With a mouse:** pointing at a heading, or reaching it by keyboard, shows the words "Copy link" in the margin. Clicking the heading copies the link and shows "Link copied" for two seconds. Ctrl-click, Cmd-click and Shift-click behave as they do on any link.
- **On a touch screen, or in a window too narrow for a margin:** a small gray link icon follows the heading's last word and never wraps onto a line of its own. Tapping the heading opens the device's share sheet, or copies the link where there isn't one.
- Clicking also puts the section's address in the address bar without adding a step to the browser's history.
- Arriving at a section highlights its heading in the accent color for about two seconds. With reduced motion on, the highlight appears without the fade.
- If copying fails, the address bar still has the link and the message says "Copy the link from the address bar".
- Ghost already makes repeated headings unique, except inside Markdown cards. Where two still share an address, the theme gives the later one the next free number and leaves every other address alone.

Ghost builds these addresses from the heading's words, so rewording a heading breaks links to it. The README says so. The theme can't fix it.

### Contents

Articles with three or more second-level headings get an "In this article" list of them. On desktop it sits in the margin under the date and scrolls away with the page. On phones it is folded under the title. It lists only what the reader can see, so a members-only article doesn't list hidden sections. A setting turns it off for the whole site.

### Footnotes

Ghost supports footnotes only inside its Markdown card. They appear as a small list where Ghost places it, at the end of the card. Tapping a number goes to its note, the note is highlighted, and its return link goes back to the same place in the text. An article can have several Markdown cards with notes, and Ghost restarts the numbering in each, so the theme makes sure every number leads to the note in its own card.

The README has a footnote example to copy, and explains that only the passage with footnotes needs to be in a Markdown card.

### Images

Tapping an image in an image or gallery card opens it full screen, with its caption. Escape, a tap outside, or Close returns to the same place. In a gallery, arrow keys and swipes move between its images. Images the author linked somewhere follow their link instead.

### Code and quotes

- Code blocks get a "Copy" button. Long lines scroll inside the block.
- When someone arrives from a link to a quoted passage, which current browsers can create, the passage is highlighted in the accent color.

### Margin rule

The portrait, contents and captions share the desktop margin and must never overlap each other or a full-width image. When there isn't room, a caption moves under its image and a full-width image moves below the contents.

## Ghost features

| Feature | What Firsthand does |
|---|---|
| Accent color, logo, icon, publication cover | Used as described above |
| Font settings | One font for headings and titles, one for everything else |
| Navigation, primary and secondary | Header and footer |
| Announcement bar | Ghost places it above the header; it pushes the page down when it loads, and nothing in the theme covers it |
| Search | Search button on every page |
| Sign in, account, subscribe, plans, gifts | Ghost's own windows, opened from the theme's links |
| Floating subscribe button | Works if the owner has it on. The README suggests turning it off, because the homepage and every article already have a form |
| Share | Opens Ghost's share window. Ghost leaves that window out when memberships, tips and recommendations are all off; Share then opens the device's share sheet, or copies the link |
| Members-only and paid posts | The free part, then a message in the theme's own style with subscribe, sign-in or upgrade links |
| Comments and comment counts | Ghost's comments, matching the light or dark scheme |
| Recommendations | A short list on the homepage after the posts, with a link to all of them, when the owner has any |
| Editor cards | Every card in current Ghost, including wide and full widths, and each card's own colors |
| Card visibility settings | Handled by Ghost |
| Languages | All theme text is translatable. Ships in English, with Ghost's shared translations where they exist |
| Code injection | Works in the header, footer and per post |

Editor cards use Ghost's own card styles as a base, with the theme's type, spacing, colors and corners on top. Colors an owner picks for a card are kept, in light and dark. New cards Ghost adds later therefore look reasonable before the theme styles them.

## Theme settings

Seven, so an owner can understand all of them in one visit. Ghost allows 20.

| Setting | Where | Choices | Default |
|---|---|---|---|
| Color scheme | Site-wide | Match device, Light, Dark | Match device |
| Logo for dark | Site-wide, hidden when the scheme is Light | Image | None; the normal logo is used |
| Subscribe heading | Site-wide | Text | Empty; shows "New posts by email" |
| Intro page | Homepage | Text: the page's slug | Empty |
| Intro image | Homepage | Portrait, Wide, None | Portrait |
| Show featured posts | Homepage | On, off | Off |
| Show contents | Post | On, off | On |

"Portrait" and "Wide" apply to the intro page's feature image, because a theme can't detect an image's shape in time to lay it out. The publication cover is always shown wide, and "None" hides either.

## Quality bar

- **Accessibility:** WCAG 2.2 AA. Everything works by keyboard and with a screen reader. Text can be enlarged to 200%. In a high contrast mode of the device, buttons, fields, icons and sliders can still be seen.
- **Browsers:** the current and previous major versions of Safari, Chrome, Edge and Firefox. Older browsers get a readable page.
- **Weight:** the theme's own CSS is at most 20 KB and its JavaScript at most 10 KB, both compressed. Ghost's own scripts are not counted.
- **Stability:** layout shift under 0.1 on every page, including when the contents list is added. Ghost's announcement bar is not counted, because the theme can't know it is coming.
- **Images:** responsive sizes from Ghost. Images in the article reserve their space. Ghost gives themes no dimensions for a feature image, but usually publishes them in the page's social sharing tags, so the theme can reserve the space from there. The introduction photo loads first; images further down load as needed.
- **Printing:** an article prints as clean text with its images and footnotes, dark on white whatever the color scheme. Addresses of links aren't printed: Ghost adds to them, and they would be longer than the sentences they are in.
- **Direction:** on a site in a language read from right to left, everything is mirrored except code. Words in another direction than the site's keep their own, and still start at the line. An article's title decides which direction its text has.

## Testing

Tests run against a real local Ghost at the version the theme supports, loaded with fixture content, because a check of the template files alone can't show whether a feature works.

**Fixture sites**

- A fictional writer, Marit Osei, with a portrait.
- An empty new Ghost site with no theme settings changed.
- A difficult site: long name, nine navigation items, no images, yellow accent, very long titles, right-to-left text.
- One article containing every editor card, one with many footnotes and headings, one for each access level.

**Checks**

- Ghost's theme validator (gscan) reports no errors and no warnings.
- Every page at 320, 360, 390, 430, 768, 800, 900, 1024, 1440 and 2200px wide, light and dark: nothing overflows, no script errors, no overlaps in the margin.
- Each reading feature with mouse, touch and keyboard.
- An automated accessibility scan of every page type.
- Weight and layout shift against the limits above.
- Screenshots of every page type and every editor card, looked at before a change is merged.
- The light and dark choice: it is remembered on the next page and the next visit, no wrong colors flash, and Ghost's comments follow it.
- Evan tries it on a real phone twice: when the first working version runs, and before the first release. Simulated phones don't prove share sheets, swipes or text rendering.

## Order of work

The riskiest parts come first, in a real local Ghost, so a wrong assumption shows up while it is cheap to change:

1. A thin working theme: the homepage with its introduction page, an article, a members-only article and comments, in light and dark.
2. Evan tries that version on his phone.
3. The remaining pages, editor cards and reading features.
4. The fixture sites, the full checks and the weekly run.
5. The first release.

## Upkeep

- **Supported Ghost version:** the current release. The theme declares 6.85 as its minimum, the version it was designed against.
- **Every push:** the repository's pre-push hook runs all the checks locally and turns itself on when the project is installed.
- **Weekly in GitHub Actions:** the same checks, except the pictures, run against the newest Ghost and newest gscan. This is what catches Ghost changing underneath the theme. A failure opens a GitHub issue; a pass is silent.
- **Dependencies:** Dependabot updates test tools and Actions, 7 days after a release at the earliest. The existing auto-merge workflow merges the npm packages; Actions wait for a person. Neither is ever part of the live theme.
- **Releases:** merging a change to the theme's files into `main` puts it live a few minutes later. The pull request shows before and after pictures of what changed, so merging is the approval. The release validates the theme once more, uploads only the theme files and tags the version. Ghost puts the upload live at once when Firsthand is the active theme, and otherwise only installs it. Changes outside the theme's files, such as test tools, release nothing.
- **Going back:** the release workflow can be run by hand for any earlier version, which goes live again under the number it had.
- **Before launch:** automatic releases stay off until the first release, which is started by hand.

## Moving evanw.com to Firsthand

1. Test the theme locally against an export of the site's content, which Evan makes in Ghost Admin, plus a copy of the site's images, which that export leaves out. Both stay on this computer and out of the repository.
2. Turn off the Deploy workflow in the Solo repository, so that the Solo theme that stays installed for step 5 doesn't change. While Firsthand is active, a later push there can't replace it, because Ghost doesn't activate an upload of another theme.
3. Write the introduction page in Ghost, then run the first Firsthand release, which installs it, and activate it in Ghost Admin. Evan approves this step when it happens.
4. Turn on automatic releases, then check the live site: home, an article with old section links, subscribe, sign-in, search and comments.
5. If anything is wrong, activate the Solo theme again in Ghost Admin. It stays installed.

The job that holds the Ghost key runs no npm packages. Keeping the key where only `main` can use it, as Solo does, needs the repository to be public or on a paid GitHub plan. Evan chooses before the first release; until then the repository is private and holds no key.

## Left to the builder

- How the margin avoids overlaps, how layout shift is avoided, and how files are organized.
- How the local Ghost is run. Docker is available inside WSL on this computer.
- Exact styling, within the rules above, of image zoom, code copy buttons, the video, header, NFT and Transistor cards, the server error page, the upgrade message for paid posts, and right-to-left pages. Evan sees renders of these before the first release. Ghost draws the comments itself.
