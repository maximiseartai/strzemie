/**
 * Liczy silnikiem wszystkie nadające się belki z laboratoriów i zapisuje wyniki.json dla strony „Sprawdzenie”.
 *
 *   npx tsx weryfikacja/laboratorium/licz.ts
 *
 * Każda belka jest policzona dwa razy: wg PN-EN 1992-1-1 ze współczynnikami 1 i najlepszym przewidywaniem, tym samym,
 * którego używa wirtualna próba. Ponowne uruchomienie daje identyczny plik.
 */
import { writeFileSync } from 'node:fs';
import { nosnoscProby, krzywaMK, probaModelu, type Model, type RodzajZdarzenia, type WynikNosnosci } from '@strzemie/silnik';
import { przygotujScinanie } from '../../pakiety/silnik/src/nieliniowa/scinanie.ts';
import { prawoSkrecania } from '../../pakiety/silnik/src/nieliniowa/skrecanie.ts';
import { modelSredni, stanScinania } from '../../pakiety/silnik/src/sgu/kratownica.ts';
import { belkaSkrecana, belkaZginana, przekrojZlozony, wczytajBadania, type Badanie } from './belki.ts';
import { porownajModele } from './modele-scinania.ts';
import { statystyka, zaokr, type Statystyka } from './statystyka.ts';

type Postac = 'zginanie' | 'scinanie' | 'skrecanieCiagliwe' | 'skrecanieKruche';

interface Wynik {
  id: string;
  seria: string;
  belka: string | null;
  autor: string | null;
  rok: number | null;
  zbior: string;
  grupa: IdGrupy;
  /** Która siła jest porównywana: poprzeczna i skręcająca w kN i kNm, moment zginający w kNm. */
  wielkosc: 'V' | 'M' | 'T';
  zmierzone: number;
  norma: number;
  model: number;
  /** null = źródło nie podaje, jak belka się zniszczyła. */
  postacZmierzona: Postac | null;
  postacNorma: Postac;
  postacModel: Postac;
  /** Ugięcie przy największej sile, mm, tam gdzie je zmierzono. */
  ugiecie: { zmierzone: number; model: number } | null;
}

const GRUPY = {
  zginanie: { nazwa: 'Zginanie', rola: 'sprawdzenie' },
  scinanieBezStrzemion: { nazwa: 'Ścinanie bez strzemion', rola: 'wyborModelu' },
  scinanieZeStrzemionami: { nazwa: 'Ścinanie ze strzemionami', rola: 'wyborModelu' },
  skrecanie: { nazwa: 'Skręcanie, przekroje pełne', rola: 'wyborModelu' },
  skrecanieSkrzynki: { nazwa: 'Skręcanie, przekroje skrzynkowe liczone jak pełne', rola: 'sprawdzenie' },
  skrecanieZlozone: { nazwa: 'Skręcanie ze ścinaniem i zginaniem', rola: 'sprawdzenie' },
} as const satisfies Record<string, { nazwa: string; rola: 'sprawdzenie' | 'wyborModelu' }>;
type IdGrupy = keyof typeof GRUPY;

function postac(p: RodzajZdarzenia, zmiazdzonePasma: boolean): Postac {
  if (p === 'scinanie') return 'scinanie';
  if (p === 'skrecanie') return zmiazdzonePasma ? 'skrecanieKruche' : 'skrecanieCiagliwe';
  return 'zginanie';
}

function postacZmierzona({ typ_zniszczenia: typ }: Badanie): Postac | null {
  if (typ.startsWith('zginanie')) return 'zginanie';
  if (typ.startsWith('ścinanie')) return 'scinanie';
  if (typ.startsWith('skręcanie')) return typ.includes('kruche') ? 'skrecanieKruche' : 'skrecanieCiagliwe';
  return null;
}

interface Policzone { stosunek: number; postac: Postac }

function zProby(id: string, w: WynikNosnosci): Policzone {
  if (!w.ok) throw new Error(`${id}: ${w.powod}`);
  const { zniszczenie: z } = w;
  return { stosunek: w.mnoznik, postac: postac(w.postac, z.rodzaj === 'rysaSpiralna' && z.zmiazdzonePasma) };
}

const zNormy = (id: string, model: Model) => zProby(id, nosnoscProby(modelSredni(model), { materialy: 'obliczeniowe' }));
const zModelu = (id: string, model: Model) => zProby(id, nosnoscProby(model, { materialy: 'srednie' }));

