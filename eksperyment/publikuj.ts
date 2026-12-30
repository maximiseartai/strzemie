/**
 * Przepisuje wynik zamkniętego eksperymentu tam, gdzie ktoś go czyta. Niczego nie liczy od nowa i nie zmienia.
 *   node eksperyment/publikuj.ts             zapisuje funkcje w pakiety/uproszczony, dane ekranu i tabele w RAPORT.md
 *   node eksperyment/publikuj.ts --sprawdz   tylko porównuje, kończy się błędem, gdy coś jest nieaktualne
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { OPIS_WIELKOSCI, WEJSCIA, WIELKOSCI, zOcena, type IdZbioru, type Rekord, type Wersja, type Wielkosc, type WierszOceny } from '@strzemie/zestaw';
import { czytaj, naJson, plik, przerwij, sha256, wczytajPlan, zapisz } from './wspolne.ts';
import { zZamrozenie } from './zamrozenie.ts';

const REPO = resolve(import.meta.dirname, '..');
const { plan } = wczytajPlan();
const tekstZamrozenia = czytaj(plik('zamrozenie.json'));
const zamrozenie = zZamrozenie.parse(JSON.parse(tekstZamrozenia));
const ocena = zOcena.parse(JSON.parse(czytaj(plik('wyniki', 'ocena.json'))));
if (ocena.zamrozenie !== sha256(tekstZamrozenia)) przerwij('Ocena dotyczy innego zamrożenia.');

type Wariant = (typeof zamrozenie.algorytmy)[number]['wariant'];
const WARIANTY = zamrozenie.algorytmy.map((a) => a.wariant);
/** Najlepszy wzór z książki dla każdej wielkości, wybrany w planie, przed testem. */
const KSIAZKA: Record<Wielkosc, string> = {
  m_rd_knm: 'zginanie-blok', v_rd_kn: 'scinanie-min', t_rd_knm: 'skrecanie-min', w_k_mm: 'rysa-06', f_mm: 'ugiecie-zeta',
};
const wiersz = (zbior: IdZbioru, metoda: string, wielkosc: Wielkosc, wersja: Wersja = 'srodkowa'): WierszOceny =>
  ocena.wiersze.find((w) => w.zbior === zbior && w.metoda === metoda && w.wielkosc === wielkosc && w.wersja === wersja) ?? przerwij(`Ocena nie ma wiersza ${zbior} ${metoda} ${wielkosc}.`);
const metoda = (id: string) => ocena.metody.find((m) => m.id === id) ?? przerwij(`Ocena nie ma metody ${id}.`);
const algorytm = (w: Wariant) => zamrozenie.algorytmy.find((a) => a.wariant === w)!;
const liczbaBelek = (zbior: IdZbioru): number => ocena.zbiory.find((z) => z.zbior === zbior)!.liczba;
/** Wszystkie progi zbioru, w obu wersjach. */
const zdaje = (zbior: IdZbioru, w: Wariant, wielkosc: Wielkosc): boolean =>
  (['srodkowa', 'bezpieczna'] as const).every((wersja) => wiersz(zbior, `llm-${w}`, wielkosc, wersja).spelnia !== false);

const pl = (v: number, miejsca: number): string => v.toFixed(miejsca).replace('.', ',').replace(/^-/, '−');
const nazwa = (w: Wielkosc): string => OPIS_WIELKOSCI[w].nazwa;
/** @param liczbowe numery kolumn z liczbami, domyślnie wszystkie poza pierwszą */
const tabela = (naglowek: readonly string[], wiersze: readonly (readonly string[])[], liczbowe = naglowek.map((_, i) => i).slice(1)): string =>
  [naglowek, naglowek.map((_, i) => (liczbowe.includes(i) ? '---:' : '---')), ...wiersze].map((w) => `| ${w.join(' | ')} |`).join('\n');

// --- Funkcje TypeScript ---

