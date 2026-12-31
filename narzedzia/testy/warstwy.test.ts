import { describe, expect, it } from 'vitest';

import { sprawdzWarstwy, WARSTWA_STOI } from '../lint/warstwy.ts';

const PLIK = 'aplikacja/web/src/a/a.module.css';

const uwagi = (tresc: string, plik = PLIK): string[] => sprawdzWarstwy(plik, () => tresc).map(({ regula, linia }) => `${regula}:${linia}`);

describe('warstwa, która się pojawia, stoi pod palcem', () => {
  it.each([
    ['menu, które rośnie', '.lista[data-starting-style],\n.lista[data-ending-style] {\n  opacity: 0;\n  transform: scale(0.96);\n}', 4],
    ['okno, które zjeżdża', '.okno[data-starting-style] { top: -20px; }', 1],
    ['osobna skala', '.dymek[data-ending-style] {\n  scale: 0.9;\n}', 2],
    ['lista, która się rozwija', '@media (min-width: 1px) {\n  .lista[data-starting-style] {\n    max-height: 0;\n  }\n}', 3],
  ])('odpada: %s', (_, tresc, linia) => {
    expect(uwagi(tresc)).toEqual([`${WARSTWA_STOI}:${linia}`]);
  });

  it.each([
    ['sama przezroczystość', '.lista[data-starting-style] { opacity: 0; }'],
    ['powiadomienie, które ktoś odsuwa palcem', ".p[data-ending-style][data-swipe-direction='right'] { transform: translateX(100%); }"],
    ['okno na środku', '.okno { transform: translate(-50%, -50%); }\n.okno[data-starting-style] { opacity: 0; }'],
    ['ruch w komentarzu', '.lista[data-starting-style] {\n  /* transform: none; */\n  opacity: 0;\n}'],
  ])('przechodzi: %s', (_, tresc) => {
    expect(uwagi(tresc)).toEqual([]);
  });

  it('nie patrzy poza style strony', () => {
    expect(uwagi('.a[data-starting-style] { top: 0; }', 'weryfikacja/a.css')).toEqual([]);
  });
});
