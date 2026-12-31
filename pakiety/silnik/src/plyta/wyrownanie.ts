import type { Model } from '../model.ts';
import { oparcieWModelu } from '../oparcie.ts';
import { oparta } from '../podpory.ts';
import { fcd, fyd, nieDotyczy, pl, polePretow, sprawdzenie, tex } from '../sgn/wspolne.ts';
import { wyborSzkodliwych } from '../statyka/kombinacje.ts';
import type { Krok, Obwiednia, Sprawdzenie } from '../wyniki.ts';
import { zKropka } from '../zapis.ts';

const SKRAJNE = 11;
const POSREDNIE = 16;
const CZESC_ZMIENNEGO = 4;
const ROZNICA_PRZESEL = 1.2;
const CIAGLIWOSC_B = 0.05;
const NAJWYZSZA_STREFA = { zwyklyBeton: 0.25, mocnyBeton: 0.15, mocnyOd: 50 } as const;
const STOSUNEK_MOMENTOW = 2;
export const DUZE_WYROWNANIE = 0.15;

interface PrzesloWSwietle {
  nr: number;
  od: number;
  do: number;
  l: number;
  dzielnik: typeof SKRAJNE | typeof POSREDNIE;
  M: number;
  xM: number;
  Mmin: number | null;
}
interface PodporaPosrednia {
  id: string;
  x: number;
  od: number;
  do: number;
  l: number;
  dzielnik: typeof SKRAJNE | typeof POSREDNIE;
  M: number;
}
export interface MomentyWyrownane {
  g: number;
  q: number;
  p: number;
  zastepcze: number;
  przesla: PrzesloWSwietle[];
  podpory: PodporaPosrednia[];
}

function rownomierne({ projekt: { obciazenia, ciezarWlasny, belka: { dlugosc: L }, materialy: { ciezar } }, geometria: { A } }: Model): { dzialanie: 'G' | (typeof obciazenia)[number]['dzialanie']; q: number }[] | null {
  const wlasny = ciezarWlasny ? [{ dzialanie: 'G' as const, q: A * 1e-6 * ciezar }] : [];
  const reszta = obciazenia.flatMap((o) => (o.rodzaj === 'liniowe' && o.q1 === o.q2 && o.q1 >= 0 && o.x1 <= 1e-6 && o.x2 >= L - 1e-6 && !o.kat && !o.pochylenie ? [{ dzialanie: o.dzialanie, q: o.q1 }] : []));
  return reszta.length === obciazenia.length ? [...wlasny, ...reszta] : null;
}

function ulozone({ projekt: { belka } }: Model) {
  return [...belka.podpory].sort((a, b) => a.x - b.x);
}

export function momentyWyrownane(model: Model): MomentyWyrownane | null {
  const obciazenia = rownomierne(model);
  const podpory = ulozone(model);
  if (!obciazenia || podpory.length < 3) return null;
  const mnozniki = wyborSzkodliwych(obciazenia.map((o) => o.dzialanie), model.projekt.parametry)(obciazenia.map((o) => o.q));
  const suma = (stale: boolean) => obciazenia.reduce((s, o, i) => s + ((o.dzialanie === 'G') === stale ? mnozniki[i]! * o.q : 0), 0);
  const [g, q] = [suma(true), suma(false)];
  const [p, zastepcze] = [g + q, g + q / CZESC_ZMIENNEGO];
  const ostatnie = podpory.length - 2;
  const wSwietle = podpory.slice(1).map((prawa, i) => {
    const lewa = podpory[i]!;
    const [od, dokad] = [oparcieWModelu(model, lewa).lico_m[1], oparcieWModelu(model, prawa).lico_m[-1]];
    return { nr: i + 1, od, do: dokad, l: dokad - od, skrajne: i === 0 || i === ostatnie };
  });
  const posrednie = podpory.slice(1, -1).map((s, i): PodporaPosrednia => {
    const l = Math.max(wSwietle[i]!.l, wSwietle[i + 1]!.l);
    const dzielnik = i === 0 || i === podpory.length - 3 ? SKRAJNE : POSREDNIE;
    const { lico_m } = oparcieWModelu(model, s);
    return { id: s.id, x: s.x, od: lico_m[-1], do: lico_m[1], l, dzielnik, M: (p * l ** 2) / dzielnik };
  });
  const przesla = wSwietle.map(({ skrajne, ...s }, i): PrzesloWSwietle => {
    const dzielnik = skrajne ? SKRAJNE : POSREDNIE;
    const M = (p * s.l ** 2) / dzielnik;
    const doSzczytu = Math.sqrt((2 * M) / Math.max(p, 1e-12));
    const [zLewej, zPrawej] = [posrednie[i - 1]?.M ?? 0, posrednie[i]?.M ?? 0];
    return { ...s, dzielnik, M, xM: i === 0 ? s.od + doSzczytu : i === ostatnie ? s.do - doSzczytu : (s.od + s.do) / 2, Mmin: skrajne ? null : (zastepcze * s.l ** 2) / 8 - (zLewej + zPrawej) / 2 };
  });
  return { g, q, p, zastepcze, przesla, podpory: posrednie };
}

