// Private CLI using existing durable Core. Only isolated TEST MySQL credentials.
// Does not mount routes, start workers, send mail, make provider calls, or change billing.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDurableCoreTaskRunner} from '../core/danini-core-tasks.mjs';
export function isolatedOptions(env){
 if(env.DANINI_NATIVE_TEST_PILOT!=='true'||env.HOSTINGER_PUBLIC_DOMAIN_ENABLED==='true'||env.HOSTINGER_COMMERCE_LIVE_ENABLED==='true'||env.HOSTINGER_B2B_PUBLIC_ENABLED==='true')throw Error('isolated_test_required');
 const database=env.DANINI_TEST_DB_NAME,user=env.DANINI_TEST_DB_USER,host=env.DANINI_TEST_DB_HOST,password=env.DANINI_TEST_DB_PASSWORD;
 if(!/^[a-zA-Z0-9_]{1,48}_danini_test$/.test(database||'')||!user||!host||!password)throw Error('dedicated_test_database_required');
 if(env.DB_NAME===database||env.DB_USER===user||env.DATABASE_URL||env.MYSQL_URL)throw Error('production_database_configuration_present');
 return {database,user,host,password,port:Number(env.DANINI_TEST_DB_PORT||3306),connectionLimit:5,connectTimeout:5000};
}
export async function pilot(pool,expectedDatabase,runId){
 const [[id]]=await pool.query('SELECT DATABASE() AS db');assert.equal(id.db,expectedDatabase,'unexpected database');
 const durable=createDurableCoreTaskRunner(pool);
 const principal={subject:'isolated-test-fixture',role:'isolated-test-fixture',permissions:['core:tender:assess']};
 const task={task_id:'pilot-'+runId,correlation_id:'pilot-'+runId,task_type:'business.tender.assess',input:{answers:Array(5).fill('yes')}};
 const results=await Promise.all(Array.from({length:3},()=>durable(task,principal)));
 const successes=results.filter(r=>r.status==='success');assert.ok(successes.length<=1);
 for(const r of successes)assert.equal(r.result.usage.ai_calls,0);
 const duplicate=await durable(task,principal);assert.equal(duplicate.status,'duplicate');assert.equal(duplicate.previousStatus,'success');
 assert.ok(results.every(r=>['duplicate','busy','success'].includes(r.status)));
 assert.equal(durable(task,{...principal,permissions:[]}).status,'denied');
 return {status:'pass',scope:'isolated_test',runId,successes:successes.length,duplicates:results.filter(r=>r.status==='duplicate').length,parallelBusy:results.filter(r=>r.status==='busy').length,readback:duplicate.status,aiCalls:0,externalSends:0};
}
async function main(){
 const opts=isolatedOptions(process.env);const id=process.env.DANINI_TEST_PILOT_RUN_ID||randomUUID();
 if(!/^[a-zA-Z0-9_-]{1,60}$/.test(id))throw Error('invalid_run_id');
 const mysql=await import('mysql2/promise');const pool=mysql.createPool(opts);
 try{console.log(JSON.stringify(await pilot(pool,opts.database,id)));}finally{await pool.end();}
}
// Bundled private CLI; source import is used only by the safety test.
if(process.argv[1]?.endsWith('hostinger-native-test-pilot.mjs')||process.argv[1]?.endsWith('hostinger-native-test-pilot.cjs'))main().catch(()=>{console.error(JSON.stringify({status:'failed',error:'isolated_test_pilot_failed'}));process.exitCode=1;});
