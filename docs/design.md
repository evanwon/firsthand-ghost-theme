# Firsthand: the design of a Ghost theme

## What this is and why

Firsthand is a clean, minimal Ghost theme for long-form writing on a personal site. It should read as a role model for a Ghost theme in 2026, as if the Ghost team had made it: calm, minimal, excellent to read, with the writer present from the first screen. It exists because the good minimal Ghost themes are mass-produced, and a personal site should look like someone chose it.

It is designed for any writer, not around one site's content. The demo content is a fictional writer. evanw.com is the first site to use it, and one of several test cases.

## Goals

- A visitor on a phone sees who the writer is, what they write about and how to subscribe without scrolling, on a common phone size (390 x 844) with a short introduction.
- Reading is the best part: comfortable type, nothing floating over the text, precise links to any section.
- Every normal Ghost feature, setting and editor card works and looks intentional. What the owner sees in the editor is what readers get.
- Phones come first. Desktop gets a layout of its own, not a stretched phone page.
- It keeps working as Ghost changes, with almost no hands-on upkeep.

## Non-goals

- Doing what Ghost already does. Where Ghost has its own card, message, window or error, the theme gives it the site's colors and fonts and leaves the rest alone. An addition needs a reason that a reader would notice.
- Languages read from right to left. Their articles work, but the page around them isn't mirrored.
- Magazine or news layouts, and features built for publications with many writers. Several authors on a post still display correctly.
- Reading progress bars, back-to-top buttons, pop-ups on selected text, text-size controls and infinite scrolling. They are overused, or the browser already does the job.
- Built-in syntax highlighting. Owners who want it can add a highlighter with Ghost's code injection, and the README has one with colors for light and dark.
- Selling the theme or submitting it to Ghost's marketplace.
- Footnotes in the margin, for now. They are the hardest part of the layout to get right, and Ghost offers footnotes only inside its Markdown card.

## What would make it a failure

- It looks generated or templated: identical rounded cards, gradients, small capital labels above headings, decoration without a job.
- An owner turns on a Ghost feature and it looks broken or does nothing.
- It only looks good with one person's photo, name length, accent color or posts.

## Approach

**A theme written from scratch, in its own GitHub repository, with no build step.** Ghost serves the CSS, JavaScript and font files as written. Current browsers handle everything the design needs from plain CSS and JavaScript, so a build tool would add dependencies to keep patched and give readers nothing. npm is used only for test tools, and none of its packages reach the live site.

The alternatives were:

- **Extend the Solo fork.** Least work at first, but it stays recognizably Solo and carries upstream merges forever.
- **Start from Ghost's Source theme.** It covers every feature from day one, but brings a Gulp build and a layout system designed for magazines, most of which would be replaced.

Source is still the reference for how the Ghost team uses each helper.

## The design

### The idea

One vertical line runs through every page. Everything you read hangs to its right. The writer, dates, captions and contents sit to its left, in the margin. On a phone the line is the left edge of the text, and margin material moves inline.

The theme's second signature is the writer's portrait. It opens the homepage at full size, and the author's photo is part of the opening of every article, so a reader who arrives from a link sees who is writing.

There are no shadows, outlines or gradients in what the theme draws.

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
| Post title without a summary | 19px, weight 600 | 21px |
| Dates and captions | 15px | 15px |

### Layout

- **Under 800px:** one column with 20px edges. Photos and article images run edge to edge.
- **800px and up:** the line sits at 30% of the window width, between 260px and 540px from the left. Text is up to 40rem wide. The margin column ends 40px before the line. Wide images and cards run from the line off the right edge of the window. Full-width ones span the whole window, and are the only thing in an article that crosses the line.
- Everything tappable is at least 44px high on phones, except links inside sentences and the controls of Ghost's audio and video players.

## Pages

### On every page

**Phone header:** site name or logo, search, Menu. Menu opens a sheet from the bottom of the screen with the main navigation in large type, then the light and dark choice, then Sign in or Account, and Close. A menu longer than the screen scrolls, with that last row always in view. **Desktop header:** site name or logo in the margin, navigation starting at the line, search and Sign in or Account at the right. The header scrolls away with the page. Navigation that doesn't fit wraps to a second line rather than hiding.

