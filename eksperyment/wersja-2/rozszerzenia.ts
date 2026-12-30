/** Belki spoza formatu pierwszego etapu: teowe, z dwiema warstwami prętów, wsporniki, utwierdzone i prostokątne o dużo szerszym zakresie wymiarów. Losowanie, silnik i ocena. */
import { analizuj, KLASY_BETONU, nowyProjekt, RODZAJE_PODPOR, zbudujModel, type KlasaBetonu, type Projekt, type Uproszczenia } from '@strzemie/silnik';
import { katSamegoSkrecania, nosnoscScinania, nosnoscSkrecania, nosnoscZginania } from '../../pakiety/silnik/src/sgn/index.ts';
import { ciagSobola } from '../../pakiety/zestaw/src/sobol.ts';
import type { Belka, Wynik } from '../../pakiety/uproszczony/src/szybki.ts';
import { ZAKRESY } from '@strzemie/zestaw';

export const ROZSZERZENIA = ['teowy', 'dwie_warstwy', 'wspornik', 'utwierdzona', 'szeroki'] as const;
export type Rozszerzenie = (typeof ROZSZERZENIA)[number];

export interface BelkaZWynikiem { id: string; belka: Belka; silnik: Wynik; /** M_qp / M_cr silnika nie jest tu znane, więc zapisujemy tylko to, czy belka jest zarysowana. */ zarysowana: boolean }

const klasa = (fck: number): KlasaBetonu => KLASY_BETONU.find((k) => k.startsWith(`C${fck}/`))!;

export function naProjekt(b: Belka): Projekt {
  const p = nowyProjekt();
  const L = b.L / 1000;
  const zasieg = { odX: 0, doX: L };
  const [q, podpory] = b.schemat === 'swobodna' ? [(8 * b.Mqp) / L ** 2, p.belka.podpory.map((s, i) => ({ ...s, x: i * L }))]
    : b.schemat === 'wspornik' ? [(2 * b.Mqp) / L ** 2, [{ ...p.belka.podpory[0]!, x: 0, wiezy: RODZAJE_PODPOR.utwierdzenie.wiezy }]]
      : [(12 * b.Mqp) / L ** 2, p.belka.podpory.map((s, i) => ({ ...s, x: i * L, wiezy: RODZAJE_PODPOR[i ? 'utwierdzeniePrzesuwneWzdluz' : 'utwierdzenie'].wiezy }))];
  return {
    ...p, nazwa: 'Belka z rozszerzenia', belka: { dlugosc: L, podpory },
    przekroj: b.bf > b.b ? { ksztalt: 'teowy', bw: b.b, h: b.h, bf: b.bf, hf: b.hf, polka: 'gora' } : { ksztalt: 'prostokat', b: b.b, h: b.h },
    materialy: { ...p.materialy, beton: klasa(b.fck) },
    zbrojenie: {
      otulina: b.c, polki: null,
      prety: [
        { id: 'dol-1', polozenie: 'dol', warstwa: 1, liczba: b.nDol, srednica: b.fiDol, ...zasieg },
        ...(b.nDol2 ? [{ id: 'dol-2', polozenie: 'dol' as const, warstwa: 2, liczba: b.nDol2, srednica: b.fiDol, ...zasieg }] : []),
        { id: 'gora-1', polozenie: 'gora', warstwa: 1, liczba: b.nGora, srednica: b.fiGora, ...zasieg },
      ],
      strzemiona: [{ id: 's-1', ...zasieg, srednica: b.fiStrz, ramiona: b.ramiona, rozstaw: b.rozstaw }],
    },
    ciezarWlasny: false,
    obciazenia: [{ id: 'q-1', nazwa: 'Prawie stałe', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: L, q1: q, q2: q, mimosrod: 0 }],
  };
}

const cyfry = (v: number): number => Number(v.toPrecision(5));

/** Pięć wielkości z silnika. Nośności dotyczą przekroju z największym momentem: środka przęsła albo podpory. null = belki nie da się wykonać. */
export function zSilnika(b: Belka, uproszczenia: Uproszczenia = { pelzanieLiniowe: true }): Wynik | null {
  const wynik = analizuj(naProjekt(b), uproszczenia);
  if (!wynik.ok) throw new Error(wynik.uwagi.map((u) => u.tresc).join(' '));
  const { model, analiza: { sprawdzenia } } = wynik;
  const jedno = (id: string) => sprawdzenia.find((s) => s.id === id)!;
  if (['odstepPretow', 'zbrojenieMinimalne', 'zbrojenieMaksymalne', 'rozstawStrzemion', 'stopienStrzemion'].some((id) => sprawdzenia.find((s) => s.id === id)?.status === 'przekroczone')) return null;
  const sekcja = model.sekcje[0]!;
  const strona = b.schemat === 'swobodna' ? 'dol' : 'gora';
  return {
    MRd: cyfry(nosnoscZginania(model, sekcja, strona).MRd),
    VRd: cyfry(nosnoscScinania(model, sekcja, { VEd: 1, MEd: strona === 'dol' ? 1 : -1, TEd: 0 }).VRd),
    TRd: cyfry(nosnoscSkrecania(model, sekcja, katSamegoSkrecania(model, sekcja)).TRd),
    wk: cyfry(jedno('sgu-rysa').wartosc), f: cyfry(jedno('sgu-ugiecie-1').wartosc),
  };
}

