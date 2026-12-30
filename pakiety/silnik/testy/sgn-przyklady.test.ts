/**
 * Przykłady z literatury, research/dane/przyklady-obliczeniowe.json.
 *
 * Oczekiwana wartość to wynik źródła. Wyjątki opisuje sam rekord: przy udowodnionym błędzie źródła bierzemy niezależne
 * obliczenie w Pythonie, a gdy źródło stosuje regułę sprzeczną z normą (np. ν = 0,7(1 − f_ck/250)), wynik po korekcie do normy.
 * Zadania na wymiarowanie sprawdzamy odwrotnie: zbrojenie ze źródła musi dać nośność równą sile, na którą je dobrano.
 */
import { describe, expect, it } from 'vitest';
import dane from '../../../research/dane/przyklady-obliczeniowe.json' with { type: 'json' };
import { betonKlasy, nowyProjekt, poleKola, STALE, zbudujModel, type Model, type Parametry, type PretWPrzekroju, type Przekroj, type Sekcja } from '../src/index.ts';
import {
  dlugoscZakotwienia, nosnoscScinania, nosnoscSkrecania, nosnoscZginania, polaczeniePolki, sladSprawdzenia,
} from '../src/sgn/index.ts';

type Liczby = Record<string, number>;
interface Przyklad {
  id: string;
  zadanie: string;
  wspolczynniki: Liczby;
  dane: Liczby & { prety?: { A_s: number; y: number }[]; warunki?: 'dobre' | 'zle' };
  wynik_zrodla: Liczby;
  posrednie_zrodla: Liczby;
  obliczenie_wlasne: Liczby;
  wynik_wg_normy?: Liczby;
  korekta_do_normy: object;
  bledy_zrodla: Record<string, unknown>;
  tolerancja_proc: number;
}
const PRZYKLADY = dane.przyklady as unknown as Przyklad[];

/** Przykłady poza zakresem programu. Każdy z powodem, żeby żaden nie zniknął po cichu. */
const POMINIETE: Record<string, string> = {
  ...Object.fromEntries(['ECP-6.1-N600', 'ECP-6.1-N2000', 'ECP-6.1-N5000', 'ECP-6.2-N1500', 'ECP-6.2-N5000', 'ECP-6.2-N10000']
    .map((id) => [id, 'siła podłużna: belka w programie jej nie ma'])),
  ...Object.fromEntries(['TCC-beff-4.2-AB', 'TCC-beff-4.3-AB', 'TCC-beff-4.3-BC', 'JRC-beff-os2-przeslo', 'JRC-beff-os2-podpora', 'JRC-beff-osB-przeslo']
    .map((id) => [id, 'szerokość współpracującą półki podaje użytkownik, silnik jej nie liczy'])),
  'ECP-6.5-ukosne': 'strzemiona ukośne: program zna tylko pionowe',
  'CHO-S3b-odgiete': 'pręty odgięte: program ich nie zna',
  'ECP-6.6-skrzynka': 'ten sam przykład sprawdza przekroje-przyklady.test.ts, razem z innymi skrzynkami',
};

/** Pojedyncze wielkości, których nie da się porównać. */
const POMINIETE_WIELKOSCI: Record<string, string> = {
  'STR-TV/wyt_629': 'źródło miesza α_cc = 0,85 dla skręcania z 1,0 dla ścinania, a w programie α_cc jest jedno',
};

// --- Budowa przekroju o danych z przykładu ---

interface Opis {
  przekroj: Przekroj;
  dol?: { As: number; y: number }[];
  gora?: { As: number; y: number }[];
  strzemiona?: { Asw: number; rozstaw: number };
  parametry?: Partial<Parametry>;
}

const GRUPA = { warstwa: 1, liczba: 1, srednica: 20, odX: 0, doX: 6 } as const;

