/** Stopa jako element układu: zapis w dokumencie, przekrój słupa z pręta i te same wyniki co wprost z silnika. */
import { describe, expect, it } from 'vitest';
import { betonKlasy, OPCJE_STOPY, PARAMETRY_PL, policzStope, SILY_ZEROWE, stalGatunku, WSPOLCZYNNIKI_GRUNTU_PL, zStopa, type SilyStopy } from '@strzemie/silnik';
import {
  GOTOWE, ID_STOPY, nowaStopa, policzStopeUkladu, slupNaPodporach, slupStopy, wczytajDokument, WERSJA_UKLADU, wstawWezel, zbudujGotowy, zmienSlupStopy, zUklad, type ElementStopa, type IdGotowego, type StopaZSilami, type Uklad,
} from '../src/index.ts';

const sily = (V: number, HL = 0, ML = 0): SilyStopy => ({ V, H: { L: HL, B: 0 }, M: { L: ML, B: 0 } });
/** Stopa 2 × 3 m na glinie, UWM Olsztyn, http://pracownicy.uwm.edu.pl/i.dyka/fundament_pliki/stopa-2015.pdf. */
const olsztyn = () => nowaStopa({
  slup: { ksztalt: 'prostokat', L: 600, B: 400 },
  stopa: {
    rodzaj: 'stopa', stopnie: [{ L: 3, B: 2, h: 1 }], przesuniecie: { L: 0, B: 0 }, glebokosc: 1.2, zasypka: 17, poziomSil: 1.2,
    zbrojenie: { otulina: 50, dolem: 'L', L: { liczba: 10, srednica: 16 }, B: { liczba: 10, srednica: 16 } },
  },
  grunt: { rodzaj: 'parametry', ciezar: 20.2, fi: 15.9, c: 21.7, cu: 76.1 },
  sily: [{ id: 'z1', nazwa: 'Zestaw 1', sytuacja: 'trwala', sily: { rodzaj: 'charakterystyczne', stale: sily(783, 76, 6), zmienne: sily(90, 42, 41) } }],
});
const stopaZ = (u: Uklad) => u.elementy![0] as StopaZSilami;
const zeZmiana = (u: Uklad, zmiana: Partial<ElementStopa>): Uklad => ({ ...u, elementy: [{ ...stopaZ(u), ...zmiana }] });

describe('zapis', () => {
  it('stopa przechodzi przez zapis bez zmian, a wersja dokumentu zostaje', () => {
    const u = olsztyn();
    const po = wczytajDokument(JSON.parse(JSON.stringify(u)));
    expect(po).toEqual({ rodzaj: 'uklad', uklad: u });
    expect(WERSJA_UKLADU).toBe(u.wersja);
  });

  it('dokumenty sprzed stopy czytają się tak samo', () => {
    const stare = [...(Object.keys(GOTOWE) as IdGotowego[]).map((id) => zbudujGotowy(id)), slupNaPodporach({ wysokosc: 3, przekroj: { ksztalt: 'prostokat', b: 300, h: 400 }, dol: 'utwierdzony', gora: 'wolny', sily: [{ nazwa: 'A', N: 500 }] })];
    for (const u of stare) {
      const zapis = JSON.stringify(u);
      expect(JSON.stringify(wczytajDokument(JSON.parse(zapis)))).toBe(JSON.stringify({ rodzaj: 'uklad', uklad: JSON.parse(zapis) as unknown }));
    }
  });

  it('węzeł musi istnieć i mieć jedną stopę, a pusta lista sił nie jest brakiem sił', () => {
    const u = olsztyn();
    const zle = (v: unknown) => zUklad.safeParse(v).error?.issues.map((i) => i.message);
    expect(zle(zeZmiana(u, { wezel: 'nie ma' }))).toEqual(['Stopa stopa stoi w węźle nie ma, którego nie ma.']);
    expect(zle({ ...u, elementy: [stopaZ(u), { ...stopaZ(u), id: 'druga' }] })).toEqual(['W węźle podstawa stoją dwie stopy.']);
    expect(zle(zeZmiana(u, { sily: [] }))).toHaveLength(1);
  });

  it('wstawiony węzeł nie rusza stopy', () => {
    const u = olsztyn();
    expect(wstawWezel(u, 'slup', 0.5, 'srodek').elementy).toEqual(u.elementy);
  });
});

