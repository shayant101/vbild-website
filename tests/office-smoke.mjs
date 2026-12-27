// End-to-end check of the office API against a running server with a real database.
// Local only: it signs its own session with ADMIN_SESSION_SECRET, so it cannot run against production.
//   ADMIN_SESSION_SECRET=... BASE=http://localhost:3000 node tests/office-smoke.mjs
import { SignJWT } from 'jose'
import assert from 'node:assert/strict'

const BASE = process.env.BASE || 'http://localhost:3000'
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error('This test only runs against localhost.')
const key = new TextEncoder().encode(process.env.ADMIN_SESSION_SECRET)
const sign = (role) => new SignJWT({ sub: 'm_test', email: `${role}@test.local`, name: 'Test', role }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)
const cookie = { admin: `vbild_admin=${await sign('admin')}`, member: `vbild_admin=${await sign('member')}` }
let n = 0
const ok = (name) => { n++; console.log('  ok', name) }
const get = (office, who = 'admin') => fetch(`${BASE}/api/admin/office?office=${office}`, { headers: who ? { cookie: cookie[who] } : {} })
const post = (body, who = 'admin') => fetch(`${BASE}/api/admin/office`, { method: 'POST', headers: { 'content-type': 'application/json', ...(who ? { cookie: cookie[who] } : {}) }, body: typeof body === 'string' ? body : JSON.stringify(body) })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(office, pred, label, max = 90) {
  for (let i = 0; i < max; i++) { const s = await (await get(office)).json(); if (pred(s)) return s; await sleep(1000) }
  throw new Error('timed out waiting for: ' + label)
}
const tag = Date.now().toString(36)

// auth
assert.equal((await get('odyssey-vr', null)).status, 401); ok('GET without a session is 401')
assert.equal((await post({ action: 'mission', officeId: 'odyssey-vr', goal: 'Should not work' }, null)).status, 401); ok('POST without a session is 401')
assert.equal((await fetch(`${BASE}/api/admin/office?office=odyssey-vr`, { headers: { cookie: 'vbild_admin=not.a.token' } })).status, 401); ok('forged cookie is 401')
const page = await fetch(`${BASE}/admin/office`, { redirect: 'manual' }); assert.equal(page.status, 307); assert.match(page.headers.get('location'), /\/admin\/login/); ok('page redirects to login when signed out')

// bad input: 400s, never 500s
assert.equal((await get('nope')).status, 400); ok('unknown office is 400')
for (const [b, label] of [['{bad json', 'malformed JSON'], [{ action: 'mission', officeId: 'odyssey-vr', goal: 'x' }, 'short goal'], [{ action: 'mission', officeId: 'odyssey-vr', goal: 'y'.repeat(999) }, 'huge goal'], [{ action: 'mission', officeId: 'odyssey-vr', goal: ['a'] }, 'non-text goal'],
  [{ action: 'mission', officeId: 'odyssey-vr', goal: 'A valid goal', agentId: 'podi-web' }, 'agent from another office'], [{ action: 'approve', officeId: 'odyssey-vr', taskId: "1' or '1'='1" }, 'malformed task id'], [{ action: 'cancel', officeId: 'odyssey-vr', missionId: 123 }, 'malformed mission id'], [{ action: 'explode', officeId: 'odyssey-vr' }, 'unknown action'], [{ action: 'mission', goal: 'No office given' }, 'missing office']]) {
  const r = await post(b); assert.equal(r.status, 400, label); assert.ok((await r.json()).error, label); ok(`${label} is 400`)
}

