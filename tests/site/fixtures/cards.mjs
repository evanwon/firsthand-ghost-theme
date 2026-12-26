// Every card in Ghost's editor, with the options that change how it looks, for the demo writer's article `/cards/`.
// Nothing in it loads from another site: what an embed would show is drawn here, and the sound is a note made below.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {aside, card, h2, image, lexical, p, quote} from '../lexical.mjs';

const TABLE = `| Notebook | Pages used | Where it is now |
| --- | --- | --- |
| Italian, leather | 1 | In the drawer |
| Gray, stapled | 80 | On the shelf |`;

// Copied from Ghost's renderer for old posts (kg-default-cards), because the editor no longer makes these. The logo
// stands in for OpenSea's, which Ghost loads from its own server.
const nft = ({stamp}) => `<figure class="kg-card kg-embed-card kg-nft-card kg-card-hascaption">
  <a class="kg-nft-card-container" href="https://example.com/nft">
    <div class="kg-ntf-image-container"><img class="kg-nft-image" src="${stamp}"></div>
    <div class="kg-nft-metadata">
      <div class="kg-nft-header">
        <h4 class="kg-nft-title"> The seven-forty, canceled </h4>
        <img src="${stamp}" class="kg-nft-opensea-logo">
      </div>
      <div class="kg-nft-creator">
        Created by <span class="kg-nft-creator-name">Ines Halloran</span>
        &bull; Small Boats
      </div>
      <p class="kg-nft-description">One of nineteen. The other eighteen are also of the ferry.</p>
    </div>
  </a><figcaption>A stamp nobody can put on a letter.</figcaption>
</figure>`;

const player = (width, height, words, color) => `src="data:text/html,${encodeURIComponent(
  `<body style="margin:0;height:100vh;display:grid;place-items:center;background:${color};color:white;font:16px sans-serif">${words}`
)}" width="${width}" height="${height}" frameborder="0" title="${words}"`;

const video = (media, fields) => card('video', {
  src: media.ferry, mimeType: 'video/webm', width: 640, height: 360, duration: 3, thumbnailSrc: media.cover, thumbnailWidth: 2400, thumbnailHeight: 1350,
  caption: '', cardWidth: 'regular', loop: false, ...fields
});
const callout = backgroundColor => card('callout', {backgroundColor, calloutEmoji: '✏️', calloutText: 'Write something wrong on page one. <a href="https://example.com">Any misspelled word</a> will do.'});
const toggle = (heading, content) => card('toggle', {heading, content});
const bookmark = (media, fields) => card('bookmark', {
  url: 'https://example.com/ferry', caption: '',
  metadata: {title: 'What the ferry timetable taught me about deadlines', description: 'A boat leaves whether or not you are ready, and that turns out to be a kindness.', author: 'Evan Firsthand', publisher: 'Harbor Notes', icon: media.stamp, thumbnail: media.cover, ...fields}
});
const file = (media, fields) => card('file', {src: media.template, fileTitle: 'Notebook template', fileCaption: 'Two pages, ready to print', fileName: 'template.pdf', fileSize: 86_016, ...fields});
const audio = (media, fields) => card('audio', {src: media.note, title: 'Soup, read aloud', duration: 20, mimeType: 'audio/wav', thumbnailSrc: '', ...fields});
const cta = fields => card('call-to-action', {
  layout: 'minimal', alignment: 'left', textValue: '<p>Gray notebooks, stapled by hand, in packs of three. <a href="https://example.com">Read how they’re made</a>.</p>',
  showButton: true, showDividers: true, buttonText: 'See the notebooks', buttonUrl: 'https://example.com/notebooks', buttonColor: 'accent', buttonTextColor: '#FFFFFF',
  hasSponsorLabel: true, sponsorLabel: '<p><span style="white-space: pre-wrap;">Sponsored</span></p>', backgroundColor: 'grey', linkColor: 'text',
  imageUrl: '', imageWidth: null, imageHeight: null, ...fields
});
const picture = src => ({imageUrl: src, imageWidth: 1800, imageHeight: 1200});
const signup = fields => card('signup', {
  alignment: 'left', layout: 'regular', backgroundColor: '#F0F0F0', textColor: '#000000', buttonColor: 'accent', buttonTextColor: '#FFFFFF', buttonText: 'Subscribe',
  header: 'Get the next one by email', subheader: 'New essays, about twice a month.', disclaimer: 'No spam. Unsubscribe anytime.',
  backgroundImageSrc: '', backgroundSize: 'cover', swapped: false, labels: [], successMessage: 'Email sent. Open the link in it to finish subscribing.', ...fields
});
const header = fields => ({...card('header', {
  alignment: 'left', layout: 'regular', backgroundColor: '#000000', textColor: '#FFFFFF', buttonColor: '#ffffff', buttonTextColor: '#000000',
  header: 'A winter of small repairs', subheader: 'Twelve things in the house that work again, one for each week.', buttonEnabled: true, buttonText: 'Start with the lamp', buttonUrl: '/about/',
  backgroundImageSrc: '', backgroundSize: 'cover', swapped: false, size: 'small', style: 'dark', ...fields
}), version: 2});
/** The header card of posts from before 2023. */
const oldHeader = (style, fields) => ({...card('header', {
  size: 'small', style, header: 'Letters from the island', subheader: 'All of them, <a href="https://example.com">even the short ones</a>', buttonEnabled: true, buttonText: 'Read them', buttonUrl: '/about/', backgroundImageSrc: '', ...fields
}), version: 1});

