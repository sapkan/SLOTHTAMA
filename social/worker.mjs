// Copyright (c) 2026 sapkan. All rights reserved.
const minute = 60000,
  day = 1440 * minute,
  alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const codeLength = 10;
const reply = (error, status = 400) => Response.json({ error }, { status });
const digest = async value =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), v =>
    v.toString(16).padStart(2, '0')
  ).join('');
function code() {
  const bytes = new Uint8Array(8);
  let s = '';
  const cutoff = 256 - (256 % alphabet.length);
  while (s.length < codeLength)
    for (const n of crypto.getRandomValues(bytes))
      if (n < cutoff && s.length < codeLength) s += alphabet[n % alphabet.length];
  return s;
}
function sameSecret(stored, presented) {
  if (typeof stored !== 'string' || typeof presented !== 'string' || stored.length !== presented.length)
    return false;
  let diff = 0;
  for (let i = 0; i < stored.length; i++) diff |= stored.charCodeAt(i) ^ presented.charCodeAt(i);
  return diff === 0;
}
export async function handle(req, { DB }, now = Date.now()) {
  if (req.method !== 'POST' || new URL(req.url).pathname !== '/friends') return reply('Unknown route', 404);
  if (req.headers.get('Origin')) return reply('Invalid request', 403);
  const key = req.headers.get('Authorization');
  if (!/^Bearer [a-f0-9]{64}$/.test(key)) return reply('Invalid credential', 401);
  if (Number(req.headers.get('content-length')) > 2048) return reply('Invalid request');
  const sql = (s, ...params) => DB.prepare(s).bind(...params);
  const ip = await digest(Math.floor(now / day) + ':' + (req.headers.get('CF-Connecting-IP') || 'unknown'));
  async function limited(id, max) {
    const row = await sql(
      'INSERT INTO limits VALUES(?,?,1) ON CONFLICT(id) DO UPDATE SET n=n+1 RETURNING n',
      id + ':' + Math.floor(now / day),
      now + day
    ).first();
    return row.n > max;
  }
  const secret = await digest(key);
  const raw = await req.text();
  if (raw.length > 2048) return reply('Too large');
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply('Invalid request');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply('Invalid request');
  const { op } = body;
  if (
    ![
      'sync',
      'restart',
      'off',
      'add',
      'accept',
      'decline',
      'remove',
      'block',
      'visit',
      'welcome',
      'later',
      'home',
    ].includes(op)
  )
    return reply('Unknown action');
  if (await limited(ip, 1500)) return reply('Daily limit reached', 429);
  let pet = await sql('SELECT code, secret FROM pets WHERE secret=?', secret).first();
  if (pet && !sameSecret(pet.secret, secret)) pet = null;
  if (!pet && op !== 'restart') return reply('Reconnect Friends first', 401);
  if (op === 'off') {
    if (pet)
      await DB.batch([
        sql('DELETE FROM pairs WHERE a=? OR b=?', pet.code, pet.code),
        sql('DELETE FROM blocks WHERE owner=? OR other=?', pet.code, pet.code),
        sql('DELETE FROM pets WHERE code=?', pet.code),
      ]);
    return Response.json({ off: true });
  }
  const name = String(body.name || '')
    .normalize('NFKC')
    .trim();
  if (
    !name ||
    name.length > 36 ||
    /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name) ||
    /(?:n[i1]gg(?:er|a)|f[a4]gg[o0]t|k[i1]ke|ch[i1]nk|tranny)/i.test(name.replace(/[^a-z0-9]/gi, ''))
  )
    return reply('Choose a different sloth name for Friends.');
  const outfit = {};
  for (const k of ['hat', 'outfit', 'layer', 'pants', 'eyes', 'scarf', 'shoes', 'aura', 'held', 'accessory']) {
    const v = body.equipped?.[k];
    if (typeof v === 'string' && /^[a-z0-9-]{1,48}$/.test(v)) outfit[k] = v;
  }
  const fur = String(body.fur || 'Natural');
  const dye = String(body.dye || 'Original');
  if (!/^[A-Za-z][A-Za-z0-9 -]{0,23}$/.test(fur) || !/^[A-Za-z][A-Za-z0-9 -]{0,23}$/.test(dye))
    return reply('Invalid request');
  const look = JSON.stringify({ equipped: outfit, fur, dye });
  if (JSON.stringify(body.equipped || {}).length > 512) return reply('Invalid request');
  if (!pet) {
    if (await limited('new' + ip, 12)) return reply('Try again tomorrow', 429);
    for (let n = 0; n < 10 && !pet; n++) {
      await sql('INSERT OR IGNORE INTO pets VALUES(?,?,?,?,?)', code(), secret, name, look, now).run();
      pet = await sql('SELECT code FROM pets WHERE secret=?', secret).first();
    }
    if (!pet) return reply('Try again later', 503);
  }
  const me = pet.code,
    other = String(body.code || '')
      .toUpperCase()
      .replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, '')
      .slice(0, 10),
    [a, b] = [me, other].sort();
  const mine = '(a=? OR b=?)',
    busy = "status IN ('active','ready')";
  const cleanup = [
    sql(
      "UPDATE pairs SET status='friends',actor=NULL,until=0,bond=bond+(day<>?),day=? WHERE " +
        mine +
        " AND status='active' AND until<=? AND (SELECT min(seen) FROM pets WHERE code IN (pairs.a,pairs.b))>=until-?",
      Math.floor(now / day),
      Math.floor(now / day),
      me,
      me,
      now,
      6 * minute
    ),
    sql(
      "UPDATE pairs SET status='friends',actor=NULL,until=0 WHERE " +
        mine +
        " AND status IN ('visit','active','ready') AND (until<=? OR (status='active' AND (SELECT min(seen) FROM pets WHERE code IN (pairs.a,pairs.b))<?))",
      me,
      me,
      now,
      now - 6 * minute
    ),
    sql('DELETE FROM pairs WHERE ' + mine + " AND status='pending' AND until<=?", me, me, now),
    sql('UPDATE pets SET seen=?,name=?,look=? WHERE code=?', now, name, look, me),
    sql('DELETE FROM limits WHERE until<=?', now),
  ];
  if (op === 'restart')
    cleanup.push(
      sql("UPDATE pairs SET status='friends',until=0,actor=NULL WHERE " + mine + ' AND ' + busy, me, me)
    );
  if (op === 'sync')
    cleanup.push(
      sql(
        "UPDATE pairs SET status='active',until=? WHERE actor=? AND status='ready' AND (SELECT min(seen) FROM pets WHERE code IN (pairs.a,pairs.b))>=?",
        now + 30 * minute,
        me,
        now - 6 * minute
      )
    );
  if (!['restart', 'sync'].includes(op)) {
    if (['add', 'visit'].includes(op) && ((await limited('ask' + me, 20)) || (await limited('ask' + ip, 60))))
      return reply('Request limit reached. Try tomorrow.', 429);
  }
  await DB.batch(cleanup);
  if (!['restart', 'sync'].includes(op)) {
    if (me === other || other.length !== codeLength || [...other].some(x => !alphabet.includes(x)))
      return reply('Check the ten characters.');
    if (a !== me && b !== me) return reply('Request unavailable.', 403);
    const change = (set, condition, ...args) =>
      sql('UPDATE pairs SET ' + set + ' WHERE a=? AND b=? AND ' + condition, a, b, ...args);
    const free = 'NOT EXISTS(SELECT 1 FROM pairs WHERE (a IN (?,?) OR b IN (?,?)) AND ' + busy + ')';
    const reset = "status='friends',actor=NULL,until=0";
    let q;
    switch (op) {
      case 'add':
        q = sql(
          "INSERT INTO pairs (a,b,status,actor,until) SELECT ?,?,'pending',?,? WHERE EXISTS(SELECT 1 FROM pets WHERE code=?) AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=? AND other=?) OR (owner=? AND other=?)) ON CONFLICT(a,b) DO UPDATE SET status='pending',actor=excluded.actor,until=excluded.until WHERE status='removed' AND until<=?",
          a,
          b,
          me,
          now + day,
          other,
          a,
          b,
          b,
          a,
          now
        );
        break;
      case 'accept':
        q = change(reset, "status='pending' AND actor=?", other);
        break;
      case 'decline':
        q = change("status='removed',until=?", "status='pending' AND actor=?", now + day, other);
        break;
      case 'remove':
      case 'block':
        q = change("status='removed',until=0,actor=NULL", "status<>'removed'");
        break;
      case 'visit':
        q = sql(
          "UPDATE pairs SET status='visit',actor=?,until=? WHERE a=? AND b=? AND status='friends' AND " +
            free,
          me,
          now + day,
          a,
          b,
          a,
          b,
          a,
          b
        );
        break;
      case 'welcome':
        q = sql(
          "UPDATE pairs SET status='ready' WHERE a=? AND b=? AND status='visit' AND actor=? AND " + free,
          a,
          b,
          other,
          a,
          b,
          a,
          b
        );
        break;
      case 'later':
        q = change(reset, "status='visit' AND actor=?", other);
        break;
      case 'home':
        q = change(reset, "status IN ('visit','ready','active')");
        break;
    }
    const [result] = await DB.batch(
      op === 'block' ? [q, sql('INSERT OR IGNORE INTO blocks VALUES(?,?)', me, other)] : [q]
    );
    if (!result.meta.changes) {
      if (['accept', 'decline'].includes(op)) return reply('Request unavailable.', 403);
      return reply('Request unavailable. Check the code or refresh Friends.', 409);
    }
  }
  const { results } = await sql(
    'SELECT code,name,look,seen,status,actor,until,bond FROM pairs JOIN pets ON code=CASE WHEN a=? THEN b ELSE a END WHERE ' +
      mine +
      " AND status<>'removed' ORDER BY name",
    me,
    me,
    me
  ).all();
  return Response.json({
    code: me,
    now,
    people: results.map(({ look, actor, seen, ...p }) => ({
      ...p,
      ...JSON.parse(look),
      sent: actor === me,
      online: seen >= now - 6 * minute,
    })),
  });
}
export default {
  async fetch(req, env) {
    try {
      return await handle(req, env);
    } catch {
      return reply('Friends unavailable', 503);
    }
  },
};
