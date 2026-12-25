// The demo writer, Marit Osei, who is fictional: an introduction, seventeen posts (which fill two pages), a free member,
// a member with paid access, and comments. Two posts have a guest: one is by two people, and one by somebody without a
// photo. Two posts are featured, two topics have a description, one of them an image, and there are seven recommendations.
// Dates are fixed so that pictures of the site don't change from day to day.
import {join} from 'node:path';
import {cardsArticle} from './cards.mjs';
import {card, code, h2, image, italic, lexical, link, p, paywall, quote, ul} from '../lexical.mjs';

const picture = name => join(import.meta.dirname, 'images', `${name}.jpg`);
const BIO = 'Marit writes essays about work, home, and paying closer attention to both.';

export default async function seed(admin) {
  // A new Ghost comes with a welcome post, a page and a tag.
  for (const type of ['posts', 'pages', 'tags']) {
    const {[type]: items} = await admin.request('GET', `${type}/?limit=all`);
    for (const {id} of items) await admin.request('DELETE', `${type}/${id}/`);
  }

  const [portrait, guest, cover, notebook, stack, shelf, stapled, harbor, stamp] = await Promise.all(
    ['portrait', 'guest', 'cover', 'notebook', 'stack', 'shelf', 'stapled', 'harbor', 'stamp'].map(name => admin.image(picture(name)))
  );

  await admin.owner({
    name: 'Marit Osei', bio: BIO, profile_image: portrait,
    location: 'Bergen, Norway', website: 'https://maritosei.example', bluesky: 'maritosei.example.com', mastodon: 'example.social/@marit'
  });
  await admin.settings({
    title: 'Marit Osei',
    description: 'Essays about work, home, and paying closer attention to both.',
    accent_color: '#0b57d0',
    cover_image: cover,
    // The floating button would cover the text in every picture, and the theme has its own forms.
    portal_button: false,
    navigation: [
      {label: 'About', url: '/about/'},
      {label: 'Essays', url: '/tag/writing/'},
      {label: 'Reading', url: '/tag/reading/'},
      {label: 'Contact', url: '/contact/'}
    ],
    secondary_navigation: [
      {label: 'Colophon', url: '/colophon/'},
      {label: 'RSS', url: '/rss/'}
    ],
    // A new Ghost has its own Facebook and X accounts filled in.
    facebook: null,
    twitter: null,
    bluesky: 'maritosei.example.com',
    mastodon: 'example.social/@marit',
    comments_enabled: 'all'
  });
  const {users: [marit]} = await admin.request('GET', 'users/me/');
  const ines = await admin.author({name: 'Ines Halloran', slug: 'ines', bio: 'Ines repairs books, and reads the ones that come in.', profile_image: guest});
  const jonas = await admin.author({name: 'Jonas Field', slug: 'jonas', bio: 'Jonas keeps the horse on Marit’s path.'});

  for (const [slug, title, body] of [
    ['about', 'About', 'I’m Marit Osei. I write essays about work, home, and paying closer attention to both.'],
    ['contact', 'Contact', 'Letters are welcome. I answer slowly, but I do answer.'],
    ['colophon', 'Colophon', 'Written by hand first, then typed up in the evenings.']
  ]) {
    await admin.page({slug, title, status: 'published', lexical: lexical([p(body)])});
  }

  // The introduction on the homepage: its title is the headline, and its feature image the portrait.
  const intro = await admin.page({
    slug: 'intro',
    // No line ends on the “I”: a space that doesn't break follows it.
    title: 'I’m Marit Osei. I\u00a0write essays about work, home, and paying closer attention to both.',
    status: 'published',
    feature_image: portrait,
    feature_image_alt: 'Marit Osei'
  });
  await admin.themeSettings({intro_page: intro.slug});

  const recommended = recommend(admin);
  await admin.tag({name: 'Writing', slug: 'writing', description: 'On getting words down, and on leaving them alone afterward.'});
  await admin.tag({name: 'Reading', slug: 'reading', description: 'Books, good and bad, and where to read them.', feature_image: stack});

  const cards = cardsArticle(admin, {portrait, cover, notebook, stack, shelf, stapled, harbor, stamp});
  const made = {};
  for (const {date, tags, body, ...post} of posts({notebook, stack, shelf, stapled, cover, harbor, stamp, marit, ines, jonas})) {
    made[post.slug] = await admin.post({status: 'published', published_at: `${date}T12:00:00.000Z`, tags: tags.map(name => ({name})), lexical: lexical(body), ...post});
  }
  await admin.post({
    slug: 'cards', title: 'Every kind of thing I can put on a page', custom_excerpt: 'A specimen sheet, mostly for my own use.',
    status: 'published', published_at: '2026-05-14T12:00:00.000Z', tags: [{name: 'Making'}], lexical: await cards
  });

  await recommended;

  const ada = await admin.member({name: 'Ada Lind', email: 'free@example.com'});
  const tomasz = await admin.member({name: 'Tomasz Wren', email: 'paid@example.com', paid: true});
  // Ghost's comments are written by members, the author's answers too.
  const herself = await admin.member({name: 'Marit Osei', email: 'marit@example.com'});
  const post_id = made['keep-a-notebook'].id;
  await admin.comment(ada.id, {post_id, html: '<p>Bought a gray one on the way home. Page one is a drawing of my own thumb.</p>'});
  const shelfComment = await admin.comment(tomasz.id, {post_id, html: '<p>I have the same shelf. Mine is all fountain pen paper I was saving for a better thought.</p>'});
  await admin.comment(herself.id, {post_id, parent_id: shelfComment.id, html: '<p>The better thought is never coming, Tomasz. Use the paper.</p>'});
}