// a campaign runs through the team and stops for a human
const goal = `Plan a birthday-party promo ${tag}`
let r = await post({ action: 'mission', officeId: 'odyssey-vr', goal }); assert.equal(r.status, 200)
let j = await r.json(); const mid = j.missionId; assert.match(mid, /^mi_/); assert.equal(j.snapshot.storage, 'db'); ok('mission created and stored in the database')
assert.equal((await post({ action: 'mission', officeId: 'odyssey-vr', goal: goal.toUpperCase() })).status, 409); ok('same mission twice is refused')
let s = await until('odyssey-vr', (x) => x.tasks.some((t) => t.missionId === mid && t.status === 'approval'), 'launch pack in approval')
const mine = s.tasks.filter((t) => t.missionId === mid); const launch = mine.find((t) => t.status === 'approval')
assert.equal(mine.length, 5); assert.equal(launch.risk, 'amber'); assert.ok(mine.filter((t) => t.id !== launch.id).every((t) => t.status === 'done')); ok('four green steps finished, the amber one waits')
assert.ok(s.events.some((e) => e.kind === 'handoff' && e.missionId === mid)); assert.ok(launch.output.includes('PLAYBOOK BRIEF')); ok('handoffs logged and a packet handed in')
assert.equal(s.mode, 'rehearsal'); ok('reports rehearsal mode with no model key')
assert.equal((await post({ action: 'sendback', officeId: 'odyssey-vr', taskId: launch.id, note: '' })).status, 400); ok('send back without a note is 400')
assert.equal((await post({ action: 'approve', officeId: 'podi-dosa', taskId: launch.id })).status, 409); ok('another office cannot approve it')
assert.equal((await post({ action: 'sendback', officeId: 'odyssey-vr', taskId: launch.id, note: 'Make it <b>shorter</b>' })).status, 200)
s = await until('odyssey-vr', (x) => x.tasks.some((t) => t.id === launch.id && t.status === 'approval' && t.revisions === 1), 'reworked and back in approval'); ok('sent back, reworked, returned')
const both = await Promise.all([post({ action: 'approve', officeId: 'odyssey-vr', taskId: launch.id }), post({ action: 'approve', officeId: 'odyssey-vr', taskId: launch.id })])
assert.deepEqual(both.map((x) => x.status).sort(), [200, 409]); ok('two people approving at once: one wins, one is told it is settled')
s = await until('odyssey-vr', (x) => x.missions.find((m) => m.id === mid)?.status === 'done', 'mission done', 10)
assert.equal(s.events.filter((e) => e.kind === 'done' && e.missionId === mid).length, 1); ok('mission closed exactly once')

// money: red needs an admin
r = await post({ action: 'mission', officeId: 'odyssey-vr', goal: `Reconcile the settlement ${tag}` }); const mid2 = (await r.json()).missionId
s = await until('odyssey-vr', (x) => x.tasks.some((t) => t.missionId === mid2 && t.status === 'approval'), 'red step in approval')
const red = s.tasks.find((t) => t.missionId === mid2 && t.status === 'approval'); assert.equal(red.risk, 'red')
assert.equal((await post({ action: 'approve', officeId: 'odyssey-vr', taskId: red.id }, 'member')).status, 403); assert.equal((await get('odyssey-vr', 'member')).status, 403); ok('a team member who is not the owner is refused (403)')
assert.equal((await post({ action: 'cancel', officeId: 'odyssey-vr', missionId: mid2 }, 'admin')).status, 200); ok('mission stopped')
assert.equal((await post({ action: 'approve', officeId: 'odyssey-vr', taskId: red.id })).status, 409); ok('a stopped mission cannot be approved')

// direct task + many polls at once do not double-move anything
r = await post({ action: 'mission', officeId: 'podi-dosa', goal: `List the top complaints ${tag}`, agentId: 'podi-reviews' }); const mid3 = (await r.json()).missionId
for (let i = 0; i < 25; i++) { await Promise.all([get('podi-dosa'), get('podi-dosa'), get('podi-dosa'), get('podi-dosa')]); await sleep(700); }
s = await (await get('podi-dosa')).json()
const ev = s.events.filter((e) => e.missionId === mid3)
assert.equal(s.missions.find((m) => m.id === mid3).status, 'done'); assert.equal(ev.filter((e) => e.kind === 'review').length, 1); assert.equal(ev.filter((e) => e.kind === 'done').length, 1); ok('100 overlapping polls: each step moved once')
assert.ok(s.agents['podi-reviews'].xp >= 10 && s.stats.missionsDone >= 1); ok('scores come from finished work')

