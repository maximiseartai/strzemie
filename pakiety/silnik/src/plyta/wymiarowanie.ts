/** Zbrojenie płyty w każdym przęśle i nad każdą podporą, od momentu do „⌀8 co 190”. Wzory są te same co w belce (`sgn/wymiarowanie.ts`), a wynik to rozstaw zamiast sztuk. */
import { wgNormy, type KrokZeZrodlem } from '../normy.ts';
import { minimumPodluzne } from '../sgn/konstrukcja.ts';
import { fcd, fyd, pl, polePretow, tex, type Strona } from '../sgn/wspolne.ts';
import { miejscaWymiarowania, type Wymiarowanie } from '../sgn/wymiarowanie.ts';
import type { Krok } from '../wyniki.ts';
import { liczbyW } from '../co-zmienia.ts';
import { Liczba, podstaw, wpisz } from '../liczba.ts';
import { zeSladu } from '../sgn/zrodla.ts';
import { potrzebnePole, type WynikPlyty } from './analizuj.ts';
import { ramieSciagu } from './krotkie-warunki.ts';
import { PASMO, poleNaMetr } from './model.ts';
import { rozstawNaPole } from './warunki.ts';
import { momentyWyrownane } from './wyrownanie.ts';

/** Średnice prętów, którymi zbroi się płyty, mm. */
export const SREDNICE_PLYT = [6, 8, 10, 12, 14, 16] as const;
/** Gęściej nie da się wygodnie ułożyć ani zawibrować, mm. */
const NAJGESCIEJ = 70;

export interface RozstawPretow {
  srednica: number;
  rozstaw: number;
  /** mm²/m. */
  As: number;
}

/** Jeden wiersz tabeli z zajęć. Pola w mm² na metr płyty, moment w kNm na metr. */
export interface WierszPlyty extends Pick<Wymiarowanie, 'MEd' | 'x' | 'muEff' | 'xiEff' | 'zetaEff' | 'As1' | 'AsMin' | 'AsWBelce'> {
  nazwa: string;
  rodzaj: 'przeslo' | 'podpora' | 'goraPrzesla';
  strona: Strona;
  /** Beton nie zrównoważy tego momentu, zanim stal popłynie. Płyta nie ma prętów ściskanych, więc musi być grubsza. */
  zaCienka: boolean;
  /** Najrzadszy dozwolony rozstaw każdej średnicy, która się nadaje. Pierwsza ma średnicę prętów płyty. Za cienka płyta nie ma żadnej. */
  propozycje: RozstawPretow[];
  kroki: KrokZeZrodlem[];
}

/** Rozstaw zaokrąglony w dół do 10 mm. null = pręty musiałyby stać za gęsto. */
export function dobierzRozstaw(srednica: number, As: number, h: number): RozstawPretow | null {
  const rozstaw = Math.floor(Math.min(rozstawNaPole(srednica, As), 2 * h, 250) / 10 + 1e-9) * 10;
  return rozstaw < NAJGESCIEJ ? null : { srednica, rozstaw, As: poleNaMetr({ srednica, rozstaw }) };
}

type Policzona = Extract<WynikPlyty, { ok: true }>;
type Miejsce = Pick<WierszPlyty, 'nazwa' | 'rodzaj' | 'strona'> & { i: number; MEd: number };

export function wymiarujPlyte(w: Policzona): WierszPlyty[] {
  const { model, analiza: { sgn } } = w;
  const wyrownane = model.wyrownaneMomenty ? momentyWyrownane(model) : null;
  const skala = sgn.Mmax.reduce((m, v, k) => Math.max(m, v, -sgn.Mmin[k]!), 0);
  return miejscaWymiarowania(model).flatMap(({ nazwa, rodzaj, strona, od, do: dokad }): WierszPlyty[] => {
    let i = -1;
    const M = (k: number) => (strona === 'dol' ? sgn.Mmax[k]! : -sgn.Mmin[k]!);
    model.x.forEach((x, k) => { if (x >= od - 1e-9 && x <= dokad + 1e-9 && (i < 0 || M(k) > M(i) * (1 + 1e-9))) i = k; });
    if (i < 0 || M(i) <= 1e-3 * skala) return [];
    const zTablicy = rodzaj === 'przeslo' ? wyrownane?.przesla.find((q) => (q.od + q.do) / 2 > od && (q.od + q.do) / 2 < dokad)?.M : wyrownane?.podpory.find((q) => q.x >= od - 1e-9 && q.x <= dokad + 1e-9)?.M;
    return [wierszPlyty(w, { nazwa, rodzaj, strona, i, MEd: zTablicy ?? M(i) })];
  });
}

