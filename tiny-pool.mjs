// LEARNING TOY. Not Horizen code. No real tokens, no blockchain, no zero-knowledge proof.
// The checker in step 5 sees your secrets. A real pool must never see them.
// Run: node tiny-pool.mjs   (no packages to install)
import { createHash, randomBytes } from 'node:crypto';

const hash = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const random = () => randomBytes(32).toString('hex');
const short = (h) => h.slice(0, 10) + '...';

// STEP 1: a note is a private record of who owns how much
const newKey = () => { const secret = random(); return { secret, owner: hash('owner', secret) }; };
const newNote = (amount, owner) => ({ amount, owner, salt: random() });

// STEP 2: a commitment locks the note without showing the owner
const lockOf = (note) => hash('lock', note.owner, note.salt);
const commit = (amount, lock) => hash('note', amount, lock);

// STEP 3: a Merkle tree turns every commitment into one fingerprint, the root
const DEPTH = 3; // room for 8 notes
const EMPTY = hash('empty');
function layers(leaves) {
  let row = Array.from({ length: 2 ** DEPTH }, (_, i) => leaves[i] ?? EMPTY);
  const all = [row];
  while (row.length > 1) {
    row = row.filter((_, i) => i % 2 === 0).map((left, i) => hash('pair', left, row[2 * i + 1]));
    all.push(row);
  }
  return all;
}
const rootOf = (leaves) => layers(leaves)[DEPTH][0];
const pathOf = (leaves, index) => layers(leaves).slice(0, DEPTH).map((row, d) => row[(index >> d) ^ 1]);
const climb = (leaf, index, path) =>
  path.reduce((h, sibling, d) => ((index >> d) & 1 ? hash('pair', sibling, h) : hash('pair', h, sibling)), leaf);

// STEP 4: a nullifier is a one-time tag. same note, same tag, every time
const nullifierOf = (secret, commitment) => hash('nullifier', secret, commitment);

// STEP 5: the pool takes deposits and checks withdrawals
class Pool {
  constructor({ checkNullifiers = true } = {}) {
    this.leaves = []; this.used = new Set(); this.balance = 0; this.checkNullifiers = checkNullifiers;
  }
  deposit(amount, lock) {
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('bad amount');
    if (this.leaves.length === 2 ** DEPTH) throw new Error('pool is full');
    this.leaves.push(commit(amount, lock)); // the pool adds the amount itself, so you cannot lie about it
    this.balance += amount;
    return this.leaves.length - 1;
  }
  withdraw({ note, secret, index, path }) {
    if (hash('owner', secret) !== note.owner) throw new Error('not your note');
    if (path.length !== DEPTH || !Number.isInteger(index) || index < 0 || index >= 2 ** DEPTH) throw new Error('bad path');
    const commitment = commit(note.amount, lockOf(note));
    if (climb(commitment, index, path) !== rootOf(this.leaves)) throw new Error('note is not in the pool');
    const tag = nullifierOf(secret, commitment);
    if (this.checkNullifiers && this.used.has(tag)) throw new Error('note already spent');
    this.used.add(tag);
    this.balance -= note.amount;
    return note.amount;
  }
}
export { hash, newKey, newNote, lockOf, commit, rootOf, pathOf, climb, nullifierOf, Pool, DEPTH };

// ---------------------------------------------------------------- demo
if (process.argv[1] && import.meta.url.endsWith('/tiny-pool.mjs') && process.argv[1].endsWith('tiny-pool.mjs')) {
  const attempt = (label, fn) => { try { console.log(`  ${label}: paid ${fn()}`); } catch (e) { console.log(`  ${label}: blocked, ${e.message}`); } };
  const maya = newKey(), leo = newKey();

  console.log('LEARNING TOY: no real tokens, no zero-knowledge proof\n');
  console.log('1. note');
  const a = newNote(50, maya.owner), b = newNote(50, maya.owner), c = newNote(20, leo.owner);
  console.log(`  Maya keeps this private: amount ${a.amount}, owner ${short(a.owner)}, salt ${short(a.salt)}`);

  console.log('2. commitment');
  const bare = (note) => hash('lock', note.owner);
  console.log(`  without salt, Maya's two deposits: ${short(bare(a))} ${short(bare(b))} same? ${bare(a) === bare(b)}`);
  console.log(`  with salt, Maya's two deposits:    ${short(lockOf(a))} ${short(lockOf(b))} same? ${lockOf(a) === lockOf(b)}`);

  console.log('3. Merkle tree');
  const pool = new Pool();
  const [ia, , ic] = [a, b, c].map((n) => pool.deposit(n.amount, lockOf(n)));
  console.log(`  ${pool.leaves.length} notes, one root: ${short(rootOf(pool.leaves))}`);
  console.log(`  Maya proves her note is inside with ${pathOf(pool.leaves, ia).length} hashes`);

  console.log('4. nullifier');
  const weak = new Pool({ checkNullifiers: false });
  const iw = weak.deposit(a.amount, lockOf(a)); weak.deposit(c.amount + 30, lockOf(c));
  const again = { note: a, secret: maya.secret, index: iw, path: pathOf(weak.leaves, iw) };
  const paid = weak.withdraw(again) + weak.withdraw(again);
  console.log(`  without it: Maya put in ${a.amount}, took out ${paid}. pool left with ${weak.balance}, Leo's money is gone`);

  console.log('5. withdraw, then try to cheat');
  const good = { note: a, secret: maya.secret, index: ia, path: pathOf(pool.leaves, ia) };
  attempt('honest withdrawal', () => pool.withdraw(good));
  attempt('spend it again', () => pool.withdraw(good));
  attempt('change 20 to 2000', () => pool.withdraw({ note: { ...c, amount: 2000 }, secret: leo.secret, index: ic, path: pathOf(pool.leaves, ic) }));
  attempt('invent a note', () => { const f = newNote(50, maya.owner); return pool.withdraw({ ...good, note: f }); });
  attempt("steal Leo's note", () => pool.withdraw({ note: c, secret: maya.secret, index: ic, path: pathOf(pool.leaves, ic) }));
  console.log(`  pool balance: ${pool.balance}`);
}
