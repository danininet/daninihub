import type { Locale } from "./content";

// Explicit editorial counterparts only; a matching topic alone does not make
// every generic/noindex article a valid search alternate.
const pairs: ReadonlyArray<Record<Locale, string>> = [
  {de:"wissen/laeuft-dein-betrieb-ohne-ki",sr:"wissen/radi-li-posao-bez-ai"},
  {de:"wissen/anfragemanagement-kleine-unternehmen",sr:"wissen/upravljanje-upitima-malih-firmi"},
  {de:"wissen/ki-angebotsvorbereitung",sr:"wissen/ai-priprema-poslovne-ponude"},
];
export function editorialLanguageSlug(slug:string, locale:Locale) {
  return pairs.find(pair=>pair.de===slug || pair.sr===slug)?.[locale];
}
