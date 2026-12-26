'use strict';
// Private owner-only Stripe TEST transport on the existing public host.
// Never enables LIVE billing or changes the public Academy workspace.
const PUBLIC='https://daninihub.com';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
function sandboxHostPolicy(env,ctx,stagingOrigin){
 if(ctx?.production===false&&ctx.origin===stagingOrigin)return {};
 const owner=env.HOSTINGER_COMMERCE_QA_OWNER_ID,actor=env.HOSTINGER_COMMERCE_QA_ACTOR_ID;
 if(ctx?.production!==true||ctx.hostname!=='daninihub.com'||ctx.origin!==PUBLIC||env.HOSTINGER_COMMERCE_QA_ON_PUBLIC_HOST!=='true'||!UUID.test(owner||'')||!UUID.test(actor||'')||owner.toLowerCase()===actor.toLowerCase())return null;
 return {sandboxOrigin:PUBLIC,qaOwnerId:owner.toLowerCase(),qaActorId:actor.toLowerCase()};
}
function denial(){return Object.assign(Error('commerce_qa_not_found'),{code:'commerce_qa_not_found'});}
async function sandboxConnection(ctx,config,req,getConnection){
 if(!config.qaOwnerId)return getConnection(false);
 // A Stripe webhook is authorized by its TEST provider signature in the
 // product route. It never authenticates against the public customer DB.
 if(req.path.endsWith('/webhook'))return getConnection(false);
 const {db}=await getConnection(true);
 const {authenticate}=await import('./src/academy/auth.mjs');
 const headers=new Headers();
 const cookie=req.get('cookie');if(cookie)headers.set('cookie',cookie);
 let owner;
 try{owner=await authenticate(new Request(ctx.origin+req.path,{headers}),{...ctx.env,DANINI_DB:db});}
 catch(e){if([401,403,404].includes(e.status))throw denial();throw e;}
 if(owner.userId?.toLowerCase()!==config.qaOwnerId)throw denial();
 const isolated=await getConnection(false);
 // Only a dedicated synthetic ID in the existing sandbox namespace.
 // Never write a real customer's public ID, email or project into test data.
 await isolated.pool.execute('INSERT IGNORE INTO academy_users(id,email_hash,created_at) VALUES (?,NULL,?)',[config.qaActorId,Date.now()]);
 const [rows]=await isolated.pool.execute('SELECT email_hash FROM academy_users WHERE id=?',[config.qaActorId]);
 if(rows.length!==1||rows[0].email_hash!==null)throw denial();
 return {db,pool:isolated.pool};
}
module.exports={sandboxHostPolicy,sandboxConnection};
