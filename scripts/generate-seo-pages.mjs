import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
const root = process.cwd();
const dist = path.join(root, "dist");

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
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const baseUrl = "https://www.theparkingspace.in";
const areaLinks = areas.map((area) => `<li><a href="/parking/${area.slug}/">${escapeHtml(area.name)} parking in Hyderabad</a></li>`).join("");
const footerAreaLinks = areas.map((area) => `<a href="/parking/${area.slug}/">${escapeHtml(area.name)} parking</a>`).join("");
const localBusiness = {
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  name: "TheParkingSpace",
  url: baseUrl,
  image: `${baseUrl}/og-image.png`,
  description: "TheParkingSpace helps people discover public parking and monthly private parking spaces in Hyderabad, and helps parking owners list suitable unused spaces.",
  areaServed: { "@type": "City", name: "Hyderabad" },
  knowsAbout: ["Monthly parking", "Public parking discovery", "Private parking spaces"],
};
const homeMarkup = `
<header class="seo-header"><a href="/" aria-label="TheParkingSpace home"><img src="/theparkingspace-full-logo.png" alt="TheParkingSpace" width="190" height="64"></a><nav aria-label="Main navigation"><a href="/parking/gachibowli/">Parking by area</a><a href="/list-your-space/">List your space</a><a href="/login">Log in</a></nav></header>
<main class="seo-main"><section class="seo-hero"><p class="seo-kicker">Parking discovery in Hyderabad</p><h1>Find parking near you in Hyderabad. Or earn from your empty parking space.</h1><p>Discover public parking with directions, or explore private spaces offering monthly parking near your home or workplace. Parking owners can list a suitable unused space and review requests from drivers.</p><p class="seo-actions"><a href="/search">Find parking</a><a href="/list-your-space/">Earn from your empty parking space</a></p></section>
<section><h2>Find public and monthly private parking</h2><p>TheParkingSpace brings parking information together in one place. Explore public parking locations and directions, or look for a private parking space for a monthly pass. Check the details and confirm current availability and rules with the parking operator before you travel.</p></section>
<section><h2>How TheParkingSpace works</h2><ol><li>Search for parking near your destination or in your neighbourhood.</li><li>Review the facility details and send a request for a private monthly pass.</li><li>Confirm the arrangement and payment directly with the space partner at the location.</li></ol></section>
<section><h2>Parking by area in Hyderabad</h2><p>Explore parking information and current listings in popular Hyderabad neighbourhoods.</p><ul class="seo-area-list">${areaLinks}</ul></section>
<section><h2>Have an unused parking space?</h2><p>List a suitable car or bike parking space, set your monthly price and review requests from people looking for parking in Hyderabad.</p><p><a href="/list-your-space/">Learn how to earn from your empty parking space in Hyderabad</a></p></section></main>
<footer class="seo-footer"><p>© 2026 TheParkingSpace · Hyderabad, Telangana</p><nav aria-label="Footer"><a href="/list-your-space/">List your space</a>${footerAreaLinks}</nav></footer>`;

const ownerMarkup = `
<header class="seo-header"><a href="/" aria-label="TheParkingSpace home"><img src="/theparkingspace-full-logo.png" alt="TheParkingSpace" width="190" height="64"></a><nav><a href="/">Find parking</a><a href="/login">Log in</a></nav></header>
<main class="seo-main"><section class="seo-hero"><p class="seo-kicker">For parking space owners in Hyderabad</p><h1>Earn from Your Empty Parking Space in Hyderabad</h1><p>Have an unused car parking slot, bike space, driveway or another suitable parking spot? List it on TheParkingSpace so people looking for monthly parking can discover it and send you a request.</p><p class="seo-actions"><a href="/signup">Sign up and list your space</a><a href="/">Explore parking</a></p></section>
<section><h2>How listing your parking space works</h2><ol><li><strong>Add your space.</strong> Share its location, parking type, capacity, photos and operating details.</li><li><strong>Set your monthly price.</strong> Choose your price and review each request before accepting it.</li><li><strong>Welcome your parking partner.</strong> Confirm the arrival code at the location and collect payment directly from the driver.</li></ol></section>
<section><h2>Why list with TheParkingSpace?</h2><ul><li>Reach people searching for monthly parking in Hyderabad.</li><li>You decide whether to accept a request.</li><li>You set the price for your space.</li><li>Listing is currently free and payment is made directly at the location.</li></ul><p>Earnings are not guaranteed and depend on demand, location, price and accepted bookings.</p></section>
<section><h2>List a space you are authorised to offer</h2><p>Only list a space you own or are authorised to offer, and make sure it is legally suitable for parking. Describe it accurately and confirm access arrangements with the driver.</p><p><a href="/signup">Create your free account to get started</a></p></section></main>
<footer class="seo-footer"><a href="/">TheParkingSpace home</a> · Hyderabad, Telangana</footer>`;

