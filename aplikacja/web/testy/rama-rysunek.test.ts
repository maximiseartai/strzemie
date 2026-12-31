import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { polozKlimat } from '@strzemie/klimat';
import type { Uklad } from '@strzemie/uklady';
import { PISMO, poleNachodzi, poleTekstu, szerokoscTekstu } from '../src/ui/etykiety.ts';
import { Liczby } from '../src/uklad/Nakladka.tsx';
import { nazwyWezlow } from '../src/uklad/nazwy.ts';
import { najwieksze, policzObwiednie, wMiejscu } from '../src/uklad/obwiednia.ts';
import { kadruj, rozmiesc } from '../src/uklad/rozmieszczenie.ts';
import { zObwiednia } from '@strzemie/edycja/schematy';
import { obwiedniaPretow, wykresPretow, type WykresNaPrecie } from '../src/uklad/wykres.ts';
import { widziany, wynikRamy, type Obliczona } from '../src/uklad/wynik.ts';
import { ZACZATKI, zbudujZaczatek } from '@strzemie/edycja/zaczatki';

const Z_PRZODU = { az: 0, el: 0 } as const;

const pole = ({ x, y, tekst, kotwica }: WykresNaPrecie['podpisy'][number]) => {
  const szer = szerokoscTekstu(tekst, PISMO);
  const x0 = kotwica === 'start' ? x : kotwica === 'end' ? x - szer : x - szer / 2;

  return { x0, x1: x0 + szer, y0: y - PISMO + 2, y1: y + 2, tekst };
};

function nachodzace(wykresy: readonly WykresNaPrecie[]): string[] {
  const pola = wykresy.flatMap((w) => w.podpisy.map(pole));

  return pola.flatMap((a, i) => pola.slice(i + 1).flatMap((b) => (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1 ? [`${a.tekst} i ${b.tekst}`] : [])));
}

const strzalki = (r: ReturnType<typeof rozmiesc>, id: string) => r.obciazenia.find((o) => o.id === id)!.cienkie.slice(1);

