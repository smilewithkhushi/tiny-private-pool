// LEARNING TOY. The same rules as tiny-pool.mjs, for the web page.
// Browsers have no built-in instant SHA-256, so the first part adds one.
// Everything between the two "RULES" lines is copied from tiny-pool.mjs. The test checks they match.
globalThis.TinyPool = (() => {
const K = [], H0 = [];
for (let n = 2; K.length < 64; n++) {
  let prime = true;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false;
  if (!prime) continue;
  const bits = (x) => ((x - Math.floor(x)) * 2 ** 32) | 0;
  if (H0.length < 8) H0.push(bits(Math.sqrt(n)));
  K.push(bits(Math.cbrt(n)));
}
const turn = (x, n) => (x >>> n) | (x << (32 - n));
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
function sha256(text) {
  const data = new TextEncoder().encode(text);
  const padded = new Uint8Array(Math.ceil((data.length + 9) / 64) * 64);
  padded.set(data); padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(data.length / 2 ** 29));
  view.setUint32(padded.length - 4, data.length << 3);
  const H = H0.slice(), W = new Int32Array(64);
  for (let at = 0; at < padded.length; at += 64) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) { W[i] = view.getInt32(at + i * 4); continue; }
      const x = W[i - 15], y = W[i - 2];
      W[i] = W[i - 16] + (turn(x, 7) ^ turn(x, 18) ^ (x >>> 3)) + W[i - 7] + (turn(y, 17) ^ turn(y, 19) ^ (y >>> 10));
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
      const t2 = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
const hash = (...parts) => sha256(JSON.stringify(parts));
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));

// RULES START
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
// RULES END
return { hash, newKey, newNote, lockOf, commit, rootOf, pathOf, climb, nullifierOf, Pool, DEPTH };
})();