/** Mnożnik zmierzonego układu M, V, T, przy którym przekrój się wyczerpuje. Oba modele skręcania widzą te same siły. */
function przekrojowo(w: Badanie, zrodlo: 'norma' | 'model'): Policzone {
  const zmierzony = przekrojZlozony(w);
  const model = zrodlo === 'norma' ? modelSredni(zmierzony) : zmierzony;
  const sekcja = model.sekcje[0]!;
  const { Mu } = krzywaMK(model, sekcja, 'dol', zrodlo === 'norma' ? 'obliczeniowe' : 'srednie');
  const srodek = model.x.length >> 1;
  const prawo = prawoSkrecania(model, sekcja, model.beton.Ecm);
  const policz = zrodlo === 'norma' ? (s: Parameters<typeof stanScinania>[1]) => stanScinania(model, s, () => Mu) : (() => {
    const scinanie = przygotujScinanie(model, () => prawo);
    return (s: Parameters<typeof scinanie>[0]) => scinanie(s, () => Mu);
  })();
  const zniszczenie = (m: number): Postac | null => {
    const stale = (v: number) => new Float64Array(model.x.length).fill(m * v);
    if (m * w.Mu! > Mu) return 'zginanie';
    const s = policz({ M: stale(w.Mu!), V: stale(w.Vu!), T: stale(w.Tu!) });
    if (!(s.zarysowanie[srodek]! > 1 && s.kratownica[srodek]! > 1)) return null;
    return s.odSkrecania[srodek]! > s.zarysowanie[srodek]! / 2 ? postac('skrecanie', s.pasma[srodek]! >= 1) : 'scinanie';
  };
  let [nosi, niszczy] = [0, 20];
  for (let i = 0; i < 40; i++) {
    const m = (nosi + niszczy) / 2;
    if (zniszczenie(m)) niszczy = m;
    else nosi = m;
  }
  return { stosunek: nosi, postac: zniszczenie(niszczy)! };
}

/** Ugięcie w chwili zniszczenia bez tego, które dał ciężar własny, bo czujniki zerowano pod nim. */
function ugieciePrzyZniszczeniu(id: string, model: Model): number {
  const w = probaModelu(model, { materialy: 'srednie' });
  if (!w.ok) throw new Error(`${id}: ${w.powod}`);
  const { kroki } = w.proba;
  return kroki[kroki.length - 1]!.ugiecieMax - kroki[0]!.ugiecieMax;
}

function grupaBelki(w: Badanie): IdGrupy {
  switch (w.grupa) {
    case 'zginanie': return 'zginanie';
    case 'scinanie_bez_strzemion': return 'scinanieBezStrzemion';
    case 'scinanie_ze_strzemionami': return 'scinanieZeStrzemionami';
    case 'skrecanie': return w.sciana_t === null ? 'skrecanie' : 'skrecanieSkrzynki';
    case 'skrecanie_ze_scinaniem_i_zginaniem': return 'skrecanieZlozone';
    default: return w.grupa satisfies never;
  }
}

function policz(w: Badanie): Wynik {
  const grupa = grupaBelki(w);
  let wielkosc: Wynik['wielkosc'];
  let norma: Policzone;
  let model: Policzone;
  let ugiecie: Wynik['ugiecie'] = null;
  if (grupa === 'skrecanieZlozone') {
    wielkosc = w.Tu! > 0 ? 'T' : w.Vu! > 0 ? 'V' : 'M';
    norma = przekrojowo(w, 'norma');
    model = przekrojowo(w, 'model');
  } else {
    wielkosc = w.grupa === 'skrecanie' ? 'T' : grupa === 'zginanie' ? 'M' : 'V';
    const belka = w.grupa === 'skrecanie' ? belkaSkrecana(w) : belkaZginana(w);
    norma = zNormy(w.id, belka);
    model = zModelu(w.id, belka);
    if (w.ugiecie_przy_Pu !== null) ugiecie = { zmierzone: w.ugiecie_przy_Pu, model: zaokr(ugieciePrzyZniszczeniu(w.id, belka), 2) };
  }
  // Moment to siła razy ramię, a źródła nie zawsze podają oba tak samo dokładnie. Porównujemy tę wartość, którą obciążony jest model.
  const zmierzone = wielkosc === 'T' ? w.Tu! : wielkosc === 'V' ? w.Vu! : grupa === 'zginanie' ? (w.Vu! * w.schemat.a_mm!) / 1000 : w.Mu!;
  return {
    id: w.id, seria: w.seria, belka: w.nazwa_belki, autor: w.autor_badania, rok: w.rok_badania, zbior: w.zbior, grupa, wielkosc,
    zmierzone: zaokr(zmierzone), norma: zaokr(norma.stosunek * zmierzone), model: zaokr(model.stosunek * zmierzone),
    postacZmierzona: postacZmierzona(w), postacNorma: norma.postac, postacModel: model.postac, ugiecie,
  };
}

