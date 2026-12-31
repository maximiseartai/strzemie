import { createElement, Fragment, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Material, Uklad } from '@strzemie/uklady';
import { sekcjeRamy } from '../src/opis/rama/Rama.tsx';
import { opisRamy } from '../src/opis/rama/tresc.ts';
import { ZalozeniaRamy } from '../src/opis/rama/Zalozenia.tsx';
import { lukiRamy } from '../src/opis/rama/brakuje.ts';
import { doDopisania } from '../src/opis/koniec.tsx';
import { PARAMETRY_RAMY, ramaProjektu } from '@strzemie/edycja/rama-projektu';

const RAMA = ramaProjektu(Object.fromEntries(PARAMETRY_RAMY.map((p) => [p.klucz, Number(p.start)])));

const STAL: Material = { id: 'stal', rodzaj: 'wlasny', nazwa: 'Stal', E: 210_000, G: 81_000, alfaT: 1.2e-5, ciezar: 78.5 };

const zStali = (u: Uklad): Uklad => ({ ...u, materialy: [STAL], prety: u.prety.map((p) => ({ ...p, material: STAL.id })), elementy: [] });

const tekst = (tresc: ReactNode): string => renderToStaticMarkup(createElement(Fragment, null, tresc)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

function kartka(u: Uklad): string {
  const o = opisRamy({ ...u, obwiednia: { ...u.obwiednia, przechyl: 'norma' } });

  return [tekst(createElement(ZalozeniaRamy, { o, szerokosc: 600 })), ...sekcjeRamy(o, { pelne: true, zapisLiter: 'mi' }, 600).map((s) => tekst(s.tresc)), ...doDopisania(lukiRamy(o, new Set(['rama']))).flatMap((d) => d.punkty)].join(' ');
}

describe('kartka ramy', () => {
  it('bez betonu nie mówi o rysach ani o normie żelbetu', () => {
    const stal = kartka(zStali(RAMA));
    expect(stal).toContain('sprężysta, pierwszego rzędu');
    expect(stal).toContain('policzone z wysokości ramy i liczby słupów');
    expect(stal).not.toMatch(/beton|rys\b|1992|5\.2\(/i);
  });

  it('z betonem mówi to, co dotąd', () => {
    const zelbet = kartka(RAMA);
    expect(zelbet).toContain('bez rys w betonie');
    expect(zelbet).toContain('według 5.2(5) i (8) PN-EN 1992-1-1');
  });
});
