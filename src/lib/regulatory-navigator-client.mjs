import {selectSources,sources} from "./regulatory-navigator.mjs";
for(const root of document.querySelectorAll("[data-regulatory-navigator]")){
 const market=root.querySelector("[data-market]");
 const topic=root.querySelector("[data-topic]");
 const controls=root.querySelector("[data-reg-controls]");
 const count=root.querySelector("[data-reg-count]");
 const empty=root.querySelector("[data-reg-empty]");
 if(!market||!topic||!controls||!count||!empty)continue;
 const render=()=>{
  const selected=new Set(selectSources(market.value,topic.value));
  for(const card of root.querySelectorAll("[data-reg-source]"))card.hidden=!selected.has(sources[Number(card.dataset.index)]);
  count.textContent=String(selected.size);
  empty.hidden=selected.size!==0;
 };
 market.addEventListener("change",render);
 topic.addEventListener("change",render);
 controls.hidden=false;
 render();
}
