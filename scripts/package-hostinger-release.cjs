'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {buildSync} = require('esbuild');

const output = 'hostinger-release';
const excluded = new Set(['admin.html', 'auto/admin.html', 'nalog.html', 'auto/nalog.html', 'operator']);
fs.rmSync(output, {recursive: true, force: true});
fs.cpSync('dist', output, {
  recursive: true,
  filter(source) {
    const relative=path.relative('dist',source).split(path.sep).join('/');
    if(relative==='operator'||relative==='operator/sandbox-checkout'||relative==='operator/sandbox-checkout/index.html')return true;
    if(relative.startsWith('operator/'))return false;
    return !excluded.has(relative);
  },
});
// Only the approved Serbian/German PDF font assets enter the private
// release directory; hostinger-preview denies /private/ on every host.
const autoCheckAssets = path.join(output, 'private', 'autocheck-assets');
fs.mkdirSync(autoCheckAssets, { recursive: true });
for (const name of ['DejaVuSans.ttf','DejaVuSans-Bold.ttf','LICENSE-DejaVu.txt']) {
  fs.copyFileSync(path.join('private','autocheck-assets',name), path.join(autoCheckAssets,name));
}
buildSync({
  entryPoints: ['hostinger-preview.cjs'],
  outfile: path.join(output, 'hostinger-preview.cjs'),
  platform: 'node',
  target: 'node22',
  bundle: true,
});

// Private CLI entry point uses the same compiled Gmail core as the web runtime.
buildSync({
  entryPoints: ['hostinger-gmail-job.cjs'],
  outfile: path.join(output, 'hostinger-gmail-job.cjs'),
  platform: 'node',
  target: 'node22',
  bundle: true,
});

// Private B2B check runs against staging MySQL with the public gate off.
buildSync({
  entryPoints: ['scripts/check-hostinger-b2b-qa.cjs'],
  outfile: path.join(output, 'hostinger-b2b-qa-check.cjs'),
  platform: 'node',
  target: 'node22',
  bundle: true,
});

// Hostinger Cron runs recovery locally with the same production environment.
buildSync({
  entryPoints: ['hostinger-b2b-recovery.cjs'],
  outfile: path.join(output, 'hostinger-b2b-recovery.cjs'),
  platform: 'node',
  target: 'node22',
  bundle: true,
});

// Private budget observation job, disabled by default; never sends email.
buildSync({entryPoints:['hostinger-budget-job.cjs'],outfile:path.join(output,'hostinger-budget-job.cjs'),platform:'node',target:'node22',bundle:true});

// Private scheduled wakeup of an existing Paperclip-assigned task; disabled by default.
buildSync({entryPoints:['hostinger-paperclip-job.cjs'],outfile:path.join(output,'hostinger-paperclip-job.cjs'),platform:'node',target:'node22',bundle:true});
