import { createTenderReport } from "./tender-quick-audit.mjs";
for (const root of document.querySelectorAll("[data-tender-audit]")) {
  const de = root.dataset.locale === "de";
  const groups = Array.from(root.querySelectorAll("[data-tqa-question]"));
  const evaluate = root.querySelector("[data-tqa-evaluate]");
  const reset = root.querySelector("[data-tqa-reset]");
  const download = root.querySelector("[data-tqa-download]");
  const panel = root.querySelector("[data-tqa-result]");
  const score = root.querySelector("[data-tqa-score]");
  const status = root.querySelector("[data-tqa-status]");
  const coverage = root.querySelector("[data-tqa-coverage]");
  const gaps = root.querySelector("[data-tqa-gaps]");
  const checks = root.querySelector("[data-tqa-all-checks]");
  const full = root.querySelector("[data-tqa-full]");
  const next = root.querySelector("[data-tqa-next]");
  const progress = root.querySelector("[data-tqa-progress]");
  const notice = root.querySelector("[data-tqa-notice]");
  if (!evaluate || !reset || !download || !panel || !score || !status || !coverage || !gaps || !checks || !full || !next || !progress || !notice || groups.length !== 5) continue;
  let summary = "";
  const responses = () => groups.map(g => g.querySelector("input:checked")?.value || "");
  const invalidate = () => {
    summary = "";
    panel.hidden = true;
    download.disabled = true;
    notice.textContent = "";
    const count = responses().filter(Boolean).length;
    progress.textContent = de ? count+" von 5 Fragen beantwortet." : "Odgovoreno na "+count+" od 5 pitanja.";
    evaluate.disabled = count !== 5;
  };
  root.addEventListener("change", invalidate);
  reset.addEventListener("click", () => {
    for (const radio of root.querySelectorAll("input[type=radio]")) radio.checked = false;
    invalidate();
  });
  evaluate.addEventListener("click", () => {
    const answers = responses();
    if (answers.some(a => a === "")) return;
    const result = createTenderReport(answers, de?"de":"sr");
    score.textContent = result.scoreLabel;
    status.textContent = result.statusLabel;
    coverage.textContent = result.coverage;
    gaps.replaceChildren();
    checks.replaceChildren();
    for (const p of result.priorities) {
      const item = document.createElement("li"), label = document.createElement("strong"), action = document.createElement("span");
      label.textContent = p.title+" — "+p.answerLabel;
      action.textContent = p.nextAction;
      item.append(label,action);
      gaps.append(item);
    }
    for (const p of result.checks) {
      const item=document.createElement("li");
      item.textContent=p.title+" — "+p.answerLabel;
      checks.append(item);
    }
    full.textContent = result.fullMessage;
    full.hidden = result.priorities.length > 0;
    next.textContent = result.nextStep;
    summary = result.text;
    panel.hidden = false;
    download.disabled = false;
    notice.textContent = de ? "Auswertung erstellt. Keine Angaben wurden übermittelt." : "Rezultat je spreman. Podaci nisu poslati.";
    panel.querySelector("h3")?.focus();
  });
  download.addEventListener("click", () => {
    if (!summary) return;
    const url = URL.createObjectURL(new Blob([summary],{type:"text/plain;charset=utf-8"}));
    const a = document.createElement("a");
    a.href=url;
    a.download="DANINI-Tender-Check-"+(de?"DE":"SR")+".txt";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  reset.disabled = false;
  invalidate();
}