function funkcje(): string {
  const deklaracja = 'export function oblicz(b) {';
  const typy: Record<Wariant, [string, string]> = { A: ['WejscieA', 'WyjscieA'], B: ['Wejscie', 'Wyjscie'], C: ['Wejscie', 'Wyjscie'] };
  return [
    `/**
 * Kod napisany przez model językowy (${algorytm('A').autor.model}), słowo w słowo taki, jaki oceniono. Dopisane są tylko nazwy i typy funkcji.
 * Zapisuje go \`node eksperyment/publikuj.ts\` z \`eksperyment/zamrozenie.json\`. Nie zmieniaj ręcznie: poprawiony kod to nowy eksperyment.
 */`,
    `import type { Wariant, Wejscie, WejscieA, Wielkosc, Wyjscie, WyjscieA } from './typy.ts';`,
    `\n/** Skrót SHA-256 pliku z zamrożonym kodem. */\nexport const ZAMROZENIE = '${ocena.zamrozenie}';`,
    `\n/** Mnożniki bezpieczeństwa ze zbioru kalibracyjnego. Wynik razy k daje wersję „bezpieczną” z oceny. */\nexport const K: Record<Wariant, Record<Wielkosc, number>> = {\n${zamrozenie.algorytmy
      .map((a) => `  ${a.wariant}: { ${WIELKOSCI.map((w) => `${w}: ${a.k[w]}`).join(', ')} },`).join('\n')}\n};`,
    ...zamrozenie.algorytmy.map(({ wariant, proba, runda, kod }) => {
      if (!kod.startsWith(deklaracja)) przerwij(`Kod ${wariant} zaczyna się inaczej, niż zakłada ten skrypt.`);
      const [we, wy] = typy[wariant];
      return `\n/** Wariant ${wariant}, próba ${proba}, runda ${runda}. */\nexport function oblicz${wariant}(b: ${we}): ${wy} {${kod.slice(deklaracja.length).trimEnd()}`;
    }),
  ].join('\n').concat('\n');
}

// --- Dane ekranu ---

const OPIS_WEJSCIA: Record<(typeof WEJSCIA)[number], string> = {
  b_mm: 'szerokość przekroju, mm', h_mm: 'wysokość przekroju, mm', d_mm: 'od góry do osi prętów dolnych, mm', d2_mm: 'od góry do osi prętów górnych, mm',
  f_ck_mpa: 'wytrzymałość betonu f_ck, MPa', as_dol_mm2: 'pole prętów dolnych, mm²', as_gora_mm2: 'pole prętów górnych, mm²',
  asw_s_mm2_m: 'strzemiona, wszystkie ramiona, mm² na metr belki', n_ciec_strz: 'liczba ramion strzemienia', fi_dol_mm: 'średnica prętów dolnych, mm',
  fi_strz_mm: 'średnica strzemion, mm', s_strz_mm: 'rozstaw strzemion, mm', c_nom_mm: 'otulina strzemienia, mm', l_eff_mm: 'rozpiętość, mm',
  m_qp_knm: 'moment prawie stały w środku przęsła, kNm',
};
const OPIS_WYNIKU: Record<Wielkosc, string> = {
  m_rd_knm: 'nośność na zginanie, kNm', v_rd_kn: 'nośność na ścinanie, kN', t_rd_knm: 'nośność na samo skręcanie, kNm', w_k_mm: 'szerokość rysy, mm', f_mm: 'ugięcie, mm',
};

/** Kod, który działa sam, z opisem wejść. Model nie znał ich nazw, więc bez tego nie wiadomo, co jest czym. */
function kodZOpisem(): string {
  const { kod, autor } = algorytm('A');
  return `${[
    `Szybkie oszacowanie belki żelbetowej. Napisał je model językowy ${autor.model}, ${autor.data.slice(0, 10).split('-').reverse().join('.')}.`,
    'Nie spełniło wymagań testu, więc nie nadaje się do projektowania.',
    'Zna tylko prostokąt od 200x300 do 400x800 mm, beton C20/25 do C50/60, stal 500 MPa',
    'i belkę podpartą na dwóch końcach z obciążeniem równomiernym.',
    '',
    ...WEJSCIA.map((w, i) => `x${i + 1} ${OPIS_WEJSCIA[w]}`),
    '',
    ...WIELKOSCI.map((w, i) => `y${i + 1} ${OPIS_WYNIKU[w]}`),
  ].map((w) => `// ${w}`.trimEnd()).join('\n')}\n${kod.trimEnd()}\n`;
}