export function pretyGorneWPrzesle(w: Policzona): WierszPlyty[] {
  const { model, analiza: { sgn } } = w;
  const wyrownane = model.wyrownaneMomenty ? momentyWyrownane(model) : null;
  return miejscaWymiarowania(model).filter((m) => m.rodzaj === 'przeslo').flatMap(({ nazwa, od, do: dokad }): WierszPlyty[] => {
    const przeslo = wyrownane?.przesla.find((q) => (q.od + q.do) / 2 > od && (q.od + q.do) / 2 < dokad);
    const srodek = przeslo ? (przeslo.od + przeslo.do) / 2 : (od + dokad) / 2;
    const i = model.x.reduce((naj, x, k) => (Math.abs(x - srodek) < Math.abs(model.x[naj]! - srodek) ? k : naj), 0);
    const MEd = przeslo ? -(przeslo.Mmin ?? 0) : -sgn.Mmin[i]!;
    return MEd > 1e-6 ? [wierszPlyty(w, { nazwa: `${nazwa}, góra`, rodzaj: 'goraPrzesla', strona: 'gora', i, MEd })] : [];
  });
}

function wierszPlyty({ model, plyta, analiza: { sgn } }: Policzona, { nazwa, rodzaj, strona, i, MEd }: Miejsce): WierszPlyty {
  const { beton, stal, projekt } = model;
  const epsY = fyd(model) / stal.Es;
  const xiLim = (beton.lambda * beton.epsCu3) / (beton.epsCu3 + epsY);
  const grupa = plyta.zbrojenie.prety.find((g) => g.polozenie === strona);
  const srednica = grupa?.srednica ?? 8;
  const d = plyta.grubosc - plyta.zbrojenie.otulina - srednica / 2;
  const sekcja = model.sekcje[model.sekcjaStacji[i]!]!;
  const [fc, fy] = [beton.eta * fcd(model), fyd(model)];
  const muEff = (MEd * 1e6) / (fc * PASMO * d * d);
  const xiEff = muEff <= 0.5 ? 1 - Math.sqrt(1 - 2 * muEff) : null;
  const zaCienka = xiEff === null || xiEff > xiLim;
  const zetaEff = 1 - (xiEff ?? xiLim) / 2;
  const x = model.x[i]!;
  const zeZginania = potrzebnePole(fc, fy, d, MEd) ?? Infinity;
  const ramie = ramieSciagu({ plyta, model, obwiednia: sgn }, strona, x);
  const naSciag = ramie === null ? 0 : (MEd * 1e6) / (ramie * fy);
  const As1 = Math.max(zeZginania, naSciag);
  const minimum = minimumPodluzne(model, sekcja, strona);
  const AsMin = (minimum.min / minimum.d) * d;
  const As = Math.max(As1, AsMin);
  const propozycje = zaCienka ? [] : [srednica, ...SREDNICE_PLYT.filter((s) => s !== srednica)].flatMap((s) => dobierzRozstaw(s, As, plyta.grubosc) ?? []);

  const kroki: Krok[] = [];
  fcd(model, kroki);
  fyd(model, kroki);
  const dodaj = (symbol: string, nazwaKroku: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string, punkt = '3.1.7(3)') =>
    kroki.push({ symbol, nazwa: nazwaKroku, opis, wynik, jednostka, wzor, podstawienie, punkt });
  const eta = beton.eta === 1 ? '' : String.raw`${tex(beton.eta, 2)} \cdot `;
  dodaj('d', 'Wysokość użyteczna', 'Od ściskanej krawędzi do środka prętów głównych. Leżą one bliżej krawędzi niż rozdzielcze.', d, 'mm', String.raw`d = h - c_{nom} - \frac{\phi}{2}`,
    String.raw`${tex(plyta.grubosc, 0)} - ${tex(projekt.zbrojenie.otulina, 0)} - \frac{${tex(srednica, 0)}}{2}`, '6.1');
  dodaj(String.raw`\mu_{eff}`, 'Mi, względny moment', 'Moment podzielony przez to, co mógłby unieść beton metra płyty. We Wrocławiu ta sama wielkość nazywa się A, a w Poznaniu A₀.', muEff, '',
    String.raw`\mu_{eff} = \frac{M_{Ed}}{f_{cd} \cdot b \cdot d^2}`, String.raw`\frac{${tex(MEd, 2)} \cdot 10^6}{${eta}${tex(fcd(model), 2)} \cdot 1000 \cdot ${tex(d)}^2}`);
  if (xiEff !== null) {
    dodaj(String.raw`\xi_{eff}`, 'Ksi, względna wysokość strefy ściskanej', `Jaka część wysokości użytecznej jest ściskana. Granica to ${pl(xiLim, 3)}.`, xiEff, '', String.raw`\xi_{eff} = 1 - \sqrt{1 - 2 \cdot \mu_{eff}}`, String.raw`1 - \sqrt{1 - 2 \cdot ${tex(muEff, 4)}}`);
    dodaj('A_{s1}', 'Potrzebne pręty na metr', 'Siła ze ściskanego betonu podzielona przez granicę plastyczności stali.', zeZginania / 100, 'cm²/m', String.raw`A_{s1} = \frac{\xi_{eff} \cdot b \cdot d \cdot f_{cd}}{f_{yd}}`,
      String.raw`\frac{${tex(xiEff, 4)} \cdot 1000 \cdot ${tex(d)} \cdot ${eta}${tex(fcd(model), 2)}}{${tex(fy)}} \cdot 10^{-2}`);
  }
  if (ramie !== null && naSciag > zeZginania) {
    kroki.push({
      symbol: 'A_{s,t}', nazwa: 'Pręty ściągu na metr', punkt: '5.3.1(3), 6.5.3(1)', jednostka: 'cm²/m', wynik: naSciag / 100, opis: 'Przęsło jest krótsze niż trzy grubości, więc działa jak tarcza i ma krótsze ramię sił. Potrzeba więc więcej prętów.',
      wzor: String.raw`A_{s,t} = \frac{M_{Ed}}{z \cdot f_{yd}}`, ...podstaw`\frac{${wpisz(Liczba.zRachunku('Moment', MEd, 'kNm/m', liczbyW(Liczba.dane(plyta).obciazenia)), 2)} \cdot 10^{4}}{${wpisz(Liczba.zRachunku('Ramię sił', ramie, 'mm', [Liczba.dane(plyta).grubosc]))} \cdot ${wpisz(zeSladu(kroki, 'f_{yd}'))}}`,
    });
  }

  dodaj('A_{s,min}', 'Zbrojenie minimalne', AsMin > As1 ? 'Większe od potrzebnego na moment, więc to ono decyduje.' : 'Mniejsze od potrzebnego na moment, więc nie decyduje.', AsMin / 100, 'cm²/m',
    String.raw`A_{s,min} = \max(0{,}26 \cdot \frac{f_{ctm}}{f_{yk}}; 0{,}0013) \cdot b \cdot d`,
    String.raw`\max(0{,}26 \cdot \frac{${tex(model.beton28.fctm, 2)}}{${tex(stal.fyk, 0)}}; 0{,}0013) \cdot 1000 \cdot ${tex(d)} \cdot 10^{-2}`, '9.3.1.1(1), 9.2.1.1(1) (9.1N)');
  const p = propozycje[0];
  if (p) {
    dodaj('s', 'Dobrany rozstaw', `Rozstaw prętów ⌀${pl(p.srednica)}, który daje potrzebne pole, w dół do 10 mm. W miejscu największego momentu najwyżej 2·h i 250 mm.`, p.rozstaw, 'mm',
      String.raw`s = \min(\frac{\pi \cdot \phi^2}{4 \cdot A_s} \cdot 1000; 2 \cdot h; 250)`,
      String.raw`\min(\frac{\pi \cdot ${tex(p.srednica, 0)}^2}{4 \cdot ${tex(As)}} \cdot 1000; 2 \cdot ${tex(plyta.grubosc, 0)}; 250)`, '9.3.1.1(3)');
  }
  return { nazwa, rodzaj, strona, MEd, x, muEff, xiEff, zetaEff, As1, AsMin, AsWBelce: polePretow(model, sekcja, strona), zaCienka, propozycje, kroki: wgNormy('EC2-1-1:2008', kroki) };
}
