# Names and terms

[Design overview](../design.md) · [Story and characters](story.md) · [Game systems](systems.md)

One place for the names the game shows, so every screen, line of dialogue and document uses the same words.

## Current and historical terms

The current journey uses lessons, worked examples, practice positions, mixed chapter reviews, stars, and the journal.
A companion is the player's coach. A story ally need not be a piece on the current published board.
Boss names still identify chapter leaders; their current challenges are mixed reviews rather than live army games.
Army, tavern, bounty-pay, powers, and faction-habit entries below preserve legacy vocabulary, not required core-game systems.
See [campaign](campaign.md) and [systems](systems.md) for current behavior.

## Pieces

Ally pieces. Each living enemy faction has its own species and in-game names, listed with the faction in [Art direction](art.md). General Flint deliberately remains a lion; skeleton factions are undead copies of these species.

| Chess piece | Species name (portraits, tavern, starter screen) | Short name (status text, banners, advice) |
| --- | --- | --- |
| Pawn | Mouse Pawn | pawn |
| Knight | Frog Knight | knight |
| Bishop | Owl Bishop | bishop |
| Rook | Tortoise Rook | rook |
| Queen | Fox Queen | queen |
| King | Lion King | king |

- **Every species name is the animal plus the chess piece** (decided 2026-10-22), for our army and every enemy faction ("Bog Rat Pawn"). The game teaches chess, so the piece's real name is always in view. Flavor lives in the art and in character names.
- **Short names are the plain chess names**, for both sides: "Your rook takes their pawn on d5." No faction gets its own short names.
- **"Lion King" alone means only the player.** Every other lion king carries its faction's prefix: General Flint is a Legion Lion King, and the Bone Wardens' king and the Lich King are Skeleton Lion Kings.
- **Characters** show as name, then species: "Sage Ollie · Owl Bishop". Heroes and bosses may keep a title ("Saffron, the Fox Queen", "Grubnak, the Toad Chief").
- A pawn that reaches the far rank is **promoted**, as in real chess, whatever it becomes. Don't call it "knighted", which suggests it must become a knight.
- The code keeps these in `SPECIES` and `FACTION_SPECIES` (`src/ui/speaker.ts`), `STARTERS` (`src/game/companions.ts`) and `pieceName` for short names.

## Difficulty levels

| Shown as | Code id | What it means |
| --- | --- | --- |
| Gentle | `squire` | Unlimited misses, hints, and coaching throughout |
| Brave | `knight` | 3 misses per attempt, hints, and coaching on the first position |
| Champion | `champion` | 2 misses per attempt; no in-attempt hints or coaching |
| Grandmaster | `grandmaster` | Same puzzle assistance as Champion; disclosed in the UI |

- Difficulty names never use a chess piece's name, so "Knight" always means the piece. The code ids stay as they are, so old saves still load.

## Material

- **Material** is the points of the pieces on the board: pawn 1, knight 3, bishop 3, rook 5, queen 9 (`PIECE_VALUE` in `src/game/material.ts`).
- **Material won** is net: what you captured minus what you lost, since the battle began. A sacrifice that wins more than it costs still counts.
- Chess terms (check, checkmate, fork, pin, file, rank) are used as they are in real chess, in dialogue and lessons alike, so everything carries over.

## Factions

| Faction | Region | Its pieces' names |
| --- | --- | --- |
| Bog Goblins | 1 | Their own species names, in [Art direction](art.md); in battle, the king speaks as the battle's commander |
| Bandit Riders | 2 | Their own species names, in [Art direction](art.md) and the [Region 2 brief](regions/region-02-bandit-riders.md) |
| Shadow Cult | 3 | Moth Pawn, Bat Knight, Spider Bishop, Snail Rook, Cat Queen, Goat King |
| Iron Legion | 4 | Hedgehog Pawn, Boar Knight, Heron Bishop, Armadillo Rook, Eagle Queen, Legion Lion King (General Flint) |
| Bone Wardens | 5 | Skeleton Mouse Pawn, Skeleton Frog Knight, Skeleton Owl Bishop, Skeleton Tortoise Rook, Skeleton Fox Queen, Skeleton Lion King |
| The Lich King's army | Final | The Bone Wardens' names and art; the king's portrait is the Lich King |