const co = (od: number, do_: number, krok: number): number[] => Array.from({ length: Math.round((do_ - od) / krok) + 1 }, (_, i) => od + i * krok);
const wybierz = <T>(t: readonly T[], u: number): T => t[Math.floor(u * t.length)]!;
const SMUKLOSC: Record<Rozszerzenie, readonly [number, number]> = { teowy: [8, 22], dwie_warstwy: [8, 22], wspornik: [3, 9], utwierdzona: [12, 30], szeroki: [5, 30] };

/** Zbiór `szeroki`: skąd wzory przestają mieć wzorzec, a nie skąd zaczyna się rozsądna belka. */
const SZEROKI = {
  b_mm: co(150, 1000, 50), h_mm: co(200, 1500, 50), beton: ['C12/15', 'C16/20', ...ZAKRESY.podstawowy.beton], c_nom_mm: co(15, 60, 5),
  n_dol_szt: co(2, 10, 1), fi_dol_mm: [8, 10, 12, 14, 16, 20, 25, 28, 32, 40], n_gora_szt: co(2, 8, 1), fi_gora_mm: [8, 10, 12, 14, 16, 20, 25, 28, 32],
  fi_strz_mm: [6, 8, 10, 12, 14, 16], n_ciec_strz: [2, 3, 4, 6], s_strz_mm: co(50, 400, 25),
};

/** Belka z jednego punktu ciągu. null = odpada na proporcjach albo zbrojeniu. */
function kandydat(r: Rozszerzenie, u: readonly number[]): Belka | null {
  const z = r === 'szeroki' ? SZEROKI : ZAKRESY.podstawowy;
  const [b, h] = [wybierz(z.b_mm, u[0]!), wybierz(z.h_mm, u[1]!)];
  if (r !== 'szeroki' && (h / b < 1 || h / b > 3)) return null;
  const glowne = { n: wybierz(z.n_dol_szt, u[4]!), fi: wybierz(z.fi_dol_mm, u[5]!) };
  const drugie = { n: wybierz(z.n_gora_szt, u[6]!), fi: wybierz(z.fi_gora_mm, u[7]!) };
  const [dol, gora] = r === 'wspornik' ? [drugie, glowne] : r === 'utwierdzona' ? [{ n: wybierz(z.n_dol_szt, u[6]!), fi: wybierz(z.fi_dol_mm, u[7]!) }, glowne] : [glowne, drugie];
  // Losowanie ma 13 wymiarów, więc półkę i drugą warstwę bierzemy z drobnej części już użytych.
  const drobna = (v: number, ile: number): number => (v * ile) % 1;
  const hf = r === 'teowy' ? wybierz([80, 100, 120, 150, 180, 200].filter((v) => v <= 0.4 * h), drobna(u[0]!, z.b_mm.length)) : 0;
  const bf = r === 'teowy' ? b + 2 * wybierz(co(100, 800, 50), drobna(u[1]!, z.h_mm.length)) : b;
  const nDol2 = r === 'dwie_warstwy' ? 2 + Math.floor(drobna(u[4]!, z.n_dol_szt.length) * (dol.n - 1)) : 0;
  const bez: Belka = {
    b, h, bf, hf, fck: Number(wybierz(z.beton, u[2]!).slice(1).split('/')[0]), c: wybierz(z.c_nom_mm, u[3]!),
    nDol: dol.n, fiDol: dol.fi, nDol2, nGora: gora.n, fiGora: gora.fi,
    fiStrz: wybierz(z.fi_strz_mm, u[8]!), ramiona: wybierz(z.n_ciec_strz, u[9]!), rozstaw: wybierz(z.s_strz_mm, u[10]!),
    L: 6000, Mqp: 1, schemat: r === 'wspornik' ? 'wspornik' : r === 'utwierdzona' ? 'utwierdzona' : 'swobodna',
  };
  const d = h - bez.c - bez.fiStrz - glowne.fi / 2;
  const [od, do_] = SMUKLOSC[r];
  const L = Math.round((d * (od + (do_ - od) * u[11]!)) / 50) * 50;
  const model = zbudujModel(naProjekt({ ...bez, L }));
  const nosnosc = (s: 'dol' | 'gora') => nosnoscZginania(model, model.sekcje[0]!, s).MRd;
  const MRd = nosnosc(bez.schemat === 'swobodna' ? 'dol' : 'gora');
  const [mOd, mDo] = r === 'szeroki' ? [0.05, 0.95] : [0.35, 0.7];
  const Mqp = Math.round((mOd + (mDo - mOd) * u[12]!) * MRd * 10) / 10;
  if (!(MRd > 0 && Mqp > 0)) return null;
  // W przęśle belki utwierdzonej moment jest dwa razy mniejszy niż przy podporze, a pręty dolne mogą być słabsze.
  if (r === 'utwierdzona' && Mqp / 2 > 0.7 * nosnosc('dol')) return null;
  return { ...bez, L, Mqp };
}

export function losuj(r: Rozszerzenie, ziarno: number, liczba: number, uproszczenia?: Uproszczenia): BelkaZWynikiem[] {
  const punkt = ciagSobola(ziarno);
  const wynik: BelkaZWynikiem[] = [];
  for (let nr = 0; wynik.length < liczba; nr++) {
    if (nr > 50 * liczba) throw new Error(`Za mało wykonalnych belek: ${r}.`);
    const belka = kandydat(r, punkt(nr));
    const silnik = belka && zSilnika(belka, uproszczenia);
    if (belka && silnik) wynik.push({ id: `${r}-${String(wynik.length + 1).padStart(4, '0')}`, belka, silnik, zarysowana: silnik.wk > 0 });
  }
  return wynik;
}
