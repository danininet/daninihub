'use strict';

const {createServices,createB2BContext}=require('./hostinger-b2b-runtime.cjs');
const {recoverProduction}=require('./hostinger-b2b-qa-workflow.cjs');

async function main(env){
 const production=createServices(env,true);
 try{
  const context=createB2BContext(env,'daninihub.com',{production,loadCore:()=>require('./hostinger-b2b-core.cjs')});
  if(!context)throw Error('b2b_recovery_disabled');
  const results=await recoverProduction(context);
  console.log(JSON.stringify({event:'b2b_recovery',...results}));
  if(results.failed)process.exitCode=1;
 }finally{await production?.close();}
}

require('./hostinger-runtime-env.cjs').loadRuntimeEnv(__dirname);
main(process.env).catch(()=>{
 console.error(JSON.stringify({event:'b2b_recovery',status:'unavailable'}));
 process.exitCode=1;
});