async function recommend(admin) {
  for (const [title, url, description] of [
    ['Second Shelf', 'https://secondshelf.example', 'Books that somebody else already loved.'],
    ['Plain Repairs', 'https://plainrepairs.example', 'How to mend the thing instead of replacing it.'],
    ['Long Division', 'https://longdivision.example', 'A teacher on what children ask about numbers.'],
    ['Allotment 12', 'https://allotment12.example', 'One small garden, week by week.'],
    ['One Pot', 'https://onepot.example', 'Weeknight cooking from someone who hates washing up.'],
    ['Harbor Notes', 'https://harbornotes.example', 'Tide tables, small boats, and the people who mind them.'],
    ['The Slow Mail', 'https://slowmail.example', 'A letter about letters, sent on the first of the month.']
  ]) {
    await admin.recommendation({title, url, description});
    // Ghost shows the newest first, and knows when each was added only to the second.
    await new Promise(done => setTimeout(done, 1000));
  }
}

function posts({notebook, stack, shelf, stapled, cover, harbor, stamp, marit, ines, jonas}) {
  return [
    {
      slug: 'keep-a-notebook',
      title: 'Keep a notebook you’re allowed to ruin',
      custom_excerpt: 'The expensive ones stay empty. Here is what changed when I bought the cheapest one in the shop.',
      date: '2026-12-14',
      tags: ['Writing', 'Habits', 'Paper'],
      body: notebookEssay({notebook, stack, stapled})
    },
    {
      slug: 'ferry-timetable',
      title: 'What the ferry timetable taught me about deadlines',
      custom_excerpt: 'A boat leaves whether or not you are ready, and that turns out to be a kindness.',
      date: '2026-12-02',
      tags: ['Work'],
      featured: true,
      feature_image: cover,
      feature_image_alt: 'A small ferry crossing gray water toward a headland',
      feature_image_caption: 'The 7:40, which waits for nobody.',
      body: [
        p('The first winter here I missed the morning boat four times. It isn’t a dramatic thing to miss. You stand on the slip with your bag and watch it get smaller.'),
        p('There is no arguing with a timetable printed on a board. I couldn’t ask the ferry for one more day, so I stopped asking other things for it too.')
      ]
    },
    {
      slug: 'soup',
      title: 'Soup',
      custom_excerpt: 'Four ingredients, one pot, and no recipe worth the name.',
      date: '2026-11-21',
      tags: ['Cooking'],
      body: [
        p('Onion, potato, stock, and whatever green thing is about to give up.'),
        p('Cook the onion for longer than seems reasonable. That is the whole secret, and it isn’t much of one.')
      ]
    },
    {
      slug: 'smaller-town',
      title: 'Notes on moving to a smaller town, eighteen months later, for everyone who keeps asking how it’s going',
      custom_excerpt: 'The honest version, including the winter.',
      date: '2026-11-08',
      tags: ['Life'],
      body: [
        p('It’s going well, which is the short answer and the one people would like. The long answer has a February in it.'),
        p('The shop closes at six. The library is open three days a week. I know the name of the man who fixes boilers, and he knows the name of my boiler.')
      ]
    },
    {
      slug: 'how-i-plan-a-week',
      title: 'How I plan a week',
      custom_excerpt: 'One sheet of paper, three lists, and a rule about Fridays.',
      date: '2026-10-26',
      tags: ['Work'],
      body: [
        p('The three lists are what I’ve promised, what I’d like to do, and what I keep moving from one week to the next.'),
        p('On Friday nothing new goes on the sheet. Whatever is left either gets done or gets crossed out honestly.')
      ]
    },
    {
      slug: 'same-path',
      authors: [jonas],
      title: 'Walking the same path every day',
      custom_excerpt: 'Repetition is not the opposite of attention.',
      date: '2026-10-11',
      tags: ['Life'],
      body: [
        p('Out past the boat sheds, along the wall, back by the field with the one horse. Twenty-six minutes if the horse isn’t interested.'),
        p('I used to think I’d seen it by the second week. In the second year I noticed the wall was two walls.')
      ]
    },
    {
      slug: 'finishing-bad-books',
      authors: [marit, ines].map(({id}) => ({id})),
      title: 'The case for finishing bad books',
      custom_excerpt: 'I used to quit by page fifty. I think I was missing the useful part.',
      date: '2026-09-29',
      featured: true,
      tags: ['Reading'],
      body: [
        p('A good book hides how it works. A bad one leaves the scaffolding up, and you can walk around on it.'),
        p('By page two hundred I usually know exactly which sentence I would have cut, and then I go and find its cousin in my own draft.')
      ]
    },
    {
      slug: 'letters-i-didnt-send',
      title: 'Letters I didn’t send',
      custom_excerpt: 'A long one, about a drawer.',
      date: '2026-09-15',
      tags: ['Writing'],
      visibility: 'members',
      body: [
        p('There’s a drawer in the hall with nineteen letters in it. All of them are addressed and none of them are stamped, which I used to think was an accident.'),
        p('The oldest is to a landlord. The newest is to my sister, and it’s four pages long, and I could have called her in the time it took to find the envelope.'),
        paywall(),
        p('This part is for members. The letter to the landlord is about a window, and it is the angriest thing I have ever written in a neat hand.'),
        p('I won’t send any of them now. Writing them was what they were for.')
      ]
    },
    {
      slug: 'bicycle-repaired-twice',
      title: 'A bicycle, repaired twice',
      custom_excerpt: 'The first repair was wrong in an instructive way.',
      date: '2026-09-03',
      tags: ['Making'],
      visibility: 'paid',
      body: [
        p('The chain came off on the hill by the church, and I put it back on the wrong ring with enormous confidence.'),
        paywall(),
        p('This part is for paying members. The second repair took ten minutes, because by then I had looked at the bicycle before touching it.')
      ]
    },
    {
      slug: 'things-my-grandmother-labeled',
      title: 'Things my grandmother labeled',
      custom_excerpt: 'Jars, mostly. Also a brick.',
      date: '2026-08-20',
      tags: ['Life'],
      feature_image: shelf,
      feature_image_alt: 'Three wooden shelves of glass jars and tins, each with a handwritten label',
      feature_image_caption: 'The pantry, as she left it.',
      body: [
        p('She labeled jam with the month and flour with the word “flour”, in case anyone should be in doubt.'),
        p('The brick by the back door has a paper label under tape. It says “door”.')
      ]
    },
    {
      slug: 'reading-in-the-bath',
      title: 'Reading in the bath',
      custom_excerpt: 'Three drowned paperbacks, and I regret only one of them.',
      date: '2026-08-06',
      tags: ['Reading'],
      body: [
        p('A paperback survives one fall. It dries on the radiator, twice as thick, and from then on it stays open by itself.'),
        p('The one I regret was a library book. The librarian held it up by one corner and asked whether it had been good.')
      ]
    },
    {
      slug: 'desk-by-the-window',
      title: 'I moved my desk away from the window',
      custom_excerpt: 'The view was excellent, which was the problem.',
      date: '2026-07-23',
      tags: ['Work'],
      body: [
        p('For two years I could tell you which boats were out and not what I had written that morning.'),
        p('The desk faces a wall now. I still get up to look at the boats, but I have to decide to.')
      ]
    },
    {
      // Headings that are hard to link to: one with a link in it, one in another alphabet, a very long one, and two
      // the same in Markdown cards, which Ghost gives the same address.
      slug: 'sections',
      title: 'An index to one drawer',
      custom_excerpt: 'Everything in it, in the order it came out.',
      date: '2026-07-09',
      tags: ['Making'],
      body: [
        p('I emptied the drawer under the telephone on a wet Sunday and wrote down what was in it, because an index makes a mess look intended.'),
        h2('What came out first'),
        p('String, in four lengths, each too short to use. A key to the house before this one. Three stamps from a country that has since changed its name.'),
        p('I put the key back. You never know with houses.'),
        h2('The card with ', link('my own name', '/about/'), ' on it'),
        p('From a job I had for eleven weeks. The telephone number still works, and belongs to a florist.'),
        h2('Привет, мир'),
        p('That is all it says on the back of a postcard of a bridge. It means “hello, world”. I have no idea who sent it, and I’ve decided it was the bridge.'),
        h2('What I wrote on the days when I was quite sure that nobody would ever open the thing again'),
        p('Shopping lists, mostly. One of them says “lamp, or accept the dark”.'),
        card('markdown', {markdown: '## Notes\n\nThe string went into a jar with the other string. The jar is nearly full, and nobody has ever taken any out.'}),
        p('A week later there was already something new in the drawer: a second index, in my sister’s hand, of what I had missed.'),
        card('markdown', {markdown: '## Notes\n\nHers are better. She found the lamp.'})
      ]
    },
    {
      // Two Markdown cards with notes, which Ghost numbers from 1 in each. One note is cited twice, one is long, and
      // one cites another.
      slug: 'footnotes',
      title: 'Tea, with corrections',
      custom_excerpt: 'My family has opinions about this one, so I have put them at the bottom.',
      date: '2026-06-25',
      tags: ['Life'],
      body: [
        p('Everyone in my family makes tea the same way, and everyone is sure that the others don’t.'),
        card('markdown', {markdown: TEA}),
        h2('My sister replies'),
        p('She read a draft of this, and sent it back with more ink on it than there was to begin with.'),
        card('markdown', {markdown: REPLY}),
        p('I have left all of it in. It was easier than winning.')
      ]
    },
    {
      // Code in Ghost's code card, with a caption and without, and in a Markdown card.
      slug: 'code',
      title: 'A very small program that waters the plants',
      custom_excerpt: 'It is eleven lines long, and four of them are wrong.',
      date: '2026-06-11',
      tags: ['Making'],
      body: [
        p('The plants on the landing die every August, because I am away and they are ', code('null'), ' and void. So I wrote this.'),
        card('codeblock', {code: WATER, language: 'js', caption: 'The whole of it. The pump is a real pump.'}),
        p('It runs once a day, from one line:'),
        card('codeblock', {code: 'node water.js', language: 'sh'}),
        card('markdown', {markdown: 'This is what it wrote while I was away:\n\n```\nMonday     basil, fern\nTuesday    fern\nWednesday  fern, fern, fern\n```\n\nI have asked the fern about it.'})
      ]
    },
    {
      // Pictures of every shape: a very wide one, a tall one, one smaller than a phone's screen, one with a link in its
      // caption, one that is itself a link, and a gallery of five.
      slug: 'images',
      title: 'Nine pictures from a week without a telephone',
      custom_excerpt: 'I took a camera instead. It can’t ring.',
      date: '2026-05-28',
      tags: ['Life'],
      body: [
        p('The telephone went in for repair on a Monday. By Tuesday I had started looking at things, mostly out of habit, because my hand kept coming up with nothing in it.'),
        image({src: harbor, width: 1980, height: 660, cardWidth: 'wide', alt: 'A row of painted houses along a harbor, and one fishing boat', caption: 'The harbor on Tuesday. Every window that is lit belongs to somebody I owe a letter.'}),
        p('On Wednesday it rained, so I stayed in and photographed the pantry. It has kept its own order since my grandmother’s day, and I am only allowed to add to the end.'),
        image({src: shelf, width: 1200, height: 1800, alt: 'Three wooden shelves of glass jars and tins, each with a handwritten label', caption: 'The pantry. I wrote about <a href="/things-my-grandmother-labeled/">the labels</a> last summer, and about the brick.'}),
        p('The smallest picture of the week is of a stamp that came on a card for the people who lived here before.'),
        image({src: stamp, width: 320, height: 400, alt: 'A postage stamp with a sailing boat on it', caption: 'Actual size, more or less.'}),
        p('Then five of the desk, on five mornings.'),
        card('gallery', {
          images: [
            [notebook, 2000, 1250, 'An open notebook with crossed-out writing and a sketch'],
            [shelf, 1200, 1800, 'The pantry shelves, seen from the desk'],
            [stapled, 1200, 1200, 'A gray stapled notebook, closed'],
            [cover, 2000, 1125, 'A small ferry crossing gray water toward a headland'],
            [stack, 1800, 1200, 'Four notebooks in a stack, held by an elastic band']
          ].map(([src, width, height, alt], index) => ({src, width, height, alt, row: Math.floor(index / 3), fileName: `${index}.jpg`})),
          caption: 'Monday to Friday. The ferry is what the desk used to look at.'
        }),
        p('The telephone came back on Saturday. The last picture is of the notebook I had filled by then, and it leads to the one I bought next.'),
        image({src: stapled, width: 1200, height: 1200, href: '/keep-a-notebook/', alt: 'A gray notebook with a stapled spine'})
      ]
    }
  ];
}

