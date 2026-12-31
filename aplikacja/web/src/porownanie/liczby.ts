/** Liczby dwóch belek obok siebie i jedno zdanie, które z nich wynika. Nośności i naprężenia liczy silnik, tu tylko je zestawiamy. */
import { miejscaStrzemion, poleKola, porownajPrzekroje, rozstawione, strzemionaSrodnikow, type LiczbyPorownania, type Model, type Projekt, type WynikAnalizy } from '@strzemie/silnik';
import { zapis, type Wielkosc } from '../format.ts';
import { wymagane } from '@strzemie/silnik/krotki';

/** Gęstość stali, kg/m³. */
const GESTOSC = 7850;

export interface Policzona {
  wynik: WynikAnalizy;
  /** null, gdy belki nie da się policzyć. */
  liczby: Liczby | null;
}

/** Do liczb z silnika dochodzi zużycie materiału na całą belkę. */
export interface Liczby extends LiczbyPorownania {
  /** m³. */
  beton: number;
  /** kg. */
  stal: number;
}

const pamiec = new WeakMap<Projekt, Policzona>();

export function policz(projekt: Projekt): Policzona {
  let p = pamiec.get(projekt);
  if (!p) {
    // Porównanie belki z jej własnym przekrojem daje jej liczby. Dzięki temu dwie dowolne belki mierzy ta sama miara co dwa kształty.
    const { wynik, liczby } = wymagane(porownajPrzekroje(projekt, [projekt.przekroj])[0], 'porównanie przekrojów');
    p = { wynik, liczby: wynik.ok && liczby ? { ...liczby, beton: (liczby.A / 1e6) * projekt.belka.dlugosc, stal: masaStali(wynik.model) } : null };
    pamiec.set(projekt, p);
  }
  return p;
}

/** Pręty podłużne i strzemiona środników, kg. Bez zakładów, a z hakami strzemion po 10 średnic. */
export function masaStali(model: Model): number {
  const { projekt: { zbrojenie, belka }, geometria, prety } = model;
  const mm3 = (srednica: number, dlugosc: number) => poleKola(srednica) * dlugosc;
  let objetosc = 0;
  zbrojenie.prety.forEach((g, i) => { objetosc += wymagane(prety[i], 'pręt').length * mm3(g.srednica, (g.doX - g.odX) * 1000); });
  for (const s of miejscaStrzemion(model)) {
    const naroza = strzemionaSrodnikow(geometria, zbrojenie.otulina + s.srednica / 2);
    const jedno = naroza.reduce((suma, petla) => {
      const obwod = petla.reduce((o, q, i) => o + Math.hypot(q.y - wymagane(petla[(i + 1) % 4], 'pętla').y, q.z - wymagane(petla[(i + 1) % 4], 'pętla').z), 0);
      return suma + obwod + (s.ramiona - 2) * (wymagane(petla[1], 'pętla').y - wymagane(petla[0], 'pętla').y) + 20 * s.srednica;
    }, 0);
    objetosc += s.x.length * mm3(s.srednica, jedno);
  }
  const { polki } = zbrojenie;
  if (polki) {
    for (const { b, grubosc } of geometria.polki) {
      const [szer, wys] = [b - 2 * zbrojenie.otulina - polki.srednica, grubosc - 2 * zbrojenie.otulina - polki.srednica];
      objetosc += rozstawione(0, belka.dlugosc, polki.rozstaw).length * mm3(polki.srednica, polki.zamkniete ? 2 * (szer + Math.max(wys, 0)) + 20 * polki.srednica : szer);
    }
  }
  return (objetosc / 1e9) * GESTOSC;
}

/** Różnica względem pierwszej belki, %. null, gdy nie ma do czego porównać. */
export function roznica(a: number, b: number): number | null {
  if (a === b) return 0;
  const r = (b / a - 1) * 100;
  return Number.isFinite(r) ? r : null;
}

/** Różnica z dopisanym plusem. Poniżej pół procenta liczby są w praktyce te same. */
export function zapisRoznicy(r: number | null): string {
  if (r === null) return '–';
  if (Math.abs(r) < 0.5) return 'tyle samo';
  return `${r > 0 ? '+' : ''}${zapis(r, 0)}%`;
}

type Klucz = 'MRd' | 'VRd' | 'TRd' | 'ugiecie' | 'beton' | 'stal';

export interface WierszPorownania {
  klucz: Klucz;
  nazwa: string;
  symbol: readonly [string, string] | null;
  wielkosc: Wielkosc | null;
  jednostka: string;
  miejsca: number;
  /** Czy większa wartość jest lepsza. */
  wiecejLepiej: boolean;
  /** Orzeczenie wniosku przy wartości mniejszej i większej, ze słowem „trochę” albo „dużo” w środku. */
  mniej: (o: string) => string;
  wiecej: (o: string) => string;
}