function daneEkranu(): string {
  const czas = (id: string): number => metoda(id).czas!.mediana;
  const bledy = (id: string, w: Wielkosc) => {
    const { mape, najgorszy } = wiersz('testowy', id, w).miary;
    return { sredni: mape, najgorszy: najgorszy && Math.abs(najgorszy.odchylka) };
  };
  return naJson({
    belek: liczbaBelek('testowy'),
    wielkosci: WIELKOSCI.map((w) => ({ id: w, wzor: metoda(KSIAZKA[w]).nazwa, algorytm: bledy('llm-A', w), ksiazka: bledy(KSIAZKA[w], w), spelnia: zdaje('testowy', 'A', w) })),
    /** Nanosekundy na belkę. */
    czas: { algorytm: czas('llm-A'), przekroj: czas('silnik-przekroj'), belka: czas('silnik') },
    kod: kodZOpisem(),
    zestawy: { pokazowy: plan.zbiory.pokazowy.reduce((s, c) => s + c.liczba, 0), testowy: liczbaBelek('testowy'), poza_zakresem: liczbaBelek('poza_zakresem'), trudny: liczbaBelek('trudny') },
  });
}

// --- Tabele raportu ---

const ZBIORY = { testowy: 'w zakresie', poza_zakresem: 'poza zakresem' } as const;
type Porownywany = keyof typeof ZBIORY;
const POROWNYWANE = Object.keys(ZBIORY) as Porownywany[];

/** Porównujemy liczby takie, jakie stoją w tabeli, więc różnica mniejsza niż ostatnia cyfra to remis. */
interface Miara {
  wartosc: (w: WierszOceny) => number;
  zapis: (v: number) => string;
}
const doMiejsc = (v: number, miejsca: number): number => Number(v.toFixed(miejsca));
const MIARY = {
  srednia: { wartosc: (w) => doMiejsc(w.miary.mape, 2), zapis: (v) => pl(v, 2) },
  p95: { wartosc: (w) => doMiejsc(w.miary.p95, 2), zapis: (v) => pl(v, 2) },
  /** Najgorsza belka po niebezpiecznej stronie. Zero = żadna nie jest niebezpieczna. */
  najgorsza: { wartosc: (w) => doMiejsc(Math.abs(w.miary.najgorszy?.odchylka ?? 0), 1), zapis: (v) => (v === 0 ? 'brak' : pl(v, 1)) },
} satisfies Record<string, Miara>;

const lepszy = (m: Miara, zbior: Porownywany, w: Wariant, wielkosc: Wielkosc): boolean =>
  m.wartosc(wiersz(zbior, `llm-${w}`, wielkosc)) < m.wartosc(wiersz(zbior, KSIAZKA[wielkosc], wielkosc));

const porownanie = (m: Miara): string => tabela(
  ['Wielkość', 'Belki', 'Wzór z książki', ...WARIANTY],
  WIELKOSCI.flatMap((wielkosc) => POROWNYWANE.map((zbior) => [
    nazwa(wielkosc), ZBIORY[zbior], m.zapis(m.wartosc(wiersz(zbior, KSIAZKA[wielkosc], wielkosc))),
    ...WARIANTY.map((w) => {
      const v = m.zapis(m.wartosc(wiersz(zbior, `llm-${w}`, wielkosc)));
      return lepszy(m, zbior, w, wielkosc) ? `**${v}**` : v;
    }),
  ])), [2, 3, 4, 5]);

