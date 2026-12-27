// Deterministic identicon (blocky, symmetric) derived from a wallet address.
// Pure + isomorphic — returns an SVG data URI usable as an <img src>. No deps.

function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A stable HSL background/foreground pair for an address. */
export function identiconColors(seed: string): { hue: number; fg: string; bg: string } {
  const hue = fnv1a(seed) % 360;
  return {
    hue,
    fg: `hsl(${hue} 62% 60%)`,
    bg: `hsl(${hue} 30% 16%)`,
  };
}

/**
 * 5x5 mirrored grid of cells, seeded by the address hash. Returns an SVG data
 * URI (percent-encoded so it embeds cleanly in an <img src> or CSS url()).
 */
export function identiconDataUri(seed: string, size = 64): string {
  const grid = 5;
  const cell = size / grid;
  const h = fnv1a(seed);
  const { fg, bg } = identiconColors(seed);

  let rects = "";
  for (let col = 0; col < 3; col++) {
    for (let row = 0; row < grid; row++) {
      // One deterministic bit per (col,row) from the hash.
      const on = ((h >>> ((col * grid + row) % 31)) & 1) === 1;
      if (!on) continue;
      const cols = col === 2 ? [2] : [col, grid - 1 - col];
      for (const c of cols) {
        rects += `<rect x="${(c * cell).toFixed(2)}" y="${(row * cell).toFixed(
          2
        )}" width="${cell.toFixed(2)}" height="${cell.toFixed(2)}" />`;
      }
    }
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<rect width="${size}" height="${size}" fill="${bg}"/>` +
    `<g fill="${fg}">${rects}</g>` +
    `</svg>`;

  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
