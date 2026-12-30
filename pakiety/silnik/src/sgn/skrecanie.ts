/**
 * Skręcanie wg 6.3. Przekrój lity pracuje jak rura o cienkiej ściance: po obwodzie biegną ściskane krzyżulce betonowe,
 * a rozciąganie przejmują strzemiona (jedno ramię na ściankę) i pręty podłużne. Skrzynka jest taką rurą z natury.
 *
 * Przekrój z półkami jest otwarty. Domyślnie skręca się sam środnik, co jest po bezpiecznej stronie. Gdy półki mają własne
 * zamknięte strzemiona, liczymy też podziały na prostokąty (6.3.1(3) do (5)) i bierzemy najmocniejszy. Norma nie mówi,
 * który podział wybrać. Każdy spełnia równowagę, więc każdy jest dolnym oszacowaniem nośności i wolno wziąć największe.
 */
import type { Model, Sekcja } from '../model.ts';
import { zakresSrodnika } from '../przekroj/geometria.ts';
import { poleKola } from '../przekroj/prety.ts';
import type { PodzialNaRury, Rura } from '../przekroj/rury.ts';
import type { Krok } from '../wyniki.ts';
import { fcd, fctd, fyd, fywd, ni, polePretow, polozeniePreta, tex, type Strona } from './wspolne.ts';

export interface PrzekrojZastepczy extends PodzialNaRury {
  /** Opór strzemion całości, mm³: T_Rd,s,w = f_ywd·oporStrzemion·cot θ. Dla jednej rury 2·A_k·A_sw1/s. */
  oporStrzemion: number;
}

export interface NosnoscSkrecania extends PrzekrojZastepczy {
  /** Moment rysujący, do którego wystarcza zbrojenie minimalne, kNm. */
  TRdc: number;
  /** Zmiażdżenie krzyżulców, kNm. */
  TRdmax: number;
  TRdsStrzemiona: number;
  TRdsPodluzne: number;
  /** Miarodajna nośność na samo skręcanie, kNm. */
  TRd: number;
}

/** Największa z odległości krawędzi betonu od osi najbliższego pręta podłużnego, liczona dla każdej strony osobno, mm. */
export function odlegloscOsiPretow(model: Model, sekcja: Sekcja): number {
  const { h, srodniki } = model.geometria;
  let [dol, gora, bok] = [Infinity, Infinity, Infinity];
  for (const p of sekcja.prety) {
    const strona = polozeniePreta(model, p);
    if (strona === 'dol') dol = Math.min(dol, p.y);
    else if (strona === 'gora') gora = Math.min(gora, h - p.y);
    else bok = Math.min(bok, p.z - zakresSrodnika(srodniki[0]!, h, p.y, 0).od, zakresSrodnika(srodniki.at(-1)!, h, p.y, 0).do - p.z);
  }
  const jest = (c: number) => (c === Infinity ? 0 : c);
  return Math.max(0, jest(dol), jest(gora), jest(bok));
}

/** Strzemiona pracujące w jednej ściance rury, mm²/mm. */
function strzemionaRury({ projekt: { zbrojenie: { polki } } }: Model, { strzemiona: s }: Sekcja, czesc: Rura['czesc']): number {
  if (czesc === 'calosc' || czesc === 'srodnik') return s ? s.Asw1 / s.rozstaw : 0;
  return polki ? poleKola(polki.srednica) / polki.rozstaw : 0;
}

function zeStrzemionami(model: Model, sekcja: Sekcja, podzial: PodzialNaRury): PrzekrojZastepczy {
  let oporStrzemion = Infinity;
  podzial.rury.forEach((r, i) => {
    oporStrzemion = Math.min(oporStrzemion, (2 * r.Ak * strzemionaRury(model, sekcja, r.czesc)) / podzial.udzialy[i]!);
  });
  return { ...podzial, oporStrzemion };
}

