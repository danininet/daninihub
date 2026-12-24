"use strict";
const fs = require("node:fs"),
  path = require("node:path");
const retiredPublicPrices = "cenovnik.html";
const source = path.resolve("autodanini-auto-dist"),
  dest = path.resolve("dist");
if (
  !fs.existsSync(path.join(source, "buyers.html")) ||
  !fs.existsSync(path.join(dest, "de/index.html"))
)
  throw Error("Build both frontends first");
function replaceRetiredPricingLinks(html) {
  return html.replace(/(<a\b[^>]*href=["'])(?:\/auto\/|\/)?cenovnik\.html(?:[#?][^"']*)?(["'][^>]*>)[\s\S]*?<\/a>/gi,
    (_m, start, end) => start + "/sr/wissen/produkte/" + end + "Besplatni alati / Kostenlose Werkzeuge</a>");
}
// Preserve existing absolute asset/API URLs and legacy payment return paths.
for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
  if (
    [
      "index.html",
      retiredPublicPrices,
      "de",
      "sr",
      "sitemap.xml",
      "robots.txt",
      "_redirects",
      "_headers",
      "favicon.svg",
      "danini.html",
      "danini-sr.html",
    ].includes(entry.name)
  )
    continue;
  fs.cpSync(path.join(source, entry.name), path.join(dest, entry.name), {
    recursive: true,
    force: false,
    errorOnExist: false,
  });
}
// Restore the exact first-party legacy images referenced by compiled CSS.
const assetDir=path.join(dest,"assets");
fs.mkdirSync(assetDir,{recursive:true});
for(const name of ["danini-auto-uvoz.webp","danini-pregled-auta.webp"]){
  const image=fs.readFileSync(path.join(dest,name));
  if(image.subarray(0,4).toString()!=="RIFF"||image.subarray(8,12).toString()!=="WEBP")throw Error("Invalid original WebP "+name);
  fs.writeFileSync(path.join(assetDir,name),image);
}
const portrait=Buffer.from(fs.readFileSync(path.resolve("autodanini/staging-v12/owned-assets/dragan-business-portrait.jpg.base64"),"utf8").trim(),"base64");
if(portrait[0]!==0xff||portrait[1]!==0xd8||portrait.length<10000)throw Error("Invalid owned portrait");
fs.writeFileSync(path.join(assetDir,"dragan-business-portrait.jpg"),portrait);

const auto = path.join(dest, "auto");
fs.mkdirSync(auto, { recursive: true });
const pages = fs
  .readdirSync(source)
  .filter(
    (n) =>
      n.endsWith(".html") && !["danini.html", "danini-sr.html", retiredPublicPrices].includes(n),
  );
