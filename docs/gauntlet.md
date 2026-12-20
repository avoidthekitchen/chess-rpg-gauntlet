# The Gauntlet

Choose **The Gauntlet** on the title screen. The first puzzle opens immediately, even if you have never started a journey.
Find the best move and keep solving. Take as long as you like.

[Watch a six-second clip](review/gauntlet-fifth-puzzle.webp) · [Phone title](review/gauntlet-title.webp) · [New best](review/gauntlet-record.webp) · [Solution in landscape](review/gauntlet-solution.webp)

![Sage Ollie cheers as the player wins the crown with nine solves. The old best of eight remains visible.](review/gauntlet-desktop.webp)

[Design overview](design.md) · [Game systems](design/systems.md) · [Playbook](playbook.md)

## Playing a run

- Your pieces start at the bottom. The prompt names your colour. Two gold squares show the opponent’s last move.
- Tap a piece, then a destination. You can also move with the arrow keys and select with Enter or Space.
- A correct move may bring a reply. The board announces the opposing piece and its move to screen readers.
- Finish the whole puzzle to earn one point.
- An illegal move or cancelled promotion costs nothing. A legal move outside the solution ends the run.
- If the published move gives checkmate, any immediate checkmate counts.
- **Play again** starts a fresh run. **Show me the solution** demonstrates the remaining moves from the missed decision.
- Pause, step, or replay the solution. The source link opens the original Lichess puzzle. Review cannot change the score.

There are no hints, time bonuses, lives to buy, or extra moves. Journey difficulty and stars have no effect here.

## Difficulty

Five gems track each group. The next puzzle comes from the row for the current streak.
Overlapping bands let one puzzle be easier than the last, even as the overall challenge rises.

| Solved | Opponent | Lichess puzzle rating |
| --- | --- | --- |
| 0–4 | Bog Goblins | 400–649 |
| 5–9 | Bandit Riders | 550–799 |
| 10–14 | Shadow Cult | 700–949 |
| 15–19 | Iron Legion | 850–1099 |
| 20–24 | Bone Wardens | 1000–1299 |
| 25–29 | The Lich King | 1150–1449 |
| 30–34 | The Lich King | 1300–1599 |
| 35–39 | The Lich King | 1450–1749 |
| 40–44 | The Lich King | 1600–1899 |
| 45–49 | The Lich King | 1750–2049 |
| 50–54 | The Lich King | 1900–2199 |
| 55–59 | The Lich King | 2050–2349 |
| 60 onward | The Lich King | 2200–2499 |

The Lich King’s infinity mark means the challenge continues. The score has no final level.
The last band holds 240 puzzles. Once exhausted, it reshuffles and keeps the last ten boards out of immediate rotation.

## Pace and personality

The journey companion joins the run. Without a journey, one of Sir Hob, Sage Ollie, or Old Brick joins at random and stays for the visit.
The companion cheers after three solves, then every five, and once when you pass a previous best.
If two events coincide, the record cheer wins. Each cheer fits beside the board, including on phones.

A rising chime and a gold gem mark each solve. Each new opponent brings a portrait, landscape and music.
The next puzzle starts after the final move lands and holds for 140 milliseconds.
There is no extra pause for a cheer, a record or a new opponent.
Reduced motion keeps the board still. The speaker button and piece style use the same settings as lessons.

### Chasing the best

[Watch the crown move at eight and nine solves](review/gauntlet-crown.webp)

- Your first run sets the score to beat. On later runs, the crown starts beside **Best**.
- Tie that score and the crown moves to the next empty gem. After a fifth solve it marks the first gem in the new row.
- Solve that puzzle to win the crown. It stays with your streak for the rest of the run. **Old best** keeps the score you beat.
- The crown glints once on landing and then stays still. With reduced motion, it changes places immediately.
- Every fifth solve through 25, the next opponent takes the stage. The Lich King stays after that. The fifth-solve chime continues.
- The first time a run gets past the opponent that ended your best run, a “New challenger!” tag appears.
- The first board of each run deals its pieces in within a quarter second.

### When a run ends

