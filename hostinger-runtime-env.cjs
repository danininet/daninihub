'use strict';
const {resolve,join}=require('node:path');
// Platform-injected values always win. Restore the existing application file
// without logging values or changing the production/commerce approval gates.
function loadRuntimeEnv(root=__dirname){
 const files=new Set([join(resolve(root),'.env'),join(process.cwd(),'.env')]);
 for(const file of files){
  try{process.loadEnvFile(file);}catch(error){if(error.code!=='ENOENT')throw new Error('DANINI runtime environment could not be loaded');}
 }
}
module.exports={loadRuntimeEnv};
