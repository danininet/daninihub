"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("@playwright/test");

async function testOfferDemo(browser, base) {
  let passed = 0;
  for (const width of [390, 1440]) {
    const context = await browser.newContext({viewport:{width,height:820}});
    try {
      const page = await context.newPage();
      const errors = [];
      const requests = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("request", r => {
        if (!["GET","HEAD"].includes(r.method()) || /\/api\//.test(new URL(r.url()).pathname)) requests.push(r.url());
      });
      const offer = page.locator("#offer-draft");
      const sample = offer.locator("[data-example]");
      const draft = offer.locator("[data-draft]");
      for (const locale of ["sr","de"]) {
        const url = new URL("/" + locale + "/business/",base);
        await page.goto(url.href + "?primer=invented#offer-draft");
        assert.equal(await draft.inputValue(), "", "Unrecognized keys must not load a sample");
        await offer.locator("[data-quantity]").fill("12");
        await sample.waitFor({state:"visible",timeout:2000});
        assert.equal(await sample.isDisabled(), true, "Demo must not overwrite edits");
        await offer.locator("[data-quantity]").clear();
        requests.length = 0;
        await sample.click();
        await offer.locator("[data-example-notice]").waitFor({state:"visible",timeout:2000});
        assert.equal(await draft.evaluate(e => e === document.activeElement), true);
        let y = await draft.evaluate(e => e.getBoundingClientRect().top);
        assert.ok(y >= 0 && y < 820, "Focused result must be in view");
        assert.deepEqual(requests, [], "Clicking the example must not make an API call or submit");
        url.search = "?primer=100&utm_source=linkedin&utm_medium=organic_social";
        await page.goto(url.href + "#offer-draft-result");
        await offer.locator("[data-example-notice]").waitFor({state:"visible",timeout:2000});
        assert.match((await draft.inputValue()),/Angefragte Menge: 100.*Freitag\./);
        assert.match((await draft.inputValue()),/Artikelnummer.*Lieferort/);
        assert.doesNotMatch((await draft.inputValue()),/EUR|€|Lieferung zugesagt/);
        assert.equal(await offer.locator("[data-copy]").isEnabled(), true);
        assert.equal(await offer.locator("[data-total-row]").isHidden(), true);
        assert.equal(new URL(page.url()).searchParams.get("utm_source"),"linkedin");
        await offer.locator("[data-quantity]").fill("125");
        assert.match(await draft.inputValue(), /Menge: 125\./);
        assert.equal(await offer.locator("[data-example-notice]").isHidden(), true);
        await page.goto(url.origin + url.pathname + "#offer-draft");
        assert.equal(await draft.inputValue(), "", "Ordinary visit stays blank");
        assert.deepEqual(errors,[]);
        console.log("PASS Offer demo", locale, width);
        passed++;
      }
    } finally { await context.close(); }
  }
  return passed;
}
module.exports = testOfferDemo;
if (require.main === module) (async () => {
  const b = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined, args:["--no-sandbox"]});
  try { await testOfferDemo(b,process.env.TEST_BASE_URL||"http://127.0.0.1:4321/"); } finally { await b.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
