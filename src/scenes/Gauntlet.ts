import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import { audio } from '../audio/engine';
import { soundscape } from '../audio/soundtrack';
import { COMPANION_VOICES } from '../audio/voiceRoles';
import { gauntletVoices } from '../audio/voiceScript';
import type { StarterType } from '../game/companions';
import { courseFoeArt } from '../game/courseCast';
import { courseRegion } from '../game/curriculum';
import { gauntletBand, gauntletCrown, GauntletRun, opponentArrival, STAGE_LENGTH } from '../game/gauntlet';
import { GAUNTLET_LINES, gauntletCheer } from '../game/gauntletCheers';
import { uciMove } from '../game/puzzle';
import { gauntletBest, gauntletCrests } from '../gauntletSave';
import { store } from '../store';
import { loadTokensWhilePlaying } from '../ui/boardTokens';
import { CourseHolds } from '../ui/coursePresentation';
import { GauntletHud, type TurnUpdate } from '../ui/gauntletHud';
import { gauntletLayout } from '../ui/gauntletLayout';
import { closeModal, isModalOpen, showModal } from '../ui/overlay';
import { PhaserBoard, type BoardSound, type PieceStyle } from '../ui/phaserBoard';
import { promotionChoicesHtml } from '../ui/promotionChoice';
import { BaseScene, goTo } from '../ui/screen';
import { coverImage } from '../ui/widgets';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One tap from the title. No journey settlement, narration queue or between-board screen. */
export class GauntletScene extends BaseScene {
  private run!: GauntletRun;
  private chosen?: StarterType;
  private region = '';
  private painted = '';
  private hud!: GauntletHud;
  private board!: PhaserBoard;
  private chess!: Chess;
  private style!: PieceStyle;
  private selected: Square | null = null;
  private lastMove: { from: Square; to: Square } | null = null;
  private busy = false;
  private phase: 'play' | 'missed' | 'result' | 'review' | 'leaving' = 'play';
  /** The next run is dealt while the result card is up, so Play again starts at once. */
  private nextRun?: GauntletRun;
  /** The first board of each run deals its pieces in. */
  private dealing = false;
  /** Keys pressed since the result appeared. Space clicks on release, so a release only counts if its press does. */
  private freshKeys = new Set<string>();
  private session = 0;
  private holds = new CourseHolds();
  private line: string | null = null;
  private previousCheer = '';
  private cheerId = 0;
  private reviewMoves: Move[] = [];
  private reviewIndex = 0;
  private autoplay = false;
  private playbackTimer = 0;
  private queuedFactions = new Set<string>();

  constructor() { super('gauntlet'); }

  init(data: { companion?: StarterType } = {}) {
    this.chosen = data.companion;
    // Phaser reuses the scene. A run dealt on an earlier visit may carry another companion.
    this.nextRun = undefined;
    this.queuedFactions.clear();
    this.style = store.get('pawnshire-journey-pieces') === 'classic' ? 'classic' : 'tokens';
    this.hud = new GauntletHud();
    this.hud.root.addEventListener('click', e => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button');
      if (!b || b.disabled || isModalOpen()) return;
      if (this.phase === 'result' && b.closest('.g-card') && !this.hud.armed) return;
      if (b.dataset.square) this.onSquare(b.dataset.square as Square);
      else if (b.dataset.action) this.action(b.dataset.action);
    });
    const onKey = (e: KeyboardEvent) => {
      // Any key skips the answer reveal straight to the result, without pressing what it lands on.
      if (this.phase === 'missed' && !e.repeat && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
        e.preventDefault();
        this.result(true);
        return;
      }
      // A held or hurried key must not press through the result before it can be read.
      if (this.phase === 'result' && (e.repeat || !this.hud.armed)) {
        e.preventDefault();
        return;
      }
      if (this.phase === 'result') this.freshKeys.add(e.key);
      if (e.key !== 'Escape' || isModalOpen() || this.phase === 'leaving') return;
      if (this.selected) { this.selected = null; this.draw(); }
      else if (this.phase === 'review') this.result();
      else if (this.phase === 'result') this.title();
      else this.leave();
    };
    // A tap anywhere also skips the reveal.
    const onTap = () => { if (this.phase === 'missed') this.result(true); };
    const onKeyUp = (e: KeyboardEvent) => {
      if (this.phase === 'result' && !this.freshKeys.has(e.key)) e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('pointerdown', onTap);
    this.events.once('shutdown', () => {
      this.cancel();
      this.mood(false);
      this.hud.root.remove();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('pointerdown', onTap);
      closeModal();
    });
    this.startRun();
    this.hud.focusBoard();
  }