interface Trafnosc { zgodne: number; znane: number }

function podsumuj(id: IdGrupy, wyniki: readonly Wynik[]) {
  const swoje = wyniki.filter((w) => w.grupa === id);
  const znane = swoje.filter((w) => w.postacZmierzona !== null);
  const ocena = (pole: 'norma' | 'model', p: 'postacNorma' | 'postacModel'): Statystyka & { postac: Trafnosc } => ({
    ...statystyka(swoje.map((w) => w.zmierzone / w[pole])),
    postac: { zgodne: znane.filter((w) => w[p] === w.postacZmierzona).length, znane: znane.length },
  });
  const zUgieciem = swoje.flatMap((w) => (w.ugiecie ? [w.ugiecie.zmierzone / w.ugiecie.model] : []));
  return {
    grupa: id, ...GRUPY[id], norma: ocena('norma', 'postacNorma'), model: ocena('model', 'postacModel'),
    ugiecie: zUgieciem.length > 1 ? statystyka(zUgieciem) : null,
  };
}

const { belki, zbiory } = wczytajBadania();
const nadajaceSie = belki.filter((w) => w.w_statystyce);
const wyniki = nadajaceSie.map(policz);
const pominiete = new Map<string, number>();
for (const w of belki) if (!w.w_statystyce) pominiete.set(w.powod_poza_statystyka ?? 'bez powodu', (pominiete.get(w.powod_poza_statystyka ?? 'bez powodu') ?? 0) + 1);
const uzyte = new Set(wyniki.map((w) => w.zbior));

const plik = {
  opis: 'Belki z laboratoriów policzone silnikiem. Stosunek to wartość zmierzona przez obliczoną: powyżej 1 obliczenie jest ostrożne.',
  rola: {
    wyborModelu: 'Na tych belkach porównano modele i wybrano najlepszy, więc nie są niezależnym potwierdzeniem.',
    sprawdzenie: 'Tych belek nie użyto do żadnego wyboru.',
  },
  zbiory: Object.fromEntries(Object.entries(zbiory).filter(([id]) => uzyte.has(id))),
  podsumowanie: (Object.keys(GRUPY) as IdGrupy[]).map((id) => podsumuj(id, wyniki)),
  modeleScinania: [
    porownajModele('scinanieBezStrzemion', nadajaceSie.filter((w) => w.grupa === 'scinanie_bez_strzemion')),
    porownajModele('scinanieZeStrzemionami', nadajaceSie.filter((w) => w.grupa === 'scinanie_ze_strzemionami')),
  ],
  pominiete: [...pominiete].map(([powod, liczba]) => ({ powod, liczba })),
};
const wiersze = wyniki.map((w) => `    ${JSON.stringify(w)}`).join(',\n');
writeFileSync(new URL('wyniki.json', import.meta.url), `${JSON.stringify(plik, null, 2).slice(0, -2)},\n  "belki": [\n${wiersze}\n  ]\n}\n`);

const wiersz = (nazwa: string, s: Statystyka, trafnosc?: Trafnosc) =>
  `  ${nazwa.padEnd(42)} n=${String(s.liczba).padStart(3)}  średnia ${s.srednia.toFixed(2)}  zmienność ${s.zmiennosc.toFixed(3)}  p5 ${s.p5.toFixed(2)}  p95 ${s.p95.toFixed(2)}${trafnosc ? `  postać ${trafnosc.zgodne}/${trafnosc.znane}` : ''}`;
for (const g of plik.podsumowanie) {
  console.log(`${g.nazwa} (${g.rola})\n${wiersz('norma', g.norma, g.norma.postac)}\n${wiersz('model', g.model, g.model.postac)}${g.ugiecie ? `\n${wiersz('ugięcie przy zniszczeniu', g.ugiecie)}` : ''}`);
}
for (const m of plik.modeleScinania) {
  console.log(`Modele: ${m.grupa}, wybrany ${m.wybrany}`);
  for (const k of m.modele) console.log(wiersz(k.nazwa, k.wszystkie));
  for (const s of m.sprawdzenieKrzyzowe) console.log(wiersz(`wybrany na ${s.wybranyNa}: ${s.model}, na drugiej połowie`, s.naDrugiej));
}
