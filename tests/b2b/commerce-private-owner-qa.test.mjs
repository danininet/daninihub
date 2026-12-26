import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import qa from '../../hostinger-commerce-qa.cjs';
import {sandboxActor,sandboxOrigin,autoCheckSandboxRoute,STAGING_ORIGIN} from '../../src/academy/autocheck-sandbox-route.mjs';
const a='a1111111-2222-4333-8444-555555555555', b='b1111111-2222-4333-8444-555555555555', other='c1111111-2222-4333-8444-555555555555';
const tokenA='a'.repeat(64),tokenB='b'.repeat(64),secret='fixture-secret-'.repeat(6),origin='https://daninihub.com';
const config={mode:'sandbox',production:false,enabled:true,fixtureOnly:true,taxApproved:true,taxMode:'none',sandboxOrigin:origin,qaOwnerId:a,qaActorId:b};
const env={ACADEMY_AUTH_ENABLED:'true',ACADEMY_AUTH_SECRET:secret,SITE_ORIGIN:origin,DANINI_TURNSTILE_SITEKEY:'fixture',DANINI_TURNSTILE_SECRET:'fixture',BREVO_API_KEY:'fixture',DANINI_BREVO_SENDER:'fixture',ACADEMY_INVITE_ONLY:'true',MAIL_TEST_RECIPIENT:'fixture@example.invalid',DANINI_DB:{prepare(sql){assert.match(sql,/SELECT user_id FROM academy_sessions/);return {bind(h){return {async first(){for(const [token,user_id] of [[tokenA,a],[tokenB,other]])if(createHmac('sha256',secret).update('session:'+token).digest('hex')===h)return {user_id};return null;}}}}}}};
function request(token,host=origin){return new Request(host+'/api/academy/autocheck/config',{headers:token?{cookie:'danini_academy_session='+token}:{}})}
test('runtime origin is closed by default and QA authentication maps only the real owner to the synthetic actor',async()=>{
 assert.equal(sandboxOrigin({}),STAGING_ORIGIN);
 assert.equal(sandboxOrigin({...config,qaActorId:a}),null);
 assert.equal(sandboxOrigin({...config,sandboxOrigin:'https://evil.invalid'}),null);
 assert.equal(sandboxOrigin(config),origin);
 assert.deepEqual(await sandboxActor(request(tokenA),env,config),{authenticated:true,userId:b});
 await assert.rejects(()=>sandboxActor(request(tokenB),env,config),e=>e.status===404);
 await assert.rejects(()=>sandboxActor(request(null),env,config),e=>e.status===404);
});
test('public private QA API is inaccessible to visitors, other accounts, forged host and missing gate',async()=>{
 const deps={store:{},client:{},config};
 for(const [req,c] of [[request(null),config],[request(tokenB),config],[request(tokenA,'https://evil.invalid'),config],[request(tokenA),{...config,sandboxOrigin:undefined,qaOwnerId:undefined,qaActorId:undefined}]])
  assert.equal((await autoCheckSandboxRoute(req,env,{...deps,config:c})).status,404);
 const result=await autoCheckSandboxRoute(request(tokenA),env,deps);
 assert.equal(result.status,200);assert.equal((await result.json()).mode,'sandbox');
});
test('server helper authorizes owner before sandbox DB, then writes only the designated synthetic account',async()=>{
 const accesses=[],writes=[];
 const stage={db:{},pool:{async execute(sql,args){writes.push([sql,args]);if(sql.startsWith('SELECT'))return [[{email_hash:null}]];return [{}];}}};
 const getConnection=async production=>{accesses.push(production);return production?{db:env.DANINI_DB,pool:{}}:stage;};
 const ctx={production:true,hostname:'daninihub.com',origin,env};
 const req=t=>({path:'/api/academy/autocheck/config',get:n=>n==='cookie'?'danini_academy_session='+t:undefined});
 await assert.rejects(()=>qa.sandboxConnection(ctx,config,req(tokenB),getConnection),e=>e.code==='commerce_qa_not_found');
 assert.deepEqual(accesses,[true]);assert.equal(writes.length,0);
 const result=await qa.sandboxConnection(ctx,config,req(tokenA),getConnection);
 assert.deepEqual(accesses,[true,true,false]);assert.equal(result.db,env.DANINI_DB);assert.equal(result.pool,stage.pool);
 assert.equal(writes[0][1][0],b);assert.ok(writes.every(x=>x[0].includes('academy_users')));
 assert.ok(writes.every(x=>!x[1].includes(a)&&!x[1].includes(other)));
 const collision={...stage,pool:{async execute(sql){return sql.startsWith('SELECT')?[[{email_hash:'not_synthetic'}]]:[{}]}}};
 await assert.rejects(()=>qa.sandboxConnection(ctx,config,req(tokenA),async p=>p?{db:env.DANINI_DB}:collision),e=>e.code==='commerce_qa_not_found');
});