  private cancel() {
    this.session++;
    this.holds.clear();
    window.clearTimeout(this.playbackTimer);
    this.line = null;
    this.autoplay = false;
    this.busy = false;
    audio.hush();
    audio.cancelEffects();
  }

  private deal() {
    return new GauntletRun({ best: gauntletBest.score, companion: this.chosen, avoidOpening: this.run?.opening });
  }

  /** After a miss the board loses its colour and the music goes muffled. Every exit restores both. */
  private mood(missed: boolean) {
    audio.muffle(missed);
    const canvas = this.game?.canvas;
    if (!canvas || canvas.classList.contains('g-dim') === missed) return;
    canvas.style.transition = still() ? '' : `filter ${missed ? '.4s' : '.2s'} ease-out`;
    canvas.classList.toggle('g-dim', missed);
  }

  private startRun() {
    this.cancel();
    this.mood(false);
    this.phase = 'play';
    // A deal made before a record was set would carry the old best.
    const ready = this.nextRun?.previousBest === gauntletBest.score && (!this.chosen || this.nextRun.companion === this.chosen) ? this.nextRun : undefined;
    this.nextRun = undefined;
    this.run = ready ?? this.deal();
    gauntletCrests.meetFirst();
    // Without a journey, the companion picked for the first run stays for the visit.
    this.chosen ??= this.run.companion;
    this.dealing = true;
    if (audio.voicesOn) audio.prefetch(gauntletVoices(this.run.companion));
    this.previousCheer = '';
    this.painted = '';
    this.reviewMoves = [];
    this.hud.showGame();
    this.readyPosition();
  }

  /** Show the position immediately after the published setup, with both squares marked. */
  private readyPosition() {
    const setup = uciMove(this.run.puzzle.moves[0]);
    this.lastMove = { from: setup.from as Square, to: setup.to as Square };
    this.chess = new Chess(this.run.fen);
    this.selected = null;
    this.region = gauntletBand(this.run.streak).region;
    audio.setScape(soundscape('review', this.region));
    this.hud.position(this.run, this.region, gauntletBest.score);
    this.turn('puzzle');
  }

  protected canRebuild() { return !this.busy; }

  protected build() {
    const l = gauntletLayout(this.W, this.H, this.safe);
    const background = courseRegion(this.region)?.mapArt ?? 'battle-bog';
    coverImage(this, 'bg-' + background, this.region === 'r1' ? .18 : .36);
    // The landscape changes beneath the board. All squares stay live during the fade.
    if (this.painted && background !== this.painted && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const old = coverImage(this, 'bg-' + this.painted);
      if (old) {
        old.setTint(this.painted === 'map-region1' ? 0xd3d3d3 : 0xa7a7a7);
        this.tweens.add({ targets: old, alpha: 0, duration: 450, ease: 'Sine.easeInOut', onComplete: () => old.destroy() });
      }
    }
    this.painted = background;
    this.hud.layout(l);
    this.hud.styleButton(this.style);
    this.board = new PhaserBoard(this, l.board.x, l.board.y, l.board.width, {
      faction: courseFoeArt(this.region), style: this.style, intro: this.dealing, deal: this.dealing, quick: true,
      flipped: this.run.solver === 'b', allyColor: this.run.solver,
      onSquare: this.phase === 'play' ? sq => this.onSquare(sq) : undefined,
      onSound: sound => this.boardSound(sound),
    });
    this.draw();
    this.dealing = false;
    if (this.style === 'tokens') this.loadPieces();
  }

