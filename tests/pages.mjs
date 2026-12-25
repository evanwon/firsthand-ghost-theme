// Every kind of page, on every kind of site (SITES in site/start.mjs). The sweeps in layout, accessibility and weight
// go through all of them.
const on = (site, pages) => Object.entries(pages).map(([name, path]) => ({name: `${site}: ${name}`, site, path}));

export const PAGES = [
  ...on('writer', {
    'home': '/',
    'older posts': '/page/2/',
    'article': '/keep-a-notebook/',
    'article with a feature image': '/ferry-timetable/',
    'article by two people': '/finishing-bad-books/',
    'article for members': '/letters-i-didnt-send/',
    'article for paying members': '/bicycle-repaired-twice/',
    'sections': '/sections/',
    'footnotes': '/footnotes/',
    'code': '/code/',
    'images': '/images/',
    'cards': '/cards/',
    'page': '/about/',
    'topic': '/tag/writing/',
    'topic with an image': '/tag/reading/',
    'author': '/author/marit/',
    'not found': '/no-such-page/'
  }),
  ...on('new', {
    'home': '/',
    'article': '/coming-soon/',
    'page': '/about/',
    'topic': '/tag/news/',
    'author': '/author/marit/',
    'not found': '/no-such-page/'
  }),
  ...on('difficult', {
    'home': '/',
    'older posts': '/page/2/',
    'article': '/patience/',
    'title of one word': '/one-word/',
    'images': '/pictures/',
    'cards, in English': '/cards/',
    'article for members': '/members/',
    'page': '/about/',
    'topic': '/tag/bread/',
    'author': '/author/salma/',
    'not found': '/no-such-page/'
  }),
  ...on('subfolder', {
    'home': '/',
    'article': '/keep-a-notebook/',
    'images': '/images/',
    'topic with an image': '/tag/reading/',
    'not found': '/no-such-page/'
  })
];