const TEA = `The pot is warmed first.[^pot] Then the leaves, one spoon for each person and one for the pot,[^spoon] and then water that has only just stopped boiling. Nobody touches it for four minutes. My grandmother timed this with a song, and [the song](https://example.com/song) is four minutes and ten seconds long, which explains a good deal about her tea.[^spoon]

Milk goes in last, and I won’t be taking questions.[^milk][^cups]

[^pot]: With water from the kettle, which you then throw away. This is the step people skip.

[^spoon]: The pot does not drink tea. I have raised this.

[^milk]: There are two schools, and I was brought up in both.

    The first says that milk protects the cup from the heat. My aunt has [a book](https://example.com/book) that proves it, and has offered to lend it to me since 1998.

    The second says that you can’t know how much milk you want until you have seen the tea.

[^cups]: Mugs, in practice.`;

const REPLY = `It was never four minutes.[^1] The song has a second verse, and she always sang it.[^2]

[^1]: It was six, and you could stand the spoon up in it. My brother agrees.[^2]

[^2]: Badly.`;

const WATER = `import {pump} from './pump.js';

const plants = [
  {name: 'basil', days: 1},
  {name: 'fern', days: 1, note: 'the fern says every day, and the fern has been known to exaggerate'},
  {name: 'cactus', days: 30}
];

for (const {name, days} of plants) {
  if (new Date().getDate() % days === 0) await pump(name);
}`;

