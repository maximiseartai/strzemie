import { describe, expect, expectTypeOf, it } from 'vitest';
import { ID_CIEZARU_WLASNEGO, type Wiez } from '@strzemie/silnik';
import { przekrojDwuteowy } from '@strzemie/stal';
import { OGRANICZENIA, RACHUNKI_STALI, ramaWKombinacjach, STAL, zRelacja, zUklad, type ElementStalowy, type ObciazenieUkladu, type PrzypadekUkladu, type SilaPreta, type Uklad, type WiezyWezla } from '../src/index.ts';
import { miejscePreta, silaW } from '../src/obwiednia.ts';
import { ZuzyteSily } from '../src/zuzycie-sil.ts';
import { losowe } from './pomoc.ts';

const L = 6;

const [ELEMENT, PRET, STALE, ZMIENNE, WIATR] = ['E', 'AB', ID_CIEZARU_WLASNEGO, 'Q', 'W'];

const SILY = ['N', 'V', 'M', 'T', 'Vbok', 'Mbok'] as const satisfies readonly SilaPreta[];

const przypadki: PrzypadekUkladu[] = [{ id: STALE, nazwa: 'Ciężar własny', dzialanie: 'G', ciezarWlasny: true }, { id: ZMIENNE, nazwa: 'Użytkowe', dzialanie: 'B' }, zRelacja({ id: WIATR, nazwa: 'Wiatr' }, 'wiatr', { dowolnie: true })];

const strop = (id: string, przypadek: string, q: number): ObciazenieUkladu => ({ id, przypadek, rodzaj: 'liniowe', prety: [PRET], x1: 0, x2: L, q1: q, q2: q });

function profil(nazwa: string): Uklad['przekroje'][number] {
  const { A, Iy, Iz, It, h, b } = przekrojDwuteowy(nazwa)!;

  return { id: nazwa, rodzaj: 'wlasny', nazwa, A: A / 100, I: Iy / 1e4, Ibok: Iz / 1e4, J: It / 1e4, h, b };
}

const wiezy = (przesuwna: boolean, trzymaSkrecanie: Wiez): WiezyWezla => ({ x: przesuwna ? 'wolny' : 'zablokowany', y: 'zablokowany', z: 'zablokowany', wokolX: trzymaSkrecanie, wokolY: 'wolny', wokolZ: 'wolny' });

type Ustawienie = 'plaska' | 'przestrzenna';

const belka = (ustawienie: Ustawienie): Uklad => zUklad.parse({
  rodzaj: 'uklad', wersja: 2, nazwa: 'Belka', ...(ustawienie === 'plaska' && { ruchy: [...OGRANICZENIA.plaski] }), materialy: [STAL], przekroje: [profil('IPE 400')],
  wezly: [{ id: 'A', x: 0, y: 0, z: 0, podpora: { wiezy: wiezy(false, 'zablokowany') } }, { id: 'B', x: L, y: 0, z: 0, podpora: { wiezy: wiezy(true, 'zablokowany') } }],
  prety: [{ id: PRET, od: 'A', do: 'B', przekroj: 'IPE 400', material: STAL.id }], przypadki, obciazenia: [strop('g', STALE, 10), strop('q', ZMIENNE, 7.5)],
  elementy: [{ id: ELEMENT, rodzaj: 'belkaStalowa', prety: [PRET], gatunek: 'S235', gornyPas: { trzyma: 'plyta' } }],
});

const PRZYKLAD: Record<ElementStalowy, (ustawienie: Ustawienie) => Uklad> = { belkaStalowa: belka };

const RODZAJE = Object.keys(PRZYKLAD) as ElementStalowy[];

const USTAWIENIA: readonly Ustawienie[] = ['plaska', 'przestrzenna'];

const kazdy = RODZAJE.flatMap((rodzaj) => USTAWIENIA.map((ustawienie) => [rodzaj, ustawienie] as const));

