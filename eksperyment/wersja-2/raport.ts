/**
 * Wpisuje liczby do RAPORT.md. Niczego nie liczy od nowa.
 *   node eksperyment/wersja-2/raport.ts             wpisuje
 *   node eksperyment/wersja-2/raport.ts --sprawdz   porównuje, kończy się błędem, gdy raport jest nieaktualny
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OPIS_WIELKOSCI, WIELKOSCI, zOcena, type Wielkosc } from '@strzemie/zestaw';

const K = import.meta.dirname;
const czytaj = (...p: string[]): string => readFileSync(join(K, ...p), 'utf8');
interface Wiersz { zbior: string; wielkosc: Wielkosc; metoda?: string; srednia: number; p95: number; najgorsza: number; belka: string | null; najgorszaBezpieczna?: number; najwiecejMm: number | null; spelnia: boolean; liczba: number }
interface Ocena {
  zamrozenie: string; ziarno: number; wiersze: Wiersz[]; rozszerzenia: Wiersz[]; przyProgu: { zbior: string; belek: number; blisko: number; zleRozpoznane: number }[];
  dzisiejszy: (Omit<Wiersz, 'wielkosc'> & { szybszePelzanie: number })[]; czas: Record<'szybki' | 'zGotowymBetonem' | 'pelzanieNieliniowe' | 'silnikPrzekroj' | 'silnikBelka', number>;
  zlozonosc: { dzialania: number; stale: number; linie: number; wykonane: number };
}
type Lista = 'najtansze' | 'najlzejsze' | 'najnizsze';
interface Zadanie {
  L: number; g: number; q: number; przejrzane: number; policzone: number; dobre: number; ms: number; listy: Record<Lista, { potwierdzone: boolean[]; powody: string[] }>; koszt: number; stal: number; h: number;
  kosztTejWysokosci: number | null; naOko: { koszt: number; stal: number; dobra: boolean }; dobor: { koszt: number; stal: number; ms: number } | null; inneCeny: { nazwa: string; przeglad: number; punktOdniesienia: number | null }[];
}
const ocena = JSON.parse(czytaj('wyniki', 'ocena.json')) as Ocena;
const poCo = JSON.parse(czytaj('wyniki', 'po-co.json')) as { ceny: { beton: Record<string, number>; stal: number; deskowanie: number }; szybkosc: { przejrzaneNaSekunde: number; policzoneNaSekunde: number; silnikNaSekunde: number }; zadania: Zadanie[] };
const zamrozenie = JSON.parse(czytaj('zamrozenie.json')) as { proby: { zostalo: number; wrocilo: number } };
const pierwszy = zOcena.parse(JSON.parse(czytaj('..', 'wyniki', 'ocena.json')));
const dziennik = czytaj('dziennik.tsv').trim().split('\n').slice(1).map((l) => l.split('\t'));

const pl = (v: number, m: number): string => v.toFixed(m).replace('.', ',').replace(/^-/, '−');
const tysiace = (v: number): string => Math.round(v).toString().replace(/\B(?=(\d{3})+$)/g, ' ');
/** Bardzo mały błąd zapisany jako zero wyglądałby na przechwałkę. */
const proc = (v: number): string => (v === 0 ? '0' : v < 0.005 ? '< 0,01' : pl(v, v < 1 ? 2 : 1));
const najgorsza = (v: number): string => (v < 0.05 ? 'brak' : pl(v, 1));
const tabela = (naglowek: readonly string[], wiersze: readonly (readonly string[])[], tekstowe = 1): string =>
  [naglowek, naglowek.map((_, i) => (i < tekstowe ? '---' : '---:')), ...wiersze].map((w) => `| ${w.join(' | ')} |`).join('\n');