function zbuduj({ dane: d, wspolczynniki: w }: Przyklad, o: Opis): { model: Model; sekcja: Sekcja } {
  const p = nowyProjekt();
  p.przekroj = o.przekroj;
  p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', ...GRUPA }, { id: 'g', polozenie: 'gora', ...GRUPA }];
  p.zbrojenie.strzemiona = [];
  p.parametry = {
    ...p.parametry, gammaC: w.gamma_c!, gammaS: w.gamma_s!, alfaCC: w.alpha_cc!, alfaCT: w.alpha_ct!, cotThetaMax: w.cot_theta_max!,
    cotTheta: d.cot_theta ?? null, ...o.parametry,
  };
  // Klasy C28 z STR-TV nie ma w normie, ale nośność na ścinanie i skręcanie zależy wtedy tylko od f_ck i f_ctk.
  const klasa = d.f_ck === 28 ? 'C25/30' : (nowaKlasa(d.f_ck!));
  const beton = { ...betonKlasy(klasa), fck: d.f_ck! };
  beton.fctk005 = d.f_ctk005 ?? (d.f_ck === 28 ? 0.7 * 0.3 * 28 ** (2 / 3) : beton.fctk005);
  const stalO = (fyk: number) => ({ ...STALE.B500B, fyk });
  const fyk = d.f_yd !== undefined ? d.f_yd * w.gamma_s! : d.f_yk;
  const pret = (indeksGrupy: number) => ({ As, y }: { As: number; y: number }): PretWPrzekroju => ({ indeksGrupy, nr: 0, y, z: 0, srednica: 20, As });
  const s = o.strzemiona;
  const sekcja: Sekcja = {
    indeks: 0, odX: 0, doX: 6,
    prety: [...(o.dol ?? []).map(pret(0)), ...(o.gora ?? []).map(pret(1))],
    strzemiona: s ? { indeksStrefy: 0, srednica: 8, ramiona: 2, rozstaw: s.rozstaw, Asw: s.Asw, Asw1: s.Asw / 2 } : null,
  };
  return {
    model: { ...zbudujModel(p), beton, stal: stalO(fyk ?? 500), stalStrzemion: stalO(d.f_ywk ?? fyk ?? 500), sekcje: [sekcja] },
    sekcja,
  };
}

function nowaKlasa(fck: number) {
  const klasa = (['C20/25', 'C25/30', 'C30/37', 'C35/45', 'C60/75', 'C90/105'] as const).find((k) => k.startsWith(`C${fck}/`));
  if (!klasa) throw new Error(`Brak klasy betonu dla f_ck = ${fck}`);
  return klasa;
}

function przekroj(d: Liczby, h: number): Przekroj {
  const b = d.b_eff ?? d.b ?? d.b_w!;
  return d.h_f !== undefined ? { ksztalt: 'teowy', bw: d.b_w!, h, bf: b, hf: d.h_f, polka: 'gora' } : { ksztalt: 'prostokat', b, h };
}

/** Wielkości porównywane w jednym przykładzie: nazwa, wynik silnika i wartość, której ma być równy. */
type Porownanie = [wielkosc: string, silnik: number, oczekiwane: number];

function oczekiwana(p: Przyklad, klucz: string): number {
  if (klucz in p.bledy_zrodla) return p.wynik_wg_normy?.[klucz] ?? p.obliczenie_wlasne[klucz]!;
  if (Object.keys(p.korekta_do_normy).length > 0) return p.wynik_wg_normy![klucz]!;
  return p.wynik_zrodla[klucz]!;
}