const zObciazeniem = (u: Uklad, ...o: readonly object[]): Uklad => zUklad.parse({ ...u, obciazenia: [...u.obciazenia, ...o] });

const wNastepnym = { id: 'n', przypadek: ZMIENNE } as const;

function najwieksze(u: Uklad): Record<SilaPreta, number> {
  const r = ramaWKombinacjach(u);

  if (!r.ok) throw new Error(r.uwagi[0]!.tresc);
  const miejsca = Array.from({ length: 41 }, (_, i) => miejscePreta(r, 0, (L * i) / 40));

  return Object.fromEntries(SILY.map((s) => [s, Math.max(...r.rama.stany.flatMap((stan) => miejsca.map((m) => Math.abs(silaW(r, s, m)(stan)))))])) as Record<SilaPreta, number>;
}

const policz = (rodzaj: ElementStalowy, u: Uklad) => RACHUNKI_STALI[rodzaj](u, ELEMENT);

const odcisk = (w: ReturnType<typeof policz>): string => (w.ok ? w.sprawdzenia.map((s) => `${s.id} ${s.wytezenie}`).join() : `odmowa: ${w.uwagi.map((q) => q.tresc).join(' ')}`);

interface Nazwane {
  co: string;
  powod: RegExp;
  obciazenia: readonly object[];
}

const nazwane = (co: string, powod: RegExp, ...obciazenia: readonly object[]): Nazwane => ({ co, powod, obciazenia });

const NAZWANE = [
  nazwane('ściskanie w osi', /siła podłużna około 3\s000\s?kN/, { ...wNastepnym, rodzaj: 'silaWezla', wezel: 'B', P: 3000, pochylenie: 90 }),
  nazwane('rozciąganie w osi', /siła podłużna około 80\s?kN/, { ...wNastepnym, rodzaj: 'silaWezla', wezel: 'B', P: -80, pochylenie: 90 }),
  nazwane('siła wzdłuż w przęśle', /siła podłużna/, { ...wNastepnym, rodzaj: 'sila', prety: [PRET], x: 3, P: 40, pochylenie: 90 }),
  nazwane('zginanie w bok', /ścinanie w bok około 300.*zginanie w bok około 450|w którym ten układ się nie rusza/, { ...wNastepnym, rodzaj: 'liniowe', prety: [PRET], x1: 0, x2: L, q1: 100, q2: 100, kat: 90 }),
  nazwane('skręcanie', /skręcanie około 25|w którym ten układ się nie rusza/, { ...wNastepnym, rodzaj: 'skrecajacy', prety: [PRET], x: 3, T: 50 }),
  nazwane('strop na mimośrodzie', /skręcanie około 12|w którym ten układ się nie rusza/, { ...wNastepnym, rodzaj: 'liniowe', prety: [PRET], x1: 0, x2: L, q1: 20, q2: 20, mimosrod: 200 }),
  nazwane('ogrzanie z jednej strony', /ogrzanie/, { ...wNastepnym, rodzaj: 'temperatura', prety: [PRET], sredni: 0, roznica: 60 }),
  nazwane('trzy siły, które znoszą się poza swoim odcinkiem', /równomiernym na całej długości/, { ...wNastepnym, rodzaj: 'sila', prety: [PRET], x: 3.6, P: 200 }, { ...wNastepnym, id: 'n2', rodzaj: 'sila', prety: [PRET], x: 4.2, P: -400 }, { ...wNastepnym, id: 'n3', rodzaj: 'sila', prety: [PRET], x: 4.8, P: 200 }),
  nazwane('ssanie większe niż ciężar', /obciążenie do góry/, { ...strop('n', WIATR, -60) }),
];

