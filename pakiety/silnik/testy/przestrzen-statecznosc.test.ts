/** Stateczność boczna, 5.9: moment krytyczny, drugi rząd i to, kiedy wolno je pominąć. Przykłady Petersena oraz Pauliego i Bellmanna (research/11, p. 3). */
import { describe, expect, it } from 'vitest';
import type { Projekt } from '../src/index.ts';
import { drugiRzadBoczny, momentKrytyczny, sztywnoscBoczna } from '../src/sgn/statecznosc.ts';
import { liniowe, policz, swobodna } from './pomoc.ts';
import { modelZ, przyklad, wKierunku, zgodne } from './przestrzen-pomoc.ts';

describe('moment krytyczny', () => {
  it('Petersen, HEB 800 na 15 m: obciążenie na górze, w osi i na dole', () => {
    const { d, w } = przyklad('ST-PET-HEB800');
    const L = d('L');
    const s = { EIz: d('E') * d('I_z'), GIt: d('G') * d('I_t') };
    const qcr = (zg: number) => (8 * momentKrytyczny(s, L, zg)) / L ** 2;
    // Pomijamy skręcanie skrępowane: w żelbecie jest pomijalne, a w tym stalowym dwuteowniku daje do 19%. Zawsze wychodzi mniej.
    for (const [nazwa, zg] of [['q_cr_gora', 400], ['q_cr_os', 0], ['q_cr_dol', -400]] as const) {
      expect(qcr(zg), nazwa).toBeLessThan(w[nazwa]!);
      zgodne(qcr(zg), w[nazwa]!, 19, nazwa);
    }
    // Ze skręcaniem skrępowanym ten sam wzór trafia w wynik ze źródła do 6%.
    const zSkrepowaniem = { ...s, GIt: s.GIt + (Math.PI ** 2 * d('E') * d('I_w')) / L ** 2 };
    zgodne((8 * momentKrytyczny(zSkrepowaniem, L, 0)) / L ** 2, w['q_cr_os']!, 6);
  });

  it('sztywność w bok bierze tylko strefę ściskaną, a sześcian zmiennej szerokości całkuje dokładnie', () => {
    const E = modelZ({ ksztalt: 'prostokat', b: 200, h: 1000 }).beton.Ecm / 1.2;
    zgodne(sztywnoscBoczna(modelZ({ ksztalt: 'prostokat', b: 200, h: 1000 }), 300, 'dol').EIz, (E * 300 * 200 ** 3) / 12, 1e-9);
    const trapez = modelZ({ ksztalt: 'trapezowy', bg: 400, bd: 200, h: 1000 });
    // ∫b³/12 dy dla b od 400 do 300 na 500 mm = 500·(400⁴ - 300⁴)/(4·100·12).
    zgodne(sztywnoscBoczna(trapez, 500, 'dol').EIz, (E * 500 * (400 ** 4 - 300 ** 4)) / (4 * 100 * 12), 1e-9);
  });
});

describe('drugi rząd', () => {
  it('Pauli i Bellmann: moment na podporze widełkowej T = V·l/300 to górne oszacowanie, a dokładny wynik jest niższy', () => {
    const { w } = przyklad('ST-PAU-widelki');
    const [L, V] = [25_000, w['V_Ed']! * 1e3];
    const M = (V * L) / 4;
    // Bardzo sztywna belka: zostaje samo wygięcie wstępne o kształcie sinusa. Prosta reguła zakłada, że cały ciężar jest przesunięty o l/300.
    const r = drugiRzadBoczny({ EIz: 1e30, GIt: 1e30 }, M, L, L, 0);
    zgodne(r.wzmocnienie, 1, 1e-6);
    expect(r.T / 1e6).toBeLessThan(w['T_Ed']!);
    // Średnia z sinusa to 2/π.
    zgodne(r.T / 1e6, (w['T_Ed']! * 2) / Math.PI, 0.1);
    // Źródło ma z obliczenia drugiego rzędu 33,3 kNm dla łuku parabolicznego i sztywności tamtego dźwigara.
    expect(r.T / 1e6).toBeGreaterThan(33.3);
  });

  it('przy momencie krytycznym ugięcie rośnie bez granicy', () => {
    const s = { EIz: 2e13, GIt: 8e12 };
    const Mcr = momentKrytyczny(s, 12_000, 300);
    expect(drugiRzadBoczny(s, 0.5 * Mcr, 12_000, 12_000, 300).wzmocnienie).toBeCloseTo(4 / 3, 9);
    expect(drugiRzadBoczny(s, Mcr, 12_000, 12_000, 300).Mbok).toBe(Infinity);
  });
});

describe('kiedy wolno pominąć', () => {
  const belka = (b: number, h: number, L: number, zmien: (p: Projekt) => void = () => {}) =>
    policz(swobodna(L, [liniowe('g', 'G', 5, 0, L)], (p) => { p.przekroj = { ksztalt: 'prostokat', b, h }; p.ciezarWlasny = true; zmien(p); }));

  it('płatew Pauliego i Bellmanna: do szerokości 250 mm trzeba liczyć, powyżej wystarcza warunek uproszczony', () => {
    const { d, w } = przyklad('ST-PAU-platew');
    const [L, h] = [d('l_0t') / 1000, d('h')];
    const b = w['b_wym']!;
    expect(belka(b + 2, h, L).analiza.sprawdzenia.some((s) => s.id === 'statecznoscBoczna')).toBe(false);
    expect(belka(b - 2, h, L).jedno('statecznoscBoczna').status).toBe('spelnione');
    expect(belka(b - 2, h, L).jedno('smukloscBoczna').status).toBe('nieDotyczy');
  });

  it('strop zdejmuje problem, a bardzo smukła belka nie przechodzi i dostaje radę', () => {
    const smukla = belka(100, 1200, 16);
    const s = smukla.jedno('statecznoscBoczna');
    expect(s.status).toBe('przekroczone');
    expect(s.opis).toMatch(/Podeprzyj ją z boku/);
    expect(smukla.analiza.sprawdzenia.every((q) => !/nie policzy|nie umie/.test(q.opis))).toBe(true);
    expect(belka(100, 1200, 16, (p) => { p.belka.stezonaZBoku = true; }).analiza.sprawdzenia.some((q) => q.id === 'statecznoscBoczna')).toBe(false);
  });

  it('wiatr z boku dokłada się do momentu z drugiego rzędu', () => {
    const wiatr = (q: number) => belka(180, 900, 12, (p) => { if (q > 0) p.obciazenia.push(wKierunku(liniowe('w', 'wiatr', q, 0, 12), { kat: 90 })); }).jedno('statecznoscBoczna').wytezenie;
    expect(wiatr(1)).toBeGreaterThan(wiatr(0));
  });
});
