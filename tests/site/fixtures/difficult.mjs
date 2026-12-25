// Everything the writer's site isn't: in Arabic with some Latin words, so mirrored, with a very long name, nine links in the
// menu, titles that go on, a title of one 60-letter word, a pale yellow accent, an announcement bar, and no photo, cover,
// logo or icon. Only `/pictures/` and `/cards/` have images, to see that captions, galleries and cards are mirrored too.
import {join} from 'node:path';
import {cardsArticle} from './cards.mjs';
import {aside, card, code, h2, h, image, italic, lexical, link, ol, p, paywall, quote, ul} from '../lexical.mjs';

const picture = name => join(import.meta.dirname, 'images', `${name}.jpg`);
const NAME = 'دفتر سلمى عبد الرحمن الوادي عن الخبز والعمل والبيوت القديمة وما بقي فيها';
const BIO = 'سلمى تكتب عن الخبز والعمل والبيوت القديمة، وتجيب عن الرسائل ببطء، لكنها تجيب. نشرت قبل ذلك في Small Boats Quarterly.';

export default async function seed(admin) {
  await admin.empty();
  await admin.owner({
    name: 'سلمى عبد الرحمن إبراهيم الوادي الكاتبة', slug: 'salma', bio: BIO,
    location: 'البيت الثالث بعد الفرن، حارة الخبازين القديمة', website: 'https://salma.example',
    bluesky: 'salma.example.com', mastodon: 'example.social/@salma', threads: 'salma', linkedin: 'salma', youtube: '@salma'
  });
  const links = labels => labels.map((label, index) => ({label, url: `/${['', 'about/', 'pictures/', 'code/', 'tag/bread/'][index % 5]}`}));
  await admin.settings({
    title: NAME,
    description: 'أكتب عن الخبز والعمل والبيوت القديمة، وعن الأشياء الصغيرة التي لا ينتبه إليها أحد حتى تنكسر، ثم أكتب عن إصلاحها.',
    locale: 'ar',
    // A pale yellow: white words on it can't be read, nor its own words on white.
    accent_color: '#ffe14d',
    cover_image: null,
    portal_button: false,
    navigation: links(['الصفحة الأولى', 'عن الكاتبة', 'مقالات طويلة جدا', 'وصفات الخبز', 'البيوت القديمة', 'Newsletter', 'رسائل القراء', 'الأرشيف الكامل', 'تواصل معي']),
    secondary_navigation: links(['سياسة الخصوصية وشروط الاستخدام', 'RSS', 'النشرة البريدية القديمة', 'Colophon', 'شكر']),
    bluesky: 'salma.example.com', mastodon: 'example.social/@salma', threads: 'salma', linkedin: 'salma', youtube: '@salma',
    comments_enabled: 'all',
    announcement_content: '<p>النشرة في إجازة حتى آخر الشهر. الرسائل القديمة كلها في <a href="/page/2/">الأرشيف</a>، والخبز في الفرن.</p>',
    announcement_visibility: ['visitors', 'free_members', 'paid_members'],
    announcement_background: 'dark'
  });
  await admin.tag({
    name: 'الخبز والعجين وكل ما يخرج من الفرن في الصباح الباكر', slug: 'bread',
    description: 'وصفات قليلة وحكايات كثيرة، ومعظمها عن الخبز الذي احترق.'
  });
  await admin.page({slug: 'about', title: 'عن الكاتبة', status: 'published', lexical: lexical([p(BIO), h2('المراسلة'), p('أكتبوا إلى hello@salma.example وسأجيب.')])});

  const names = ['cover', 'notebook', 'stack', 'shelf', 'stapled', 'harbor', 'stamp', 'portrait'];
  const pictures = Object.fromEntries(await Promise.all(names.map(async name => [name, await admin.image(picture(name))])));
  const posts = [
    ['patience', 'لماذا لا ينتظر الخبز أحدا، وما الذي تعلمته من فرن قديم في بيت لم يعد لنا، وكيف صار الانتظار نفسه هو العمل كله', {
      custom_excerpt: 'مقالة طويلة عن فرن صغير، وعن Sourdough، وعن الصبر الذي لم أكن أعرف أنه عندي.',
      lexical: lexical(essay())
    }],
    ['one-word', 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunte', {
      custom_excerpt: 'كلمة واحدة من ستين حرفا، وجدتها على لوحة قرب النهر.', lexical: lexical([p('لم أستطع أن أنطقها، فكتبتها.')])
    }],
    ['pictures', 'صور من أسبوع بلا هاتف.', {lexical: lexical(gallery(pictures))}],
    // An article in English on a site in Arabic, with every card.
    ['cards', 'Every kind of card, on a site in Arabic', {lexical: await cardsArticle(admin, pictures)}],
    ['members', 'رسائل لم أرسلها.', {visibility: 'members', lexical: lexical([p('في الدرج تسع عشرة رسالة.'), paywall(), p('هذا الجزء للأعضاء.')])}],
    ...['الحساء', 'Walking، أو المشي في الطريق نفسه كل يوم.', 'دراجة أصلحتها مرتين', 'كيف أخطط لأسبوعي بورقة واحدة', 'أشياء كتبت جدتي أسماءها عليها', 'القراءة قرب النافذة', 'نقلت مكتبي بعيدا عن النافذة لأن المنظر كان جميلا أكثر من اللازم']
      .map((title, index) => [`short-${index}`, title, {lexical: lexical([p('هذه مقالة قصيرة. فيها سطران لا غير، وقد كتبتهما قبل الفجر، ثم نسيت أن أضيف إليهما شيئا آخر، فبقيا كما هما.')])}])
  ];
  for (const [index, [slug, title, data]] of posts.entries()) {
    await admin.post({slug, title, status: 'published', published_at: new Date(Date.UTC(2026, 10, 28 - index, 12)).toISOString(), tags: [{name: 'الخبز والعجين وكل ما يخرج من الفرن في الصباح الباكر'}, {name: 'العمل'}, {name: 'Bread'}], ...data});
  }
}

