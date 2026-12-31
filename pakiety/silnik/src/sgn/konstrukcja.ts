/** Warunki konstrukcyjne belek wg 4.4.1, 8.2 i 9.2. Każdy warunek to jedna funkcja, która wybiera najgorsze miejsce na belce. */
import { pekajacy, zaokraglijX, type Model, type Sekcja } from '../model.ts';
import { oparcieWModelu } from '../oparcie.ts';
import { oparta, zamocowana } from '../podpory.ts';
import type { Geometria } from '../przekroj/geometria.ts';
import { DOMYSLNE } from '../domyslne.ts';
import { stanWKierunku } from '../przekroj/ukosnie.ts';
import { minOdstepPretow, najwiekszeStrzemie, poleKola } from '../przekroj/prety.ts';
import type { Rura } from '../przekroj/rury.ts';
import type { ZwezonaPolka } from '../przekroj/wspolpraca.ts';
import type { GrupaPretow, KlasaEkspozycji, Podpora } from '../schemat.ts';
import type { Krok, Obwiednia, Sprawdzenie } from '../wyniki.ts';
import { nosnoscScinania } from './scinanie.ts';
import { odlegloscOsiPretow, przekrojZastepczy } from './skrecanie.ts';
import { materialyGraniczne, przekrojUkosny } from './ukosnie.ts';
import { wplywyNaNaroza } from '../sgu/przekroj-ukosny.ts';
import { przerwyStrzemion, type Przerwa } from '../strzemiona.ts';
import { krokCalegoSciagu } from '../tarcza/kroki.ts';
import { PracaTarcz } from '../tarcza/tarcze.ts';
import { najmniejszeD, nieDotyczy, opiszPolke, pl, polePretow, polozeniePreta, sprawdzenie, tex, wGore, wysokoscUzyteczna, type Strona } from './wspolne.ts';
import { jestPretemPrzesla } from './pret-przesla.ts';
import { odstepWSwietle, warunkiGrup, zakotwieniaGrup } from './zakotwienie.ts';
import { dlugoscZaLicem, koniecPreta } from './zakotwienie-podpory.ts';
import { sprawdzKoncePrzyPrzegubach } from './zakotwienie-przegubu.ts';

interface Kontekst {
  model: Model;
  obwiednia: Obwiednia;
  /** Czy jakiekolwiek obciążenie skręca belkę. */
  skreca: boolean;
}

/** null = warunek nie ma sensu dla tego kształtu, więc nie pokazujemy go wcale. */
type Warunek = (k: Kontekst, slad?: Krok[]) => Sprawdzenie | null;

const STRONY = ['dol', 'gora'] as const;
const NAZWA_PRETOW: Record<Strona, string> = { dol: 'dolnych', gora: 'górnych' };
const CM2 = 100;
const srodek = (s: Sekcja): number => (s.odX + s.doX) / 2;
const wDol10 = (mm: number): number => Math.floor(mm / 10) * 10;

/** Element o największym wykorzystaniu. */
function najgorszy<T>(lista: readonly T[], wykorzystanie: (t: T) => number): T | undefined {
  let wynik: T | undefined;
  let max = -Infinity;
  for (const t of lista) {
    const w = wykorzystanie(t);
    if (w > max) {
      max = w;
      wynik = t;
    }
  }
  return wynik;
}

/** Największy moment rozciągający daną stronę w każdej sekcji i jego miejsce. Sekcje, w których ta strona nie jest rozciągana, pomija. */
function sekcjeRozciagane({ model, obwiednia }: Kontekst, strona: Strona, od = -Infinity, doX = Infinity): { sekcja: Sekcja; x: number }[] {
  const M = (i: number) => (strona === 'dol' ? obwiednia.Mmax[i]! : -obwiednia.Mmin[i]!);
  const najwiekszy = new Map<number, number>();
  let skala = 0;
  for (let i = 0; i < model.x.length; i++) {
    skala = Math.max(skala, Math.abs(obwiednia.Mmax[i]!), Math.abs(obwiednia.Mmin[i]!));
    if (model.x[i]! <= od || model.x[i]! >= doX) continue;
    const s = model.sekcjaStacji[i]!;
    const dotad = najwiekszy.get(s);
    if (dotad === undefined || M(i) > M(dotad)) najwiekszy.set(s, i);
  }
  return [...najwiekszy].flatMap(([s, i]) => (M(i) > 1e-6 * skala ? [{ sekcja: model.sekcje[s]!, x: model.x[i]! }] : []));
}

/** Ile prętów danej średnicy zastąpi brakujące pole, np. „2 pręty fi 20”. */
export function ilePretow(poleMm2: number, srednica: number): string {
  const n = Math.max(1, Math.ceil(poleMm2 / poleKola(srednica)));
  const dziesiatki = n % 100;
  const slowo = n === 1 ? 'pręt' : n % 10 >= 2 && n % 10 <= 4 && (dziesiatki < 12 || dziesiatki > 14) ? 'pręty' : 'prętów';
  return `${n} ${slowo} fi ${pl(srednica)}`;
}

/** Średnica prętów tej strony, a gdy ich nie ma, typowa. */
export const srednicaStrony = (model: Model, strona: Strona): number =>
  model.projekt.zbrojenie.prety.find((g) => g.polozenie === strona)?.srednica ?? 16;

/**
 * Średnia szerokość strefy rozciąganej przed zarysowaniem, mm. Gdy półka jest ściskana, a oś ciężkości leży w niej,
 * norma każe jej rozciągany skrawek pominąć i wziąć sam środnik.
 */
function szerokoscRozciagana(g: Geometria, strona: Strona): number {
  const [y0, y1] = strona === 'dol' ? [0, g.yc] : [g.yc, g.h];
  const pole = (od: number, dokad: number) => g.nad(od).A - g.nad(dokad).A;
  const nadmiar = g.polki.reduce((s, p) => {
    const [od, dokad] = [Math.max(p.y0, y0), Math.min(p.y1, y1)];
    return p.strona !== strona && dokad > od ? s + pole(od, dokad) - g.bw * (dokad - od) : s;
  }, 0);
  return (pole(y0, y1) - nadmiar) / (y1 - y0);
}

/** Zbrojenie podłużne po stronie rozciąganej i jego minimum (9.1N), mm². `polka` to rozciągana półka, z której współpracuje tylko część. */
export function minimumPodluzne(model: Model, sekcja: Sekcja, strona: Strona): { As: number; min: number; bt: number; d: number; polka: ZwezonaPolka | null } {
  // Zbrojenie minimalne ma unieść pęknięcie betonu, który z wiekiem twardnieje, więc liczy się jego pełna wytrzymałość.
  const { geometria: { h }, beton28: beton, stal, projekt } = model;
  const { geometria, polka } = pekajacy(model, sekcja, strona);
  const bt = szerokoscRozciagana(geometria, strona);
  const d = wysokoscUzyteczna(model, sekcja, strona) || h - projekt.zbrojenie.otulina - najwiekszeStrzemie(projekt) - 10;
  return { As: polePretow(model, sekcja, strona), min: Math.max((0.26 * beton.fctm) / stal.fyk, 0.0013) * bt * d, bt, d, polka };
}

/** Stopień zbrojenia strzemionami (9.4) i jego minimum (9.5N), bezwymiarowo. */
export function minimumStrzemion({ beton28: beton, stalStrzemion, geometria: { bw } }: Model, { strzemiona: s }: Sekcja): { rho: number; min: number } {
  return { rho: s ? s.Asw / (s.rozstaw * bw) : 0, min: (0.08 * Math.sqrt(beton.fck)) / stalStrzemion.fyk };
}