export function zWyrownaniem(model: Model, sprezysta: Obwiednia): Obwiednia {
  const w = momentyWyrownane(model);
  if (!w) return sprezysta;
  const [Mmin, Mmax] = [new Float64Array(model.x.length), new Float64Array(model.x.length)];
  const podpora = (x: number) => w.podpory.find((s) => x >= s.od - 1e-9 && x <= s.do + 1e-9);
  const pelne = (s: PrzesloWSwietle, x: number) => s.M - (w.p * (x - s.xM) ** 2) / 2;
  model.x.forEach((x, i) => {
    const nad = podpora(x);
    if (nad) {
      const k = w.podpory.indexOf(nad);
      Mmin[i] = -nad.M;
      Mmax[i] = Math.max(-nad.M, pelne(w.przesla[k]!, nad.od), pelne(w.przesla[k + 1]!, nad.do));
      return;
    }
    const s = w.przesla.find((q) => x > q.od && x < q.do);
    if (!s) return;
    const k = s.nr - 1;
    const [t, lewa, prawa] = [x - s.od, w.podpory[k - 1]?.M ?? 0, w.podpory[k]?.M ?? 0];
    Mmax[i] = pelne(s, x);
    Mmin[i] = Math.min(Mmax[i]!, (w.zastepcze * t * (s.l - t)) / 2 - lewa - ((prawa - lewa) * t) / s.l);
  });
  const { nadPodporami: _, ...reszta } = sprezysta;
  return { ...reszta, Mmin, Mmax };
}

interface WarunekMetody {
  wartosc: number;
  granica: number;
  punkt: string;
  zle: string;
}

const spelniony = (w: WarunekMetody): boolean => w.wartosc <= w.granica * (1 + 1e-9);
const takNie = (tak: boolean): Pick<WarunekMetody, 'wartosc' | 'granica'> => ({ wartosc: tak ? 0 : 1, granica: 0 });