export const WIERSZE: readonly WierszPorownania[] = [
  {
    klucz: 'MRd', nazwa: 'Zginanie', symbol: ['M', 'Rd'], wielkosc: 'moment', jednostka: 'kNm', miejsca: 1, wiecejLepiej: true,
    mniej: (o) => `przeniesie ${o} mniejszy moment`, wiecej: (o) => `przeniesie ${o} większy moment`,
  },
  {
    klucz: 'VRd', nazwa: 'Ścinanie', symbol: ['V', 'Rd'], wielkosc: 'sila', jednostka: 'kN', miejsca: 1, wiecejLepiej: true,
    mniej: (o) => `wytrzyma ${o} mniejsze ścinanie`, wiecej: (o) => `wytrzyma ${o} większe ścinanie`,
  },
  {
    klucz: 'TRd', nazwa: 'Skręcanie', symbol: ['T', 'Rd'], wielkosc: 'moment', jednostka: 'kNm', miejsca: 1, wiecejLepiej: true,
    mniej: (o) => `wytrzyma ${o} mniejsze skręcanie`, wiecej: (o) => `wytrzyma ${o} większe skręcanie`,
  },
  {
    klucz: 'ugiecie', nazwa: 'Ugięcie po latach', symbol: null, wielkosc: 'ugiecie', jednostka: 'mm', miejsca: 1, wiecejLepiej: false,
    mniej: (o) => `ugnie się ${o} mniej`, wiecej: (o) => `ugnie się ${o} bardziej`,
  },
  {
    klucz: 'beton', nazwa: 'Beton', symbol: null, wielkosc: null, jednostka: 'm³', miejsca: 2, wiecejLepiej: false,
    mniej: (o) => `zużyje ${o} mniej betonu`, wiecej: (o) => `zużyje ${o} więcej betonu`,
  },
  {
    klucz: 'stal', nazwa: 'Stal', symbol: null, wielkosc: null, jednostka: 'kg', miejsca: 0, wiecejLepiej: false,
    mniej: (o) => `zużyje ${o} mniej stali`, wiecej: (o) => `zużyje ${o} więcej stali`,
  },
];

/** Dokładny procent stoi w tabeli pod zdaniem, więc zdanie mówi tylko, czy to dużo. */
function jakBardzo(a: number, b: number): string {
  const razy = Math.max(a, b) / Math.min(a, b);
  return razy >= 2 ? 'ponad dwa razy' : razy >= 1.4 ? 'dużo' : razy >= 1.1 ? 'wyraźnie' : 'trochę';
}

/** Mniejszej różnicy nie warto nazywać zaletą ani wadą, %. */
const WARTA_SLOWA = 3;

/**
 * Jedno zdanie: najpierw to, czy belka w ogóle wytrzyma, a gdy obie wytrzymają, największa zaleta i największa wada.
 * Skręcanie liczy się tylko wtedy, gdy coś belkę skręca.
 */
export function wniosek(a: Liczby, b: Liczby, podmiotA: string, podmiotB: string, skrecana: boolean): string {
  const [wytrzymaA, wytrzymaB] = [a.wytezenie <= 1, b.wytezenie <= 1];
  if (wytrzymaA !== wytrzymaB) return wytrzymaB ? `${podmiotB} wytrzyma to obciążenie, a ${zMalej(podmiotA)} nie.` : `${podmiotB} nie wytrzyma tego obciążenia, a ${zMalej(podmiotA)} tak.`;
  const roznice = WIERSZE.filter((w) => w.klucz !== 'TRd' || skrecana).flatMap((w) => {
    const r = roznica(a[w.klucz], b[w.klucz]);
    if (r === null || Math.abs(r) < WARTA_SLOWA) return [];
    return [{ r: Math.abs(r), dobrze: r > 0 === w.wiecejLepiej, slowa: (r > 0 ? w.wiecej : w.mniej)(jakBardzo(a[w.klucz], b[w.klucz])) }];
  }).sort((p, q) => q.r - p.r);
  const zalety = roznice.filter((q) => q.dobrze);
  const wady = roznice.filter((q) => !q.dobrze);
  const obie = wytrzymaA ? '' : ' Żadna z tych belek nie wytrzyma obciążenia.';
  if (roznice.length === 0) return `${podmiotB} zachowa się prawie tak samo.${obie}`;
  if (zalety.length > 0 && wady.length > 0) return `${podmiotB} ${wymagane(zalety[0], 'zaleta').slowa}, ale ${wymagane(wady[0], 'wada').slowa}.${obie}`;
  return `${podmiotB} ${roznice.slice(0, 2).map((q) => q.slowa).join(' i ')}.${obie}`;
}

const zMalej = (t: string): string => t.charAt(0).toLocaleLowerCase('pl') + t.slice(1);