1. The wrong move lands with a low thud. The piece flushes red and shakes, and the board jolts once.
2. The board and landscape lose their colour and the music goes muffled. The side panels stay in colour.
3. The move is taken back. A green arrow shows the answer. A red X marks the wrong square on the dashed line.
4. About 1.5 seconds later the result appears. Any tap or key skips straight to it.

If the destination was right, the X marks the piece that moved. If only the promotion was wrong, the caption names the right piece.
The result names both squares even if you skip the reveal.

The result compares this run with the best that stood when it began.

| Result | Heading | Below the score |
| --- | --- | --- |
| Beat the best | New best! | “+3 on your old best (8)”, or “Saved on this device” on a first run |
| Tied the best | Tied your best! | One more next time. |
| One or two short | So close! | “2 short of your best (11)” |
| Further short | Run over | Your best |

A row of six crests shows the opponents met. Ones not yet met stay as dark silhouettes. A crest met for the first time pops in with a “New!” tag.
A line names the opponent reached and, if further, the one your best run reached. The answer is written in words.
**Play again** has focus, so Enter or Space starts a new run. Buttons ignore input for the first 0.38 seconds, so a held key cannot skip the result.
The next run is dealt while the result is showing. Colour and music return as soon as you play again, watch the solution or leave.

The title button shows the same six crests. Facing the Bog Goblins counts even if you solve no puzzles. Each crest pops once on the title.

## Local progress

A new best saves when the game accepts the last move, before it animates.
Leaving or reloading ends the current run. Starting a new journey leaves the best streak intact.
When storage is blocked, the page keeps the best through retries and labels it as temporary on the results card.

| Build | Key |
| --- | --- |
| Production | `pawnshire-gauntlet-best-v1` |
| Staging | `pawnshire-staging-gauntlet-best-v1` |
| Chapter shortcut | `pawnshire-preview-gauntlet-best-v1:<region>` |

The count of crests already revealed on the title uses the same keys with `crests` in place of `best`.
No entry means the Gauntlet is unplayed. Zero means the player met the Goblins and has yet to return to the title.

## Puzzle selection

The [pool](../src/game/gauntletPuzzles.json) has 1,200 positions from the [Lichess puzzle database](https://database.lichess.org/#puzzles), published under CC0.
White and Black each get 600. The journey keeps its 273 positions separate.
The pool contains 588 checkmates and 612 material wins.
The first puzzle takes one or two solver moves. Later puzzles take up to three.
Every source keeps its original FEN, setup move, replies, solution, rating, tags and quality fields.

The [selector](../scripts/select-gauntlet.mjs) reserves retired and journey IDs and excludes duplicate starting boards.
Each selected row has rating deviation at most 90, popularity at least 85, and at least 300 plays.
It favours sparse boards early and uses checkmates or lines that end with a capture or promotion and a material gain.
The [deck](../src/game/gauntlet.ts) draws randomly within the band, avoids repeats and varies tactics when alternatives are available.
A retry starts with a different opening from the last run.

### Checking for fair misses

Each player decision needs a clear answer because one miss ends a run.
The tests play all 2,641 published player moves. They also try every immediate checkmate, including 54 alternative mates.

For the 2,053 decisions without immediate mate, we searched the two best moves offline with Stockfish.js 19 Lite.
Each search started from the position before the player’s move. We reset the engine between positions and checked depths 15, 18 and 21 separately.
We kept the published move only when it ranked first at every depth, with a forced mate or a score above 100 centipawns.
We excluded the puzzle if a second move scored at least 100 centipawns or also forced mate.
The selector lists these exclusions. This screen reduces ambiguous choices without proving a unique win.

### Verifying the source

Run these checks from the repository root with the source snapshot at `data/raw/lichess_db_puzzle.csv.zst`.
The raw database stays local. Its SHA-256 digest for this selection is `76335bfa7d7c4a7f93c1366d81549e53951ebb79dd43d34904cab8f22d962f8d`.

```sh
node scripts/select-gauntlet.mjs --verify-shipped
node scripts/select-curriculum.mjs --verify-shipped
npm run ci
```

Use `node scripts/select-gauntlet.mjs --write` only to rebuild the pool.
A newer database snapshot can change ratings and selection. Repeat the move checks for changed positions before committing.
The game needs no engine or database request to choose a puzzle or play a reply.