export function warunkiMetody(model: Model): WarunekMetody[] {
  const { projekt: { belka }, stal, beton } = model;
  const podpory = ulozone(model);
  const bezWspornikow = [podpory[0], podpory.at(-1)].every((s) => s && oparcieWModelu(model, s).belkaBiegnieTylkoW !== null);
  const zPrzeslami = podpory.length >= 3 && bezWspornikow && !belka.przeguby?.length;
  const w = momentyWyrownane(model);
  const wstepne: WarunekMetody[] = [
    { ...takNie(zPrzeslami), punkt: '', zle: 'Wzory są dla płyty ciągłej: co najmniej dwa przęsła, bez wsporników i przegubów.' },
    { ...takNie(w !== null || !zPrzeslami), punkt: '', zle: 'Wzory są dla obciążenia równego na całej długości, działającego w dół.' },
    { ...takNie(podpory.slice(1, -1).every((s) => s.zespolona === true) && podpory.slice(0, 1).concat(podpory.slice(-1)).every(oparta)), punkt: '', zle: 'Wzory są dla płyty zespolonej z żebrami, a na końcach swobodnie opartej.' },
    { ...takNie(stal.epsUk >= CIAGLIWOSC_B), punkt: '5.6.2(2)', zle: `Stal ${stal.gatunek} ma małą ciągliwość. Potrzebna jest klasa B albo C, żeby przekrój nad podporą zdążył się obrócić.` },
  ];
  if (!w || !wstepne.every(spelniony)) return wstepne;
  const dlugosci = w.przesla.map((s) => s.l);
  const stosunki = w.podpory.flatMap((s, i) => [w.przesla[i]!, w.przesla[i + 1]!].map((q) => Math.max(s.M / q.M, q.M / s.M)));
  const najwyzsza = beton.fck <= NAJWYZSZA_STREFA.mocnyOd ? NAJWYZSZA_STREFA.zwyklyBeton : NAJWYZSZA_STREFA.mocnyBeton;
  return [
    ...wstepne,
    { wartosc: Math.max(...dlugosci) / Math.min(...dlugosci), granica: ROZNICA_PRZESEL, punkt: '', zle: `Przęsła w świetle różnią się o ${pl((Math.max(...dlugosci) / Math.min(...dlugosci) - 1) * 100)}%, a wzory są dla różnicy do 20%.` },
    { wartosc: najwyzszaStrefa(model), granica: najwyzsza, punkt: '5.6.2(2)', zle: `Strefa ściskana zajmuje ${pl(najwyzszaStrefa(model), 2)} wysokości użytecznej, a może najwyżej ${pl(najwyzsza, 2)}. Daj mniej prętów albo grubszą płytę.` },
    { wartosc: Math.max(...stosunki), granica: STOSUNEK_MOMENTOW, punkt: '5.6.2(2)', zle: `Moment nad podporą i w przęśle obok różnią się ${pl(Math.max(...stosunki), 2)} raza, a mogą najwyżej 2.` },
  ];
}

function najwyzszaStrefa(model: Model): number {
  const { beton, projekt, geometria: { h } } = model;
  return Math.max(...model.sekcje.flatMap((s) => (['dol', 'gora'] as const).map((strona) => {
    const srednica = projekt.zbrojenie.prety.find((g) => g.polozenie === strona)?.srednica ?? 0;
    const d = h - projekt.zbrojenie.otulina - srednica / 2;
    return (polePretow(model, s, strona) * fyd(model)) / (beton.eta * fcd(model) * 1000 * beton.lambda * d);
  })));
}

export const metodaDozwolona = (model: Model): boolean => warunkiMetody(model).every(spelniony);

const OPIS = { id: 'plyta-wyrownanie', nazwa: 'Wyrównanie momentów', grupa: 'konstrukcja', punkt: '5.6.2(2)', warunek: 'max', jednostka: '' } as const;

export function sprawdzMetode(model: Model, slad?: Krok[]): Sprawdzenie {
  const warunki = warunkiMetody(model);
  const wykorzystanie = (w: WarunekMetody) => (w.granica === 0 ? (w.wartosc > 0 ? Infinity : 0) : w.wartosc / w.granica);
  const naj = warunki.find((q) => !spelniony(q)) ?? warunki.reduce((a, b) => (wykorzystanie(b) > wykorzystanie(a) ? b : a));
  const w = momentyWyrownane(model);
  if (slad && w && warunki.every(spelniony)) zapiszSlad(w, slad);
  if (!w && spelniony(naj)) return nieDotyczy({ ...OPIS, opis: 'Płyta nie jest zginana.' });
  return sprawdzenie({
    ...OPIS, wartosc: naj.wartosc, granica: naj.granica, x: null,
    opis: { dobrze: 'Płyta spełnia warunki, przy których momenty wolno wyrównać bez liczenia obrotu przekroju.', zle: `${naj.zle} Program policzył więc momenty sprężyście.` },
  });
}