const wygrane = (m: Miara, zbior: Porownywany, w: Wariant): string => {
  const mniejszy = WIELKOSCI.filter((q) => lepszy(m, zbior, w, q)).length;
  const taki = WIELKOSCI.filter((q) => m.wartosc(wiersz(zbior, `llm-${w}`, q)) === m.wartosc(wiersz(zbior, KSIAZKA[q], q))).length;
  return `${mniejszy} / ${taki} / ${WIELKOSCI.length - mniejszy - taki}`;
};

/** Dlaczego algorytm A myli się na tych belkach. Każdą przyczynę sprawdzono w krokach obliczeń silnika. */
const PRZYCZYNY: Record<string, string> = {
  'T-001925': 'Prętów jest tak dużo, że beton miażdży się, zanim stal popłynie. Kod zawsze zakłada, że stal płynie.',
  'T-000890': 'O nośności decyduje zmiażdżenie betonu (20,3 kNm). Kod tego warunku nie ma i bierze strzemiona z prętami.',
  'T-000112': 'Moment 25,7 kNm jest tuż nad rysującym (25,3 kNm). Kod ma próg 26,1 kNm, więc uznaje belkę za całą i podaje rysę 0.',
  'T-001112': 'Ten sam próg: moment 41,5 kNm, silnik rysuje belkę przy 40,5 kNm, a kod dopiero przy 41,8 kNm. Ugięcie liczy jak dla belki bez rys.',
  'T-001448': 'Rzadkie, cienkie strzemiona dają mniej niż sam beton (109 kN). Norma pozwala wziąć beton, kod o tym nie wie.',
  'T-001877': 'Strzemiona i pręty dają 17 kNm, a niezarysowany beton 71 kNm. Kod nie zna nośności samego betonu.',
  'T-001392': 'Belka jest cała, a dużo stali u góry sprawia, że skurcz wygina ją w górę. Silnik to odejmuje, kod nie.',
};

const zbiorTestowy = (JSON.parse(czytaj(plik('zbiory', 'testowy.json'))) as { rekordy: Rekord[] }).rekordy;
const kodA = new Function(`${algorytm('A').kod.replace('export ', '')}; return oblicz;`)() as (b: Record<string, number>) => Record<string, number>;
const szacunekA = (r: Rekord, w: Wielkosc): number => kodA(Object.fromEntries(WEJSCIA.map((k, i) => [`x${i + 1}`, r[k]])))[`y${WIELKOSCI.indexOf(w) + 1}`]!;

function belki(): string {
  const skrajna = (w: Wielkosc, znak: 1 | -1): Rekord => zbiorTestowy.filter((r) => r[w] > 0)
    .reduce((a, b) => (znak * (szacunekA(b, w) / b[w]) > znak * (szacunekA(a, w) / a[w]) ? b : a));
  const niebezpieczne = WIELKOSCI.flatMap((w) => {
    const id = wiersz('testowy', 'llm-A', w).miary.najgorszy?.id;
    return id ? [{ w, r: zbiorTestowy.find((r) => r.id === id)!, strona: 'niebezpieczna' }] : [];
  });
  const bezpieczne = [{ w: 'v_rd_kn', znak: -1 }, { w: 't_rd_knm', znak: -1 }, { w: 'f_mm', znak: 1 }] as const;
  return tabela(['Belka', 'Wielkość', 'Przekrój, beton', 'Silnik', 'Kod A', 'Błąd', 'Strona', 'Dlaczego'], [
    ...niebezpieczne, ...bezpieczne.map(({ w, znak }) => ({ w, r: skrajna(w, znak), strona: 'bezpieczna' })),
  ].map(({ w, r, strona }) => {
    const v = szacunekA(r, w);
    const miejsca = w === 'w_k_mm' ? 2 : 1;
    return [
      r.id, nazwa(w), `${r.b_mm}×${r.h_mm}, ${r.beton}, dołem ${r.n_dol_szt}φ${r.fi_dol_mm}, górą ${r.n_gora_szt}φ${r.fi_gora_mm}`,
      `${pl(r[w], miejsca)} ${OPIS_WIELKOSCI[w].jednostka}`, pl(v, miejsca), `${v > r[w] ? '+' : ''}${pl(100 * (v / r[w] - 1), 0)}%`, strona,
      PRZYCZYNY[r.id] ?? przerwij(`Belka ${r.id} nie ma opisanej przyczyny.`),
    ];
  }), [3, 4, 5]);
}

