# SEO and Search Console runbook

PR57 ships a new 512×512 PNG favicon, Organization/WebSite/SoftwareApplication structured data, locale metadata, and original static olympiad learning pages. Google chooses the final favicon/site name and indexing status automatically; this change cannot guarantee search placement.

## After merge and a READY production deployment
1. Open the existing verified Search Console URL-prefix property: https://olympiad-intelligence.vercel.app/.
2. Submit https://olympiad-intelligence.vercel.app/sitemap.xml in Sitemaps and verify it is successfully fetched.
3. Use URL Inspection to run a live test for /en, /learn/, /learn/olympiad-practice/, /learn/number-theory/modular-arithmetic/, and /learn/combinatorics/pigeonhole-principle/. Request indexing for accessible public pages.
4. Review Page indexing over time. A request is not a guarantee; Google may take days or weeks to recrawl.
5. Check the displayed site name and favicon after Google recrawls the homepage.

## Safeguards
- Keep /google61c0e4e7182905ff.html at the site root.
- Keep robots.txt public and pointing to sitemap.xml.
- Do not put account pages, private workspace routes, mock submissions, or share-token URLs in the sitemap.