function zapiszSlad({ g, q, p, zastepcze, przesla, podpory }: MomentyWyrownane, slad: Krok[]): void {
  slad.push({
    symbol: 'p', punkt: 'EN 1990, 6.4.3.2', jednostka: 'kN/m²', wynik: p, opis: 'Całe obciążenie obliczeniowe: stałe i zmienne.', wzor: 'p = g + q', podstawienie: String.raw`${tex(g, 2)} + ${tex(q, 2)}`,
  });
  const byly = new Set<string>();
  const nowe = (klucz: string) => !byly.has(klucz) && byly.add(klucz) !== undefined;
  for (const s of przesla) {
    if (!nowe(`p${s.dzielnik}|${zKropka(s.l, 4)}`)) continue;
    slad.push({
      symbol: `M_{${s.nr}}`, punkt: '5.6.1', jednostka: 'kNm/m', wynik: s.M, opis: `Moment w ${s.dzielnik === SKRAJNE ? 'skrajnym' : 'pośrednim'} przęśle ${s.nr}. Rozpiętość jest w świetle żeber, bo przegub plastyczny powstaje w licu.`,
      wzor: String.raw`M = \frac{p \cdot l_n^2}{${s.dzielnik}}`, podstawienie: String.raw`\frac{${tex(p, 2)} \cdot ${tex(s.l, 3)}^2}{${s.dzielnik}}`,
    });
  }
  for (const s of podpory) {
    if (!nowe(`s${s.dzielnik}|${zKropka(s.l, 4)}`)) continue;
    slad.push({
      symbol: `M_{${s.id}}`, punkt: '5.6.1', jednostka: 'kNm/m', wynik: -s.M, opis: `Moment nad ${s.dzielnik === SKRAJNE ? 'pierwszą podporą od końca' : 'dalszą podporą'}, z dłuższego z sąsiednich przęseł.`,
      wzor: String.raw`M = -\frac{p \cdot l_n^2}{${s.dzielnik}}`, podstawienie: String.raw`-\frac{${tex(p, 2)} \cdot ${tex(s.l, 3)}^2}{${s.dzielnik}}`,
    });
  }
  const posrednie = przesla.filter((s) => s.Mmin !== null);
  if (posrednie.length === 0) return;
  slad.push({
    symbol: "p'", punkt: 'zasada z zajęć', jednostka: 'kN/m²', wynik: zastepcze, opis: 'Obciążenie zastępcze przęsła, którego nikt nie obciąża, gdy sąsiednie są pełne. Żebra opierają się obrotowi, więc nie bierze się samego ciężaru, tylko dodaje jedną czwartą zmiennego.',
    wzor: String.raw`p' = g + \frac{q}{4}`, podstawienie: String.raw`${tex(g, 2)} + \frac{${tex(q, 2)}}{4}`,
  });
  for (const s of posrednie) {
    const [lewa, prawa] = [podpory[s.nr - 2]!, podpory[s.nr - 1]!];
    if (!nowe(`m${zKropka(s.l, 4)}|${[lewa.M, prawa.M].sort((a, b) => a - b).map((v) => zKropka(v, 4)).join('|')}`)) continue;
    slad.push({
      symbol: `M_{${s.nr},min}`, punkt: 'zasada z zajęć', jednostka: 'kNm/m', wynik: s.Mmin!, opis: s.Mmin! < 0 ? `Najmniejszy moment w środku przęsła ${s.nr}. Jest ujemny, więc rozciąga górę i potrzebne są tam pręty górne.` : `Najmniejszy moment w środku przęsła ${s.nr}. Jest dodatni, więc góra nie jest rozciągana.`,
      wzor: String.raw`M_{min} = \frac{p' \cdot l_n^2}{8} - \frac{|M_l| + |M_p|}{2}`, podstawienie: String.raw`\frac{${tex(zastepcze, 2)} \cdot ${tex(s.l, 3)}^2}{8} - \frac{${tex(lewa.M, 2)} + ${tex(prawa.M, 2)}}{2}`,
    });
  }
}
