/** The weekly essays, newest first. Plain data: the build reads it too. */
export const SITE = 'https://sabaisabai-airdnd.pages.dev';

export const ESSAYS = [
  {
    slug: 'everything-but-the-price',
    title: 'Everything but the price',
    deck: 'Massage adverts usually give a phone number, and often a map and hours. We found a price in words for 7 of 126 businesses. We think one line would help.',
    date: '2027-01-02',
    minutes: 3,
  },
  {
    slug: 'nine-in-ten',
    title: 'Nine adverts in ten have been said before',
    deck: 'Massage shop adverts repeat the same words all day. Our reading is that the way the channels work pushes shops to do it. Five cheap changes would help.',
    date: '2026-12-27',
    minutes: 3,
  },
];

export const essayPath = (essay) => `/insights/${essay.slug}`;
export const essayImage = (essay) => `/og/essays/${essay.slug}.png`;

const attr = (value) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** index.html with this essay's own title, summary and picture, for link previews. */
export function withMeta(html, essay) {
  const meta = {
    description: essay.deck,
    'og:title': essay.title,
    'og:description': essay.deck,
    'og:type': 'article',
    'og:url': SITE + essayPath(essay),
    'og:image': SITE + essayImage(essay),
    'twitter:title': essay.title,
    'twitter:description': essay.deck,
    'twitter:image': SITE + essayImage(essay),
  };
  let out = html.replace(/<title>[^<]*<\/title>/, () => `<title>${attr(essay.title)} · Sabai Sabai</title>`);
  for (const [name, value] of Object.entries(meta)) {
    out = out.replace(new RegExp(`(<meta (?:name|property)="${name}" content=")[^"]*(")`), (all, open, close) => `${open}${attr(value)}${close}`);
  }
  return out.replace('</head>', () => `  <meta property="article:published_time" content="${essay.date}" />\n    <link rel="canonical" href="${SITE}${essayPath(essay)}" />\n  </head>`);
}