  /** Fetch one opponent ahead. A switch from classic can also need art for this board. */
  private loadPieces() {
    const hud = this.hud;
    const active = () => this.hud === hud && this.scene.isActive() && this.phase !== 'leaving';
    const next = gauntletBand(this.run.streak + STAGE_LENGTH).region;
    for (const faction of [courseFoeArt(this.region), courseFoeArt(next)]) {
      if (this.queuedFactions.has(faction)) continue;
      this.queuedFactions.add(faction);
      void loadTokensWhilePlaying(this.textures, faction, active).then(changed => {
        if (changed && active() && this.style === 'tokens' && courseFoeArt(this.region) === faction) this.requestLayout();
      });
    }
  }

  private draw() {
    const targets = new Set<Square>(this.selected ? this.chess.moves({ square: this.selected, verbose: true }).map(m => m.to) : []);
    const arrow = this.phase === 'review' ? this.reviewMoves[Math.max(this.reviewIndex - 1, 0)] : null;
    this.board.render({
      chess: this.chess, selected: this.selected, targets, lastMove: this.lastMove,
      threats: null, villages: [], shout: this.busy ? null : arrow,
    });
    this.hud.board(this.chess, this.run.solver, this.selected, targets);
  }

  private turn(update: TurnUpdate) {
    this.hud.turn(this.run, this.chess.inCheck(), this.line, update);
  }

  private action(action: string) {
    if (this.phase === 'leaving') return;
    if (action === 'title') return this.title();
    if (action === 'leave') return this.phase === 'review' ? this.result() : this.leave();
    if (action === 'again' && this.phase !== 'play') {
      this.startRun();
      this.requestLayout();
      this.hud.focusBoard();
      return;
    }
    if (action === 'style') {
      this.style = this.style === 'tokens' ? 'classic' : 'tokens';
      store.set('pawnshire-journey-pieces', this.style);
      this.requestLayout();
      return;
    }
    if (action === 'solution' && this.phase === 'result') return this.review();
    if (this.phase !== 'review') return;
    if (action === 'play') {
      this.autoplay = !this.autoplay;
      if (this.reviewIndex === this.reviewMoves.length) this.setReviewStep(0);
      else this.updatePlayback();
    }
    if (action === 'back' || action === 'next') {
      this.autoplay = false;
      this.setReviewStep(this.reviewIndex + (action === 'back' ? -1 : 1));
    }
  }

  private onSquare(square: Square) {
    if (this.phase !== 'play' || this.busy || isModalOpen()) return;
    if (this.selected) {
      const choices = this.chess.moves({ square: this.selected, verbose: true }).filter(m => m.to === square);
      if (choices.length) {
        if (choices[0].promotion) this.promote(this.selected, square, choices.map(m => m.promotion!));
        else void this.attempt(this.selected + square);
        return;
      }
    }
    this.selected = this.chess.get(square)?.color === this.run.solver && square !== this.selected ? square : null;
    if (this.selected) audio.sfx('place', { rate: 1.35, gain: .3 });
    this.draw();
  }

  private promote(from: Square, to: Square, pieces: PieceSymbol[]) {
    const token = this.session;
    this.hud.root.inert = true;
    const resume = () => { this.hud.root.inert = false; this.hud.focusBoard(); };
    showModal({
      title: 'Choose your promotion', html: promotionChoicesHtml(pieces, this.style, this.run.solver, import.meta.env.BASE_URL),
      buttons: [{ label: 'Cancel', kind: 'ghost', onClick: resume }], onDismiss: resume,
    });
    for (const el of document.querySelectorAll<HTMLButtonElement>('#overlay .promo button')) {
      el.addEventListener('click', () => {
        if (token !== this.session) return;
        closeModal();
        resume();
        void this.attempt(from + to + el.dataset.p);
      });
    }
  }

  private animate(move: Move) {
    this.chess = new Chess(move.after);
    this.lastMove = move;
    const animation = this.board.animateMove(move);
    this.draw();
    return animation;
  }

