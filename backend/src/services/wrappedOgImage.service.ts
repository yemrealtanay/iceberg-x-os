/**
 * The picture a shared Wrapped link shows on LinkedIn, X, WhatsApp and Slack:
 * 1200×630, the Wrapped's magenta, the Cube's first name and three of their
 * numbers. Same privacy line as the Wrapped itself: counts and a peer title,
 * never mission titles, scores or feedback.
 *
 * satori lays the card out and turns its text into paths, resvg (WebAssembly,
 * so no native binary to match the server) paints it to PNG.
 */
import fs from 'fs';
import path from 'path';
import satori from 'satori';
import { Resvg, initWasm } from '@resvg/resvg-wasm';
import type { CubeWrapped, WrappedCard, WrappedCardId } from './wrapped.service';

export const OG_SIZE = { width: 1200, height: 630 };

const MAGENTA = '#e6007e';
const INK = '#111111';
const BLUSH = '#ff99cc';
const SHAPE = '#ff4da6';
const PAD = { x: 60, top: 48, bottom: 52 };

/** The numbers worth leading with, best first. `level` is a word, not a number, so it never makes a tile. */
const TILE_ORDER: WrappedCardId[] = ['missions', 'shipped', 'demo_days', 'badges', 'mvcubes', 'quests', 'webinars', 'community', 'updates', 'rhythm'];

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

function tileLabel(card: WrappedCard): string {
  const v = card.value;
  switch (card.id) {
    case 'missions': return plural(v, 'mission');
    case 'shipped': return 'into the product';
    case 'demo_days': return `${plural(v, 'demo day')} on stage`;
    case 'badges': return plural(v, 'badge');
    case 'mvcubes': return plural(v, 'MVCubes award');
    case 'quests': return plural(v, 'quest');
    case 'webinars': return plural(v, 'webinar');
    case 'community': return plural(v, 'forum post');
    case 'updates': return plural(v, 'update');
    case 'rhythm': return 'active days';
    default: return '';
  }
}

export function pickTiles(cards: WrappedCard[]): WrappedCard[] {
  return TILE_ORDER.map(id => cards.find(c => c.id === id)).filter((c): c is WrappedCard => !!c).slice(0, 3);
}

// ---------------------------------------------------------------------------
// Assets, loaded once.

let ready: Promise<{ fonts: Parameters<typeof satori>[1]['fonts']; logo: string | null }> | null = null;

function assets() {
  ready ??= (async () => {
    const wasm = fs.readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm'));
    await initWasm(wasm);

    // latin-ext carries ş, ğ, ı and İ. satori only falls back between families,
    // so it is a family of its own, listed after Manrope wherever text is set.
    const dir = path.join(path.dirname(require.resolve('@fontsource/manrope/LICENSE')), 'files');
    const font = (subset: 'latin' | 'latin-ext', weight: 600 | 800) => ({
      name: subset === 'latin' ? 'Manrope' : 'Manrope Ext',
      weight,
      style: 'normal' as const,
      data: fs.readFileSync(path.join(dir, `manrope-${subset}-${weight}-normal.woff`)),
    });
    const fonts = [font('latin', 800), font('latin-ext', 800), font('latin', 600), font('latin-ext', 600)];

    // The built frontend, beside backend/ both in the repo and in the image.
    let logo: string | null = null;
    try {
      const svg = fs.readFileSync(path.resolve(__dirname, '../../../frontend/dist/images/brand/iceberg-x-lockup-light.svg'));
      logo = `data:image/svg+xml;base64,${svg.toString('base64')}`;
    } catch {
      /* no frontend build next to us: the card simply goes without the logo */
    }
    return { fonts, logo };
  })();
  ready.catch(() => (ready = null));
  return ready;
}

// ---------------------------------------------------------------------------
// Layout. satori reads React-shaped objects; this keeps the backend free of JSX.

type Node = { type: string; props: Record<string, unknown> };
function h(type: string, style: Record<string, unknown>, ...children: (Node | string | null | false)[]): Node {
  const kids = children.filter((c): c is Node | string => c !== null && c !== false);
  return { type, props: { style: { display: 'flex', ...style }, children: kids.length === 1 ? kids[0] : kids } };
}

/** The largest size, up to `max`, at which `text` fits `width` pixels of uppercase Manrope 800. */
function fit(text: string, max: number, width: number): number {
  return Math.max(48, Math.min(max, Math.floor(width / (Math.max(text.length, 1) * 0.72))));
}

function compact(n: number): string {
  return n >= 10000 ? `${Math.round(n / 1000)}k` : n.toLocaleString('en-GB');
}