**Footer:** a "New posts by email" form, except on articles, which have it after the text, the secondary navigation, the owner's social accounts, the copyright line with "Published with Ghost", and on desktop the light and dark choice. The social accounts are a row of icons in the text color, so readers can tell links to other sites from the navigation above them. **Subscribe forms**, here, on the homepage and after articles, follow Ghost's access setting: the email form when anyone can sign up, a Subscribe button that opens Ghost's plans window when the site is paid-only, and nothing when it is invite-only or subscriptions are off. Signed-in members don't see them. When an email can't be sent, the form shows Ghost's own message.

### Homepage

From top to bottom:

1. **Introduction.** The photo, the headline, a short text and the subscribe form. On a phone the photo comes first, square, edge to edge, up to 52% of the screen height. On a phone on its side it is a smaller square, lined up with the text. On desktop it fills the margin column at 4:5, with its left edge under the site name and above the dates. Running off the left edge of the window there, with space above and below it, looked like a mistake.
2. **Featured posts**, if the owner turns them on: up to four titles in a compact list under the heading "Featured". They also stay in their normal place below.
3. **Posts**, newest first, 25 to a page. The first five have date and main tag, title and summary. The rest are a date and a title, so the page shows many posts and the footer is still within reach. The list has no images, because feature images on personal sites vary too much in style and shape to sit well together, and titles are what people scan. The whole row is tappable. Posts limited to members or paying members say so beside the date.
4. A link to older posts. The second page and later show the list without the introduction, all of it dates and titles.

An owner's `routes.yaml` can give the posts, or a selection of them, another address, such as `/blog/`. The list there opens with the heading "Latest", and a homepage without posts of its own shows no list.

**The introduction is written in the theme's settings**, where owners of Ghost's own themes expect it: a headline, a short text that can have links, and Ghost's publication cover as the photo. The headline is meant for a name or a greeting: large type suits a few words, while a whole sentence in it competes with the photo and pushes the first post off a phone's first screen.

Until the owner fills them in, the introduction uses the site's title and description, so a new install looks finished with no setup.

### Article

- Title and summary (only when the owner wrote a custom excerpt).
- The author's Ghost profile photo, always shown. On phones it sits below the summary: 80px square, lined up with the text, with the author's name, then the date beside it, and Share at the right in the accent color. On phones narrower than 360px the photo is 64px. On desktop the same things stack at the top of the margin, beside the title.
- Without a profile photo, the name and details line up with the text on their own. A post with several authors shows each one's photo and name.
- The feature image with its caption. The image keeps its own shape, never cropped. It runs edge to edge on phones, however tall that makes it. On desktop it runs from the line off the right edge, like a wide image, and is no taller than the window.
- The article.
- All public tags, in the text color, because they are links. They appear only here, and the comment count only with the comments, so the only thing at the top that is repeated further down is the author.
- The author's photo, name and bio with the subscribe form, as one block. Someone who has just finished reading is the likeliest to subscribe, and the bio is the reason to, so the form has no heading of its own unless the owner wrote one. Several authors have their names and bios, and then the form with its heading, as does an author without a bio. Readers without access don't get the form, because Ghost's message has asked them already.
- Two more posts under "Read next", as in a list: the newest with the same main tag, then the newest of the others. The next and previous posts by date would help only those who read a site in order.
- Comments, when they are on. They come last because a long discussion would bury the posts, and because Ghost's own invitation to sign up is at the top of them.
- The footer.

### Other pages

- **Page:** the article layout without date, tags, author or more posts. It follows Ghost's "Show title and feature image" setting.
- **Topic:** name, description and image if set, then the post list, as on the homepage.
- **Author:** photo, name, bio, location, website and social accounts, then the post list.
- **Not found:** a plain sentence saying the page doesn't exist, a search button and the five newest posts.
- **Server error:** a self-contained page that depends on no Ghost data, because Ghost may not be able to supply any.

