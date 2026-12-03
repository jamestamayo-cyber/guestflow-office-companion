/**
 * Builds the `meta` array a route returns from its `head()` option.
 *
 * Centralising it guarantees every page ships a title, a description and consistent social
 * tags, and — deliberately — `robots: noindex`: this is an internal office tool holding
 * visitor data, so it must never be indexed by search engines.
 */
export function pageHead(title: string, description: string) {
  const full = `${title} — Administrative Services Office`;
  return {
    meta: [
      { title: full },
      { name: "description", content: description },
      { property: "og:title", content: full },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  };
}
