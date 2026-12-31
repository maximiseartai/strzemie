import { describe, expect, it } from 'vitest';

import { OPCJE_STOPY, policzStope, rozkladPodSztywna, type SilyStopy, type WarstwaGruntu, type WynikStopy } from '../src/stopa/index.ts';

import { sily, stopa, zestaw, type Zadanie } from './stopa-pomoc.ts';

const [L, B, H_STOPY, D] = [2.4, 1.8, 0.5, 1.2];

const [CIEZAR, FI, C, CU] = [18, 30, 8, 60];

const GLINA_PODANA = { rodzaj: 'parametry', ciezar: CIEZAR, fi: FI, c: C, cu: CU } as const;

const BOK_SLUPA = 0.4;

const CIEZAR_STOPY = 25 * L * B * H_STOPY;

const CIEZAR_ZASYPKI = CIEZAR * (L * B - BOK_SLUPA ** 2) * (D - H_STOPY);

const policz = (silyStale: SilyStopy, zmiany: Partial<Zadanie> = {}, zmienne?: SilyStopy): WynikStopy => policzStope(stopa({
  L, B, h: H_STOPY, slup: { ksztalt: 'prostokat', L: BOK_SLUPA * 1e3, B: BOK_SLUPA * 1e3 }, glebokosc: D, zasypka: CIEZAR, grunt: GLINA_PODANA, zestawy: [zestaw(silyStale, zmienne)], ...zmiany,
}));

const warunek = (w: WynikStopy, id: string) => {
  const sprawdzenie = w.sprawdzenia.find((s) => s.id === id);

  if (!sprawdzenie) {
    throw new Error(`Brakuje warunku ${id}.`);
  }

  return sprawdzenie;
};

interface PoleEfektywne {
  readonly V: number;
  readonly dluzszy: number;
  readonly krotszy: number;
}

function poleEfektywne(V: number, [ML, MB]: readonly [number, number]): PoleEfektywne {
  const razem = V + CIEZAR_STOPY + CIEZAR_ZASYPKI;

  const boki = [L - (2 * ML) / razem, B - (2 * MB) / razem];

  return { V: razem, dluzszy: Math.max(...boki), krotszy: Math.min(...boki) };
}

const TG = Math.tan((FI * Math.PI) / 180);

function zOdplywem({ V, dluzszy, krotszy }: PoleEfektywne, wzdluzKrotszego = 0, wzdluzDluzszego = 0): number {
  const [A, proporcja, poziomo] = [dluzszy * krotszy, krotszy / dluzszy, Math.hypot(wzdluzKrotszego, wzdluzDluzszego)];

  const Nq = Math.exp(Math.PI * TG) * Math.tan(Math.PI / 4 + (FI * Math.PI) / 360) ** 2;

  const [Nc, Ng] = [(Nq - 1) / TG, 2 * (Nq - 1) * TG];

  const [sq, sg] = [1 + proporcja * Math.sin((FI * Math.PI) / 180), 1 - 0.3 * proporcja];

  const sc = (sq * Nq - 1) / (Nq - 1);

  const [mKrotszego, mDluzszego] = [(2 + proporcja) / (1 + proporcja), (2 + 1 / proporcja) / (1 + 1 / proporcja)];

  const m = poziomo === 0 ? 0 : (mKrotszego * wzdluzKrotszego ** 2 + mDluzszego * wzdluzDluzszego ** 2) / poziomo ** 2;

  const nawias = 1 - poziomo / (V + (A * C) / TG);

  const [iq, ig] = [nawias ** m, nawias ** (m + 1)];

  const ic = iq - (1 - iq) / (Nc * TG);

  return A * (C * Nc * sc * ic + CIEZAR * D * Nq * sq * iq + 0.5 * CIEZAR * krotszy * Ng * sg * (poziomo === 0 ? 1 : ig));
}

interface SilyNaStope {
  readonly HL: number;
  readonly HB: number;
  readonly ML: number;
  readonly MB: number;
}

