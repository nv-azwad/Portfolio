import { SITE } from "./site";

type Site = typeof SITE;

const escapeHtml = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Absolute URL on the live site for a root-relative path. */
export const absolute = (path: string, site: Site = SITE): string => new URL(path, site.url).href;

/** The <head> tags every build and the dev server write into index.html (see vite.config.ts). */
export function buildHead(site: Site = SITE): string {
  const url = absolute("/", site);
  const image = absolute(site.ogImage, site);
  const imageAlt = `${site.name}, ${site.role}`;
  const person = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: site.name,
    jobTitle: site.role,
    description: site.description,
    knowsAbout: site.forte,
    url,
    image,
    homeLocation: { "@type": "Place", name: site.location },
    sameAs: [site.socials.github, site.socials.linkedin],
  };

  const meta: Array<[string, string, string]> = [
    ["name", "description", site.description],
    ["name", "author", site.name],
    ["property", "og:type", "website"],
    ["property", "og:site_name", site.name],
    ["property", "og:locale", site.locale],
    ["property", "og:url", url],
    ["property", "og:title", site.title],
    ["property", "og:description", site.description],
    ["property", "og:image", image],
    ["property", "og:image:width", "1200"],
    ["property", "og:image:height", "630"],
    ["property", "og:image:alt", imageAlt],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", site.title],
    ["name", "twitter:description", site.description],
    ["name", "twitter:image", image],
    ["name", "twitter:image:alt", imageAlt],
  ];

  return [
    `<title>${escapeHtml(site.title)}</title>`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    ...meta.map(([attr, key, value]) => `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`),
    // JSON in a script tag: escape "<" so no value can close the tag early.
    `<script type="application/ld+json">${JSON.stringify(person).replace(/</g, "\\u003c")}</script>`,
  ].join("\n    ");
}

export function buildRobots(site: Site = SITE): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${absolute("/sitemap.xml", site)}\n`;
}

export function buildSitemap(site: Site = SITE, lastmod: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `  <url><loc>${escapeHtml(absolute("/", site))}</loc><lastmod>${lastmod}</lastmod></url>`,
    "</urlset>",
    "",
  ].join("\n");
}