/** Rury, którymi przekrój opiera się skręcaniu. Z kilku dozwolonych podziałów wybiera ten o największej nośności przy θ = 45°. */
export function przekrojZastepczy(model: Model, sekcja: Sekcja, slad?: Krok[]): PrzekrojZastepczy {
  const c = odlegloscOsiPretow(model, sekcja);
  const wszystkie = model.geometria.rury(c);
  const dozwolone = model.projekt.zbrojenie.polki?.zamkniete ? wszystkie : wszystkie.slice(0, 1);
  if (dozwolone.length === 1 && !slad) return zeStrzemionami(model, sekcja, dozwolone[0]!);

  const nosnosc = (p: PrzekrojZastepczy) => {
    const beton = (ni(model) * fcd(model) * p.oporBetonu) / 2;
    return sekcja.strzemiona ? Math.min(beton, fywd(model) * p.oporStrzemion) : beton;
  };
  const warianty = dozwolone.map((podzial) => zeStrzemionami(model, sekcja, podzial));
  const wybrany = warianty.reduce((a, b) => (nosnosc(b) > nosnosc(a) ? b : a));
  if (slad) opiszRury(slad, wybrany, c, warianty.map((w) => nosnosc(w) / 1e6));
  return wybrany;
}

const NAZWA_CZESCI: Record<Rura['czesc'], string> = { calosc: 'całego przekroju', srodnik: 'środnika', dol: 'półki dolnej', gora: 'półki górnej' };

