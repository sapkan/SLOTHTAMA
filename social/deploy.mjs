import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const name=process.env.TARGET;
if(!['slothy-friends-test','slothy-friends'].includes(name)||process.env.CLOUDFLARE_ACCOUNT_ID!=='7fe9124ee4bceddeec29c2f5af3a6a88')throw Error('Check deployment account and target');
function run(...args){return execFileSync('node_modules/.bin/wrangler',args,{encoding:'utf8',stdio:['ignore','pipe','inherit']})}
const list=()=>JSON.parse(run('d1','list','--json')).find(row=>row.name===name);
if(!list())console.log(run('d1','create',name));
const config='social/wrangler.json';
writeFileSync(config,JSON.stringify({name,main:'worker.mjs',compatibility_date:'2026-05-01',workers_dev:true,d1_databases:[{binding:'DB',database_name:name,database_id:list().uuid}]}));
console.log(run('d1','execute',name,'--config',config,'--remote','--file','social/schema.sql','--yes'));
console.log(run('deploy','--config',config));