## Reading features

All of these are additions made by small scripts. Without them, every article still reads correctly: headings keep their addresses, footnotes still link to their notes, images display.

### Links to sections

- Every heading written directly in the article (levels 1 to 6) links to itself, using the address Ghost already gives it. Existing section links to any Ghost site keep working after switching to Firsthand.
- **With a mouse:** pointing at a heading, or reaching it by keyboard, shows the words "Copy link" in the margin. Clicking the heading copies the link and shows "Link copied" for two seconds. Ctrl-click, Cmd-click and Shift-click behave as they do on any link.
- **On a touch screen, or in a window too narrow for a margin:** a small gray link icon follows the heading's last word and never wraps onto a line of its own. Tapping the heading opens the device's share sheet, or copies the link where there isn't one.
- Clicking also puts the section's address in the address bar without adding a step to the browser's history.
- Arriving at a section highlights its heading in the accent color for about two seconds. With reduced motion on, the highlight appears without the fade.
- If copying fails, the address bar still has the link and the message says "Copy the link from the address bar".
- Ghost already makes repeated headings unique, except inside Markdown cards. Where two still share an address, the theme gives the later one the next free number and leaves every other address alone.

Ghost builds these addresses from the heading's words, so rewording a heading breaks links to it. The theme can't fix it.

### Contents

Articles with three or more second-level headings get an "In this article" list of them. On desktop it sits in the margin under the date and scrolls away with the page. On phones it is folded under the title. It lists only what the reader can see, so a members-only article doesn't list hidden sections. A setting turns it off for the whole site.

A script fills the list once the article has arrived, and the article doesn't wait for it. On a slow connection the list appears a moment after the text. On a desktop, a full-width image near the start of an article can then move down to make room for it.

### Footnotes

Ghost supports footnotes only inside its Markdown card. They appear as a small list where Ghost places it, at the end of the card. Tapping a number goes to its note, the note is highlighted, and the word "Back" after it leads to the number the reader came from. An article can have several Markdown cards with notes, and Ghost restarts the numbering in each, so the theme makes sure every number leads to the note in its own card.

Only the passage with footnotes has to be in a Markdown card. The README links to Ghost's Markdown guide, which shows how to write them.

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
| Floating subscribe button | Works if the owner has it on |
| Share | Opens Ghost's share window. Ghost leaves that window out when memberships, tips and recommendations are all off; Share then opens the device's share sheet, or copies the link |
| Members-only and paid posts | The free part, then Ghost's own message with subscribe, sign-in or upgrade links |
| Comments and comment counts | Ghost's comments, matching the light or dark scheme. They keep the room of an empty comment box free until they load, so what follows them moves only when there are comments |
| Recommendations | A short list on the homepage after the posts, with a link to all of them, when the owner has any |
| Editor cards | Every card in current Ghost, including wide and full widths, and each card's own colors |
| Card visibility settings | Handled by Ghost |
| Languages | All theme text is translatable. Ships in English, with Ghost's shared translations where they exist |
| Code injection | Works in the header, footer and per post |

Editor cards have Ghost's own layout, spacing and controls. The theme sets their colors, fonts, corners and widths, and fixes what couldn't be read or would widen the page. Colors an owner picks for a card are kept, in light and dark. New cards Ghost adds later therefore look reasonable without changes to the theme.

## Theme settings

Seven, so an owner can understand all of them in one visit. Ghost allows 20.

| Setting | Where | Choices | Default |
|---|---|---|---|
| Color scheme | Site-wide | Match device, Light, Dark | Match device |
| Logo for dark | Site-wide, hidden when the scheme is Light | Image | None; the normal logo is used |
| Subscribe heading | Site-wide | Text | Empty; shows "New posts by email", or nothing under a bio |
| Intro headline | Homepage | Text | Empty; shows the site's title |
| Intro text | Homepage | Text, with links as HTML | Empty; shows the site's description |
| Show featured posts | Homepage | On, off | Off |
| Show contents | Post | On, off | On |