const zbrojenieMinimalne: Warunek = (k, slad) => {
  const { model } = k;
  const { geometria: { bw }, beton28: beton, stal, projekt: { przekroj } } = model;
  const opis = { id: 'zbrojenieMinimalne', nazwa: 'Najmniejsze zbrojenie podłużne', grupa: 'konstrukcja', punkt: '9.2.1.1(1) (9.1N)', warunek: 'min', jednostka: 'cm²' } as const;
  const kandydaci = STRONY.flatMap((strona) =>
    sekcjeRozciagane(k, strona).map(({ sekcja, x }) => ({ strona, x, ...minimumPodluzne(model, sekcja, strona) })));
  const n = najgorszy(kandydaci, (c) => c.min / c.As);
  if (!n) return nieDotyczy({ ...opis, opis: 'Belka nie jest zginana.' });
  opiszPolke(n.polka, slad, model);
  slad?.push({
    symbol: 'A_{s,min}', punkt: opis.punkt, jednostka: 'mm²', wynik: n.min,
    opis: 'Tyle prętów musi być w strefie rozciąganej, żeby belka nie pękła nagle zaraz po zarysowaniu.',
    wzor: String.raw`A_{s,min} = \max(0{,}26 \cdot \frac{f_{ctm}}{f_{yk}}; 0{,}0013) \cdot b_t \cdot d`,
    podstawienie: String.raw`\max(0{,}26 \cdot \frac{${tex(beton.fctm, 3)}}{${tex(stal.fyk)}}; 0{,}0013) \cdot ${tex(n.bt)} \cdot ${tex(n.d)}`,
  });
  return sprawdzenie({
    ...opis, wartosc: n.As / CM2, granica: n.min / CM2, x: n.x,
    opis: {
      dobrze: `Prętów ${NAZWA_PRETOW[n.strona]} jest dość, żeby belka nie pękła nagle po zarysowaniu.`,
      zle: `Za mało prętów ${NAZWA_PRETOW[n.strona]}: brakuje ${wGore((n.min - n.As) / CM2, 2)} cm². ${przekroj.ksztalt === 'teowy' && n.bt > bw * (1 + 1e-9)
        ? 'Rozciągana jest szeroka półka, więc liczą się też pręty płyty, których program nie zna.'
        : `Dodaj ${ilePretow(n.min - n.As, srednicaStrony(model, n.strona))}.`}`,
    },
  });
};

/**
 * Belka zginana też w bok pęka od naroża, więc zamiast wzoru (9.1N) dla każdej ściany sprawdzamy wprost, czy pręty uniosą moment, przy którym
 * beton pęka, w kierunku działającego momentu. To przyjęcie własne o tym samym celu: żadnego nagłego zniszczenia po pierwszej rysie.
 */
const zbrojenieMinimalneUkosnie: Warunek = ({ model, obwiednia: { Mmin, Mmax, bok } }, slad) => {
  if (!bok) return null;
  const opis = { id: 'zbrojenieMinimalneUkosnie', nazwa: 'Zbrojenie minimalne przy zginaniu w bok', grupa: 'konstrukcja', punkt: '9.2.1.1(1), przyjęcie własne', warunek: 'min', jednostka: 'kNm' } as const;
  const skala = Math.max(...Mmax.map(Math.abs), ...Mmin.map(Math.abs));
  const kandydaci = model.sekcje.flatMap((sekcja) => {
    let naj: { x: number; M: number; Mbok: number } | undefined;
    model.x.forEach((x, i) => {
      if (model.sekcjaStacji[i] !== sekcja.indeks) return;
      const Mbok = bok.Mmax[i]! >= -bok.Mmin[i]! ? bok.Mmax[i]! : bok.Mmin[i]!;
      if (Math.abs(Mbok) > 1e-6 * Math.max(skala, 1) && (!naj || Math.abs(Mbok) > Math.abs(naj.Mbok))) naj = { x, M: Mmax[i]! >= -Mmin[i]! ? Mmax[i]! : Mmin[i]!, Mbok };
    });
    if (!naj) return [];
    const p = przekrojUkosny(model, sekcja);
    const [M, Mbok] = [naj.M * 1e6, naj.Mbok * 1e6];
    // Beton twardnieje z wiekiem, więc zbrojenie ma unieść pęknięcie betonu o pełnej wytrzymałości.
    const naprezenie = Math.max(...wplywyNaNaroza(model, p).map(([, cM, cB]) => cM * M + cB * Mbok));
    const Mcr = (Math.hypot(M, Mbok) * model.beton28.fctm) / naprezenie / 1e6;
    const stan = p.prety.length > 0 ? stanWKierunku(p, materialyGraniczne(model), { N: 0, M, Mbok }) : null;
    return [{ x: naj.x, Mcr, MRd: stan ? Math.hypot(stan.M, stan.Mbok) / 1e6 : 0 }];
  });
  const n = najgorszy(kandydaci, (c) => c.Mcr / c.MRd);
  if (!n) return nieDotyczy({ ...opis, opis: 'Belka nie zgina się w bok.' });
  slad?.push({
    symbol: 'M_{cr}', punkt: opis.punkt, jednostka: 'kNm', wynik: n.Mcr,
    opis: 'Moment w kierunku działającego obciążenia, przy którym beton pęka w najgorszym narożu.',
    wzor: String.raw`M_{cr} = \frac{f_{ctm}}{\max_{naroza}(\sigma_{ct}/M)}`, podstawienie: tex(n.Mcr, 2),
  }, {
    symbol: 'M_{Rd}', punkt: '6.1', jednostka: 'kNm', wynik: n.MRd,
    opis: 'Nośność na zginanie w tym samym kierunku. Musi być większa, żeby po pierwszej rysie pręty przejęły cały moment.',
    wzor: String.raw`M_{Rd} \ge M_{cr}`, podstawienie: String.raw`${tex(n.MRd, 2)} \ge ${tex(n.Mcr, 2)}`,
  });
  return sprawdzenie({
    ...opis, wartosc: n.MRd, granica: n.Mcr, x: n.x,
    opis: {
      dobrze: 'Gdy belka pęknie od zginania w bok, pręty przejmą cały moment, więc nie zniszczy się nagle.',
      zle: 'Gdy belka pęknie od zginania w bok, pręty nie przejmą momentu i zniszczy się nagle. Dodaj pręty w narożach albo na bokach.',
    },
  });
};

const zbrojenieMaksymalne: Warunek = ({ model }, slad) => {
  const { A } = model.geometria;
  const n = najgorszy(model.sekcje.flatMap((s) => STRONY.map((strona) => ({ s, strona, As: polePretow(model, s, strona) }))), (c) => c.As)!;
  const max = 0.04 * A;
  slad?.push({
    symbol: 'A_{s,max}', punkt: '9.2.1.1(3)', jednostka: 'mm²', wynik: max,
    opis: 'Przy większej ilości prętów betonu nie da się dobrze ułożyć i zagęścić.',
    wzor: String.raw`A_{s,max} = 0{,}04 \cdot A_c`, podstawienie: String.raw`0{,}04 \cdot ${tex(A, 0)}`,
  });
  return sprawdzenie({
    id: 'zbrojenieMaksymalne', nazwa: 'Największe zbrojenie podłużne', grupa: 'konstrukcja', punkt: '9.2.1.1(3)', warunek: 'max', jednostka: 'cm²',
    wartosc: n.As / CM2, granica: max / CM2, x: srodek(n.s),
    opis: {
      dobrze: 'Pręty zajmują mniej niż 4% przekroju, więc beton da się ułożyć.',
      zle: `Pręty ${n.strona === 'dol' ? 'dolne' : 'górne'} zajmują ponad 4% przekroju. Powiększ przekrój do co najmniej ${wGore(n.As / 0.04 / CM2)} cm² albo usuń część prętów.`,
    },
  });
};

