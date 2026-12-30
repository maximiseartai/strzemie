/** Belki z laboratoriów: wyniki z `laboratorium/wyniki.json` połączone z wymiarami z `research/dane/badania.json`. */
import { readFileSync } from 'node:fs';
import { nosnoscProby, zbudujModel } from '@strzemie/silnik';
import { projektBelki } from '../../aplikacja/web/src/sprawdzenie/projekt.ts';
import type { BelkaZbadana, Cechy, DaneSprawdzenia, GrupaBelek, IdGrupy, OpisBelki, Pomylka, Rozrzut } from '../../aplikacja/web/src/sprawdzenie/typy.ts';
import { belkaSkrecana, belkaZginana, kruszywo, wczytajBadania, wysokosc, type Badanie } from '../laboratorium/belki.ts';
import { najblizszaStal, najblizszyBeton } from './materialy.ts';
import { policzPowody, zaokraglij } from './temat.ts';

interface Wynik {
  id: string; seria: string; belka: string | null; autor: string | null; rok: number | null; zbior: string; grupa: IdGrupy; wielkosc: 'V' | 'M' | 'T';
  zmierzone: number; norma: number; model: number;
  postacZmierzona: string | null; postacModel: string;
  ugiecie: { zmierzone: number; model: number } | null;
}
interface Plik {
  zbiory: DaneSprawdzenia['laboratoria']['zbiory'];
  podsumowanie: { grupa: IdGrupy; nazwa: string; rola: 'sprawdzenie' | 'wyborModelu' }[];
  belki: Wynik[];
}

/** Zbiory zapisują autorów każdy po swojemu, a część dopisuje rok, który i tak stoi obok. */
const autorzy = (autor: string | null): string | null => autor && autor
  .replace(/\(\d{4}\)/, '').replace(/;|&| and /g, ',').replace(/\s*,\s*/g, ', ').replace(/[\s,.]+$/, '').replace(/ et all?$/, ' et al.');

const bezZer = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null)) as T;

function cechy(w: Badanie): Cechy {
  const { b, h, d, As, Asw, s, schemat: { a_mm: a } } = w;
  // Przy samym skręcaniu źródło podaje wszystkie pręty podłużne razem i nie podaje wysokości użytecznej.
  const pole = w.grupa === 'skrecanie' ? b * h! : b * d!;
  return bezZer({
    b, h: h ?? undefined, d: d ?? undefined, fc: w.fc_walec, ro: zaokraglij((100 * As) / pole), ad: a && d ? zaokraglij(a / d) : undefined,
    row: Asw && s ? zaokraglij((100 * Asw) / (b * s)) : 0,
  } as Cechy);
}

/** Program zna klasy, nie pomiary, więc belkę otwieramy tylko wtedy, gdy z najbliższych klas niszczy się prawie przy tej samej sile. */
const NAJWYZEJ = 0.05;

function doOtwarcia(w: Badanie, przewidziana: number, zmierzona: number): OpisBelki | null {
  const { d, schemat: { a_mm, L_mm } } = w;
  if (!d || !a_mm || !L_mm || w.Vu === null) return null;
  const [a, L] = [a_mm / 1000, L_mm / 1000];
  const h = wysokosc(w);
  const opis: OpisBelki = {
    L, b: w.b, h, dol: { As: w.As, a: h - d }, ...(w.As2 !== null && w.d2 !== null ? { gora: { As: w.As2 } } : {}),
    ...(w.Asw && w.s ? { strzemiona: { Asw: w.Asw, s: w.s } } : {}),
    beton: najblizszyBeton(w.fc_walec), stal: najblizszaStal(w.fy), ...(w.fyw ? { stalStrzemion: najblizszaStal(w.fyw) } : {}),
    sily: Math.abs(L - 2 * a) < 0.01 * L ? [{ x: L / 2, P: zaokraglij(2 * w.Vu) }] : [{ x: a, P: zaokraglij(w.Vu) }, { x: zaokraglij(L - a, 6), P: zaokraglij(w.Vu) }],
  };
  const projekt = projektBelki(opis, w.id);
  if (!projekt) return null;
  const proba = nosnoscProby(zbudujModel({ ...projekt, materialy: { ...projekt.materialy, kruszywo: kruszywo(w) } }), { materialy: 'srednie' });
  return proba.ok && Math.abs((proba.mnoznik * zmierzona) / przewidziana - 1) <= NAJWYZEJ ? opis : null;
}

const kwantyl = (rosnaco: readonly number[], p: number): number => {
  const m = p * (rosnaco.length - 1);
  const i = Math.floor(m);
  return rosnaco[i]! + (m - i) * ((rosnaco[i + 1] ?? rosnaco[i]!) - rosnaco[i]!);
};

function rozrzut(roznice: readonly number[]): Rozrzut {
  const r = [...roznice].sort((a, b) => a - b);
  return { srednia: zaokraglij(r.reduce((s, v) => s + v, 0) / r.length), od: zaokraglij(kwantyl(r, 0.05)), do: zaokraglij(kwantyl(r, 0.95)) };
}

/** Największa zaokrąglona dokładność, w której mieści się podana część belek: w górę do pełnych 5%. */
function dokladnosc(roznice: readonly number[], naDziesiec: number): number {
  const r = roznice.map(Math.abs).sort((a, b) => a - b);
  return Math.ceil(r[Math.ceil((naDziesiec / 10) * r.length) - 1]! * 20) / 20;
}

