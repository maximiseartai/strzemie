import { describe, expect, it } from 'vitest';

import { RZAD_PRZYCISKOW, sprawdzRzedyPrzyciskow } from '../lint/rzad-przyciskow.ts';

const EKRAN = "import css from './a.module.css';\n\nexport const A = () => (\n  <header className={css.rzad}>\n    <Kopiuj /><Przycisk znak={Table2}>Tabela</Przycisk>\n  </header>\n);\n";

const uwagi = (ekran: string, styl: string, plik = 'aplikacja/web/src/a/A.tsx'): string[] => sprawdzRzedyPrzyciskow(plik, () => ekran, (sciezka) => (sciezka === 'aplikacja/web/src/a/a.module.css' ? styl : '')).map(({ regula, linia }) => `${regula}:${linia}`);

describe('rząd przycisków z napisami się zawija', () => {
  it.each([
    ['sam flex', '.rzad { display: flex; }'],
    ['zawijanie u innej klasy', '.rzad { display: flex; }\n.inna { flex-wrap: wrap; }'],
    ['zawijanie w komentarzu', '.rzad { display: flex; /* flex-wrap: wrap; */ }'],
  ])('odpada: %s', (_, styl) => {
    expect(uwagi(EKRAN, styl)).toEqual([`${RZAD_PRZYCISKOW}:4`]);
  });

  it.each([
    ['zawija się', EKRAN, '.rzad { display: flex; flex-wrap: wrap; }'],
    ['kolumna', EKRAN, '.rzad { display: flex; flex-direction: column; }'],
    ['siatka', EKRAN, '.rzad { display: grid; }'],
    ['jeden przycisk', EKRAN.replace('<Kopiuj />', ''), '.rzad { display: flex; }'],
    ['przyciski z paska u góry chowają słowo', EKRAN.replace('<Kopiuj />', '<Przycisk wariant="cichy" znak={Printer}>Drukuj</Przycisk>'), '.rzad { display: flex; }'],
    ['same znaki mają stałą szerokość', EKRAN.replace('<Kopiuj />', '').replace('<Przycisk znak={Table2}>Tabela</Przycisk>', '<Przycisk znak={Minus} ikona="Mniej" /><Przycisk znak={Plus} ikona="Więcej" />'), '.rzad { display: flex; }'],
  ])('przechodzi: %s', (_, ekran, styl) => {
    expect(uwagi(ekran, styl)).toEqual([]);
  });
});
