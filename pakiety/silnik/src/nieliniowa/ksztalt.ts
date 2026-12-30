/** Co widać na belce w próbie: przeguby, rysy w stałych miejscach i kształt zniszczenia. Położenia w m, wymiary przekroju w mm. */
import type { Model } from '../model.ts';
import { wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import type { StanScinania } from '../sgu/kratownica.ts';
import type { PolaStanu, Przegub, RysaProby, SilyWewnetrzne, Tablica, Zniszczenie } from '../wyniki.ts';
import type { Przekroje } from './przekroje.ts';

const STRONY = ['dol', 'gora'] as const satisfies readonly Strona[];

/**
 * Długość pasa pokruszonego betonu względem wysokości belki: średnia z czterech filmów, zakres 0,55 do 0,98,
 * research/08-zachowanie-belek.md, 3.4. Wzór Hillerborga, 0,8 wysokości strefy ściskanej, dawał kilka razy za mało.
 */
export const DLUGOSC_ZMIAZDZENIA = 0.75;

/** Długość przegubu względem wysokości belki: 0,81 i 0,85 w PMC12639117, 0,84 na filmie, research/08, 3.4. */
const DLUGOSC_PRZEGUBU = 0.8;

const wBelce = ({ x }: Model, v: number): number => Math.min(Math.max(v, 0), x[x.length - 1]!);

/**
 * Rysa ukośna przechodzi przez przekrój krytyczny i na wysokości ramienia sił przesuwa się o z·cotθ. Bez strzemion schodzi do prętów
 * i odrywa je od betonu aż do podpory: F. J. Vecchio, W. Shim, J. Struct. Eng. 130 (2004) 460-469, belki OA1 do OA3,
 * http://www.vectoranalysisgroup.com/journal_publications/jp49.pdf
 */
export function rysaUkosna(
  model: Model, { M, V }: SilyWewnetrzne, { cotTheta, krytyczny }: StanScinania, miejsce: number, zmiazdzonePasma: boolean,
): Extract<Zniszczenie, { rodzaj: 'rysaUkosna' }> {
  const k = krytyczny[miejsce]!;
  const xSrodka = model.x[k]!;
  const sekcja = model.sekcje[model.sekcjaStacji[k]!]!;
  const strona: Strona = M[k]! < 0 ? 'gora' : 'dol';
  const rzut = 0.9 * wysokoscUzyteczna(model, sekcja, strona) * cotTheta[miejsce]!;
  const polowa = rzut / 2000;
  /** Kierunek od prętów rozciąganych do krawędzi ściskanej, czyli ku sile. */
  const kuSile = (V[k]! < 0 ? -1 : 1) * (strona === 'gora' ? -1 : 1);
  // Pręty odspajają się do miejsca, w którym przestają być rozciągane: do podpory albo do zera momentów.
  let j = k;
  while (model.x[j - kuSile] !== undefined && M[j - kuSile]! * M[k]! > 0) j -= kuSile;
  if (model.x[j - kuSile] !== undefined) j -= kuSile;
  return {
    rodzaj: 'rysaUkosna', strona, zmiazdzonePasma, xSrodka,
    x1: wBelce(model, xSrodka - kuSile * polowa),
    x2: wBelce(model, xSrodka + kuSile * polowa),
    stronaSily: kuSile > 0 ? 'lewa' : 'prawa',
    // Strzemiona rzadsze niż rzut rysy jej nie przecinają, więc nic nie trzyma prętów.
    odspojenieDo: sekcja.strzemiona && sekcja.strzemiona.rozstaw <= rzut ? null : model.x[j]!,
  };
}

/** Rysa obiega trzy ściany, a na czwartej beton się kruszy, więc wzdłuż belki zajmuje trzy boki razy cotθ. */
export function rysaSpiralna(model: Model, cotTheta: number, x: number, T: number, zmiazdzonePasma: boolean): Zniszczenie {
  // Rysa biegnie po obwodzie tej części, którą obejmują strzemiona: środnika albo całej skrzynki.
  const { b, h } = model.geometria.rury(0)[0]!.rury[0]!;
  const polowa = ((Math.min(b, h) + 2 * Math.max(b, h)) * cotTheta) / 2000;
  return {
    rodzaj: 'rysaSpiralna', x, odX: wBelce(model, x - polowa), doX: wBelce(model, x + polowa), cotTheta, skret: T < 0 ? -1 : 1, zmiazdzonePasma,
  };
}

// --- Przeguby ---

export interface Skupienie {
  przeguby: Przegub[];
  /** Krzywizna, którą trzeba dodać do policzonej z `kappaRysy`, 1/m, ze znakiem. */
  dodatkowa: Tablica;
  /** Krzywizna w rysie, w której płynięcie zostało tylko w przegubach, 1/mm, bez znaku. */
  kappaRysy: Tablica;
}

/**
 * Pręty płyną na odcinku, na którym moment przekracza My, a między dwiema siłami jest on długi. Prawdziwa belka załamuje się tam
 * w jednym miejscu, więc cały obrót skupiamy na 0,8·h wokół jego środka. Suma obrotów i ich środek ciężkości zostają,
 * więc reszta belki leży tam, gdzie leżała, i nadal pasuje do podpór.
 */
export function skupPlyniecie({ x, geometria: { h } }: Model, przekroje: Przekroje, M: Tablica): Skupienie {
  const n = x.length;
  const waga = (i: number): number => (x[Math.min(i + 1, n - 1)]! - x[Math.max(i - 1, 0)]!) / 2;
  const { sprezysta, wRysie } = przekroje.rozdzielone(M);
  const srednia = przekroje.plastyczne(M);
  const przeguby: Przegub[] = [];
  const dodatkowa = new Float64Array(n);
  const kappaRysy = sprezysta;
  for (const strona of STRONY) {
    const znak = strona === 'dol' ? 1 : -1;
    const kappa = srednia[strona];
    for (let od = 0; od < n; od++) {
      if (kappa[od] === 0) continue;
      let do_ = od;
      while (kappa[do_ + 1]! > 0) do_++;
      let obrot = 0;
      let S = 0;
      for (let i = od; i <= do_; i++) {
        obrot += waga(i) * kappa[i]!;
        S += waga(i) * kappa[i]! * x[i]!;
      }
      const srodek = S / obrot;
      const krok = x[n - 1]! / 160;
      const polowa = Math.max(Math.min((DLUGOSC_PRZEGUBU * h) / 2000, srodek - x[od]!, x[do_]! - srodek), 1.5 * krok);
      const dlugi = x[do_]! - x[od]! > (DLUGOSC_PRZEGUBU * h) / 1000 + 2 * krok;
      const wPrzegubie = (i: number): boolean => i >= od && i <= do_ && (!dlugi || Math.abs(x[i]! - srodek) <= polowa);
      // Krzywizna a + b(x - srodek) na długości przegubu, która zachowuje obrót i jego środek.
      let [w0, w1, w2] = [0, 0, 0];
      for (let i = od; i <= do_; i++) {
        if (!wPrzegubie(i)) continue;
        const r = x[i]! - srodek;
        w0 += waga(i);
        w1 += waga(i) * r;
        w2 += waga(i) * r * r;
      }
      const wyznacznik = w0 * w2 - w1 * w1;
      const [a, b] = [(obrot * w2) / wyznacznik, (-obrot * w1) / wyznacznik];
      let [pierwsza, ostatnia, naj] = [do_, od, od];
      for (let i = od; i <= do_; i++) {
        const zPola = znak * M[i]! > 0;
        if (Math.abs(M[i]!) > Math.abs(M[naj]!) * (1 + 1e-9)) naj = i;
        if (!wPrzegubie(i)) continue;
        if (dlugi) dodatkowa[i]! += znak * (a + b * (x[i]! - srodek) - (zPola ? kappa[i]! : 0));
        else if (!zPola) dodatkowa[i]! += znak * kappa[i]!;
        if (zPola) kappaRysy[i]! += wRysie[strona][i]!;
        pierwsza = Math.min(pierwsza, i);
        ostatnia = Math.max(ostatnia, i);
      }
      // Na odcinku stałego momentu wszystkie przekroje są równe, więc wskazujemy środkowy.
      let koniecRownych = naj;
      while (koniecRownych < do_ && Math.abs(M[koniecRownych + 1]!) >= Math.abs(M[naj]!) * (1 - 1e-9)) koniecRownych++;
      przeguby.push({ x: x[(naj + koniecRownych) >> 1]!, strona, odX: x[pierwsza]!, doX: x[ostatnia]!, obrot: obrot * 1000 });
      od = do_;
    }
  }
  return { przeguby: przeguby.sort((a, b) => a.x - b.x), dodatkowa, kappaRysy };
}

// --- Rysy w stałych miejscach ---

/** Zapamiętuje, przy jakim mnożniku każda stacja popękała: od zginania dołem, górą i ukośnie. */
export function sledzRysy(model: Model, przekroje: Przekroje) {
  const { x, sekcje, sekcjaStacji } = model;
  const n = x.length;
  const slad = () => ({ chwila: new Float64Array(n).fill(NaN), poprzednia: new Float64Array(n), miara: new Float64Array(n) });
  const zginanie = { dol: slad(), gora: slad() };
  const skos = slad();
  let poprzedniMnoznik = 0;

  /** Miara dochodzi do 1 w chwili pęknięcia. Między krokami próby rośnie prawie liniowo. */
  const zapisz = ({ chwila, poprzednia, miara }: ReturnType<typeof slad>, mnoznik: number): void => {
    for (let i = 0; i < n; i++) {
      const [a, b] = [poprzednia[i]!, miara[i]!];
      if (Number.isNaN(chwila[i]) && b >= 1) chwila[i] = b > a ? poprzedniMnoznik + ((mnoznik - poprzedniMnoznik) * Math.max(0, 1 - a)) / (b - a) : mnoznik;
      poprzednia[i] = b;
    }
  };

  return {
    /** Stacje popękane ukośnie do tej chwili. */
    ukosne: (): Uint8Array => Uint8Array.from(skos.chwila, (c) => (Number.isNaN(c) ? 0 : 1)),
    krok(mnoznik: number, { M }: SilyWewnetrzne, { zarysowanie }: StanScinania): void {
      for (let i = 0; i < n; i++) {
        const m = Math.abs(M[i]!) / przekroje.w(i, M[i]!).Mcr;
        zginanie.dol.miara[i] = M[i]! > 0 ? m : 0;
        zginanie.gora.miara[i] = M[i]! < 0 ? m : 0;
      }
      skos.miara.set(zarysowanie);
      for (const s of [zginanie.dol, zginanie.gora, skos]) zapisz(s, mnoznik);
      poprzedniMnoznik = mnoznik;
    },
    /** Rysy w miejscach, które zależą tylko od belki i układu obciążeń, a nie od chwili próby. */
    wynik(
      { rozstawRys, rozstawRysSkosnych, sily: { V, T } }: PolaStanu, { odSkrecania, zarysowanie, krytyczny }: StanScinania,
      zniszczenie: Zniszczenie, mnoznikGraniczny: number,
    ): RysaProby[] {
      const rysy: RysaProby[] = [];
      for (const strona of STRONY) {
        const { chwila } = zginanie[strona];
        for (const [od, do_] of odcinki(chwila, () => 0)) {
          for (const { x: xr, i, nr } of rozstaw(od, do_, chwila, rozstawRys)) {
            // Długie i krótkie na przemian, research/08, W3. Długa przecina prawie całą strefę rozciąganą.
            rysy.push({ x: xr, strona, rodzaj: nr % 2 === 0 ? 'glowna' : 'krotka', pochylenie: 0, mnoznik: chwila[i]! });
          }
        }
      }
      const spirala = (i: number) => odSkrecania[i]! > zarysowanie[i]! / 2;
      const kierunek = (i: number): 1 | -1 => ((spirala(i) ? T : V)[i]! < 0 ? -1 : 1);
      for (const [od, do_] of odcinki(skos.chwila, (i) => kierunek(i) * (spirala(i) ? 2 : 1) * (sekcje[sekcjaStacji[i]!]!.strzemiona ? 1 : 10))) {
        const bezStrzemion = !sekcje[sekcjaStacji[od]!]!.strzemiona;
        // Bez strzemion pierwsza rysa ukośna jest też ostatnią.
        const miejsca = bezStrzemion ? [{ x: x[krytyczny[pierwsza(od, do_, skos.chwila)]!]!, i: pierwsza(od, do_, skos.chwila) }]
          : rozstaw(od, do_, skos.chwila, rozstawRysSkosnych);
        for (const { x: xr, i } of miejsca) {
          rysy.push({
            x: xr, strona: zginanie.gora.miara[i]! > 0 ? 'gora' : 'dol', rodzaj: spirala(i) ? 'spiralna' : 'ukosna',
            pochylenie: kierunek(i), mnoznik: skos.chwila[i]!,
          });
        }
      }
      // Rysa, która zniszczyła belkę, jest na liście zawsze, także gdy powstała dopiero w ostatniej chwili.
      if (zniszczenie.rodzaj === 'rysaUkosna' && !rysy.some((r) => r.rodzaj === 'ukosna' && r.x === zniszczenie.xSrodka)) {
        const { xSrodka, x1, x2, strona } = zniszczenie;
        rysy.push({ x: xSrodka, strona, rodzaj: 'ukosna', pochylenie: x2 > x1 === (strona === 'dol') ? 1 : -1, mnoznik: mnoznikGraniczny });
      }
      if (zniszczenie.rodzaj === 'rysaSpiralna' && !rysy.some((r) => r.rodzaj === 'spiralna' && r.x === zniszczenie.x)) {
        rysy.push({ x: zniszczenie.x, strona: 'dol', rodzaj: 'spiralna', pochylenie: zniszczenie.skret, mnoznik: mnoznikGraniczny });
      }
      return rysy.sort((a, b) => a.x - b.x || a.mnoznik - b.mnoznik);
    },
  };

  /** Ciągłe grupy popękanych stacji o tej samej cesze. */
  function odcinki(chwila: Tablica, cecha: (i: number) => number): [number, number][] {
    const wynik: [number, number][] = [];
    for (let od = 0; od < n; od++) {
      if (Number.isNaN(chwila[od])) continue;
      let do_ = od;
      while (do_ + 1 < n && !Number.isNaN(chwila[do_ + 1]) && cecha(do_ + 1) === cecha(od)) do_++;
      wynik.push([od, do_]);
      od = do_;
    }
    return wynik;
  }

  /** Stacja, która pękła najwcześniej, a z równych środkowa. */
  function pierwsza(od: number, do_: number, chwila: Tablica): number {
    let min = Infinity;
    for (let i = od; i <= do_; i++) min = Math.min(min, chwila[i]!);
    const rowne = [];
    for (let i = od; i <= do_; i++) if (chwila[i]! <= min + 1e-6 * Math.max(1, Math.abs(min))) rowne.push(i);
    return rowne[(rowne.length - 1) >> 1]!;
  }

  /** Pierwsza rysa stoi tam, gdzie beton pękł najwcześniej, a kolejne w stałym rozstawie w obie strony. `nr` liczy od niej. */
  function rozstaw(od: number, do_: number, chwila: Tablica, rozstawy: Tablica): { x: number; i: number; nr: number }[] {
    const start = pierwsza(od, do_, chwila);
    const s = rozstawy[start]! / 1000;
    if (!(s > 0)) return [{ x: x[start]!, i: start, nr: 0 }];
    const wynik = [];
    let i = od;
    for (let nr = Math.ceil((x[od]! - x[start]!) / s); x[start]! + nr * s <= x[do_]!; nr++) {
      const xr = x[start]! + nr * s;
      while (i < do_ && Math.abs(x[i + 1]! - xr) <= Math.abs(x[i]! - xr)) i++;
      wynik.push({ x: xr, i, nr });
    }
    return wynik;
  }
}
