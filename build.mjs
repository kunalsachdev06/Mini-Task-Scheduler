import {readFileSync,writeFileSync} from 'node:fs';
// Reuse the original Firebase client configuration on authenticated pages.
const login=readFileSync('frontend/login.html','utf8');
const config=login.match(/const firebaseConfig\s*=\s*(\{[^}]+\})/);
if (!config || !config[1].includes('mini-task-scheduler')) throw Error('Missing Firebase web configuration');
writeFileSync('frontend/firebase-web.js','export default '+config[1]+';\n');
import {mkdirSync,cpSync} from 'node:fs';
mkdirSync('public',{recursive:true});
for(const file of ['assets','index.html','about.html','login.html','register-enhanced.html','dashboard-enhanced.html','history.html','styles-enhanced.css','theme.js','session.js','firebase-web.js','test-utils.js','manifest.webmanifest','sw.js']) {
  cpSync('frontend/'+file,'public/'+file,{recursive:true});
}