  private async attempt(uci: string) {
    if (this.phase !== 'play' || this.busy) return;
    const turn = this.run.play(uci);
    if (!turn) return;
    const token = this.session;
    this.busy = true;
    this.selected = null;
    if (turn.verdict === 'solved') gauntletBest.record(this.run.streak);
    const before = this.lastMove;
    if (turn.verdict === 'wrong') this.phase = 'missed';
    await this.animate(turn.move);
    if (token !== this.session) return;
    if (turn.verdict === 'wrong') return this.missed(turn.move, before);
    if (turn.move.promotion) audio.sfx('promote', { gain: .6 });
    if (turn.reply) {
      await this.holds.wait(90);
      if (token !== this.session) return;
      await this.animate(turn.reply);
      if (token !== this.session) return;
      this.busy = false;
      this.flushLayout();
      this.turn(turn.reply);
      return;
    }

    const score = this.run.streak;
    const milestone = score % STAGE_LENGTH === 0;
    const { justWon } = gauntletCrown(score, this.run.previousBest);
    this.hud.solved(this.run, gauntletBest.score, justWon, turn.move.san.endsWith('#'));
    // Resolve the rising chime an octave up as the crown lands, even on a fifth solve.
    const rate = justWon ? 2 : [1, 1.12, 1.26, 1.5, 1.68][(score - 1) % STAGE_LENGTH];
    audio.sfx('star', { rate, delay: justWon ? .18 : 0, vary: false, gain: .8 });
    if (milestone && !justWon) audio.sfx('sting-wave', { vary: false, gain: .62 });
    // A beat to see the final square, independent of celebration, cheer or music.
    await this.holds.wait(140);
    if (token !== this.session) return;
    this.busy = false;
    this.run.next();
    const line = gauntletCheer(this.run.companion, score, this.run.previousBest, this.previousCheer);
    if (line && !isModalOpen()) void this.cheer(line);
    const arrival = opponentArrival(score, this.run.previousBest);
    if (arrival) {
      // The beaten opponent is knocked from the standard and the next one lands.
      audio.sfx('fly', { gain: .5, pan: .35 });
      audio.sfx('stomp-land', { gain: .75, rate: .82, delay: .32, vary: false });
      if (arrival === 'new') audio.sfx('promote', { gain: .38, delay: .42, vary: false });
    }
    this.readyPosition();
    this.requestLayout();
  }

  /**
   * The miss lands with a jolt, the world goes grey and muffled, and the move is taken back.
   * Then a green arrow draws the answer. The result follows a beat later, or at once on any tap or key.
   */
  private async missed(move: Move, before: { from: Square; to: Square } | null) {
    const token = this.session;
    this.busy = false;
    // A cheer still playing must not chatter over the miss.
    this.cheerId++;
    this.line = null;
    audio.hush();
    this.flushLayout();
    audio.sfx('stomp-land', { rate: .6, gain: .95, vary: false });
    audio.sfx('nudge', { gain: .7, vary: false, delay: .08 });
    this.mood(true);
    await this.board.miss(move.to);
    await this.holds.wait(still() ? 120 : 260);
    if (token !== this.session || this.phase !== 'missed') return;
    const answer = this.run.solution()[0];
    audio.sfx('unswish', { gain: .7 });
    this.chess = new Chess(this.run.fen);
    this.lastMove = before;
    this.draw();
    this.board.rewindEffect();
    this.hud.reveal(answer, move, this.run.solver);
    audio.sfx('hint', { gain: .8, delay: .2, vary: false });
    await this.holds.wait(still() ? 900 : 1500);
    if (token !== this.session || this.phase !== 'missed') return;
    this.result(true);
  }

  private async cheer(line: string) {
    this.previousCheer = this.line = line;
    const token = this.session;
    const id = ++this.cheerId;
    const caption = (text: string | null) => {
      if (token !== this.session || id !== this.cheerId || this.line === text || this.phase !== 'play') return;
      this.line = text;
      if (!this.busy) this.turn('caption');
    };
    // A stalled download must not cover the next prompt. If the voice starts
    // late, bring the caption back for the recording without announcing it twice.
    const speech = audio.speak(COMPANION_VOICES[this.run.companion], line, () => caption(line));
    await this.holds.wait(2200);
    if (token !== this.session || id !== this.cheerId) return;
    if (!audio.speaking) caption(null);
    await speech;
    caption(null);
  }

