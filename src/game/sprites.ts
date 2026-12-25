import { CHARACTERS } from './characters';
import { CharacterId } from './types';

export const CHARACTER_SHEET_URL =
  '/assets/aistudio/de4522f1-7172-475e-80e7-2bd2a76aa209_2264cbda.jpg';

export interface SpritePair {
  normal: HTMLCanvasElement;
  flash: HTMLCanvasElement;
  dataUrl: string;
}

export interface ZombieSprites {
  walker: SpritePair;
  runner: SpritePair;
  brute: SpritePair;
  spitter: SpritePair;
  boss: SpritePair;
}

export interface GameSpriteLibrary {
  characters: Record<CharacterId, SpritePair>;
  zombies: ZombieSprites;
  loaded: boolean;
}

/**
 * Flood-fills outer white/near-white background from the borders of a quadrant
 * so internal white highlights (hair shine, eyes, pale outfit) stay crisp.
 */
function extractCharacterFromQuadrant(
  srcCanvas: HTMLCanvasElement,
  qx: number,
  qy: number,
  qw: number,
  qh: number
): SpritePair {
  const work = document.createElement('canvas');
  work.width = qw;
  work.height = qh;
  const wctx = work.getContext('2d', { willReadFrequently: true })!;
  wctx.drawImage(srcCanvas, qx, qy, qw, qh, 0, 0, qw, qh);

  const imgData = wctx.getImageData(0, 0, qw, qh);
  const data = imgData.data;

  const isBgLike = (idx: number, threshold: number) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max - min;
    return r >= threshold && g >= threshold && b >= threshold && sat <= 26;
  };

  // Flood fill from all edges of the quadrant
  const visited = new Uint8Array(qw * qh);
  const queue = new Int32Array(qw * qh);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= qw || y >= qh) return;
    const p = y * qw + x;
    if (visited[p]) return;
    const idx = p * 4;
    if (isBgLike(idx, 224)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < qw; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, qh - 1);
  }
  for (let y = 0; y < qh; y++) {
    pushIfBg(0, y);
    pushIfBg(qw - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % qw;
    const y = (p - x) / qw;
    data[p * 4 + 3] = 0;

    pushIfBg(x - 1, y);
    pushIfBg(x + 1, y);
    pushIfBg(x, y - 1);
    pushIfBg(x, y + 1);
  }

  // Secondary edge cleanup: strip very light JPEG fringe pixels touching transparent area
  const fringeToClear: number[] = [];
  for (let y = 1; y < qh - 1; y++) {
    for (let x = 1; x < qw - 1; x++) {
      const p = y * qw + x;
      const idx = p * 4;
      if (data[idx + 3] === 0) continue;
      const touchesAlpha =
        data[((y - 1) * qw + x) * 4 + 3] === 0 ||
        data[((y + 1) * qw + x) * 4 + 3] === 0 ||
        data[(y * qw + (x - 1)) * 4 + 3] === 0 ||
        data[(y * qw + (x + 1)) * 4 + 3] === 0;
      if (touchesAlpha && isBgLike(idx, 195)) {
        fringeToClear.push(p);
      }
    }
  }
  for (const p of fringeToClear) {
    data[p * 4 + 3] = 0;
  }

  wctx.putImageData(imgData, 0, 0);

  // Tight bounding box around remaining pixels
  let minX = qw;
  let minY = qh;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < qh; y++) {
    for (let x = 0; x < qw; x++) {
      if (data[(y * qw + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        found = true;
      }
    }
  }

  if (!found) {
    minX = 0;
    minY = 0;
    maxX = qw - 1;
    maxY = qh - 1;
  }

  const cropW = Math.max(1, maxX - minX + 1);
  const cropH = Math.max(1, maxY - minY + 1);
  const pad = 4;

  const normal = document.createElement('canvas');
  normal.width = cropW + pad * 2;
  normal.height = cropH + pad * 2;
  const nctx = normal.getContext('2d')!;
  nctx.imageSmoothingEnabled = false;
  nctx.drawImage(work, minX, minY, cropW, cropH, pad, pad, cropW, cropH);

  const flash = makeFlashCanvas(normal);

  return {
    normal,
    flash,
    dataUrl: normal.toDataURL('image/png'),
  };
}

function makeFlashCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const flash = document.createElement('canvas');
  flash.width = src.width;
  flash.height = src.height;
  const fctx = flash.getContext('2d')!;
  fctx.drawImage(src, 0, 0);
  fctx.globalCompositeOperation = 'source-in';
  fctx.fillStyle = '#fff5e4';
  fctx.fillRect(0, 0, flash.width, flash.height);
  return flash;
}