describe('podpisy na wykresach ramy', () => {
  const ramy = [[7.2, 4.8, 3.6], [6, 6, 3], [12, 3, 4], [3, 3, 6]].map(([lewa, prawa, wysokosc]) => zbudujZaczatek('projekt', { lewa: lewa!, prawa: prawa!, wysokosc: wysokosc!, stale: 24, uzytkowe: 15, snieg: 4.8, wiatr: 3.5 }));
  const okna = [[260, 240], [380, 300], [640, 340], [960, 700]] as const;

  it.each(okna)('w oknie %i × %i żadne dwie liczby na siebie nie wchodzą, a największa zostaje', (szer, wys) => {
    for (const u of ramy) {
      const calosc = wynikRamy(u) as Obliczona;
      const o = policzObwiednie(u, 'sgn')!;
      const obwiednia = widziany(u, calosc, 'obwiednia', o) as Obliczona;
      const k = kadruj({ ...u, obciazenia: [] }, { szer, wys }, Z_PRZODU, { telefon: true, nalozone: 64, zWymiarami: false });

      for (const co of ['M', 'V', 'N'] as const) {
        const wykresy = obwiedniaPretow(u, obwiednia, o, k, co, 40);
        expect(nachodzace(wykresy), `${szer}, ${co}`).toEqual([]);
        const najwieksza = Math.abs(obwiednia.naj[co].wartosc).toFixed(1).replace('.', ',').replace(',0', '');
        expect(wykresy.flatMap((w) => w.podpisy.map((q) => q.tekst.replace(/^[-−]/, ''))), `${szer}, ${co}`).toContain(najwieksza);
        expect(nachodzace(wykresPretow(u, widziany(u, calosc, { schemat: 'wiatr1' }, null) as Obliczona, k, co, 40, 'wszystkie'))).toEqual([]);
      }
    }
  });

  it.each(okna)('kratownica w oknie %i × %i: siły w krzyżulcach nie wchodzą na siebie, a największa zostaje', (szer, wys) => {
    for (const rodzaj of ZACZATKI.kratownica.parametry.flatMap((p) => ('opcje' in p ? p.opcje.map((o) => o.wartosc) : []))) for (const pola of [4, 6, 8]) {
      const u = zbudujZaczatek('kratownica', { ...ZACZATKI.kratownica.start, rodzaj, pola });
      const w = wynikRamy(u) as Obliczona;
      const k = kadruj({ ...u, obciazenia: [] }, { szer, wys }, Z_PRZODU, { telefon: szer < 600, nalozone: 64, zWymiarami: false });
      const wykresy = wykresPretow(u, w, k, 'N', 40, 'wszystkie');

      expect(nachodzace(wykresy), `${rodzaj}, ${pola}`).toEqual([]);
      expect(wykresy.flatMap((q) => q.podpisy.map((p) => p.tekst.replace(/^[-−]/, ''))), `${rodzaj}, ${pola}`).toContain(Math.abs(w.naj.N.wartosc).toFixed(1).replace('.', ',').replace(',0', ''));
    }
  });

  it('siła pręta kratownicy stoi przy swoim pręcie, a nie na podporze pod nim', () => {
    const u = zbudujZaczatek('kratownica');
    const k = kadruj({ ...u, obciazenia: [] }, { szer: 358, wys: 300 }, Z_PRZODU, { telefon: true, nalozone: 38, zWymiarami: false });
    const { wezly } = rozmiesc(u, k, true);

    for (const { pret: id, podpisy } of wykresPretow(u, wynikRamy(u) as Obliczona, k, 'N', 14, 'wszystkie')) for (const { x, y } of podpisy) {
      const p = u.prety.find((q) => q.id === id)!;
      const [[ax, ay], [bx, by]] = [wezly.get(p.od)!, wezly.get(p.do)!];
      const L = Math.hypot(bx - ax, by - ay);
      const odSrodka = Math.abs(((x - (ax + bx) / 2) * (bx - ax) + (y - 4 - (ay + by) / 2) * (by - ay)) / L);

      expect(odSrodka, id).toBeLessThanOrEqual(L / 2 + 4);
    }
  });

  it('pręt z największą siłą ma na telefonie litery na obu końcach, bo zdanie nazywa go od nich', () => {
    for (const id of ['kratownica', 'rama', 'rama3d'] as const) {
      const u = { ...zbudujZaczatek(id), obciazenia: [] };
      const w = wynikRamy(zbudujZaczatek(id)) as Obliczona;
      const k = kadruj(u, { szer: 358, wys: 300 }, Z_PRZODU, { telefon: true, nalozone: 22, zWymiarami: false });
      const { od, do: dokad } = u.prety.find((p) => p.id === w.naj.N.pret)!;
      const nazwy = nazwyWezlow(u, k, { ...rozmiesc(u, k, true), podpisy: [] }, new Set([od, dokad]), wykresPretow(u, w, k, 'N', 22, 'wszystkie').flatMap((q) => q.podpisy.map(poleTekstu)));

      expect(nazwy.map((q) => q.wezel), id).toEqual(expect.arrayContaining([od, dokad]));
    }
  });

  it('kropka wskazania leży pod liczbami, więc nie zasłania cyfr', () => {
    const u = ramy[0]!;
    const o = policzObwiednie(u, 'sgn')!;
    const w = widziany(u, wynikRamy(u) as Obliczona, 'obwiednia', o) as Obliczona;
    const k = kadruj({ ...u, obciazenia: [] }, { szer: 380, wys: 300 }, Z_PRZODU, { telefon: true, nalozone: 64, zWymiarami: false });
    const html = renderToStaticMarkup(createElement(Liczby, { u, k, w, wykresy: obwiedniaPretow(u, w, o, k, 'M', 40), m: wMiejscu(u, 'sgn', najwieksze(u, o, 'M')), wysokosc: 40 }));
    expect(html.match(/<text/g)!.length).toBeGreaterThan(8);
    expect(html.indexOf('<circle')).toBeGreaterThan(-1);
    expect(html.lastIndexOf('<circle')).toBeLessThan(html.indexOf('<text'));
  });
});

