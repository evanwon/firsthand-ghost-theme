# Firsthand

A clean, minimal Ghost theme for long-form writing.

- `README.md` is for people who use the theme. Ghost's official themes are the benchmark for it: say what an owner needs to do, link to Ghost's docs for what Ghost does, and leave out Ghost's own limits and warnings about unlikely mistakes. Its features are only those that set Firsthand apart from other current themes, the most valuable to an owner first.
- `docs/design.md` is what the theme does and why.
- GitHub issues have the open work.

## Commands

Docker does the running: on Windows it is the Docker inside WSL, which these commands find by themselves. Node 24.2 or later, then `npm ci`.

- `npm run site` keeps a Ghost with the theme and the demo writer at `http://localhost:2368` until Ctrl+C. Edits to templates and CSS show on reload. Restart it after adding or removing a template, or changing `theme/package.json`, `theme/locales/` or a fixture. `npm run site -- difficult` keeps another site from `SITES` in `tests/site/start.mjs` instead: `new` (Ghost as it is after setup), `difficult` (in German, everything too long), `subfolder` (the writer's, at `/blog/`), or several at once.
- `npm test` runs every test with Playwright, in its own container, against real Ghosts that it starts and removes. Arguments go to Playwright, as in `npm test -- smoke --project chromium`, and then the sites that `npm run site` keeps are used if they are up to date, so a few tests take seconds.
- `npm run shots -- --task 3 --path / --width 390,1440 --scheme light,dark` saves pictures of the site in `shots/`, to look at. It also clicks, types and signs in as a member: `npm run shots -- --help`. In Git Bash, set `MSYS_NO_PATHCONV=1` if an argument with a slash arrives rewritten.
- `npm run pictures` takes the pictures in `tests/pictures/` again, after a change that is meant to look different. `npm test` compares every kind of page with them, and a pull request shows them before and after. Look at what changed before committing it.
- `GHOST_IMAGE=ghost:6-bookworm npm test` tests on another Ghost than the one `tests/site/start.mjs` names, without the pictures.
- `npm run lint:theme` runs Ghost's theme validator, and fails on warnings too.
- `npm run locales` makes `theme/locales/` from Ghost's shared translations, all but `en.json`, which is written by hand and has every word of the templates. Run it after changing a word. A Dependabot update of the translations changes nothing until then.
- Every change reaches `main` through a pull request, the owner's too. GitHub runs every test on it, in about 11 minutes. Turn on auto-merge (`gh pr merge --auto --squash`), and it merges when they pass. So don't run all of `npm test` before a push: run the tests about what changed. `git push` runs only Ghost's validator (`scripts/hooks/pre-push`), in seconds.
- `uv run scripts/readme-images.py` takes the README's screenshots in `docs/images/` again, each on a phone and a desktop. Run it after a change that shows in them.
- `uv run scripts/fonts.py` makes `theme/assets/fonts/` from a pinned google/fonts commit.

## Layout

- `theme/` is everything Ghost receives. No build step, and no npm package's code goes in it.
- Don't give a partial the name of one of Ghost's own (`content-cta`, `navigation`, `pagination`, `recommendations`): when requests overlap, Ghost can show its own instead.
- `tests/site/` runs Ghost: `start.mjs` (containers), `ghost.mjs` (Admin API), `fixtures/` (site content; `writer.mjs` is the demo writer), `shots.mjs` and `capture.mjs` (pictures).
- `tests/*.spec.mjs` run in the Playwright container, in Chromium, and those about layout and the reading features in Firefox and WebKit too. A test for one browser only has the tag `@chromium` and says why.
- Every test imports `test` from `tests/helpers.mjs`, which has no internet and fails if a page tries to reach it. A test on another site than the writer's has that site's name as a tag (`@difficult`), which is how `npm test` knows to start it, and its address from `sites`. `owner()` signs in to a site's Admin API.
- `tests/pages.mjs` lists every kind of page on every site. `layout`, `accessibility` and `weight` go through all of it, so a new kind of page goes in that list. What a sweep looks for in a page is in `tests/site/look.mjs`.
- To test a setting, use `preview()` from `tests/helpers.mjs`, which shows one page the site as if it were saved. A test that needs an article of its own makes one with `withArticle()`, which keeps it out of the lists other tests look at. A test that has to save a setting goes in `settings.spec.mjs`, which runs after the others because they would notice, and puts it back, because the site may be the one `npm run site` is keeping. `npm test -- settings --no-deps` runs it alone.
- The demo writer's members are `free@example.com`, `paid@example.com` and `evan@example.com` (the writer, who answers a comment).
- `.github/workflows/check.yml` runs the validator and every test for every pull request, which can't be merged until they pass, and every Monday, without the pictures, on the newest Ghost and gscan. A pull request that changes only Markdown in `docs/` or beside the README passes without them. The owner can override this on a pull request, for an emergency. A Monday that fails is on the issue "Weekly check failed". `dependabot-automerge.yml` is a copy from `evanwon/gh-repos-evanwon`: change it there.
- `.github/workflows/release.yml` puts a change to `theme/` on `main` live on the owner's site, while the repository variable `AUTO_RELEASE` is `on`, and tags it `v1.0.<run number>`. It then loads the site's homepage and the article that changed last (`scripts/check-live.mjs`), and writes an issue if one is broken. Started by hand, it releases `main` or an earlier tag. The version in `theme/package.json` isn't used: `scripts/prepare-release.mjs` writes the real one.
- `tests/site/fixtures/images/` has the demo's photos, and `CREDITS.md` there says where each is from. `make.mjs` makes the two that aren't photos: the stamp and the video.