const nazwa = (w: Wielkosc): string => OPIS_WIELKOSCI[w].nazwa;
const ZBIOR: Record<string, string> = { testowy: 'w zakresie', poza_zakresem: 'poza zakresem', trudny: 'trudne', teowy: 'przekrój teowy', dwie_warstwy: 'dwie warstwy prętów', wspornik: 'wspornik', utwierdzona: 'utwierdzona na obu końcach', szeroki: 'dużo szerszy zakres' };
const wiersz = (zbior: string, wielkosc: Wielkosc, metoda: string): Wiersz => ocena.wiersze.find((w) => w.zbior === zbior && w.wielkosc === wielkosc && w.metoda === metoda)!;
const srednia = (t: readonly number[]): number => t.reduce((s, v) => s + v, 0) / t.length;
const zakres = (t: readonly number[]): string => `${pl(100 * srednia(t), 0)}% (od ${pl(100 * Math.min(...t), 0)}% do ${pl(100 * Math.max(...t), 0)}%)`;
const { zadania, szybkosc } = poCo;
const okoDobre = zadania.filter((z) => z.naOko.dobra);
const zDoboru = zadania.flatMap((z) => (z.dobor ? [{ ...z, dobor: z.dobor }] : []));
const kodA = pierwszy.metody.find((m) => m.id === 'llm-A')!;
const czasA = kodA.czas!.mediana;
const spelnione = ocena.wiersze.filter((w) => w.metoda === 'szybki').reduce((s, w) => s + Number(w.srednia <= 1) + Number(w.najgorsza <= 5), 0);

const siatka = JSON.parse(czytaj('wyniki', 'siatka.json')) as { id: string; silnik: number; wzor: number; gesta: number }[];