function card(wrapped: CubeWrapped, logo: string | null): Node {
  const { cube, year } = wrapped;
  const name = `${cube.first_name.toUpperCase()}’S`;
  const tiles = pickTiles(wrapped.cards);
  const nameSize = fit(name, 112, 820);
  const tileColours = [
    { bg: INK, fg: '#ffffff', label: 'rgba(255,255,255,0.8)' },
    { bg: '#ffffff', fg: INK, label: '#374151' },
    { bg: BLUSH, fg: INK, label: '#2b1020' },
  ];

  return h(
    'div',
    { width: OG_SIZE.width, height: OG_SIZE.height, background: MAGENTA, color: '#ffffff', fontFamily: 'Manrope, Manrope Ext', position: 'relative', overflow: 'hidden' },

    // Flat shapes, like the slides. Positioned boxes paint over unpositioned
    // ones, so the content below sits in a positioned layer of its own.
    h('div', { position: 'absolute', right: -170, top: -190, width: 520, height: 520, borderRadius: 9999, background: SHAPE }),
    h('div', { position: 'absolute', right: 60, top: 190, width: 210, height: 210, borderRadius: 9999, border: `24px solid ${BLUSH}` }),

    h(
      'div',
      // satori adds padding to a box's width and height, so the margins are the box's position instead.
      { position: 'absolute', left: PAD.x, top: PAD.top, width: OG_SIZE.width - 2 * PAD.x, height: OG_SIZE.height - PAD.top - PAD.bottom, flexDirection: 'column', justifyContent: 'space-between' },

      // Top row: Cube number and the logo. The logo's X is magenta, so it sits on ink.
      h(
        'div',
        { justifyContent: 'space-between', alignItems: 'center' },
        h('div', { background: INK, color: '#ffffff', fontSize: 26, fontWeight: 800, letterSpacing: 2, padding: '10px 22px', borderRadius: 9999 }, `CUBE #${cube.cube_number}`),
        h(
          'div',
          { background: INK, padding: '12px 24px', borderRadius: 9999 },
          logo ? { type: 'img', props: { src: logo, width: 196, height: 55, style: { width: 196, height: 55 } } } : h('div', { fontSize: 30, fontWeight: 800 }, 'ICEBERG X'),
        ),
      ),

      // The headline.
      h(
        'div',
        { flexDirection: 'column', fontWeight: 800 },
        h('div', { fontSize: nameSize, lineHeight: `${Math.round(nameSize * 0.98)}px`, letterSpacing: -2 }, name),
        h('div', { fontSize: 112, lineHeight: '110px', letterSpacing: -2, alignItems: 'baseline' }, h('span', { color: INK }, String(year)), h('span', { fontSize: 56, marginLeft: 22, letterSpacing: 0 }, 'WRAPPED')),
        wrapped.archetype
          ? h('div', { marginTop: 16, fontSize: 28, fontWeight: 600, alignItems: 'center' }, 'aka', h('span', { marginLeft: 12, background: '#ffffff', color: INK, fontWeight: 800, padding: '4px 16px', borderRadius: 12, textTransform: 'uppercase' }, wrapped.archetype.label))
          : null,
      ),

      // Three numbers along the bottom.
      h(
        'div',
        { gap: 22 },
        ...tiles.map((t, i) => {
          const c = tileColours[i]!;
          return h(
            'div',
            { flex: 1, flexDirection: 'column', background: c.bg, color: c.fg, borderRadius: 26, padding: '16px 26px', transform: `rotate(${[-1.5, 1, -0.8][i]}deg)` },
            h('div', { fontSize: 62, fontWeight: 800, lineHeight: '64px' }, compact(t.value)),
            h('div', { fontSize: 22, fontWeight: 600, color: c.label, marginTop: 6 }, tileLabel(t)),
          );
        }),
      ),
    ),
  );
}

// ---------------------------------------------------------------------------

const cache = new Map<string, { png: Buffer; at: number }>();
const CACHE_MS = 60 * 60 * 1000;
const CACHE_MAX = 300;

/** A PNG rendered for this Cube and year in the last hour, if there is one. */
export function cachedOgImage(cubeNumber: string, year: number): Buffer | null {
  const hit = cache.get(`${cubeNumber}:${year}`);
  return hit && Date.now() - hit.at < CACHE_MS ? hit.png : null;
}

/** Renders the Wrapped's link-preview PNG and keeps it for an hour. */
export async function renderOgImage(wrapped: CubeWrapped): Promise<Buffer> {
  const { fonts, logo } = await assets();
  const svg = await satori(card(wrapped, logo) as Parameters<typeof satori>[0], { ...OG_SIZE, fonts });
  const png = Buffer.from(new Resvg(svg, { fitTo: { mode: 'width', value: OG_SIZE.width } }).render().asPng());

  const key = `${wrapped.cube.cube_number}:${wrapped.year}`;
  cache.delete(key);
  cache.set(key, { png, at: Date.now() });
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return png;
}