/** Cały zestaw liczy `licz.ts` przez kilka sekund, więc tutaj powtarzamy co dwudziestą belkę. */
function sprawdzWyniki(wyniki: readonly Wynik[], badania: ReadonlyMap<string, Badanie>): void {
  for (const w of wyniki.filter((q, i) => i % 20 === 0 && q.grupa !== 'skrecanieZlozone')) {
    const badanie = badania.get(w.id)!;
    const proba = nosnoscProby(badanie.grupa === 'skrecanie' ? belkaSkrecana(badanie) : belkaZginana(badanie), { materialy: 'srednie' });
    if (!proba.ok || Math.abs((proba.mnoznik * w.zmierzone) / w.model - 1) > 0.001) {
      throw new Error(`Belka ${w.id} liczy się dziś inaczej niż w laboratorium/wyniki.json. Uruchom: npx tsx weryfikacja/ekran/zbierz.ts`);
    }
  }
}

/** Początek powodu z danych i to samo zwykłymi słowami. */
const POWODY: readonly (readonly [string, string])[] = [
  ['Vu*a >= MR', 'mogło je zniszczyć zginanie, a nie ścinanie'],
  ['Mu większe o ponad 5%', 'zmierzony moment jest większy niż przy zerwaniu prętów, więc dane są sprzeczne'],
  ['a/d < 2,5', 'siła stała za blisko podpory, wzór normy tego nie obejmuje'],
  ['rozpiętość przyjęta z rysunku', 'rozpiętość odczytano z rysunku, więc moment jest niepewny'],
  ['Al = ', 'źródło podaje sprzeczne pola prętów'],
  ['Awaria siłownika', 'zepsuł się siłownik, więc nie wiadomo, ile by uniosła'],
];

function powodPominiecia({ id, powod_poza_statystyka: powod }: Badanie): string {
  const opis = POWODY.find(([poczatek]) => powod?.startsWith(poczatek))?.[1];
  if (!opis) throw new Error(`Belka ${id} jest pominięta z powodu, którego ekran nie umie opisać: ${powod}`);
  return opis;
}

export function zbierzLaboratoria(piec: readonly { zmierzone: number; program: number }[]): Pick<DaneSprawdzenia, 'laboratoria' | 'glowne' | 'pomylki'> {
  const plik = JSON.parse(readFileSync(new URL('../laboratorium/wyniki.json', import.meta.url), 'utf8')) as Plik;
  const badania = wczytajBadania().belki;
  const poId = new Map(badania.map((b) => [b.id, b]));
  sprawdzWyniki(plik.belki, poId);
  const roznica = (pole: 'model' | 'norma') => (w: Wynik) => w[pole] / w.zmierzone - 1;
  const roznice = plik.belki.map(roznica('model'));

  const belki = plik.belki.map((w): BelkaZbadana => {
    const badanie = poId.get(w.id)!;
    const zrodlowa = badanie.grupa === 'skrecanie' || badanie.grupa === 'skrecanie_ze_scinaniem_i_zginaniem' ? null : doOtwarcia(badanie, w.model, w.zmierzone);
    return {
      id: w.id, nazwa: w.belka, autor: autorzy(w.autor), rok: w.rok, seria: w.seria, zbior: w.zbior, grupa: w.grupa, wielkosc: w.wielkosc,
      zmierzone: w.zmierzone, model: w.model, norma: w.norma, cechy: cechy(badanie), ...(zrodlowa ? { belka: zrodlowa } : {}),
    };
  });
  const grupy = plik.podsumowanie.map(({ grupa: id, nazwa, rola }): GrupaBelek => {
    const swoje = plik.belki.filter((w) => w.grupa === id);
    return { id, nazwa, liczba: swoje.length, wyborModelu: rola === 'wyborModelu', model: rozrzut(swoje.map(roznica('model'))), norma: rozrzut(swoje.map(roznica('norma'))) };
  });

  const wysokie = plik.belki.filter((w) => w.grupa === 'scinanieBezStrzemion' && poId.get(w.id)!.d! > 600);
  const ugiecia = plik.belki.flatMap((w) => (w.ugiecie ? [w.ugiecie.model / w.ugiecie.zmierzone - 1] : []));
  const zPostacia = plik.belki.filter((w) => w.postacZmierzona !== null);
  const mediana = (r: readonly number[]) => zaokraglij(kwantyl([...r].sort((a, b) => a - b), 0.5));
  const pomylka = (nazwa: string, r: readonly number[]): Pomylka => {
    // Dwie belki nie mają typowej różnicy ani rozkładu, więc podajemy obie.
    if (r.length === 2) return { nazwa, liczba: 2, od: zaokraglij(Math.min(...r)), do: zaokraglij(Math.max(...r)) };
    const { od, do: do_ } = rozrzut(r);
    return { nazwa, liczba: r.length, typowa: mediana(r), od, do: do_ };
  };
  const zaDuzo = roznice.filter((r) => r > 0.25).length;
  return {
    glowne: { naDziesiec: 8, blad: dokladnosc(roznice, 8) },
    laboratoria: {
      grupy, belki, zbiory: plik.zbiory,
      pominiete: policzPowody(badania.filter((b) => !b.w_statystyce).map(powodPominiecia)),
    },
    pomylki: [
      pomylka('Wysokie belki bez strzemion, wzór normy', wysokie.map(roznica('norma'))),
      pomylka('Ugięcie w chwili zniszczenia', ugiecia),
      pomylka('Czas do zniszczenia w piecu', piec.map((p) => p.program / p.zmierzone - 1)),
      { nazwa: 'Siła zawyżona o ponad 25%', liczba: zaDuzo, zIlu: roznice.length },
      { nazwa: 'Inny rodzaj zniszczenia niż w badaniu', liczba: zPostacia.filter((w) => w.postacModel !== w.postacZmierzona).length, zIlu: zPostacia.length },
    ],
  };
}