## Quality bar

- **Accessibility:** WCAG 2.2 AA. The theme's own parts work by keyboard and with a screen reader. In Ghost's cards it adds only the names that are missing: whether a toggle is open, and what a player's sliders do. Text can be enlarged to 200%. In a high contrast mode of the device, buttons and fields have edges.
- **Browsers:** the current and previous major versions of Safari, Chrome, Edge and Firefox. Older browsers get a readable page.
- **Weight:** the theme's own CSS is at most 20 KB and its JavaScript at most 10 KB, both compressed. Ghost's own scripts are not counted.
- **Stability:** layout shift under 0.1 on every page. Ghost's announcement bar and its comments are not counted, because the theme can't know that a bar is coming or how many comments there are, and neither is a full-width image that moves for the contents list.
- **Images:** responsive sizes from Ghost. Images in the article reserve their space. Ghost gives themes no dimensions for a feature image, but usually publishes them in the page's social sharing tags, so the theme can reserve the space from there. The introduction photo loads first; images further down load as needed.
- **Printing:** an article prints as clean text with its images and footnotes, dark on white whatever the color scheme.

## Testing

Tests run against a real local Ghost at the version the theme supports, loaded with fixture content, because a check of the template files alone can't show whether a feature works.

**Fixture sites**

- A fictional writer, Evan Firsthand, with a portrait.
- An empty new Ghost site with no theme settings changed.
- A difficult site: long name, nine navigation items, no images, yellow accent, very long titles, German words that don't fit a line.
- One article containing every editor card, one with many footnotes and headings, one for each access level.

**Checks**

- Ghost's theme validator (gscan) reports no errors and no warnings.
- Every page at 320, 360, 390, 430, 768, 800, 900, 1024, 1440 and 2200px wide, light and dark: nothing overflows, no script errors, no overlaps in the margin.
- Each reading feature with mouse, touch and keyboard.
- An automated accessibility scan of every page type.
- Weight and layout shift against the limits above.
- Screenshots of every page type and every editor card, looked at before a change is merged.
- The light and dark choice: it is remembered on the next page and the next visit, no wrong colors flash, and Ghost's comments follow it.
- Evan tries what a simulated phone can't prove on a real one: swipes, pinching, the Back gesture and text rendering.

## Upkeep

- **Supported Ghost version:** the current release. The theme declares 6.85 as its minimum, the version it was designed against.
- **Every change:** goes through a pull request, whoever makes it. GitHub Actions runs all the checks on it once, pictures included, and it can't be merged until they pass. GitHub is the place for that because it checks everyone's changes the same way, and because its minutes are free for a public repository. Before a push, a hook runs only Ghost's validator, which takes seconds and turns itself on when the project is installed.
- **Weekly in GitHub Actions:** the same checks, except the pictures, run against the newest Ghost and newest gscan. This is what catches Ghost changing underneath the theme. A failure opens a GitHub issue; a pass is silent.
- **Dependencies:** Dependabot updates test tools and Actions, 7 days after a release at the earliest. The existing auto-merge workflow merges the npm packages; Actions wait for a person. Neither is ever part of the live theme.
- **Releases:** merging a change to the theme's files into `main` puts it live a few minutes later. The pull request shows before and after pictures of what changed, so merging is the approval. The release validates the theme once more, uploads only the theme files, tags the version, and then loads the live homepage and the article that changed last. A GitHub issue is opened if one is broken. Ghost puts the upload live at once when Firsthand is the active theme, and otherwise only installs it. Changes outside the theme's files, such as test tools, release nothing.
- **Going back:** the release workflow can be run by hand for any earlier version, which goes live again under the number it had. Another theme that is still installed can also be activated in Ghost Admin.
- **Turning releases off:** set the repository variable `AUTO_RELEASE` to anything but `on`. A release can still be started by hand.
- **The Ghost key:** the job that holds it runs no npm packages. The key belongs in an environment that only `main` can use. GitHub's free plan offers those to public repositories only, which is one reason why this one is public.