  private boardSound({ kind, square, piece }: BoardSound) {
    if (this.phase === 'result' || this.phase === 'leaving') return;
    const pan = ('abcdefgh'.indexOf(square[0]) - 3.5) * (this.run.solver === 'w' ? .1 : -.1);
    const sound = kind === 'land' ? 'place' : kind === 'step-land' ? 'stomp-land' : kind === 'step' ? 'stomp' : kind;
    audio.sfx(sound, { pan, gain: kind === 'hop' ? .45 : .7, rate: piece === 'q' || piece === 'k' ? .94 : 1 });
  }

  private result(first = false) {
    this.cancel();
    closeModal();
    this.hud.root.inert = false;
    this.phase = 'result';
    this.freshKeys.clear();
    this.mood(true);
    const outcome = this.hud.finish(this.run, gauntletBest.score, gauntletBest.temporary, this.run.solution()[0]);
    if (first) {
      if (outcome.kind === 'record' && this.run.streak) audio.sfx('confetti', { gain: .55, vary: false });
      else if (outcome.unlocked.length) audio.sfx('promote', { gain: .4, vary: false, delay: .25 });
      void audio.speak(COMPANION_VOICES[this.run.companion], GAUNTLET_LINES[this.run.companion].end);
    }
    this.nextRun ??= this.deal();
  }

  private review() {
    this.cancel();
    this.mood(false);
    this.hud.clearReveal();
    this.phase = 'review';
    this.reviewMoves = this.run.solution();
    this.hud.showGame(true);
    this.autoplay = true;
    this.setReviewStep(0);
    this.hud.root.querySelector<HTMLButtonElement>('[data-action=play]')!.focus({ preventScroll: true });
  }

  /** Scrubbing replaces any animation in flight, without touching the finished run. */
  private setReviewStep(index: number) {
    this.session++;
    this.busy = false;
    this.reviewIndex = Math.max(0, Math.min(index, this.reviewMoves.length));
    this.lastMove = this.reviewMoves[this.reviewIndex - 1] ?? null;
    this.chess = new Chess(this.reviewMoves[this.reviewIndex - 1]?.after ?? this.run.fen);
    this.requestLayout();
    this.updatePlayback();
  }

  private updatePlayback() {
    window.clearTimeout(this.playbackTimer);
    if (this.reviewIndex === this.reviewMoves.length) this.autoplay = false;
    this.hud.review(this.reviewMoves, this.reviewIndex, this.autoplay, this.run.puzzle.id);
    if (!this.autoplay || this.busy) return;
    const token = this.session;
    this.playbackTimer = window.setTimeout(async () => {
      if (token !== this.session) return;
      this.busy = true;
      // Keep the controls on the last landed move. A tap on Next during
      // travel should finish this move, never skip the one after it.
      await this.animate(this.reviewMoves[this.reviewIndex]);
      if (token !== this.session) return;
      this.reviewIndex++;
      this.busy = false;
      this.flushLayout();
      this.draw();
      this.updatePlayback();
    }, this.reviewIndex ? 1400 : 800);
  }

  private leave() {
    if (this.run.status === 'over') return;
    if (!this.run.streak && !this.run.step) return this.title();
    this.hud.root.inert = true;
    const resume = () => { this.hud.root.inert = false; this.hud.focusBoard(); };
    showModal({
      title: 'Leave the Gauntlet?', html: '<p>This run will end. Your best streak stays.</p>',
      buttons: [{ label: 'Keep playing', kind: 'primary', onClick: resume }, { label: 'End run', onClick: () => this.title() }],
      onDismiss: resume,
    });
  }

  private title() {
    this.cancel();
    this.mood(false);
    this.phase = 'leaving';
    goTo(this.game, 'journey', { page: 'title' });
  }
}
