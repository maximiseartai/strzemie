/**
 * Co jest nie tak i co z tym zrobić, osobno dla każdego sprawdzenia z silnika. Przycisk zawsze prowadzi do tego pola,
 * o którym mówi rada silnika. Nowe sprawdzenie bez wpisu wyłapuje test `powloka-dzialania.test.ts`.
 */
import type { Analiza, GrupaPretow, Projekt, Sprawdzenie, Tablica } from '@strzemie/silnik';
import type { CelPola } from '../dane/cel.ts';
import { wykorzystanie, zJednostka } from '../format.ts';
import { zapiszPare, zapiszTekst } from '../obliczenia/zapis.ts';
import { okolo } from '../pozar/slowa.ts';
import { podporaW, przyjete, przyjeteZdecydowalo } from './przyjete.ts';

export interface Zmiana extends CelPola {
  etykieta: string;
}

interface Kontekst {
  s: Sprawdzenie;
  projekt: Projekt;
  analiza: Pick<Analiza, 'x' | 'sgn'>;
}

// ---------------------------------------------------------------- cele

const PRZYMIOTNIK: Record<GrupaPretow['polozenie'], string> = { dol: 'dolne', gora: 'górne', bok: 'boczne' };

/** Najmocniejsza grupa prętów po tej stronie w miejscu przekroczenia. */
function prety({ s, projekt }: Kontekst, polozenie: GrupaPretow['polozenie']): Zmiana {
  const pole = (g: GrupaPretow) => g.liczba * g.srednica ** 2;
  const grupa = projekt.zbrojenie.prety
    .filter((g) => g.polozenie === polozenie && (s.x === null || (g.odX <= s.x + 1e-6 && s.x - 1e-6 <= g.doX)))
    .reduce<GrupaPretow | null>((a, b) => (a && pole(a) >= pole(b) ? a : b), null);
  return {
    etykieta: `${grupa ? 'Zmień' : 'Dodaj'} pręty ${PRZYMIOTNIK[polozenie]}`, grupa: 'zbrojenie',
    element: grupa ? { rodzaj: 'prety', id: grupa.id } : null, pole: null,
  };
}

function strzemiona({ s, projekt }: Kontekst): Zmiana {
  const x = s.x ?? 0;
  const strefa = projekt.zbrojenie.strzemiona.find((q) => q.odX <= x && x <= q.doX);
  return { etykieta: strefa ? 'Zmień strzemiona' : 'Dodaj strzemiona', grupa: 'zbrojenie', element: strefa ? { rodzaj: 'strzemiona', id: strefa.id } : null, pole: null };
}

const pole = (etykieta: string, grupa: CelPola['grupa'], sciezka: string | null) => (): Zmiana => ({ etykieta, grupa, element: null, pole: sciezka });
const przekroj = pole('Zmień wymiary', 'przekroj', 'przekroj.h');
const szerszyPrzekroj = ({ projekt: { przekroj: p } }: Kontekst): Zmiana => pole('Poszerz belkę', 'przekroj', 'b' in p ? 'przekroj.b' : p.ksztalt === 'trapezowy' ? 'przekroj.bg' : 'przekroj.bw')();

const podpora = (etykieta: string, sciezka: string) => ({ s, projekt }: Kontekst): Zmiana => {
  const p = podporaW(projekt, s.x);
  return { etykieta: p ? `${etykieta} ${p.id}` : etykieta, grupa: 'belka', element: p ? { rodzaj: 'podpora', id: p.id } : null, pole: sciezka };
};

function rozciaganaGora({ s, analiza: { x, sgn } }: Kontekst): boolean {
  const miejsce = s.x ?? 0;
  const i = Math.max(x.findIndex((v) => v >= miejsce - 1e-9), 0);
  const w = (t: Tablica) => t[i] ?? 0;
  return -w(sgn.Mmin) > w(sgn.Mmax);
}

/** Gdy belka zgina się też w bok, silnik radzi czasem dodać pręty na bokach. Przycisk prowadzi wtedy do nich, a nie do dolnych. */
const rozciagane = (k: Kontekst): Zmiana => prety(k, /bokach|boczn/i.test(k.s.opis) ? 'bok' : rozciaganaGora(k) ? 'gora' : 'dol');

/** Rada silnika mówi, które ogniwo zawiodło. Przycisk nie może kazać czego innego. */
const gdyBetonMiazdzy = (inaczej: (k: Kontekst) => Zmiana) => (k: Kontekst): Zmiana => (/miażdży się beton/i.test(k.s.opis) ? przekroj() : inaczej(k));

/** Pręty, o których mówi rada: górne, dolne albo boczne. */
const wymienione = (k: Kontekst): Zmiana => (/boczn|bokach/i.test(k.s.opis) ? prety(k, 'bok') : prety(k, /górn/i.test(k.s.opis) ? 'gora' : 'dol'));

