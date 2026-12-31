# tiny-private-pool

Build a toy private pool in 5 steps. Then try to rob it.

It's 100 lines of JavaScript. No wallet, no tokens, nothing to install except [Node.js](https://nodejs.org/en/download).

> **This is a learning toy. Never use it with real money.** It isn't private: the pool can see your note and your secret key. It has no blockchain and no zero-knowledge proof. It is not Horizen code.

## Play with it

**[Rob this pool in your browser](https://smilewithkhushi.github.io/tiny-private-pool/)**, or open `index.html` on your computer. Put Maya's and Leo's money in the pool, try the four cheats, then turn off the nullifier check and watch it drain.

## Run it in the terminal

```bash
git clone https://github.com/smilewithkhushi/tiny-private-pool.git
cd tiny-private-pool
node tiny-pool.mjs
```

The keys in the demo are random, made fresh on every run, and don't control anything.

## The 5 steps

| Step | What it does | What goes wrong without it |
|---|---|---|
| 1. Note | Records who owns how much | The pool has nothing to check |
| 2. Commitment | Locks the note behind a hash | Everyone can read your note, or you can change it later |
| 3. Merkle tree | Turns all the notes into one fingerprint | The pool can't quickly check that your note is inside |
| 4. Nullifier | Gives each note a one-time tag | You can spend the same note twice |
| 5. Withdraw | Checks the owner, the note and the tag | Anyone can take the money |

## What you'll see

```txt
honest withdrawal: paid 50
spend it again: blocked, note already spent
change 20 to 2000: blocked, note is not in the pool
invent a note: blocked, note is not in the pool
steal Leo's note: blocked, not your note
pool balance: 70
```

## Break it

In `tiny-pool.mjs`, find this line:

```js
if (this.checkNullifiers && this.used.has(tag)) throw new Error('note already spent');
```

Change the condition to `false` and run it again:

```js
if (false) throw new Error('note already spent');
```

Now "spend it again" gets paid too.

## Files

- `tiny-pool.mjs`: the pool, and the terminal demo
- `index.html`: the web page
- `pool-web.js`: the same rules, made to run in a browser
- `test.mjs`: checks that both versions follow the same rules. Run it with `node --test test.mjs`

## What's missing

A real private pool uses a zero-knowledge proof, so you can show that you followed the rules without revealing your note or your key. This toy checks everything in the open, so you can see how the rules work.

One more thing to know: if you deposit the exact same note twice, you can only withdraw it once.

Found another way to break it? Open an issue.
