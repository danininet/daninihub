const fs = require("fs"),
  path = require("path"),
  assert = require("assert/strict");
const root = path.resolve("dist");
const locales = ["de", "sr"];
const rootHtml = fs.readFileSync(path.join(root,"index.html"),"utf8");
assert.ok(rootHtml.includes("Mit KI ein eigenes Online-Business entwickeln."),"Root URL must lead with DANINI Akademie, not merely service listings");
assert.ok(rootHtml.includes("/de/akademija/"),"Root missing education CTA");
assert.ok(rootHtml.includes("DANINI Business"),"Root URL must offer DANINI Business");
let count = 0;
for (const locale of locales)
  for (const slug of [
    "",
    "akademija",
    "business",
    "auto-check",
    "ai-savetnik",
    "cbam",
    "subcontractor",
    "nearshoring",
    "impressum",
    "datenschutz",
    "agb",
    "ai-transparenz",
  ]) {
    const file = path.join(root, locale, slug, "index.html"),
      html = fs.readFileSync(file, "utf8");
    assert.equal((html.match(/<h1(?:\s|>)/g) || []).length, 1, file);
    assert.ok(html.includes(`lang="${locale}"`), file);
    assert.ok(
      html.includes('hreflang="de"') && html.includes('hreflang="sr"'),
      file,
    );
    // A muted "Aukcije (Uskoro)" label is allowed; linking buyers to unfinished auction/tender services is not.
    assert.ok(!/wa\.me|Informativni pilot/.test(html), file);
    assert.ok(!/<a\b[^>]*href=["'][^"']*\/(?:auctions|tender)(?:\.html|\/)/i.test(html), file);
    for (const m of html.matchAll(
      /(?:href|src)="(\/[^"#?]*)(?:[?#][^"]*)?"/g,
    )) {
      const url = m[1];
      if (url.startsWith("/api/")) continue;
      const candidate = path.join(root, url);
      assert.ok(
        [
          candidate,
          candidate + ".html",
          // Hostinger legacy contract: /auto/name/ maps to /auto/name.html.
          ...(/^\/auto\/[a-z0-9-]+\/$/.test(url) ? [path.join(root,url.slice(0,-1)+".html")] : []),
          path.join(candidate, "index.html"),
        ].some((p) => fs.existsSync(p)),
        `${file}: missing ${url}`,
      );
    }
    const shouldNoindex = slug === "ai-transparenz";
    assert.equal(html.includes("noindex,follow"), shouldNoindex, file);
    if (["impressum", "datenschutz", "agb"].includes(slug)) {
      assert.ok(!/\[POPUNITI:|Nacrt za proveru|pravna verifikacija u toku|kontakt@daninihub\.com/i.test(html), file);
      assert.ok(html.includes("info@daninihub.com"), file);
    }
    count++;
  }
for (const [locale, slugs] of Object.entries({de:["ueber-danini","danini-methode"],sr:["o-danini","danini-metoda"]})) {
  for (const slug of slugs) {
    const file = path.join(root, locale, slug, "index.html");
    const html = fs.readFileSync(file, "utf8");
    assert.ok(html.includes(`lang="${locale}"`), file);
    assert.ok(!html.includes("noindex,follow"), file);
    assert.ok(html.includes('mailto:info@daninihub.com') || html.includes('/#kontakt'), file);
    assert.ok(html.includes('hreflang="de"') && html.includes('hreflang="sr"'), file);
    assert.ok((html.match(/<h1(?:\s|>)/g) || []).length === 1, file);
  }
}
const redirects = fs
  .readFileSync(path.join(root, "_redirects"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split(/\s+/));
const expectedRedirects = [
  "/buyers.html /sr/auto-check/ 301",
  "/business.html /de/business/ 301",
  "/exclusive.html /auto/exclusive/ 301",
  "/about.html /auto/about/ 301",
  "/inspection /auto/inspection/ 301",
  "/import /auto/import/ 301",
  "/sr/kalkulator /auto/import/ 301",
  "/sr/pregled-auta /auto/inspection/ 301",
  "/sr/dovoz-auta /auto/delivery/ 301",
  "/de/wissen/deutschland-selbstimport /auto/selbstimport/ 301",
  "/de/wissen/uvoz-zoll-eur1-i-dovoz /auto/selbstimport/ 301",
  "/de/autoimport /de/wissen/auto-deutschland-serbien/ 301",
  "/sr/vodic/uvoz-zoll-eur1-i-dovoz /auto/uvoz-vodic/ 301",
  "/wiki/javne-nabavke-nemacka-balkan-vodic /sr/wissen/javne-nabavke-nemacka-balkan-vodic/ 301",
  "/wiki/javne-nabavke-nemacka-balkan-vodic/ /sr/wissen/javne-nabavke-nemacka-balkan-vodic/ 301",
  ...["/cenovnik","/cenovnik/","/cenovnik.html","/auto/cenovnik","/auto/cenovnik/","/auto/cenovnik.html"].map(from=>from+" /sr/wissen/produkte/ 301")
,
  // Approved and deployed GSC recovery aliases from PR #406.
  "/sr/uvoz-auta /sr/wissen/auto-deutschland-serbien/ 301",
  "/sr/uvoz-auta/ /sr/wissen/auto-deutschland-serbien/ 301",
  "/sr/kupovina-i-uvoz /sr/wissen/auto-deutschland-serbien/ 301",
  "/sr/kupovina-i-uvoz/ /sr/wissen/auto-deutschland-serbien/ 301",
  "/sr/vodic/provera-oglasa-pre-kapare /sr/wissen/gebrauchtwagen-anzahlung/ 301",
  "/sr/vodic/provera-oglasa-pre-kapare/ /sr/wissen/gebrauchtwagen-anzahlung/ 301",
  "/de/wissen/safebuy-vor-kaution /de/wissen/gebrauchtwagen-anzahlung/ 301",
  "/de/wissen/safebuy-vor-kaution/ /de/wissen/gebrauchtwagen-anzahlung/ 301",
  "/de/wissen/provera-oglasa-pre-kapare /de/wissen/gebrauchtwagen-anzahlung/ 301",
  "/de/wissen/provera-oglasa-pre-kapare/ /de/wissen/gebrauchtwagen-anzahlung/ 301",
  "/sr/vodici /sr/wissen/ 301",
  "/sr/vodici/ /sr/wissen/ 301",
  "/de/ratgeber /de/wissen/ 301",
  "/de/ratgeber/ /de/wissen/ 301",
  "/sr/recnik /sr/wissen/glossar/ 301",
  "/sr/recnik/ /sr/wissen/glossar/ 301",
  "/de/glossar /de/wissen/glossar/ 301",
  "/de/glossar/ /de/wissen/glossar/ 301",
  "/sr/privatnost /sr/datenschutz/ 301",
  "/sr/privatnost/ /sr/datenschutz/ 301",
  "/sr/uslovi-koriscenja /sr/agb/ 301",
  "/sr/uslovi-koriscenja/ /sr/agb/ 301",
  "/de/nutzungsbedingungen /de/agb/ 301",
  "/de/nutzungsbedingungen/ /de/agb/ 301",
  "/nutzungsbedingungen /de/agb/ 301",
  "/nutzungsbedingungen/ /de/agb/ 301",
  "/datenschutz /de/datenschutz/ 301",
  "/datenschutz/ /de/datenschutz/ 301"
].map(line => line.split(/\s+/));
assert.deepEqual(redirects, expectedRedirects, "Existing redirects and procurement aliases must remain intact");
const map = new Map(redirects.map(([a, b]) => [a, b]));
for (const [from, to, status] of redirects) {
  assert.equal(status, "301");
  assert.notEqual(from, to);
  assert.ok(!map.has(to), "redirect chain " + from);
}
const wikiPath = "sr/wissen/javne-nabavke-nemacka-balkan-vodic";
const wikiUrl = "/" + wikiPath + "/";
const wiki = fs.readFileSync(path.join(root, wikiPath, "index.html"), "utf8");
assert.ok(wiki.includes('href="https://daninihub.com' + wikiUrl + '"'), "Wiki canonical missing");
assert.ok(wiki.includes('href="' + wikiUrl + 'demo.pdf"'), "Demo link missing");
assert.ok(wiki.includes('href="/sr/business/"'), "Business CTA missing");
assert.equal(fs.readFileSync(path.join(root, wikiPath, "demo.pdf")).subarray(0, 5).toString(), "%PDF-");
assert.ok(fs.readFileSync(path.join(root, "sr/wissen/index.html"), "utf8").includes(wikiUrl), "Wiki hub link missing");
assert.ok(fs.readFileSync(path.join(root, "sitemap.xml"), "utf8").includes("https://daninihub.com" + wikiUrl), "Wiki sitemap entry missing");
console.log(
  `PASS ${count} B2B pages, language/SEO/local links, ${redirects.length} redirects, published DE/SR legal pages and procurement wiki/demo.`,
);

for(const locale of locales){
 const home=fs.readFileSync(path.join(root,locale,"index.html"),"utf8");
 const business=fs.readFileSync(path.join(root,locale,"business/index.html"),"utf8");
 assert.ok(home.includes("data-prelaunch-entry"),locale+" free entry missing");
 for(const route of ["auto-check/","business/","akademija/","wissen/","wissen/partner/"])assert.ok(home.includes('href="/'+locale+'/'+route+'"'),locale+" entry link "+route);
 assert.ok(business.includes("data-tender-demo-entry"),locale+" demo entry missing");
 assert.ok(business.includes('href="/sr/wissen/javne-nabavke-nemacka-balkan-vodic/demo.pdf"'),locale+" public PDF missing");
 assert.ok(business.includes('href="#anfrage"'),locale+" existing inquiry missing");
}


const sitemapAfterAudit=fs.readFileSync(path.join(root,"sitemap.xml"),"utf8");
const doc=(relative)=>fs.readFileSync(path.join(root,relative,"index.html"),"utf8");
assert.ok(!sitemapAfterAudit.includes("<loc>https://daninihub.com/</loc>"));
assert.ok(!sitemapAfterAudit.includes("/auto/cenovnik/"));
for(const stale of ["cenovnik.html","auto/cenovnik.html"]) assert.ok(!fs.existsSync(path.join(root,stale)),stale+" must be retired");
for (const locale of locales) {
  const localHome=doc(locale);
  assert.ok(localHome.includes('id="kontakt"'));
  for(const vertical of ["cbam","nearshoring","subcontractor"]) {
    assert.ok(doc(locale+"/"+vertical).includes('href="/'+locale+'/#kontakt"'));
    assert.ok(!doc(locale+"/"+vertical).includes('href="/'+locale+'/#contact"'));
  }
  assert.ok(sitemapAfterAudit.includes("<loc>https://daninihub.com/"+locale+"/akademija/builder/</loc>"));
  for (const guide of ["kundenanfragen","fahrzeugpapiere"]) assert.ok(!doc(locale+"/wissen/"+guide).includes("hreflang="));
}
for(const [de,sr] of [["anfragemanagement-kleine-unternehmen","upravljanje-upitima-malih-firmi"],["ki-angebotsvorbereitung","ai-priprema-poslovne-ponude"]]) {
  for(const [locale,slug,otherLang,other] of [["de",de,"sr",sr],["sr",sr,"de",de]]) {
    const page=doc(locale+"/wissen/"+slug);
    assert.ok(page.includes('hreflang="'+otherLang+'" href="https://daninihub.com/'+otherLang+'/wissen/'+other+'/"'),slug);
    assert.ok(page.includes('href="/'+otherLang+'/wissen/'+other+'/" lang="'+otherLang+'"'),slug+" visible language switch");
  }
}
const eur1="/sr/wissen/eur1-poreklo-vozila-uvoz-nemacka-srbija/";
assert.ok(doc("sr/wissen/auto-deutschland-serbien").includes('href="'+eur1+'"'));
for(const target of ["/auto/import/","/sr/wissen/auto-deutschland-serbien/","/sr/wissen/checkliste/"]) assert.ok(doc(eur1).includes('href="'+target+'"'));
console.log("PASS audit fixes in built HTML: 6 contacts, 6 price redirects, sitemap, language links and EUR.1.");