const stopienStrzemion: Warunek = ({ model }, slad) => {
  const { beton28: { fck }, stalStrzemion: { fyk }, geometria: { bw, srodniki } } = model;
  const n = najgorszy(model.sekcje.map((s) => ({ s, ...minimumStrzemion(model, s) })), (c) => -c.rho)!;
  const { min, s: { strzemiona } } = n;
  slad?.push({
    symbol: String.raw`\rho_w`, punkt: '9.2.2(5) (9.4)', jednostka: '%', wynik: n.rho * 100,
    opis: 'Stopień zbrojenia strzemionami: jaką część przekroju poziomego środnika zajmuje stal.',
    wzor: String.raw`\rho_w = \frac{A_{sw}}{s \cdot b_w}`,
    podstawienie: strzemiona ? String.raw`\frac{${tex(strzemiona.Asw, 2)}}{${tex(strzemiona.rozstaw)} \cdot ${tex(bw)}} \cdot 100` : '0',
  }, {
    symbol: String.raw`\rho_{w,min}`, punkt: '9.2.2(5) (9.5N)', jednostka: '%', wynik: min * 100,
    opis: 'Najmniej strzemion, ile trzeba, żeby pierwsza rysa ukośna nie zniszczyła belki od razu.',
    wzor: String.raw`\rho_{w,min} = \frac{0{,}08 \cdot \sqrt{f_{ck}}}{f_{yk}}`,
    podstawienie: String.raw`\frac{0{,}08 \cdot \sqrt{${tex(fck)}}}{${tex(fyk)}} \cdot 100`,
  });
  const srednica = strzemiona?.srednica ?? 8;
  const rozstaw = wDol10((strzemiona?.Asw ?? 2 * srodniki.length * poleKola(srednica)) / (min * bw));
  const gdzie = `między ${pl(n.s.odX, 2)} a ${pl(n.s.doX, 2)} m`;
  return sprawdzenie({
    id: 'stopienStrzemion', nazwa: 'Najmniej strzemion', grupa: 'konstrukcja', punkt: '9.2.2(5) (9.5N)', warunek: 'min', jednostka: '%',
    wartosc: n.rho * 100, granica: min * 100, x: srodek(n.s),
    opis: {
      dobrze: 'Strzemion jest dość, żeby rysa ukośna nie zniszczyła belki nagle.',
      zle: strzemiona
        ? `Strzemiona ${gdzie} są za rzadkie. Rozstaw może wynosić najwyżej ${pl(rozstaw)} mm.`
        : `Odcinek ${gdzie} nie ma strzemion, a belka musi je mieć na całej długości. Dodaj dwuramienne fi ${pl(srednica)} co najwyżej co ${pl(rozstaw)} mm.`,
    },
  });
};

/**
 * Między strzemionami też musi przejść beton: 8.2 mówi o każdym pręcie zbrojenia, więc także o nich. Wynik tylko wtedy, gdy stoją za gęsto,
 * bo rzadsze ustawienie ogranicza (9.6N), a oba warunki dotyczą tej samej liczby.
 */
function zaGesto({ projekt: { materialy: { kruszywo } } }: Model, przerwy: readonly Przerwa[], slad?: Krok[]): Sprawdzenie | null {
  const n = najgorszy(przerwy.map((p) => ({ p, min: minOdstepPretow(p.srednica, kruszywo) })), (c) => Math.round((c.min / Math.max(c.p.wSwietle, 1e-9)) * 1e6));
  // Równe rozłożenie zmniejsza oczko o ułamek milimetra, a strzemiona ustawia się z dokładnością do milimetra.
  if (!n || Math.round(n.p.wSwietle) >= n.min) return null;
  const { p, min } = n;
  slad?.push({
    symbol: 'a_{w}', punkt: '8.2(2)', jednostka: 'mm', wynik: p.wSwietle,
    opis: `Najmniejszy odstęp sąsiednich strzemion w świetle, między x = ${pl(p.od, 3)} a ${pl(p.do, 3)} m.`,
    wzor: String.raw`a_{w} = s - \phi_w`, podstawienie: String.raw`${tex(p.odleglosc)} - ${tex(p.odleglosc - p.wSwietle)}`,
  }, {
    symbol: 'a_{min}', punkt: '8.2(2)', jednostka: 'mm', wynik: min,
    opis: 'Między strzemionami musi przejść kruszywo i wibrator, a beton musi otoczyć każde z nich.',
    wzor: String.raw`a_{min} = \max(\phi_w; d_g + 5; 20)`, podstawienie: String.raw`\max(${tex(p.srednica)}; ${tex(kruszywo)} + 5; 20)`,
  });
  return sprawdzenie({
    id: 'rozstawStrzemion', nazwa: 'Odstęp strzemion w świetle', grupa: 'konstrukcja', punkt: '8.2(2)', warunek: 'min', jednostka: 'mm',
    wartosc: Math.max(0, p.wSwietle), granica: min, x: (p.od + p.do) / 2,
    opis: {
      dobrze: '',
      zle: `Strzemiona stoją za gęsto: w x = ${pl(p.od, 2)} m zostaje między nimi ${pl(Math.max(0, p.wSwietle))} mm, a beton potrzebuje ${pl(min)} mm. Ustaw je co najmniej co ${pl(Math.ceil((min + p.srednica) / 5) * 5)} mm. Jeśli wtedy zabraknie nośności, użyj grubszych albo z większą liczbą ramion.`,
    },
  });
}