const BEZ_SIL: SilyNaStope = { HL: 0, HB: 0, ML: 0, MB: 0 };

const naSpod = ({ HL, HB, ML, MB }: SilyNaStope): readonly [number, number] => [ML + HL * H_STOPY, MB + HB * H_STOPY];

describe('nośność gruntu, załącznik D', () => {
  it.each([
    ['siła w środku', BEZ_SIL],
    ['momenty w obu kierunkach zmniejszają pole do A′', { ...BEZ_SIL, ML: 60, MB: 40 }],
    ['po skróceniu krótszy jest bok wzdłuż L', { ...BEZ_SIL, ML: 330 }],
    ['siła pozioma wzdłuż krótszego boku', { ...BEZ_SIL, HB: 50 }],
    ['siła pozioma wzdłuż dłuższego boku', { ...BEZ_SIL, HL: 50 }],
    ['siła pozioma pod kątem', { ...BEZ_SIL, HL: 40, HB: 30 }],
  ])('z odpływem, D.4: %s', (_, dodatki) => {
    const { zOdplywem: wynik } = policz(sily(500, dodatki)).grunt;

    const pole = poleEfektywne(500, naSpod(dodatki));

    const { HL, HB } = dodatki;

    const krotszyToB = B - (2 * naSpod(dodatki)[1]) / pole.V <= L - (2 * naSpod(dodatki)[0]) / pole.V;

    expect((wynik?.Rk ?? 0) / zOdplywem(pole, krotszyToB ? HB : HL, krotszyToB ? HL : HB)).toBeCloseTo(1, 9);
    expect(wynik?.Rd).toBeCloseTo((wynik?.Rk ?? 0) / 1.4, 9);
  });

  it.each([[0], [60], [150]])('bez odpływu, D.3, siła pozioma %i kN', (HB) => {
    const { bezOdplywu } = policz(sily(500, { HB })).grunt;

    const { dluzszy, krotszy } = poleEfektywne(500, naSpod({ ...BEZ_SIL, HB }));

    const A = dluzszy * krotszy;

    const ic = 0.5 * (1 + Math.sqrt(1 - HB / (A * CU)));

    expect(bezOdplywu?.Rk).toBeCloseTo(A * ((Math.PI + 2) * CU * (1 + (0.2 * krotszy) / dluzszy) * ic + CIEZAR * D), 6);
  });

  it('siły poziomej większej niż A′·c_u grunt bez odpływu nie przeniesie wcale, D.3', () => {
    expect(policz(sily(900, { HB: 240 })).grunt.bezOdplywu?.Rk).toBe(0);
  });

  it('gdy opór podaje dokumentacja, porównuje się z nim nacisk na polu efektywnym, 6.5.2.4', () => {
    const w = policz(sily(500, { MB: 40 }), { grunt: { rodzaj: 'opor', q: 300, wartosc: 'dopuszczalny' }, opcje: { rozklad: 'efektywny' } });

    const { V, dluzszy, krotszy } = poleEfektywne(500, [0, 40]);

    expect(warunek(w, 'naprezeniePodStopa')).toMatchObject({ granica: 300, jednostka: 'kPa' });
    expect(warunek(w, 'naprezeniePodStopa').wartosc).toBeCloseTo(V / (dluzszy * krotszy), 9);
  });

  it('słaba warstwa pod mocną ma osobny warunek, bo stopa może przebić mocną, 6.5.2.2(5)', () => {
    const slabsza = { strop: 2, ciezar: 18, fi: 12, c: 10 };

    const w = policz(sily(500), { grunt: { ...GLINA_PODANA, slabsza } });

    const warstwy = w.sprawdzenia.filter(({ id }) => id.startsWith('nosnoscWarstwy'));

    expect(warstwy).toHaveLength(1);
    expect(warstwy[0]?.wytezenie).toBeGreaterThan(warunek(w, 'nosnoscZOdplywem').wytezenie);
    expect(policz(sily(500)).sprawdzenia.some(({ id }) => id.startsWith('nosnoscWarstwy'))).toBe(false);
  });
});

