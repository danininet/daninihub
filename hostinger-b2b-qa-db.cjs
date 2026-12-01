'use strict';

const {ALLOWED,QA_ALLOWED}=require('./hostinger-b2b-d1.cjs');
const {AsyncLocalStorage}=require('node:async_hooks');
const {PRODUCTION_SQL}=require('./hostinger-b2b-qa-workflow.cjs');
const ID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const OBJECT_KEY=new RegExp('^cases/'+ID+'/(?:intake|draft|revision-'+ID+')\\.json$');
const RATE="INSERT INTO rate_buckets VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count";
const TABLES={
 cases:"id CHAR(36) PRIMARY KEY, tenant_id VARCHAR(16) NOT NULL, reference VARCHAR(48) NOT NULL UNIQUE, request_key CHAR(64) NOT NULL UNIQUE, payload_hash CHAR(64) NOT NULL, status VARCHAR(32) NOT NULL, vertical VARCHAR(32) NOT NULL, language CHAR(2) NOT NULL, country CHAR(2) NOT NULL, created_at BIGINT NOT NULL, expires_at BIGINT NOT NULL, draft_hash CHAR(64), review_deadline BIGINT, approved_hash CHAR(64), decision_id CHAR(36), decision_at BIGINT, delivery_status VARCHAR(32) NOT NULL DEFAULT 'not_sent', workflow_started INTEGER NOT NULL DEFAULT 0, INDEX tenant_time(tenant_id,created_at), INDEX recovery_status(status,delivery_status,created_at), INDEX review_expiry(status,review_deadline)",
 case_files:"id CHAR(36) PRIMARY KEY, case_id CHAR(36) NOT NULL, object_key VARCHAR(128) NOT NULL UNIQUE, kind VARCHAR(32) NOT NULL, sha256 CHAR(64) NOT NULL, created_at BIGINT NOT NULL",
 audit_logs:"id CHAR(36) PRIMARY KEY, case_id CHAR(36) NOT NULL, action VARCHAR(48) NOT NULL, actor VARCHAR(254) NOT NULL, created_at BIGINT NOT NULL, INDEX case_time(case_id,created_at)",
 workflow_events:"id VARCHAR(96) PRIMARY KEY, case_id CHAR(36) NOT NULL, type VARCHAR(48) NOT NULL, state VARCHAR(16) NOT NULL, created_at BIGINT NOT NULL",
 rate_buckets:"`key` CHAR(64) PRIMARY KEY, count INTEGER NOT NULL, expires_at BIGINT NOT NULL",
 auth_nonces:"nonce VARCHAR(80) PRIMARY KEY, expires_at BIGINT NOT NULL",
 mail_outbox:"id VARCHAR(64) PRIMARY KEY, case_id CHAR(36) NOT NULL, state VARCHAR(32) NOT NULL, provider_id VARCHAR(128), created_at BIGINT NOT NULL, INDEX case_time(case_id,created_at)",
 objects:"object_key VARCHAR(128) PRIMARY KEY, body MEDIUMTEXT NOT NULL"
};
const identifier=/\b(INTO|FROM|UPDATE) (cases|case_files|audit_logs|workflow_events|rate_buckets|auth_nonces|mail_outbox)\b/g;

function createStorage(pool,production=false){
 const PREFIX=production?'danini_b2b_prod_':'danini_b2b_qa_';
 const transactions=new AsyncLocalStorage();
 let initialized;
 function initialize(){
  initialized??=(async()=>{
   for(const [table,definition] of Object.entries(TABLES)){
    await pool.execute('CREATE TABLE IF NOT EXISTS '+PREFIX+table+' ('+definition+') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin');
   }
  })().catch(error=>{initialized=undefined;throw error;});
  return initialized;
 }
 const bindings=new WeakMap();
 async function transaction(work){
  const active=transactions.getStore();
  if(active)return work(active);
  const connection=await pool.getConnection();
  let reusable=true;
  try{
   await connection.beginTransaction();
   const result=await transactions.run(connection,()=>work(connection));
   await connection.commit();
   return result;
  }catch(error){
   try{await connection.rollback();}catch{reusable=false;}
   throw error;
  }finally{if(reusable)connection.release();else connection.destroy();}
 }
 async function execute(connection,{sql,params}){
  const [result]=await connection.execute(sql,params);
  return {results:Array.isArray(result)?result:[],meta:{changes:result.affectedRows||0}};
 }
 const db={
  prepare(source){
   const query=String(source).replace(/\s+/g,' ').trim();
   if(!ALLOWED.has(query)&&!(QA_ALLOWED.has(query)&&(!production||!query.includes("'qa_suppressed'")))&&!(production&&PRODUCTION_SQL.has(query)))throw Error('b2b_sql_not_allowed');
   const sql=query.replace(identifier,'$1 '+PREFIX+'$2').replace(/^INSERT OR IGNORE /,'INSERT IGNORE ');
   return {bind(...params){
    if(params.length!==(query.match(/\?/g)||[]).length)throw Error('invalid_b2b_parameters');
    const item={sql,params};
    async function run(){
     await initialize();
     if(query!==RATE)return execute(transactions.getStore()||pool,item);
     return transaction(async connection=>{
      await connection.execute('INSERT INTO '+PREFIX+'rate_buckets VALUES (?,1,?) ON DUPLICATE KEY UPDATE count=count+1',params);
      return execute(connection,{sql:'SELECT count FROM '+PREFIX+'rate_buckets WHERE `key`=?',params:[params[0]]});
     });
    }
    const bound={run,all:run,async first(){return (await run()).results[0]??null;}};
    bindings.set(bound,item);
    return bound;
   }};
  },
  async batch(statements){
   const items=statements.map(statement=>bindings.get(statement));
   if(items.some(item=>!item||item.sql.includes(' RETURNING ')))throw Error('invalid_b2b_batch');
   await initialize();
   return transaction(async connection=>{
    const results=[];
    for(const item of items)results.push(await execute(connection,item));
    return results;
   });
  }
 };
 const documents={
  async get(key){
   if(!OBJECT_KEY.test(key))throw Error('b2b_object_key_not_allowed');
   await initialize();
   const [rows]=await (transactions.getStore()||pool).execute('SELECT body FROM '+PREFIX+'objects WHERE object_key=?',[key]);
   if(!rows.length)return null;
   const {body}=rows[0];
   return {async text(){return body;},async json(){return JSON.parse(body);}};
  },
  async put(key,body){
   if(!OBJECT_KEY.test(key))throw Error('b2b_object_key_not_allowed');
   if(typeof body!=='string'||Buffer.byteLength(body)>256*1024)throw Error('b2b_invalid_object');
   JSON.parse(body);
   await initialize();
   await (transactions.getStore()||pool).execute('INSERT INTO '+PREFIX+'objects (object_key,body) VALUES (?,?) ON DUPLICATE KEY UPDATE body=VALUES(body)',[key,body]);
  }
 };
 return {db,documents,async atomic(work){await initialize();return transaction(work);}};
}
module.exports={createStorage,createQaStorage:pool=>createStorage(pool)};
