# Firsthand

A Ghost theme for one person who writes. The design is `docs/design.md`, which wins over `docs/plan.md` (the build plan) and `docs/mockup/` (the approved look and sample content). In-flight work is on issue #1, "Build Firsthand version 1".

## Commands

Docker does the running: on Windows it is the Docker inside WSL, which these commands find by themselves. Node 24.2 or later, then `npm ci`.

- `npm run site` keeps a Ghost with the theme and the demo writer at `http://localhost:2368` until Ctrl+C. Edits to templates and CSS show on reload. Restart it after adding or removing a template, or changing `theme/package.json`, `theme/locales/` or a fixture.
- `npm test` runs Playwright in its own container against a real Ghost: the running site if it is up to date, otherwise one it starts and removes. Arguments go to Playwright, as in `npm test -- smoke`.
- `npm run shots -- --task 3 --path / --width 390,1440 --scheme light,dark` saves pictures of the site in `shots/`, to look at. It also clicks, types and signs in as a member: `npm run shots -- --help`. In Git Bash, set `MSYS_NO_PATHCONV=1` if an argument with a slash arrives rewritten.
- `npm run lint:theme` runs Ghost's theme validator.
- `uv run scripts/fonts.py` makes `theme/assets/fonts/` from a pinned google/fonts commit.

## Layout

- `theme/` is everything Ghost receives. No build step, and no npm package's code goes in it.
- Don't give a partial the name of one of Ghost's own (`content-cta`, `navigation`, `pagination`, `recommendations`): when requests overlap, Ghost can show its own instead.
- `tests/site/` runs Ghost: `start.mjs` (containers), `ghost.mjs` (Admin API), `fixtures/` (site content; `writer.mjs` is the demo writer), `shots.mjs` and `capture.mjs` (pictures).
- `tests/*.spec.mjs` run in the Playwright container. `SITE_URL`, `SITE_EMAIL` and `SITE_PASSWORD` let a test sign in as the owner with `owner()` from `tests/helpers.mjs`.
- To test a setting, use `preview()` from `tests/helpers.mjs`, which shows one page the site as if it were saved. A test that needs an article of its own makes one with `withArticle()`, which keeps it out of the lists other tests look at. A test that has to save a setting goes in `settings.spec.mjs`, which runs after the others because they would notice, and puts it back, because the site may be the one `npm run site` is keeping. `npm test -- settings --no-deps` runs it alone.
- The demo writer's members are `free@example.com`, `paid@example.com` and `marit@example.com` (the writer, who answers a comment).
- `tests/site/fixtures/images/*.jpg` are drawn from `art/*.svg` by `make.mjs`.