function opiszRury(slad: Krok[], { rury, udzialy }: PodzialNaRury, c: number, warianty: number[]): void {
  if (warianty.length > 1) {
    const najwieksza = Math.max(...warianty);
    slad.push({
      symbol: 'T_{Rd,45}', punkt: '6.3.1(3), (5)', jednostka: 'kNm', wynik: najwieksza,
      opis: `Przekrój otwarty wolno podzielić na prostokąty, ale norma nie mówi jak. Przyjęte założenie: program liczy ${warianty.length} podziały i bierze najmocniejszy. Każdy spełnia równowagę, więc prawdziwa nośność nie jest mniejsza. Tu wygrywa ${
        rury.length === 1 ? 'sam środnik' : `podział na ${rury.length} części`}.`,
      wzor: String.raw`T_{Rd,45} = \max_{podzialy} \min_i \frac{T_{Rd,i} \cdot \sum J}{J_i}`,
      podstawienie: String.raw`\max(${warianty.map((T) => tex(T, 2)).join('; ')})`,
    });
  }
  const sumaJ = rury.reduce((s, r) => s + r.J, 0);
  rury.forEach((r, i) => {
    const gdzie = rury.length > 1 ? ` Dotyczy ${NAZWA_CZESCI[r.czesc]}.` : '';
    const prostokat = r.lita && Math.abs(r.u - 2 * (r.b + r.h)) < 1e-6;
    const [t] = r.scianki;
    slad.push({
      symbol: 't_{ef}', punkt: '6.3.2(1)', jednostka: 'mm', wynik: r.tef,
      opis: r.lita
        ? `Grubość ścianki rury, którą zastępujemy pełny przekrój. Nie mniejsza niż dwie odległości krawędzi od osi prętów podłużnych.${gdzie}`
        : 'Grubość najcieńszej ścianki skrzynki. Rura nie może mieć ścianki grubszej niż prawdziwa.',
      wzor: prostokat ? String.raw`t_{ef} = \max(\frac{b \cdot h}{2 \cdot (b + h)}; 2 \cdot c)`
        : r.lita ? String.raw`t_{ef} = \max(\frac{A}{u}; 2 \cdot c)` : String.raw`t_{ef} = \min(\max(\frac{A}{u}; 2 \cdot c); t)`,
      podstawienie: prostokat
        ? String.raw`\max(\frac{${tex(r.b)} \cdot ${tex(r.h)}}{2 \cdot (${tex(r.b)} + ${tex(r.h)})}; 2 \cdot ${tex(c, 2)})`
        : r.lita ? String.raw`\max(\frac{${tex(r.A, 0)}}{${tex(r.u)}}; 2 \cdot ${tex(c, 2)})`
          : String.raw`\min(\max(\frac{${tex(r.A, 0)}}{${tex(r.u)}}; 2 \cdot ${tex(c, 2)}); ${tex(r.tef)})`,
    }, {
      symbol: 'A_k', punkt: '6.3.2(1)', jednostka: 'mm²', wynik: r.Ak,
      opis: `Pole zamknięte linią środkową ścianek. Im większe, tym skuteczniej przekrój opiera się skręcaniu.${gdzie}`,
      wzor: prostokat ? String.raw`A_k = (b - t_{ef}) \cdot (h - t_{ef})`
        : r.lita ? String.raw`A_k = b_{k} \cdot h_{k}` : String.raw`A_k = (b - t_w) \cdot (h - \frac{t_g + t_d}{2})`,
      podstawienie: !t ? '0' : prostokat ? String.raw`(${tex(r.b)} - ${tex(r.tef, 2)}) \cdot (${tex(r.h)} - ${tex(r.tef, 2)})`
        : String.raw`${tex(r.Ak / wysokoscRury(r), 2)} \cdot ${tex(wysokoscRury(r), 2)}`,
    }, {
      symbol: 'u_k', punkt: '6.3.2(3)', jednostka: 'mm', wynik: r.uk,
      opis: `Obwód linii środkowej ścianek, po którym rozkładają się pręty podłużne.${gdzie}`,
      wzor: prostokat ? String.raw`u_k = 2 \cdot (b + h - 2 \cdot t_{ef})` : String.raw`u_k = \sum s_i`,
      podstawienie: !t ? '0' : prostokat ? String.raw`2 \cdot (${tex(r.b)} + ${tex(r.h)} - 2 \cdot ${tex(r.tef, 2)})`
        : r.scianki.map((s) => tex(dlugoscScianki(s), 2)).join(' + '),
    });
    if (rury.length > 1) {
      slad.push({
        symbol: String.raw`\frac{J_i}{\sum J}`, punkt: '6.3.1(4)', jednostka: '', wynik: udzialy[i]!,
        opis: `Część momentu, która przypada na tę rurę. Sztywniejszy prostokąt bierze więcej.${gdzie}`,
        wzor: String.raw`\frac{J_i}{\sum J}`,
        podstawienie: String.raw`\frac{${tex(r.J / 1e6)}}{${tex(sumaJ / 1e6)}}`,
      });
    }
  });
}

const dlugoscScianki = ({ od, do: dokad }: Rura['scianki'][number]): number => Math.hypot(dokad.y - od.y, dokad.z - od.z);

/** Odległość osi górnej ścianki od osi dolnej, mm. Tyle liczy się w pionowej ściance skrzynki. */
export const wysokoscRury = ({ scianki }: Rura): number => scianki[2]!.od.y - scianki[0]!.od.y;

/**
 * Siła poprzeczna w bardziej obciążonej ściance skrzynki, kN: połowa ścinania i przepływ od skręcania na wysokości ścianki.
 * W drugiej ściance ten przepływ się odejmuje.
 */
export const silaWSciance = (rura: Rura, VEd: number, TEd: number): number =>
  Math.abs(VEd) / 2 + (Math.abs(TEd) * 1e3 * wysokoscRury(rura)) / (2 * rura.Ak);

/**
 * Pręty podłużne jednego pasa: główne tej strony i połowa bocznych, mm².
 * Siła podłużna od skręcania rozkłada się równo na oba pasy, więc nadmiar prętów w jednym nie pomaga drugiemu.
 */
export const polePasa = (model: Model, sekcja: Sekcja, strona: Strona): number =>
  polePretow(model, sekcja, strona) + polePretow(model, sekcja, 'bok') / 2;

