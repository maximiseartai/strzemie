// Zrzut ekranu działającego interfejsu.
//   node narzedzia/zrzut.mjs --port 5321 --out .tmp/zrzuty/scena.png --w 1440 --h 900 --widok 3d
//   --js "kod"     wykonany na stronie przed zrzutem, ma dostęp do window.strzemie (stan projektu i widoku)
//   --hover x,y    najechanie w punkcie, px     --drag x1,y1,x2,y2   przeciągnięcie, zrzut w trakcie
//   --element css  zrzut samego elementu         --dotyk              ekran dotykowy
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { otworzChromium } from './przegladarki/otworz.ts';

const { values: o } = parseArgs({ options: {
  port: { type: 'string', default: '5310' }, out: { type: 'string', default: '.tmp/zrzuty/zrzut.png' },
  w: { type: 'string', default: '1440' }, h: { type: 'string', default: '900' }, widok: { type: 'string' }, js: { type: 'string' },
  hover: { type: 'string' }, drag: { type: 'string' }, element: { type: 'string' }, czekaj: { type: 'string', default: '600' },
  dotyk: { type: 'boolean', default: false }, skala: { type: 'string', default: '1' },
} });

const przegladarka = await otworzChromium(['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']);
const strona = await przegladarka.newPage({
  viewport: { width: Number(o.w), height: Number(o.h) }, deviceScaleFactor: Number(o.skala), hasTouch: o.dotyk, isMobile: o.dotyk,
});
const bledy = [];
strona.on('console', (m) => m.type() === 'error' && bledy.push(m.text()));
strona.on('pageerror', (e) => bledy.push(String(e)));
// Świeża przeglądarka zaczyna od pytania „Co chcesz policzyć?”. Zrzuty zaczynają od belki.
await strona.addInitScript(() => localStorage.getItem('strzemie.roboczy') ?? localStorage.setItem('strzemie.roboczy', 'null'));
await strona.goto(`http://localhost:${o.port}/`);
await strona.waitForFunction(() => 'strzemie' in window);
if (o.widok) await strona.evaluate((widok) => window.strzemie.useWidok.setState({ widok }), o.widok);
if (o.js) await strona.evaluate(o.js);
const punkty = (t) => t.split(',').map(Number);
if (o.hover) await strona.mouse.move(...punkty(o.hover));
if (o.drag) {
  const [x1, y1, x2, y2] = punkty(o.drag);
  await strona.mouse.move(x1, y1);
  await strona.mouse.down();
  await strona.mouse.move(x2, y2, { steps: 12 });
}
await strona.waitForTimeout(Number(o.czekaj));
mkdirSync(dirname(o.out), { recursive: true });
await (o.element ? strona.locator(o.element).first() : strona).screenshot({ path: o.out });
const webgl = await strona.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  return gl ? gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) : 'brak';
});
console.log(JSON.stringify({ plik: o.out, webgl, bledy }, null, 1));
await przegladarka.close();
process.exit(bledy.length ? 1 : 0);