const BLOKI: Record<string, () => string> = {
  skrot: () => {
    const v2 = ocena.wiersze.filter((w) => w.metoda === 'szybki');
    const f = v2.filter((w) => w.wielkosc === 'f_mm');
    const reszta = v2.filter((w) => w.wielkosc !== 'f_mm');
    const T = wiersz('testowy', 't_rd_knm', 'kodA');
    const pierwsze = (['najtansze', 'najlzejsze', 'najnizsze'] as const).map((l) => zadania.filter((z) => z.listy[l].potwierdzone[0]).length);
    return `1. **Algorytm zgadza się z silnikiem.** W nośnościach i rysie najgorsza belka różni się o ${pl(Math.max(...reszta.map((w) => Math.max(w.najgorsza, w.najgorszaBezpieczna ?? 0))), 2)}%, w ugięciu średnio o ${pl(Math.max(...f.map((w) => w.srednia)), 2)}%, a najgorzej o ${pl(Math.max(...f.map((w) => Math.max(w.najgorsza, w.najgorszaBezpieczna ?? 0))), 1)}%. Na tych samych belkach wersja 1 zawyżyła skręcanie nawet o ${pl(T.najgorsza, 0)}% i nie zauważała rys.
2. **Jest wolniejszy od wersji 1, ale ${tysiace(Math.round(ocena.czas.silnikBelka / ocena.czas.szybki / 1000) * 1000)} razy szybszy od silnika.** Liczy wszystkie pięć wielkości w ${pl(ocena.czas.szybki / 1000, 1)} µs.
3. **Służy do szukania belki.** W ${pl(srednia(zadania.map((z) => z.ms)) / 1000, 2)} s liczy ${tysiace(srednia(zadania.map((z) => z.policzone)))} wariantów i oddaje najlepsze. Silnik potwierdził pierwszą belkę z listy w ${Math.min(...pierwsze)} z ${zadania.length} zadań. Wyszła średnio o ${pl(100 * srednia(zDoboru.map((z) => 1 - z.koszt / z.dobor.koszt)), 0)}% tańsza niż z „Zaproponuj zmiany” i o ${pl(100 * srednia(okoDobre.map((z) => 1 - z.koszt / z.naOko.koszt)), 0)}% tańsza niż narysowana na oko.
4. **To nie jest odkrycie AI.** Prawie wszystkie wzory są z normy. Nowe jest to, jak są poskładane, żeby niczego nie trzeba było szukać kolejnymi przybliżeniami.`;
  },
  siatka: () => tabela(['Belka z testu', 'Silnik, 160 odcinków', 'Ten sam silnik, gęstsza siatka', 'Wzór'], siatka.map((w) => [w.id, ...[w.silnik, w.gesta, w.wzor].map((v) => `${pl(v, 3)} mm`)])),
  glowna: () => tabela(
    ['Wielkość', 'Belki', 'Średni błąd: książka', 'wersja 1', 'wersja 2', 'Najgorsza niebezpieczna: książka', 'wersja 1', 'wersja 2'],
    WIELKOSCI.flatMap((w) => ['testowy', 'poza_zakresem', 'trudny'].map((z) => [
      nazwa(w), ZBIOR[z]!, ...['ksiazka', 'kodA'].map((m) => proc(wiersz(z, w, m).srednia)), `**${proc(wiersz(z, w, 'szybki').srednia)}**`,
      ...['ksiazka', 'kodA'].map((m) => najgorsza(wiersz(z, w, m).najgorsza)), `**${najgorsza(wiersz(z, w, 'szybki').najgorsza)}**`,
    ])), 2),
  p95: () => tabela(['Wielkość', 'Belki', 'Książka', 'Wersja 1', 'Wersja 2'],
    WIELKOSCI.flatMap((w) => ['testowy', 'poza_zakresem', 'trudny'].map((z) => [nazwa(w), ZBIOR[z]!, ...['ksiazka', 'kodA', 'szybki'].map((m) => proc(wiersz(z, w, m).p95))])), 2),
  wynik: () => `Test: ${ocena.wiersze.filter((w) => w.metoda === 'szybki' && w.wielkosc === 'm_rd_knm').reduce((s, w) => s + w.liczba, 0)} nowych belek, ziarno ${ocena.ziarno} ze skrótu \`${ocena.zamrozenie}\`. Wersja 2 spełniła ${spelnione} z 30 warunków zapisanych w planie. Największa pomyłka w ugięciu to ${pl(Math.max(...ocena.wiersze.filter((w) => w.metoda === 'szybki').map((w) => w.najwiecejMm ?? 0)), 2)} mm.`,
  rozszerzenia: () => tabela(['Belki', 'Wielkość', 'Średni błąd', 'p95', 'Najgorsza niebezpieczna', 'Cel'],
    [...new Set(ocena.rozszerzenia.map((w) => w.zbior))].flatMap((z) => ocena.rozszerzenia.filter((w) => w.zbior === z).map((w) => [ZBIOR[z]!, nazwa(w.wielkosc), proc(w.srednia), proc(w.p95), najgorsza(w.najgorsza), w.spelnia ? 'spełniony' : 'nie'])), 2),
  dzisiejszy: () => tabela(['Belki', 'Szybsze pełzanie w', 'Średni błąd ugięcia', 'Najgorsza niebezpieczna'],
    ocena.dzisiejszy.map((w) => [ZBIOR[w.zbior]!, `${w.szybszePelzanie} z ${w.liczba}`, proc(w.srednia), najgorsza(w.najgorsza)])),
  prog: () => {
    const [belek, blisko, zle] = (['belek', 'blisko', 'zleRozpoznane'] as const).map((k) => ocena.przyProgu.reduce((s, p) => s + p[k], 0));
    return `W teście ${blisko} z ${belek} belek miało moment w odległości do 1% od rysującego. Algorytm źle rozpoznał rysę w ${zle} belkach.`;
  },
  czas: () => tabela(['Co', 'Czas na belkę', 'Działań w kodzie', 'Stałych'], [
    ['wersja 1 (kod A)', `${pl(czasA, 0)} ns`, String(kodA.zlozonosc!.dzialania), String(kodA.zlozonosc!.stale)],
    ['**wersja 2, wszystkie pięć wielkości**', `**${pl(ocena.czas.szybki, 0)} ns**`, String(ocena.zlozonosc.dzialania), String(ocena.zlozonosc.stale)],
    ['wersja 2 z gotowym betonem', `${pl(ocena.czas.zGotowymBetonem, 0)} ns`, '', ''],
    ['wersja 2 z pełzaniem jak w dzisiejszym silniku', `${pl(ocena.czas.pelzanieNieliniowe, 0)} ns`, '', ''],
    ['silnik, same trzy nośności', `${pl(ocena.czas.silnikPrzekroj / 1000, 1)} µs`, '', ''],
    ['silnik, cała belka', `${pl(ocena.czas.silnikBelka / 1e6, 1)} ms`, '', ''],
  ]),
  proby: () => {
    const ile = (w: string): number => dziennik.filter((l) => l[8] === w).length;
    if (ile('zostaje') !== zamrozenie.proby.zostalo || ile('wraca') !== zamrozenie.proby.wrocilo) throw new Error('Dziennik zmienił się po zamrożeniu.');
    return `Prób było ${dziennik.length - 1}, nie licząc kodu startowego: ${ile('zostaje') - 1} zostało, ${ile('wraca')} cofnięto.\n\n${tabela(['Nr', 'Zmiana', 'Ocena po', 'Niespełnione warunki', 'Werdykt'], dziennik.map((l) => [l[0]!, l[1]!, pl(Number(l[3]), 3), l[5]!, l[8]!]), 2)}`;
  },
  szybkosc: () => tabela(['Co', 'Wariantów na sekundę, jeden wątek'], [
    ['szybki algorytm, policzone w całości', tysiace(szybkosc.policzoneNaSekunde)],
    ['szybki algorytm razem z odrzuconymi od razu, bo pręty się nie mieszczą albo jest ich za mało', tysiace(szybkosc.przejrzaneNaSekunde)],
    ['silnik, cała belka', tysiace(szybkosc.silnikNaSekunde)],
  ]),
  przeglad: () => {
    const m = (k: 'przejrzane' | 'policzone' | 'dobre' | 'ms') => srednia(zadania.map((z) => z[k]));
    const minut = m('policzone') / szybkosc.silnikNaSekunde / 60;
    return `Średnio na jedno zadanie: ${tysiace(m('przejrzane'))} wariantów przejrzanych, ${tysiace(m('policzone'))} policzonych, ${tysiace(m('dobre'))} dobrych, ${pl(m('ms') / 1000, 2)} s w jednym wątku. Silnik liczyłby te same warianty około ${pl(minut, 0)} minut.`;
  },
  potwierdzenia: () => tabela(['Lista', 'Pierwsza belka potwierdzona', 'Z pierwszych dziesięciu'], (['najtansze', 'najlzejsze', 'najnizsze'] as const).map((l) => {
    const p = zadania.map((z) => z.listy[l].potwierdzone);
    return [{ najtansze: 'najtańsze', najlzejsze: 'najlżejsze', najnizsze: 'najniższe' }[l], `${p.filter((t) => t[0]).length} z ${p.length} zadań`, `${p.flat().filter(Boolean).length} z ${p.flat().length} belek`];
  })),
  taniej: () => tabela(['Punkt odniesienia', 'Zadań', 'O ile taniej', 'O ile taniej, gdy belka nie może być wyższa'], [
    ['belka na oko, gdy silnik ją przepuszcza', String(okoDobre.length), zakres(okoDobre.map((z) => 1 - z.koszt / z.naOko.koszt)), zakres(okoDobre.flatMap((z) => (z.kosztTejWysokosci ? [1 - z.kosztTejWysokosci / z.naOko.koszt] : [])))],
    ['„Zaproponuj zmiany”, gdy belka na oko nie wystarcza', String(zDoboru.length), zakres(zDoboru.map((z) => 1 - z.koszt / z.dobor.koszt)), zakres(zDoboru.flatMap((z) => (z.kosztTejWysokosci ? [1 - z.kosztTejWysokosci / z.dobor.koszt] : [])))],
  ]),
  ceny: () => {
    const { beton, stal, deskowanie } = poCo.ceny;
    const inne = zadania[0]!.inneCeny.map(({ nazwa: n }, i) => `${n}: ${zakres(zadania.flatMap(({ inneCeny }) => { const c = inneCeny[i]!; return c.punktOdniesienia ? [1 - c.przeglad / c.punktOdniesienia] : []; }))}`);
    const bez = zadania.length - okoDobre.length - zDoboru.length;
    return `Ceny są przykładowe, nie z cennika: beton od ${beton['25']} zł/m³ (C25/30) do ${beton['35']} zł/m³ (C35/45), stal ${stal} zł/kg, deskowanie ${deskowanie} zł/m². Przy innych cenach zysk wobec obu punktów odniesienia razem to: ${inne.join('; ')}. W ${bez} z ${zadania.length} zadań belka na oko nie wystarczała, a „Zaproponuj zmiany” nie znalazło propozycji, która naprawia wszystko. Tych zadań nie ma w tabeli.`;
  },
};

const RAPORT = join(K, 'RAPORT.md');
const stary = readFileSync(RAPORT, 'utf8');
const uzyte = new Set<string>();
const nowy = stary.replace(/<!-- tabela:(\w+) -->[\s\S]*?<!-- koniec -->/g, (_, id: string) => {
  uzyte.add(id);
  return `<!-- tabela:${id} -->\n\n${(BLOKI[id] ?? (() => { throw new Error(`Nieznany blok ${id}.`); }))()}\n\n<!-- koniec -->`;
});
const brak = Object.keys(BLOKI).filter((b) => !uzyte.has(b));
if (brak.length > 0) throw new Error(`Raport nie ma bloków: ${brak.join(', ')}.`);
if (process.argv.includes('--sprawdz')) {
  if (nowy !== stary) { console.error('RAPORT.md jest nieaktualny. Uruchom: node eksperyment/wersja-2/raport.ts'); process.exit(1); }
  console.log('Raport jest aktualny.');
} else {
  writeFileSync(RAPORT, nowy);
}