const ZADANIA: Record<string, (p: Przyklad) => Porownanie[]> = {
  zginanie_nosnosc(p) {
    const h = p.dane.h!;
    const warstwy = p.dane.prety!.map(({ A_s, y }) => ({ As: A_s, y: h - y }));
    const { model, sekcja } = zbuduj(p, {
      przekroj: przekroj(p.dane, h), dol: warstwy.filter((w) => w.y < h / 2), gora: warstwy.filter((w) => w.y > h / 2),
      strzemiona: { Asw: 100, rozstaw: 200 },
    });
    return [['M_Rd', nosnoscZginania(model, sekcja, 'dol').MRd, oczekiwana(p, 'M_Rd')]];
  },

  zginanie_wymiarowanie(p) {
    const d = p.dane.d!;
    const h = d + 50;
    const As2 = 'A_s2' in p.wynik_zrodla ? oczekiwana(p, 'A_s2') : 0;
    const { model, sekcja } = zbuduj(p, {
      przekroj: przekroj(p.dane, h), dol: [{ As: oczekiwana(p, 'A_s1'), y: 50 }],
      gora: As2 > 0 ? [{ As: As2, y: h - p.dane.d_2! }] : [], strzemiona: { Asw: 100, rozstaw: 200 },
    });
    const { MRd } = nosnoscZginania(model, sekcja, 'dol');
    return [['A_s1', MRd, p.dane.M_Ed!], ...(As2 > 0 ? [['A_s2', MRd, p.dane.M_Ed!] satisfies Porownanie] : [])];
  },

  v_rdc(p) {
    const { b_w: b, d, A_sl, rho_l } = p.dane as Liczby;
    const { model, sekcja } = zbuduj(p, { przekroj: { ksztalt: 'prostokat', b: b!, h: d! + 50 }, dol: [{ As: A_sl ?? rho_l! * b! * d!, y: 50 }] });
    return [['V_Rdc', nosnoscScinania(model, sekcja, { VEd: 10, MEd: 10, TEd: 0 }).VRdc, oczekiwana(p, 'V_Rdc')]];
  },

  scinanie_nosnosc(p) {
    const { model, sekcja } = kratownica(p, { Asw: p.dane.A_sw!, rozstaw: p.dane.s! });
    return [['V_Rds', nosnoscScinania(model, sekcja, { VEd: 10, MEd: 10, TEd: 0 }).VRds, oczekiwana(p, 'V_Rds')]];
  },

  scinanie_wymiarowanie(p) {
    const strzemiona = 's' in p.wynik_zrodla
      ? { Asw: p.dane.A_sw!, rozstaw: oczekiwana(p, 's') } : { Asw: 1000 * oczekiwana(p, 'Asw_s'), rozstaw: 1000 };
    const { model, sekcja } = kratownica(p, strzemiona);
    const { VRds, VRdmax } = nosnoscScinania(model, sekcja, { VEd: 10, MEd: 10, TEd: 0 });
    return [
      ['s' in p.wynik_zrodla ? 's' : 'Asw_s', VRds, p.dane.V_Ed!],
      ...('V_Rdmax' in p.wynik_zrodla ? [['V_Rdmax', VRdmax, oczekiwana(p, 'V_Rdmax')] satisfies Porownanie] : []),
    ];
  },

  polka_srodnik(p) {
    const { b_eff, h_f, d, V_Ed, M_x, dx } = p.dane as Liczby;
    const { model } = zbuduj(p, { przekroj: { ksztalt: 'teowy', bw: p.dane.b_w!, h: d! + 50, bf: b_eff!, hf: h_f!, polka: 'gora' } });
    // PED-2 podaje przyrost momentu na odcinku dx zamiast siły poprzecznej. Ramię z bloku prostokątnego: M = b·x·f_cd·(d − x/2).
    const fcd = (p.wspolczynniki.alpha_cc! * p.dane.f_ck!) / p.wspolczynniki.gamma_c!;
    const sily = V_Ed !== undefined ? { VEd: V_Ed, z: 0.9 * d! }
      : { VEd: (M_x! * 1e3) / dx!, z: (d! * (1 + Math.sqrt(1 - (2 * M_x! * 1e6) / (b_eff! * d! ** 2 * fcd)))) / 2 };
    const n = polaczeniePolki(model, sily)!;
    const wyniki: Liczby = { v_Ed: n.vEd, v_Rdmax: n.vRdmax, Asf_s: n.AsfNaS };
    return Object.keys(p.wynik_zrodla).map((k) => [k, wyniki[k]!, oczekiwana(p, k)]);
  },

  skrecanie(p) {
    const { b, h, d, T_Ed: T, V_Ed: V, A_sl, V_do_interakcji: Vi } = p.dane as Liczby;
    const cotTheta = p.dane.cot_theta ?? p.posrednie_zrodla.cot_theta!;
    const jest = (k: string) => k in p.wynik_zrodla && !(`${p.id}/${k}` in POMINIETE_WIELKOSCI);
    const wyniki: Porownanie[] = [];
    // Źródło, które nie podaje odległości osi prętów, bierze t_ef = A/u. Pręt bez pola tuż przy krawędzi daje to samo.
    const c = p.dane.c_osiowe ?? 10;
    const naroze = { As: 1e-9, y: c };
    const przeciwne = (As: number) => ({ dol: [{ As, y: c }], gora: [{ As, y: h! - c }] });

    const samo = zbuduj(p, {
      przekroj: { ksztalt: 'prostokat', b: b!, h: h! }, parametry: { cotTheta }, ...przeciwne(jest('A_sl_T') ? oczekiwana(p, 'A_sl_T') / 2 : 1),
      strzemiona: { Asw: jest('Asw_s_T') ? 2000 * oczekiwana(p, 'Asw_s_T') : 1, rozstaw: 1000 },
    });
    const t = nosnoscSkrecania(samo.model, samo.sekcja, cotTheta);
    if (jest('T_Rdmax')) wyniki.push(['T_Rdmax', t.TRdmax, oczekiwana(p, 'T_Rdmax')]);
    if (jest('T_Rdc')) wyniki.push(['T_Rdc', t.TRdc, oczekiwana(p, 'T_Rdc')]);
    if (jest('Asw_s_T')) wyniki.push(['Asw_s_T', t.TRdsStrzemiona, T!]);
    if (jest('A_sl_T')) wyniki.push(['A_sl_T', t.TRdsPodluzne, T!]);

    // Ścinanie razem ze skręcaniem, na belce o stałych siłach. Wykorzystania czytamy ze śladu obliczeń.
    if (V === undefined && Vi === undefined) return wyniki;
    const razem = zbuduj(p, {
      przekroj: { ksztalt: 'prostokat', b: b!, h: h! }, parametry: { cotTheta, alfaCC: p.wspolczynniki.alpha_cc_V ?? p.wspolczynniki.alpha_cc! },
      dol: [{ As: A_sl ?? 1000, y: h! - (p.dane.z !== undefined ? p.dane.z / 0.9 : d!) }, naroze], gora: [{ As: 1000, y: h! - c }],
      strzemiona: { Asw: 1000 * (jest('Asw_s_suma') ? oczekiwana(p, 'Asw_s_suma') : jest('Asw_s_V') ? oczekiwana(p, 'Asw_s_V') : 1), rozstaw: 1000 },
    });
    const v = nosnoscScinania(razem.model, razem.sekcja, { VEd: V ?? Vi!, MEd: 0, TEd: 0 });
    if (jest('V_Rdmax')) wyniki.push(['V_Rdmax', v.VRdmax, oczekiwana(p, 'V_Rdmax')]);
    if (jest('V_Rdc')) wyniki.push(['V_Rdc', v.VRdc, oczekiwana(p, 'V_Rdc')]);
    if (jest('Asw_s_V')) wyniki.push(['Asw_s_V', v.VRds, V!]);
    const slad = sladLaczny(razem.model, V ?? Vi!, T ?? oczekiwana(p, 'T_dop_przy_V'));
    if (jest('wyt_629')) wyniki.push(['wyt_629', slad(String.raw`\eta_{beton}`), oczekiwana(p, 'wyt_629')]);
    if (jest('wyt_631')) wyniki.push(['wyt_631', slad(String.raw`\eta_{rysa}`), oczekiwana(p, 'wyt_631')]);
    if (jest('Asw_s_suma')) wyniki.push(['Asw_s_suma', slad(String.raw`\eta_{strzemiona}`), 1]);
    if (jest('T_dop_przy_V')) wyniki.push(['T_dop_przy_V', slad(String.raw`\eta_{beton}`), 1]);
    return wyniki;
  },

  zakotwienie(p) {
    const { phi, sigma_sd, c_d, rho_1 } = p.dane as Liczby;
    const { model } = zbuduj(p, { przekroj: { ksztalt: 'prostokat', b: 300, h: 500 } });
    const n = dlugoscZakotwienia(model, phi!, {
      przyczepnosc: p.dane.warunki === 'zle' ? 'zla' : 'dobra',
      ...(sigma_sd !== undefined ? { sigmaSd: sigma_sd } : {}), ...(c_d !== undefined ? { cd: c_d } : {}),
      ...(rho_1 !== undefined ? { udzialZakladu: rho_1 / 100 } : {}),
    });
    const wyniki: Liczby = { l_bd: n.lbd, l_0: n.l0 };
    return Object.keys(p.wynik_zrodla).map((k) => [k, wyniki[k]!, oczekiwana(p, k)]);
  },
};