/** Ile razy siła podłużna zmienia moment rysujący i nośność krzyżulców. */
export interface WplywPodluznej {
  rysa: number;
  krzyzulce: number;
}

export function nosnoscSkrecania(model: Model, sekcja: Sekcja, cotTheta: number, slad?: Krok[], podluzna?: WplywPodluznej): NosnoscSkrecania {
  const zastepczy = przekrojZastepczy(model, sekcja, slad);
  const { tef, Ak, uk, oporBetonu, oporStrzemion, lity, rury } = zastepczy;
  /** W podziale nośność całości wyznacza najsłabsza część, więc wzory dla jednej rury mają wtedy inną postać. */
  const jedna = rury.length === 1;
  if (Ak === 0) return { ...zastepczy, TRdc: 0, TRdmax: 0, TRdsStrzemiona: 0, TRdsPodluzne: 0, TRd: 0 };

  const fct = fctd(model, slad);
  const TRdc = podluzna ? (podluzna.rysa * oporBetonu * fct) / 1e6 : (oporBetonu * fct) / 1e6;
  slad?.push({
    symbol: 'T_{Rd,c}', punkt: '6.3.2(5)', jednostka: 'kNm', wynik: TRdc,
    opis: lity ? 'Moment skręcający, przy którym beton się rysuje. Do tej wartości wystarcza zbrojenie minimalne.'
      : 'Moment skręcający, przy którym beton się rysuje. Skrzynka i tak potrzebuje strzemion, bo ulga z (6.31) dotyczy tylko przekrojów litych.',
    wzor: podluzna && podluzna.rysa !== 1 && jedna ? String.raw`T_{Rd,c} = 2 \cdot A_k \cdot t_{ef} \cdot f_{ctd} \cdot \sqrt{1 + \frac{\sigma_{cp}}{f_{ctd}}}`
      : jedna ? String.raw`T_{Rd,c} = 2 \cdot A_k \cdot t_{ef} \cdot f_{ctd}`
      : String.raw`T_{Rd,c} = \min_i \frac{2 \cdot A_{k,i} \cdot t_{ef,i} \cdot \sum J}{J_i} \cdot f_{ctd}`,
    podstawienie: podluzna && podluzna.rysa !== 1 && jedna ? String.raw`2 \cdot ${tex(Ak, 0)} \cdot ${tex(tef, 2)} \cdot ${tex(fct, 3)} \cdot ${tex(podluzna.rysa, 3)} \cdot 10^{-6}`
      : jedna ? String.raw`2 \cdot ${tex(Ak, 0)} \cdot ${tex(tef, 2)} \cdot ${tex(fct, 3)} \cdot 10^{-6}`
      : String.raw`${tex(oporBetonu, 0)} \cdot ${tex(fct, 3)} \cdot 10^{-6}`,
  });

  const nu = ni(model, slad);
  const fc = fcd(model, slad);
  const TRdmax = (podluzna ? podluzna.krzyzulce : 1) * ((nu * fc * oporBetonu * cotTheta) / (1 + cotTheta ** 2) / 1e6);
  slad?.push({
    symbol: 'T_{Rd,max}', punkt: '6.3.2(4) (6.30)', jednostka: 'kNm', wynik: TRdmax,
    opis: 'Moment skręcający, przy którym miażdżą się ukośne krzyżulce betonowe. Strzemiona tej wartości nie podniosą.',
    wzor: jedna ? String.raw`T_{Rd,max} = 2 \cdot \nu \cdot f_{cd} \cdot A_k \cdot t_{ef} \cdot \frac{\cot\theta}{1 + \cot^2\theta}`
      : String.raw`T_{Rd,max} = \min_i \frac{2 \cdot A_{k,i} \cdot t_{ef,i} \cdot \sum J}{J_i} \cdot \nu \cdot f_{cd} \cdot \frac{\cot\theta}{1 + \cot^2\theta}`,
    podstawienie: jedna
      ? String.raw`2 \cdot ${tex(nu, 3)} \cdot ${tex(fc, 2)} \cdot ${tex(Ak, 0)} \cdot ${tex(tef, 2)} \cdot \frac{${tex(cotTheta, 3)}}{1 + ${tex(cotTheta, 3)}^2} \cdot 10^{-6}`
      : String.raw`${tex(oporBetonu, 0)} \cdot ${tex(nu, 3)} \cdot ${tex(fc, 2)} \cdot \frac{${tex(cotTheta, 3)}}{1 + ${tex(cotTheta, 3)}^2} \cdot 10^{-6}`,
  });

  let TRdsStrzemiona = 0;
  const s = sekcja.strzemiona;
  if (s) {
    const fyw = fywd(model, slad);
    TRdsStrzemiona = (oporStrzemion * fyw * cotTheta) / 1e6;
    slad?.push({
      symbol: 'T_{Rd,s,w}', punkt: '6.3.2(2) (6.26), (6.27), (6.8)', jednostka: 'kNm', wynik: TRdsStrzemiona,
      opis: !lity ? 'Moment skręcający, który przeniosą strzemiona. W ściance skrzynki pracują wszystkie jej ramiona.'
        : jedna ? 'Moment skręcający, który przeniosą strzemiona. Na ściankę przypada jedno ramię strzemienia, nie wszystkie.'
          : 'Moment skręcający, który przeniosą strzemiona środnika i półek. Decyduje część, w której wyczerpią się pierwsze.',
      wzor: jedna ? String.raw`T_{Rd,s,w} = 2 \cdot A_k \cdot \frac{A_{sw1}}{s} \cdot f_{ywd} \cdot \cot\theta`
        : String.raw`T_{Rd,s,w} = \min_i \frac{2 \cdot A_{k,i} \cdot \sum J}{J_i} \cdot \frac{A_{sw1,i}}{s_i} \cdot f_{ywd} \cdot \cot\theta`,
      podstawienie: jedna
        ? String.raw`2 \cdot ${tex(Ak, 0)} \cdot \frac{${tex(s.Asw1, 2)}}{${tex(s.rozstaw)}} \cdot ${tex(fyw)} \cdot ${tex(cotTheta, 3)} \cdot 10^{-6}`
        : String.raw`${tex(oporStrzemion, 0)} \cdot ${tex(fyw)} \cdot ${tex(cotTheta, 3)} \cdot 10^{-6}`,
    });
  }

  const fy = fyd(model, slad);
  const pasy = { dol: polePasa(model, sekcja, 'dol'), gora: polePasa(model, sekcja, 'gora') };
  const Asl = 2 * Math.min(pasy.dol, pasy.gora);
  const TRdsPodluzne = (2 * Ak * Asl * fy) / (uk * cotTheta) / 1e6;
  slad?.push({
    symbol: 'T_{Rd,s,l}', punkt: '6.3.2(3) (6.28)', jednostka: 'kNm', wynik: TRdsPodluzne,
    opis: 'Moment skręcający, który przeniosą pręty podłużne. Skręcanie rozciąga dół i górę jednakowo, więc liczy się podwojone pole słabszego pasa.',
    wzor: String.raw`T_{Rd,s,l} = \frac{2 \cdot A_k \cdot 2 \cdot \min(A_{sl,dol}; A_{sl,gora}) \cdot f_{yd}}{u_k \cdot \cot\theta}`,
    podstawienie: String.raw`\frac{2 \cdot ${tex(Ak, 0)} \cdot 2 \cdot \min(${tex(pasy.dol)}; ${tex(pasy.gora)}) \cdot ${tex(fy)}}{${tex(uk, 2)} \cdot ${tex(cotTheta, 3)}} \cdot 10^{-6}`,
  });

  const kratownica = Math.min(TRdmax, TRdsStrzemiona, TRdsPodluzne);
  const TRd = lity ? Math.max(TRdc, kratownica) : kratownica;
  if (!slad) return { ...zastepczy, TRdc, TRdmax, TRdsStrzemiona, TRdsPodluzne, TRd };
  const ogniwa = String.raw`\min(${tex(TRdmax, 2)}; ${tex(TRdsStrzemiona, 2)}; ${tex(TRdsPodluzne, 2)})`;
  slad.push({
    symbol: 'T_{Rd}', punkt: '6.3.2', jednostka: 'kNm', wynik: TRd,
    opis: lity ? 'Nośność na samo skręcanie: najsłabsze z ogniw kratownicy albo beton niezarysowany, gdy przenosi więcej.'
      : 'Nośność na samo skręcanie: najsłabsze z ogniw kratownicy. Samego betonu nie liczymy, bo (6.31) dotyczy przekrojów litych.',
    wzor: lity ? String.raw`T_{Rd} = \max(T_{Rd,c}; \min(T_{Rd,max}; T_{Rd,s,w}; T_{Rd,s,l}))` : String.raw`T_{Rd} = \min(T_{Rd,max}; T_{Rd,s,w}; T_{Rd,s,l})`,
    podstawienie: lity ? String.raw`\max(${tex(TRdc, 2)}; ${ogniwa})` : ogniwa,
  });
  return { ...zastepczy, TRdc, TRdmax, TRdsStrzemiona, TRdsPodluzne, TRd };
}

