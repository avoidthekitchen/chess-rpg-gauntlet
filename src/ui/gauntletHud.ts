import type { Chess, Color, Move, Square } from 'chess.js';
import { soundToggle, voiceAttr } from '../audio/ui';
import { COMPANION_VOICES, voiceKey } from '../audio/voiceRoles';
import { STARTERS, type StarterType } from '../game/companions';
import { courseCast } from '../game/courseCast';
import { gauntletBand, gauntletCrown, gauntletOutcome, opponentArrival, OPPONENTS, STAGE_LENGTH, type GauntletRun } from '../game/gauntlet';
import { GAUNTLET_LINES } from '../game/gauntletCheers';
import { BOARD_LEFT, BOARD_SPAN, BOARD_TOP, DEPTH } from './boardGeometry';
import { crestFile, reviewPortraitFile } from './courseArt';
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
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The opponent's name in a sentence: “the Shadow Cult”, “the Lich King”. */
export const opponentName = (region: string) => region === 'finale' ? 'the Lich King' : 'the ' + courseCast(region).faction;

export type TurnUpdate = 'puzzle' | 'caption' | Move;

export function describeMove(m: Move, mode: 'review' | 'route' = 'review') {
  const side = whiteOrBlack(m.color);
  const piece = `${side} ${pieceName(m.piece)}${mode === 'route' ? ' from ' + m.from : ''}`;
  const ending = m.san.endsWith('#') ? '. Checkmate!' : m.san.endsWith('+') ? '. Check!' : '.';
  if (m.isKingsideCastle() || m.isQueensideCastle()) {
    const castle = `${side} castles ${m.isKingsideCastle() ? 'kingside' : 'queenside'}`;
    return castle + (mode === 'route' ? `, king from ${m.from} to ${m.to}` : '') + ending;
  }
  if (m.isEnPassant()) return `${piece} takes en passant on ${m.to}${ending}`;
  const move = m.captured ? `takes ${pieceName(m.captured)} on` : 'to';
  const promotion = m.promotion ? `, promotes to ${pieceName(m.promotion)}` : '';
  return `${piece} ${move} ${m.to}${promotion}${ending}`;
}

/** Mark only the part of the move that was wrong. A promotion can have both squares right. */
export function missFeedback(answer: Move, played: Move) {
  const sameTarget = answer.to === played.to;
  if (sameTarget && answer.from === played.from && answer.promotion) {
    return { mark: null, message: `Promote to a ${pieceName(answer.promotion)}.` };
  }
  if (sameTarget) return { mark: played.from, message: `Move the ${pieceName(answer.piece)} from ${answer.from}.` };
  return { mark: played.to, message: 'The green arrow shows the answer.' };
}

/** The keyboard cursor stays on the player's square. Announce the reply once,
 * even during a cheer, and leave it intact when the caption clears. */