Decided 2026-10-24 ([#60](https://github.com/avoidthekitchen/chess-rpg-gauntlet/issues/60)). Living faction species stay distinct, except General Flint, the named lion general.
The Bone Wardens copy our six species on purpose: the Lich King was a Lion King of Pawnshire.
The Region 5 king is an unnamed warden. The Lich King appears only in the finale.
Every chapter set has matching tokens and portraits. Species labels follow those assets.
A future unfinished set must retain faction plus chess-role labels until its art is complete.

## Places

| Name | What |
| --- | --- |
| Pawnshire | The game, and the Lion King's kingdom ([story arc](story.md#main-story-arc)) |
| The Bog | Region 1 |
| Mudford Town | Region 1's town |
| The Muddy Mug | Region 1's tavern |
| The Kingsroad | Region 2 |
| Waymeet | Region 2's town |
| The Broken Wheel | Region 2's tavern |
| Shadow Cult | Region 3, the bound villages |
| The Iron March | Region 4, the Iron Legion’s fortress valley |
| Flintwatch | The Iron March’s fortress town |
| The Keep’s Gate | Region 5’s destination, guarded by the Bone Wardens |
| The Keep | The Lich King’s final two encounters, after the five Regions |

## Current game terms

| Term | Meaning |
| --- | --- |
| Companion | The chosen coach: Sir Hob, Sage Ollie, or Old Brick |
| Story ally | A named character in the travelling cast; not a roster upgrade |
| Lesson | Introduction, optional worked example, then published practice positions |
| Mixed review | Fresh positions on taught ideas, without theme prompts |
| The Gauntlet | Untimed puzzle run available immediately from the title |
| Crest | A small head of a Gauntlet opponent, lit once a run has reached it |
| New challenger | The tag shown the first time a run gets past the opponent that ended your best run |
| Streak | Number of whole puzzles solved in the current run |
| Best | Highest streak saved on this device |
| Best tied | The current streak matches the best at the start of the run. One more solve wins the crown. |
| Old best | The score you beat in this run |
| Journal | Revisit learned ideas and worked examples |
| Star | Saved completion, no-miss, or no-hint achievement; not currency |
| Refresher | Planned return to an earlier skill, independent of gold or bounties |
| Technique lesson | Planned goal-based practice for endgame techniques; not yet supported by the fixed-line runner |

## Legacy and deferred terms

The following names describe the retained original game or later ideas, not current journey requirements.


| Term | Meaning |
| --- | --- |
| Companion | Your starter character (Sir Hob, Sage Ollie or Old Brick) |
| Hero | A named character who joins at the end of a Region |
| Militia | Unnamed pieces in a battle's set lineup |
| Shout | A Bog Goblin announcing the move it would play if you passed ([details](regions/legacy-region-01-bog-goblins.md#ai-habit-shouting-goblins)) |
| Foiled! | The banner when your move makes a shouted move illegal |
| Wanted poster | The Bandit Riders' mark on the piece they're hunting ([details](regions/legacy-region-02-bandit-riders.md#ai-habit-wanted-poster)) |
| Scrying Orb | A power bought in town: shows the move the enemy would play if you passed |
| Threat Sight | Highlights for squares the enemy attacks and your pieces that can be won |
| Rewind | Undo your last move and the enemy's reply; limited charges in battles |
| Bounty | A real Lichess puzzle on the town's bounty board that pays gold |
| Ambush | A fight made of published puzzle waves; each wave ends at its published solution |
| Bonus goal | An optional goal in a battle that pays extra gold once (shown as a star on the map) |
| Warm-up | The short lesson that opens a battle node: your companion shows one position, then you try one ([Legacy guided path](legacy-campaign.md#guided-path)) |
| Main path | A Region's required battles, the headline themes in teaching order |
| Branch | A battle off the main path that you choose: a revisit, a mate or an endgame |
| Library | The town building where you replay warm-ups and read tip cards (replaces the academy) |
| Tip card | A one-screen explanation of a puzzle-only theme, shown when it first reaches the bounty board |
| Refresher | A bounty that brings back a theme you got wrong in a battle |
| Boss budget | The most points of army you may bring to a boss duel |



The Bone Wardens collectively host Region 5’s review. They are the Lich King’s skeleton-animal vanguard; no new named leader is introduced.
