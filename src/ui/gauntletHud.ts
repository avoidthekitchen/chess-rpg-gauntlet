import type { Chess, Color, Move, Square } from 'chess.js';
import { soundToggle, voiceAttr } from '../audio/ui';
import { COMPANION_VOICES, voiceKey } from '../audio/voiceRoles';
import { STARTERS, type StarterType } from '../game/companions';
import { courseCast } from '../game/courseCast';
import { gauntletBand, STAGE_LENGTH, type GauntletRun } from '../game/gauntlet';
import { GAUNTLET_LINES } from '../game/gauntletCheers';
import { BOARD_LEFT, BOARD_SPAN, BOARD_TOP, DEPTH } from './boardGeometry';
import { reviewPortraitFile } from './courseArt';
import type { gauntletLayout } from './gauntletLayout';
import { esc } from './overlay';
import type { PieceStyle } from './phaserBoard';
import { pieceName } from './speaker';
import './gauntlet.css';

const svg = (drawing: string) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${drawing}</svg>`;
const arrow = svg('<path d="M19 12H5m6-6-6 6 6 6"/>');
const crown = svg('<path fill="currentColor" stroke="none" d="M2 6l5 4 5-7 5 7 5-4-2.5 11h-15z"/><path d="M5 20h14"/><path stroke="#704120" d="M12 11v2"/>');
const flame = svg('<path fill="#f48443" stroke="#ffb457" d="M11 2c3 7-3 8-3 12-2-1-2-4-2-4C0 20 10 22 12 22c7 0 10-7 6-13l-1 3q0-6-6-10Z"/><path fill="#ffe995" stroke="none" d="M13 12c1 4-5 4-3 8 1 2 5 1 5-2q0-3-2-6"/>');
const pawn = svg('<path fill="currentColor" stroke="none" d="M6 18q4-4 3-7a5 5 0 1 1 6 0q-1 3 3 7zM5 19h14l1 3H4z"/>');
const play = svg('<path fill="currentColor" d="M7 4v16l12-8Z"/>');
const pause = svg('<path stroke-width="4" d="M8 5v14M16 5v14"/>');
const again = svg('<path d="M4 11a8 8 0 1 1 1 6M4 5v6h6"/>');
const forward = svg('<path d="m9 5 7 7-7 7"/>');
const laurel = `<svg viewBox="0 0 50 80" width="50" height="80" aria-hidden="true" class="g-laurel">
  <path d="M47 77Q7 56 13 10" fill="none" stroke="currentColor" stroke-width="2"/>
  <path fill="currentColor" d="M13 22Q6 9 18 1Q21 14 13 22ZM13 35Q1 31 2 15Q13 19 13 35ZM14 39Q14 24 27 19Q27 32 14 39ZM19 50Q6 49 2 35Q15 37 19 50ZM22 54Q18 40 30 33Q33 45 22 54ZM31 64Q16 65 9 53Q24 52 31 64ZM34 65Q25 55 37 44Q43 55 34 65ZM46 75Q30 80 21 69Q35 65 46 75Z"/>