export function turnPrompt(run: Pick<GauntletRun, 'solver' | 'step' | 'streak' | 'previousBest'>, check: boolean, line: string | null, update: TurnUpdate) {
  const side = whiteOrBlack(run.solver);
  const label = side + (check ? ' in check!' : ' to move');
  const { nextGem, justWon } = gauntletCrown(run.streak, run.previousBest);
  const prompt = run.step ? 'Good move. Keep going!' : nextGem !== null ? 'One more for a new best!' :
    run.streak ? 'Find the best move.' : 'Find the best move. One miss ends the run.';
  const message = line ?? prompt;
  let announcement: string | null = null;
  if (update === 'puzzle') {
    // A cheer can cover the prompt. Announce the target on the turn it matters.
    const score = justWon ? `New best! ${run.streak}. Old best ${run.previousBest}.` : `Streak ${run.streak}.`;
    announcement = `${score} ${label}${check ? '' : '.'} ${nextGem !== null ? prompt : message}`;
  } else if (update !== 'caption') announcement = `${describeMove(update, 'route')} ${side} to move.`;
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
            ${'<span><i></i></span>'.repeat(STAGE_LENGTH)}</div></div></div>
          <p class="g-tag" aria-hidden="true">New challenger!</p>
          <div class="g-scores">
            <div><span class="g-current">${flame}<span data-streak-label>Streak</span></span><em aria-hidden="true"></em><b data-streak>0</b>
              <div class="g-flair" aria-hidden="true"></div></div>
            <div><span class="g-best"><span class="g-crown" aria-hidden="true">${crown}</span><span data-best-label>Best</span></span><b data-best>0</b></div>
          </div>
        </div>
        <div class="g-review"><strong role="status"></strong><div>
          <span></span> · <a target="_blank" rel="noopener" aria-label="View puzzle on Lichess in a new tab">Lichess ↗</a>
        </div></div>
      </aside>
      <div class="g-board" role="grid">${squares()}</div>
      <svg class="g-reveal" aria-hidden="true" viewBox="0 0 8 ${8 * DEPTH}"></svg>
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
    const squaresBox = {
      x: l.board.x + sq * BOARD_LEFT, y: l.board.y + sq * BOARD_TOP,
      width: 8 * sq, height: 8 * sq * DEPTH,
    };
    place(this.get('.g-board'), squaresBox);
    place(this.root.querySelector<HTMLElement>('.g-reveal')!, squaresBox);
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
      // Mid-run, the beaten opponent topples out of the standard as the next one lands.
      const entering = !!run.streak && !!this.root.dataset.region && !still();
      const old = this.get('.g-enemy img') as HTMLImageElement;
      if (entering) this.topple(old);
      this.root.dataset.region = region;
      const name = this.get('.g-enemy h2');
      name.innerHTML = region === 'finale'
        ? 'The Lich King <span aria-label="Endless challenge" title="Endless challenge">∞</span>'
        : esc(courseCast(region).faction);
      // Load one portrait ahead, just like the pieces. Never leave the old face
      // under a new name while a slow connection catches up.
      const face = this.nextPortrait?.dataset.region === region ? this.nextPortrait : portrait(region);
      if (old.isConnected) old.replaceWith(face);
      else this.get('.g-enemy').prepend(face);
      const next = gauntletBand(run.streak + STAGE_LENGTH).region;
      this.nextPortrait = next === region ? undefined : portrait(next);
      const match = this.get('.g-match');
      match.classList.remove('arriving', 'meeting');
      if (entering) {
        void match.offsetWidth;
        match.classList.add('arriving');
        match.classList.toggle('meeting', opponentArrival(run.streak, run.previousBest) === 'new');
      }
    }
    if (run.streak % STAGE_LENGTH === 0) this.gems(0);
    if (!run.streak) {
      this.get('[data-streak]').textContent = '0';
      this.get('[data-best]').textContent = String(best);
      this.get('.g-match').classList.remove('scored', 'milestone', 'record', 'arriving', 'meeting');
      this.get('.g-flair').replaceChildren();
      this.get('.g-friend').innerHTML = companion(run.companion);
    }
    // Wait for the new row before marking its first empty gem on a fifth-solve tie.
    this.placeCrown(run);
    this.get('.g-turn').classList.remove('missed');
    this.clearReveal();
  }

  /** The old portrait keeps its place on screen while it falls, then leaves the document. */
  private topple(old: HTMLImageElement) {
    const match = this.get('.g-match');
    const a = old.getBoundingClientRect(), m = match.getBoundingClientRect();
    if (!a.width || !a.height) return;
    const ghost = old.cloneNode() as HTMLImageElement;
    ghost.className = 'g-fallen';
    Object.assign(ghost.style, { left: a.left - m.left + 'px', top: a.top - m.top + 'px', width: a.width + 'px', height: a.height + 'px' });
    match.append(ghost);
    const remove = () => ghost.remove();
    ghost.addEventListener('animationend', remove, { once: true });
    window.setTimeout(remove, 1200);
  }

  /** Move one crown. The new parent owns its final position, even through a resize or retry. */
  private placeCrown(run: GauntletRun) {
    const { nextGem, won } = gauntletCrown(run.streak, run.previousBest);
    const target = nextGem !== null ? this.get('.g-gems').children[nextGem] : this.get(won ? '.g-current' : '.g-best');
    const icon = this.get('.g-crown');
    if (icon.parentElement === target) return;

    const from = run.streak && !still() ? icon.getBoundingClientRect() : null;
    icon.getAnimations?.().forEach(a => a.cancel());
    target.prepend(icon);
    this.get('.g-scores').classList.toggle('won', won);
    this.get('[data-streak-label]').textContent = won ? 'New best!' : 'Streak';
    this.get('[data-best-label]').textContent = won ? 'Old best' : nextGem !== null ? 'Best tied' : 'Best';
    if (!from?.width || !icon.animate) return;

    const to = icon.getBoundingClientRect();
    const dx = from.left + from.width / 2 - to.left - to.width / 2;
    const dy = from.top + from.height / 2 - to.top - to.height / 2;
    // Skim the gap above the gems so the crown stays below the opponent's name.
    const arc = (won ? dy : 0) - 2;
    icon.animate([
      { transform: `translate(${dx}px,${dy}px) scale(${from.width / to.width})` },
      { transform: `translate(${dx / 2}px,${arc}px) rotate(${won ? -10 : 8}deg) scale(1.08)`, offset: .48 },
      { transform: 'none' },
    ], { duration: won ? 325 : 245, easing: 'cubic-bezier(.25,.5,.32,1)' });
  }

  /**
   * After a miss, the board shows the position again: a dashed red line for the move played,
   * and a green arrow that draws itself along the answer.
   */
  reveal(answer: Move, played: Move, solver: Color) {
    const at = (sq: Square) => {
      const file = 'abcdefgh'.indexOf(sq[0]), rank = Number(sq[1]);
      const col = solver === 'w' ? file : 7 - file, row = solver === 'w' ? 8 - rank : rank - 1;
      return { x: col + .5, y: (row + .5) * DEPTH };
    };
    const line = (m: Pick<Move, 'from' | 'to'>, trim: number) => {
      const a = at(m.from), b = at(m.to);
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const k = Math.max(0, (length - trim) / length);
      return { a, b, end: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    };
    const head = (b: { x: number; y: number }, angle: number, size: number) => {
      const p = (turn: number) => `${(b.x - Math.cos(angle + turn) * size).toFixed(3)},${(b.y - Math.sin(angle + turn) * size).toFixed(3)}`;
      return `${b.x.toFixed(3)},${b.y.toFixed(3)} ${p(-.48)} ${p(.48)}`;
    };
    const { mark, message } = missFeedback(answer, played);
    const right = line(answer, .3);
    const path = (l: ReturnType<typeof line>) => `M${l.a.x.toFixed(3)} ${l.a.y.toFixed(3)}L${l.end.x.toFixed(3)} ${l.end.y.toFixed(3)}`;
    const x = mark && at(mark), cross = .17;
    const mistake = x ? `<g class="g-played"><path d="${path(line(played, .22))}"/>
        <path class="g-x" d="M${x.x - cross} ${x.y - cross}l${2 * cross} ${2 * cross}M${x.x + cross} ${x.y - cross}l${-2 * cross} ${2 * cross}"/></g>` : '';
    this.get('.g-reveal').innerHTML = `${mistake}
      <g class="g-answer-arrow">
        <rect class="g-from" x="${(right.a.x - .46).toFixed(3)}" y="${(right.a.y - .46 * DEPTH).toFixed(3)}" width=".92" height="${(.92 * DEPTH).toFixed(3)}" rx=".08"/>
        <circle class="g-ring" cx="${right.b.x}" cy="${right.b.y}" r=".44"/>
        <path class="g-shadow" pathLength="1" d="${path(right)}"/>
        <path class="g-stroke" pathLength="1" d="${path(right)}"/>
        <circle class="g-dot" cx="${right.a.x}" cy="${right.a.y}" r=".13"/>
        <polygon class="g-head" points="${head(right.b, right.angle, .36)}"/>
      </g>`;
    const turn = this.get('.g-turn');
    turn.classList.remove('cheering');
    turn.classList.add('missed');
    turn.removeAttribute('data-voice');
    turn.querySelector('h2')!.textContent = 'Not quite!';
    turn.querySelector('p')!.textContent = message;
    this.announce(`Run over. The answer was ${describeMove(answer, 'route')}`);
  }

  clearReveal() { this.get('.g-reveal').replaceChildren(); }

  private gems(count: number) {
    const gems = this.get('.g-gems');
    gems.style.setProperty('--filled', Math.max(0, (count - 1) / (STAGE_LENGTH - 1)) * 100 + '%');
    gems.setAttribute('aria-label', `${count} of ${STAGE_LENGTH} puzzles in this group solved`);
    gems.querySelectorAll('i').forEach((gem, i) => gem.classList.toggle('lit', i < count));
  }

  solved(run: GauntletRun, best: number, record: boolean, mate: boolean) {
    const streak = run.streak;
    const stage = streak % STAGE_LENGTH;
    const bigBurst = !stage && !record;
    this.gems(stage || STAGE_LENGTH);
    this.get('[data-streak]').textContent = String(streak);
    this.get('[data-best]').textContent = String(run.previousBest || best);
    if (record) this.placeCrown(run);
    this.get('.g-scores em').textContent = mate ? 'Mate!' : 'Solved!';
    const match = this.get('.g-match');
    match.classList.remove('scored', 'milestone', 'record', 'arriving', 'meeting');
    this.get('.g-flair').innerHTML = Array.from({ length: bigBurst ? 12 : 5 }, (_, i) =>
      `<i style="--angle:${i * 137}deg;--distance:${(bigBurst ? 44 : 25) + i % 3 * 8}px"></i>`).join('');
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

  /** Buttons ignore taps and keys for a moment, so a held key or a double tap cannot skip the result. */
  private armedAt = 0;
  get armed() { return performance.now() >= this.armedAt; }

  finish(run: GauntletRun, best: number, temporary: boolean, answer?: Move) {
    this.get('.g-game').inert = true;
    const result = this.get('.g-result');
    const outcome = gauntletOutcome(run.streak, run.previousBest);
    const record = outcome.kind === 'record' && run.streak >= best;
    const line = GAUNTLET_LINES[run.companion].end;
    const heading = { record: 'New best!', tie: 'Tied your best!', close: 'So close!', over: 'Run over' }[record ? 'record' : outcome.kind === 'record' ? 'over' : outcome.kind];
    const solved = `${run.streak === 1 ? 'puzzle' : 'puzzles'} solved`;
    // Screen readers get the final number at once; the visible one counts up.
    const count = `<span class="g-sr">${run.streak} ${solved}</span><span aria-hidden="true"><span data-count="${run.streak}">${run.streak}</span> ${solved}</span>`;
    let standing = '';
    if (record) standing = temporary ? 'Best this session' : run.previousBest ? `<b>+${run.streak - run.previousBest}</b> on your old best (${run.previousBest})` : 'Saved on this device';
    else if (outcome.kind === 'tie') standing = 'One more next time.';
    else if (outcome.kind === 'close') standing = `<b>${outcome.gap} short</b> of your best (${best})`;
    else if (best) standing = `${crown}${temporary ? 'Best this session' : 'Best'} · ${best}`;
    const reached = OPPONENTS[outcome.reached];
    const further = outcome.bestReached > outcome.reached ? ` Your best reached <b>${esc(opponentName(OPPONENTS[outcome.bestReached]))}</b>.` : '';
    const where = outcome.reached ? `You reached <b>${esc(opponentName(reached))}</b>.${further}` : further.trim();
    const trail = OPPONENTS.map((region, i) => {
      const state = [i <= outcome.reached ? 'met' : i <= outcome.bestReached ? 'seen' : 'hidden', i === outcome.reached ? 'here' : '',
        i === outcome.bestReached && outcome.bestReached > outcome.reached ? 'best' : '', outcome.unlocked.includes(i) ? 'new' : ''].join(' ').trim();
      const label = i <= outcome.bestReached ? opponentName(region) : 'Not yet met';
      return `<li class="${state}" style="--i:${i}" title="${esc(label)}"><img alt="" src="${import.meta.env.BASE_URL}sprites/${crestFile(region)}"/>${outcome.unlocked.includes(i) ? '<b>New!</b>' : ''}</li>`;
    }).join('');
    const reachedLabel = `Opponents: reached ${outcome.reached + 1} of ${OPPONENTS.length}${outcome.unlocked.length ? `, ${outcome.unlocked.length} for the first time` : ''}.`;
    result.innerHTML = `<section class="g-card ${record ? 'new-best' : outcome.kind}">
      <div class="g-medal"${voiceAttr(COMPANION_VOICES[run.companion], line)}>
        ${record ? laurel : ''}${companion(run.companion)}${record ? laurel : ''}
      </div>
      <h2 id="g-result-title">${heading}</h2>
      <strong id="g-summary">${count}</strong>
      ${standing ? `<p class="g-standing">${standing}</p>` : ''}
      <ol class="g-trail" aria-label="${esc(reachedLabel)}">${trail}</ol>
      ${where ? `<p class="g-where">${where}</p>` : ''}
      ${answer ? `<p class="g-answer" id="g-missed"><span>The answer</span>${esc(describeMove(answer, 'route'))}</p>` : ''}
      <p class="g-end-line">“${esc(line)}”</p>
      <button data-action="again" class="g-primary">${again}Play again</button>
      <button data-action="solution">Show me the solution</button>
      <button data-action="title">Title screen</button>
    </section>${soundToggle()}`;
    result.setAttribute('aria-describedby', answer ? 'g-summary g-missed' : 'g-summary');
    result.hidden = false;
    this.armedAt = performance.now() + (still() ? 150 : 380);
    this.countUp(result.querySelector<HTMLElement>('[data-count]')!, run.streak);
    this.get('.g-result [data-action=again]').focus({ preventScroll: true });
    return outcome;
  }

  /** The score counts up quickly once. Big scores take the same short time as small ones. */
  private countUp(el: HTMLElement, total: number) {
    if (still() || total < 2) return;
    const started = performance.now(), duration = Math.min(650, 220 + total * 40);
    el.textContent = '0';
    const tick = (now: number) => {
      if (!el.isConnected) return;
      const t = Math.min(1, (now - started) / duration);
      el.textContent = String(Math.round(total * (1 - Math.pow(1 - t, 3))));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
