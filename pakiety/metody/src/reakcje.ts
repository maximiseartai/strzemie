/**
 * Reakcje podpór i równania, z których student je dostaje. W układzie statycznie wyznaczalnym wystarcza równowaga całości i momenty względem
 * przegubów. Równania są dobrane tak, żeby każde dawało od razu jedną reakcję, a gdy się nie da, kilka z nich tworzy układ.
 */
import { bezResztek, najwiekszyModul, skalaSil, osiePodpory, przegubNaKoncu, RUCHY, wypadkoweObciazen, type Dzialanie, type Kawalek, type Rachunek } from '@strzemie/uklady';
import { rozwiaz } from './metodaSil.ts';
import { wOsiachPodpory } from './praca.ts';
import { tex4, texNazwy } from './zapis.ts';

export interface Reakcja {
  wezel: string;
  ruch: 'x' | 'y' | 'wokolZ';
  /** LaTeX: H, V albo M z nazwą podpory. */
  symbol: string;
  /** kN dodatnie w prawo i w górę, kNm zgodnie z zegarem. */
  wartosc: number;
  jednostka: 'kN' | 'kNm';
  /** Kierunek siły na płaszczyźnie, a dla momentu [0, 0]. */
  kierunek: readonly [number, number];
  gdzie: readonly [number, number];
}

export interface RownanieRownowagi {
  /** Lewa strona w skrócie, na przykład suma momentów względem A. */
  suma: string;
  /** Podpory po tej stronie przegubu, której dotyczy równanie. null = cały układ. */
  czesc: string[] | null;
  /** To samo rozpisane na siły i ramiona. Reakcja, którą dało wcześniejsze równanie, stoi już jako liczba. */
  rozpisane: string;
  /** Reakcje, które z tego równania albo z układu zakończonego tym równaniem wychodzą. */
  daje: Reakcja[];
}

const LITERA = { x: 'H', y: 'V', wokolZ: 'M' } as const;
const RUCHY_PLASKIE = ['x', 'y', 'wokolZ'] as const;

export function reakcjePodpor(r: Rachunek): Reakcja[] {
  const { model } = r.wynik;
  const skala = skalaSil(r.wynik, r.stan);
  return model.wezly.flatMap((w, nr): Reakcja[] => {
    if (!w.podpora) return [];
    const osie = osiePodpory(w.podpora);
    return RUCHY_PLASKIE.flatMap((ruch): Reakcja[] => {
      const k = RUCHY.indexOf(ruch);
      if (w.podpora!.wiezy[ruch] === 'wolny' || !model.ruchy[k]) return [];
      const dokladnie = wOsiachPodpory(r.stan.reakcje, nr, k, osie);
      // Pręt prawie nierozciągliwy zostawia przy zerze resztkę, której student nie ma w swoim równaniu.
      const v = bezResztek(dokladnie, skala);
      return [{
        wezel: w.id, ruch, symbol: `${LITERA[ruch]}${osie && ruch !== 'wokolZ' ? "'" : ''}_{${texNazwy(w.id)}}`, wartosc: ruch === 'wokolZ' ? -v || 0 : v, jednostka: ruch === 'wokolZ' ? 'kNm' : 'kN',
        kierunek: ruch === 'wokolZ' ? [0, 0] : osie ? [osie[3 * k]!, osie[3 * k + 1]!] : ruch === 'x' ? [1, 0] : [0, 1], gdzie: [w.x, w.y],
      }];
    });
  });
}

type Punkt = readonly [number, number];
interface Suma { nazwa: string; czesc: Kawalek | null; podpory: string[] | null; co: 'x' | 'y' | Punkt }

/** Moment siły (Fx, Fy) z punktu g względem p, dodatni zgodnie z zegarem. */
const momentSily = (g: Punkt, [Fx, Fy]: Punkt, p: Punkt): number => (g[1] - p[1]) * Fx - (g[0] - p[0]) * Fy;

const wspolczynnik = (q: Reakcja, { co, czesc }: Suma, nr: number): number =>
  (czesc && !czesc.wezly.has(nr) ? 0 : co === 'x' ? q.kierunek[0] : co === 'y' ? q.kierunek[1] : q.ruch === 'wokolZ' ? 1 : momentSily(q.gdzie, q.kierunek, co));

/** Obciążenie w równaniu: liczba, a przy momencie siły także ramię. */
function wyrazObciazenia({ sila: [Fx, Fy], moment, gdzie }: Dzialanie, co: Suma['co']): { wartosc: number; ramie: number | null } {
  if (co === 'x' || co === 'y') return { wartosc: co === 'x' ? Fx : Fy, ramie: null };
  const F = Math.hypot(Fx, Fy);
  // Siła bez pary to siła na ramieniu, a sama para nie ma ramienia.
  return F < 1e-9 ? { wartosc: -moment[2], ramie: null } : { wartosc: F, ramie: momentSily([gdzie[0], gdzie[1]], [Fx, Fy], co) / F };
}

