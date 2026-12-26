import { guides } from "../lib/knowledge";
import { originalEvergreen } from "../lib/original-evergreen";
import { srBusinessEvergreen } from "../lib/sr-business-evergreen";
import { verticals } from "../lib/content";
export function GET() {
  const urls = [
    "https://daninihub.com/sr/pomoc-baric/",
    "https://daninihub.com/de/pomoc-baric/",
    "https://daninihub.com/sr/wissen/radi-li-posao-bez-ai/",
    "https://daninihub.com/de/wissen/laeuft-dein-betrieb-ohne-ki/",
    "https://daninihub.com/sr/wissen/javne-nabavke-nemacka-balkan-vodic/",
    "https://daninihub.com/de/ueber-danini/",
    "https://daninihub.com/de/danini-methode/",
    "https://daninihub.com/sr/o-danini/",
    "https://daninihub.com/sr/danini-metoda/",
    ...[...originalEvergreen,...srBusinessEvergreen].filter(a=>a.index).map(a=>`https://daninihub.com/${a.locale}/wissen/${a.slug}/`),
    ...["de", "sr"].flatMap((l) => ["wissen", "wissen/checkliste", "wissen/auto-praxisfall-anzahlung", "wissen/produkte", "wissen/partner", "wissen/glossar", "wissen/dokumente", ...guides.filter(g=>!(l==="de"&&g.slug==="kundenanfragen")&&!(l==="sr"&&g.slug==="fahrzeugpapiere")).map(g => "wissen/" + g.slug)].map(s => `https://daninihub.com/${l}/${s}/`)),
    ...["de", "sr"].flatMap((l) =>
      ["", "akademija", "akademija/builder", "akademija/modul-02", "akademija/modul-03", "akademija/modul-04", "akademija/modul-05", "akademija/modul-06", "business", "auto-check", "ai-savetnik", ...verticals, "impressum", "datenschutz", "agb"].map(
        (s) => `https://daninihub.com/${l}/${s ? s + "/" : ""}`,
      ),
    ),
  ];
  return new Response(
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      [...new Set(urls)].map((u) => `<url><loc>${u}</loc></url>`).join("") +
      "</urlset>",
    { headers: { "content-type": "application/xml" } },
  );
}