/** W pożarze silnik podaje kilka rad po kolei, a przycisk bierze pierwszą. */
function wPozarze(k: Kontekst): Zmiana {
  const { opis } = k.s;
  const rady: readonly (readonly [RegExp, (k: Kontekst) => Zmiana])[] = [
    [/nawet bez ognia/i, k.s.id === 'pozar-scinanie' ? strzemiona : k.s.id === 'pozar-skrecanie' ? przekroj : rozciagane],
    [/Pręty górne kończą się/, (q) => prety(q, 'gora')],
    [/zwiększ otulinę/i, pole('Zmień otulinę', 'zbrojenie', 'zbrojenie.otulina')],
    [/Zagęść|Dodaj (strzemiona|w .* strzemiona)/, strzemiona],
    [/zwiększ szerokość|Potrzebna jest/i, przekroj],
    [/dodaj .*pręty/i, wymienione],
    // Belce nic nie brakuje, tylko metoda nie obejmuje sił w bok i wzdłuż.
    [/Pożar liczy tylko/, pole('Zmień obciążenia', 'obciazenia', null)],
  ];
  const pierwsza = rady.map(([wzor, zmiana]) => ({ miejsce: opis.search(wzor), zmiana })).filter((r) => r.miejsce >= 0).sort((a, b) => a.miejsce - b.miejsce)[0];
  return (pierwsza?.zmiana ?? przekroj)(k);
}

// ---------------------------------------------------------------- sprawdzenia

/** Pierwszy pasujący wpis wygrywa. */
const DZIALANIA: readonly (readonly [RegExp, (k: Kontekst) => Zmiana])[] = [
  [/^zginanie$/, (k) => (/Zagęść strzemiona/.test(k.s.opis) ? strzemiona(k) : gdyBetonMiazdzy(rozciagane)(k))],
  // Bez prętów podłużnych strzemiona nie mają się o co oprzeć, więc nośność jest zerowa i to one są do dodania.
  [/^scinanie$/, gdyBetonMiazdzy((k) => (k.s.granica === 0 ? rozciagane(k) : strzemiona(k)))],
  [/^(skrecanie|scinanieISkrecanie)$/, gdyBetonMiazdzy((k) => (/Środnik jest za wąski/.test(k.s.opis) ? przekroj() : /brakuje prętów podłużnych|nie wystarczą/.test(k.s.opis) ? wymienione(k) : strzemiona(k)))],
  [/^(podwieszenie|stopienStrzemion|rozstawStrzemion|rozstawRamion)$/, strzemiona],
  [/^polkaISrodnik$/, (k) => (k.s.punkt.includes('(6.21)') ? pole('Zmień pręty półek', 'przekroj', 'zbrojenie.polki')() : przekroj())],
  [/^rozstawPolek$/, pole('Zmień pręty półek', 'przekroj', 'zbrojenie.polki')],
  [/^(smukloscBoczna|zbrojenieMaksymalne|gruboscScianek)$/, przekroj],
  [/^krzyzulecTarczy$/, podpora('Poszerz podporę', 'podpora.szerokosc')],
  [/^siatkaPionowa$/, strzemiona],
  [/^siatkaPozioma$/, (k) => prety(k, 'bok')],
  // Węższa belka przewraca się na bok, zanim wyczerpie się przekrój, więc pomaga szerokość, a nie pręty.
  [/^statecznoscBoczna$/, szerszyPrzekroj],
  [/^docisk$/, podpora('Poszerz podporę', 'podpora.szerokosc')],
  [/^odrywanie$/, podpora('Zakotwij podporę', 'podpora.kotwa')],
  [/^zakotwieniePrzyPrzegubie$/, wymienione],
  [/^zakotwienieWUtwierdzeniu$/, (k) => ({ ...podpora('', 'podpora.zakotwienie')(k), etykieta: 'Wydłuż zakotwienie' })],
  [/^zakotwienieNaPodporze$/, (k) => (k.s.granica === 0 ? prety(k, 'dol') : podpora('Poszerz podporę', 'podpora.szerokosc')(k))],
  [/^doprowadzeniePretow$|^sgu-as-min-dol$/, (k) => prety(k, 'dol')],
  [/^pretyNadPodpora$|^sgu-as-min-gora$/, (k) => prety(k, 'gora')],
  [/^(odstepPretow|pretyWNarozach)$/, wymienione],
  [/^pretyNaObwodzie$/, (k) => (/boczn/.test(k.s.opis) ? prety(k, 'bok') : pole('Dodaj pręty', 'zbrojenie', null)())],
  [/^sgu-boki$/, (k) => prety(k, 'bok')],
  [/^(zbrojenieMinimalne|sgu-stal|sgu-rysa)$/, rozciagane],
  [/^zbrojenieMinimalneUkosnie$/, (k) => prety(k, 'bok')],
  [/^otulina$/, pole('Zmień otulinę', 'zbrojenie', 'zbrojenie.otulina')],
  [/^klasaBetonu$/, pole('Zmień beton', 'materialy', 'materialy.beton')],
  [/^klasaStali$/, pole('Zmień stal prętów', 'materialy', 'materialy.stalPodluzna')],
  [/^sgu-(beton|ugiecie|przyrost|smuklosc)/, przekroj],
  [/^pozar-/, wPozarze],
];

