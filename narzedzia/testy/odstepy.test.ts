import { describe, expect, it } from 'vitest';

import { ODSTEP, PLIK_SKALI, PROMIEN, RAMKA, sprawdzOdstepy } from '../lint/odstepy.ts';

const PLIK = 'aplikacja/web/src/a/a.module.css';

const reguly = (tresc: string, plik = PLIK): string[] => sprawdzOdstepy(plik, () => tresc).map(({ regula, linia }) => `${regula}:${linia}`);

describe('odstępy, ramki i promienie: co odpada', () => {
  it.each([
    ['odstęp w pikselach', '.a { padding: var(--odstep-rzeczy) 20px; }', `${ODSTEP}:1`],
    ['odstęp w rem', '.a {\n  gap: 0.75rem;\n}', `${ODSTEP}:2`],
    ['odstęp dopisany w calc', '.a { margin-left: calc(var(--odstep-kontrolki) + 3px); }', `${ODSTEP}:1`],
    ['odstęp z obcej zmiennej', '.a { margin-inline: var(--moj-odstep); }', `${ODSTEP}:1`],
    ['dawna nazwa odstępu', '.a { gap: var(--o-2); }', `${ODSTEP}:1`],
    ['procent', '.a { padding-top: 5%; }', `${ODSTEP}:1`],
    ['linia wpisana ręcznie', '.a { border-top: 1px solid color-mix(in oklab, var(--tekst) 15%, var(--tlo)); }', `${RAMKA}:1`],
    ['ramka z cienia', '.a { box-shadow: inset 0 0 0 1px var(--tekst); }', `${RAMKA}:1`],
    ['szerokość ramki', '.a { border-width: 3px; }', `${RAMKA}:1`],
    ['trzeci promień', '.a { border-radius: 10px; }', `${PROMIEN}:1`],
    ['promień jednego rogu', '.a { border-top-left-radius: 0.5rem; }', `${PROMIEN}:1`],
  ])('%s', (_, tresc, uwaga) => {
    expect(reguly(tresc)).toEqual([uwaga]);
  });
});

describe('odstępy, ramki i promienie: co przechodzi', () => {
  it.each([
    ['tokeny, zero i auto', '.a { margin: 0 auto var(--odstep-grupy); padding: var(--odstep-kontrolki) var(--brzeg); gap: 0 var(--odstep-rzeczy); }'],
    ['rachunek na tokenach', '.a { margin: calc(-1 * var(--znak) - 2 * var(--odstep-kontrolki)); padding-bottom: max(var(--odstep-rzeczy), env(safe-area-inset-bottom)); }'],
    ['kartka w milimetrach', '.a { padding: 11mm 18mm 9mm; }'],
    ['linie i ramki ze skali', '.a { border: 0; border-top: var(--linia); outline: var(--obrys); box-shadow: var(--ramka-wybrana), var(--cien); }'],
    ['promienie ze skali', '.a { border-radius: var(--r); }\n.b { border-radius: var(--r-chwyt); }'],
    ['wartość w komentarzu', '.a { /* margin: 3px; */ margin: 0; }'],
    ['właściwość o podobnej nazwie', '.a { border-collapse: collapse; border-color: var(--tekst); outline-offset: -2px; }'],
  ])('%s', (_, tresc) => {
    expect(reguly(tresc)).toEqual([]);
  });

  it('plik ze skalą i style spoza strony', () => {
    expect(reguly('.a { margin: 3px; }', PLIK_SKALI)).toEqual([]);
    expect(reguly('.a { margin: 3px; }', 'aplikacja/pulpit/okno.css')).toEqual([]);
  });
});