const rozstawStrzemion: Warunek = ({ model, skreca }, slad) => {
  const { geometria: { bw, h, otwor, rury } } = model;
  /** Rura, którą obejmują strzemiona środnika, a w skrzynce cały obwód. */
  const rura = (s: Sekcja): Rura => rury(odlegloscOsiPretow(model, s))[0]!.rury[0]!;
  const punkt = skreca ? '9.2.2(6) (9.6N), 9.2.3(3)' : '9.2.2(6) (9.6N)';
  const opis = { id: 'rozstawStrzemion', nazwa: 'Rozstaw strzemion wzdłuż belki', grupa: 'konstrukcja', punkt, warunek: 'max', jednostka: 'mm' } as const;
  const kandydaci = model.sekcje.flatMap((s) => {
    const d = najmniejszeD(model, s);
    if (!s.strzemiona || d === 0) return [];
    const { u, b } = rura(s);
    const bok = otwor ? b : bw;
    const max = skreca ? Math.min(0.75 * d, u / 8, bok, h) : 0.75 * d;
    return [{ s, d, u, bok, max, rozstaw: s.strzemiona.rozstaw, x: srodek(s), przerwa: null as Przerwa | null }];
  });
  // Wpisany rozstaw to nie wszystko: na granicy stref przerwa zależy od obu, więc sprawdzamy też miejsca, w których strzemiona naprawdę staną.
  const przerwy = przerwyStrzemion(model);
  const geste = zaGesto(model, przerwy);
  if (kandydaci.length === 0) return geste ? zaGesto(model, przerwy, slad) : nieDotyczy({ ...opis, opis: 'Belka nie ma strzemion albo prętów podłużnych.' });
  const miejscami = przerwy.flatMap((p) => {
    const ostrzejsza = najgorszy(kandydaci.filter((c) => c.s.doX > p.od && c.s.odX < p.do), (c) => -c.max);
    return ostrzejsza ? [{ ...ostrzejsza, rozstaw: p.odleglosc, x: (p.od + p.do) / 2, przerwa: p }] : [];
  });
  // Równe oczko strefy jest najwyżej takie jak wpisane, a o ułamki milimetra nie chodzi.
  const n = najgorszy([...kandydaci, ...miejscami], (c) => Math.round((c.rozstaw / c.max) * 1e6))!;
  if (geste && geste.wytezenie > n.rozstaw / n.max) return zaGesto(model, przerwy, slad);
  slad?.push({
    symbol: 's_{l,max}', punkt, jednostka: 'mm', wynik: n.max,
    opis: skreca
      ? 'Rysa ukośna musi trafić na strzemię, a przy skręcaniu rysy biegną po całym obwodzie, więc limit jest ostrzejszy.'
      : 'Rysa ukośna musi trafić na przynajmniej jedno strzemię.',
    wzor: skreca ? String.raw`s_{l,max} = \min(0{,}75 \cdot d; \frac{u}{8}; b; h)` : String.raw`s_{l,max} = 0{,}75 \cdot d`,
    podstawienie: skreca
      ? String.raw`\min(0{,}75 \cdot ${tex(n.d)}; \frac{${tex(n.u)}}{8}; ${tex(n.bok)}; ${tex(h)})`
      : String.raw`0{,}75 \cdot ${tex(n.d)}`,
  });
  const najdluzsza = najgorszy(przerwy, (p) => p.odleglosc);
  if (najdluzsza) {
    slad?.push({
      symbol: 's_{l}', punkt: opis.punkt, jednostka: 'mm', wynik: n.rozstaw,
      opis: `Większa z dwóch liczb: wpisany rozstaw i największa przerwa między strzemionami tam, gdzie stawia je rysunek. Najdłuższa przerwa na belce ma ${pl(najdluzsza.odleglosc)} mm, od x = ${pl(najdluzsza.od, 2)} do ${pl(najdluzsza.do, 2)} m.`,
      wzor: String.raw`s_{l} = \max(s; \max_k (x_{k+1} - x_k))`, podstawienie: tex(n.rozstaw),
    });
  }
  return sprawdzenie({
    ...opis, wartosc: n.rozstaw, granica: n.max, x: n.x,
    opis: {
      dobrze: 'Każda rysa ukośna trafi na strzemię.',
      zle: n.przerwa ? `Na granicy stref, między x = ${pl(n.przerwa.od, 2)} a ${pl(n.przerwa.do, 2)} m, strzemiona dzieli ${pl(n.rozstaw)} mm, a może najwyżej ${pl(wDol10(n.max))} mm. Zagęść je w rzadszej strefie.` : `Zmniejsz rozstaw strzemion między ${pl(n.s.odX, 2)} a ${pl(n.s.doX, 2)} m do najwyżej ${pl(wDol10(n.max))} mm.`,
    },
  });
};

const rozstawRamion: Warunek = ({ model }, slad) => {
  const { geometria: { srodniki }, projekt: { zbrojenie: { otulina } } } = model;
  // Każdy środnik ma własne strzemię, a w trapezie najdalej od siebie stoją ramiona przy szerszej krawędzi.
  const bw = Math.max(srodniki[0].bDol, srodniki[0].bGora);
  const opis = { id: 'rozstawRamion', nazwa: 'Rozstaw ramion strzemion w poprzek', grupa: 'konstrukcja', punkt: '9.2.2(8) (9.8N)', warunek: 'max', jednostka: 'mm' } as const;
  const kandydaci = model.sekcje.flatMap((s) => {
    const d = najmniejszeD(model, s);
    if (!s.strzemiona || d === 0) return [];
    const { ramiona, srednica } = s.strzemiona;
    const miedzySkrajnymi = bw - 2 * otulina - srednica;
    return [{ s, d, ramiona, srednica, miedzySkrajnymi, rozstaw: miedzySkrajnymi / (ramiona - 1), max: Math.min(0.75 * d, 600) }];
  });
  const n = najgorszy(kandydaci, (c) => c.rozstaw / c.max);
  if (!n) return nieDotyczy({ ...opis, opis: 'Belka nie ma strzemion albo prętów podłużnych.' });
  slad?.push({
    symbol: 's_t', punkt: opis.punkt, jednostka: 'mm', wynik: n.rozstaw,
    opis: 'Odległość między osiami sąsiednich ramion strzemienia, mierzona w poprzek belki.',
    wzor: String.raw`s_t = \frac{b_w - 2 \cdot c - \phi_w}{n - 1}`,
    podstawienie: String.raw`\frac{${tex(bw)} - 2 \cdot ${tex(otulina)} - ${tex(n.srednica)}}{${n.ramiona} - 1}`,
  }, {
    symbol: 's_{t,max}', punkt: opis.punkt, jednostka: 'mm', wynik: n.max,
    opis: 'W szerokiej belce środek przekroju też musi mieć strzemiona, inaczej ścinanie przejmują tylko brzegi.',
    wzor: String.raw`s_{t,max} = \min(0{,}75 \cdot d; 600)`, podstawienie: String.raw`\min(0{,}75 \cdot ${tex(n.d)}; 600)`,
  });
  return sprawdzenie({
    ...opis, wartosc: n.rozstaw, granica: n.max, x: srodek(n.s),
    opis: {
      dobrze: 'Ramiona strzemion stoją dość gęsto w poprzek belki.',
      zle: `${srodniki.length > 1 ? 'Ścianka' : 'Belka'} jest za szeroka na ${n.ramiona} ramiona. Zwiększ liczbę ramion do ${Math.ceil(n.miedzySkrajnymi / n.max) + 1}.`,
    },
  });
};