describe.each(kazdy)('%s, %s: każda siła jest policzona albo wynik mówi, której nie policzono', (rodzaj, ustawienie) => {
  const u = PRZYKLAD[rodzaj](ustawienie);

  it('zwykły przykład się liczy, a wynik ma siły, które przeszły przez bramkę', () => {
    const w = policz(rodzaj, u);

    expect(w.ok && w.sily).toBeInstanceOf(ZuzyteSily);
  });

  it.each(NAZWANE)('$co', ({ powod, obciazenia }) => {
    expect(odcisk(policz(rodzaj, zObciazeniem(u, ...obciazenia)))).toMatch(powod);
  });

  it('losowa siła albo moment zmienia wynik albo daje odmowę', () => {
    const r = losowe(ustawienie === 'plaska' ? 11 : 12);
    const bez = odcisk(policz(rodzaj, u));
    const sily = najwieksze(u);
    let ile = 0;

    for (let i = 0; i < 300; i++) {
      const naPrecie = { ...wNastepnym, prety: [PRET], x: r.miedzy(0.05, L - 0.05) };
      const kierunek = { kat: r.z([0, 90, 180, r.miedzy(-180, 180)]), pochylenie: r.z([0, 0, 90, r.miedzy(-90, 90)]) };
      const ileKN = r.z([-1, 1]) * 10 ** r.miedzy(-1, 6);
      const [x1, x2] = [r.miedzy(0, 2.9), r.miedzy(3, L)];

      const dolozone = r.z<object>([
        { ...naPrecie, rodzaj: 'sila', P: ileKN, mimosrod: r.z([0, 150]), ...kierunek }, { ...naPrecie, rodzaj: 'moment', M: ileKN, ...kierunek }, { ...naPrecie, rodzaj: 'skrecajacy', T: ileKN },
        { ...wNastepnym, prety: [PRET], rodzaj: 'liniowe', x1, x2, q1: ileKN, q2: r.z([ileKN, 0]), mimosrod: r.z([0, 80]), ...kierunek }, { ...wNastepnym, prety: [PRET], rodzaj: 'skrecajace_liniowe', x1, x2, t1: ileKN, t2: ileKN },
        { ...wNastepnym, rodzaj: 'silaWezla', wezel: r.z(['A', 'B']), P: ileKN, ...kierunek }, { ...wNastepnym, rodzaj: 'momentWezla', wezel: r.z(['A', 'B']), M: ileKN, ...kierunek },
      ]);

      const po = zObciazeniem(u, dolozone);
      const rama = ramaWKombinacjach(po);

      if (!rama.ok) continue;
      const teraz = najwieksze(po);
      const cosDoszlo = rama.rama.obciazenia.pominiete.length > 0 || SILY.some((s) => Math.abs(teraz[s] - sily[s]) > 1e-4 * (1 + sily[s]));

      if (!cosDoszlo) continue;
      ile++;
      expect(odcisk(policz(rodzaj, po)), JSON.stringify(dolozone)).not.toBe(bez);
    }

    expect(ile).toBeGreaterThan(150);
  });
});

describe('typ pilnuje, żeby nikt nie ominął bramki', () => {
  it('wyniku „ok” nie da się złożyć bez sił z bramki', () => {
    expectTypeOf<{ wynik: { N: null; V: null; M: null; T: null; Vbok: null; Mbok: null } }>().not.toExtend<ZuzyteSily>();
    expectTypeOf<Extract<ReturnType<typeof policz>, { ok: true }>['sily']>().toExtend<ZuzyteSily>();
  });
});

const zGranica = (ugiecieGraniczne: number) => () => zUklad.parse({ ...belka('plaska'), elementy: [{ ...belka('plaska').elementy![0]!, ugiecieGraniczne }] });

describe('granica ugięcia', () => {
  it('spoza przedziału z ekranu nie da się zapisać, więc ani plik, ani agent nie zrobi z niej „spełnione”', () => {
    for (const zla of [0, 1, 99, 1001, 1e9]) expect(zGranica(zla), String(zla)).toThrow('od L/100 do L/1000');

    for (const dobra of [100, 250, 1000]) expect(zGranica(dobra), String(dobra)).not.toThrow();
  });
});
