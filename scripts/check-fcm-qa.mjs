import {spawnSync} from 'node:child_process';
const runs=[
 ['node',['scripts/validate.mjs']],
 ['node',['scripts/security-check.mjs']],
 ['node',['--test','tests/firebase-fcm-real-qa.test.js','tests/firebase-credentials.test.js',
 'tests/integrations-readable-firebase.test.js','tests/mobile-cloud-controls.test.js',
 'tests/mobile-release-operations.test.js','tests/observability-integrations.test.js']]
];
for(const [binary,args] of runs){const r=spawnSync(binary,args,{stdio:'inherit'});if(r.status!==0)process.exit(r.status||1);}
