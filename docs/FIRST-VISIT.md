# First visit rollout

The Vite 8 SPA uses React 19, React Router, TanStack Query and Tailwind CSS 4. Vercel serves static files and proxies /v1 to the Express 5 service on Render in Singapore. Drizzle uses PostgreSQL through a shared node-postgres pool.

## Review order

1. **Discover the largest image during parsing.** In vite.config.ts, catalog-origin.transformIndexHtml serializes the first CAMPAIGN_SLIDES photo and srcSetFor candidates, so index.html can request the same responsive AVIF as HeroCarousel before React executes. The English homepage also preloads the hashed Barlow Condensed 800 font. The shell uses a decorative picture and header placeholders until createRoot commits. It needs the inline script and stylesheet, but no application modules or API responses.
2. **Overlap public reads.** The index.html bootstrap starts the menu next to the existing home preload so Header.useMenu has no React startup delay on its network path. Requests use the same language and credentials as apiFetch. A same-origin proxy and self-hosted assets make extra DNS hints redundant. The fetch itself opens a connection for an explicitly configured external API.
3. **Reduce initial module requests.** vite.config.ts groups shared storefront icons into a single chunk so small icons stop consuming separate requests. scripts/check-bundle.mjs guards 25 initial JS requests and 155 kB gzip. The original route, modal, Firebase and secondary section boundaries remain intact.
4. **Reduce database round trips.** In sport-backend, src/modules/catalog/browse.ts menu reads one active-product snapshot instead of three queries. home delegates to listing.ts railPages, sharing the inventory calculation across all rails. Two seeded rails now take two statements including section discovery. Any number of collection rules adds one lookup. This limits pressure on the existing pool of ten per instance without increasing the connection budget.
5. **Cache only the public shell.** vercel.json gives / a Vercel-only five-minute shared lifetime with one minute of background revalidation. The HTML contains no session or live pricing. Static deployment caching may already satisfy the request. Vercel handles compression negotiation. Verify actual delivery before attributing a TTFB improvement to this rule.

## Freshness and regression boundaries

The first-screen image uses only the campaign asset, crop, responsive candidates and font URL. The existing optional build preview exposes up to four names, slugs and image paths. Live products, stock and prices stay on the API. The home response remains intact because staff can reorder sections and the existing client consumes complete cards. No extra round trip or duplicate rail endpoint was added. Public catalog responses retain no-cache and ETags so admin edits can be seen on the next view. Never cache cookies, authentication, cart or checkout data at the edge.

Retain the initial stylesheet to avoid unstyled content and layout shifts. Measure unused CSS by route before extracting a smaller critical stylesheet. Render Starter is a long-running service. Check provider and database region, pool wait time and server timing before changing instance count or pool capacity.

## Release checks

Both commits are independent. Merge separately and revert the affected commit if metrics or behavior regress. Use a Vercel preview with production-equivalent routing and a staging API. Run these read-only checks with SITE set to that origin.

```sh
set -eu
: "${SITE:?Set SITE to the HTTPS preview origin}"
for path in / / '/v1/catalog/menu?lang=en' '/v1/catalog/home?lang=km'; do
  curl -fsS -H 'Accept-Encoding: br, gzip' -D - -o /dev/null \
    -w 'ttfb=%{time_starttransfer}s bytes=%{size_download}\n' "${SITE%/}$path" |
    grep -Ei '^(HTTP/|cache-control:|x-vercel-cache:|content-encoding:|server-timing:|ttfb=)'
done
```

Check for edge hits on repeated HTML reads, compression on eligible responses and revalidation on catalog reads. Test with fresh mobile and desktop browser contexts in both languages. Confirm one selected hero download, one menu and home request each, unchanged canonical and social tags, successful retry during an API wake-up, and fresh catalog edits. Compare p75 TTFB, FCP, LCP and CLS against the previous deployment by region and device. A warm origin with an empty browser cache is a separate measurement from a freshly restarted origin.

## Local comparison

Production Vite builds on the same machine with a local, running API. Three fresh Chromium contexts used widths of 390, 1366 and 390 pixels at height 844. Playwright delayed each JS request by 300 ms. The observer sampled paint entries 800 ms after the first visible h1. CPU load was uncontrolled. These medians illustrate resource discovery under delayed JS and do not predict field results.

| Measurement | Original | Updated |
| --- | ---: | ---: |
| Hero request start | 1666 ms | 162 ms |
| FCP | 1896 ms | 732 ms |
| Last LCP candidate at sampling | 2136 ms | 732 ms |
| Initial external JS files | 31 | 24 |
| Initial external JS gzip, per build check | 154.2 kB | 153.6 kB |
| Seeded home plus menu SQL statements | 6 | 3 |

The JS budget excludes HTML and inline scripts. The shell adds markup and inline code. The main benefit comes from earlier image discovery.