const ZERO = 1e-9;

/** Część konstrukcji, którą trzyma ten koniec pręta: pręt i wszystko za jego drugim końcem. null = konstrukcja wraca do tego węzła inną drogą, więc przecięcie niczego nie oddziela. */
export function odcietaCzesc({ model }: Rachunek['wynik'], pret: number, koniec: 'od' | 'do'): Kawalek | null {
  const p = model.prety[pret]!;
  const wezel = p[koniec];
  const [prety, wezly, kolejka] = [new Set([pret]), new Set<number>(), [koniec === 'od' ? p.do : p.od]];
  while (kolejka.length > 0) {
    const w = kolejka.pop()!;
    if (w === wezel) return null;
    if (wezly.has(w)) continue;
    wezly.add(w);
    for (const q of model.prety) if (!prety.has(q.nr) && (q.od === w || q.do === w)) { prety.add(q.nr); kolejka.push(q.od === w ? q.do : q.od); }
  }
  return { prety, wezly };
}

function mozliweSumy(r: Rachunek): Suma[] {
  const { model } = r.wynik;
  const miejsce = (w: number): Punkt => [model.wezly[w]!.x, model.wezly[w]!.y];
  const podparte = (c: Kawalek) => model.wezly.flatMap((w, i) => (w.podpora && RUCHY_PLASKIE.some((ruch) => w.podpora!.wiezy[ruch] !== 'wolny') && c.wezly.has(i) ? [w.id] : []));
  const moment = (w: number) => String.raw`\sum M_{${texNazwy(model.wezly[w]!.id)}}`;
  const przyPrzegubach = model.prety.flatMap((p): Suma[] => (['od', 'do'] as const).flatMap((k): Suma[] => {
    if (!przegubNaKoncu(p, k)) return [];
    const czesc = odcietaCzesc(r.wynik, p.nr, k);
    if (!czesc) return [];
    const druga: Kawalek = { prety: new Set(model.prety.flatMap((q) => (czesc.prety.has(q.nr) ? [] : [q.nr]))), wezly: new Set(model.wezly.flatMap((_, i) => (czesc.wezly.has(i) ? [] : [i]))) };
    // Za przegubem przy samej podporze nic nie zostaje, więc równanie dotyczy całości.
    return [czesc, druga].filter((c) => c.prety.size > 0 && c.prety.size < model.prety.length).map((c) => ({ nazwa: moment(p[k]), czesc: c, podpory: podparte(c), co: miejsce(p[k]) }));
  }));
  const calosc = model.wezly.flatMap((w, i): Suma[] => (w.podpora ? [{ nazwa: moment(i), czesc: null, podpory: null, co: miejsce(i) }] : []));
  return [...przyPrzegubach, ...calosc, { nazwa: String.raw`\sum X`, czesc: null, podpory: null, co: 'x' }, { nazwa: String.raw`\sum Y`, czesc: null, podpory: null, co: 'y' }];
}

const plaski = ({ wynik: { model } }: Rachunek): boolean => !model.ruchy[2] && !model.ruchy[3] && !model.ruchy[4] && model.laczniki.length === 0;

/** Zapis lewej strony. @param znane reakcje wstawiane już jako liczby */
function rozpisz(r: Rachunek, reakcje: readonly Reakcja[], s: Suma, znane: ReadonlySet<Reakcja>): string {
  const wyrazy = [
    ...reakcje.flatMap((q) => {
      const c = wspolczynnik(q, s, r.wynik.model.numerWezla.get(q.wezel)!);
      if (Math.abs(c) < ZERO || (znane.has(q) && Math.abs(q.wartosc) < 1e-7)) return [];
      const ujemny = c * (znane.has(q) ? Math.sign(q.wartosc) : 1) < 0;
      return [{ ujemny, tekst: `${znane.has(q) ? tex4(Math.abs(q.wartosc)) : q.symbol}${Math.abs(Math.abs(c) - 1) < ZERO ? '' : String.raw` \cdot ${tex4(Math.abs(c))}`}` }];
    }),
    ...wypadkoweObciazen(r, s.czesc ?? undefined).flatMap((d) => {
      const { wartosc, ramie } = wyrazObciazenia(d, s.co);
      const v = wartosc * (ramie ?? 1);
      return Math.abs(v) < 1e-7 ? [] : [{ ujemny: v < 0, tekst: `${tex4(Math.abs(wartosc))}${ramie === null ? '' : String.raw` \cdot ${tex4(Math.abs(ramie))}`}` }];
    }),
  ];
  return wyrazy.length === 0 ? '0' : wyrazy.map(({ ujemny, tekst }, i) => `${ujemny ? (i === 0 ? '-' : ' - ') : i === 0 ? '' : ' + '}${tekst}`).join('');
}