const odstepPretow: Warunek = ({ model }, slad) => {
  const { kruszywo } = model.projekt.materialy;
  const opis = { id: 'odstepPretow', nazwa: 'Odstęp prętów w świetle', grupa: 'konstrukcja', punkt: '8.2(2)', warunek: 'min', jednostka: 'mm' } as const;
  const wypchniety = model.prety.flat().find((p) => p.nieMiesciSie);
  if (wypchniety) {
    const { zbrojenie } = model.projekt;
    const g = zbrojenie.prety[wypchniety.indeksGrupy]!;
    return sprawdzenie({
      ...opis, wartosc: 0, granica: minOdstepPretow(g.srednica, kruszywo), x: (g.odX + g.doX) / 2,
      opis: {
        dobrze: '',
        zle: `Pręty ${{ dol: 'dolne', gora: 'górne', bok: 'boczne' }[g.polozenie]} fi ${pl(g.srednica)} nie mieszczą się w belce o wysokości ${pl(model.geometria.h)} mm: miejsce zajmują otulina ${pl(zbrojenie.otulina)} mm, strzemiona i pozostałe warstwy. Zwiększ wysokość belki albo daj mniej prętów.`,
      },
    });
  }
  let n: { s: Sekcja; odstep: number; min: number; fi: number; polozenie: string } | undefined;
  for (const s of model.sekcje) {
    for (let i = 0; i < s.prety.length; i++) {
      for (let j = i + 1; j < s.prety.length; j++) {
        const [a, b] = [s.prety[i]!, s.prety[j]!];
        const fi = Math.max(a.srednica, b.srednica);
        const min = minOdstepPretow(fi, kruszywo);
        const odstep = Math.max(0, odstepWSwietle(a, b));
        if (!n || odstep / min < n.odstep / n.min) n = { s, odstep, min, fi, polozenie: polozeniePreta(model, a) };
      }
    }
  }
  if (!n) return nieDotyczy({ ...opis, opis: 'Nie ma dwóch prętów obok siebie.' });
  slad?.push({
    symbol: 'a_{min}', punkt: opis.punkt, jednostka: 'mm', wynik: n.min,
    opis: 'Między prętami musi przejść kruszywo i wibrator, a beton musi otoczyć każdy pręt.',
    wzor: String.raw`a_{min} = \max(\phi; d_g + 5; 20)`, podstawienie: String.raw`\max(${tex(n.fi)}; ${tex(kruszywo)} + 5; 20)`,
  });
  return sprawdzenie({
    ...opis, wartosc: n.odstep, granica: n.min, x: srodek(n.s),
    opis: {
      dobrze: 'Beton przejdzie między prętami.',
      zle: n.polozenie === 'bok'
        ? `Pręty boczne leżą co ${pl(n.odstep)} mm, a potrzeba ${pl(n.min)} mm. Zmniejsz ich liczbę.`
        : `Pręty ${n.polozenie === 'dol' ? 'dolne' : 'górne'} leżą co ${pl(n.odstep)} mm, a potrzeba ${pl(n.min)} mm. Przenieś część do następnej warstwy albo użyj mniejszej liczby grubszych prętów.`,
    },
  });
};

/** Tablica 4.4N: c_min,dur dla klas konstrukcji S1 do S6, mm. */
export const OTULINA_TRWALOSC: Record<KlasaEkspozycji, readonly number[]> = {
  X0: [10, 10, 10, 10, 15, 20], XC1: [10, 10, 10, 15, 20, 25],
  XC2: [10, 15, 20, 25, 30, 35], XC3: [10, 15, 20, 25, 30, 35], XC4: [15, 20, 25, 30, 35, 40],
  XD1: [20, 25, 30, 35, 40, 45], XS1: [20, 25, 30, 35, 40, 45],
  XD2: [25, 30, 35, 40, 45, 50], XS2: [25, 30, 35, 40, 45, 50],
  XD3: [30, 35, 40, 45, 50, 55], XS3: [30, 35, 40, 45, 50, 55],
};

/** Tablica 4.3N: od tego f_ck klasa konstrukcji maleje o 1. */
export const MOCNY_BETON: Record<KlasaEkspozycji, number> = {
  X0: 30, XC1: 30, XC2: 35, XC3: 35, XC4: 40, XD1: 40, XD2: 40, XS1: 40, XD3: 45, XS2: 45, XS3: 45,
};

const otulina: Warunek = ({ model }, slad) => {
  const { projekt, beton28: { fck } } = model;
  const { ekspozycja, okresUzytkowania = DOMYSLNE.okresUzytkowania } = projekt.srodowisko;
  const odchylka = projekt.zbrojenie.odchylkaOtuliny ?? DOMYSLNE.odchylkaOtuliny;
  const fiStrzemienia = najwiekszeStrzemie(projekt);
  const fiPreta = Math.max(0, ...projekt.zbrojenie.prety.map((g) => g.srednica));
  const klasa = (fck >= MOCNY_BETON[ekspozycja] ? 3 : 4) + (okresUzytkowania === 100 ? 2 : 0);
  const trwalosc = OTULINA_TRWALOSC[ekspozycja][klasa - 1]!;
  const grubeKruszywo = projekt.materialy.kruszywo > 32 ? 5 : 0;
  const dlaPreta = Math.max(fiPreta + grubeKruszywo, trwalosc, 10) + odchylka - fiStrzemienia;
  const dlaStrzemienia = Math.max(fiStrzemienia + grubeKruszywo, trwalosc, 10) + odchylka;
  const min = Math.max(dlaPreta, dlaStrzemienia);
  slad?.push({
    symbol: 'c_{min,dur}', punkt: '4.4.1.2(5), tabl. 4.3N i 4.4N', jednostka: 'mm', wynik: trwalosc,
    opis: `Otulina chroniąca stal przed korozją w klasie ${ekspozycja}, dla budynku na ${okresUzytkowania} lat i klasy konstrukcji S${klasa}.`,
    wzor: String.raw`c_{min,dur} = f(${ekspozycja}, S${klasa})`, podstawienie: tex(trwalosc),
  }, {
    symbol: 'c_{nom}', punkt: '4.4.1.1(2) (4.1), (4.2)', jednostka: 'mm', wynik: min,
    opis: 'Potrzebna otulina strzemienia. Druga liczba pilnuje, żeby pręt główny też miał otulinę nie mniejszą niż jego średnica.',
    wzor: String.raw`c_{nom} = \max(\max(\phi_w; c_{min,dur}; 10) + \Delta c_{dev}; \max(\phi; c_{min,dur}; 10) + \Delta c_{dev} - \phi_w)`,
    podstawienie: String.raw`\max(\max(${tex(fiStrzemienia + grubeKruszywo)}; ${tex(trwalosc)}; 10) + ${tex(odchylka)}; \max(${tex(fiPreta + grubeKruszywo)}; ${tex(trwalosc)}; 10) + ${tex(odchylka)} - ${tex(fiStrzemienia)})`,
  });
  return sprawdzenie({
    id: 'otulina', nazwa: 'Otulina', grupa: 'konstrukcja', punkt: '4.4.1 (4.1)', warunek: 'min', jednostka: 'mm',
    wartosc: projekt.zbrojenie.otulina, granica: min, x: null,
    opis: {
      dobrze: `Otulina wystarcza w klasie ekspozycji ${ekspozycja}.`,
      zle: `Zwiększ otulinę do co najmniej ${pl(Math.ceil(min))} mm. ${dlaPreta > dlaStrzemienia
        ? `Wymaga tego przyczepność prętów fi ${pl(fiPreta)}.` : `Wymaga tego klasa ekspozycji ${ekspozycja}.`}`,
    },
  });
};

/** Przęsło po jednej stronie podpory. */
interface Styk {
  podpora: Podpora;
  /** 1 = przęsło na prawo od podpory, -1 = na lewo. */
  znak: 1 | -1;
  /** Dokąd sięga ta część belki: sąsiednia podpora albo przegub przed nią, m. */
  sasiad: number;
  /** Lico podpory od strony przęsła, m. */
  lico: number;
  /** Belka kończy się na tej podporze. */
  skrajna: boolean;
  /** Belka jest nad tą podporą przecięta przegubem. */
  przegub: boolean;
}

/** Przegub oddziela części tak jak podpora: pręty jednej nie przechodzą do drugiej. */
const osiePrzegubow = ({ projekt: { belka: { przeguby = [] } } }: Model): number[] => przeguby.filter((g) => g.zwalnia.obrot).map((g) => g.x);

/** Pierwsze z miejsc na lewo albo na prawo od `x`. */
const najblizej = (x: number, znak: 1 | -1, miejsca: readonly number[]): number | undefined =>
  miejsca.filter((m) => (m - x) * znak > 1e-6).sort((a, b) => (a - b) * znak)[0];