describe('obrót, odrywanie i wyparcie', () => {
  const WLASNY = CIEZAR_STOPY + CIEZAR_ZASYPKI;

  it('zmienny moment przewraca z mnożnikiem 1,5, a ciężary trzymają z 0,9, 2.4.7.2, tablica A.1', () => {
    const obrot = warunek(policz(sily(300), {}, sily(0, { MB: 80 })), 'obrotStopy');

    expect(obrot.wartosc).toBeCloseTo(1.5 * 80, 6);
    expect(obrot.granica).toBeCloseTo((0.9 * (300 + WLASNY) * B) / 2, 6);
  });

  it('stały moment przewraca z mnożnikiem 1,1, 2.4.7.2, tablica A.1', () => {
    const obrot = warunek(policz(sily(0, { MB: 40 })), 'obrotStopy');

    expect(obrot.wartosc).toBeCloseTo(1.1 * 40, 6);
    expect(obrot.granica).toBeCloseTo((0.9 * WLASNY * B) / 2, 6);
  });

  it('zmienna siła, która dociska stopę, nie pomaga jej stać, 2.4.7.2', () => {
    const [bez, ze] = [sily(0), sily(200)].map((zmienne) => warunek(policz(sily(0, { MB: 40 }), {}, zmienne), 'obrotStopy').granica);

    expect(ze).toBeCloseTo(bez ?? Number.NaN, 9);
  });

  it.each([[0.33, 'blisko'], [0.34, 'przekroczone']] as const)('siła charakterystyczna %f szerokości od środka: %s, bo granicą jest 1/3, 6.5.4', (mimosrod, status) => {
    const V = 1000;

    const odrywanie = warunek(policz(sily(V, { MB: mimosrod * B * (V + WLASNY) })), 'odrywanieStopy');

    expect(odrywanie.wartosc).toBeCloseTo(mimosrod, 6);
    expect(odrywanie.granica).toBeCloseTo(1 / 3, 12);
    expect(odrywanie.status).toBe(status);
  });

  it('woda pod korkiem razy 1, a ciężar korka razy 0,9, 10.2, tablica A.15', () => {
    const warstwy: WarstwaGruntu[] = [
      { rodzaj: 'glina', strop: 0, ciezar: 20, ciezarPodWoda: 10.5, fi: 14, c: 12, cu: 60 }, { rodzaj: 'piasekSredni', strop: 4, ciezar: 17, ciezarPodWoda: 10, fi: 33, c: 0, wodaUstabilizowana: 3.2 },
    ];

    const wyparcie = warunek(policz(sily(500), { grunt: { rodzaj: 'profil', warstwy } }), 'wyparcieDna');

    const [suchyKorek, mokryKorek] = [3.2 - D, 4 - 3.2];

    expect(wyparcie.wartosc).toBeCloseTo(9.81 * (4 - 3.2), 6);
    expect(wyparcie.granica).toBeCloseTo(0.9 * (20 * suchyKorek + (10.5 + 9.81) * mokryKorek), 6);
  });
});

const PROFIL: WarstwaGruntu[] = [{ rodzaj: 'piasekSredni', strop: 0, ciezar: 18, ciezarPodWoda: 10, fi: 33, c: 0, M0: 80, M: 100 }];

describe('osiadanie, 6.6.2', () => {
  it('sięga tam, gdzie nacisk stopy spada do 20% ciężaru gruntu, 6.6.2(6)', () => {
    const w = policz(sily(600), { grunt: { rodzaj: 'profil', warstwy: PROFIL } });

    const nacisk = (600 + CIEZAR_STOPY + CIEZAR_ZASYPKI) / (L * B);

    const stosunek = (z: number): number => (rozkladPodSztywna({ L, B, D }, z) * (nacisk - 18 * D)) / (18 * (D + z));

    const zasieg = w.osiadanie?.zasieg ?? Number.NaN;

    const warstewka = B / 8;

    expect(stosunek(zasieg)).toBeLessThanOrEqual(0.2);
    expect(stosunek(zasieg - warstewka)).toBeGreaterThan(0.2);
  });

  it('zwykła konstrukcja zniesie 50 mm, 6.6.2, załącznik H(4)', () => {
    expect(OPCJE_STOPY.najwiekszeOsiadanie).toBe(50);
    expect(warunek(policz(sily(600), { grunt: { rodzaj: 'profil', warstwy: PROFIL } }), 'osiadanieStopy').granica).toBe(50);
  });
});

