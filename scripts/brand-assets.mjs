/**
 * Draws dontbunk's icons and link-preview card from one definition of the mark, so they stay in step
 * with the site:
 *   src/app/icon.svg, src/app/favicon.ico   browser tabs, from sunset to sunrise (Next links them itself)
 *   public/icon-day.svg, public/favicon-day.ico   browser tabs, by day: the same mark on a lime tile.
 *                                           Not in src/app, where Next would link them as well; the tab-icon
 *                                           script (src/app/TabIcon.tsx) swaps the links to these at sunrise
 *   src/app/apple-icon.png                  iPhone home screen (iOS rounds the corners itself)
 *   public/icon-512.png                     the manifest's icon, and the install overlay's
 *   public/icon-512-maskable.png            Android home screen (cropped to a circle or squircle)
 *   public/og-card.png                      link previews on WhatsApp, Telegram, X
 *
 *   node scripts/brand-assets.mjs            writes them in place
 *   node scripts/brand-assets.mjs <folder>   writes them to <folder> instead, to look at first
 *
 * Colors are tokens.css's light scheme, copied, since Satori can't read CSS variables. The card's fonts
 * (Anton and Inter, as on the site) are fetched from Google Fonts cut down to the card's own text, so
 * drawing the card needs a connection.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
// The .js is needed: next has no exports map, so Node's ES module loader won't guess the extension.
import { ImageResponse } from 'next/og.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] ? resolve(process.argv[2]) : null;

const INK = '#111111';
const CREAM = '#f5f2e9'; // --color-ground
const PAPER = '#fffdf7'; // --color-panel
const LIME = '#b7f14a';
const LIME_INK = '#14261c';
const MUTED = '#55555a';

/**
 * The mark: a percent sign made of two squares and a slash, on an ink tile. The first square and the
 * slash are cream and the second square lime, like the header's "dont" and "bunk"; lime only reads on ink.
 * `size` is the tile and `inset` the margin around the mark, both whole pixels, with the mark
 * (size - 2 * inset) a multiple of 10, so the squares' edges land on whole pixels and stay sharp.
 * Without the tile, it's the mark alone, for the card's ink header. `day` is the tab icon for daylight:
 * a lime tile, the first square and slash in LIME_INK, the second square cream with a LIME_INK edge.
 */
function iconSvg(size, inset, { tile = true, day = false } = {}) {
  const mark = size - 2 * inset;
  // Mark units: the mark is drawn in a 100-unit box.
  const at = (units) => +(inset + (units / 100) * mark).toFixed(3);
  const side = (30 / 100) * mark;
  // The slash's ends are cut level with the squares' outer edges, as in a typeset percent sign.
  const slash = [[0, 100], [22, 100], [100, 0], [78, 0]].map(([x, y]) => `${at(x)},${at(y)}`).join(' ');
  const [tileFill, first, second] = day ? [LIME, LIME_INK, CREAM] : [INK, CREAM, LIME];
  const edge = day ? ` stroke="${LIME_INK}" stroke-width="${Math.max(1, size / 60)}"` : '';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
    tile ? `<rect width="${size}" height="${size}" fill="${tileFill}"/>` : '',
    `<rect x="${at(0)}" y="${at(0)}" width="${side}" height="${side}" fill="${first}"/>`,
    `<polygon points="${slash}" fill="${first}"/>`,
    `<rect x="${at(70)}" y="${at(70)}" width="${side}" height="${side}" fill="${second}"${edge}/>`,
    '</svg>',
  ].join('');
}

const dataUri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

async function render(element, width, height, fonts) {
  const response = new ImageResponse(element, { width, height, fonts });
  return Buffer.from(await response.arrayBuffer());
}

const pngFromSvg = (svg, size) => render(h('img', { src: dataUri(svg), width: size, height: size }), size, size);

/** A .ico holding PNGs, one per size: what browsers that skip the SVG ask for at /favicon.ico. */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, index) => {
    const entry = 6 + 16 * index;
    header.writeUInt8(size % 256, entry);
    header.writeUInt8(size % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((image) => image.data)]);
}

/** Google Fonts' TrueType files for `family`, holding only the glyphs in `text`. */
async function googleFont(family, weights, text) {
  const query = `family=${family.replace(/ /g, '+')}${weights ? `:wght@${weights.join(';')}` : ''}&text=${encodeURIComponent(text)}`;
  const response = await fetch(`https://fonts.googleapis.com/css2?${query}`);
  if (!response.ok) throw new Error(`Google Fonts answered ${response.status} for ${family}`);
  const faces = [...(await response.text()).matchAll(/font-weight:\s*(\d+);[^}]*?src:\s*url\(([^)]+)\)\s*format\('(?:truetype|opentype)'\)/g)];
  if (faces.length === 0) throw new Error(`No ${family} file in Google Fonts' answer`);
  return Promise.all(faces.map(async ([, weight, url]) => {
    const file = await fetch(url);
    if (!file.ok) throw new Error(`Google Fonts answered ${file.status} for a ${family} file`);
    return { name: family, weight: Number(weight), style: 'normal', data: await file.arrayBuffer() };
  }));
}