/** Na co idą pręty jednego pasa, mm². `zginanie + scinanie + skrecanie + wolne = calkowite`, a `wolne` poniżej zera to brak. */
export interface PodzialPretow {
  calkowite: number;
  zginanie: number;
  /** Dodatkowe rozciąganie od ścinania, ΔF_td z 6.2.3(7), wprowadzone przez przesunięcie wykresu momentów. */
  scinanie: number;
  skrecanie: number;
  wolne: number;
}

export interface SilyPasa {
  /** Moment rozciągający ten pas, kNm. Ujemny = pas jest zawsze ściskany. */
  MEd: number;
  /** Ten sam moment po przesunięciu wykresu o a_l, kNm. */
  MPrzesuniety: number;
  /** Nośność na zginanie przy rozciąganiu tego pasa, kNm. */
  MRd: number;
  /** Ramię, którym moment ściska ten pas, mm. Potrzebne, gdy `MPrzesuniety` < 0. */
  zSciskania: number;
  TEd: number;
  cotTheta: number;
}

/**
 * Podział prętów pasa na zginanie, ścinanie i skręcanie, 6.3.2(3).
 * Część na zginanie jest proporcjonalna do M_Ed/M_Rd. W pasie ściskanym siła od zginania zmniejsza rozciąganie od skręcania.
 */