/**
 * Draw crisp pixel-matrix sprites on offscreen canvases (for zombies!)
 * matching the charming thick dark outline chibi pixel style of the user's characters.
 */
function buildMatrixSprite(
  rows: string[],
  palette: Record<string, string>,
  scale = 3
): SpritePair {
  const h = rows.length;
  const w = rows[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }

  return {
    normal: canvas,
    flash: makeFlashCanvas(canvas),
    dataUrl: '',
  };
}

function createZombieSprites(): ZombieSprites {
  // Classic cute-spooky pixel walker zombie (thick #1e1820 outline matches player sprites)
  const walkerRows = [
    '....OOOOOOOO....',
    '...OgggggggOO...',
    '..OgGGGGgggggO..',
    '..OgGggGGGGggO..',
    '..OggggggggggO..',
    '..OgEOgEEgOEgO..',
    '..OgRRggggRRgO..',
    '..OggggMMggggO..',
    '...OOgSSSSgOO...',
    '..ObbSSSSSSbbO..',
    '.OgbbSSBBSSbbgO.',
    '.OObbSSSSSSbbOO.',
    '...OSSSSSSSSO...',
    '...OOppOOppOO...',
    '...OppO..OppO...',
    '...OOO....OOO...',
  ];

  const runnerRows = [
    '....OOOOOOOO....',
    '...OppppppppO...',
    '..OpPPPPppppOO..',
    '..OppggggggppO..',
    '..OpgEGGGGGEgO..',
    '..OpgGGGGGGGgO..',
    '..OpgGRMMGRggO..',
    '...OOppppppOO...',
    '..OppppppppppO..',
    '.OgppPPPPPPppgO.',
    '.OOppppppppppOO.',
    '...OdddOOdddO...',
    '...OddO..OddO...',
    '...OOO....OOO...',
  ];

  const bruteRows = [
    '....OOOOOOOOOO....',
    '...OggggggggggO...',
    '..OgGGGGGGGGGGgO..',
    '..OggggggggggggO..',
    '..OgEERggggREEgO..',
    '..OgggggMMgggggO..',
    '..OggMMMMMMMMggO..',
    '.OOgSSSSSSSSSSgOO.',
    'OggSSSSSSSSSSSSggO',
    'OggSSBBBBBBBBSSggO',
    'OggSSSSSSSSSSSSggO',
    'OOgSSSSSSSSSSSSgOO',
    '..OSSSSOOOOSSSSO..',
    '..OggggO..OggggO..',
    '..ObbbbO..ObbbbO..',
    '..OOOOO....OOOOO..',
  ];

  const spitterRows = [
    '....OOOOOOOO....',
    '...OllllllllO...',
    '..OlLLLLLLLLlO..',
    '..OlLggggggLlO..',
    '..OlgEEggEEglO..',
    '..OlgGGllGGglO..',
    '..OllggLLggllO..',
    '...OOllllllOO...',
    '..OllDDDDDDllO..',
    '.OgllDDLLDDllgO.',
    '.OOllDDDDDDllOO.',
    '...OdddOOdddO...',
    '...OddO..OddO...',
    '...OOO....OOO...',
  ];

  const bossRows = [
    '....YY..YY..YY....',
    '...OYYOYYYYOYYO...',
    '...OOOOOOOOOOOO...',
    '..OggggggggggggO..',
    '.OgGGGGGGGGGGGGgO.',
    '.OgggggYYYYgggggO.',
    '.OgRRROgEEgORRRO..',
    '.OggggggggggggggO.',
    '.OggMMMMMMMMMMggO.',
    'OOggMMWWWWWWMMggOO',
    'OggcSSSSSSSSSScggO',
    'OggccSSRRRRSSccggO',
    'OggccSSSSSSSSccggO',
    'OOgccSSSSSSSSccgOO',
    '..OSSSSOOOOSSSSO..',
    '..OggggO..OggggO..',
    '..ObbbbO..ObbbbO..',
    '..OOOOO....OOOOO..',
  ];

  return {
    walker: buildMatrixSprite(
      walkerRows,
      {
        O: '#1e1820',
        g: '#6d9b67',
        G: '#8ec47e',
        E: '#ffef7a',
        R: '#b8424c',
        M: '#2d1c24',
        S: '#4f5d6b',
        B: '#8e3d49',
        b: '#697987',
        p: '#3b4252',
      },
      3
    ),
    runner: buildMatrixSprite(
      runnerRows,
      {
        O: '#1e1820',
        p: '#7c3f63',
        P: '#a95582',
        g: '#7ba67c',
        G: '#9dc797',
        E: '#ff526f',
        R: '#421627',
        M: '#24141d',
        d: '#2f2938',
      },
      3
    ),
    brute: buildMatrixSprite(
      bruteRows,
      {
        O: '#1a151c',
        g: '#507962',
        G: '#6fa27d',
        E: '#ff6e4a',
        R: '#2c171b',
        M: '#26141a',
        S: '#433834',
        B: '#7a5f46',
        b: '#2b2524',
      },
      3.5
    ),
    spitter: buildMatrixSprite(
      spitterRows,
      {
        O: '#181f1a',
        l: '#4e8a4c',
        L: '#9ef24d',
        g: '#709e69',
        G: '#8ebe81',
        E: '#d4ff63',
        D: '#384f3b',
        d: '#253328',
      },
      3
    ),
    boss: buildMatrixSprite(
      bossRows,
      {
        O: '#18121a',
        Y: '#f6c343',
        g: '#4d7a5d',
        G: '#73b37a',
        R: '#ff425c',
        E: '#fff08a',
        M: '#2c121b',
        W: '#f0ead8',
        c: '#6e2e4a',
        S: '#3b3345',
        b: '#231f29',
      },
      4.5
    ),
  };
}

