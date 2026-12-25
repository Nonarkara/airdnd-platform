/** Addresses from earlier designs, and where each one lives now. */
export const MOVED = {
  '/map': '/', '/live': '/', '/new': '/', '/public-works': '/', '/places': '/photos',
  '/trends': '/insights', '/intel': '/insights', '/analytics': '/insights', '/analytics/media': '/insights/photos',
  '/methodology': '/about/methodology', '/paper': '/about/paper', '/sociology': '/about/sociology', '/matching': '/about/matching', '/faq': '/about/faq',
};

/**
 * Every address that gets its own copy of index.html in the build. Cloudflare
 * Pages keeps an earlier release's file for a week and serves it wherever the
 * new release has none: on 26 Dec 2026 /insights still opened the old design.
 */
export const PAGE_FILES = ['/photos', '/insights', '/health', '/about', '/admin', ...Object.keys(MOVED)];