/**
 * By section: the name of each card, which is in the article above it, and what makes it, from the addresses of the
 * uploaded files.
 */
const SECTIONS = {
  'Pictures and film': [
    ['Image', ({notebook}) => image({src: notebook, width: 2000, height: 1250, alt: 'An open notebook', caption: 'As wide as the text.'})],
    ['Image, wide', ({harbor}) => image({src: harbor, width: 1980, height: 660, cardWidth: 'wide', alt: 'Houses along a harbor', caption: 'From the line to the edge.'})],
    ['Image, full width', ({cover}) => image({src: cover, width: 2400, height: 1350, cardWidth: 'full', alt: 'A small ferry', caption: 'All the way across.'})],
    ['Gallery', ({stack, stapled, shelf}) => card('gallery', {
      images: [[stack, 1800, 1200], [stapled, 1200, 1200], [shelf, 1200, 1800]].map(([src, width, height]) => ({src, width, height, alt: 'Notebooks', row: 0, fileName: 'desk.jpg'})),
      caption: 'Three of the desk.'
    })],
    ['Video', media => video(media, {caption: 'The seven-forty, on time.'})],
    ['Video, wide', media => video(media, {cardWidth: 'wide', caption: 'The same boat, from further along the pier.'})],
    ['Video, full width', media => video(media, {cardWidth: 'full', caption: 'And from the hill.'})],
    ['Video that repeats', media => video(media, {loop: true})]
  ],
  'Notes and quotes': [
    ...['grey', 'white', 'blue', 'green', 'yellow', 'red', 'pink', 'purple', 'accent'].map(color => [`Callout, ${color}`, () => callout(color)]),
    ['Callout without a picture', () => card('callout', {backgroundColor: 'grey', calloutEmoji: '', calloutText: 'Only the words.'})],
    ['Quote', () => quote('The good notebook is the one with the coffee on it.')],
    ['Alternative quote', () => aside('The good notebook is the one with the coffee on it.')],
    ['Toggle', () => toggle('What if I spill something on it?', '<p>Then it’s finished being new, and you can <a href="https://example.com">get on with it</a>.</p><ul><li>Tea dries flat.</li><li>Coffee doesn’t.</li></ul>')],
    ['Divider', () => card('horizontalrule')]
  ],
  'Text of other kinds': [
    ['Markdown', () => card('markdown', {markdown: 'Plain words with **bold** ones, and a [link](https://example.com).'})],
    ['Table, from Markdown', () => card('markdown', {markdown: TABLE})],
    ['Table, from HTML', () => card('html', {html: `<table><tr>${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => `<th>${day}</th>`).join('')}</tr><tr>${'<td>Two pages</td>'.repeat(7)}</tr></table>`})],
    ['Code', () => card('codeblock', {code: 'if (page.isBlank) page.write("anything at all, as long as it is not good");', language: 'js', caption: 'Rule one.'})]
  ],
  'Links and files': [
    ['Bookmark', media => bookmark(media)],
    ['Bookmark without a picture', media => ({...bookmark(media, {thumbnail: '', icon: '', publisher: ''}), caption: 'From last winter.'})],
    ['Bookmark with long words', media => bookmark(media, {title: 'https://example.com/things-my-grandmother-labeled/a_file_name_that_goes_on_for_ever_and_has_no_spaces_in_it', description: '', author: 'The Association of People Who Mind Small Boats in Winter', publisher: 'The Harbor and Coastal Path Newsletter'})],
    ['Button', () => card('button', {buttonText: 'See the notebooks', alignment: 'left', buttonUrl: 'https://example.com'})],
    ['Button, centered', () => card('button', {buttonText: 'See the notebooks', alignment: 'center', buttonUrl: 'https://example.com'})],
    ['File', media => file(media)],
    ['File with only a long name', media => file(media, {fileTitle: '', fileCaption: '', fileName: 'notebook-template_final_FINAL_two-pages-ready-to-print_2026.pdf'})],
    ['Audio', media => audio(media)],
    ['Audio without a name', media => audio(media, {title: ''})],
    ['Audio with a cover', media => audio(media, {title: 'What the ferry timetable taught me about deadlines, read aloud on the ferry', thumbnailSrc: media.stapled})]
  ],
  'From other places': [
    ['Embedded video', () => card('embed', {embedType: 'video', url: 'https://example.com/film', html: `<iframe ${player(200, 113, 'A film', '#27424f')} allowfullscreen></iframe>`, metadata: {}, caption: 'Forty seconds of rain.'})],
    ['Embed with a height of its own', () => card('embed', {embedType: 'rich', url: 'https://example.com/song', html: `<iframe ${player('100%', 152, 'A song', '#5d4a2f')}></iframe>`, metadata: {}, caption: ''})],
    ['Post from another site', () => card('embed', {embedType: 'twitter', url: 'https://example.com/post', html: '<blockquote class="twitter-tweet"><p lang="en" dir="ltr">The horse was interested today. Forty-one minutes.</p>&mdash; Jonas Field (@jonas) <a href="https://example.com/post">October 11, 2026</a></blockquote>', metadata: {}, caption: ''})],
    ['NFT', media => card('html', {html: nft(media)})],
    // Ghost shows a new one only to members.
    ['Transistor', () => card('transistor', {accentColor: '', backgroundColor: '', visibility: {web: {nonMember: true, memberSegment: 'status:free,status:-free'}, email: {memberSegment: ''}}})]
  ],
  'Asking for something': [
    ['Call to action', () => cta()],
    ['Call to action with a picture', ({stack}) => cta(picture(stack))],
    ['Call to action, large', () => cta({layout: 'immersive', hasSponsorLabel: false, backgroundColor: 'blue', buttonColor: '#000000'})],
    ['Call to action, large, with a picture', ({stack}) => cta({layout: 'immersive', ...picture(stack), alignment: 'center', linkColor: 'accent'})],
    ['Call to action without a color', ({stack}) => cta({...picture(stack), backgroundColor: 'none'})],
    ['Call to action without a color or lines', () => cta({backgroundColor: 'none', showDividers: false})],
    ...['white', 'green', 'yellow', 'red', 'pink', 'purple'].map(backgroundColor => [`Call to action, ${backgroundColor}`, () => cta({backgroundColor})]),
    ['Call to action with only words', () => cta({hasSponsorLabel: false, showButton: false})],
    ['Product', ({stapled}) => card('product', {
      productImageSrc: stapled, productImageWidth: 1200, productImageHeight: 1200, productTitle: 'Plain stapled notebook, A5', productDescription: '<p>Forty pages, two staples.</p>',
      productButtonEnabled: true, productButton: 'See the notebook', productUrl: 'https://example.com/notebook', productRatingEnabled: true, productStarRating: 4
    })],
    ['Product with only a name', () => card('product', {productTitle: 'Plain stapled notebook, A5', productDescription: '', productButtonEnabled: false, productRatingEnabled: false})],
    ['Signup', () => signup()],
    ['Signup, wide', () => signup({layout: 'wide', backgroundColor: '#ffffff', alignment: 'center'})],
    ['Signup, full width', () => signup({layout: 'full', backgroundColor: 'accent', textColor: '#FFFFFF', buttonColor: '#ffffff', buttonTextColor: '#000000'})],
    ['Signup, full width, with a picture', ({cover}) => signup({layout: 'full', backgroundImageSrc: cover, textColor: '#000000'})],
    ['Signup, split', ({portrait}) => signup({layout: 'split', backgroundImageSrc: portrait})],
    ['Signup without a color', () => signup({backgroundColor: 'transparent', textColor: ''})],
    ['Signup without a color, full width', () => signup({layout: 'full', backgroundColor: 'transparent', textColor: '', alignment: 'center'})],
    ['Signup with only a field', () => signup({header: '', subheader: '', disclaimer: ''})],
    ['Header', () => header()],
    ['Header, wide', () => header({layout: 'wide', backgroundColor: '#e9e2d3', textColor: '#000000', buttonColor: 'accent', buttonTextColor: '#FFFFFF'})],
    ['Header, wide, with a picture', ({shelf}) => header({layout: 'wide', backgroundImageSrc: shelf, backgroundImageWidth: 1200, backgroundImageHeight: 1800, alignment: 'center'})],
    ['Header, full width', () => header({layout: 'full', backgroundColor: 'accent'})],
    ['Header, full width, with a picture', ({shelf}) => header({layout: 'full', backgroundImageSrc: shelf, backgroundImageWidth: 1200, backgroundImageHeight: 1800})],
    ['Header, split', ({portrait}) => header({layout: 'split', backgroundImageSrc: portrait, backgroundImageWidth: 1600, backgroundImageHeight: 2000})],
    ['Header, split, picture second', ({notebook}) => header({layout: 'split', swapped: true, backgroundImageSrc: notebook, backgroundImageWidth: 2000, backgroundImageHeight: 1250})],
    ['Header, split, whole picture', ({stapled}) => header({layout: 'split', backgroundSize: 'contain', backgroundImageSrc: stapled, backgroundImageWidth: 1200, backgroundImageHeight: 1200, backgroundColor: '#dfe5e8', textColor: '#000000'})],
    // White, which Ghost keeps when an owner takes the color away, can't be read on a light page.
    ['Header without a color', () => header({backgroundColor: 'transparent', buttonColor: 'accent', buttonTextColor: '#FFFFFF'})],
    ['Header without a color, full width', () => header({layout: 'full', backgroundColor: 'transparent'})],
    ['Header without a color, split', ({portrait}) => header({layout: 'split', backgroundColor: 'transparent', backgroundImageSrc: portrait, backgroundImageWidth: 1600, backgroundImageHeight: 2000})],
    ['Header without a button', () => header({subheader: '', buttonEnabled: false})],
    ['Header from an old post, dark', () => oldHeader('dark')],
    ['Header from an old post, light', () => oldHeader('light')],
    ['Header from an old post, accent', () => oldHeader('accent')],
    ['Header from an old post, with a picture', ({shelf}) => oldHeader('image', {backgroundImageSrc: shelf})]
  ]
};

