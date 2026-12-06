import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createServer } from "vite";

const root = process.cwd();
const dist = path.join(root, "dist");
const baseUrl = "https://www.theparkingspace.in";

const areas = [
  { slug: "gachibowli", name: "Gachibowli", description: "Explore monthly parking options in Gachibowli, Hyderabad. Browse current parking listings and confirm monthly availability, price and access details with the space partner." },
  { slug: "madhapur", name: "Madhapur", description: "Find parking options in Madhapur, Hyderabad. Explore listed facilities for monthly parking and check current availability and terms with the space partner." },
  { slug: "kukatpally", name: "Kukatpally", description: "Explore parking spaces in Kukatpally, Hyderabad. Find a convenient monthly parking option and confirm availability and details with the space partner." },
  { slug: "hitech-city", name: "Hitech City", search: "HITEC", description: "Explore monthly parking options in Hitech City, Hyderabad. Review current parking listings and check availability before making a parking request." },
  { slug: "kondapur", name: "Kondapur", description: "Find parking options in Kondapur, Hyderabad. Browse listed facilities and check monthly parking availability with the space partner." },
  { slug: "banjara-hills", name: "Banjara Hills", description: "Explore parking spaces in Banjara Hills, Hyderabad. Find a monthly parking option and confirm the latest availability and facility details." },
  { slug: "financial-district", name: "Financial District", description: "Explore parking options in Hyderabad's Financial District. Check current monthly parking listings, pricing and access arrangements with each space partner." },
  { slug: "nanakramguda", name: "Nanakramguda", description: "Find monthly parking options in Nanakramguda, Hyderabad. Review available space details after signing in and confirm current terms with the parking partner." },
  { slug: "jubilee-hills", name: "Jubilee Hills", description: "Explore parking spaces in Jubilee Hills, Hyderabad. Check current listing details and confirm availability, price and parking rules with the space partner." },
  { slug: "manikonda", name: "Manikonda", description: "Find parking options in Manikonda, Hyderabad. Explore monthly parking listings and confirm space availability and access details with the partner." },
  { slug: "miyapur", name: "Miyapur", description: "Explore monthly parking options in Miyapur, Hyderabad. Sign in to review private-space listings and confirm current availability with the space partner." },
  { slug: "ameerpet", name: "Ameerpet", description: "Find parking spaces in Ameerpet, Hyderabad. Review current monthly parking options and confirm price, availability and facility rules with the partner." },
  { slug: "begumpet", name: "Begumpet", description: "Explore parking options in Begumpet, Hyderabad. Check listed monthly spaces and confirm current access and availability details with the space partner." },
  { slug: "secunderabad", name: "Secunderabad", description: "Find parking options in Secunderabad. Explore current monthly parking listings in this part of Hyderabad and confirm details with the space partner." },
  { slug: "kondapur-extension", name: "Kondapur Extension", description: "Explore additional parking options around Kondapur, Hyderabad. Review current listings and confirm the exact location, price and availability with the space partner." },
  { slug: "raidurg", name: "Raidurg", description: "Find monthly parking options in Raidurg, Hyderabad. Check current listing details and confirm availability, pricing and access arrangements with the space partner." },
];

const organization = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${baseUrl}/#organization`,
  name: "TheParkingSpace",
  alternateName: "The Parking Space",
  url: baseUrl,
  logo: {
    "@type": "ImageObject",
    url: `${baseUrl}/logo.png`,
    width: 512,
    height: 512,
  },
  image: `${baseUrl}/og-image.png`,
  description: "TheParkingSpace helps people discover public parking and monthly private parking spaces in Hyderabad, and helps parking owners list suitable unused spaces.",
  areaServed: { "@type": "City", name: "Hyderabad" },
  contactPoint: {
    "@type": "ContactPoint",
    email: "support@theparkingspace.in",
    contactType: "customer support",
  },
  knowsAbout: ["Monthly parking", "Public parking discovery", "Private parking spaces"],
};

const website = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${baseUrl}/#website`,
  name: "TheParkingSpace",
  alternateName: ["TPS", "theparkingspace.in"],
  url: baseUrl,
  publisher: { "@id": `${baseUrl}/#organization` },
};

const vite = await createServer({
  configFile: path.join(root, "vite.config.ts"),
  mode: "production",
  server: { middlewareMode: true },
  appType: "custom",
});

