// The words of the theme, and Ghost's translations of them.
import {expect} from '@playwright/test';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {madeFrom, makeLocales, version} from '../scripts/locales.mjs';
import {test} from './helpers.mjs';

const read = file => JSON.parse(readFileSync(`theme/locales/${file}`, 'utf8'));
const files = readdirSync('theme/locales').filter(file => file.endsWith('.json'));

test('en.json lists the words in the templates, and no others', () => {
  const words = readdirSync('theme', {recursive: true}).filter(file => file.endsWith('.hbs')).flatMap(file => (
    [...readFileSync(join('theme', file), 'utf8').matchAll(/(?:\{\{~?|\()\s*t\s+("|')(.*?)\1/g)].map(([, , words]) => words)
  ));
  expect(Object.keys(read('en.json')).sort()).toEqual([...new Set(words)].sort());
  for (const [key, words] of Object.entries(read('en.json'))) expect(words).toBe(key);
});

test('the other languages are as `npm run locales` makes them', () => {
  // A newer package that Dependabot brought may translate more, or better. That is no mistake here.
  test.skip(version !== madeFrom, `The files are from ${madeFrom} of Ghost's translations, and ${version} is installed.`);
  const made = makeLocales();
  expect(files.filter(file => file !== 'en.json').sort()).toEqual(Object.keys(made).sort());
  for (const [file, words] of Object.entries(made)) expect(read(file), file).toEqual(words);
});

test('no translation is empty, or lacks a part that Ghost fills in', () => {
  const parts = words => (words.match(/\{\w+\}/g) ?? []).sort();
  for (const file of files) {
    for (const [key, words] of Object.entries(read(file))) {
      expect(words.trim(), `${file}: ${key}`).not.toBe('');
      expect(parts(words), `${file}: ${key}`).toEqual(parts(key));
    }
  }
});
