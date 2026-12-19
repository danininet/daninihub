'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
const dir=process.argv[2];if(!dir)throw Error('Provide generated output directory');
for(const locale of ['sr','de']){
 const page=fs.readFileSync(path.join(dir,locale,'index.html'),'utf8');
 assert.equal((page.match(/<h1>/g)||[]).length,1);assert.equal((page.match(/data-plan=/g)||[]).length,3);
 assert.ok(page.includes('noindex,nofollow')&&page.includes('href="../'+(locale==='sr'?'de':'sr')+'/"'));
 assert.ok(page.includes('utm_source=autodanini')&&page.includes('https://daninihub.com/'+locale+'/auto-check/'));
 for(const asset of ['hero.webp','mark.svg','style.css','interest.js'])assert.ok(fs.statSync(path.join(dir,'assets',asset)).size>0);
 const handlers={}, elements={};
 function elem(id){return elements[id]||=( {dataset:{},hidden:false,value:'',selectedOptions:[{textContent:'Test package'}],addEventListener:(evt,cb)=>handlers[id+':'+evt]=cb,focus(){},select(){}});}
 elem('#draft').hidden=true;elem('#service').value='online';elem('#result').dataset={invalid:'invalid',copied:'copied'};
 const ctas=['online','seller','inspection'].map(id=>{let el=elem(id);el.dataset.plan=id;return el;});
 vm.runInNewContext(fs.readFileSync(path.join(dir,'assets','interest.js'),'utf8'),{document:{body:{dataset:{locale}},querySelector:elem,querySelectorAll:()=>ctas},URL,URLSearchParams,location:{search:'?utm_source=qa&utm_medium=test&utm_campaign=launch_validation&utm_content='+locale},navigator:{}});
 const submit=()=>handlers['#interest:submit']({preventDefault(){}});
 handlers['seller:click']();assert.equal(elem('#service').value,'seller');
 for(const bad of ['', 'short','javascript:alert(1234)','https://user:pass@example.com/vehicle']){elem('#listing').value=bad;submit();assert.equal(elem('#draft').hidden,true);}
 elem('#listing').value='https://example.com/vehicle/fictional';submit();assert.equal(elem('#draft').hidden,false);
 assert.ok(elem('#message').value.includes('utm_source=qa')&&elem('#message').value.includes('example.com/vehicle'));
 assert.ok(elem('#mail').href.startsWith('mailto:info@daninihub.com?subject='));
 handlers['inspection:click']();assert.ok(elem('#draft').hidden);assert.equal(elem('#service').value,'inspection');
 assert.equal(elem('#message').value,'');
 console.log('PASS '+locale+' static + executed client logic: CTA, invalid input, email draft, UTM, draft reset');
}
assert.ok(fs.readFileSync(path.join(dir,'robots.txt'),'utf8').includes('Disallow: /'));
console.log('PASS root robots and assets');
