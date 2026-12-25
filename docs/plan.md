# Firsthand Theme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Firsthand, a personal, writing-first Ghost theme, prove it against a real Ghost, and move evanw.com to it.

**Architecture:** Hand-written Handlebars, CSS and JavaScript in `theme/`, served by Ghost as written, with no build step. Everything outside `theme/` is tests and tooling and never reaches a live site. Tests drive real Ghost containers seeded through Ghost's Admin API, using Playwright in its own container so results are the same on this computer and in GitHub Actions.

**Tech Stack:** Ghost 6.85 (Docker image, SQLite), Handlebars, plain CSS and JavaScript, Playwright 1.66.1, axe, gscan 6.8.0, Node 24, npm, GitHub Actions.

**Spec:** `docs/design.md` in the new repository (copied in Task 1 from `docs/superpowers/specs/2026-12-24-firsthand-theme-design.md` in Solo). The spec holds every color, size and behavior; tasks below name the section to follow rather than repeat it.

**Mockup:** `docs/mockup/` in the new repository (a copy of the approved online mockup, without Evan's own photo and text). It is the visual reference and a source of working CSS. Its `[data-take]`, `[data-font]`, `[data-open]`, `[data-accent]`, `.sample` and `.yours` rules only drive the preview: carry over the rules for take `large`, font `literata`, and drop the selectors. Task 13 deletes the folder.

## Global Constraints

- Repository: `C:\Users\evanw\src\firsthand`, GitHub `evanwon/firsthand`, private, HTTPS remote.
- Theme `name` is `firsthand`; `engines.ghost` is `>=6.85.0`. Never rename it: Ghost stores settings under the name.
- No build step, and no npm package's code in `theme/`.
- The theme's CSS is at most 20 KB and its JavaScript at most 10 KB, compressed. Fonts for an English article with italics are at most 230 KB.
- WCAG 2.2 AA. Tap targets are at least 44px high on phones, except links inside sentences.
- One breakpoint for layout: 800px. Logical properties only (`margin-inline-start`, never `margin-left`).
- No shadows, outlines or gradients. Boxes use the Fill color and 4px corners.
- Every string a reader sees goes through `{{t}}` and exists in `theme/locales/en.json`.
- Copy names the thing and what happens. No "Oops", no exclamation marks, no capital-letter labels.
- Scripts are additions: with scripts off, every page still reads correctly.
- No personal details in fixtures. The sample writer is Marit Osei. Evan's content stays in the git-ignored `private/`.
- Markdown has one paragraph or bullet per line. Commit messages end with the attribution lines the session gives.

## Visual Check

Evan's requirement, and part of every task that changes what a reader sees. Passing tests don't replace it, and a task isn't done without it.

1. **Run the real thing.** Start the theme in Ghost with representative content: the writer fixture, plus the hardest content the task touches (long titles, no photo, no image, many items). Never judge from the code, the mockup or a static page.
2. **Use it.** Do what a reader would do: open the menu, tap the heading, switch to dark, submit the form, go back. Capture the state after each action as well as before.
3. **Look at the pictures.** Capture 390px and 1440px in light and dark, plus 320px and 800px where layout changes, and open every picture with the Read tool at a size where text is readable. A contact sheet too small to read doesn't count.
4. **Compare with intent.** Put each picture beside the mockup and the spec section, and write down what differs. Check alignment to the line, spacing, wrapping, cropping, contrast, and anything that looks unplanned. Fix it or explain why it is right.
5. **Show the evidence.** Save pictures to the git-ignored `shots/task-N/` and list in the report each picture, what it shows, and what was found and fixed.

The task's reviewer repeats steps 1 to 4 with pictures they take themselves, and rejects a task whose report has none. The session running the plan looks at the pictures too before starting the next task.

## Review Focus

- **A heading that already contains a link:** the author's link must still work; the heading must not become a link inside a link. (Task 7)
- **Headings in other alphabets, such as `Привет`:** the contents list, copied address and arrival highlight all work with percent-encoded addresses. (Task 7)
- **An intro page that is members-only, or a slug typed as `/intro/`:** visitors see a complete introduction, never an error or an empty space. (Task 3)
- **Browser storage blocked, as in strict privacy modes:** the page works, and the light and dark choice applies to the current page. (Task 2)
- **Ghost installed in a subfolder, such as `example.com/blog`:** styles, fonts, links and search all load. (Task 11)

## File Structure

```
theme/                       everything Ghost receives
  package.json               name, version, engines, image sizes, seven settings
  default.hbs                document shell: head, header, footer, scripts
  home.hbs                   first page: intro, featured, posts, recommendations
  index.hbs                  second page and later: posts only
  post.hbs page.hbs tag.hbs author.hbs error-404.hbs error.hbs
  partials/                  scheme-head, header, menu, scheme, footer, subscribe, intro,
                             post-row, writer, authors, pagination, content-cta, recommendations, icons/
  locales/en.json
  assets/css/base.css        fonts, colors, type, grid, header, menu, footer, forms
  assets/css/pages.css       home, lists, topic, author, not found
  assets/css/article.css     opening, body, images, contents, footnotes, comments, print
  assets/css/cards.css       editor cards on top of Ghost's own card styles
  assets/js/scheme.js        light and dark choice
  assets/js/sections.js      heading links, contents, footnote numbering
  assets/js/images.js        full-screen images
  assets/js/cards.js         names and focus that Ghost's cards leave out
  assets/js/code.js          copy buttons
  assets/js/share.js         share fallback
  assets/fonts/              woff2 files and their OFL texts
tests/
  site/                      docker.mjs, start.mjs, ghost.mjs (Admin API), fixtures/*.mjs
  *.spec.mjs                 one file per area
  pictures/                  committed reference pictures
scripts/                     fonts.py, hooks/pre-push, session-brief.sh
.github/                     workflows, dependabot.yml
docs/design.md  docs/plan.md  docs/mockup/
```

---

### Task 1: Repository and a real Ghost to test against

**Files:** Create `package.json`, `.gitignore`, `.gitattributes`, `CLAUDE.md`, `.claude/settings.json`, `tests/site/{docker,start,ghost,shots}.mjs`, `tests/site/fixtures/writer.mjs`, `playwright.config.mjs`, `tests/smoke.spec.mjs`, `theme/{package.json,default.hbs,index.hbs,post.hbs}`, `theme/locales/en.json`.

**Interfaces — Produces:**
- `docker(args: string[], opts?) -> ChildProcess` and `hostPath(path: string) -> string` in `docker.mjs`. On Windows they run `wsl.exe -e docker …` and turn `C:\x` into `/mnt/c/x`; on Linux they pass through.
- `startSite(name: string, port: number) -> Promise<Site>` in `start.mjs`; `Site = {name, url, admin}`.
- `connect(url, credentials) -> Promise<Admin>` in `ghost.mjs`, where `Admin` has `settings(object)`, `themeSettings(object)`, `post(object) -> {id, slug, url}`, `page(object)`, `member(object)`, `signInUrl(memberId) -> string`, `image(filePath) -> string`.
- A fixture is `export default async function seed(admin: Admin)`.
- npm scripts: `site`, `test`, `lint:theme`, and `shots`, which saves pictures for the Visual Check: `npm run shots -- --task 3 --path / --width 390,1440 --scheme light,dark [--do "click:Menu"] [--full]`. It fails if the page has a script error or a failed request. Playwright project `writer` at `http://localhost:2368`.

- [ ] **Step 1: Create the repository.** `git init -b main`, copy the design doc to `docs/design.md`, this plan to `docs/plan.md`, and the mockup to `docs/mockup/`, then `gh repo create evanwon/firsthand --private --source . --remote origin`. Confirm `git remote -v` shows an `https://` address. Create GitHub issues titled "Show footnotes in the margin on wide screens" and "Build Firsthand version 1"; the second one holds in-flight state.
- [ ] **Step 2: Write `tests/smoke.spec.mjs`.**

```js
test('Ghost serves the theme', async ({page}) => {
  const response = await page.goto('/');
  expect(response.status()).toBe(200);
  await expect(page.locator('body')).toHaveAttribute('data-theme-name', 'firsthand');
  await expect(page.getByRole('link', {name: 'Keep a notebook you’re allowed to ruin'})).toBeVisible();
});
```

- [ ] **Step 3: Run `npm test -- smoke`.** Expected: FAIL, no server on port 2368.
- [ ] **Step 4: Write `docker.mjs` and `start.mjs`.** Container settings: image `${GHOST_IMAGE:-ghost:6.85.0-bookworm}`, `NODE_ENV=development`, `url=http://localhost:<port>`, `database__client=sqlite3`, `database__connection__filename=/var/lib/ghost/content/data/test.db`, `security__staffDeviceVerification=false`, port published on `127.0.0.1` only, and `theme/` mounted read-only at `/var/lib/ghost/content/themes/firsthand`. Containers are named `firsthand-<name>` and removed when the command ends. WSL shuts down when nothing from Windows is using it, so `npm run site` stays in the foreground, and `npm test` starts Ghost and runs Playwright from one long-lived process.
- [ ] **Step 5: Write `ghost.mjs`.** Set up the owner with `POST /ghost/api/admin/authentication/setup/`, sign in with `POST /ghost/api/admin/session/` (send an `Origin` header), activate `firsthand`. The owner's password is random per run and kept only in memory. While `npm run site` is running, `npm test` uses that site if a hash of its fixture file matches, and otherwise starts its own.
- [ ] **Step 6: Write the `writer` fixture** from the mockup's ten posts (titles, dates, tags and excerpts in `docs/mockup/firsthand-home.html`), Marit Osei as owner with the portrait, accent `#0b57d0`, and the notebook article's full body as Lexical cards. Set each slug explicitly; the notebook article's is `keep-a-notebook`. One post is members-only, one is paid. Navigation is About, Essays, Reading, Contact.
- [ ] **Step 7: Write the minimal theme** so the smoke test's body attribute and post link exist, with the seven settings from the spec's "Theme settings" table under these keys: `color_scheme`, `dark_logo`, `subscribe_heading`, `intro_page`, `intro_image`, `show_featured_posts`, `show_contents`. Give each a `description`; `dark_logo` gets `"visibility": "color_scheme:['Match device', Dark]"`. Image sizes: 160, 320, 640, 960, 1280, 1920.
- [ ] **Step 8: Run tests in the Playwright container.** `npm test` runs `mcr.microsoft.com/playwright:v1.66.1-noble` with `--network host` and the repository mounted. Expected: PASS. Run `npm run lint:theme` (`gscan --fatal --verbose theme`). Expected: no errors.
- [ ] **Step 9: Write `CLAUDE.md`** (commands, layout, where facts live, "in-flight work is on issue: Build Firsthand version 1") and `.claude/settings.json` with `"autoMemoryEnabled": false` and a SessionStart hook running `scripts/session-brief.sh`, which prints open issues and sets `core.hooksPath` to `scripts/hooks`.
- [ ] **Step 10: Commit and push.** `git commit -m "Start Firsthand with a real Ghost to test against"`

---

### Task 2: Colors, type, header, menu, footer and the light and dark choice

**Files:** Create `scripts/fonts.py`, `theme/assets/fonts/*`, `theme/assets/css/base.css`, `theme/assets/js/scheme.js`, `theme/partials/{scheme-head,header,menu,scheme,footer,subscribe}.hbs`, `theme/partials/icons/search.hbs`. Modify `theme/default.hbs`. Test `tests/shell.spec.mjs`, `tests/scheme.spec.mjs`.

**Interfaces — Produces:**
- CSS custom properties `--bg --ink --soft --fill --accent --on-accent --sans --serif --edge --axis --cols`, and grid lines named `full`, `margin` and `axis` (each with `-start` and `-end`).
- `document.documentElement.dataset.scheme` is `light` or `dark` when chosen, and absent when matching the device. Storage key `firsthand-scheme`.
- Event `firsthand:scheme` on `document` after each change.
- `{{> "subscribe" id="…"}}`.

- [ ] **Step 1: Write the failing tests.**

```js
test('matches the device', async ({browser}) => {
  const page = await (await browser.newContext({colorScheme: 'dark'})).newPage();
  await page.goto('/');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(22, 22, 22)');
});
test('remembers Dark on the next page with no light flash', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/');
  await page.getByRole('button', {name: 'Menu'}).click();
  await page.getByRole('radio', {name: 'Dark'}).check({force: true});
  await page.addInitScript(() => requestAnimationFrame(() => { window.firstFrame = getComputedStyle(document.documentElement).colorScheme; }));
  await page.goto('/keep-a-notebook/');
  expect(await page.evaluate(() => window.firstFrame)).toBe('dark');
});
```

Also, one test each: "Match device" removes the storage key; with `Storage.prototype.setItem` and `getItem` throwing, choosing Dark still turns the page dark and no script error is thrown; the choice is visible exactly once at 390px (in the open menu) and once at 1440px (in the footer); it is absent when `color_scheme` is `Light` and when scripts are off; the dark logo shows whenever the page is dark, chosen or matched, and the normal logo otherwise; the menu closes with Close, Escape and a tap outside, and focus returns to Menu; subscribe forms follow the four access settings in the spec's "Footer" paragraph; a signed-in member sees Account and no form.
- [ ] **Step 2: Run `npm test -- shell scheme`.** Expected: FAIL.
- [ ] **Step 3: Make the fonts.** `scripts/fonts.py` downloads Literata (roman and italic, weights 400 to 700, optical size kept) and Schibsted Grotesk (400 to 800) from their pinned `google/fonts` commit, and subsets them to Latin and Latin Extended woff2 with fonttools. Preload the two Latin roman files. Every `@font-face` has `font-display: swap` and a metric-adjusted fallback (`size-adjust`, `ascent-override`) so text doesn't move when fonts arrive.
- [ ] **Step 4: Write `base.css`** from the mockup's `base.css` and shell rules. Colors use `light-dark()`; `color-scheme` is `light dark`, or the chosen one. The accent follows the spec's OKLCH limits, with `{{contrast_text_color}}` for button text where relative colors aren't supported. Ghost's font settings win: `--sans: var(--gh-font-heading, "Schibsted Grotesk", …)`, `--serif: var(--gh-font-body, Literata, …)`.
- [ ] **Step 5: Write the partials.** `scheme-head.hbs` is an inline script in `<head>`, before the stylesheet, that sets `data-scheme` from storage inside `try`. The menu is a `popover`. Search buttons use `data-ghost-search`. Account links use `data-portal`. Social accounts use `{{#social_accounts @site}}`, shown as names, not icons.
- [ ] **Step 6: Write `scheme.js`** with the mockup's behavior: a View Transition of 0.18s, skipped with reduced motion.
- [ ] **Step 7: Run `npm test -- shell scheme`.** Expected: PASS. Compare the header, open menu and footer with the mockup at 390px and 1440px, in both schemes.
- [ ] **Step 8: Commit.** `git commit -m "Add the page shell, fonts and the light and dark choice"`

---

### Task 3: Homepage

**Files:** Create `theme/home.hbs`, `theme/partials/{intro,post-row,pagination}.hbs`, `theme/assets/css/pages.css`. Modify `theme/index.hbs`, `tests/site/fixtures/writer.mjs` (add a published page `intro` and set `intro_page`). Test `tests/home.spec.mjs`.

**Interfaces — Produces:** `{{> "post-row" heading="h2"}}` in a post context; `{{> "pagination"}}`.

- [ ] **Step 1: Write the failing tests.**

```js
test('a phone shows the writer, the intro and the form without scrolling', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/');
  for (const part of [page.locator('.intro-photo'), page.getByRole('heading', {level: 1}), page.locator('.intro form')])
    await expect(part).toBeInViewport({ratio: 1});
});
test('the whole row opens the post', async ({page}) => {
  await page.goto('/');
  await page.getByText('Four ingredients, one pot').click();
  await expect(page).toHaveURL(/\/soup\/$/);
});
```

Also: with `intro_page` empty, `/intro/`, `no such page` or a draft's slug, the headline is the site description, the cover shows wide, and the status is 200; with no description either, the headline is the site title; a members-only intro page shows its title and photo to visitors and its text only to members, with no subscribe message inside the introduction; `intro_image` `Wide` and `None` do what the spec says; page 2 has posts and no introduction; members-only and paid posts say "Members only" and "Paid members only" beside the date; the list contains no images.
- [ ] **Step 2: Run `npm test -- home`.** Expected: FAIL.
- [ ] **Step 3: Write the introduction.** `{{#get "pages" filter="slug:{{@custom.intro_page}}" limit="1"}}` inside `{{#if @custom.intro_page}}`; Ghost renders the `{{else}}` branch for a slug it can't parse. Content is inside `{{#if access}}`. The photo has `fetchpriority="high"`, `srcset` and `sizes`.
- [ ] **Step 4: Write the post list and pagination** to the spec's "Homepage" section and the mockup.
- [ ] **Step 5: Run `npm test -- home`.** Expected: PASS. Compare with the mockup's homepage at 390px and 1440px.
- [ ] **Step 6: Commit.** `git commit -m "Add the homepage with its introduction page"`

---

### Task 4: Article, members-only message and comments

**Files:** Create `theme/partials/{writer,authors,content-cta}.hbs`, `theme/assets/css/article.css`, `theme/assets/js/share.js`. Modify `theme/post.hbs`, `theme/assets/js/scheme.js`, the writer fixture (comments on, three comments from two members, one post with two authors, one author with no photo). Test `tests/article.spec.mjs`, `tests/access.spec.mjs`, `tests/comments.spec.mjs`.

**Interfaces — Consumes:** event `firsthand:scheme`. **Produces:** `{{> "writer"}}`; `<div class="comments-area">` as the direct parent of Ghost's comments; `share(url: string, title: string) -> Promise<'shared' | 'copied' | 'failed'>` exported from `share.js`.

- [ ] **Step 1: Write the failing tests.**

```js
test('the opening is in order and lined up on a phone', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/keep-a-notebook/');
  const box = s => page.locator(s).first().boundingBox();
  const [title, summary, photo, text] = await Promise.all(['h1', '.summary', '.writer img', '.gh-content > p'].map(box));
  expect([title.x, summary.x, photo.x, text.x]).toEqual([20, 20, 20, 20]);
  expect(title.y < summary.y && summary.y < photo.y && photo.y < text.y).toBe(true);
  expect([photo.width, photo.height]).toEqual([80, 80]);
});
test('comments follow the choice without a reload', async ({page}) => {
  await page.goto('/keep-a-notebook/');
  const box = page.frameLocator('.comments-area iframe').first().getByTestId('content-box');
  await expect(box).not.toHaveClass(/dark/);
  await page.locator('.foot').getByRole('radio', {name: 'Dark'}).check({force: true});
  await expect(box).toHaveClass(/dark/);
});
```

Also: the photo is 64px at 320px wide; without a photo the name starts at x = 20; two authors show two photos and names; there is no reading time, and tags appear once, after the article; the summary appears only with a custom excerpt; the feature image keeps its shape and comes after the writer row; members-only and paid articles show the free part, then the right one of "Subscribe now", "Sign in" and "Upgrade your account" for a visitor, a free member and a paid member, and nothing extra for someone with access; Share opens Ghost's share window, and copies the link when Portal isn't loaded.
- [ ] **Step 2: Run `npm test -- article access comments`.** Expected: FAIL.
- [ ] **Step 3: Write the article template and styles** to the spec's "Article" section. Read the feature image's size from the page's `og:image:width` and `og:image:height` tags in a one-line inline script after the image, only when `og:image` is the same file.
- [ ] **Step 4: Write `content-cta.hbs`**, keeping Ghost's own strings from its default partial so shared translations apply.
- [ ] **Step 5: Connect comments.** Use `{{comments title="" count=false}}` under the theme's own heading and count. Ghost's comments re-read their parent's text color when its `class` or `style` changes, so on `firsthand:scheme` and on a device change, `scheme.js` toggles a class on `.comments-area`. The parent's `color` must compute to an `rgb()` value.
- [ ] **Step 6: Run `npm test`.** Expected: PASS. Compare the article and members-only pages with the mockup in both schemes.
- [ ] **Step 7: Commit.** `git commit -m "Add the article, members-only message and comments"`

---

### Task 5: Evan tries the first working version on a phone

No code unless he finds something. This gate comes before the rest is built.

- [ ] **Step 1: Make the local site reachable from his phone.** For an Android phone connected by USB: `adb reverse tcp:2368 tcp:2368`, then open `http://localhost:2368` in Chrome. It must be `localhost`, because browsers allow sharing and copying only on secure addresses. For an iPhone, ask Evan before using any tunnel service, because it puts the test site on the internet.
- [ ] **Step 2: Send Evan one list:** homepage, an article top to bottom, a members-only article, comments, the menu, light and dark, Share, and text size at its largest. Include pictures of each at 390px in both schemes.
- [ ] **Step 3: Fix what he reports,** each with a failing test first. Do not start Task 6 until he says the direction holds.

---

### Task 6: The other pages

**Files:** Create `theme/{page,tag,author,error-404,error}.hbs`, `theme/partials/recommendations.hbs`. Modify `theme/home.hbs`, `pages.css`, the writer fixture (author location, website and social accounts; two featured posts; seven recommendations). Test `tests/pages.spec.mjs`.

- [ ] **Step 1: Write failing tests:** a page has no date, tags, author, or next and previous posts, and hides its title and image when "Show title and feature image" is off; the topic page shows name, description and image only when set; the author page shows photo, bio, location, website and social accounts; the not-found page has status 404, the heading "This page doesn't exist", a search button and five newest posts; `error.hbs` contains no `{{asset}}`, `{{@site…}}` or `{{#get}}` and uses inline styles; "Featured" shows at most four titles when the setting is on, and those posts still appear in the list; the homepage shows up to five recommendations with "See all" opening Ghost's window, and no heading when there are none.
- [ ] **Step 2: Run `npm test -- pages`.** Expected: FAIL.
- [ ] **Step 3: Write the templates** to the spec's "Other pages" and the mockup. `error.hbs` says "This site can't be reached right now. Try again in a few minutes."
- [ ] **Step 4: Run `npm test`.** Expected: PASS. Compare each page with the mockup.
- [ ] **Step 5: Commit.** `git commit -m "Add topic, author, page and error pages"`

---

### Task 7: Links to sections, and the contents list

**Files:** Create `theme/assets/js/sections.js`. Modify `theme/post.hbs`, `article.css`, `default.hbs`. Create fixture post `sections`. Test `tests/sections.spec.mjs`.

**Interfaces — Consumes:** `share()`. **Produces:** `uniqueIds(root: Element) -> void`, called before any other script reads heading addresses.

- [ ] **Step 1: Create the `sections` fixture post** with second-level headings: a plain one, one containing a link to `/about/`, `Привет, мир`, a 90-character one, and two Markdown cards that each contain `## Notes`.
- [ ] **Step 2: Write the failing tests.**

```js
test('clicking a heading copies its address', async ({page, context}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/sections/');
  const length = await page.evaluate(() => history.length);
  await page.getByRole('heading', {name: 'Привет, мир'}).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(decodeURIComponent(new URL(copied).hash)).toBe('#' + await page.getByRole('heading', {name: 'Привет, мир'}).evaluate(h => decodeURIComponent(h.id)));
  expect(page.url()).toBe(copied);
  expect(await page.evaluate(() => history.length)).toBe(length);
  await expect(page.getByRole('status')).toHaveText('Link copied');
});
test('a link inside a heading still works', async ({page}) => {
  await page.goto('/sections/');
  await expect(page.locator('.gh-content a a')).toHaveCount(0);
  await page.locator('.gh-content h2 a[href$="/about/"]').click();
  await expect(page).toHaveURL(/\/about\/$/);
});
```

Also, from the spec's "Links to sections" and "Contents": Ctrl-click opens a new tab; on a touch screen `navigator.share` receives the title and address; a refused clipboard shows "Copy the link from the address bar"; both `## Notes` headings get different addresses and the first keeps its own; the link icon never sits alone on a line at any width from 300 to 460px in steps of 4; arriving at a section highlights it, without a fade under reduced motion; the contents list appears with three headings and not with two, omits hidden sections on a members-only article, disappears when `show_contents` is off, and is not shown with scripts off.
- [ ] **Step 3: Run `npm test -- sections`.** Expected: FAIL.
- [ ] **Step 4: Write `sections.js`** starting from `docs/mockup/reading.js`. A heading that already contains a link isn't wrapped; it gets its own small link after its text, labelled "Copy link to this section".
- [ ] **Step 5: Stop the contents list from moving the page.** `post.hbs` renders an empty, labelled `<details class="contents">`; CSS shows it only for `.gh-content:has(> h2 ~ h2 ~ h2)` with `@media (scripting: enabled)`, so its height is reserved before the script fills it. On desktop it is out of the text's flow. When a full-width image or card would meet it, the image moves down (`--clear` set from a `ResizeObserver`).
- [ ] **Step 6: Run `npm test`.** Expected: PASS.
- [ ] **Step 7: Commit.** `git commit -m "Add section links and the contents list"`

---

### Task 8: Footnotes, code and quoted passages

**Files:** Create `theme/assets/js/code.js`. Modify `sections.js`, `article.css`. Create fixture posts `footnotes` (two Markdown cards, each with notes 1 and 2, one note cited twice) and `code`. Test `tests/reading.spec.mjs`.

- [ ] **Step 1: Write failing tests:** each number leads to the note in its own card, and its return link leads back to that number; the note is highlighted; with scripts off, the first card's notes still work; Copy puts the exact code on the clipboard, says "Copied" for two seconds, and is reachable by keyboard; a long line scrolls inside the block with no page overflow at 320px; `::target-text` uses the accent color.
- [ ] **Step 2: Run `npm test -- reading`.** Expected: FAIL.
- [ ] **Step 3: Implement.** Extend `uniqueIds` to footnote pairs: within each card, rename a repeated `fn1` and `fnref1` and every link to them together.
- [ ] **Step 4: Run `npm test`.** Expected: PASS. Compare footnotes with the approved picture: a list in the interface font, accent numbers, "Back" at the end of each row.
- [ ] **Step 5: Commit.** `git commit -m "Add footnotes, code copying and quote highlights"`

---

### Task 9: Full-screen images

**Files:** Create `theme/assets/js/images.js`. Modify `article.css`. Create fixture post `images` (image with caption, linked image, gallery of five). Test `tests/images.spec.mjs`.

- [ ] **Step 1: Write failing tests:** tapping an image opens a `dialog` with the image and its caption; Escape, a tap outside and Close each close it, keep the scroll position and return focus; Enter opens it from the keyboard; arrow keys and a swipe move through a gallery and stop at its ends; a linked image follows its link; the large version comes from the image's largest `srcset` entry; the page behind doesn't scroll.
- [ ] **Step 2: Run `npm test -- images`.** Expected: FAIL.
- [ ] **Step 3: Implement** with the native `dialog` element and pointer events. Each image gets a real button with the label "Open image full screen".
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Open article images full screen"`

---

### Task 10: Every editor card

**Files:** Create `theme/assets/css/cards.css`, fixture post `cards`. Modify `theme/package.json` (`"card_assets": true`). Test `tests/cards.spec.mjs`.

- [ ] **Step 1: Create the `cards` fixture** with every card in Ghost 6.85's editor, in each width it offers: image, gallery, Markdown, HTML, bookmark, embed, button, callout (each color), toggle, call to action (each layout, with sponsored label), signup, header, product, audio, video, file, divider, quote and alternative quote, table, Transistor and NFT. List them in the fixture as an array named `CARDS`.
- [ ] **Step 2: Write failing tests:** every name in `CARDS` renders one visible element; no card overflows at 320, 390, 800 and 1440px; computed `box-shadow` is `none` and `border-width` is `0px` for boxed cards; corners are 4px; colors the owner picked are the same in light and dark; every other card passes axe color contrast in both schemes; wide cards start at the line and end at the window's edge; full-width cards span the window; captions of wide images sit in the margin at 800, 840, 900 and 1440px.
- [ ] **Step 3: Run `npm test -- cards`.** Expected: FAIL.
- [ ] **Step 4: Write `cards.css`** from the mockup's card rules.
- [ ] **Step 5: Run `npm test`.** Expected: PASS. Look at every card at 390px and 1440px in both schemes, and send Evan pictures of the ones the mockup didn't show: video, header, NFT and Transistor.
- [ ] **Step 6: Commit.** `git commit -m "Style every editor card"`

---

### Task 11: Difficult sites and the full checks

**Files:** Create `tests/site/fixtures/{new,difficult}.mjs`, `tests/{layout,accessibility,weight}.spec.mjs`. Modify `start.mjs`, `playwright.config.mjs`.

**Interfaces — Produces:** sites `writer` (2368), `new` (2369), `difficult` (2370) and `subfolder` (2371, the writer fixture at `http://localhost:2371/blog/`), started in parallel; `PAGES: {name, site, path}[]` in `tests/pages.mjs`, used by every sweep.

- [ ] **Step 1: Write the fixtures.** `new` seeds nothing. `difficult` is the spec's difficult site, plus a title that is one 60-character word and an announcement bar.
- [ ] **Step 2: Write `layout.spec.mjs`:** for each of `PAGES`, at 320, 360, 390, 430, 768, 800, 900, 1024, 1440 and 2200px, in both schemes: no horizontal overflow, no script errors, no failed requests, no two margin items overlapping each other, the text or a full-width image, and tap targets at least 44px high under 800px. At 200% text size, 390px wide: no overflow and no clipped text.
- [ ] **Step 3: Write `accessibility.spec.mjs`** (axe, WCAG 2.2 AA tags, every page in both schemes, plus open menu, open image and open contents) **and `weight.spec.mjs`** (the CSS, JavaScript and font limits measured from compressed responses; layout shift under 0.1 on every page with fonts and images delayed 300ms).
- [ ] **Step 4: Add WebKit and Firefox** for `smoke`, `shell`, `article`, `sections` and `images`. Add a print test: an article's print layout hides header, footer, comments and buttons, and shows images and footnotes.
- [ ] **Step 5: Run `npm test`.** The `subfolder` site must have no failed requests, and its search, menu and post links must stay under `/blog/`. Fix what fails, in the file that owns it. Expected at the end: PASS in under 5 minutes, running sites and files in parallel.
- [ ] **Step 6: Commit.** `git commit -m "Check every page on difficult sites, screens and browsers"`

---

### Task 12: Pictures, the pre-push hook and GitHub Actions

**Files:** Create `tests/pictures.spec.mjs`, `tests/pictures/*.png`, `scripts/hooks/pre-push`, `.github/workflows/{check,dependabot-automerge}.yml`, `.github/dependabot.yml`.

- [ ] **Step 1: Write `pictures.spec.mjs`** with `toHaveScreenshot` for every page type at 390px light, 390px dark and 1440px light, dates and comment ages fixed. The committed pictures are the "before and after" in a pull request, because GitHub shows image changes side by side. `npm run pictures` updates them.
- [ ] **Step 2: Write the hook.** It checks the commit being pushed in a throwaway worktree: `npm ci`, `npm run lint:theme`, `npm test`. It runs for any branch, because pull requests aren't checked again in GitHub Actions, and skips deletions and tags. Prove it: push a branch with a deliberate overflow and see the push refused, then remove it.
- [ ] **Step 3: Write `check.yml`** on `ubuntu-26.04`, one job: Dependabot pull requests run the pinned versions; every Monday it runs with `GHOST_IMAGE=ghost:6-bookworm` and `gscan@latest`. A weekly failure comments on the open issue titled "Weekly check failed", or opens it. Prove it with a manual run against a Ghost image name that doesn't exist, then close the issue.
- [ ] **Step 4: Copy `dependabot-automerge.yml`** from `evanwon/gh-repos-evanwon` (`repo-workflows/`) unchanged, and set Dependabot to weekly for npm and Actions.
- [ ] **Step 5: Commit and push.** Expected: the hook passes. `git commit -m "Add pictures, the pre-push check and the weekly check"`

---

### Task 13: Translations and the README

**Files:** Create `README.md`, `scripts/locales.mjs`, `tests/copy.spec.mjs`. Modify `theme/locales/`. Delete `docs/mockup/`.

- [ ] **Step 1: Write failing tests:** every `{{t "…"}}` string in `theme/` is in `en.json` and every `en.json` key is used; the site set to German shows Ghost's shared German for "Subscribe" and "Sign in", and English for strings with no translation.
- [ ] **Step 2: Write `locales.mjs`,** which copies only the strings Firsthand uses from `@tryghost/theme-translations` into `theme/locales/`.
- [ ] **Step 3: Write the README** for a site owner: install; write the intro page, choose it, and set its canonical URL to the homepage; the seven settings; a footnote example to copy, and that only the passage with footnotes needs a Markdown card; rewording a heading breaks links to it; turning off Ghost's floating button; adding a code highlighter; the commands for working on the theme.
- [ ] **Step 4: Delete the mockup, run `npm test`, commit.** Expected: PASS. `git commit -m "Add translations and the owner's guide"`

---

### Task 14: Releases

**Files:** Create `.github/workflows/release.yml`.

**Decision needed from Evan first.** On GitHub's Free plan, a private repository can't keep the Ghost key in an environment that only `main` can use, and can't require checks before a merge.

| Option | What it means |
|---|---|
| **Make the repository public (recommended)** | The key is protected as the design describes, merges can require checks, and Actions minutes are free. Anyone can read and reuse the theme's code. It holds no secrets or personal content. |
| Keep it private | The key becomes an ordinary repository secret, which any workflow on any branch can use. Evan is the only person who can push there. |
| Pay for GitHub Pro | Private and protected, for a monthly price. |

- [ ] **Step 1: Apply his choice.** If public: check the full history for secrets with `gitleaks`, look through every file for personal content, get his explicit yes, then change visibility, add the `production` environment limited to `main`, and a ruleset like Solo's.
- [ ] **Step 2: Write `release.yml`.** Triggers: a push to `main` that changes `theme/**`, and a manual run with a `version` input (a tag or `main`). The push trigger does nothing unless the repository variable `AUTO_RELEASE` is `on`. Job `check`: check out that version, stamp `1.0.<run number>`, run `gscan --fatal`, upload `theme/`. Job `release`: no npm and no checkout of code; download, set file modes to 644, run `TryGhost/action-deploy-theme` pinned to the commit Solo uses, with `theme-name: firsthand`. Job `tag`: `contents: write`, tags the version. One release at a time (`concurrency`).
- [ ] **Step 3: Prove it without touching the live site:** run `check` by hand, download the artifact, install it in a clean local Ghost, and see the smoke test pass. Push a change outside `theme/` and see no run; push one inside it with `AUTO_RELEASE` unset and see the jobs skipped.
- [ ] **Step 4: Ask Evan to add the two secrets himself,** `GHOST_ADMIN_API_URL` and `GHOST_ADMIN_API_KEY`, from a new Ghost integration named Firsthand. Commit. `git commit -m "Add releases"`

---

### Task 15: Move evanw.com to Firsthand

Every step that touches the live site waits for Evan's yes.

- [ ] **Step 1: Try his content locally.** Evan exports his content from Ghost Admin into `private/`. Copy his public images there. Run the layout, accessibility and picture sweeps against it, and look at every post at 390px and 1440px. Confirm that section links from his current site land on the same headings.
- [ ] **Step 2: Second phone test,** with his content, using Task 5's list plus full-screen images, section sharing and footnotes. Fix what he finds.
- [ ] **Step 3: With his yes, prepare the live site.** Turn off the Deploy workflow in `evanwon/Solo` (`gh workflow disable deploy.yml --repo evanwon/Solo`), and confirm it reads "disabled_manually". Evan writes the intro page in Ghost.
- [ ] **Step 4: With his yes, run the first release** from `main`. The new theme starts with default settings, so set the seven settings with him straight away.
- [ ] **Step 5: Check the live site** at phone and desktop width: homepage, an article reached by an old section link, subscribe with an address of his, sign in, search, comments, light and dark. If anything is wrong, activate `solo-evanw` again in Ghost Admin.
- [ ] **Step 6: Set `AUTO_RELEASE` to `on`,** close "Build Firsthand version 1", and ask Evan what to do with the Solo repository and its open issues.