function styki(model: Model): Styk[] {
  const { belka } = model.projekt;
  const przeguby = osiePrzegubow(model);
  const podpory = belka.podpory.filter((p) => oparta(p) || zamocowana(p)).sort((a, b) => a.x - b.x);
  return podpory.flatMap((podpora, i) => ([1, -1] as const).flatMap((znak) => {
    const sasiad = podpory[i + znak];
    if (!sasiad) return [];
    const oparcie = oparcieWModelu(model, podpora);
    return [{ podpora, znak, sasiad: najblizej(podpora.x, znak, [sasiad.x, ...przeguby])!, przegub: przeguby.some((x) => Math.abs(x - podpora.x) < 1e-6), lico: oparcie.lico_m[znak], skrajna: oparcie.belkaBiegnieTylkoW === znak }];
  }));
}

/** O ile pręt wchodzi za lico podpory, mm. Pręt do końca belki sięga krawędzi podpory, bez otuliny. */
function zaLicem(model: Model, styk: Styk, g: { odX: number; doX: number }): number {
  const { belka, zbrojenie } = model.projekt;
  const doKonca = styk.znak > 0 ? g.odX <= 0 : g.doX >= belka.dlugosc;
  if (doKonca && styk.skrajna) return dlugoscZaLicem(styk.podpora, zbrojenie.otulina);
  return (styk.znak > 0 ? styk.lico - g.odX : g.doX - styk.lico) * 1000;
}

const doprowadzeniePretow: Warunek = (k, slad) => {
  const { model } = k;
  const { zbrojenie, belka } = model.projekt;
  const lbd = zakotwieniaGrup(model);
  const opis = { id: 'doprowadzeniePretow', nazwa: 'Pręty dolne doprowadzone do podpór', grupa: 'konstrukcja', punkt: '9.2.1.4(1), 9.2.1.5', warunek: 'min', jednostka: 'cm²' } as const;
  /** Dolne pręty w przęśle od `x` do `sasiad` i te z nich, które dochodzą do `x`. Pręt przecięty w przegubie to osobne kawałki. */
  const wOdcinku = ({ x, sasiad, gdzie, lico = x }: { x: number; sasiad: number; gdzie: string; lico?: number }, dochodzi: (g: GrupaPretow, k: { odX: number; doX: number }) => boolean) => {
    const [a, b] = [Math.min(x, sasiad), Math.max(x, sasiad)];
    // Sekcja o jednakowych prętach może przechodzić nad podporą, więc liczy się każda, która wchodzi w to przęsło, a nie ta, której środek w nim leży.
    const wPrzesle = Math.max(0, ...sekcjeRozciagane(k, 'dol', a, b).map(({ sekcja }) => polePretow(model, sekcja, 'dol')));
    if (wPrzesle === 0) return [];
    const doprowadzone = zbrojenie.prety.reduce((As, g, nr) => (g.polozenie === 'dol'
      && model.kawalki[nr]!.some((k) => jestPretemPrzesla(k, { lico, drugiKoniec: sasiad }, lbd[nr] ?? Infinity) && dochodzi(g, { odX: k.od, doX: k.do })) ? As + g.liczba * poleKola(g.srednica) : As), 0);
    return [{ x, gdzie, wPrzesle, doprowadzone }];
  };
  const kandydaci = [
    ...styki(model).flatMap((styk) => wOdcinku({ x: styk.podpora.x, sasiad: styk.sasiad, gdzie: `podpory ${styk.podpora.id}`, lico: styk.lico }, (g, k) => {
      const zapas = styk.skrajna || styk.przegub ? 0 : 10 * g.srednica;
      // Podpora bez szerokości: wystarczy, że pręt dochodzi do osi.
      return styk.podpora.szerokosc === 0 && (styk.skrajna || styk.przegub) ? zaLicem(model, styk, k) >= -zbrojenie.otulina : zaLicem(model, styk, k) > zapas - 1e-6;
    })),
    // Część, która leży na przegubie, ma w nim podporę skrajną.
    ...osiePrzegubow(model).filter((x) => belka.podpory.every((p) => Math.abs(p.x - x) > 1e-6)).flatMap((x) => ([1, -1] as const).flatMap((znak) => {
      const sasiad = najblizej(x, znak, [...belka.podpory.map((p) => p.x), ...osiePrzegubow(model), znak > 0 ? belka.dlugosc : 0]);
      return sasiad === undefined ? [] : wOdcinku({ x, sasiad, gdzie: `przegubu w x = ${pl(x, 2)} m` }, (_, k) => (znak > 0 ? k.odX : k.doX) === x);
    })),
  ];
  const n = najgorszy(kandydaci, (c) => c.wPrzesle / c.doprowadzone);
  if (!n) return nieDotyczy({ ...opis, opis: 'Żadne przęsło między podporami nie ma rozciąganych prętów dolnych.' });
  slad?.push({
    symbol: 'A_{s,podp}', punkt: opis.punkt, jednostka: 'mm²', wynik: 0.25 * n.wPrzesle,
    opis: 'Co najmniej jedna czwarta dolnych prętów z przęsła musi dojść do podpory i być tam zakotwiona.',
    wzor: String.raw`A_{s,podp} = 0{,}25 \cdot A_{s,przeslo}`, podstawienie: String.raw`0{,}25 \cdot ${tex(n.wPrzesle)}`,
  });
  return sprawdzenie({
    ...opis, wartosc: n.doprowadzone / CM2, granica: (0.25 * n.wPrzesle) / CM2, x: n.x,
    opis: {
      dobrze: 'Do każdej podpory dochodzi co najmniej jedna czwarta dolnych prętów z przęsła.',
      zle: `Do ${n.gdzie} dochodzi za mało prętów dolnych. Przedłuż ${n.gdzie.startsWith('podpory') ? 'poza jej lico' : 'aż do niego'} pręty o polu co najmniej ${wGore((0.25 * n.wPrzesle - n.doprowadzone) / CM2, 2)} cm².`,
    },
  });
};