const kara = (wariant: Wariant, proba: number, runda: number): string => {
  const p = zamrozenie.proby.find((q) => q.wariant === wariant && q.proba === proba && q.runda === runda);
  if (!p) return '';
  const wybrana = algorytm(wariant).proba === proba && algorytm(wariant).runda === runda;
  const v = p.kara === null ? 'nie działa' : pl(p.kara, 1);
  return wybrana ? `**${v}**` : v;
};

function odpowiedz(): string {
  const ile = (m: Miara, w: Wariant): number => WIELKOSCI.filter((q) => lepszy(m, 'testowy', w, q)).length;
  const gorszy = (w: Wariant): number => WIELKOSCI.filter((q) => MIARY.najgorsza.wartosc(wiersz('testowy', `llm-${w}`, q)) > MIARY.najgorsza.wartosc(wiersz('testowy', KSIAZKA[q], q))).length;
  const zdanych = (w: Wariant): number => WIELKOSCI.filter((q) => zdaje('testowy', w, q)).length;
  const najgorzej = (q: Wielkosc): string => pl(MIARY.najgorsza.wartosc(wiersz('testowy', 'llm-A', q)), 0);
  if (ile(MIARY.najgorsza, 'A') !== 0 || WARIANTY.some((w) => zdanych(w) === WIELKOSCI.length)) przerwij('Zdania odpowiedzi nie pasują do oceny.');
  return [
    `1. **Średnio tak, jeśli model widział dane.** W teście kod A ma mniejszy średni błąd niż wzór z książki w ${ile(MIARY.srednia, 'A')} z 5 wielkości, kod B w ${ile(MIARY.srednia, 'B')}, a kod C, który danych nie widział, w ${ile(MIARY.srednia, 'C')}.`,
    `2. **W najgorszych belkach nie.** Po niebezpiecznej stronie kod A nie jest lepszy od książki w żadnej wielkości, a w ${gorszy('A')} z 5 jest gorszy. Nośność na skręcanie potrafi zawyżyć o ${najgorzej('t_rd_knm')}%, na zginanie o ${najgorzej('m_rd_knm')}%, a w niektórych belkach nie widzi rysy.`,
    `3. **Żaden kod nie spełnił kompletu wymagań zapisanych przed testem.** Kod A spełnił je w ${zdanych('A')} z 5 wielkości, kod B w ${zdanych('B')}, kod C w ${zdanych('C')}.`,
  ].join('\n');
}

