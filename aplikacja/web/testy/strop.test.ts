/** Strop w projekcie: co zastępuje, kiedy liczy się od nowa i przed jaką pomyłką ostrzega. */
import { beforeEach, describe, expect, it } from 'vitest';
import { MATERIALY_WARSTW, nowyProjekt, projektStartowy, zProjekt, type Obciazenie, type Projekt, type Strop } from '@strzemie/silnik';
import { dodajObciazenie, usun, zmienDlugosc } from '../src/dane/edycja.ts';
import { STRESZCZENIE } from '../src/dane/opisy.ts';
import { cofnij, otworzProjekt, useProjekt, zmienProjekt } from '../src/stan/projekt.ts';
import { dodajStrop, obciazeniaZeStropu, pilnujStropow, zeStropem } from '../src/strop/edycja.ts';
import { rachunek } from '../src/strop/rachunek.ts';
import { uwagiStropu } from '../src/strop/uwagi.ts';

const stropZ = (p: Projekt): Strop => {
  const o = p.obciazenia.find((v) => v.rodzaj === 'liniowe' && v.zeStropu);
  return o?.rodzaj === 'liniowe' && o.zeStropu ? o.zeStropu.strop : expect.fail('nie ma stropu');
};
const zPlyta = (p: Projekt, szerokosc = 4): Projekt => zeStropem(p, { ...stropZ(p), rozklad: { rodzaj: 'krzyzowo', szerokosc, obustronnie: true } });
const odcinki = (p: Projekt) => p.obciazenia.flatMap((o) => (o.rodzaj === 'liniowe' && o.zeStropu?.czesc === 'stale' ? [[o.x1, o.x2]] : []));

describe('dodanie stropu', () => {
  it('zastępuje obciążenia, z którymi program otwiera belkę, a dopisane i zmienione zostawia', () => {
    const start = projektStartowy();
    const { projekt, id } = dodajStrop(start);
    expect(projekt.obciazenia.map((o) => o.nazwa)).toEqual(['Strop, stałe', 'Strop, użytkowe', 'Słup na belce']);
    expect(projekt.obciazenia[0]!.id).toBe(id);
    expect(zProjekt.safeParse(projekt).success).toBe(true);

    const zmienione: Projekt = { ...start, obciazenia: start.obciazenia.map((o) => (o.id === 'q-g' ? { ...o, q1: 14, q2: 14 } as Obciazenie : o)) };
    expect(dodajStrop(zmienione).projekt.obciazenia.map((o) => o.nazwa)).toEqual(['Warstwy stropu', 'Strop, stałe', 'Strop, użytkowe', 'Słup na belce']);
  });

  it('drugi strop stoi obok pierwszego, a każdy jest jedną pozycją i usuwa się w całości', () => {
    const dwa = zPlyta(dodajStrop(dodajStrop({ ...nowyProjekt(), obciazenia: [] }).projekt).projekt);
    expect(new Set(dwa.obciazenia.map((o) => o.id)).size).toBe(6 + 2);
    expect(STRESZCZENIE.obciazenia(dwa)).toBe('2');
    const bezPierwszego = usun(dwa, { rodzaj: 'obciazenie', id: 'strop-1-q-2' });
    expect(bezPierwszego.obciazenia.map((o) => o.nazwa)).toEqual(['Strop 2, stałe', 'Strop 2, użytkowe']);
  });

  it('nie przekracza największej liczby obciążeń w projekcie', () => {
    let p = dodajStrop({ ...nowyProjekt(), obciazenia: [] }).projekt;
    while (p.obciazenia.length < 38) p = dodajObciazenie(p, 'sila', 1).projekt;
    expect(zPlyta(p)).toBe(p);
  });
});

describe('zmiana belki', () => {
  pilnujStropow();
  beforeEach(() => otworzProjekt(zPlyta(dodajStrop(projektStartowy()).projekt), null));
  const projekt = () => useProjekt.getState().projekt;

  it('rozkład z płyty idzie za podporą i długością, a cofnięcie jest jednym krokiem', () => {
    expect(odcinki(projekt())).toEqual([[0, 2], [2, 4], [4, 6]]);
    // Podporę przesuwa także bryła, która o stropie nie wie. Przęsło 5 m i wspornik 1 m.
    zmienProjekt((p) => ({ ...p, belka: { ...p.belka, podpory: p.belka.podpory.map((s) => (s.id === 'B' ? { ...s, x: 5 } : s)) } }));
    expect(odcinki(projekt())).toEqual([[0, 2], [2, 3], [3, 5], [5, 6]]);
    cofnij();
    expect(odcinki(projekt())).toEqual([[0, 2], [2, 4], [4, 6]]);
    zmienProjekt((p) => zmienDlugosc(p, 8));
    expect(odcinki(projekt())).toEqual([[0, 2], [2, 6], [6, 8]]);
  });

  it('wartości zmienionej wprost na belce nie nadpisuje', () => {
    zmienProjekt((p) => ({ ...p, obciazenia: p.obciazenia.map((o) => (o.id === 'strop-1-g-2' ? { ...o, q1: 50, q2: 50 } as Obciazenie : o)) }));
    zmienProjekt((p) => zmienDlugosc(p, 8));
    expect(obciazeniaZeStropu(projekt(), 'strop-1').find((o) => o.id === 'strop-1-g-2')).toMatchObject({ q1: 50, q2: 50 });
  });
});

describe('rachunek i ostrzeżenia', () => {
  const p = dodajStrop(projektStartowy()).projekt;
  const zelbet = (grubosc: number) => ({ ...MATERIALY_WARSTW[0], grubosc });
  const tresc = (z: Partial<Strop>, q: Projekt = p) => uwagiStropu({ ...stropZ(p), ...z }, q).map((u) => u.tresc).join(' ');

  it('pokazuje działanie, także ze współczynnikiem αA', () => {
    // 5 m × 6 m = 30 m², αA = 5/7·0,7 + 10/30 = 0,83.
    const wiersze = rachunek({ ...stropZ(p), redukcja: true }, p.belka, obciazeniaZeStropu(p, 'strop-1'));
    expect(wiersze.map((w) => `${w.dzialanie} = ${w.wynik}`.replaceAll(/[\u202f\u00a0]/g, ' '))).toEqual([
      '6,06 kN/m² · 5,00 m = 30,3 kN/m', '0,83 · 2,80 kN/m² · 5,00 m = 11,7 kN/m',
    ]);
  });

  it('ostrzega przed grubością w centymetrach i przed stropem bez płyty', () => {
    expect(tresc({})).toBe('');
    expect(tresc({ warstwy: [zelbet(18)] })).toMatch(/18\u202fmm.*milimetrach/);
    expect(tresc({ warstwy: [MATERIALY_WARSTW[2]] })).toMatch(/Brakuje płyty/);
    expect(tresc({ warstwy: [{ nazwa: 'DZ-3', g: 2.6 }] })).toBe('');
  });

  it('mówi, ile półka belki teowej liczy się podwójnie', () => {
    // (1,00 − 0,25) m · 0,12 m · 25 kN/m³ = 2,25 kN/m.
    const teowa: Projekt = { ...p, przekroj: { ksztalt: 'teowy', bw: 250, h: 600, bf: 1000, hf: 120, polka: 'gora' } };
    expect(tresc({}, teowa)).toMatch(/2,3\u202fkN\/m/);
    expect(tresc({}, { ...teowa, ciezarWlasny: false })).toBe('');
  });
});