const zakotwienieNaPodporze: Warunek = ({ model, obwiednia, skreca }, slad) => {
  const { zbrojenie } = model.projekt;
  const opis = { id: 'zakotwienieNaPodporze', nazwa: 'Zakotwienie prętów na podporze skrajnej', grupa: 'konstrukcja', punkt: '9.2.1.4(2), (3) (9.3)', warunek: 'max', jednostka: 'mm' } as const;
  const skrajne = styki(model).filter((s) => s.skrajna && oparta(s.podpora));
  if (skrajne.length === 0) return nieDotyczy({ ...opis, opis: 'Belka nie ma skrajnej podpory przegubowej.' });
  if (skrajne.every((s) => s.podpora.szerokosc === 0)) {
    return nieDotyczy({ ...opis, opis: 'Podpory skrajne mają szerokość 0. Wpisz szerokość podparcia, żeby sprawdzić zakotwienie.' });
  }

  const warunki = warunkiGrup(model);
  const praca = PracaTarcz.belki(model);
  const bezPretow: Styk[] = [];
  const kandydaci = skrajne.filter((s) => s.podpora.szerokosc > 0).flatMap((styk) => {
    const os = zaokraglijX(styk.podpora.x);
    const i = styk.znak > 0 ? model.x.lastIndexOf(os) : model.x.indexOf(os);
    const sekcja = model.sekcje[model.sekcjaStacji[i]!]!;
    const VEd = Math.max(Math.abs(obwiednia.Vmin[i]!), Math.abs(obwiednia.Vmax[i]!));
    const TEd = skreca ? Math.max(Math.abs(obwiednia.Tmin[i]!), Math.abs(obwiednia.Tmax[i]!)) : 0;
    const { al, cotTheta, d } = nosnoscScinania(model, sekcja, { VEd, MEd: 0, TEd });
    const { Ak, uk } = przekrojZastepczy(model, sekcja);
    const odSkrecania = Ak > 0 ? (TEd * uk * cotTheta * 1e3) / (4 * Ak) : 0;
    // Rozciąganie całej belki też trzeba przekazać na podporę, (9.3). Ściskania nie odliczamy.
    const Nrozc = Math.max(0, obwiednia.N?.max[i] ?? 0);
    const calySciag = praca?.silaSciagu(obwiednia, i) ?? null;
    const FE = d > 0 ? (calySciag ?? (VEd * al) / (0.9 * d)) + odSkrecania + Nrozc : 0;
    const grupy = zbrojenie.prety.flatMap((g, nr) => {
      const dostepne = zaLicem(model, styk, g);
      return g.polozenie === 'dol' && dostepne > 0 ? [{ g, nr, dostepne }] : [];
    });
    const As = grupy.reduce((s, { g }) => s + g.liczba * poleKola(g.srednica), 0);
    if (As === 0) {
      bezPretow.push(styk);
      return [];
    }
    const sigmaSd = (FE * 1e3) / As;
    return grupy.map(({ g, nr, dostepne }) => {
      const koniec = koniecPreta(model, nr, warunki[nr]!, sigmaSd, dostepne, styk.podpora.zakotwienie !== undefined);
      return { styk, nr, i, VEd, al, d, calySciag, odSkrecania, Nrozc, FE, As, sigmaSd, lbd: koniec.lbd, koniec, dostepne, srednica: g.srednica };
    });
  });
  const brak = bezPretow[0];
  if (brak) {
    return sprawdzenie({
      ...opis, wartosc: 10 * srednicaStrony(model, 'dol'), granica: 0, x: brak.podpora.x,
      opis: { dobrze: '', zle: `Żaden pręt dolny nie wchodzi za lico podpory ${brak.podpora.id}. Przedłuż pręty do końca belki.` },
    });
  }
  // Pręt prosty, a gdy się nie mieści, zagięty w górę. Długość zakotwienia mierzy się po osi pręta (rys. 8.1).
  const n = najgorszy(kandydaci, (c) => c.lbd / c.dostepne)!;
  const { zagiety } = n.koniec;
  if (slad) {
    slad.push(praca && n.calySciag !== null ? krokCalegoSciagu({ model, ramie: praca.ramie(n.i, 'dol'), calySciag: n.calySciag, FE: n.FE }) : {
      symbol: 'F_{Ed}', punkt: '9.2.1.4(2) (9.3)', jednostka: 'kN', wynik: n.FE,
      opis: `Siła, którą pręty dolne muszą mieć zakotwioną nad podporą ${n.styk.podpora.id}, choć moment jest tam zerowy. Bierze się z ukośnego krzyżulca${n.odSkrecania > 0 ? ' i ze skręcania' : ''}${n.Nrozc > 0 ? ', a do tego dochodzi siła, która rozciąga belkę' : ''}.`,
      wzor: `${skreca ? String.raw`F_{Ed} = |V_{Ed}| \cdot \frac{a_l}{z} + \frac{T_{Ed} \cdot u_k \cdot \cot\theta}{4 \cdot A_k}` : String.raw`F_{Ed} = |V_{Ed}| \cdot \frac{a_l}{z}`}${n.Nrozc > 0 ? ' + N_{Ed}' : ''}`,
      podstawienie: String.raw`${tex(n.VEd, 2)} \cdot \frac{${tex(n.al)}}{${tex(0.9 * n.d)}}${skreca ? ` + ${tex(n.odSkrecania, 2)}` : ''}${n.Nrozc > 0 ? ` + ${tex(n.Nrozc, 2)}` : ''}`,
    }, {
      symbol: String.raw`\sigma_{sd}`, punkt: '8.4.3(2)', jednostka: 'MPa', wynik: n.sigmaSd,
      opis: 'Naprężenie w prętach w licu podpory.',
      wzor: String.raw`\sigma_{sd} = \frac{F_{Ed}}{A_s}`, podstawienie: String.raw`\frac{${tex(n.FE, 2)} \cdot 10^{3}}{${tex(n.As)}}`,
    });
    koniecPreta(model, n.nr, warunki[n.nr]!, n.sigmaSd, n.dostepne, n.styk.podpora.zakotwienie !== undefined, slad);
  }
  const wynik = sprawdzenie({
    ...opis, wartosc: n.lbd, granica: n.koniec.dostepne, x: n.styk.podpora.x,
    opis: {
      dobrze: zagiety
        ? `Prosty pręt się nie mieści: potrzeba ${pl(n.lbd)} mm, a nad podporą ${n.styk.podpora.id} jest ${pl(n.dostepne)} mm. Zagnij pręty dolne w górę na co najmniej ${wGore(Math.max(n.lbd - n.dostepne, 10 * n.srednica))} mm.`
        : `Pręty dolne mieszczą potrzebną długość nad podporą, także bez zagięcia.`,
      zle: `Nad podporą ${n.styk.podpora.id} pręty nie mają gdzie się zakotwić: potrzeba ${pl(n.lbd)} mm. Poszerz podporę, zwiększ wysokość belki albo dodaj pręty dolne przy podporze.`,
    },
  });
  // Zagięcie to zmiana, którą trzeba wprowadzić na rysunku, więc nie może wyglądać jak zwykłe „spełnione”.
  return zagiety && wynik.status === 'spelnione' ? { ...wynik, status: 'blisko' } : wynik;
};

const pretyNaObwodzie: Warunek = ({ model, skreca }, slad) => {
  const { geometria: { h } } = model;
  const opis = { id: 'pretyNaObwodzie', nazwa: 'Pręty podłużne na obwodzie przy skręcaniu', grupa: 'konstrukcja', punkt: '9.2.3(4)', warunek: 'max', jednostka: 'mm' } as const;
  if (!skreca) return nieDotyczy({ ...opis, opis: 'Brak skręcania.' });
  const kandydaci = model.sekcje.map((s) => {
    const strony = { dol: s.prety.filter((p) => polozeniePreta(model, p) === 'dol'), gora: s.prety.filter((p) => polozeniePreta(model, p) === 'gora') };
    const naroza = strony.dol.length >= 2 && strony.gora.length >= 2;
    const boki = s.prety.filter((p) => polozeniePreta(model, p) === 'bok').map((p) => p.y);
    const pion = [Math.min(h / 2, ...strony.dol.map((p) => p.y)), ...boki, Math.max(h / 2, ...strony.gora.map((p) => p.y))].sort((a, b) => a - b);
    const poziom = STRONY.map((strona) => {
      const skrajne = strony[strona].filter((p) => p.y === (strona === 'dol' ? Math.min : Math.max)(...strony[strona].map((q) => q.y)));
      return skrajne.map((p) => p.z).sort((a, b) => a - b);
    });
    const przerwa = Math.max(...[pion, ...poziom].flatMap((os) => os.slice(1).map((v, i) => v - os[i]!)));
    return { s, naroza, przerwa };
  });
  const n = najgorszy(kandydaci, (c) => (c.naroza ? c.przerwa : Infinity))!;
  slad?.push({
    symbol: 'a_{max}', punkt: opis.punkt, jednostka: 'mm', wynik: n.przerwa,
    opis: 'Największa przerwa między prętami podłużnymi na obwodzie strzemienia. Norma dopuszcza 350 mm.',
    wzor: String.raw`a_{max} \le 350`, podstawienie: tex(n.przerwa),
  });
  return sprawdzenie({
    ...opis, wartosc: n.przerwa, granica: 350, x: srodek(n.s), ...(n.naroza ? {} : { wytezenie: Infinity }),
    opis: {
      dobrze: 'Pręty podłużne są w każdym narożu i dość gęsto na obwodzie.',
      zle: n.naroza
        ? `Przerwa między prętami na obwodzie ma ${pl(n.przerwa)} mm, a może mieć 350 mm. Dodaj pręty boczne.`
        : 'Przy skręcaniu w każdym narożu strzemienia musi być pręt. Dodaj po co najmniej 2 pręty na dole i na górze, na całej długości.',
    },
  });
};