const styles = `<style>
.seo-header,.seo-footer{max-width:1120px;margin:0 auto;padding:22px 24px;display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}
.seo-header img{display:block;max-width:190px;height:auto}.seo-header nav,.seo-footer nav{display:flex;gap:16px;flex-wrap:wrap}
.seo-header a,.seo-footer a,.seo-main a{color:#1769aa;text-decoration:underline;text-underline-offset:3px}
.seo-main{max-width:960px;margin:0 auto;padding:28px 24px 64px;line-height:1.7;color:#172033}
.seo-main h1{font-size:clamp(2.2rem,6vw,4rem);line-height:1.08;letter-spacing:-.04em;margin:.4em 0}
.seo-main h2{font-size:clamp(1.5rem,3vw,2rem);line-height:1.2;margin:2em 0 .5em}
.seo-main p,.seo-main li{font-size:1.05rem}.seo-main li{margin:.45em 0}.seo-hero{padding:42px 0 26px}.seo-kicker{font-size:.85rem;text-transform:uppercase;letter-spacing:.12em;font-weight:700;color:#a56a13}
.seo-actions{display:flex;gap:14px;flex-wrap:wrap;margin-top:24px}.seo-actions a{display:inline-block;padding:11px 20px;border-radius:999px;background:#0f1a2e;color:#fff;text-decoration:none;font-weight:700}
.seo-area-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;padding:0;list-style:none}
.seo-area-list a{display:block;padding:12px 16px;border:1px solid #d7dce5;border-radius:14px;text-decoration:none;font-weight:600}
.seo-footer{border-top:1px solid #e5e7eb;color:#667085;font-size:.9rem}
.seo-listings{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;padding:0;list-style:none}
.seo-listing{border:1px solid #d7dce5;border-radius:16px;padding:18px}.seo-listing h3{font-size:1.15rem;margin:0 0 6px}.seo-muted{color:#667085;font-size:.92rem}
@media(max-width:640px){.seo-header{align-items:flex-start}.seo-header nav{width:100%}.seo-main{padding-top:12px}}
</style>`;