</svg>`;
const whiteOrBlack = (color: Color) => color === 'w' ? 'White' : 'Black';

export type TurnUpdate = 'puzzle' | 'caption' | Move;

export function describeMove(m: Move, mode: 'review' | 'reply' = 'review') {
  const side = whiteOrBlack(m.color);
  const piece = `${side} ${pieceName(m.piece)}${mode === 'reply' ? ' from ' + m.from : ''}`;
  const ending = m.san.endsWith('#') ? '. Checkmate!' : m.san.endsWith('+') ? '. Check!' : '.';
  if (m.isKingsideCastle() || m.isQueensideCastle()) {
    const castle = `${side} castles ${m.isKingsideCastle() ? 'kingside' : 'queenside'}`;
    return castle + (mode === 'reply' ? `, king from ${m.from} to ${m.to}` : '') + ending;
  }
  if (m.isEnPassant()) return `${piece} takes en passant on ${m.to}${ending}`;
  const move = m.captured ? `takes ${pieceName(m.captured)} on` : 'to';
  const promotion = m.promotion ? `, promotes to ${pieceName(m.promotion)}` : '';
  return `${piece} ${move} ${m.to}${promotion}${ending}`;
}

/** The keyboard cursor stays on the player's square. Announce the reply once,
 * even during a cheer, and leave it intact when the caption clears. */
export function turnPrompt(run: Pick<GauntletRun, 'solver' | 'step' | 'streak'>, check: boolean, line: string | null, update: TurnUpdate) {
  const side = whiteOrBlack(run.solver);
  const label = side + (check ? ' in check!' : ' to move');
  const message = line ?? (run.step ? 'Good move. Keep going!' : run.streak ? 'Find the best move.' : 'Find the best move. One miss ends the run.');
  let announcement: string | null = null;
  if (update === 'puzzle') announcement = `Streak ${run.streak}. ${label}${check ? '' : '.'} ${message}`;
  else if (update !== 'caption') announcement = `${describeMove(update, 'reply')} ${side} to move.`;
  return { label, message, announcement };
}

function companion(starter: StarterType) {
  const url = import.meta.env.BASE_URL + 'sprites/' + pieceName(starter) + '-ally.webp';
  return `<span class="g-companion" data-starter="${starter}" style="background-image:url('${url}')" role="img" aria-label="${STARTERS[starter].name}"></span>`;
}

function portrait(region: string) {
  const image = new Image();
  image.alt = '';
  image.dataset.region = region;
  image.onerror = () => { image.hidden = true; };
  image.src = import.meta.env.BASE_URL + 'sprites/' + reviewPortraitFile(region);
  return image;
}

function place(element: HTMLElement, box: { x: number; y: number; width: number; height: number }) {
  Object.assign(element.style, { left: box.x + 'px', top: box.y + 'px', width: box.width + 'px', height: box.height + 'px' });
}

const squares = () => Array.from({ length: 8 }, () =>
  `<div role="row">${'<button type="button" data-silent role="gridcell" tabindex="-1"></button>'.repeat(8)}</div>`).join('');

/** A stable keyboard grid over the painted board. Pointer events go directly to Phaser. */
export class GauntletHud {
  readonly root = document.createElement('main');
  private cells: HTMLButtonElement[];
  private nextPortrait?: HTMLImageElement;
  private cursor = 52;
  private get = (selector: string) => this.root.querySelector<HTMLElement>(selector)!;

  constructor() {
    this.root.className = 'gauntlet';
    this.root.innerHTML = `<div class="g-game">
      <header class="g-bar">
        <button data-action="leave">${arrow}<span>Leave</span></button>
        <h1>The Gauntlet</h1>
        <div><button data-action="style">${pawn}<img alt="" src="${import.meta.env.BASE_URL}sprites/token-pawn-ally-w.webp"/><span></span></button>${soundToggle()}</div>
      </header>
      <aside class="g-info">
        <div class="g-match">
          <div class="g-enemy"><img alt=""/><div><h2></h2><div class="g-gems" role="img">
            ${'<i></i>'.repeat(STAGE_LENGTH)}</div></div></div>
          <div class="g-scores">
            <div><span>${flame}Streak</span><em aria-hidden="true"></em><b data-streak>0</b>
              <div class="g-flair" aria-hidden="true"></div></div>
            <div><span>${crown}Best</span><em aria-hidden="true">New best!</em><b data-best>0</b></div>
          </div>
        </div>
        <div class="g-review"><strong role="status"></strong><div>
          <span></span> · <a target="_blank" rel="noopener" aria-label="View puzzle on Lichess in a new tab">Lichess ↗</a>
        </div></div>
      </aside>
      <div class="g-board" role="grid">${squares()}</div>
      <section class="g-prompt">
        <div class="g-turn"><div class="g-friend"></div><div><h2></h2><p></p></div></div>
        <div class="g-playback">
          <button data-action="back" aria-label="Previous move">${forward}</button>
          <button data-action="play"></button>
          <button data-action="next" aria-label="Next move">${forward}</button>
          <button data-action="again" class="g-primary">Play again</button>
        </div>
      </section>
      <div role="status" class="g-announce"></div>
    </div><div class="g-result" role="dialog" aria-modal="true" aria-labelledby="g-result-title" aria-describedby="g-summary g-missed" hidden></div>`;
    this.cells = Array.from(this.root.querySelectorAll('[role=gridcell]'));
    this.cells[this.cursor].tabIndex = 0;
    this.get('.g-board').addEventListener('keydown', e => {
      const index = this.cursor;
      const to = {
        ArrowLeft: index % 8 ? index - 1 : index, ArrowRight: index % 8 !== 7 ? index + 1 : index,
        ArrowDown: index < 56 ? index + 8 : index, ArrowUp: index >= 8 ? index - 8 : index,
      }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      this.cells[index].tabIndex = -1;
      this.cursor = to;
      this.cells[to].tabIndex = 0;
      this.cells[to].focus({ preventScroll: true });
    });
    document.body.appendChild(this.root);
  }

  layout(l: ReturnType<typeof gauntletLayout>) {
    this.root.classList.toggle('wide', l.wide);
    this.root.classList.toggle('compact', l.compact);
    this.root.style.setProperty('--bar-height', l.header + 'px');
    place(this.get('.g-info'), l.info);
    place(this.get('.g-prompt'), l.prompt);
    this.root.style.setProperty('--portrait-size', Math.floor(l.prompt.height * .77) + 'px');
    const sq = l.board.width / BOARD_SPAN;
    place(this.get('.g-board'), {
      x: l.board.x + sq * BOARD_LEFT, y: l.board.y + sq * BOARD_TOP,
      width: 8 * sq, height: 8 * sq * DEPTH,
    });
  }

  styleButton(style: PieceStyle) {
    const label = style === 'tokens' ? 'Classic pieces' : 'Animal pieces';
    const b = this.get('[data-action=style]');
    b.classList.toggle('classic', style === 'classic');
    b.setAttribute('aria-label', label);
    b.title = label;
    b.querySelector('span')!.textContent = label;
  }

  board(chess: Chess, solver: Color, selected: Square | null, targets: Set<Square>) {
    for (const [i, cell] of this.cells.entries()) {
      const offset = solver === 'w' ? i : 63 - i;
      const sq = ('abcdefgh'[offset % 8] + (8 - Math.floor(offset / 8))) as Square;
      const p = chess.get(sq);
      const label = `${sq}, ${p ? whiteOrBlack(p.color) + ' ' + pieceName(p.type) : 'empty'}${targets.has(sq) ? ', legal destination' : ''}`;
      if (cell.dataset.square !== sq) cell.dataset.square = sq;
      if (cell.getAttribute('aria-label') !== label) cell.setAttribute('aria-label', label);
      if (cell.getAttribute('aria-selected') !== String(selected === sq)) cell.setAttribute('aria-selected', String(selected === sq));
    }
  }

  focusBoard() { this.cells[this.cursor].focus({ preventScroll: true }); }

  private announce(text: string) { this.get('.g-announce').textContent = text; }

  /** The fifth gem lights on the winning board. Clear it as the next opponent arrives. */
  position(run: GauntletRun, region: string, best: number) {
    if (this.root.dataset.region !== region) {
      this.root.dataset.region = region;
      this.get('.g-enemy h2').innerHTML = region === 'finale'
        ? 'The Lich King <span aria-label="Endless challenge" title="Endless challenge">∞</span>'
        : esc(courseCast(region).faction);
      // Load one portrait ahead, just like the pieces. Never leave the old face
      // under a new name while a slow connection catches up.
      const face = this.nextPortrait?.dataset.region === region ? this.nextPortrait : portrait(region);
      this.get('.g-enemy img').replaceWith(face);
      const next = gauntletBand(run.streak + STAGE_LENGTH).region;
      this.nextPortrait = next === region ? undefined : portrait(next);
    }
    if (run.streak % STAGE_LENGTH === 0) this.gems(0);
    if (!run.streak) {
      this.get('[data-streak]').textContent = '0';
      this.get('[data-best]').textContent = String(best);
      this.get('.g-match').classList.remove('scored', 'milestone', 'record');
      this.get('.g-flair').replaceChildren();
      this.get('.g-friend').innerHTML = companion(run.companion);
    }
  }

  private gems(count: number) {
    const gems = this.get('.g-gems');
    gems.style.setProperty('--filled', Math.max(0, (count - 1) / (STAGE_LENGTH - 1)) * 100 + '%');
    gems.setAttribute('aria-label', `${count} of ${STAGE_LENGTH} puzzles in this group solved`);
    Array.from(gems.children).forEach((gem, i) => gem.classList.toggle('lit', i < count));
  }

  solved(streak: number, best: number, record: boolean, mate: boolean) {
    const stage = streak % STAGE_LENGTH;
    const special = !stage || record;
    this.gems(stage || STAGE_LENGTH);
    this.get('[data-streak]').textContent = String(streak);
    this.get('[data-best]').textContent = String(best);
    this.get('.g-scores em').textContent = mate ? 'Mate!' : 'Solved!';
    const match = this.get('.g-match');
    match.classList.remove('scored', 'milestone', 'record');
    this.get('.g-flair').innerHTML = Array.from({ length: special ? 12 : 5 }, (_, i) =>
      `<i style="--angle:${i * 137}deg;--distance:${(special ? 44 : 25) + i % 3 * 8}px"></i>`).join('');
    // Restart the score animation without rebuilding the board or live controls.
    void match.offsetWidth;
    match.classList.add('scored');
    match.classList.toggle('milestone', !stage);
    match.classList.toggle('record', record);
  }

  turn(run: GauntletRun, check: boolean, line: string | null, update: TurnUpdate) {
    const turn = this.get('.g-turn');
    const { label, message, announcement } = turnPrompt(run, check, line, update);
    turn.dataset.color = run.solver;
    turn.classList.toggle('cheering', !!line);
    turn.querySelector('h2')!.textContent = label;
    turn.querySelector('p')!.textContent = line ? `“${line}”` : message;
    if (line) turn.setAttribute('data-voice', COMPANION_VOICES[run.companion] + ':' + voiceKey(COMPANION_VOICES[run.companion], line));
    else turn.removeAttribute('data-voice');
    if (announcement) this.announce(announcement);
  }

  showGame(review = false) {
    this.get('.g-game').inert = false;
    this.get('.g-result').hidden = true;
    this.root.classList.toggle('reviewing', review);
    const board = this.get('.g-board');
    board.setAttribute('aria-readonly', String(review));
    board.setAttribute('aria-label', review ? 'Solution board. Use arrow keys to inspect the squares.' :
      'Chessboard. Use arrow keys to move, Enter to select, Escape to cancel.');
    this.get('.g-bar h1').textContent = review ? 'Solution' : 'The Gauntlet';
    this.get('[data-action=leave] span').textContent = review ? 'Results' : 'Leave';
    this.get('[data-action=leave]').setAttribute('aria-label', review ? 'Back to results' : 'Leave Gauntlet');
  }

  review(moves: Move[], index: number, playing: boolean, id: string) {
    const current = moves[Math.max(0, index - 1)];
    const label = index ? describeMove(current) : `Watch the ${pieceName(current.piece)} go from ${current.from} to ${current.to}.`;
    this.get('.g-review strong').textContent = label;
    const source = this.get('.g-review a') as HTMLAnchorElement;
    source.href = 'https://lichess.org/training/' + id;
    this.get('.g-review span').textContent = index ? `Move ${index} of ${moves.length}` :
      moves.length === 1 ? '1 move' : `${moves.length} moves`;
    const button = this.get('[data-action=play]');
    button.innerHTML = index === moves.length ? again : playing ? pause : play;
    button.setAttribute('aria-label', index === moves.length ? 'Replay solution' : playing ? 'Pause solution' : 'Play solution');
    (this.get('[data-action=back]') as HTMLButtonElement).disabled = index === 0;
    (this.get('[data-action=next]') as HTMLButtonElement).disabled = index === moves.length;
  }

  finish(run: GauntletRun, best: number, temporary: boolean) {
    this.get('.g-game').inert = true;
    const result = this.get('.g-result');
    const record = run.streak > run.previousBest && run.streak >= best;
    const line = GAUNTLET_LINES[run.companion].end;
    const count = run.streak === 1 ? '1 puzzle solved' : `${run.streak} puzzles solved`;
    const high = temporary ? 'Best this session · ' + best :
      record && !run.previousBest ? 'Saved on this device' : record ? 'Previous best · ' + run.previousBest : 'Best · ' + best;
    result.innerHTML = `<section class="g-card ${record ? 'new-best' : ''}">
      <div class="g-medal"${voiceAttr(COMPANION_VOICES[run.companion], line)}>
        ${record ? laurel : ''}${companion(run.companion)}${record ? laurel : ''}
      </div>
      <h2 id="g-result-title">${record ? 'New best!' : 'Run over'}</h2>
      <strong id="g-summary">${count}</strong>
      ${best ? `<p class="g-best">${crown}${esc(high)}</p>` : ''}
      <p class="g-miss" id="g-missed">That move missed the solution.</p>
      <p class="g-end-line">“${esc(line)}”</p>
      <button data-action="again" class="g-primary">${again}Play again</button>
      <button data-action="solution">Show me the solution</button>
      <button data-action="title">Title screen</button>
    </section>${soundToggle()}`;
    result.hidden = false;
    this.get('.g-result [data-action=again]').focus({ preventScroll: true });
  }
}
