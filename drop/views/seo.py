"""
SEO views — robots.txt and sitemap.xml.
"""

from django.http import HttpResponse

LAST_UPDATED = "2026-12-20"


def robots_txt_view(request):
    """SEO Robots.txt handler with crawl-budget optimization"""
    content = """User-agent: *
Allow: /
Disallow: /hq/
Disallow: /room/
Disallow: /get/
Disallow: /file/
Disallow: /upload/success/

Sitemap: https://spiddy-web.vercel.app/sitemap.xml
"""
    return HttpResponse(content, content_type="text/plain")


def sitemap_xml_view(request):
    """SEO Sitemap.xml with accurate lastmod timestamps"""
    content = f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://spiddy-web.vercel.app/</loc>
    <lastmod>{LAST_UPDATED}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://spiddy-web.vercel.app/upload/</loc>
    <lastmod>{LAST_UPDATED}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://spiddy-web.vercel.app/receive/</loc>
    <lastmod>{LAST_UPDATED}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://spiddy-web.vercel.app/slinger/</loc>
    <lastmod>{LAST_UPDATED}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.85</priority>
  </url>
  <url>
    <loc>https://spiddy-web.vercel.app/security/</loc>
    <lastmod>{LAST_UPDATED}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://spiddy-web.vercel.app/docs/</loc>
    <lastmod>{LAST_UPDATED}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://spiddy-web.vercel.app/privacy/</loc>
    <lastmod>{LAST_UPDATED}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://spiddy-web.vercel.app/terms/</loc>
    <lastmod>{LAST_UPDATED}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://spiddy-web.vercel.app/dmca/</loc>
    <lastmod>{LAST_UPDATED}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.4</priority>
  </url>
  <url>
    <loc>https://spiddy-web.vercel.app/contact/</loc>
    <lastmod>{LAST_UPDATED}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
</urlset>
"""
    return HttpResponse(content, content_type="application/xml")