function essay() {
  return [
    p('كان الفرن في بيت جدي يحتاج إلى ساعتين حتى يسخن. لم يكن أحد يشكو من ذلك. كنا نضع ', link('الحطب', 'https://example.com/wood'), '، ثم نجلس، ثم نتكلم، ', italic('وكان الكلام هو الجزء الذي بقي'), '.'),
    p('Sourdough كلمة تعلمتها متأخرة. أما الخميرة نفسها فكانت عندنا في جرة على الرف منذ قبل أن أولد (عام 1987 تقريبا).'),
    h2('الجرة التي على الرف'),
    p('تُطعم الجرة كل يوم بملعقتين من الطحين. إذا نسيتها يوما سامحتك، وإذا نسيتها أسبوعا كاملا بدأت من جديد.'),
    ul('لا تفتح الفرن قبل عشرين دقيقة', 'اكتب التاريخ على الجرة', 'لا تعتذر عن الرغيف الأول'),
    quote('الرغيف الأول للفرن، والثاني للجيران، والثالث لنا.'),
    h2('ما الذي يحدث عندما ترتفع الحرارة أكثر من اللازم، ولماذا كنا نترك الباب مواربا حتى في الشتاء، وماذا كان يقول الجيران'),
    p('استعملت برنامجا صغيرا لأحسب الوقت، واسمه ', code('bake --minutes 40'), '، وهو يعمل هكذا:'),
    card('codeblock', {code: 'const minutes = 40; // the oven at home needs forty minutes, and the one at the bakery needs only twenty-five\nawait bake(minutes);', language: 'js', caption: 'البرنامج كله، بلا زيادة.'}),
    ol('اخلط', 'انتظر', 'اخبز'),
    aside('الخبز لا ينتظر أحدا.'),
    h(3, 'ملاحظة عن الملح'),
    card('markdown', {markdown: 'الملح آخر شيء.[^salt] هكذا تعلمت.[^aunt]\n\n[^salt]: وليس قبل أن يرتاح العجين.\n\n[^aunt]: من خالتي، وهي تعلمت ذلك من *Elizabeth David*.'}),
    h2('الخاتمة'),
    card('html', {html: '<table><tr><th>الرغيف</th><th>الدقائق</th></tr><tr><td>الأول</td><td>40</td></tr><tr><td>الثاني</td><td>35</td></tr></table>'}),
    p('بعنا البيت. بقي الفرن فيه.')
  ];
}

function gallery({harbor, shelf, stamp, notebook, stapled, cover, stack}) {
  return [
    p('ذهب الهاتف إلى الإصلاح يوم الاثنين، فأخذت الكاميرا.'),
    image({src: harbor, width: 1980, height: 660, cardWidth: 'wide', alt: 'بيوت ملونة على الميناء', caption: 'الميناء يوم الثلاثاء، وكل نافذة مضاءة فيه لشخص أدين له برسالة.'}),
    p('ثم أمطرت، فصورت الرف.'),
    image({src: shelf, width: 1200, height: 1800, alt: 'ثلاثة رفوف من الجرار', caption: 'الرف كما تركته جدتي.'}),
    p('وهذا طابع بريد صغير.'),
    image({src: stamp, width: 320, height: 400, alt: 'طابع بريد', caption: 'بحجمه الحقيقي تقريبا.'}),
    card('gallery', {
      images: [[notebook, 2000, 1250, 'الأول'], [stapled, 1200, 1200, 'الثاني'], [cover, 2000, 1125, 'الثالث'], [stack, 1800, 1200, 'الرابع']]
        .map(([src, width, height, alt], index) => ({src, width, height, alt, row: Math.floor(index / 3), fileName: `${index}.jpg`})),
      caption: 'أربعة صباحات.'
    }),
    image({src: cover, width: 2000, height: 1125, cardWidth: 'full', alt: 'عبارة على الماء', caption: 'العبارة التي لا تنتظر أحدا.'}),
    p('عاد الهاتف يوم السبت.')
  ];
}
