/** Zamiana danych rekordu na dokument `Projekt` i z powrotem oraz policzenie rekordu silnikiem. */
import { analizuj, nowyProjekt, zbudujModel, type Model, type Projekt, type Sprawdzenie } from '@strzemie/silnik';
import { nosnoscScinania, nosnoscSkrecania, nosnoscZginania, sprawdzeniaKonstrukcyjne } from '../../silnik/src/sgn/index.ts';
import { zRekord, type DaneBelki, type Meta, type Rekord } from './rekord.ts';

/** Belka swobodnie podparta. Obciążenie równomierne jest dobrane tak, żeby w środku dać dokładnie `m_qp_knm`. */
export function rekordNaProjekt(dane: DaneBelki, nazwa = 'Belka z zestawu przykładów'): Projekt {
  const podstawa = nowyProjekt();
  const L = dane.l_eff_mm / 1000;
  const q = (8 * dane.m_qp_knm) / L ** 2;
  const zasieg = { odX: 0, doX: L };
  return {
    ...podstawa,
    nazwa,
    belka: { dlugosc: L, podpory: podstawa.belka.podpory.map((p, i) => ({ ...p, x: i === 0 ? 0 : L })) },
    przekroj: { ksztalt: 'prostokat', b: dane.b_mm, h: dane.h_mm },
    materialy: { ...podstawa.materialy, beton: dane.beton },
    zbrojenie: {
      otulina: dane.c_nom_mm,
      prety: [
        { id: 'dol-1', polozenie: 'dol', warstwa: 1, liczba: dane.n_dol_szt, srednica: dane.fi_dol_mm, ...zasieg },
        { id: 'gora-1', polozenie: 'gora', warstwa: 1, liczba: dane.n_gora_szt, srednica: dane.fi_gora_mm, ...zasieg },
      ],
      strzemiona: [{ id: 's-1', ...zasieg, srednica: dane.fi_strz_mm, ramiona: dane.n_ciec_strz, rozstaw: dane.s_strz_mm }],
    },
    ciezarWlasny: false,
    obciazenia: [{
      id: 'q-1', nazwa: 'Prawie stałe, razem z ciężarem belki', dzialanie: 'G', rodzaj: 'liniowe',
      x1: 0, x2: L, q1: q, q2: q, mimosrod: 0,
    }],
  };
}

/** Dane rekordu z projektu. null = belka nie mieści się w formacie, np. ma dwa przęsła albo drugą warstwę prętów. */
export function projektNaDane(projekt: Projekt): DaneBelki | null {
  const { przekroj, belka: { dlugosc }, zbrojenie: { otulina, prety, strzemiona }, materialy: { beton }, obciazenia } = projekt;
  const dol = prety.find((g) => g.polozenie === 'dol');
  const gora = prety.find((g) => g.polozenie === 'gora');
  const strzemie = strzemiona[0];
  const q = obciazenia[0];
  if (przekroj.ksztalt !== 'prostokat' || !dol || !gora || !strzemie || q?.rodzaj !== 'liniowe') return null;
  const dane: DaneBelki = {
    b_mm: przekroj.b, h_mm: przekroj.h, l_eff_mm: Math.round(dlugosc * 1e6) / 1e3, beton, c_nom_mm: otulina,
    n_dol_szt: dol.liczba, fi_dol_mm: dol.srednica, n_gora_szt: gora.liczba, fi_gora_mm: gora.srednica,
    fi_strz_mm: strzemie.srednica, n_ciec_strz: strzemie.ramiona, s_strz_mm: strzemie.rozstaw,
    m_qp_knm: Number(((q.q1 * dlugosc ** 2) / 8).toPrecision(12)),
  };
  // Wszystko, czego format nie zapisuje, musi być takie jak w projekcie odtworzonym z rekordu.
  return bezOpisow(rekordNaProjekt(dane)) === bezOpisow(projekt) ? dane : null;
}

/** Treść projektu bez nazw i identyfikatorów, z liczbami do 10 cyfr, bo obciążenie wraca z momentu z błędem zaokrągleń. */
const bezOpisow = (projekt: Projekt): string =>
  JSON.stringify(projekt, (klucz, w: unknown) => (
    klucz === 'nazwa' || klucz === 'id' ? undefined
      : typeof w === 'number' ? Number(w.toPrecision(10))
        : w !== null && typeof w === 'object' && !Array.isArray(w) ? Object.fromEntries(Object.entries(w).sort(([a], [b]) => (a < b ? -1 : 1)))
          : w));

/** Tyle cyfr mają wyniki w rekordzie. Błąd zaokrąglenia nie przekracza wtedy 0,005%. */
const CYFRY = 5;
const zaokraglij = (v: number): number => Number(v.toPrecision(CYFRY));

/** Rekord bez numeru i nazwy zbioru. */
export type PoliczonaBelka = Omit<Rekord, 'id' | 'zbior'>;

/** Założenia zamrożonego eksperymentu: ugięcie z pełzaniem proporcjonalnym do naprężenia. Silnik liczy dziś także pełzanie nieliniowe (3.7). */
export const UPROSZCZENIA_ZESTAWU = { pelzanieLiniowe: true } as const;

