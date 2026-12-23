#!/usr/bin/env node
/** DANINI production SEO smoke test. Read only; no auth or data writes. */
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { resolve, relative, sep } from 'node:path';

export const domains = [
  {base:'https://daninihub.com',hold:false,min:19,required:['/sr/','/de/','/sr/business/','/de/business/','/sr/wissen/','/de/wissen/']},
  {base:'https://autodanini.de',hold:true,min:3,required:['/','/sr/','/de/']}
];
const inactive=['/prepurchase','/digital','/ai-solutions','/cnc','/auctions'];
const attrs=tag=>Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),m[2]??m[3]??m[4]]));
function meta(body, headers) {
  const links=[...body.matchAll(/<link\b[^>]*>/gi)].map(m=>attrs(m[0]));
  const alternates=links.filter(a=>a.rel?.toLowerCase()==='alternate'&&a.hreflang);
  const metaTags=[...body.matchAll(/<meta\b[^>]*>/gi)].map(m=>attrs(m[0]));
  const robots=metaTags.filter(a=>/^(robots|googlebot)$/i.test(a.name??'')).map(a=>a.content??'');
  robots.push(headers.get('x-robots-tag')??'');
  return {canonical:links.filter(a=>a.rel?.toLowerCase()==='canonical').map(a=>a.href),
    alternates,titles:[...body.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map(m=>m[1].trim()),
    descriptions:metaTags.filter(a=>a.name?.toLowerCase()==='description').map(a=>a.content?.trim()??''),
    h1Count:[...body.matchAll(/<h1(?:\s[^>]*)?>/gi)].length,lang:attrs(body.match(/<html\b[^>]*>/i)?.[0]??'').lang,
    noindex:robots.some(s=>/\b(noindex|none)\b/i.test(s)),nofollow:robots.some(s=>/\b(nofollow|none)\b/i.test(s))};
}
function blocked(robots,path) {
  // Match the most specific Googlebot user-agent group (or wildcard). Longest
  // matching rule wins; allow wins ties. Ignore comments and empty Disallow.
  let groups=[],group=null,hadRule=false;
  for(const raw of robots.split(/\r?\n/)){
    const line=raw.split('#')[0].trim();
    const m=line.match(/^([^:]+):\s*(.*)$/);if(!m)continue;
    const key=m[1].trim().toLowerCase(),v=m[2].trim();
    if(key==='user-agent'){
      if(!group||hadRule){group={agents:[],rules:[]};groups.push(group);hadRule=false;}
      group.agents.push(v.toLowerCase());
    }else if(group&&['allow','disallow'].includes(key)){
      hadRule=true;if(v)group.rules.push({key,v});
    }
  }
  const exact=groups.filter(g=>g.agents.includes('googlebot'));
  const selected=exact.length?exact:groups.filter(g=>g.agents.includes('*'));
  const matches=selected.flatMap(g=>g.rules).filter(({v})=>{
    const end=v.endsWith('$'),pattern=end?v.slice(0,-1):v;
    const escaped=pattern.split('*').map(x=>x.replace(/[.*+?^$${}()|[\]\\]/g,'\\$&')).join('.*');
    return new RegExp('^'+escaped+(end?'$':'')).test(path);
  }).sort((a,b)=>b.v.length-a.v.length||Number(b.key==='allow')-Number(a.key==='allow'));
  return matches[0]?.key==='disallow';
}
async function liveRead(url) {
  const response=await fetch(url,{redirect:'follow',headers:{accept:'text/html,application/xml;q=0.9,*/*;q=0.5'},
    signal:AbortSignal.timeout(12000),cache:'no-store'});
  return {response,body:await response.text()};
}
export async function auditDomain(config,read=liveRead){
  const {base,hold,min,required}=config;
  const failures=[],unavailable=[],notes=[],urls=[],pages=new Map();
  const unavailableUrls=new Set();let consecutiveUnavailable=0,skipped=0;
  const unknown=(url,reason)=>{unavailable.push({url,reason});unavailableUrls.add(url);consecutiveUnavailable++;};
  const fail=(reason)=>failures.push(reason);
  const get=async(url)=>{
    try{
      const data=await read(url);
      if(data.response.status===403||data.response.status===429||data.response.status>=500){unknown(url,'HTTP '+data.response.status);return null;}
      consecutiveUnavailable=0;
      if(data.response.status!==200){fail('non-200 '+url+' => '+data.response.status);return null;}
      if(data.response.url!==url)fail('redirected '+url+' => '+data.response.url);
      return data;
    } catch(e){unknown(url,String(e));return null;}
  };
  const sitemap=await get(base+'/sitemap.xml'),robots=await get(base+'/robots.txt');
  const links=[...(sitemap?.body??'').matchAll(/<loc>\s*(https?:\/\/[^<]+)\s*<\/loc>/g)].map(m=>m[1].trim());
  const unique=[...new Set(links)];
  if(sitemap&&unique.length!==links.length)fail('duplicate sitemap URL');
  if(sitemap&&unique.length<min)fail('sitemap has fewer than '+min+' active URLs');
  for(const path of required)if(sitemap&&!unique.includes(base+path))fail('missing active landing: '+path);
  for(const path of inactive)if(unique.some(u=>[base+path,base+path+'/',base+path+'.html'].includes(u)))fail('inactive pilot in sitemap: '+path);
  if(!hold&&robots&&!robots.body.split(/\r?\n/).some(line=>line.trim()===('Sitemap: '+base+'/sitemap.xml')))fail('robots sitemap declaration missing');
  for(const link of unique){
    if(consecutiveUnavailable>=3){unavailableUrls.add(link);skipped++;continue;}
    let target;try{target=new URL(link);}catch{fail('bad URL '+link);continue;}
    if(target.origin!==base||target.search||target.hash){fail('unexpected sitemap URL '+link);continue;}
    const r=await get(link);if(!r)continue;
    urls.push({url:link,status:r.response.status,final:r.response.url});
    if(!/text\/html/i.test(r.response.headers.get('content-type')??'')){fail('non-HTML sitemap page '+link);continue;}
    const m=meta(r.body,r.response.headers);pages.set(link,m);
    if(m.canonical.length!==1||m.canonical[0]!==link)fail('canonical mismatch '+link+' => '+m.canonical.join(','));
    if(m.titles.length!==1||!m.titles[0])fail('missing, empty or multiple title '+link);
    if(m.descriptions.length!==1||!m.descriptions[0])fail('missing, empty or multiple description '+link);
    if(m.h1Count!==1)fail('expected one H1 '+link+' => '+m.h1Count);
    const disallowed=robots?blocked(robots.body,target.pathname):null;
    if(hold){
      if(!m.noindex||!m.nofollow||(robots&&disallowed!==true))fail('intentional HOLD changed '+link+' (noindex='+m.noindex+', nofollow='+m.nofollow+', robots blocked='+disallowed+')');
    }else{
      if(m.noindex)fail('noindex sitemap URL '+link);
      if(disallowed)fail('robots blocked sitemap URL '+link);
    }
  }
  const metadataGroups=new Map();
  for(const [url,m] of pages){
    for(const [field,values] of [['title',m.titles],['description',m.descriptions]])if(values.length===1&&values[0]&&m.lang){
      const key=m.lang.toLowerCase()+' '+field+' '+values[0].toLowerCase().replace(/\s+/g,' ');
      const group=metadataGroups.get(key)??{field,locale:m.lang,urls:[]};group.urls.push(url);metadataGroups.set(key,group);
    }
    const map=new Map();
    for(const a of m.alternates){
      const lang=a.hreflang.toLowerCase();
      if(map.has(lang))fail('duplicate hreflang '+url+' '+lang);
      map.set(lang,a.href);
    }
    const self=hold&&url===base+'/'?'x-default':m.lang?.toLowerCase();
    if((required.includes(new URL(url).pathname)||map.size)&&(!self||map.get(self)!==url))
      fail('hreflang self missing '+url+' '+self);
    if(!map.size)continue; // genuinely monolingual guides may have no alternates.
    if(!map.has('de')||![...map.keys()].some(l=>l==='sr'||l==='sr-latn'))fail('missing DE/SR alternate '+url);
    for(const [lang,target] of map){
      if(!pages.has(target)){
        if(unavailableUrls.has(target)){notes.push('Alternate unverified (unavailable): '+url+' => '+target);continue;}
        fail('alternate missing sitemap page '+url+' => '+target);continue;
      }
      const other=pages.get(target);
      if(lang!=='x-default'&&other.lang?.toLowerCase()!==lang)fail('alternate language mismatch '+target);
      if(self&&!other.alternates.some(a=>a.hreflang.toLowerCase()===self&&a.href===url))fail('non-reciprocal hreflang '+url+' => '+target);
    }
  }
  for(const group of metadataGroups.values())if(group.urls.length>1)notes.push('Same-language duplicate '+group.field+' ('+group.locale+'): '+group.urls.join(', '));
  if(hold)notes.push('Intentional HOLD: sitemap listed but robots/noindex prohibit indexing; do not submit or promote for indexing until owner-approved GO.');
  const incomplete=unavailable.length>0||skipped>0;
  if(skipped)notes.push('Stopped after three consecutive unavailable requests; remaining '+skipped+' sitemap URLs not checked.');
  return {domain:base,hold,checked:urls.length,expected:unique.length,failures,unavailable,skipped,incomplete,notes,urls};
}
/** Aggregate one GSC daily chart export (already parsed), never dimension/detail rows.
 * The caller must supply provenance for the exact property, search type and filters.
 * Missing days and unknown position coverage are explicit, not treated as zero.
 */
export function summarizeGscChart({property,searchType,filterKey,start,end,rows}){
  const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&
    Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
  if(typeof property!=='string'||!property.trim()||typeof searchType!=='string'||!searchType.trim()||
     typeof filterKey!=='string'||!filterKey.trim())throw new TypeError('exact property, search type and filter provenance required');
  if(!validDate(start)||!validDate(end)||start>end||!Array.isArray(rows))
    throw new TypeError('valid inclusive date interval and daily rows required');
  const expectedDays=(Date.parse(end)-Date.parse(start))/86400000+1;
  if(expectedDays>1000)throw new TypeError('unsupported date interval');
  let clicks=0,impressions=0,positionSum=0,positionImpressions=0;
  const seen=new Set();
  for(const row of rows){
    if(!row||!validDate(row.date)||row.date<start||row.date>end||seen.has(row.date))
      throw new TypeError('invalid, duplicate or out-of-period chart date');
    if(!Number.isSafeInteger(row.clicks)||row.clicks<0||!Number.isSafeInteger(row.impressions)||
       row.impressions<row.clicks)throw new TypeError('invalid chart counts');
    if(row.position!==undefined&&row.position!==null&&
       (!Number.isFinite(row.position)||row.position<1))throw new TypeError('invalid chart position');
    seen.add(row.date);clicks+=row.clicks;impressions+=row.impressions;
    if(row.position!==undefined&&row.position!==null){positionSum+=row.position*row.impressions;positionImpressions+=row.impressions;}
    if(!Number.isSafeInteger(clicks)||!Number.isSafeInteger(impressions))throw new TypeError('chart count overflow');
  }
  const complete=seen.size===expectedDays;
  return {property,searchType,filterKey,start,end,complete,days:seen.size,expectedDays,clicks,impressions,
    ctr:impressions?clicks/impressions:null,
    position:impressions&&positionImpressions===impressions?positionSum/impressions:null,
    positionImpressions,positionCoverage:impressions?positionImpressions/impressions:null};
}
// PR validation reads only the built artifacts. This cannot prove production HTTP.
export function builtReader(base,root){
  root=resolve(root);
  return async url=>{
    const u=new URL(url);
    if(u.origin!==base||u.search||u.hash)throw Error('unexpected origin or URL');
    const file=resolve(root,'.'+u.pathname);
    if(relative(root,file).startsWith('..'+sep)||relative(root,file)==='..')throw Error('outside artifact');
    const files=u.pathname.endsWith('/')?[resolve(file,'index.html'),...(/^\/auto\/[a-z0-9-]+\/$/.test(u.pathname)?[file+'.html']:[])]:[file,file+'.html',resolve(file,'index.html')];
    for(const f of files){
      try{const body=await readFile(f,'utf8');return {body,response:{url,status:200,headers:new Headers({'content-type':f.endsWith('.html')?'text/html':f.endsWith('.xml')?'application/xml':'text/plain'})}};}
      catch(e){if(!['ENOENT','EISDIR','ENOTDIR'].includes(e.code))throw e;}
    }
    return {body:'',response:{url,status:404,headers:new Headers()}};
  }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const built=process.argv[2]==='--built';
  if(built&&process.argv.length!==5)throw new Error('usage: --built HUB_DIR AUTO_DIR');
  const report=[];for(let i=0;i<domains.length;i++){
    const domain=domains[i];report.push(await auditDomain(domain,built?builtReader(domain.base,process.argv[3+i]):undefined));
  }
  console.log(JSON.stringify({source:built?'BUILT_ARTIFACT_NOT_LIVE':'LIVE',reports:report},null,2));
  if(report.some(r=>r.failures.length||r.incomplete))process.exitCode=1;
}
