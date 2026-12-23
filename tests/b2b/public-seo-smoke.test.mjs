import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditDomain,domains,summarizeGscChart} from '../../scripts/check-danini-public-seo.mjs';

const fixture=(domain,{omit=[],broken={},robots,duplicate=false,monolingual=false}={})=>{
  const config={...domain,min:domain.required.length};
  const {base,hold}=domain;
  const paths=domain.required.filter(p=>!omit.includes(p));
  const map=new Map();
  const urlset=paths.map(p=>'<url><loc>'+base+p+'</loc></url>').join('');
  map.set(base+'/sitemap.xml',{body:'<urlset>'+urlset+(duplicate?'<url><loc>'+base+paths[0]+'</loc></url>':'')+'</urlset>'});
  map.set(base+'/robots.txt',{body:robots??(hold?'User-agent: *\nDisallow: /':'User-agent: *\nDisallow: /api/\nSitemap: '+base+'/sitemap.xml')});
  for(const p of paths){
    const l=p==='/sr/'||p.startsWith('/sr/')?(hold?'sr-Latn':'sr'):'de';
    const slug=p.replace(/^\/(sr|de)\//,'');
    const de=base+'/de/'+(hold?'':slug==='/'?'':slug);
    const sr=base+'/sr/'+(hold?'':slug==='/'?'':slug);
    const def=hold?base+'/':de;
    const canonical=base+p;
    const alts='<link hreflang="de" href="'+de+'" rel="alternate"><link rel="alternate" href="'+sr+'" hreflang="'+(hold?'sr-Latn':'sr')+'"><link rel="alternate" hreflang="x-default" href="'+def+'">';
    const body='<html lang="'+l+'"><head><title>Fixture '+p+'</title><meta name="description" content="Fixture '+p+'"><meta content="'+(hold?'noindex,nofollow':'index,follow')+'" name="robots"><link href="'+canonical+'" rel="canonical">'+alts+'</head><body><h1>Fixture</h1></body></html>';
    map.set(base+p,{body});
  }
  if(monolingual){
    const lang='sr',p='/sr/one-language/';
    map.set(base+p,{body:'<html lang="'+lang+'"><title>One language</title><meta name="description" content="One language"><link rel="canonical" href="'+base+p+'"><h1>One language</h1>'});
    map.get(base+'/sitemap.xml').body=map.get(base+'/sitemap.xml').body.replace('</urlset>','<url><loc>'+base+p+'</loc></url></urlset>');
  }
  for(const [p,change] of Object.entries(broken))Object.assign(map.get(base+p),change);
  const read=async(url)=>{
    const row=map.get(url);if(!row)throw Error('missing fixture '+url);if(row.timeout)throw Error('transport timeout');if(row.transform)row.body=row.transform(row.body);
    return {body:row.body,response:{status:row.status??200,url:row.final??url,headers:new Headers({'content-type':row.type??'text/html',...(row.headers??{})})}};
  };
  return auditDomain(config,read);
};
test('Hub requires the current localized business/wissen URLs, not old aliases; monolingual page allowed',async()=>{
  const report=await fixture(domains[0],{monolingual:true});
  assert.deepEqual(report.failures,[]);assert.equal(report.checked,7);
});
test('Auto HOLD insists on exact self canonical, reciprocal hreflang, noindex/nofollow and robots block',async()=>{
  const report=await fixture(domains[1]);assert.deepEqual(report.failures,[]);assert.equal(report.checked,3);assert.equal(report.hold,true);
});
test('missing localized landing and duplicate sitemap URLs fail',async()=>{
  const r=await fixture(domains[0],{omit:['/sr/business/'],duplicate:true});assert.ok(r.failures.some(f=>f.includes('missing active landing: /sr/business/')));assert.ok(r.failures.some(f=>f.includes('duplicate sitemap URL')));
});
test('canonical mismatch even on same host and redirect fail',async()=>{
  const base=domains[0].base;const r=await fixture(domains[0],{broken:{'/sr/':{body:'<html lang="sr"><link rel="canonical" href="'+base+'/de/">',final:base+'/redirected/'}}});
  assert.ok(r.failures.some(f=>f.includes('canonical mismatch')));assert.ok(r.failures.some(f=>f.includes('redirected')));
});
test('header noindex and Googlebot-specific robots denial fail',async()=>{
  const base=domains[0].base;const r=await fixture(domains[0],{robots:'User-agent: *\nAllow: /\nUser-agent: Googlebot\nDisallow: /sr/\nSitemap: '+base+'/sitemap.xml',broken:{'/de/':{headers:{'x-robots-tag':'noindex'}}}});
  assert.ok(r.failures.some(f=>f.includes('noindex sitemap URL')));assert.ok(r.failures.some(f=>f.includes('robots blocked sitemap URL')));
});
test('broken reciprocal hreflang fails',async()=>{
  const base=domains[0].base;const r=await fixture(domains[0],{broken:{'/de/':{body:'<html lang="de"><link rel="canonical" href="'+base+'/de/"><link rel="alternate" hreflang="de" href="'+base+'/de/">'}}});
  assert.ok(r.failures.some(f=>f.includes('non-reciprocal hreflang')));
});
test('Auto owner HOLD unblocked robots/removed noindex fails, never implicitly GO',async()=>{
  const r=await fixture(domains[1],{robots:'User-agent: *\nAllow: /',broken:{'/de/':{body:'<html lang="de"><link rel="canonical" href="'+domains[1].base+'/de/">'}}});
  assert.ok(r.failures.some(f=>f.includes('intentional HOLD changed')));
});

test('transport timeout is unknown, not a canonical/hreflang or SEO defect',async()=>{
  const r=await fixture(domains[0],{broken:{'/sr/':{timeout:true}}});
  assert.equal(r.incomplete,true);assert.equal(r.unavailable.length,1);assert.deepEqual(r.failures,[]);
  assert.ok(r.notes.some(n=>n.includes('Alternate unverified (unavailable)')));
});
test('after three consecutive transport failures, remaining probes stop as incomplete',async()=>{
  const r=await fixture(domains[0],{broken:{'/sr/':{timeout:true},'/de/':{status:503},'/sr/business/':{status:429}}});
  assert.equal(r.incomplete,true);assert.equal(r.unavailable.length,3);assert.equal(r.skipped,3);
  assert.deepEqual(r.failures,[]);
});

const chart={property:'sc-domain:daninihub.com',searchType:'web',filterKey:'no filters',
 start:'2026-12-01',end:'2026-12-02',rows:[
 {date:'2026-12-01',clicks:2,impressions:100,position:5},
 {date:'2026-12-02',clicks:1,impressions:50,position:20}]};
test('GSC daily chart aggregation uses sums, weighted position and exact inclusive coverage',()=>{
 const r=summarizeGscChart(chart);assert.equal(r.complete,true);assert.equal(r.clicks,3);
 assert.equal(r.impressions,150);assert.equal(r.ctr,0.02);assert.equal(r.position,10);
});
test('unknown position and missing day are not silently zeroed',()=>{
 const r=summarizeGscChart({...chart,rows:[{...chart.rows[0],position:null}]});
 assert.equal(r.complete,false);assert.equal(r.position,null);assert.equal(r.positionCoverage,0);
});
test('GSC rejects duplicate rows, missing provenance, invalid interval and out-of-range data',()=>{
 for(const bad of [{...chart,rows:[chart.rows[0],chart.rows[0]]},{...chart,filterKey:''},
  {...chart,start:'2026-02-30'},{...chart,rows:[{...chart.rows[0],date:'2026-12-03'}]},
  {...chart,rows:[{...chart.rows[0],clicks:-1}]}]){
   assert.throws(()=>summarizeGscChart(bad),TypeError);
  }
});

test('missing, empty or repeated SEO metadata and H1 fail',async()=>{
 const r=await fixture(domains[0],{broken:{'/sr/':{transform:s=>s.replace('<title>Fixture /sr/</title>','<title></title><title>Again</title>').replace('content="Fixture /sr/"','content=""').replace('<h1>Fixture</h1>','')}}});
 assert.ok(r.failures.some(f=>f.includes('multiple title')));assert.ok(r.failures.some(f=>f.includes('multiple description')));assert.ok(r.failures.some(f=>f.includes('expected one H1')));
});
test('same-language duplicate metadata appears as notes, not SEO failure; cross-language ignored',async()=>{
 const duplicate=s=>s.replace(/Fixture \/(?:de|sr)\/(?:business|wissen)?\/?/g,'Fixture shared');
 const r=await fixture(domains[0],{broken:{'/de/business/':{transform:duplicate},'/de/wissen/':{transform:duplicate},'/sr/business/':{transform:duplicate}}});
 assert.deepEqual(r.failures,[]);assert.ok(r.notes.some(n=>n.includes('duplicate title (de)')));assert.ok(r.notes.some(n=>n.includes('duplicate description (de)')));assert.ok(!r.notes.some(n=>n.includes('duplicate title (sr)')));
});
test('live origin denial is inconclusive, not proof of a structural SEO defect',async()=>{
 const r=await fixture(domains[0],{broken:{'/sr/':{status:403}}});
 assert.equal(r.incomplete,true);assert.ok(r.unavailable.some(x=>x.reason==='HTTP 403'));
 assert.deepEqual(r.failures,[]);
});
test('built reader resolves canonical legacy HTML without network, and returns real missing-file status',async()=>{
 const {builtReader}=await import('../../scripts/check-danini-public-seo.mjs');
 const {mkdtemp,mkdir,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'danini-seo-fixture-'));
 try{
  await mkdir(join(dir,'auto'));await writeFile(join(dir,'auto','selbstimport.html'),'<html></html>');
  const read=builtReader(domains[0].base,dir);
  const known=await read(domains[0].base+'/auto/selbstimport/');
  assert.equal(known.response.status,200);assert.equal(known.body,'<html></html>');
  assert.equal((await read(domains[0].base+'/missing/')).response.status,404);
  await assert.rejects(read('https://example.invalid/'),/origin/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
