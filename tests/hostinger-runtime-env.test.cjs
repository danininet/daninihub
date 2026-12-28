'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,writeFileSync,rmSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {spawnSync}=require('node:child_process');
const loader=join(__dirname,'..','hostinger-runtime-env.cjs');
test('loads the restored application .env and preserves hosting-provided variables',()=>{
 const dir=mkdtempSync(join(tmpdir(),'danini-env-'));const cwd=join(dir,'cwd');mkdirSync(cwd);
 try{
  writeFileSync(join(dir,'.env'),'DANINI_TEST_OVERRIDE=file\nDANINI_TEST_PRIMARY=app\n');
  writeFileSync(join(cwd,'.env'),'DANINI_TEST_PRIMARY=cwd\nDANINI_TEST_FALLBACK=cwd\n');
  const child=spawnSync(process.execPath,['-e',`require(${JSON.stringify(loader)}).loadRuntimeEnv(${JSON.stringify(dir)});process.stdout.write(JSON.stringify([process.env.DANINI_TEST_OVERRIDE,process.env.DANINI_TEST_PRIMARY,process.env.DANINI_TEST_FALLBACK]))`],{cwd,env:{DANINI_TEST_OVERRIDE:'platform'},encoding:'utf8'});
  assert.equal(child.status,0,child.stderr);assert.deepEqual(JSON.parse(child.stdout),['platform','app','cwd']);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('missing optional .env does not prevent startup',()=>{
 const dir=mkdtempSync(join(tmpdir(),'danini-env-'));
 try{const child=spawnSync(process.execPath,['-e',`require(${JSON.stringify(loader)}).loadRuntimeEnv(${JSON.stringify(dir)});process.stdout.write('ok')`],{cwd:dir,env:{},encoding:'utf8'});assert.equal(child.status,0,child.stderr);assert.equal(child.stdout,'ok');}finally{rmSync(dir,{recursive:true,force:true});}
});