export function policzBelke(dane: DaneBelki): PoliczonaBelka {
  const projekt = rekordNaProjekt(dane);
  const wynik = analizuj(projekt, UPROSZCZENIA_ZESTAWU);
  if (!wynik.ok) throw new Error(`Silnik nie policzył belki: ${wynik.uwagi.map((u) => u.tresc).join(' ')}`);
  const { model, analiza } = wynik;
  const srodek = model.x.findIndex((x) => x >= projekt.belka.dlugosc / 2 - 1e-6);
  const zginanie = zginanieBelki(model);
  const { VRds, VRdmax, VRd, cotTheta } = analiza.nosnosci;
  const wartosc = (id: string): number => analiza.sprawdzenia.find((s) => s.id === id)!.wartosc;
  const w = wartosc('sgu-rysa');
  const pole = (n: number, fi: number): number => (n * Math.PI * fi ** 2) / 4;
  const [strzemiona, beton, decyduje] = [VRds[srodek]!, VRdmax[srodek]!, VRd[srodek]!];
  return {
    b_mm: dane.b_mm, h_mm: dane.h_mm, l_eff_mm: dane.l_eff_mm, beton: dane.beton, f_ck_mpa: model.beton.fck, f_yk_mpa: 500,
    c_nom_mm: dane.c_nom_mm, n_dol_szt: dane.n_dol_szt, fi_dol_mm: dane.fi_dol_mm, n_gora_szt: dane.n_gora_szt, fi_gora_mm: dane.fi_gora_mm,
    fi_strz_mm: dane.fi_strz_mm, n_ciec_strz: dane.n_ciec_strz, s_strz_mm: dane.s_strz_mm,
    d_mm: zaokraglij(zginanie.d),
    d2_mm: zaokraglij(dane.h_mm - model.prety[1]![0]!.y),
    as_dol_mm2: zaokraglij(pole(dane.n_dol_szt, dane.fi_dol_mm)),
    as_gora_mm2: zaokraglij(pole(dane.n_gora_szt, dane.fi_gora_mm)),
    asw_s_mm2_m: zaokraglij((pole(dane.n_ciec_strz, dane.fi_strz_mm) * 1000) / dane.s_strz_mm),
    m_qp_knm: dane.m_qp_knm,
    m_rd_knm: zaokraglij(analiza.nosnosci.MRdDol[srodek]!),
    v_rd_kn: zaokraglij(decyduje),
    t_rd_knm: zaokraglij(samoSkrecanie(model)),
    w_k_mm: zaokraglij(w),
    f_mm: zaokraglij(wartosc('sgu-ugiecie-1')),
    ctg_v: zaokraglij(cotTheta[srodek]!),
    stal_plynie: zginanie.postac === 'stalPlynie' ? 1 : 0,
    zarysowana: w > 0 ? 1 : 0,
    ogranicza_v: decyduje > Math.min(strzemiona, beton) ? 'bez_strzemion'
      : Math.abs(strzemiona - beton) <= 1e-9 * beton ? 'oba' : strzemiona < beton ? 'strzemiona' : 'beton',
  };
}

/** Pełny, sprawdzony rekord. */
export const rekordBelki = (dane: DaneBelki, opis: Pick<Rekord, 'id' | 'zbior'>): Rekord =>
  zRekord.parse({ ...opis, ...policzBelke(dane) });

/** Nośność na zginanie bez analizy całej belki. Potrzebna, zanim znamy obciążenie. */
export const zginanieBelki = (model: Model) => nosnoscZginania(model, model.sekcje[0]!, 'dol');

/**
 * Warunki konstrukcyjne silnika bez liczenia statyki. Z obciążenia potrzebują tylko tego, że rozciągany jest dół,
 * więc wystarcza jednostkowy moment. Zakotwienie na podporze zależy od siły i tu się nie liczy.
 */
export function warunkiKonstrukcyjne(model: Model): Sprawdzenie[] {
  const zera = new Float64Array(model.x.length);
  return sprawdzeniaKonstrukcyjne(model, { Mmin: zera, Mmax: zera.map(() => 1), Vmin: zera, Vmax: zera, Tmin: zera, Tmax: zera });
}

export const modelBelki = (dane: DaneBelki): Model => zbudujModel(rekordNaProjekt(dane));

/**
 * T_Rd, gdy na belkę działa tylko skręcanie. `analizuj` przy braku skręcania podaje T_Rd dla kąta najlepszego dla ścinania,
 * więc kąt dobieramy tu tą samą funkcją silnika, ale dla czystego skręcania. Wielkość momentu nie wpływa na ten kąt.
 */
function samoSkrecanie(model: Model): number {
  const sekcja = model.sekcje[0]!;
  const { cotTheta } = nosnoscScinania(model, sekcja, { VEd: 0, MEd: 0, TEd: 1 });
  return nosnoscSkrecania(model, sekcja, cotTheta).TRd;
}

/** Trzy nośności jednego przekroju, bez statyki i użytkowalności. Punkt odniesienia dla pomiaru czasu. */
export function nosnosciPrzekroju(model: Model): number {
  const sekcja = model.sekcje[0]!;
  return zginanieBelki(model).MRd + nosnoscScinania(model, sekcja, { VEd: 1, MEd: 1, TEd: 0 }).VRd + samoSkrecanie(model);
}

/** Założenia odczytane z projektu, który naprawdę liczy silnik. */
export function zalozeniaZestawu(): Meta['zalozenia'] {
  const { parametry: p, srodowisko } = nowyProjekt();
  return {
    gamma_c: p.gammaC, gamma_s: p.gammaS, alfa_cc: p.alfaCC, ctg_min: p.cotThetaMin, ctg_max: p.cotThetaMax,
    w_gran_mm: p.wMax, ugiecie_gran: `l_eff/${p.ugiecieGraniczne}`,
    schemat_statyczny: 'swobodnie podparta, obciążenie równomierne prawie stałe',
    wilgotnosc_proc: srodowisko.wilgotnosc, wiek_obciazenia_dni: srodowisko.wiekObciazenia,
    pelzanie: 'końcowe, PN-EN 1992-1-1 zał. B', skurcz: true,
    skrecanie: 'samo skręcanie, ctg dobrany do skręcania',
  };
}
