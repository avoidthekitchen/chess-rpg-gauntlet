import { BOARD_SPAN, BOARD_TALL } from './boardGeometry';

type Insets = { top: number; left: number; right: number; bottom: number };

/** All bounds in CSS pixels. The two rails sit above and below a phone board,
 * then move together beside it in landscape. Speech cannot resize the board. */
export function gauntletLayout(width: number, height: number, safe: Insets) {
  const w = width - safe.left - safe.right, h = height - safe.top - safe.bottom;
  const wide = (w >= 600 && w > h * 1.06) || (w >= 510 && h <= 445) || (w >= 450 && h <= 355);
  const header = h < 600 ? 50 : 62;
  const top = safe.top + header;
  const space = h - header;
  const gap = Math.min(36, Math.max(12, w * .025));
  const ratio = BOARD_TALL / BOARD_SPAN;

  if (wide) {
    const panel = Math.min(362, Math.max(228, w * .32));
    const size = Math.max(1, Math.min(794, (space - 14) / ratio, w - panel - 2 * gap));
    const x = safe.left + (w - panel - gap - size) / 2;
    const y = top + (space - size * ratio) / 2;
    const compact = space < 472 || panel < 285;
    const infoHeight = Math.min(compact ? 188 : 330, space * .59);
    const promptHeight = Math.min(compact ? 82 : 115, space * .33);
    const margin = Math.min(24, space * .045);
    const infoY = top + (space - infoHeight - promptHeight - margin) / 2;
    const left = x + size + gap;
    return {
      header, wide, compact, board: { x, y, width: size, height: size * ratio },
      info: { x: left, y: infoY, width: panel, height: infoHeight },
      prompt: { x: left, y: infoY + infoHeight + margin, width: panel, height: promptHeight },
    };
  }

  const compact = h < 655;
  const infoHeight = compact ? 76 : Math.min(122, Math.max(92, h * .14));
  const promptHeight = compact ? 72 : Math.min(110, Math.max(88, h * .12));
  const panel = Math.min(640, w - (compact ? 12 : 24));
  const size = Math.max(1, Math.min(768, w - 5, (space - infoHeight - promptHeight - 14) / ratio));
  const free = space - infoHeight - promptHeight - size * ratio;
  const margin = Math.min(24, free / 5);
  const left = safe.left + (w - panel) / 2;
  const infoY = top + (free - 2 * margin) / 2;
  const y = infoY + infoHeight + margin;
  return {
    header, wide, compact, board: { x: safe.left + (w - size) / 2, y, width: size, height: size * ratio },
    info: { x: left, y: infoY, width: panel, height: infoHeight },
    prompt: { x: left, y: y + size * ratio + margin, width: panel, height: promptHeight },
  };
}