// Every string on the card, by face, so each font is cut down to exactly what it draws.
const CARD = {
  headline: 'Can I bunk today?',
  line: 'Check your safe bunk count in seconds.',
  band: 'Your bunk budget',
  tier: 'Safe',
  number: '79',
  label: ['periods you', 'can bunk'],
};

/** The link preview: the site's ink header, the question, and the answer as the result card shows it. */
function card() {
  const markSize = 50;
  return h('div', { style: { display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: CREAM, color: INK, fontFamily: 'Inter' } },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 20, height: 112, padding: '0 72px', background: INK } },
      h('img', { src: dataUri(iconSvg(markSize, 0, { tile: false })), width: markSize, height: markSize }),
      h('div', { style: { display: 'flex', fontFamily: 'Anton', fontSize: 56, lineHeight: 1, letterSpacing: '0.01em', color: CREAM } },
        'dont', h('span', { style: { color: LIME } }, 'bunk')),
    ),
    h('div', { style: { display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'space-between', padding: '0 72px 6px' } },
      h('div', { style: { display: 'flex', flexDirection: 'column', width: 500 } },
        h('div', { style: { fontFamily: 'Anton', fontSize: 112, lineHeight: 1, letterSpacing: '0.005em' } }, CARD.headline),
        h('div', { style: { marginTop: 26, fontSize: 31, fontWeight: 500, lineHeight: 1.35, color: MUTED, textWrap: 'balance' } }, CARD.line),
      ),
      resultCard(),
    ),
  );
}

function resultCard() {
  const width = 470, height = 290, border = 4, shadow = 12;
  return h('div', { style: { display: 'flex', position: 'relative', width: width + shadow, height: height + shadow } },
    // The hard offset shadow, as on the result and the primary button: ink, no blur.
    h('div', { style: { position: 'absolute', left: shadow, top: shadow, width, height, background: INK } }),
    h('div', { style: { position: 'absolute', left: 0, top: 0, width, height, display: 'flex', flexDirection: 'column', background: PAPER, border: `${border}px solid ${INK}` } },
      h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 62, padding: '0 24px', background: LIME, color: LIME_INK, fontSize: 23, fontWeight: 800 } },
        h('span', null, CARD.band), h('span', null, CARD.tier)),
      h('div', { style: { display: 'flex', alignItems: 'center', flex: 1, gap: 24, padding: '0 28px' } },
        h('div', { style: { fontFamily: 'Anton', fontSize: 170, lineHeight: 1, letterSpacing: '-0.01em' } }, CARD.number),
        h('div', { style: { display: 'flex', flexDirection: 'column', fontSize: 31, fontWeight: 700, lineHeight: 1.2 } },
          ...CARD.label.map((text) => h('span', { key: text }, text))),
      ),
    ),
  );
}

async function main() {
  const anton = CARD.headline + CARD.number + 'dontbunk';
  const inter = [CARD.line, CARD.band, CARD.tier, ...CARD.label].join('');
  const fonts = [...await googleFont('Anton', null, anton), ...await googleFont('Inter', [500, 700, 800], inter)];

  // Favicon: 32 units, the mark 20 of them, so at 16 and 32 px its squares sit on whole pixels.
  const favicon = iconSvg(32, 6);
  const dayFavicon = iconSvg(32, 6, { day: true });
  const tabIco = (svg) => Promise.all([16, 32, 48].map(async (size) => ({ size, data: await pngFromSvg(svg, size) }))).then(ico);
  const files = {
    'src/app/icon.svg': Buffer.from(favicon),
    'src/app/favicon.ico': await tabIco(favicon),
    'public/icon-day.svg': Buffer.from(dayFavicon),
    'public/favicon-day.ico': await tabIco(dayFavicon),
    // iOS rounds the corners and would fill any transparency with black, so this one is a full square.
    'src/app/apple-icon.png': await pngFromSvg(iconSvg(180, 40), 180),
    'public/icon-512.png': await pngFromSvg(iconSvg(512, 116), 512),
    // Android crops this one to a circle or squircle: the mark stays well inside the middle 80%.
    'public/icon-512-maskable.png': await pngFromSvg(iconSvg(512, 136), 512),
    'public/og-card.png': await render(card(), 1200, 630, fonts),
  };

  for (const [path, data] of Object.entries(files)) {
    const target = OUT ? join(OUT, basename(path)) : join(ROOT, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
    console.log(`${target}  ${data.length} bytes`);
  }
}

await main();