export function podzialPretow(model: Model, sekcja: Sekcja, strona: Strona, sily: SilyPasa, slad?: Krok[]): PodzialPretow {
  const { MEd, MPrzesuniety, MRd, zSciskania, TEd, cotTheta } = sily;
  const { Ak, uk } = przekrojZastepczy(model, sekcja);
  const fy = fyd(model, slad);
  const calkowite = polePasa(model, sekcja, strona);
  const naZginanie = (M: number) => (M > 0 && MRd > 0 && calkowite > 0 ? (calkowite * M) / MRd : 0);
  const zginanie = naZginanie(MEd);
  // Przy nieskończonym wytężeniu pręty zajmuje już samo zginanie.
  const scinanie = zginanie === Infinity ? 0 : naZginanie(MPrzesuniety) - zginanie;
  const odSkrecania = Ak === 0 ? 0 : (TEd * 1e6 * uk * cotTheta) / (4 * Ak);
  const docisk = MPrzesuniety < 0 && zSciskania > 0 ? (-MPrzesuniety * 1e6) / zSciskania : 0;
  const skrecanie = Math.max(0, odSkrecania - docisk) / fy;
  const wolne = calkowite - zginanie - scinanie - skrecanie;

  if (slad) {
    const pas = strona === 'dol' ? 'dolnego' : 'górnego';
    slad.push(
      {
        symbol: 'A_{sl}', punkt: '6.3.2(3)', jednostka: 'mm²', wynik: calkowite,
        opis: `Pręty pasa ${pas}: główne i połowa bocznych.`,
        wzor: String.raw`A_{sl} = A_{s} + \frac{A_{s,bok}}{2}`,
        podstawienie: String.raw`${tex(polePretow(model, sekcja, strona))} + \frac{${tex(polePretow(model, sekcja, 'bok'))}}{2}`,
      },
      {
        symbol: 'A_{sl,M}', punkt: '6.1', jednostka: 'mm²', wynik: zginanie,
        opis: `Część prętów pasa ${pas} zajęta przez zginanie.`,
        wzor: String.raw`A_{sl,M} = A_{sl} \cdot \frac{M_{Ed}}{M_{Rd}}`,
        podstawienie: zginanie > 0 ? String.raw`${tex(calkowite)} \cdot \frac{${tex(MEd, 2)}}{${tex(MRd, 2)}}` : '0',
      },
      {
        symbol: 'A_{sl,V}', punkt: '6.2.3(7), 9.2.1.3(2)', jednostka: 'mm²', wynik: scinanie,
        opis: 'Dodatek od ścinania. Ukośna rysa sprawia, że pręt czuje moment z sąsiedniego przekroju, większy o tę część.',
        wzor: String.raw`A_{sl,V} = A_{sl} \cdot \frac{M_{Ed}(a_l) - M_{Ed}}{M_{Rd}}`,
        podstawienie: scinanie > 0
          ? String.raw`${tex(calkowite)} \cdot \frac{${tex(MPrzesuniety, 3)} - ${tex(Math.max(0, MEd), 3)}}{${tex(MRd, 2)}}` : '0',
      },
      {
        symbol: 'A_{sl,T}', punkt: '6.3.2(3) (6.28)', jednostka: 'mm²', wynik: skrecanie,
        opis: docisk > 0
          ? 'Połowa siły podłużnej od skręcania, pomniejszona o ściskanie, które daje w tym pasie zginanie.'
          : 'Połowa siły podłużnej od skręcania. Druga połowa przypada na przeciwny pas.',
        wzor: String.raw`A_{sl,T} = \frac{1}{f_{yd}} \cdot \max(0; \frac{T_{Ed} \cdot u_k \cdot \cot\theta}{2 \cdot 2 \cdot A_k} - \frac{|M_{Ed}|}{z})`,
        podstawienie: odSkrecania === 0 ? '0' : String.raw`\frac{1}{${tex(fy)}} \cdot \max(0; \frac{${tex(TEd, 3)} \cdot 10^{6} \cdot ${tex(uk, 2)} \cdot ${tex(cotTheta, 3)}}{2 \cdot 2 \cdot ${tex(Ak, 0)}} - ${tex(docisk, 0)})`,
      },
      {
        symbol: 'A_{sl,wolne}', punkt: '6.3.2(3)', jednostka: 'mm²', wynik: wolne,
        opis: wolne >= 0
          ? 'Tyle prętów zostaje w zapasie. Wszystkie części dodane razem dają całe pole pasa.'
          : 'Wartość ujemna: tyle prętów brakuje, żeby pas przeniósł zginanie, ścinanie i skręcanie razem.',
        wzor: String.raw`A_{sl,wolne} = A_{sl} - A_{sl,M} - A_{sl,V} - A_{sl,T}`,
        podstawienie: `${tex(calkowite, 2)} - ${tex(zginanie, 2)} - ${tex(scinanie, 2)} - ${tex(skrecanie, 2)}`,
      },
    );
  }
  return { calkowite, zginanie, scinanie, skrecanie, wolne };
}