function kratownica(p: Przyklad, strzemiona: { Asw: number; rozstaw: number }) {
  // Nośność kratownicy zależy od ramienia z = 0,9d, więc gdy źródło podaje samo z, kładziemy pręty w odpowiednim miejscu.
  const d = p.dane.z !== undefined ? p.dane.z / 0.9 : p.dane.d!;
  return zbuduj(p, {
    przekroj: { ksztalt: 'prostokat', b: p.dane.b_w!, h: d + 50 }, dol: [{ As: 1000, y: 50 }], strzemiona,
    parametry: { alfaCC: p.wspolczynniki.alpha_cc_V ?? p.wspolczynniki.alpha_cc! },
  });
}

function sladLaczny(model: Model, V: number, T: number): (symbol: string) => number {
  const stala = (v: number) => new Float64Array(model.x.length).fill(v);
  const kroki = sladSprawdzenia({ ...model, sekcjaStacji: new Uint16Array(model.x.length) }, {
    Mmin: stala(0), Mmax: stala(0), Vmin: stala(0), Vmax: stala(V), Tmin: stala(0), Tmax: stala(T),
  }, 'scinanieISkrecanie');
  return (symbol) => kroki.find((k) => k.symbol === symbol)!.wynik;
}

describe('przykłady z literatury', () => {
  it.each(PRZYKLADY.filter((p) => !(p.id in POMINIETE)).map((p) => [p.id, p] as const))('%s', (_, p) => {
    const porownania = ZADANIA[p.zadanie]!(p);
    for (const [wielkosc, silnik, oczekiwane] of porownania) {
      const odchylka = Math.abs(silnik / oczekiwane - 1) * 100;
      expect(odchylka, `${wielkosc}: silnik ${silnik}, oczekiwane ${oczekiwane}`).toBeLessThanOrEqual(p.tolerancja_proc);
    }
    // Każda wielkość ze źródła jest porównana albo jawnie pominięta.
    const pominiete = Object.keys(POMINIETE_WIELKOSCI).filter((k) => k.startsWith(`${p.id}/`)).map((k) => k.split('/')[1]);
    expect([...porownania.map(([k]) => k), ...pominiete].sort()).toEqual(Object.keys(p.wynik_zrodla).sort());
  });

  it('pomija tylko przykłady, które istnieją i mają powód', () => {
    const id = new Set(PRZYKLADY.map((p) => p.id));
    expect(Object.keys(POMINIETE).filter((k) => !id.has(k))).toEqual([]);
    expect(PRZYKLADY).toHaveLength(105);
    expect(Object.keys(POMINIETE)).toHaveLength(15);
  });
});

