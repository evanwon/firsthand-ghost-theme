// Everything the writer's site isn't: in German with some English, with a very long name, nine links in the menu, titles that
// go on, a title of one 60-letter word, a pale yellow accent, an announcement bar, and no photo, cover, logo or icon. Only
// `/pictures/` and `/cards/` have images.
import {join} from 'node:path';
import {cardsArticle} from './cards.mjs';
import {aside, card, code, h2, h, image, italic, lexical, link, ol, p, paywall, quote, ul} from '../lexical.mjs';

const picture = name => join(import.meta.dirname, 'images', `${name}.jpg`);
const NAME = 'Elisabeths Notizbuch über Brot, Arbeit und alte Häuser und alles, was von ihnen übrig geblieben ist';
const BIO = 'Elisabeth schreibt über Brot, Arbeit und alte Häuser. Briefe beantwortet sie langsam, aber sie beantwortet sie. Früher bei Small Boats Quarterly.';
const TOPIC = 'Brot, Teig und alles, was am frühen Morgen aus dem Ofen kommt';

export default async function seed(admin) {
  await admin.empty();
  await admin.owner({
    name: 'Elisabeth Wilhelmine von Hohenlohe-Schwarzenbacher', slug: 'elisabeth', bio: BIO,
    location: 'Drittes Haus hinter der Bäckerei, Alte Handwerkergasse', website: 'https://elisabeth.example',
    bluesky: 'elisabeth.example.com', mastodon: 'example.social/@elisabeth', threads: 'elisabeth', linkedin: 'elisabeth', youtube: '@elisabeth'
  });
  const links = labels => labels.map((label, index) => ({label, url: `/${['', 'about/', 'pictures/', 'code/', 'tag/bread/'][index % 5]}`}));
  await admin.settings({
    title: NAME,
    description: 'Ich schreibe über Brot, Arbeit und alte Häuser, und über die kleinen Dinge, die niemand bemerkt, bis sie zerbrechen, und dann über ihre Reparatur.',
    locale: 'de',
    // A pale yellow: white words on it can't be read, nor its own words on white.
    accent_color: '#ffe14d',
    cover_image: null,
    portal_button: false,
    navigation: links(['Startseite', 'Über die Autorin', 'Sehr lange Aufsätze', 'Brotrezepte', 'Alte Häuser', 'Newsletter', 'Leserbriefe', 'Das ganze Archiv', 'Kontakt']),
    secondary_navigation: links(['Datenschutzerklärung und Nutzungsbedingungen', 'RSS', 'Der alte Newsletter', 'Colophon', 'Danke']),
    bluesky: 'elisabeth.example.com', mastodon: 'example.social/@elisabeth', threads: 'elisabeth', linkedin: 'elisabeth', youtube: '@elisabeth',
    comments_enabled: 'all',
    announcement_content: '<p>Der Newsletter macht Pause bis zum Monatsende. Alle alten Briefe sind im <a href="/page/2/">Archiv</a>, und das Brot ist im Ofen.</p>',
    announcement_visibility: ['visitors', 'free_members', 'paid_members'],
    announcement_background: 'dark'
  });
  await admin.tag({name: TOPIC, slug: 'bread', description: 'Wenige Rezepte und viele Geschichten, die meisten über Brot, das verbrannt ist.'});
  await admin.page({slug: 'about', title: 'Über die Autorin', status: 'published', lexical: lexical([p(BIO), h2('Schreiben'), p('Schreibt an hello@elisabeth.example, und ich antworte.')])});

  const names = ['cover', 'notebook', 'stack', 'shelf', 'stapled', 'harbor', 'stamp', 'guest'];
  const {guest: portrait, ...rest} = Object.fromEntries(await Promise.all(names.map(async name => [name, await admin.image(picture(name))])));
  const pictures = {...rest, portrait};
  const posts = [
    ['patience', 'Warum Brot auf niemanden wartet, was ich von einem alten Ofen in einem Haus gelernt habe, das uns nicht mehr gehört, und wie das Warten selbst zur ganzen Arbeit wurde', {
      custom_excerpt: 'Ein langer Aufsatz über einen kleinen Ofen, über Sauerteig und über die Geduld, von der ich nicht wusste, dass ich sie habe.',
      lexical: lexical(essay())
    }],
    ['one-word', 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunte', {
      custom_excerpt: 'Ein einziges Wort aus sechzig Buchstaben, gefunden auf einem Schild am Fluss.', lexical: lexical([p('Ich konnte es nicht aussprechen, also habe ich es aufgeschrieben.')])
    }],
    ['pictures', 'Bilder aus einer Woche ohne Telefon.', {lexical: lexical(gallery(pictures))}],
    ['cards', 'Every kind of card, on a pale accent', {lexical: await cardsArticle(admin, pictures)}],
    ['members', 'Briefe, die ich nicht geschickt habe.', {visibility: 'members', lexical: lexical([p('In der Schublade liegen neunzehn Briefe.'), paywall(), p('Dieser Teil ist für Mitglieder.')])}],
    // Often enough for a second page.
    ...Array(4).fill(['Suppe', 'Walking, oder jeden Tag denselben Weg gehen.', 'Ein Fahrrad, zweimal repariert', 'Wie ich meine Woche auf einem Blatt Papier plane', 'Dinge, auf die meine Großmutter ihren Namen schrieb', 'Lesen am Fenster', 'Ich habe meinen Schreibtisch vom Fenster weggerückt, weil die Aussicht schöner war, als es für die Arbeit gut ist']).flat()
      .map((title, index) => [`short-${index}`, title, {lexical: lexical([p('Dies ist ein kurzer Aufsatz. Er hat nur zwei Zeilen, die ich vor der Dämmerung geschrieben habe, und dann habe ich vergessen, ihnen noch etwas hinzuzufügen, also blieben sie, wie sie waren.')])}])
  ];
  for (const [index, [slug, title, data]] of posts.entries()) {
    await admin.post({slug, title, status: 'published', published_at: new Date(Date.UTC(2026, 10, 28 - index, 12)).toISOString(), tags: [{name: TOPIC}, {name: 'Arbeit'}, {name: 'Bread'}], ...data});
  }
}

