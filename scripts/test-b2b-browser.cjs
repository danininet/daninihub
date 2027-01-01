"use strict";
const { chromium } = require("@playwright/test");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const testOfferDemo = require("./test-b2b-offer-demo.cjs");

/**
 * Bilingual DANINI brand + Business browser smoke against local Wrangler.
 * This does NOT attempt a customer submission or prove Brevo mail delivery.
 * Backend intake security and fail-closed behavior are separately tested.
 */
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ["--no-sandbox"],
  });
  fs.mkdirSync("outputs/b2b", { recursive: true });
  const results = [];
  try {
    await testOfferDemo(browser, "http://127.0.0.1:4321/");
    await require("./test-tender-quick-audit-browser.cjs").auditTenderQuickAudit(browser,"http://127.0.0.1:4321");
    // Native submissions must never expose personal data in URL when JS is blocked.
    for (const locale of ["de", "sr"]) {
      const noJs = await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:820}});
      for (const [section,selector] of [["auto-check","[data-auto-submit]"],["business","[data-business-submit]"]]) {
        const target="http://127.0.0.1:4321/"+locale+"/"+section+"/";
        await noJs.goto(target,{waitUntil:"domcontentloaded"});
        assert.equal(await noJs.locator(selector).count(),0,locale+" "+section+" must not expose a paid-service form");
        const subject=section==="business"?"DANINI%20Business%20Produktfrage":"DANINI%20-%20AUTO-CHECK";
        assert.equal(await noJs.locator('main a[href="mailto:info@daninihub.com?subject='+subject+'"]').count(),1);
        const sku=section==="business"?"RFQ-10":"AUTO-CHECK";
         const offer=noJs.locator('[data-product-sku="'+sku+'"]');
         assert.equal(await offer.count(),1);
         assert.equal(await offer.locator('[data-offer-live]').isVisible(),false);
         assert.equal(await offer.locator('noscript p').isVisible(),true,'No-script purchase status must explain why ordering is unavailable');
         assert.equal(await offer.locator('a.offer-buy:visible').count(),0);
        assert.equal(new URL(noJs.url()).search,"",locale+" "+section+" must not leak fields into URL");
      }
      await noJs.close();
    }
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      page.on("console", message => {
        if (message.type() === "error") errors.push(message.text());
      });
      for (const locale of ["de", "sr"]) {
        const base = "http://127.0.0.1:4321/" + locale + "/";
        if (locale === "de") {
          const rootResponse = await page.goto("http://127.0.0.1:4321/",{waitUntil:"networkidle"});
          assert.equal(rootResponse.status(),200,"root URL HTTP 200");
          assert.match(await page.locator("main h1").innerText(),/Digitale Werkzeuge für Fahrzeugkäufe, Geschäftsanfragen und den Aufbau eines Unternehmens\./,"root URL DANINI umbrella brand");
        }
        const brandResponse = await page.goto(base, { waitUntil: "networkidle" });
        assert.equal(brandResponse.status(), 200, locale + " brand HTTP 200");
        const home = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > innerWidth + 2,
          h1: document.querySelectorAll("main h1").length,
          lang: document.documentElement.lang,
          choices: document.querySelectorAll(".d-card").length,
          demos: document.querySelectorAll("[data-home-demo]").length,
          quickTools: [...document.querySelectorAll(".d-hero .d-visual-service")].map(link => link.getAttribute("href")),
          businessLink: !!document.querySelector('main a[href$="/business/"]'),
          autoLink: !!document.querySelector('main a[href$="/auto-check/"]')
        }));
        assert.equal(home.overflow, false, locale + " brand overflow");
        assert.equal(home.h1, 1, locale + " brand heading");
        assert.equal(await page.locator('main h1').innerText(),locale==='de'?'Digitale Werkzeuge für Fahrzeugkäufe, Geschäftsanfragen und den Aufbau eines Unternehmens.':'Digitalni alati za kupovinu vozila, poslovne ponude i razvoj sopstvenog posla.',locale+' product-oriented heading');
        assert.equal(home.lang, locale);
        assert.equal(home.choices, 2, locale + " two offers");
        assert.equal(home.demos, 2, locale + " two illustrative outcomes");
        assert.deepEqual(home.quickTools, [
          "/" + locale + "/wissen/checkliste/",
          "/" + locale + "/business/#offer-draft",
          "/" + locale + "/akademija/builder/"
        ], locale + " direct checklist, reply draft and Business Builder entries at " + width + "px");
        for (const entry of await page.locator(".d-hero .d-visual-service").all()) {
          assert.ok(await entry.isVisible(), locale + " direct tool link is visible at " + width + "px");
        }
        assert.ok(home.businessLink && home.autoLink, locale + " business/auto choice");
        const productEntry=page.locator('#product-entry');
        const productLinks=productEntry.locator('a');
        assert.equal(await page.locator('.d-hero #product-entry').count(),1,locale+' paid offers are part of the opening hero');
        assert.equal(await productEntry.locator('img').count(),3,locale+' three distinct product visuals');
        assert.equal(new Set(await productEntry.locator('img').evaluateAll(imgs=>imgs.map(img=>img.getAttribute('src')))).size,3,locale+' distinct visual assets');
        assert.equal(await productLinks.count(),3,locale+' AutoDanini, visible catalog and existing product');
        assert.equal(await productLinks.nth(0).getAttribute('href'),'https://autodanini.de/'+locale+'/#autocheck-purchase');
        assert.equal(await productLinks.nth(1).getAttribute('href'),'/'+locale+'/business/#rfq-manager');
        assert.ok(await page.locator('.d-hero-catalog[href="/'+locale+'/wissen/produkte/"]').isVisible(),locale+' complete catalogue remains accessible');
        for(const [index,price] of [[0,'29,00'],[1,'19,90'],[2,'24,00']])assert.ok((await productLinks.nth(index).innerText()).includes(price),locale+' approved price visible '+price);
        assert.equal(await productLinks.nth(2).getAttribute('href'),'/'+locale+'/akademija/starter-pack/');
        for(const link of await productLinks.all())assert.ok(await link.isVisible(),locale+' visible product destination');
        assert.equal(await page.locator('header .business-nav a[href="https://autodanini.de/'+locale+'/#pakete"]').count(),1);
        assert.ok(await productEntry.evaluate(el=>el.getBoundingClientRect().top<window.innerHeight),locale+' product entry appears immediately');
        assert.ok(await page.locator('.nav-products').isVisible(),locale+' conspicuous products and services navigation');
        assert.match(await productEntry.locator('.d-entry-starter .d-entry-status').innerText(),locale==='de'?/Paketinhalt, Preis und Bestellung ansehen/:/Pogledajte sadržaj, cenu i naručivanje/);
        for(const img of await productEntry.locator('img').all())assert.ok(await img.evaluate(el=>el.complete&&el.naturalWidth>0),locale+' actual product visual loaded');
        assert.equal(await productEntry.locator('.d-entry-catalog .d-entry-status').count(),2,locale+' each paid package links to availability details');
        await page.screenshot({ path: "outputs/b2b/" + locale + "-danini-" + width + ".png", fullPage: true });
        const shopResponse=await page.goto(base+"wissen/produkte/",{waitUntil:"networkidle"});
        assert.equal(shopResponse.status(),200,locale+" catalog HTTP 200");
        const storefront=page.locator('#shop-catalog');
        const catalogCards=storefront.locator('[data-shop-product]');
        assert.equal(await catalogCards.count(),8);
        assert.equal(await storefront.locator('[data-shop-product]:visible').count(),8);
        assert.ok(await storefront.locator('[data-shop-product="TEAM"]').innerText().then(s=>s.includes("79,90")));
        assert.ok(await storefront.locator('[data-shop-product="BUS-PRO"]').innerText().then(s=>s.includes("29,90")));
        for(const [area,count] of [["auto",3],["business",3],["academy",2],["all",8]]){
          await storefront.locator('[data-shop-filter="'+area+'"]').click();
          assert.equal(await storefront.locator('[data-shop-product]:visible').count(),count,locale+" filter "+area);
        }
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,locale+" catalog overflow");
        for(const card of await catalogCards.all()){
          const href=await card.locator("a.pd-shop-link").getAttribute("href");
          assert.ok(href?.startsWith("/"+locale+"/")||["#office-membership","#team-membership"].includes(href),locale+" catalog destination");
        }
        for(const slug of ["auto-kit-sr","auto-kit-de","digitalna-prodaja-lokacije"]){
          const resp=await page.goto(base+"wissen/produkte/"+slug+"/",{waitUntil:"networkidle"});
          assert.equal(resp.status(),200,locale+" product "+slug);
          assert.equal(await page.locator(".package-steps article").count(),3);
          assert.equal(await page.locator(".package-faq details").count(),3);
          assert.equal(await page.locator("[data-public-product-offer]").count(),1);
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,locale+" product overflow "+slug);
        }
        let leadPosts = 0;
        await page.route("**/api/lead", route => {
          if (route.request().method() === "POST") leadPosts++;
          return route.abort();
        });
        const businessResponse = await page.goto(base + "business/", { waitUntil: "networkidle" });
        assert.equal(businessResponse.status(), 200, locale + " business HTTP 200");
        const business = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > innerWidth + 2,
          h1: document.querySelectorAll("main h1").length,
          lang: document.documentElement.lang,
          canonical: document.querySelector('link[rel="canonical"]')?.href,
          offers: document.querySelectorAll(".b-card").length,
          serviceLinks: [...document.querySelectorAll(".b-card .b-service-link")].map(link => link.getAttribute("href")),
          learningCards: document.querySelectorAll(".b-card:not(:has(.b-service-link))").length,
          emailFallback: !!document.querySelector('main a[href^="mailto:info@daninihub.com"]'),
          formAvailable: !!document.querySelector("[data-business-enquiry]"),
          fallbackEmail: !!document.querySelector("#anfrage a[href='mailto:info@daninihub.com?subject=DANINI%20Business%20Produktfrage']")
        }));
        assert.equal(business.overflow, false, locale + " business overflow");
        assert.equal(business.h1, 1, locale + " business H1");
        assert.equal(business.lang, locale);
        assert.match(business.canonical || "", new RegExp("/" + locale + "/business/$"));
        assert.equal(await page.title(),locale==="de"?"Kundenanfragen und Angebote vorbereiten | DANINI":"Poslovni upiti i priprema ponuda na nemačkom | DANINI Business");
        assert.match(await page.locator('meta[name="description"]').getAttribute('content'),locale==="de"?/Kein automatischer Versand/:/Ništa se automatski ne šalje/);
        assert.equal(business.offers, 6, locale + " service and learning cards");
        assert.equal(business.learningCards, 3, locale + " preserved learning cards");
        assert.deepEqual(business.serviceLinks, ["#offer-draft","#tender-quick-audit","/"+locale+"/akademija/"]);
        const checkLink=page.locator('.b-card .b-learning-link[href="#business-check"]');
        assert.equal(await checkLink.count(),1,locale+" separate diagnostic learning link");
        assert.ok(await checkLink.isVisible());
        for (const link of await page.locator(".b-service-link").all()) assert.ok(await link.isVisible());
        for (const target of ["#offer-draft","#tender-quick-audit"]) {
          await page.locator('.b-service-link[href="'+target+'"]').click();
          assert.equal(new URL(page.url()).hash,target);
          assert.ok(await page.locator(target).isVisible());
        }
        assert.ok(business.emailFallback, locale + " direct contact fallback");
        assert.equal(business.formAvailable,false,locale+" no individual Business form");
        assert.ok(business.fallbackEmail,locale+" Business product contact");

        const offer = page.locator('#offer-draft');
        const contrastPairs = await offer.evaluate(root => {
          const luminance = color => color.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number)
            .map(n => { n /= 255; return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; })
            .reduce((sum,n,i) => sum + n * [0.2126,0.7152,0.0722][i],0);
          return [['.wrap > p',root],['[data-total-row]',root.querySelector('[data-offer-tool]')],['[data-status]',root.querySelector('[data-offer-tool]')]].map(([selector,surface]) => {
            const a=luminance(getComputedStyle(root.querySelector(selector)).color);
            const b=luminance(getComputedStyle(surface).backgroundColor);
            return [selector,(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)];
          });
        });
        for (const [selector,ratio] of contrastPairs) {
          assert.ok(ratio >= 4.5, locale + ' offer tool ' + selector + ' contrast ' + ratio.toFixed(2) + ':1');
        }

        const infoColor = await page.locator(".b-extra-grid p:not(.b-eyebrow)").evaluate(el => getComputedStyle(el).color);
        const channels = (infoColor.match(/[0-9.]+/g) || []).slice(0, 3).map(Number);
        assert.equal(channels.length, 3, locale + " supplemental copy CSS color");
        assert.ok(Math.max(...channels) < 175, locale + " supplemental copy is too pale on white: " + infoColor);
        assert.deepEqual(errors, [], locale + " browser errors");
        await page.screenshot({ path: "outputs/b2b/" + locale + "-business-" + width + ".png", fullPage: true });
        // The AutoDanini pilot offers demos and manual feedback.
        const autoResponse = await page.goto(base + "auto-check/", { waitUntil: "networkidle" });
        assert.equal(autoResponse.status(), 200, locale + " AutoDanini HTTP 200");
        const auto = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > innerWidth + 2,
          h1: document.querySelectorAll("main h1").length,
          lang: document.documentElement.lang,
          demo: document.querySelector(".auto-example-stamp")?.textContent?.trim() || "",
          form: !!document.querySelector("[data-auto-enquiry]"),
          fallback: !!document.querySelector('a[href^="mailto:info@daninihub.com"]'),
          feedback: !!document.querySelector('#contact a[href="mailto:info@daninihub.com?subject=DANINI%20-%20AUTO-CHECK"]')
        }));
        assert.equal(auto.overflow, false, locale + " AutoDanini overflow");
        assert.equal(auto.h1, 1, locale + " AutoDanini H1");
        assert.equal(auto.lang, locale);
        assert.equal(await page.title(),locale==="de"?"Gebrauchtwagen vor der Anzahlung prüfen | AutoDanini":"Provera auta pre kupovine i kapare | AutoDanini");
        assert.ok(await page.locator('main a[href="/auto/'+(locale==='de'?'selbstimport':'uvoz-vodic')+'/"]').count());
        assert.ok(await page.locator('main a[href="/auto/import/"]').count());
        assert.match(auto.demo, /DEMO/);
        assert.equal(auto.form,false,locale+" no individual AutoDanini form");
        assert.ok(auto.fallback && auto.feedback,locale+" AutoDanini product support contact");
        await page.screenshot({ path: "outputs/b2b/" + locale + "-auto-" + width + ".png", fullPage: true });
        assert.equal(leadPosts,0,locale+" no commercial lead submitted");
        await page.unroute("**/api/lead");
        results.push({ locale, width, home, business, auto, errors });
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
  fs.writeFileSync("outputs/b2b/browser-results.json", JSON.stringify(results, null, 2));
  console.log("PASS " + results.length + " DE/SR DANINI brand and Business browser smoke checks");
})().catch(error => { console.error(error); process.exit(1); });
