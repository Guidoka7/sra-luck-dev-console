import { spawnSync } from 'node:child_process';
const checks=[
 ['node',['scripts/validate.mjs']],
 ['node',['scripts/security-check.mjs']],
 ['node',['--test',
  'tests/integrations-readable-firebase.test.js',
  'tests/firebase-logo.test.js',
  'tests/firebase-credentials.test.js',
  'tests/integrations-compact-drawer.test.js',
  'tests/mobile-play-tracks-contract.test.js',
  'tests/mobile-cloud-controls.test.js',
  'tests/ecosystem-notifications-config.test.js',
  'tests/observability-integrations.test.js']]
];
for(const [bin,args] of checks){
 const r=spawnSync(bin,args,{stdio:'inherit'});
 if(r.status!==0)process.exit(r.status||1);
}
