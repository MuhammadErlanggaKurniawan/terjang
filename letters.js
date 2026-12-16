// Road-marking letters, drawn for this app: straight runs of paint with cut corners, stretched so a rider can read
// them from the saddle. Each letter is built at its real pixel size, so strokes stay even however far it is stretched.

const path = (...parts) => parts.flat().join('');
const M = (x, y) => `M${x.toFixed(1)} ${y.toFixed(1)}`;
const L = (...xy) => Array.from({ length: xy.length / 2 }, (_, i) => `L${xy[2 * i].toFixed(1)} ${xy[2 * i + 1].toFixed(1)}`);

// w, h: the letter. s: stem width. b: bar height. c, d: outer corner cut. i, j: inner corner cut.
const SHAPES = {
  A: ({ w, h, s, b, c, d, i, j }) => path(
    M(c, 0), L(w - c, 0, w, d, w, h, w - s, h, w - s, h * 0.66, s, h * 0.66, s, h, 0, h, 0, d), 'Z',
    M(s + i, b), L(w - s - i, b, w - s, b + j, w - s, h * 0.66 - b, s, h * 0.66 - b, s, b + j), 'Z'),
  B: ({ w, h, s, b, c, d, i, j }) => path(
    M(0, 0), L(w - c, 0, w, d, w, h * 0.42, w - c * 0.7, h * 0.48, w, h * 0.54, w, h - d, w - c, h, 0, h), 'Z',
    M(s, b), L(w - s - i, b, w - s, b + j, w - s, h * 0.48 - b / 2 - j, w - s - i, h * 0.48 - b / 2, s, h * 0.48 - b / 2), 'Z',
    M(s, h * 0.48 + b / 2), L(w - s - i, h * 0.48 + b / 2, w - s, h * 0.48 + b / 2 + j, w - s, h - b - j, w - s - i, h - b, s, h - b), 'Z'),
  C: ({ w, h, s, b, c, d, i, j }) => path(
    M(c, 0), L(w - c, 0, w, d, w, h * 0.32, w - s, h * 0.32, w - s, b + j, w - s - i, b, s + i, b, s, b + j, s, h - b - j,
      s + i, h - b, w - s - i, h - b, w - s, h - b - j, w - s, h * 0.68, w, h * 0.68, w, h - d, w - c, h, c, h, 0, h - d, 0, d), 'Z'),
  E: ({ w, h, s, b }) => path(
    M(0, 0), L(w, 0, w, b, s, b, s, h * 0.48 - b / 2, w * 0.86, h * 0.48 - b / 2, w * 0.86, h * 0.48 + b / 2, s, h * 0.48 + b / 2,
      s, h - b, w, h - b, w, h, 0, h), 'Z'),
  G: ({ w, h, s, b, c, d, i, j }) => path(
    M(c, 0), L(w - c, 0, w, d, w, h * 0.3, w - s, h * 0.3, w - s, b + j, w - s - i, b, s + i, b, s, b + j, s, h - b - j,
      s + i, h - b, w - s - i, h - b, w - s, h - b - j, w - s, h * 0.52 + b, w * 0.5, h * 0.52 + b, w * 0.5, h * 0.52, w, h * 0.52,
      w, h - d, w - c, h, c, h, 0, h - d, 0, d), 'Z'),
  J: ({ w, h, s, b, c, d, i, j }) => path(
    M(w, 0), L(w, h - d, w - c, h, c, h, 0, h - d, 0, h * 0.68, s, h * 0.68, s, h - b - j, s + i, h - b, w - s - i, h - b,
      w - s, h - b - j, w - s, 0), 'Z'),
  M: ({ w, h, s }) => path(
    M(0, 0), L(s, 0, w / 2, h * 0.36, w - s, 0, w, 0, w, h, w - s, h, w - s, h * 0.34, w / 2, h * 0.7, s, h * 0.34, s, h, 0, h), 'Z'),
  N: ({ w, h, s }) => path(
    M(0, 0), L(s, 0, w - s, h * 0.58, w - s, 0, w, 0, w, h, w - s, h, s, h * 0.42, s, h, 0, h), 'Z'),
  R: ({ w, h, s, b, c, d, i, j }) => path(
    M(0, 0), L(w - c, 0, w, d, w, h * 0.44, w - c * 0.7, h * 0.52, w, h * 0.6, w, h, w - s, h, w - s, h * 0.56 + j, w - s - i, h * 0.56,
      s, h * 0.56, s, h, 0, h), 'Z',
    M(s, b), L(w - s - i, b, w - s, b + j, w - s, h * 0.56 - b - j, w - s - i, h * 0.56 - b, s, h * 0.56 - b), 'Z'),
  S: ({ w, h, s, b, c, d, i, j }) => path(
    M(c, 0), L(w - c, 0, w, d, w, h * 0.3, w - s, h * 0.3, w - s, b + j, w - s - i, b, s + i, b, s, b + j, s, h * 0.48 - b / 2 - j,
      s + i, h * 0.48 - b / 2, w - c, h * 0.48 - b / 2, w, h * 0.48 - b / 2 + d, w, h - d, w - c, h, c, h, 0, h - d, 0, h * 0.7,
      s, h * 0.7, s, h - b - j, s + i, h - b, w - s - i, h - b, w - s, h - b - j, w - s, h * 0.48 + b / 2 + j, w - s - i, h * 0.48 + b / 2,
      c, h * 0.48 + b / 2, 0, h * 0.48 + b / 2 - d, 0, d), 'Z'),
  T: ({ w, h, s, b }) => path(M(0, 0), L(w, 0, w, b, (w + s) / 2, b, (w + s) / 2, h, (w - s) / 2, h, (w - s) / 2, b, 0, b), 'Z'),
  U: ({ w, h, s, b, c, d, i, j }) => path(
    M(0, 0), L(s, 0, s, h - b - j, s + i, h - b, w - s - i, h - b, w - s, h - b - j, w - s, 0, w, 0, w, h - d, w - c, h, c, h, 0, h - d), 'Z'),
};

export function letterPath(letter, w, h) {
  const s = Math.min(w * 0.3, h * 0.24);
  const b = Math.min(s * 1.5, h * 0.17);
  return SHAPES[letter]({ w, h, s, b, c: s * 0.6, d: b * 0.9, i: s * 0.3, j: b * 0.45 });
}

/** Fills `box` with `word`, edge to edge, one <svg> per letter so each can be painted in turn. */
export function paintWord(box, word) {
  const { width, height } = box.getBoundingClientRect();
  const gap = Math.max(4, width * 0.014);
  const w = (width - gap * (word.length - 1)) / word.length;
  box.style.gap = `${gap}px`;
  box.innerHTML = [...word].map((letter, i) =>
    `<svg width="${w}" height="${height}" viewBox="0 0 ${w} ${height}" style="--i:${i}"><path fill-rule="evenodd" d="${letterPath(letter, w, height)}"/></svg>`).join('');
}