// ── front desk ──
const desk = (body, who = 'admin') => fetch(`${BASE}/api/admin/office/desk`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(who ? { cookie: cookie[who] } : {}) }, body: body ? JSON.stringify(body) : undefined })
assert.equal((await desk(null, null)).status, 401); assert.equal((await desk(null, 'member')).status, 403); assert.equal((await desk({ action: 'key', label: 'x1' }, 'member')).status, 403); ok('front desk is owner-only')
assert.equal((await fetch(`${BASE}/api/office/inbound/${'a'.repeat(32)}`, { method: 'POST', body: 'From=1&Body=x', headers: { 'content-type': 'application/x-www-form-urlencoded' } })).status, 404); ok('unknown inbound address is 404')
assert.equal((await fetch(`${BASE}/api/office/inbound/short`, { method: 'POST', body: '{}' })).status, 404); ok('malformed inbound address is 404')
r = await desk({ action: 'key', label: `Test line ${tag}` }); j = await r.json(); const secret = j.secret; const lineId = j.desk.keys[0].id
assert.match(secret, /^[A-Za-z0-9_-]{32}$/); assert.ok(!JSON.stringify(j.desk).includes(secret)); ok('line created; the secret is returned once and never listed')
const phone = '+1949' + String(Date.now()).slice(-7)
const inbound = (body, type = 'application/x-www-form-urlencoded') => fetch(`${BASE}/api/office/inbound/${secret}`, { method: 'POST', headers: { 'content-type': type }, body })
r = await inbound(new URLSearchParams({ From: phone, Body: `The booking page shows the wrong price ${tag}`, MessageSid: `SM${tag}a` }).toString())
assert.equal(r.status, 200); assert.match(await r.text(), /<Response>/); ok('text message accepted with an empty provider reply (nothing is sent back)')
j = await (await desk()).json(); let msg = j.inbox.find((m) => m.body.includes(tag))
assert.equal(msg.status, 'new'); assert.equal(msg.officeId, undefined); ok('unknown sender is held, nothing started')
assert.equal((await desk({ action: 'route', id: msg.id })).status, 400); ok('cannot route before the sender is linked to a client')
assert.equal((await desk({ action: 'link', id: msg.id, officeId: 'odyssey-vr', name: `Sam ${tag}` })).status, 200)
r = await desk({ action: 'route', id: msg.id, agentId: 'ody-web' }); assert.equal(r.status, 200); j = await r.json(); msg = j.desk.inbox.find((m) => m.id === msg.id)
assert.equal(msg.status, 'routed'); assert.equal(msg.routedTo, 'ody-web'); assert.match(msg.missionId, /^mi_/); ok('linked, then routed to the chosen agent')
assert.equal((await desk({ action: 'route', id: msg.id, agentId: 'ody-web' })).status, 409); ok('routing twice is refused')
s = await (await get('odyssey-vr')).json(); const tk = s.tasks.find((t) => t.missionId === msg.missionId)
assert.equal(tk.agentId, 'ody-web'); assert.ok(s.events.some((e) => e.from === 'intake' && e.to === 'ody-web')); ok('the agent has the task and the handoff is in the chatter')
await post({ action: 'cancel', officeId: 'odyssey-vr', missionId: msg.missionId })
r = await inbound(JSON.stringify({ from: phone, body: `Please send me a report on last week ${tag}`, id: `j${tag}` }), 'application/json'); j = await r.json()
assert.equal(j.status, 'routed'); ok('known sender: routed on arrival with no human step')
r = await inbound(JSON.stringify({ from: phone, body: `Please send me a report on last week ${tag}`, id: `j${tag}` }), 'application/json'); assert.equal((await r.json()).duplicate, true); ok('the same message delivered twice is stored once')
s = await (await get('odyssey-vr')).json(); await post({ action: 'cancel', officeId: 'odyssey-vr', missionId: s.missions.find((m) => m.status === 'active' && m.goal.includes(tag))?.id })
assert.equal((await inbound('{"from":"x@y.co","body":""}', 'application/json')).status, 400); assert.equal((await inbound('not json', 'application/json')).status, 400); assert.equal((await inbound(JSON.stringify({ from: 'x@y.co', body: 'z'.repeat(5000) }), 'application/json')).status, 413); ok('empty, malformed and oversized messages are refused')
assert.equal((await desk({ action: 'unkey', id: lineId })).status, 200); assert.equal((await inbound(JSON.stringify({ from: phone, body: 'after turn-off' }), 'application/json')).status, 404); ok('a line that is turned off stops accepting messages')
j = await (await desk()).json(); const ct = j.contacts.find((c) => c.name === `Sam ${tag}`); assert.equal((await desk({ action: 'uncontact', id: ct.id })).status, 200); ok('contact removed')
assert.equal((await desk({ action: 'auto', on: false })).status, 200); assert.equal((await (await desk()).json()).autoRoute, false); await desk({ action: 'auto', on: true }); ok('auto-routing can be switched off and on')
console.log(`\n${n} checks passed against ${BASE}`)
