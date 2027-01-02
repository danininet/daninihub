'use strict';
const {spawnSync, execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {AUTO_RELEASE_DIR} = require('../hostinger-autodanini-de.cjs');
const mode = process.argv[2] ?? (process.env.DANINI_HOSTINGER_RELEASE === 'true' ? 'release' : 'preview');
const preview = mode === 'preview';
if (!['preview', 'production', 'release'].includes(mode)) throw new Error('Invalid Hostinger build mode');
const env = {...process.env, DANINI_HOSTINGER_PREVIEW: preview ? 'true' : 'false'};
const build=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['run','build:platform'],{env,stdio:'inherit'});
if(build.status!==0)process.exit(build.status||1);
// Hostinger static previews serve .mjs as text/plain; browsers reject module imports.
// Serve the existing single source under a JavaScript MIME-compatible asset name.
fs.copyFileSync(path.join('dist','js','academy-builder-pro.mjs'),path.join('dist','js','academy-builder-pro-browser.js'));
// The live Worker serves these legacy brand pages outside the shared static bundle.
for (const page of ['danini.html', 'danini-sr.html']) {
  fs.copyFileSync(path.join('autodanini-auto-dist', page), path.join('dist', page));
}
if(preview){
  const prepare=spawnSync(process.execPath,['scripts/prepare-hostinger-static-preview.cjs'],{env,stdio:'inherit'});
  if(prepare.status!==0)process.exit(prepare.status||1);
}
// Build the tested, isolated AutoDanini.de candidate outside the repository first.
const autoTemp = fs.mkdtempSync(path.join(os.tmpdir(), 'autodanini-de-hostinger-'));
try {
  const release = path.join(autoTemp, 'release');
  const autoBuild = spawnSync(process.execPath, ['docs/launch/autodanini-de/build.cjs', release, '--release-candidate'], {env, stdio:'inherit'});
  if (autoBuild.status !== 0) throw new Error('AutoDanini.de candidate build failed');
  const autoTest = spawnSync(process.execPath, ['docs/launch/autodanini-de/test-static.cjs', release, '--release-candidate'], {env, stdio:'inherit'});
  if (autoTest.status !== 0) throw new Error('AutoDanini.de static validation failed');
  fs.cpSync(release, path.join('dist', AUTO_RELEASE_DIR), {recursive:true, force:false, errorOnExist:true});
} finally {
  fs.rmSync(autoTemp, {recursive:true, force:true});
}
// Compile the shared TypeScript Gmail module for the native Node runtime.
require('esbuild').buildSync({entryPoints:['src/api/gmail-intake.ts'],outfile:'hostinger-gmail-core.cjs',platform:'node',target:'node22',format:'cjs',bundle:true});
// Compile the existing shared request handler for native B2B routes.
require('esbuild').buildSync({entryPoints:['src/request-handler.ts'],outfile:'hostinger-b2b-core.cjs',platform:'node',target:'node22',format:'cjs',bundle:true});
let revision='unknown';
try{revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{}
fs.mkdirSync('dist/_danini',{recursive:true});
fs.writeFileSync('dist/_danini/build.json',JSON.stringify({schema:1,mode:preview?'preview':'production',revision,builtAt:new Date().toISOString(),node:process.versions.node})+'\n');
fs.mkdirSync(path.join('dist', AUTO_RELEASE_DIR, '_danini'), {recursive:true});
fs.copyFileSync('dist/_danini/build.json', path.join('dist', AUTO_RELEASE_DIR, '_danini/build.json'));
// A production artifact must not carry a preview banner or a preview CSP.
function audit(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const file=path.join(dir,entry.name);
  if(entry.isDirectory())audit(file);
  else if(entry.name.endsWith('.html')){
    const html=fs.readFileSync(file,'utf8');
    if(!preview && /data-hostinger-preview|data-hostinger-preview-csp/.test(html))throw new Error('Preview marker in production artifact: '+file);
  }
}}
audit('dist');
console.log('Hostinger '+(preview?'preview':'production')+' artifact validated: '+revision);
if (mode === 'release') require('./package-hostinger-release.cjs');
