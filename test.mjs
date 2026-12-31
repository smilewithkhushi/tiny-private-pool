// Checks that the web page uses the same rules as tiny-pool.mjs.  Run: node --test test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as original from './tiny-pool.mjs';
import './pool-web.js';
const web = globalThis.TinyPool;

test('the rules are copied word for word', () => {
  const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
  const a = read('./tiny-pool.mjs').match(/\/\/ STEP 1[\s\S]*?(?=^export )/m)[0];
  const b = read('./pool-web.js').match(/\/\/ RULES START\n([\s\S]*?)\/\/ RULES END/)[1];
  assert.equal(b, a);
});
test('hashes match Node, for every length from 0 to 300', () => {
  for (let n = 0; n <= 300; n++) for (const c of ['a', 'é', '🏊']) {
    const text = c.repeat(n);
    assert.equal(web.hash(text), createHash('sha256').update(JSON.stringify([text])).digest('hex'));
  }
});
test('both versions make the same pool and the same decisions', () => {
  const key = original.newKey(), notes = Array.from({ length: 8 }, (_, i) => original.newNote(i + 1, key.owner));
  const pools = [original, web].map((v) => { const p = new v.Pool(); notes.forEach((n) => p.deposit(n.amount, v.lockOf(n))); return p; });
  assert.deepEqual(pools[0].leaves, pools[1].leaves);
  assert.equal(original.rootOf(pools[0].leaves), web.rootOf(pools[1].leaves));
  [original, web].forEach((v, k) => notes.forEach((note, index) => {
    const request = { note, secret: key.secret, index, path: v.pathOf(pools[k].leaves, index) };
    assert.throws(() => pools[k].withdraw({ ...request, note: { ...note, amount: 5000 } }), /not in the pool/);
    assert.throws(() => pools[k].withdraw({ ...request, secret: v.newKey().secret }), /not your note/);
    assert.equal(pools[k].withdraw(request), note.amount);
    assert.throws(() => pools[k].withdraw(request), /already spent/);
  }));
  assert.deepEqual([...pools[0].used], [...pools[1].used]);
  assert.equal(pools[1].balance, 0);
});
