// Makes the files in theme/locales/ other than en.json from Ghost's shared translations, the npm package
// @tryghost/theme-translations, which Ghost's own themes use too. Run `npm run locales` after changing words in en.json, or
// for the newer translations that Dependabot has brought. Better words belong there, not here:
// https://github.com/TryGhost/Themes/tree/main/packages/theme-translations
//
// A word without a translation is left out, and Ghost then shows the English. The license of the translations is beside them,
// in ghost-translations-MIT.txt.
import {readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const LOCALES = join(ROOT, 'theme/locales');
const SHARED = join(ROOT, 'node_modules/@tryghost/theme-translations');
const read = (...path) => JSON.parse(readFileSync(join(...path), 'utf8'));

/** Words of this theme that Ghost's translations have in another spelling, with the same meaning. */
const SPELLED = {
  'Email address': 'Your email address',
  'Newer posts': 'Newer Posts',
  'Older posts': 'Older Posts',
  'Paid members only': 'Paid-members only'
};

/** All that the server error page says. */
const ERROR_PAGE = ['This site can’t be reached right now.', 'Try again in a few minutes.'];

/** The version of the package that is installed, and the one that the files in theme/locales/ are from. */
export const {version} = read(SHARED, 'package.json');
export const madeFrom = read(ROOT, 'package.json').config.localesFrom;

/** What belongs in theme/locales/ beside en.json: {'de.json': {Subscribe: 'Abonnieren', …}, …}. */
export function makeLocales() {
  const {'context.json': usedIn, 'en.json': english, ...languages} = Object.fromEntries(
    readdirSync(join(SHARED, 'locales')).map(file => [file, read(SHARED, 'locales', file)])
  );
  // Ghost draws the page that asks for a private site's access code and the message for members, and takes their words from
  // the theme's files.
  const ghostsOwn = Object.keys(usedIn).filter(key => /ghost-private\/|ghost-tpl\/content-cta/.test(usedIn[key]));
  const keys = [...new Set([...Object.keys(read(LOCALES, 'en.json')), ...ghostsOwn])];
  return Object.fromEntries(Object.entries(languages).map(([file, shared]) => {
    const translate = key => shared[key] || shared[SPELLED[key]];
    // error.hbs takes the language of its page from this one, so it is "en" for as long as that page is in English.
    const words = {en: ERROR_PAGE.every(translate) ? file.replace('.json', '') : 'en'};
    for (const key of keys) if (translate(key)) words[key] = translate(key);
    return [file, words];
  }));
}

if (import.meta.main) {
  const save = (path, data, indent) => writeFileSync(join(ROOT, path), `${JSON.stringify(data, null, indent)}\n`);
  const made = makeLocales();
  for (const file of readdirSync(LOCALES)) if (file.endsWith('.json') && file !== 'en.json' && !made[file]) rmSync(join(LOCALES, file));
  for (const [file, words] of Object.entries(made)) save(`theme/locales/${file}`, words, 4);
  save('package.json', {...read(ROOT, 'package.json'), config: {localesFrom: version}}, 2);
  console.log(`${Object.keys(made).length} languages from ${version} of Ghost's translations.`);
}