export const maDzialanie = (id: string): boolean => DZIALANIA.some(([wzor]) => wzor.test(id));

/** Rzecz, którą trzeba zmienić, żeby warunek był spełniony. Gdy zdecydowała wartość przyjęta przez program, najpierw trzeba ją potwierdzić. */
export function coZmienic(s: Sprawdzenie, projekt: Projekt, analiza: Kontekst['analiza']): Zmiana {
  // Pytanie prowadzi do pola, w którym się na nie odpowiada.
  const [pytanie] = s.przyjete === undefined ? [] : przyjete(s, projekt);
  if (pytanie) return pytanie;
  const zalozenie = przyjeteZdecydowalo(s, projekt);
  // Odchyłkę wolno zmniejszyć tylko przy kontroli na budowie, więc zwykłą drogą jest sama otulina.
  if (zalozenie && s.id !== 'otulina') return zalozenie;
  const wpis = DZIALANIA.find(([wzor]) => wzor.test(s.id));
  return wpis ? wpis[1]({ s, projekt, analiza }) : przekroj();
}

// ---------------------------------------------------------------- przyczyna

/** Miejsce słowami: nad podporą ma swoją literę, gdzie indziej zostaje współrzędna. */
export function gdzie(x: number | null, p: Projekt): string {
  if (x === null) return '';
  const nad = podporaW(p, x);
  return nad ? `nad\u00a0podporą\u00a0${nad.id}` : `w\u00a0x\u00a0=\u00a0${zJednostka(x, 'polozenie')}`;
}

const NOSNOSC_W_OGNIU: Record<string, string> = {
  'pozar-zginanie': 'Nośność na zginanie', 'pozar-scinanie': 'Nośność na ścinanie', 'pozar-skrecanie': 'Nośność na skręcanie',
  'pozar-odpryskiwanie': 'Gdy odpryśnie otulina w narożu, nośność',
};

const pierwszeZdanie = (t: string): string => (/^.*?(?=\.(?:\s+\p{Lu}|$))/su.exec(t)?.[0] ?? t);

/** Jedno zdanie bez kropki: co jest przekroczone, o ile i gdzie. */
export function przyczyna(s: Sprawdzenie, p: Projekt): string {
  const miejsce = gdzie(s.x, p);
  const zMiejscem = (t: string) => (miejsce ? `${t} ${miejsce}` : t);
  if (s.id === 'odrywanie') {
    const podporaBelki = podporaW(p, s.x);
    const kotwa = podporaBelki?.kotwa ?? 0;
    // W górę do 0,1 kN, tak samo jak rada silnika.
    const potrzeba = zJednostka(Math.ceil((s.wartosc - s.granica + kotwa) * 10 - 1e-9) / 10, 'sila');
    const na = `Na podporze ${podporaBelki?.id ?? ''}`.trim();
    return kotwa > 0 ? `${na} kotwa trzyma ${zJednostka(kotwa, 'sila')}, a potrzeba ${potrzeba}` : `${na} trzeba ją przytrzymać siłą ${potrzeba}`;
  }
  if (/^sgu-(ugiecie|przyrost|rysa)/.test(s.id)) {
    const { wartosc, granica } = zapiszPare(s.wartosc, s.granica, s.jednostka);
    const co = s.id === 'sgu-rysa' ? 'Rysa ma' : s.id.startsWith('sgu-przyrost') ? 'Po ich wykonaniu ugnie się jeszcze o' : 'Ugnie się o';
    return zMiejscem(`${co} ${wartosc} przy dopuszczalnych ${granica}`);
  }
  const wOgniu = NOSNOSC_W_OGNIU[s.id];
  if (wOgniu) return zMiejscem(`${wOgniu} wystarczy na ${okolo(s.wartosc)}`);
  const zdanie = zapiszTekst(pierwszeZdanie(s.opis));
  // Zwykle rada każe coś dodać albo zagęścić, więc powodem jest sam procent. Czasem silnik zna powód dokładniej.
  const znaPowod = /kończą się za wcześnie|brakuje prętów|miażdży się beton|strzemiona są rzadsze|za wąski|oderwie się/.test(zdanie);
  if (/^(zginanie|scinanie|skrecanie|scinanieISkrecanie|polkaISrodnik|sgu-stal)$/.test(s.id) && Number.isFinite(s.wytezenie) && !znaPowod) {
    return zMiejscem(`${s.nazwa} ${wykorzystanie(s.wytezenie)}`);
  }
  return !miejsce || /x\s=|podpor|między|przęsło|wspornik/i.test(zdanie) ? zdanie : `${zdanie}, ${miejsce}`;
}
