'use strict';

function createStagingHealth({enabled=false,configured=()=>false}={}){
 return function check(){
  if(!enabled)return {ok:false,mode:'visual-preview',staging:'disabled'};
  const ok=configured();
  return {ok,mode:'functional-frontend',staging:ok?'configured':'unavailable'};
 };
}
module.exports={createStagingHealth};