const pominiete = (id: string, zmiany: Partial<Zadanie> = {}): readonly string[] => {
  const w = policz(sily(500, { HB: 20 }), zmiany);

  return w.sprawdzenia.flatMap((s) => (s.id === id ? s.nieObejmuje.map(({ punkt }) => punkt ?? '') : []));
};

const zProfilem = (zmiana: Partial<WarstwaGruntu> = {}): Partial<Zadanie> => ({ grunt: { rodzaj: 'profil', warstwy: PROFIL.map((w) => ({ ...w, ...zmiana })) } });

describe('program mówi, których punktów Eurokodu 7 nie sprawdził', () => {
  const { cu: _, ...bezCu } = GLINA_PODANA;

  it('wody pod ciśnieniem nie zna z samych parametrów, a z profilu tak, 2.4.6.1(6)', () => {
    expect(pominiete('nosnoscZOdplywem')).toContain('EC7, 2.4.6.1(6)');
    expect(pominiete('nosnoscZOdplywem', zProfilem())).not.toContain('EC7, 2.4.6.1(6)');
  });

  it('skarpy obok stopy nie zna nigdy, 6.5.1', () => {
    expect(pominiete('nosnoscZOdplywem')).toContain('EC7, 6.5.1');
    expect(pominiete('nosnoscZOdplywem', zProfilem())).toContain('EC7, 6.5.1');
  });

  it('bez c_u nie sprawdza spoistego gruntu zaraz po obciążeniu, D.3', () => {
    expect(pominiete('nosnoscZOdplywem', { grunt: bezCu })).toContain('EC7, zał. D.3');
    expect(pominiete('nosnoscZOdplywem')).not.toContain('EC7, zał. D.3');
    expect(pominiete('nosnoscWarstwy-2', { grunt: { ...GLINA_PODANA, slabsza: { strop: 2, ciezar: 18, fi: 12, c: 10 } } })).toContain('EC7, zał. D.3');
  });

  it('gruntu przed stopą nie dolicza, bo ktoś może go odkopać, 6.5.3(7)', () => {
    const { przesuw } = policz(sily(500, { HB: 40 }), { grunt: bezCu }).grunt;

    expect(pominiete('przesuwStopy')).toContain('EC7, 6.5.3(7)');
    expect(przesuw?.Rd).toBeCloseTo((poleEfektywne(500, [0, 0]).V * Math.tan((2 * FI * Math.PI) / 3 / 180)) / 1.1, 6);
  });

  it('przy osiadaniu mówi o różnicy osiadań, 6.6.2(13), i o sąsiednich stopach, 6.6.1(8), a pełzania torfu nie pomija, bo je liczy, 6.6.2(4)', () => {
    expect(pominiete('osiadanieStopy', zProfilem())).toEqual(['EC7, 6.6.2(13), (15)', 'EC7, 6.6.1(8)']);
    expect(pominiete('osiadanieStopy', zProfilem({ rodzaj: 'torf' }))).toEqual(pominiete('osiadanieStopy', zProfilem()));
  });

  it('tarcia na ścianach wykopu nie dolicza do korka, 10.2(2)', () => {
    const warstwy = [...PROFIL, ...PROFIL.slice(0, 1).map((warstwa) => ({ ...warstwa, strop: 4, wodaUstabilizowana: 3 }))];

    expect(pominiete('wyparcieDna', { grunt: { rodzaj: 'profil', warstwy } })).toEqual(['EC7, 10.2(2)']);
  });
});