/** Czy strzemię i pręty z otulinami fizycznie mieszczą się w cienkich częściach dwuteownika i skrzynki. */
const gruboscScianek: Warunek = ({ model }, slad) => {
  const { geometria: { srodniki, polki, otwor }, projekt } = model;
  const { ksztalt } = projekt.przekroj;
  if (ksztalt !== 'dwuteowy' && ksztalt !== 'skrzynkowy') return null;
  const { otulina: c, prety, polki: zbrojeniePolek } = projekt.zbrojenie;
  const { kruszywo } = projekt.materialy;
  const fiW = najwiekszeStrzemie(projekt);
  const fiPolki = Math.max(fiW, zbrojeniePolek?.srednica ?? 0);
  const fi = (strona: Strona) => Math.max(0, ...prety.filter((g) => g.polozenie === strona).map((g) => g.srednica));
  // Między ramionami musi przejść beton, a w półce zmieścić się pręt główny.
  const czesci = [
    { nazwa: otwor ? 'Ścianka' : 'Środnik', rada: otwor ? 'ściankę' : 'środnik', t: srodniki[0].b, wklad: 2 * fiW, srodek: minOdstepPretow(0, kruszywo) },
    ...polki.map((p) => ({
      nazwa: `${otwor ? 'Płyta' : 'Półka'} ${p.strona === 'dol' ? 'dolna' : 'górna'}`,
      rada: `${otwor ? 'płytę' : 'półkę'} ${p.strona === 'dol' ? 'dolną' : 'górną'}`,
      t: p.grubosc, wklad: 2 * fiPolki, srodek: Math.max(fi(p.strona), minOdstepPretow(0, kruszywo)),
    })),
  ].map((p) => ({ ...p, min: 2 * c + p.wklad + p.srodek }));
  const n = najgorszy(czesci, (p) => p.min / p.t)!;
  slad?.push({
    symbol: 't_{min}', punkt: '4.4.1, 8.2(2)', jednostka: 'mm', wynik: n.min,
    opis: `${n.nazwa} musi zmieścić dwie otuliny, dwa pręty poprzeczne i miejsce na beton albo pręt główny między nimi.`,
    wzor: String.raw`t_{min} = 2 \cdot c + 2 \cdot \phi_w + \max(\phi; d_g + 5; 20)`,
    podstawienie: String.raw`2 \cdot ${tex(c)} + ${tex(n.wklad)} + ${tex(n.srodek)}`,
  });
  return sprawdzenie({
    id: 'gruboscScianek', nazwa: 'Grubość ścianek i półek', grupa: 'konstrukcja', punkt: '4.4.1, 8.2(2)', warunek: 'min', jednostka: 'mm',
    wartosc: n.t, granica: n.min, x: null,
    opis: {
      dobrze: 'Zbrojenie z otulinami mieści się w każdej ściance i półce.',
      zle: `${n.nazwa} ma ${pl(n.t)} mm, a zbrojenie z otulinami potrzebuje ${pl(Math.ceil(n.min))} mm. Pogrub ${n.rada}.`,
    },
  });
};

/** Zamknięte strzemiona półek, które pracują przy skręcaniu, mają ten sam limit rozstawu co strzemiona środnika. */
const rozstawPolek: Warunek = ({ model, skreca }, slad) => {
  const { polki } = model.projekt.zbrojenie;
  if (!polki || !skreca) return null;
  const kandydaci = model.sekcje.flatMap((s) => przekrojZastepczy(model, s).rury
    .filter((r) => r.czesc === 'dol' || r.czesc === 'gora')
    .map((r) => ({ s, r, max: Math.min(r.u / 8, r.b, r.h) })));
  const n = najgorszy(kandydaci, (c) => -c.max);
  if (!n) return null;
  slad?.push({
    symbol: 's_{f,max}', punkt: '9.2.3(3)', jednostka: 'mm', wynik: n.max,
    opis: 'Rysy od skręcania biegną dookoła półki, więc strzemiona muszą stać gęsto względem jej obwodu.',
    wzor: String.raw`s_{f,max} = \min(\frac{u}{8}; b; h)`, podstawienie: String.raw`\min(\frac{${tex(n.r.u)}}{8}; ${tex(n.r.b)}; ${tex(n.r.h)})`,
  });
  return sprawdzenie({
    id: 'rozstawPolek', nazwa: 'Rozstaw strzemion półek', grupa: 'konstrukcja', punkt: '9.2.3(3)', warunek: 'max', jednostka: 'mm',
    wartosc: polki.rozstaw, granica: n.max, x: srodek(n.s),
    opis: {
      dobrze: 'Strzemiona półek stoją dość gęsto, żeby półka pracowała przy skręcaniu.',
      zle: `Zmniejsz rozstaw strzemion półek do najwyżej ${pl(wDol10(n.max))} mm.`,
    },
  });
};

const zakotwieniePrzyPrzegubie: Warunek = ({ model, obwiednia }, slad) => sprawdzKoncePrzyPrzegubach(model, obwiednia, slad);

const WARUNKI = {
  zbrojenieMinimalne, zbrojenieMinimalneUkosnie, zbrojenieMaksymalne, stopienStrzemion, rozstawStrzemion, rozstawRamion, odstepPretow, otulina,
  doprowadzeniePretow, zakotwienieNaPodporze, zakotwieniePrzyPrzegubie, pretyNaObwodzie, gruboscScianek, rozstawPolek,
} satisfies Record<string, Warunek>;

export type IdWarunkuKonstrukcyjnego = keyof typeof WARUNKI;

const kontekst = (model: Model, obwiednia: Obwiednia): Kontekst => ({ model, obwiednia, skreca: czySkreca(obwiednia) });

/** Moment skręcający na poziomie zaokrągleń to brak skręcania. */
export const czySkreca = ({ Tmin, Tmax }: Obwiednia): boolean => Tmax.some((t) => t > 1e-6) || Tmin.some((t) => t < -1e-6);

export function sprawdzeniaKonstrukcyjne(model: Model, obwiednia: Obwiednia): Sprawdzenie[] {
  const k = kontekst(model, obwiednia);
  return Object.values(WARUNKI).flatMap((warunek) => warunek(k) ?? []);
}

export const czyKonstrukcyjny = (id: string): id is IdWarunkuKonstrukcyjnego => Object.hasOwn(WARUNKI, id);

export function sladKonstrukcyjny(model: Model, obwiednia: Obwiednia, id: IdWarunkuKonstrukcyjnego): Krok[] {
  const slad: Krok[] = [];
  WARUNKI[id](kontekst(model, obwiednia), slad);
  return slad;
}
