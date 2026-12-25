// The editor's own format (Lexical), so fixtures are stored and rendered as a writer's posts are.
// A paragraph's parts are strings, italic('…') or link('…', url).

const element = (type, children, extra) => ({type, version: 1, direction: 'ltr', format: '', indent: 0, children, ...extra});
const text = (value, format = 0) => ({type: 'extended-text', version: 1, detail: 0, format, mode: 'normal', style: '', text: value});
const inline = parts => parts.map(part => typeof part === 'string' ? text(part) : part);

export const italic = value => text(value, 2);
export const code = value => text(value, 16);
export const link = (value, url) => element('link', [text(value)], {url, rel: null, target: null, title: null});

export const p = (...parts) => element('paragraph', inline(parts));
export const h = (level, ...parts) => element('extended-heading', inline(parts), {tag: `h${level}`});
export const h2 = (...parts) => h(2, ...parts);
export const quote = (...parts) => element('quote', inline(parts));
/** Ghost's second style of quote. */
export const aside = (...parts) => element('aside', inline(parts));
const list = (listType, tag) => (...items) => element('list', items.map((item, index) => element('listitem', inline([item]), {value: index + 1})), {listType, tag, start: 1});
/** An item that is itself a list goes one level deeper. */
export const ul = list('bullet', 'ul');
export const ol = list('number', 'ol');

export const card = (type, fields) => ({type, version: 1, ...fields});
export const image = fields => card('image', {title: '', href: '', cardWidth: 'regular', ...fields});
/** Ends the public preview of a post for members. */
export const paywall = () => card('paywall');

export const lexical = blocks => JSON.stringify({root: element('root', blocks)});