describe('przykład startowy z raportu interfejsu', () => {
  // research/04, rozdział 7: M_Rd = 223,7 kNm i V_Rd,s = 177,8 kN przy d = 452 mm, czyli przy otulinie 30 mm.
  const zOtulina = (otulina: number) => {
    const p = nowyProjekt();
    p.zbrojenie.otulina = otulina;
    p.zbrojenie.prety = [p.zbrojenie.prety[0]!];
    p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 8, ramiona: 2, rozstaw: 200 }];
    const model = zbudujModel(p);
    return { zginanie: nosnoscZginania(model, model.sekcje[0]!, 'dol'), scinanie: nosnoscScinania(model, model.sekcje[0]!, { VEd: 100, MEd: 0, TEd: 0 }) };
  };
  // Blok prostokątny, wzór z podręcznika.
  const blok = (d: number) => {
    const F = (4 * poleKola(20) * 500) / 1.15;
    return (F * (d - F / (2 * 300 * (30 / 1.4)))) / 1e6;
  };

  it('potwierdza wartości z raportu dla otuliny 30 mm', () => {
    const { zginanie, scinanie } = zOtulina(30);
    expect(zginanie.d).toBe(452);
    expect(blok(452)).toBeCloseTo(223.7, 1);
    // Parabola daje o 0,4% mniej niż blok, tyle samo co w tabeli porównawczej w research/01, 4.6.
    expect(zginanie.MRd / 223.7).toBeCloseTo(1, 2);
    expect(zginanie.MRd).toBeLessThan(223.7);
    expect(scinanie.VRds).toBeCloseTo(177.8, 1);
    expect(scinanie.cotTheta).toBe(2);
  });

  it('przy otulinie 25 mm pręty leżą 5 mm niżej, stąd większe wartości', () => {
    const { zginanie, scinanie } = zOtulina(25);
    expect(zginanie.d).toBe(457);
    expect(zginanie.MRd / blok(457)).toBeCloseTo(1, 2);
    expect(scinanie.VRds).toBeCloseTo((177.8 * 457) / 452, 1);
  });
});