/**
 * Równania w kolejności, w której się je rozwiązuje. null = sama równowaga nie wystarcza albo układ jest na te równania za bardzo złożony.
 * Program nie bierze reakcji stąd, tylko ze swojego rachunku, więc równania, które dałyby co innego, też oddają null.
 */
export function rownaniaReakcji(r: Rachunek): RownanieRownowagi[] | null {
  const { model } = r.wynik;
  if (!plaski(r) || r.wynik.wyznaczalnosc.stopien > 0) return null;
  const reakcje = reakcjePodpor(r);
  const sumy = mozliweSumy(r).map((s) => ({ s, w: reakcje.map((q) => wspolczynnik(q, s, model.numerWezla.get(q.wezel)!)) }));
  const baza: number[][] = [];
  const niezalezne = (w: readonly number[]): number[] | null => {
    const v = baza.reduce((u, b) => { const c = u.reduce((t, q, i) => t + q * b[i]!, 0); return u.map((q, i) => q - c * b[i]!); }, [...w]);
    const d = Math.hypot(...v);
    return d > 1e-7 * Math.max(Math.hypot(...w), 1) ? v.map((q) => q / d) : null;
  };
  const wynik: RownanieRownowagi[] = [];
  const znane = new Set<Reakcja>();
  let czekaja: { w: number[]; s: Suma }[] = [];
  while (znane.size < reakcje.length) {
    const nowych = (w: readonly number[]) => reakcje.filter((q, i) => !znane.has(q) && Math.abs(w[i]!) > ZERO && !czekaja.some((c) => Math.abs(c.w[i]!) > ZERO)).length;
    // Najpierw równanie, które wnosi najmniej nowych niewiadomych.
    const naj = sumy.filter((q) => niezalezne(q.w)).reduce<(typeof sumy)[number] | null>((a, b) => (!a || nowych(b.w) < nowych(a.w) ? b : a), null);
    if (!naj) return null;
    baza.push(niezalezne(naj.w)!);
    czekaja.push(naj);
    const niewiadome = reakcje.filter((q, i) => !znane.has(q) && czekaja.some((c) => Math.abs(c.w[i]!) > ZERO));
    const gotowe = niewiadome.length === czekaja.length;
    const rozpisane = rozpisz(r, reakcje, naj.s, znane);
    if (gotowe) {
      const prawe = czekaja.map(({ w, s }) => -wypadkoweObciazen(r, s.czesc ?? undefined).reduce((t, d) => { const q = wyrazObciazenia(d, s.co); return t + q.wartosc * (q.ramie ?? 1); }, 0) - reakcje.reduce((t, q, i) => t + (znane.has(q) ? w[i]! * q.wartosc : 0), 0));
      const X = rozwiaz(czekaja.map(({ w }) => niewiadome.map((q) => w[reakcje.indexOf(q)]!)), prawe);
      const skala = Math.max(1, ...reakcje.map((q) => Math.abs(q.wartosc)));
      if (niewiadome.some((q, i) => Math.abs(q.wartosc - X[i]!) > 1e-5 * skala)) return null;
      niewiadome.forEach((q) => znane.add(q));
      czekaja = [];
    }
    wynik.push({ suma: naj.s.nazwa, czesc: naj.s.podpory, rozpisane, daje: gotowe ? niewiadome : [] });
  }
  return wynik;
}

/** Równania z samych liczb, których lewa strona musi dać zero. W układzie wyznaczalnym to momenty względem punktu, którego jeszcze nie użyto. */
export function sprawdzenieReakcji(r: Rachunek): { suma: string; rozpisane: string; wynik: number }[] {
  const { model } = r.wynik;
  if (!plaski(r)) return [];
  const reakcje = reakcjePodpor(r);
  const swobodny = Math.max(model.wezly.findLastIndex((w) => !w.podpora), 0);
  const moment: Suma = { nazwa: String.raw`\sum M_{${texNazwy(model.wezly[swobodny]!.id)}}`, czesc: null, podpory: null, co: [model.wezly[swobodny]!.x, model.wezly[swobodny]!.y] };
  const sumy: Suma[] = r.wynik.wyznaczalnosc.stopien > 0 ? [{ nazwa: String.raw`\sum X`, czesc: null, podpory: null, co: 'x' }, { nazwa: String.raw`\sum Y`, czesc: null, podpory: null, co: 'y' }, moment] : [moment];
  return sumy.map((s) => {
    const skladniki = [
      ...reakcje.map((q) => q.wartosc * wspolczynnik(q, s, model.numerWezla.get(q.wezel)!)), ...wypadkoweObciazen(r).map((d) => { const q = wyrazObciazenia(d, s.co); return q.wartosc * (q.ramie ?? 1); }),
    ];
    const suma = skladniki.reduce((a, b) => a + b, 0);
    return { suma: s.nazwa, rozpisane: rozpisz(r, reakcje, s, new Set(reakcje)), wynik: bezResztek(suma, najwiekszyModul(skladniki)) };
  });
}