function essay() {
  return [
    p('Der Ofen im Haus meines Großvaters brauchte zwei Stunden, bis er heiß war. Niemand beschwerte sich. Wir legten ', link('das Holz', 'https://example.com/wood'), ' hinein, setzten uns, redeten, ', italic('und das Reden ist der Teil, der geblieben ist'), '.'),
    p('Das Wort Sauerteig habe ich spät gelernt. Der Teig selbst stand in einem Glas im Regal, seit bevor ich geboren wurde (ungefähr 1987).'),
    h2('Das Glas im Regal'),
    p('Das Glas bekommt jeden Tag zwei Löffel Mehl. Wer es einen Tag vergisst, dem wird verziehen, und wer es eine Woche vergisst, fängt von vorn an.'),
    ul('Den Ofen nicht vor zwanzig Minuten öffnen', 'Das Datum auf das Glas schreiben', 'Sich nicht für das erste Brot entschuldigen'),
    quote('Das erste Brot ist für den Ofen, das zweite für die Nachbarn, das dritte für uns.'),
    h2('Was geschieht, wenn die Hitze zu groß wird, warum wir die Tür sogar im Winter einen Spalt offen ließen, und was die Nachbarn dazu sagten'),
    p('Um die Zeit zu messen, benutze ich ein kleines Programm namens ', code('bake --minutes 40'), ', und es geht so:'),
    card('codeblock', {code: 'const minutes = 40; // the oven at home needs forty minutes, and the one at the bakery needs only twenty-five\nawait bake(minutes);', language: 'js', caption: 'Das ganze Programm.'}),
    ol('Mischen', 'Warten', 'Backen'),
    aside('Brot wartet auf niemanden.'),
    h(3, 'Eine Bemerkung zum Salz'),
    card('markdown', {markdown: 'Das Salz kommt zuletzt.[^salt] So habe ich es gelernt.[^aunt]\n\n[^salt]: Und nicht, bevor der Teig geruht hat.\n\n[^aunt]: Von meiner Tante, die es von *Elizabeth David* hat.'}),
    h2('Schluss'),
    card('html', {html: '<table><tr><th>Brot</th><th>Minuten</th></tr><tr><td>Das erste</td><td>40</td></tr><tr><td>Das zweite</td><td>35</td></tr></table>'}),
    p('Wir haben das Haus verkauft. Der Ofen ist dort geblieben.')
  ];
}

function gallery({harbor, shelf, stamp, notebook, stapled, cover, stack}) {
  return [
    p('Am Montag kam das Telefon in die Reparatur, also nahm ich die Kamera.'),
    image({src: harbor, width: 1980, height: 660, cardWidth: 'wide', alt: 'Bunte Häuser am Hafen', caption: 'Der Hafen am Dienstag. Hinter jedem hellen Fenster wohnt jemand, dem ich einen Brief schulde.'}),
    p('Dann regnete es, also fotografierte ich das Regal.'),
    image({src: shelf, width: 1200, height: 1800, alt: 'Drei Regalbretter mit Gläsern', caption: 'Das Regal, wie meine Großmutter es hinterlassen hat.'}),
    p('Und das ist eine kleine Briefmarke.'),
    image({src: stamp, width: 320, height: 400, alt: 'Eine Briefmarke', caption: 'Ungefähr in ihrer wirklichen Größe.'}),
    card('gallery', {
      images: [[notebook, 2000, 1250, 'Der erste'], [stapled, 1200, 1200, 'Der zweite'], [cover, 2000, 1125, 'Der dritte'], [stack, 1800, 1200, 'Der vierte']]
        .map(([src, width, height, alt], index) => ({src, width, height, alt, row: Math.floor(index / 3), fileName: `${index}.jpg`})),
      caption: 'Vier Morgen.'
    }),
    image({src: cover, width: 2000, height: 1125, cardWidth: 'full', alt: 'Eine Fähre auf dem Wasser', caption: 'Die Fähre, die auf niemanden wartet.'}),
    p('Am Samstag kam das Telefon zurück.')
  ];
}