describe('obliczenia', () => {
  it('wynik jest ten sam co z danych podanych silnikowi wprost', () => {
    const u = olsztyn();
    const r = policzStopeUkladu(u, ID_STOPY);
    if (!r.ok) throw new Error(r.uwagi[0]!.tresc);
    const e = stopaZ(u);
    expect(r.wynik).toEqual(policzStope({
      stopa: zStopa.parse({ ...e.stopa, slup: { ksztalt: 'prostokat', L: 600, B: 400 } }), grunt: e.grunt, beton: betonKlasy('C25/30'), stal: stalGatunku('B500SP'), ciezar: 25, kruszywo: e.kruszywo,
      parametry: PARAMETRY_PL, wspolczynniki: WSPOLCZYNNIKI_GRUNTU_PL, opcje: OPCJE_STOPY, zestawy: e.sily,
    }));
    // Mimośród z rozwiązania: 0,181 m.
    expect(r.wynik.kombinacje[0]!.charakterystyczne.calkowite.e.L).toBeCloseTo(0.181, 3);
  });

  it('zmieniony współczynnik i opcja nadpisują tylko siebie', () => {
    const r = policzStopeUkladu(zeZmiana(olsztyn(), { wspolczynniki: { gammaRv: 1 }, opcje: { przekroj: 'lico' } }), ID_STOPY);
    if (!r.ok) throw new Error();
    expect(r.dane.wspolczynniki).toEqual({ ...WSPOLCZYNNIKI_GRUNTU_PL, gammaRv: 1 });
    expect(r.dane.opcje).toEqual({ ...OPCJE_STOPY, przekroj: 'lico' });
  });

  it('słup większy od stopy to powód, a nie zepsuty dokument', () => {
    const u = zmienSlupStopy(olsztyn(), { wezel: 'podstawa' }, { ksztalt: 'prostokat', L: 3500, B: 400 });
    expect(zUklad.safeParse(u).success).toBe(true);
    const r = policzStopeUkladu(u, ID_STOPY);
    expect(r).toMatchObject({ ok: false, uwagi: [{ pole: 'stopa.stopnie.0.L', tresc: 'Słup wystaje poza stopę.' }] });
  });
});

describe('przekrój słupa', () => {
  const w = { wezel: 'podstawa' };
  const obrot = (u: Uklad, kat: number): Uklad => ({ ...u, prety: u.prety.map((p) => ({ ...p, obrot: kat })) });

  it.each([0, 90, -90, 180])('obrócony o %i°: odczyt i zmiana są swoimi odwrotnościami', (kat) => {
    const u = obrot(olsztyn(), kat);
    expect(slupStopy(u, w)).toEqual({ ksztalt: 'prostokat', ...(kat % 180 === 0 ? { L: 600, B: 400 } : { L: 400, B: 600 }) });
    const nowy = { ksztalt: 'prostokat', L: 250, B: 700 } as const;
    expect(slupStopy(zmienSlupStopy(u, w, nowy), w)).toEqual(nowy);
  });

  it('koło, a przy innym kształcie zdanie zamiast wyniku', () => {
    const u = zmienSlupStopy(olsztyn(), w, { ksztalt: 'kolo', srednica: 500 });
    expect(slupStopy(u, w)).toEqual({ ksztalt: 'kolo', srednica: 500 });
    expect(policzStopeUkladu(u, ID_STOPY).ok).toBe(true);
    const zPreta = { ...u, przekroje: [{ id: 'slup', rodzaj: 'wlasny' as const, A: 100, I: 1000 }] };
    expect(policzStopeUkladu(zPreta, ID_STOPY)).toMatchObject({ ok: false, uwagi: [{ pole: 'stopa.slup' }] });
  });

  it('w ramie bierze słup, a nie belkę podwalinową, która dochodzi do tego samego węzła', () => {
    const rama = zbudujGotowy('ramaPortalowa');
    const zPodwalina: Uklad = { ...rama, prety: [{ id: 'podwalina', od: 'A0', do: 'B0', przekroj: 'rygiel', material: 'beton' }, ...rama.prety] };
    expect(slupStopy(zPodwalina, { wezel: 'A0' })).toEqual({ ksztalt: 'prostokat', L: 500, B: 300 });
  });
});

it('ława to pasek ściany o długości 1 m', () => {
  const u = olsztyn();
  const e = stopaZ(u);
  const lawa = zmienSlupStopy(zeZmiana(u, { stopa: { ...e.stopa, rodzaj: 'lawa', stopnie: [{ L: 1, B: 0.8, h: 0.4 }] }, sily: [{ ...e.sily[0]!, sily: { rodzaj: 'charakterystyczne', stale: sily(120), zmienne: SILY_ZEROWE } }] }), e, { ksztalt: 'prostokat', L: 1000, B: 240 });
  const r = policzStopeUkladu(lawa, ID_STOPY);
  if (!r.ok) throw new Error(r.uwagi[0]!.tresc);
  expect(r.wynik.przebicie).toBeNull();
  expect(r.wynik.zginanie.L).toBeNull();
});