/** The names of all cards, in the order of the article. */
export const CARDS = Object.values(SECTIONS).flat().map(([name]) => name);

export async function cardsArticle(admin, pictures) {
  const [ferry, note, template] = await Promise.all([
    admin.file(new File([await readFile(join(import.meta.dirname, 'images', 'ferry.webm'))], 'ferry.webm', {type: 'video/webm'})),
    admin.file(tone()),
    admin.file(new File(['Two pages, ready to print.'], 'template.pdf', {type: 'application/pdf'}))
  ]);
  const media = {...pictures, ferry, note, template};
  return lexical([
    p('This is one of each of the things the editor can put on a page, so that I can see how they sit beside ordinary words. Under each name is the thing itself.'),
    ...Object.entries(SECTIONS).flatMap(([title, cards]) => [h2(title), ...cards.flatMap(([name, make]) => [p(name), make(media)])]),
    p('And that is the last of them.')
  ]);
}

/** Twenty seconds of one quiet note, as a WAV file. */
function tone() {
  const rate = 8000;
  const samples = Uint8Array.from({length: rate * 20}, (_, at) => 128 + 12 * Math.sin(at * 2 * Math.PI * 220 / rate));
  const head = new DataView(new ArrayBuffer(44));
  const write = (at, words) => [...words].forEach((letter, index) => head.setUint8(at + index, letter.charCodeAt()));
  write(0, 'RIFF');
  head.setUint32(4, 36 + samples.length, true);
  write(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, rate, true);
  head.setUint32(28, rate, true);
  head.setUint16(32, 1, true);
  head.setUint16(34, 8, true);
  write(36, 'data');
  head.setUint32(40, samples.length, true);
  return new File([head, samples], 'soup.wav', {type: 'audio/wav'});
}
