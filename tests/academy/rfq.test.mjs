import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRfq,saveRfq,listRfq,deleteRfq} from '../../src/academy/rfq.mjs';
import {academyRoute} from '../../src/academy/routes.mjs';
const actor={authenticated:true,userId:'00000000-0000-4000-8000-000000000001'};
const other={authenticated:true,userId:'00000000-0000-4000-8000-000000000002'};
const id='00000000-0000-4000-8000-000000000003';
const input={language:'sr',service:'Montage',quantity:'100',unit:'',extra:'0',destination:'',requestedDate:'Freitag'};
function dbMock(){
 const rows=new Map();
 return {prepare(sql){return {bind(...args){return {
  async all(){assert.match(sql,/WHERE owner_user_id=\?/);return {results:[...rows.values()].filter(r=>r.owner===args[0])};},
  async run(){
   if(sql.startsWith('INSERT')){const [key,owner,content_json,updated_at,limit]=args;
    const prev=rows.get(key);if(prev&&prev.owner!==owner||!prev&&[...rows.values()].filter(x=>x.owner===owner).length>=limit)return {meta:{changes:0}};
    rows.set(key,{id:key,owner,content_json,updated_at});return {meta:{changes:1}};}
   assert.match(sql,/WHERE id=\? AND owner_user_id=\?/);
   const ok=rows.get(args[0])?.owner===args[1];if(ok)rows.delete(args[0]);return {meta:{changes:ok?1:0}};
  }
 };}};}};
}
test('RFQ validation rejects client ownership, invalid prices, oversized fields',()=>{
 assert.deepEqual(normalizeRfq(input),input);
 for(const x of [{...input,owner_user_id:other.userId},{...input,quantity:'-1'},{...input,service:'x'.repeat(501)},{...input,language:'en'}])assert.throws(()=>normalizeRfq(x),/invalid_rfq/);
});
test('private RFQ create, same-ID retry, update, isolation and deletion',async()=>{
 const db=dbMock();await saveRfq(db,actor,id,input);await saveRfq(db,actor,id,{...input,quantity:'200'});
 assert.equal((await listRfq(db,actor)).length,1);assert.equal((await listRfq(db,actor))[0].fields.quantity,'200');
 assert.deepEqual(await listRfq(db,other),[]);
 await assert.rejects(saveRfq(db,other,id,input),/rfq_limit_or_conflict/);
 assert.equal(await deleteRfq(db,other,id),false);
 assert.equal(await deleteRfq(db,actor,id),true);assert.deepEqual(await listRfq(db,actor),[]);
 await assert.rejects(listRfq(db,{}),/login_required/);
});
test('RFQ rejects requests when disabled, unauthenticated or cross-origin',async()=>{
 const env={ACADEMY_AUTH_ENABLED:'true',ACADEMY_INVITE_ONLY:'true',ACADEMY_AUTH_SECRET:'x'.repeat(48),MAIL_TEST_RECIPIENTS:'test@example.com',SITE_ORIGIN:'https://example.com',DANINI_DB:dbMock(),DANINI_TURNSTILE_SITEKEY:'test',DANINI_TURNSTILE_SECRET:'test',BREVO_API_KEY:'test',DANINI_BREVO_SENDER:'test@example.com'};
 const url='https://example.com/api/academy/rfq';
 assert.equal((await academyRoute(new Request(url),env)).status,404);
 env.ACADEMY_RFQ_ENABLED='true';
 assert.equal((await academyRoute(new Request(url),env)).status,401);
 assert.equal((await academyRoute(new Request(url+'/'+id,{method:'PUT',headers:{origin:'https://other.example'}}),env)).status,403);
});
