import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWorklist,filterWorklist,renderWorklistCsv,renderWorklistHtml,WORKLIST_STATES,freshOfficeWorklist} from '../../src/lib/business-pro-worklist.mjs';
const a=(id,fields={})=>({id,updatedAt:1700000000000,fields:{language:'sr',service:'CNC-Drehteile',quantity:'10',unit:'',extra:'0',destination:'',requestedDate:'Freitag',...fields}});
test('triages saved requests by missing facts, calculation, and draft review only',()=>{
 const w=buildWorklist([a('1'),a('2',{destination:'Köln'}),a('3',{destination:'Köln',unit:'15.50'}),a('4',{service:'',quantity:'',destination:'Köln'}),a('5',{unit:'-5',destination:'Köln'})],'de');
 assert.deepEqual(w.map(x=>x.state),['clarify','clarify','price','review','invalid']);
 assert.deepEqual(w.find(x=>x.id==='1').missing,['destination']);
 assert.equal(w.find(x=>x.id==='3').total,'155,00 €');
 assert.deepEqual(WORKLIST_STATES,['clarify','price','review','invalid']);
 assert.ok(!JSON.stringify(w).includes('paid'));
});
test('search and state filters use localized fields, return deterministic results',()=>{
 const w=buildWorklist([a('1',{service:'Šrafovi',destination:'Köln'}),a('2',{destination:'Niš',unit:'1'}),a('3')],'sr');
 assert.deepEqual(filterWorklist(w,{query:'srafovi'}).map(x=>x.id),['1']);
 assert.deepEqual(filterWorklist(w,{query:'nis',state:'review'}).map(x=>x.id),['2']);
 assert.deepEqual(filterWorklist(w,{query:'',state:'price'}).map(x=>x.id),['1']);
});
test('CSV formula injection and HTML active content are neutralized; no invented statuses or receipt',()=>{
 const w=buildWorklist([a('1',{service:'=IMPORTXML("https://example.test")',destination:'<script>alert(1)</script>',unit:'2'})],'sr');
 const csv=renderWorklistCsv(w,'sr'), html=renderWorklistHtml(w,'sr');
 assert.match(csv,/"'=IMPORTXML\(""https:\/\/example.test""\)"/);
 assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
 assert.ok(!html.includes('<script>'));
 assert.match(html,/ne potvrđuje slanje/);
 assert.match(csv,/DANINI/);
});
test('only actual saved records are emitted, malformed entries and duplicate IDs handled safely',()=>{
 const x=a('1'),v=buildWorklist([x,x,null,{id:'2',fields:{}}],'de');
 assert.equal(v.length,1);
 assert.equal(buildWorklist([], 'sr').length,0);
 assert.equal(filterWorklist(v,{query:'unknown'}).length,0);
});
test('premium worklist requires explicit staging flag, authenticated exact owner; production capability absent',async()=>{
 const {default:academy}=await import('../../hostinger-academy.cjs');
 const {academyRoute}=await import('../../src/academy/routes.mjs');
 const {createHmac}=await import('node:crypto');
 const stage='gleaming-orangered-crow-58.hostingersite.com', live='daninihub.com';
 const actor='00000000-0000-4000-8000-000000000001', other='00000000-0000-4000-8000-000000000002', token='1'.repeat(64), secret='s'.repeat(48);
 const config={HOSTINGER_PUBLIC_DOMAIN_ENABLED:'true',HOSTINGER_ACADEMY_TEST_ENABLED:'true',HOSTINGER_ACADEMY_PUBLIC_ENABLED:'true',HOSTINGER_RFQ_TEST_ENABLED:'true',HOSTINGER_RFQ_PUBLIC_ENABLED:'true',MAIL_TEST_RECIPIENT:'test@example.test',ACADEMY_AUTH_SECRET:secret,HOSTINGER_ACADEMY_PUBLIC_SECRET:'p'.repeat(48),HOSTINGER_ACADEMY_PUBLIC_INVITES:'pilot@example.test',DANINI_TURNSTILE_SITEKEY:'test',DANINI_TURNSTILE_SECRET:'test',BREVO_API_KEY:'test',HOSTINGER_ACADEMY_OTP_APPROVED:'true',DANINI_BREVO_SENDER:'sender@example.test'};
 assert.equal(academy.academyContext(config,stage).env.ACADEMY_BUSINESS_PRO_ENABLED,'false');
 const enabled={...config,HOSTINGER_BUSINESS_PRO_TEST_ENABLED:'true'};
 assert.equal(academy.academyContext(enabled,stage).env.ACADEMY_BUSINESS_PRO_ENABLED,'true');
 assert.equal(academy.academyContext({...enabled,HOSTINGER_RFQ_TEST_ENABLED:'false'},stage).env.ACADEMY_BUSINESS_PRO_ENABLED,'false');
 assert.equal(academy.academyContext(enabled,live).env.ACADEMY_BUSINESS_PRO_ENABLED,'false');
 assert.equal(academy.academyContext(enabled,'attacker.test'),null);
 function db(s){return {prepare(sql){return {bind(...args){return {
  async first(){
   assert.match(sql,/SELECT user_id FROM academy_sessions WHERE token_hash/);
   return args[0]===createHmac('sha256',s).update('session:'+token).digest('hex')?{user_id:actor}:null;
  },
  async all(){
   assert.match(sql,/WHERE owner_user_id=\?/);
   const rows=[{owner:actor,id:'00000000-0000-4000-8000-000000000003',fields:a('1').fields},{owner:other,id:'00000000-0000-4000-8000-000000000004',fields:a('2',{service:'PRIVATE OTHER'}).fields}];
   return {results:rows.filter(r=>r.owner===args[0]).map(r=>({id:r.id,updated_at:1700000000000,content_json:JSON.stringify(r.fields)}))};
  }
 };}};}};}
 for(const host of [stage,live]){
  const context=academy.academyContext(enabled,host).env, env={...context,DANINI_DB:db(context.ACADEMY_AUTH_SECRET)};
  const url='https://'+host+'/api/academy/rfq';
  assert.equal((await academyRoute(new Request(url),env)).status,401);
  const response=await academyRoute(new Request(url,{headers:{cookie:'danini_academy_session='+token}}),env);
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  const data=await response.json();assert.equal(data.cases.length,1);assert.equal(data.cases[0].fields.service,'CNC-Drehteile');
  assert.equal(data.capabilities?.businessPro,host===stage?true:undefined);if(host===stage)assert.equal(data.workspaceKey,createHmac('sha256',context.ACADEMY_AUTH_SECRET).update('rfq-workspace-session:'+token).digest('hex'));else assert.equal(data.workspaceKey,undefined);
 }
});

test('Office export uses only fresh same-session authorized records',async()=>{const key='a'.repeat(64),other='b'.repeat(64),cases=[{id:'fresh'}];assert.deepEqual(await freshOfficeWorklist(async()=>({capabilities:{businessPro:true},workspaceKey:key,cases}),key),cases);for(const data of [{capabilities:{businessPro:false},workspaceKey:key,cases},{capabilities:{businessPro:true},workspaceKey:other,cases},{capabilities:{businessPro:true},workspaceKey:key},{capabilities:{businessPro:true},workspaceKey:key,cases:{}}])await assert.rejects(freshOfficeWorklist(async()=>data,key),/workspace_changed/);await assert.rejects(freshOfficeWorklist(async()=>{throw Object.assign(Error('revoked'),{status:401})},key),/revoked/);await assert.rejects(freshOfficeWorklist(async()=>{throw Error('must not fetch')},''),/workspace_changed/);});