/**
 * Fallback tiny pixel character if image fails to load for any reason
 */
function createFallbackCharacterSprite(accent: string): SpritePair {
  const rows = [
    '...OOOOOOOO...',
    '..OaaaaaaaaO..',
    '.OaAAAAAAAAaO.',
    '.OaffffffffO..',
    '.OafOffOffaO..',
    '.OafffPPfffO..',
    '..OOaaaaaaOO..',
    '.OaaaaaaaaaaO.',
    '.OOaAAAAAAaOO.',
    '...OffOOffO...',
    '...OOO..OOO...',
  ];
  const sp = buildMatrixSprite(
    rows,
    {
      O: '#1e1820',
      a: accent,
      A: '#f8fafc',
      f: '#f5d2be',
      P: '#e89098',
    },
    4
  );
  sp.dataUrl = sp.normal.toDataURL('image/png');
  return sp;
}

export async function loadGameSprites(): Promise<GameSpriteLibrary> {
  const zombies = createZombieSprites();
  const fallbackChars = {} as Record<CharacterId, SpritePair>;
  for (const ch of CHARACTERS) {
    fallbackChars[ch.id] = createFallbackCharacterSprite(ch.accent);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = img.naturalWidth;
        srcCanvas.height = img.naturalHeight;
        const sctx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
        sctx.drawImage(img, 0, 0);

        // Split through the exact center of the white gutters (439..486 X, 249..268 Y on 960x540)
        const halfW = Math.round(img.naturalWidth * 0.481);
        const halfH = Math.round(img.naturalHeight * 0.478);

        const characters = {} as Record<CharacterId, SpritePair>;
        for (const ch of CHARACTERS) {
          const qx = ch.quadrant % 2 === 0 ? 0 : halfW;
          const qy = ch.quadrant < 2 ? 0 : halfH;
          const qw = ch.quadrant % 2 === 0 ? halfW : img.naturalWidth - halfW;
          const qh = ch.quadrant < 2 ? halfH : img.naturalHeight - halfH;
          characters[ch.id] = extractCharacterFromQuadrant(srcCanvas, qx, qy, qw, qh);
        }

        resolve({
          characters,
          zombies,
          loaded: true,
        });
      } catch {
        resolve({
          characters: fallbackChars,
          zombies,
          loaded: false,
        });
      }
    };
    img.onerror = () => {
      resolve({
        characters: fallbackChars,
        zombies,
        loaded: false,
      });
    };
    img.src = CHARACTER_SHEET_URL;
  });
}
