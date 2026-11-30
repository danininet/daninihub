'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createStagingHealth}=require('../hostinger-staging-health.cjs');

test('staging health is disabled by default and reports local configuration only',()=>{
 const disabled=createStagingHealth({configured:()=>assert.fail('disabled')});
 assert.deepEqual(disabled(),{ok:false,mode:'visual-preview',staging:'disabled'});
 assert.deepEqual(createStagingHealth({enabled:true})(),{ok:false,mode:'functional-frontend',staging:'unavailable'});
 assert.deepEqual(createStagingHealth({enabled:true,configured:()=>true})(),{ok:true,mode:'functional-frontend',staging:'configured'});
});