const BLOKI: Record<string, () => string> = {
  odpowiedz,
  wygrane: () => tabela(
    ['Błąd mniejszy / taki sam / większy niż wzór z książki', 'Belki', ...WARIANTY],
    ([['średnio', MIARY.srednia], ['w 19 belkach na 20', MIARY.p95], ['w najgorszej belce', MIARY.najgorsza]] as const)
      .flatMap(([opis, m]) => POROWNYWANE.map((z) => [opis, ZBIORY[z], ...WARIANTY.map((w) => wygrane(m, z, w))])), [2, 3, 4]),
  srednia: () => porownanie(MIARY.srednia),
  p95: () => porownanie(MIARY.p95),
  najgorsza: () => porownanie(MIARY.najgorsza),
  progi: () => tabela(['Zbiór', 'Belek', ...WARIANTY.map((w) => `${w} spełnia`)], (['testowy', 'poza_zakresem', 'trudny'] as const).map((z) => [
    `\`${z}\``, String(liczbaBelek(z)),
    ...WARIANTY.map((w) => {
      const dobre = WIELKOSCI.filter((q) => zdaje(z, w, q));
      return dobre.length === WIELKOSCI.length ? 'wszystko' : dobre.map((q) => nazwa(q).toLowerCase()).join(', ') || 'nic';
    }),
  ]), [1]),
  bezpieczna: () => tabela(['Wielkość', ...WARIANTY.flatMap((w) => [`${w}: k`, `${w}: średni błąd`, `${w}: najgorsza`])], WIELKOSCI.map((q) => [nazwa(q), ...WARIANTY.flatMap((w) => {
    const { mape, najgorszy } = wiersz('testowy', `llm-${w}`, q, 'bezpieczna').miary;
    return [pl(algorytm(w).k[q], 3), pl(mape, 1), najgorszy ? pl(Math.abs(najgorszy.odchylka), 1) : 'brak'];
  })])),
  belki,
  proby: () => tabela(['Próba', 'Pierwszy kod', 'Poprawka 1', 'Poprawka 2', 'Poprawka 3'], WARIANTY.flatMap((w) => Array.from({ length: plan.prob }, (_, i) => [
    `${w}-${i + 1}`, ...[0, 1, 2, 3].map((r) => kara(w, i + 1, r)),
  ]))),
  czas: () => tabela(['Co', 'Na belkę'], [
    ...WARIANTY.map((w) => [`kod ${w}, pięć wielkości`, `${pl(metoda(`llm-${w}`).czas!.mediana, 0)} ns`]),
    ['silnik, trzy nośności przekroju', `${pl(metoda('silnik-przekroj').czas!.mediana / 1e3, 1)} µs`],
    ['silnik, cała belka', `${pl(metoda('silnik').czas!.mediana / 1e6, 1)} ms`],
  ]),
  progiLiczby: () => tabela(['Wielkość', 'Średni błąd', 'p95', 'Średni błąd po k', 'Niebezpieczne o ponad 5%, po k', 'Najgorsza po k'], WIELKOSCI.map((w) => {
    const p = ocena.progi[w];
    return [nazwa(w), ...[p.mape, p.p95, p.mapeBezpieczna, p.niebezpieczneOPonad5, p.najgorszy].map((v) => `≤ ${String(v).replace('.', ',')}%`)];
  })),
};

function raport(): string {
  const sciezka = plik('RAPORT.md');
  if (!existsSync(sciezka)) przerwij('Nie ma RAPORT.md.');
  const uzyte = new Set<string>();
  const wynik = czytaj(sciezka).replace(/(<!-- tabela:(\w+) -->\n)[\s\S]*?(<!-- koniec -->)/g, (_, od: string, id: string, do_: string) => {
    uzyte.add(id);
    return `${od}\n${(BLOKI[id] ?? przerwij(`RAPORT.md prosi o nieznaną tabelę „${id}”.`))()}\n\n${do_}`;
  });
  const brak = Object.keys(BLOKI).filter((id) => !uzyte.has(id));
  if (brak.length > 0) przerwij(`RAPORT.md nie ma tabel: ${brak.join(', ')}.`);
  return wynik;
}

const PLIKI: Record<string, () => string> = {
  'pakiety/uproszczony/src/algorytmy.ts': funkcje,
  'aplikacja/web/src/algorytm/dane.json': daneEkranu,
  'eksperyment/RAPORT.md': raport,
};

const nieaktualne: string[] = [];
for (const [nazwaPliku, zloz] of Object.entries(PLIKI)) {
  const sciezka = resolve(REPO, nazwaPliku);
  const tresc = zloz();
  if (existsSync(sciezka) && czytaj(sciezka) === tresc) continue;
  nieaktualne.push(nazwaPliku);
  if (!process.argv.includes('--sprawdz')) zapisz(sciezka, tresc);
}
if (process.argv.includes('--sprawdz') && nieaktualne.length > 0) przerwij(`Nieaktualne: ${nieaktualne.join(', ')}. Uruchom: node eksperyment/publikuj.ts`);
console.log(nieaktualne.length > 0 ? `Zapisano ${nieaktualne.join(', ')}` : 'Wszystko aktualne.');
