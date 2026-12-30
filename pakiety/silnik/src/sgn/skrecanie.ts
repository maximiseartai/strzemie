/**
 * Skręcanie wg 6.3. Przekrój lity pracuje jak rura o cienkiej ściance: po obwodzie biegną ściskane krzyżulce betonowe,
 * a rozciąganie przejmują strzemiona (jedno ramię na ściankę) i pręty podłużne.
 * W przekroju teowym liczymy sam środnik jako prostokąt. Udział półek pomijamy, co jest po bezpiecznej stronie (6.3.1(3)).
 */
import type { Model, Sekcja } from '../model.ts';
import type { Krok } from '../wyniki.ts';
import { fcd, fctd, fyd, fywd, ni, polePretow, polozeniePreta, tex, type Strona } from './wspolne.ts';

export interface PrzekrojZastepczy {
  /** Grubość zastępczej ścianki, mm. */
  tef: number;
  /** Pole wewnątrz linii środkowej ścianek, mm². 0 = przekrój za wąski na rurę. */
  Ak: number;
  /** Obwód linii środkowej, mm. */
  uk: number;
  /** Obwód zewnętrzny, mm. */
  u: number;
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

export function przekrojZastepczy(model: Model, sekcja: Sekcja, slad?: Krok[]): PrzekrojZastepczy {
  const { bw: b, h } = model.geometria;
  const u = 2 * (b + h);
  // Odległość krawędzi od osi pręta najbliższego każdej ścianki.
  const doOsi = { dol: Infinity, gora: Infinity, bok: Infinity };
  for (const p of sekcja.prety) {
    const strona = polozeniePreta(model, p);
    const c = strona === 'dol' ? p.y : strona === 'gora' ? h - p.y : b / 2 - Math.abs(p.z);
    doOsi[strona] = Math.min(doOsi[strona], c);
  }
  const c = Math.max(0, ...Object.values(doOsi).filter(Number.isFinite));
  const tef = Math.max((b * h) / u, 2 * c);
  const istnieje = tef < Math.min(b, h);
  const Ak = istnieje ? (b - tef) * (h - tef) : 0;
  const uk = istnieje ? 2 * (b + h - 2 * tef) : 0;
  slad?.push(
    {
      symbol: 't_{ef}', punkt: '6.3.2(1)', jednostka: 'mm', wynik: tef,
      opis: 'Grubość ścianki rury, którą zastępujemy pełny przekrój. Nie mniejsza niż dwie odległości krawędzi od osi prętów podłużnych.',
      wzor: String.raw`t_{ef} = \max(\frac{b \cdot h}{2 \cdot (b + h)}; 2 \cdot c)`,
      podstawienie: String.raw`\max(\frac{${tex(b)} \cdot ${tex(h)}}{2 \cdot (${tex(b)} + ${tex(h)})}; 2 \cdot ${tex(c, 2)})`,
    },
    {
      symbol: 'A_k', punkt: '6.3.2(1)', jednostka: 'mm²', wynik: Ak,
      opis: 'Pole zamknięte linią środkową ścianek. Im większe, tym skuteczniej przekrój opiera się skręcaniu.',
      wzor: String.raw`A_k = (b - t_{ef}) \cdot (h - t_{ef})`,
      podstawienie: istnieje ? String.raw`(${tex(b)} - ${tex(tef, 2)}) \cdot (${tex(h)} - ${tex(tef, 2)})` : '0',
    },
    {
      symbol: 'u_k', punkt: '6.3.2(3)', jednostka: 'mm', wynik: uk,
      opis: 'Obwód linii środkowej ścianek, po którym rozkładają się pręty podłużne.',
      wzor: String.raw`u_k = 2 \cdot (b + h - 2 \cdot t_{ef})`,
      podstawienie: istnieje ? String.raw`2 \cdot (${tex(b)} + ${tex(h)} - 2 \cdot ${tex(tef, 2)})` : '0',
    },
  );
  return { tef, Ak, uk, u };
}

/**
 * Pręty podłużne jednego pasa: główne tej strony i połowa bocznych, mm².
 * Siła podłużna od skręcania rozkłada się równo na oba pasy, więc nadmiar prętów w jednym nie pomaga drugiemu.
 */
export const polePasa = (model: Model, sekcja: Sekcja, strona: Strona): number =>
  polePretow(model, sekcja, strona) + polePretow(model, sekcja, 'bok') / 2;

export function nosnoscSkrecania(model: Model, sekcja: Sekcja, cotTheta: number, slad?: Krok[]): NosnoscSkrecania {
  const zastepczy = przekrojZastepczy(model, sekcja, slad);
  const { tef, Ak, uk } = zastepczy;
  if (Ak === 0) return { ...zastepczy, TRdc: 0, TRdmax: 0, TRdsStrzemiona: 0, TRdsPodluzne: 0, TRd: 0 };

  const fct = fctd(model, slad);
  const TRdc = (2 * Ak * tef * fct) / 1e6;
  slad?.push({
    symbol: 'T_{Rd,c}', punkt: '6.3.2(5)', jednostka: 'kNm', wynik: TRdc,
    opis: 'Moment skręcający, przy którym beton się rysuje. Do tej wartości wystarcza zbrojenie minimalne.',
    wzor: String.raw`T_{Rd,c} = 2 \cdot A_k \cdot t_{ef} \cdot f_{ctd}`,
    podstawienie: String.raw`2 \cdot ${tex(Ak, 0)} \cdot ${tex(tef, 2)} \cdot ${tex(fct, 3)} \cdot 10^{-6}`,
  });

  const nu = ni(model, slad);
  const fc = fcd(model, slad);
  const TRdmax = (2 * nu * fc * Ak * tef * cotTheta) / (1 + cotTheta ** 2) / 1e6;
  slad?.push({
    symbol: 'T_{Rd,max}', punkt: '6.3.2(4) (6.30)', jednostka: 'kNm', wynik: TRdmax,
    opis: 'Moment skręcający, przy którym miażdżą się ukośne krzyżulce betonowe. Strzemiona tej wartości nie podniosą.',
    wzor: String.raw`T_{Rd,max} = 2 \cdot \nu \cdot f_{cd} \cdot A_k \cdot t_{ef} \cdot \frac{\cot\theta}{1 + \cot^2\theta}`,
    podstawienie: String.raw`2 \cdot ${tex(nu, 3)} \cdot ${tex(fc, 2)} \cdot ${tex(Ak, 0)} \cdot ${tex(tef, 2)} \cdot \frac{${tex(cotTheta, 3)}}{1 + ${tex(cotTheta, 3)}^2} \cdot 10^{-6}`,
  });

  let TRdsStrzemiona = 0;
  const s = sekcja.strzemiona;
  if (s) {
    const fyw = fywd(model, slad);
    TRdsStrzemiona = (2 * Ak * (s.Asw1 / s.rozstaw) * fyw * cotTheta) / 1e6;
    slad?.push({
      symbol: 'T_{Rd,s,w}', punkt: '6.3.2(2) (6.26), (6.27), (6.8)', jednostka: 'kNm', wynik: TRdsStrzemiona,
      opis: 'Moment skręcający, który przeniosą strzemiona. Na ściankę przypada jedno ramię strzemienia, nie wszystkie.',
      wzor: String.raw`T_{Rd,s,w} = 2 \cdot A_k \cdot \frac{A_{sw1}}{s} \cdot f_{ywd} \cdot \cot\theta`,
      podstawienie: String.raw`2 \cdot ${tex(Ak, 0)} \cdot \frac{${tex(s.Asw1, 2)}}{${tex(s.rozstaw)}} \cdot ${tex(fyw)} \cdot ${tex(cotTheta, 3)} \cdot 10^{-6}`,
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

  const TRd = Math.max(TRdc, Math.min(TRdmax, TRdsStrzemiona, TRdsPodluzne));
  slad?.push({
    symbol: 'T_{Rd}', punkt: '6.3.2', jednostka: 'kNm', wynik: TRd,
    opis: 'Nośność na samo skręcanie: najsłabsze z ogniw kratownicy albo beton niezarysowany, gdy przenosi więcej.',
    wzor: String.raw`T_{Rd} = \max(T_{Rd,c}; \min(T_{Rd,max}; T_{Rd,s,w}; T_{Rd,s,l}))`,
    podstawienie: String.raw`\max(${tex(TRdc, 2)}; \min(${tex(TRdmax, 2)}; ${tex(TRdsStrzemiona, 2)}; ${tex(TRdsPodluzne, 2)}))`,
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
  const naZginanie = (M: number) => (M > 0 && MRd > 0 ? (calkowite * M) / MRd : 0);
  const zginanie = naZginanie(MEd);
  const scinanie = naZginanie(MPrzesuniety) - zginanie;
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