for (const name of pages) {
  let html = fs.readFileSync(path.join(source, name), "utf8");
  const legacyRoot = path.join(dest, name);
  if (name !== "index.html" && fs.existsSync(legacyRoot)) fs.writeFileSync(legacyRoot, replaceRetiredPricingLinks(fs.readFileSync(legacyRoot, "utf8")));
  // Legacy AutoDanini utilities remain available for existing bookmarks and payments.
  // Give every legacy page a clear route back to the current DANINI experience.
  const legacyBridge = '<nav aria-label="DANINI aktuelle Plattform / Aktuelna platforma" class="danini-current-platform-bridge">' +
    '<a href="/de/">DANINI Startseite</a> · <a href="/de/auto-check/">AutoDanini DE — aktueller Check</a> · ' +
    '<a href="/sr/auto-check/">AutoDanini SR — aktuelna provera</a> · <a href="/de/business/">DANINI Business</a>' +
    '</nav>';
  if (!html.includes('danini-current-platform-bridge')) {
    html = html.replace(/<body(\s[^>]*)?>/i, match => match + legacyBridge);
    html = html.replace('</head>', '<style>.danini-current-platform-bridge{display:flex;gap:12px;flex-wrap:wrap;align-items:center;padding:12px 20px;background:#102a3c;color:#fff;font:600 14px/1.5 system-ui,sans-serif}.danini-current-platform-bridge a{color:#fff;text-decoration:underline;text-underline-offset:3px}</style></head>');
  }
  // Remove only unfinished navigation links, retaining source pages/modules.
  html = html.replace(
    /<a\b[^>]*href=["'][^"']*(?:auctions|tender)(?:\.html)?[^"']*["'][^>]*>[\s\S]*?<\/a>/gi,
    "",
  );
  html = html.replace(
    /<a\b[^>]*href=["']https:\/\/wa\.me\/[^"']*["'][^>]*>[\s\S]*?<\/a>/gi,
    "",
  );
  html = html.replace(
    /href="\/?([a-z-]+)\.html([?#][^"]*)?"/g,
    (whole, slug, query = "") =>
      pages.includes(slug + ".html")
        ? `href="/auto/${slug === "index" ? "" : slug + ".html"}${query}"`
        : whole,
  );
  html = replaceRetiredPricingLinks(html);
  // Keep the import guides on their published, reciprocal language URLs.
  const importGuideLocales = name === "uvoz-vodic.html" || name === "selbstimport.html";
  const srImportGuide = "/auto/uvoz-vodic/";
  const deImportGuide = "/auto/selbstimport/";
  if (importGuideLocales) {
    const otherGuide = name === "uvoz-vodic.html" ? deImportGuide : srImportGuide;
    const oldGuide = otherGuide.slice(0, -1) + ".html";
    html = html.replaceAll(`href="${oldGuide}"`, `href="${otherGuide}"`);
    // Only verified legacy routes: preserve their own canonical and indexability.
    const guideCanonicalAliases = ["exclusive", "live", "about", "guides", "inspection", "ai-advisor", "cookies", "impressum", "import"];
    for (const slug of guideCanonicalAliases) {
      if (pages.includes(slug + ".html"))
        html = html.replaceAll(`href="/auto/${slug}.html"`, `href="/auto/${slug}/"`);
    }
    html = html.replaceAll('href="/auto/import"', 'href="/auto/import/"');
  }
  // Replace legacy metadata with the published AutoDanini canonical and, only
  // for the two translated guides, a self-referencing and reciprocal pair.
  html = html.replace(/<link\b[^>]*rel="(?:canonical|alternate)"[^>]*>/g, "");
  const guideAlternates = importGuideLocales
    ? `<link rel="alternate" hreflang="sr" href="https://daninihub.com${srImportGuide}"/>` +
      `<link rel="alternate" hreflang="de" href="https://daninihub.com${deImportGuide}"/>`
    : "";
  html = html.replace(
    "</head>",
    `<link rel="canonical" href="https://daninihub.com/auto/${name === "index.html" ? "" : name.replace(".html", "/")}"/>${guideAlternates}</head>`,
  );
  // Legacy relative public assets must remain rooted, while external URLs stay intact.
  html = html.replace(
    /(src|href)="(?:\.\/)?([^/":#][^":]*\.(?:js|css|svg|webp|jpg|png))(\?[^"]*)?"/g,
    (_m, attr, file, query = "") => `${attr}="/${file}${query}"`,
  );
  fs.writeFileSync(path.join(auto, name), html);
}
const redirectSource = fs
  .readFileSync("public/_redirects", "utf8")
  .trim()
  .split("\n");
const routes = Object.fromEntries(
  redirectSource.map((line) => {
    const [from, to, status] = line.trim().split(/\s+/);
    if (status !== "301" || !from.startsWith("/") || !to.startsWith("/"))
      throw Error("Invalid redirect " + line);
    return [from, to];
  }),
);
for (const target of Object.values(routes)) {
  const file = path.join(dest, target.replace(/\/$/, ".html"));
  const index = path.join(dest, target, "index.html");
  if (!fs.existsSync(file) && !fs.existsSync(index))
    throw Error("Missing redirect destination " + target);
}
fs.writeFileSync(
  path.join(dest, "_redirects"),
  Object.entries(routes)
    .map(([from, to]) => `${from} ${to} 301`)
    .join("\n") + "\n",
);
const sitemapFile = path.join(dest, "sitemap.xml");
let sitemap = fs.readFileSync(sitemapFile, "utf8");
const indexable = pages.filter(
  (n) =>
    ![
      "admin.html",
      "nalog.html",
      "tender.html",
      "auctions.html",
      "business.html",
      "cnc.html",
      "ai-solutions.html",
    ].includes(n) &&
    fs
      .readFileSync(path.join(auto, n), "utf8")
      .includes('content="index,follow"'),
);
sitemap = sitemap.replace(
  "</urlset>",
  indexable
    .map(
      (n) =>
        `<url><loc>https://daninihub.com/auto/${n === "index.html" ? "" : n.replace(".html", "/")}</loc></url>`,
    )
    .join("") + "</urlset>",
);
fs.writeFileSync(sitemapFile, sitemap);
console.log(
  `Preserved legacy assets; packaged ${pages.length} AutoDanini pages; validated ${Object.keys(routes).length} redirects.`,
);

fs.writeFileSync(
  path.join(dest, "llms.txt"),
  `# DANINI

> Administrative B2B project preparation between DACH and the Balkans. Final reports require human review. No legal, tax or compliance certification.

## Services
- [Deutsch](https://daninihub.com/de/): German homepage.
- [Srpski](https://daninihub.com/sr/): Serbian homepage.
- [CBAM](https://daninihub.com/de/cbam/): Data preparation and gaps.
- [Subcontractors](https://daninihub.com/de/subcontractor/): Country-specific documentation preparation.
- [Nearshoring](https://daninihub.com/de/nearshoring/): Supplier and product documentation.
- [AutoDanini](https://daninihub.com/auto/): Vehicle preparation and inspection services.
`,
);
