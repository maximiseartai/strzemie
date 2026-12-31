/** Ikony ze znaku programu (`aplikacja/web/public/znak.svg`). Puszcza się go tylko po zmianie znaku: `node zasoby/ikony.mjs`. */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { otworzChromium } from '../../../narzedzia/przegladarki/otworz.ts';

const znak = readFileSync(resolve(import.meta.dirname, '../../web/public/znak.svg'), 'utf8');
/** Na Macu ikona ma margines, a jej kwadrat 824 z 1024 punktów, tak jak we wzorze Apple. */
const IKONY = { 'ikona.png': 1024, 'ikona-mac.png': 824 };

const przegladarka = await otworzChromium();
const strona = await przegladarka.newPage({ viewport: { width: 1024, height: 1024 } });
for (const [nazwa, bok] of Object.entries(IKONY)) {
  await strona.setContent(`<style>body{margin:0;display:grid;place-items:center;height:1024px}svg{width:${bok}px;height:${bok}px}</style>${znak}`);
  writeFileSync(resolve(import.meta.dirname, nazwa), await strona.screenshot({ omitBackground: true }));
}
await przegladarka.close();