describe('obciążenia na rysunku', () => {
  const USTAWIENIA = { wysokoscNpm: 100, snieg: { strefa: 2, teren: 'normalny' }, wiatr: { strefa: 1, teren: 'II' }, hala: { dlugosc: 48, rozstaw: 6 } } as const;
  const polozona = polozKlimat(zObwiednia(zbudujZaczatek('rama', { rozpietosc: 12, wysokosc: 5, kalenica: 2, podstawa: 'utwierdzona', snieg: 20, wiatr: 3 })), USTAWIENIA);

  if (!polozona.ok) throw new Error(polozona.powod);

  const rysunek = (schemat: string) => {
    const u: Uklad = { ...polozona.uklad, obciazenia: polozona.uklad.obciazenia.filter((o) => o.przypadek === schemat) };
    const k = kadruj(u, { szer: 900, wys: 500 }, Z_PRZODU, { telefon: false, nalozone: 0, zWymiarami: false });

    return { u, r: rozmiesc(u, k, false) };
  };

  it('wiatr na połaci jest do niej prostopadły, a śnieg pionowy', () => {
    const { u, r } = rysunek('WIATR1');
    const naPolaci = u.obciazenia.filter((o) => 'wzgledem' in o && o.wzgledem === 'preta');
    expect(naPolaci.length).toBeGreaterThan(2);

    for (const o of naPolaci) for (const [x1, y1, x2, y2] of strzalki(r, o.id)) expect(Math.abs((x2 - x1) / (y2 - y1))).toBeCloseTo(2 / 6, 1);
    const snieg = rysunek('SN1');

    for (const o of snieg.u.obciazenia) for (const [x1, , x2] of strzalki(snieg.r, o.id)) expect(Math.abs(x2 - x1)).toBeLessThan(0.2);
  });

  it('ssanie ciągnie na zewnątrz hali, a pola obok siebie stoją w jednym rzędzie', () => {
    const { u, r } = rysunek('WIATR1');
    const [lewy, prawy] = [Math.min(...[...r.wezly.values()].map(([x]) => x)), Math.max(...[...r.wezly.values()].map(([x]) => x))];
    const [G, H] = ['G', 'H'].map((litera) => u.obciazenia.find((o) => o.nazwa === `WIATR1, ${litera}`)!) as [Uklad['obciazenia'][number], Uklad['obciazenia'][number]];
    const E = u.obciazenia.find((o) => o.nazwa === 'WIATR1, E')!;

    for (const [x1, , x2] of strzalki(r, E.id)) { expect(x1).toBeGreaterThan(prawy); expect(x2).toBeGreaterThan(x1); }

    const D = u.obciazenia.find((o) => o.nazwa === 'WIATR1, D')!;

    for (const [, , x2] of strzalki(r, D.id)) expect(x2).toBeLessThan(lewy);
    const podstawa = (id: string) => r.obciazenia.find((o) => o.id === id)!.cienkie[0]!;
    const [g, h] = [podstawa(G.id), podstawa(H.id)];
    expect(Math.abs(g[2] - h[0])).toBeLessThan(1);
    expect(Math.abs(g[3] - h[1])).toBeLessThan(1);
  });

  it('mniejsze obciążenie w tym samym schemacie jest niższe', () => {
    const { u, r } = rysunek('SN2');
    const wysokosc = (id: string) => Math.max(...strzalki(r, id).map(([, y1, , y2]) => Math.abs(y2 - y1)));
    const [pelne, polowa] = u.obciazenia.toSorted((a, b) => ('q1' in b && 'q1' in a ? b.q1 - a.q1 : 0));
    expect(wysokosc(polowa!.id)).toBeLessThan(0.7 * wysokosc(pelne!.id));
  });
});

it('te same siły obok siebie podpisuje tylko tyle razy, ile się mieści', () => {
  const kratownica = zbudujZaczatek('kratownica');
  const sposob = { telefon: true, nalozone: 0, zWymiarami: true };

  const widoczneSily = (szer: number) => {
    const k = kadruj(kratownica, { szer, wys: 558 }, Z_PRZODU, sposob);

    return rozmiesc(kratownica, k, true).podpisy.filter((p) => p.cel.co === 'wartosc' && !p.ukryty).map(poleTekstu);
  };

  const [szeroko, wasko] = [widoczneSily(900), widoczneSily(280)];
  expect(szeroko).toHaveLength(7);
  expect(wasko.length).toBeGreaterThan(1);
  expect(wasko.length).toBeLessThan(7);
  expect(wasko.flatMap((a, i) => wasko.slice(i + 1).filter((b) => poleNachodzi(a, b)))).toEqual([]);
});