try {
  const { render } = await vite.ssrLoadModule("/src/entry-server.tsx");
  const shell = await readFile(path.join(dist, "index.html"), "utf8");
  const styleLinks = [...shell.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map((match) => match[0]).join("\n");
  const modulePreloads = [...shell.matchAll(/<link\b[^>]*rel="modulepreload"[^>]*>/g)].map((match) => match[0]).join("\n");
  const moduleScript = shell.match(/<script\b[^>]*type="module"[^>]*><\/script>/)?.[0] ?? "";

  // Non-SEO application routes must start from an empty React root. The SEO
  // homepage HTML is not a valid hydration shell for /search, /login, /admin,
  // and other client-only routes.
  const appShell = shell
    .replace(/<title>[\\s\\S]*?<\\/title>/i, "<title>TheParkingSpace | Parking in Hyderabad</title>")
    .replace(/<link\\b[^>]*rel="canonical"[^>]*>/i, "")
    .replace(/<meta\\s+name="description"[^>]*>/i, '<meta name="robots" content="noindex,follow">')
    .replace(/<meta\\s+property="og:(?:title|description|url)"[^>]*>/gi, "")
    .replace(/<script\\s+type="application\\/ld\\+json">[\\s\\S]*?<\\/script>/i, "");
  await writeFile(path.join(dist, "app.html"), appShell);

  const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

  async function pageHtml({ title, description, canonical, body, schema }) {
    const structuredData = schema ? `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, String.fromCharCode(92) + "u003c")}</script>` : "";
    return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="${escapeHtml(canonical)}"><meta name="author" content="TheParkingSpace"><meta property="og:site_name" content="TheParkingSpace"><meta property="og:locale" content="en_IN">
<meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${escapeHtml(canonical)}"><meta property="og:image" content="${baseUrl}/og-image.png">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(description)}"><meta name="twitter:image" content="${baseUrl}/og-image.png">
<link rel="icon" href="/favicon.png" type="image/png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="theme-color" content="#010824">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&display=swap">
<style>html,body{min-height:100%;margin:0;background:#010824}#root{min-height:100vh;min-height:100svh}</style>
${styleLinks}${modulePreloads}${structuredData}</head><body><div id="root">${body}</div>${moduleScript}</body></html>`;
  }

  const homeTitle = "Monthly Parking in Hyderabad | TheParkingSpace";
  const homeDescription = "Find monthly parking in Hyderabad or list your unused parking space. Explore public parking and private spaces with TheParkingSpace.";
  await writeFile(path.join(dist, "index.html"), await pageHtml({
    title: homeTitle,
    description: homeDescription,
    canonical: `${baseUrl}/`,
    body: render("/"),
    schema: [organization, website],
  }));

  for (const area of areas) {
    const breadcrumbSchema = { "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [{ "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` }, { "@type": "ListItem", position: 2, name: "Parking by area", item: `${baseUrl}/parking/` }, { "@type": "ListItem", position: 3, name: area.name, item: `${baseUrl}/parking/${area.slug}/` }] };
    const html = await pageHtml({
      title: `Monthly Parking in ${area.name}, Hyderabad | TheParkingSpace`,
      description: area.description,
      canonical: `${baseUrl}/parking/${area.slug}/`,
      body: render(`/parking/${area.slug}/`),
      schema: breadcrumbSchema,
    });
    const directory = path.join(dist, "parking", area.slug);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, "index.html"), html);
  }

  const ownerDescription = "Earn from your empty parking space in Hyderabad. List an unused car or bike parking spot, set your monthly price and receive parking requests through TheParkingSpace.";
  await mkdir(path.join(dist, "list-your-space"), { recursive: true });
  await writeFile(path.join(dist, "list-your-space", "index.html"), await pageHtml({
    title: "Earn from Your Empty Parking Space in Hyderabad | TheParkingSpace",
    description: ownerDescription,
    canonical: `${baseUrl}/list-your-space/`,
    body: render("/list-your-space/"),
  }));

  // Public information pages are pre-rendered with page-specific metadata.
  const infoPages = [
    { slug: "about", title: "About TheParkingSpace | Monthly Parking in Hyderabad", description: "Learn about TheParkingSpace, a Hyderabad platform for finding public parking and monthly private parking spaces, and for listing unused parking spaces." },
    { slug: "how-it-works", title: "How TheParkingSpace Works | Monthly Parking Passes", description: "See how monthly parking passes work on TheParkingSpace: find a space, get the owner's approval, show your arrival code and pay at the location." },
    { slug: "help", title: "Help and Support | TheParkingSpace", description: "Get help with signing up, booking a monthly parking pass or listing your parking space on TheParkingSpace. Contact support@theparkingspace.in." },
    { slug: "privacy", title: "Privacy Policy | TheParkingSpace", description: "How TheParkingSpace collects, uses, shares and protects your personal information." },
    { slug: "terms", title: "Terms of Use | TheParkingSpace", description: "The terms that apply when you use TheParkingSpace to find, book or list parking." },
  ];
  for (const page of infoPages) {
    const directory = path.join(dist, page.slug);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, "index.html"), await pageHtml({
      title: page.title,
      description: page.description,
      canonical: `${baseUrl}/${page.slug}/`,
      body: render(`/${page.slug}`),
    }));
  }

  const areasIndexDescription = "Browse TheParkingSpace parking locations in Hyderabad, including Gachibowli, Madhapur, Kukatpally, HITEC City and more.";
  await mkdir(path.join(dist, "parking"), { recursive: true });
  await writeFile(path.join(dist, "parking", "index.html"), await pageHtml({ title: "Parking Locations in Hyderabad | TheParkingSpace", description: areasIndexDescription, canonical: `${baseUrl}/parking/`, body: render("/parking") }));

  const sitemapUrls = [
    { loc: `${baseUrl}/`, priority: "1.0" },
    { loc: `${baseUrl}/parking/`, priority: "0.9" },
    ...areas.map((area) => ({ loc: `${baseUrl}/parking/${area.slug}/`, priority: "0.8" })),
    { loc: `${baseUrl}/list-your-space/`, priority: "0.8" },
    ...infoPages.map((page) => ({ loc: `${baseUrl}/${page.slug}/`, priority: "0.5" })),
  ];
  const lastmod = new Date().toISOString().slice(0, 10);
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls.map((entry) => `  <url><loc>${entry.loc}</loc><lastmod>${lastmod}</lastmod><priority>${entry.priority}</priority></url>`).join("\n")}\n</urlset>\n`;
  await writeFile(path.join(dist, "sitemap.xml"), sitemap);
  console.log(`Pre-rendered the real React landing page, parking area index, ${areas.length} area pages, the owner page and ${infoPages.length} info pages. Private parking listings were not fetched or included.`);
} finally {
  // The prerendered files are fully written above. Do not keep the Vercel build
  // process alive for stray handles left by SSR-loaded application modules.
  void vite.close().catch(() => undefined);
}
process.exit(0);