async function pageHtml({ title, description, canonical, body, schema }) {
  const shell = await readFile(path.join(dist, "index.html"), "utf8");
  const styleLinks = [...shell.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map((match) => match[0]).join("\n");
  const modulePreloads = [...shell.matchAll(/<link\b[^>]*rel="modulepreload"[^>]*>/g)].map((match) => match[0]).join("\n");
  const moduleScript = shell.match(/<script\b[^>]*type="module"[^>]*><\/script>/)?.[0] ?? "";
  const jsonLd = schema ? `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, String.fromCharCode(92) + "u003c")}</script>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="${escapeHtml(canonical)}"><meta name="author" content="TheParkingSpace">
<meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${escapeHtml(canonical)}"><meta property="og:image" content="${baseUrl}/og-image.png">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(description)}"><meta name="twitter:image" content="${baseUrl}/og-image.png">
<link rel="icon" href="/favicon.png" type="image/png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="theme-color" content="#010824">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&display=swap">
${styleLinks}${modulePreloads}${jsonLd}${styles}</head><body><div id="root">${body}</div>${moduleScript}</body></html>`;
}

const homeTitle = "TheParkingSpace – Find Monthly Parking in Hyderabad or List Your Space";
const homeDescription = "Find parking near you in Hyderabad. Explore public parking and monthly private parking spaces, or earn from your empty parking space by listing it on TheParkingSpace.";
await writeFile(path.join(dist, "index.html"), await pageHtml({ title: homeTitle, description: homeDescription, canonical: `${baseUrl}/`, body: homeMarkup, schema: localBusiness }));

for (const area of areas) {
  const body = `<header class="seo-header"><a href="/"><img src="/theparkingspace-full-logo.png" alt="TheParkingSpace" width="190" height="64"></a><nav><a href="/">Home</a><a href="/list-your-space/">List your space</a></nav></header><main class="seo-main"><p class="seo-kicker">Parking in Hyderabad</p><h1>Monthly Parking in ${escapeHtml(area.name)}, Hyderabad</h1><p>${escapeHtml(area.description)} TheParkingSpace helps drivers find parking options in this neighbourhood. For privacy, individual private-space listings and their details are shown only to signed-in users.</p><section><h2>Find parking in ${escapeHtml(area.name)}</h2><p>Sign in to TheParkingSpace to view available private parking spaces, review the details shared by space partners and send a parking request. Availability, price and access arrangements are confirmed with the partner.</p><p class="seo-actions"><a href="/login">Sign in to view parking</a><a href="/signup">Create an account</a></p></section><section><h2>How to find monthly parking in ${escapeHtml(area.name)}</h2><ol><li>Create an account or sign in to TheParkingSpace.</li><li>Search for parking in ${escapeHtml(area.name)} and review available spaces in the app.</li><li>Contact the space partner through the app to confirm price, availability and parking rules.</li></ol></section><section><h2>Have an empty parking space in ${escapeHtml(area.name)}?</h2><p>List a suitable space and let people looking for parking discover it. Private listing details remain protected for signed-in users.</p><p><a href="/list-your-space/">Earn from your empty parking space in Hyderabad</a></p></section><section><h2>Other Hyderabad parking areas</h2><ul class="seo-area-list">${areaLinks}</ul></section></main><footer class="seo-footer"><a href="/">TheParkingSpace home</a> · Hyderabad, Telangana</footer>`; 
  const html = await pageHtml({ title: `Monthly Parking in ${area.name}, Hyderabad | TheParkingSpace`, description: area.description, canonical: `${baseUrl}/parking/${area.slug}/`, body });
  const directory = path.join(dist, "parking", area.slug);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, "index.html"), html);
}

const ownerDescription = "Earn from your empty parking space in Hyderabad. List an unused car or bike parking spot, set your monthly price and receive parking requests through TheParkingSpace.";
await mkdir(path.join(dist, "list-your-space"), { recursive: true });
await writeFile(path.join(dist, "list-your-space", "index.html"), await pageHtml({ title: "Earn from Your Empty Parking Space in Hyderabad | TheParkingSpace", description: ownerDescription, canonical: `${baseUrl}/list-your-space/`, body: ownerMarkup }));

const sitemapUrls = [{ loc: `${baseUrl}/`, priority: "1.0" }, ...areas.map((area) => ({ loc: `${baseUrl}/parking/${area.slug}/`, priority: "0.8" })), { loc: `${baseUrl}/list-your-space/`, priority: "0.8" }];
const lastmod = new Date().toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls.map((entry) => `  <url><loc>${entry.loc}</loc><lastmod>${lastmod}</lastmod><priority>${entry.priority}</priority></url>`).join("\n")}\n</urlset>\n`;
await writeFile(path.join(dist, "sitemap.xml"), sitemap);
console.log(`Generated privacy-safe SEO HTML for home, ${areas.length} area pages and the owner page. Private parking listings were not fetched or included.`);
