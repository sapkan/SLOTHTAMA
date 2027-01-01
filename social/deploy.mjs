import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const name = process.env.TARGET;
if (
  !['slothy-friends-test', 'slothy-friends'].includes(name) ||
  process.env.CLOUDFLARE_ACCOUNT_ID !== '7fe9124ee4bceddeec29c2f5af3a6a88'
)
  throw Error('Check deployment account and target');
function run(...args) {
  return execFileSync('node_modules/.bin/wrangler', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}
if (!process.env.CLOUDFLARE_API_TOKEN) throw Error('::error::Missing CLOUDFLARE_API_TOKEN');
const check = await fetch(
  'https://api.cloudflare.com/client/v4/accounts/' + process.env.CLOUDFLARE_ACCOUNT_ID + '/d1/database',
  { headers: { authorization: 'Bearer ' + process.env.CLOUDFLARE_API_TOKEN } }
);
if (!check.ok) {
  console.log(
    '::error::Cloudflare D1 list returned HTTP ' +
      check.status +
      '. Check account-scoped D1 Edit on the Actions token.'
  );
  process.exit(1);
}
process.on('uncaughtException', err => {
  console.log(
    '::error::Failed Friends service setup at ' + (err.cmd?.split(' ').slice(1, 3).join(' ') || err.name)
  );
  process.exit(1);
});
const list = () => JSON.parse(run('d1', 'list', '--json')).find(row => row.name === name);
if (!list()) console.log(run('d1', 'create', name));
const config = 'social/wrangler.json';
writeFileSync(
  config,
  JSON.stringify({
    name,
    main: 'worker.mjs',
    compatibility_date: '2026-05-01',
    workers_dev: true,
    d1_databases: [{ binding: 'DB', database_name: name, database_id: list().uuid }],
  })
);
console.log(
  run('d1', 'execute', name, '--config', config, '--remote', '--file', 'social/schema.sql', '--yes')
);
console.log(run('deploy', '--config', config));