function notebookEssay({notebook, stack, stapled}) {
  return [
    p('I own eleven beautiful notebooks. Nine of them have writing on the first page only, in my best hand, followed by nothing. They were too good to use badly, and using something badly is how anybody starts.'),
    p('Last spring I bought the cheapest notebook in the shop, a gray thing with a ', link('stapled spine', 'https://example.com/stapled-spine'), ', and wrote “this one doesn’t count” on the cover. I filled it in seven weeks.'),
    image({src: notebook, width: 2000, height: 1250, cardWidth: 'wide', alt: 'An open notebook with crossed-out writing and a sketch, and a pencil beside it', caption: 'Page thirty-one: two false starts and a drawing of a wheel.'}),
    h2('Permission is a material'),
    p('Paper decides what you’ll put on it. Heavy cream paper asks for conclusions. Thin gray paper will take a shopping list, half an argument, a phone number and a drawing of the neighbor’s dog, all on the same page, and ', italic('the half argument is the part you came back for'), '.'),
    card('callout', {calloutEmoji: '✏️', backgroundColor: 'grey', calloutText: 'If you want to try this, write something wrong on page one. A misspelled word will do. The notebook is now safe to use.'}),
    h2('Three rules, all broken'),
    p('I’ve since made a few rules, which I break:'),
    ul('No tearing pages out', 'Date everything, even the lists', 'Never copy a page neatly into a better book'),
    quote('The good notebook is the one with the coffee on it.'),
    h2('What goes in it, now that anything can'),
    p('Mostly lists. Then, somewhere in the second week, a sentence that wasn’t a list, and the next day another one under it. I didn’t notice the essay starting. I noticed that the shopping was getting shorter.'),
    p('People ask whether an app would do. It might. But an app opens on the newest thing, and a notebook falls open wherever it was left, which is how I keep meeting ideas I’d already given up on.'),
    h2('What happened to the beautiful ones'),
    p('I gave seven away. The people who took them have, as far as I know, written on the first page.'),
    image({src: stack, width: 1800, height: 1200, alt: 'Four notebooks in a stack, held by an elastic band', caption: 'The four I kept, for reasons I can’t defend.'}),
    card('product', {
      productImageSrc: stapled, productImageWidth: 1200, productImageHeight: 1200,
      productTitle: 'Plain stapled notebook, A5',
      productDescription: '<p>Forty pages, two staples.</p>',
      productButtonEnabled: true, productButton: 'See the notebook', productUrl: 'https://example.com/notebook',
      productRatingEnabled: false, productStarRating: 5
    }),
    h2('When it’s full'),
    p('The gray one is finished now, too. It’s on the shelf next to them, twice as thick as it was when I bought it, and it’s the only one I ever open.')
  ];
}
