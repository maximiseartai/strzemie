/** Zdania i zestawienia notki. Zależą tylko od projektu i jego analizy. */
import {
  oparcieWProjekcie, betonZBadan, DOMYSLNE, oparta, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, rodzajPodpory, rodzajPrzegubu, sciankiNaBelce, TABELA_ODDZIALYWAN, trzyma, type Analiza, type BetonZBadan, type Projekt, type Sprawdzenie, type Uwaga, type Zapas, type Podpora, type PrzegubBelki,
} from '@strzemie/silnik';
import { dlugoscZaLicem } from '../dane/opisy.ts';
import { liczba, wykorzystanie, zapis, zJednostka } from '../format.ts';
import { gdzie, przyczyna } from '../powloka/dzialania.ts';
import { jestPytaniem, nazwaPytania, odpowiedz, opisZapasu, podwazaReszte, przekroczone, warunkiBelki } from '../powloka/werdykt.ts';
import { ekstremum } from '../wykresy/serie.ts';

const dotyczy = (s: Sprawdzenie): boolean => s.status !== 'nieDotyczy';
const naj = (a: Sprawdzenie, b: Sprawdzenie): Sprawdzenie => (b.wytezenie > a.wytezenie ? b : a);
const zMalej = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);

function wymien(pozycje: readonly string[], ile: number): string {
  const widoczne = pozycje.slice(0, ile);
  if (pozycje.length > ile) return `${widoczne.join(', ')} i inne`;
  return widoczne.length < 2 ? widoczne.join('') : `${widoczne.slice(0, -1).join(', ')} i ${widoczne.at(-1)}`;
}

/** Wniosek dla osoby, która przeczyta tylko pierwszą stronę. Zaczyna się tymi samymi słowami co odpowiedź na ekranie. */
export function wniosek(sprawdzenia: readonly Sprawdzenie[], zapas: Zapas, projekt: Projekt, pominiete: readonly Uwaga[] | undefined): string {
  const liczone = sprawdzenia.filter(dotyczy);
  const { zdanie, przekroczony } = odpowiedz({ sprawdzenia, zapas, pominiete });
  if (przekroczony && podwazaReszte(przekroczony)) return `${zdanie}. ${przyczyna(przekroczony, projekt)}.`;
  if (przekroczony) {
    const zle = przekroczone(sprawdzenia);
    // Kilka przęseł z tym samym kłopotem to jedna pozycja, z najgorszego miejsca.
    const nazwy = new Map(zle.toReversed().map((s) => [nazwaPytania(s), s]));
    const opis = ([nazwa, s]: [string, Sprawdzenie]) =>
      [zMalej(nazwa).replace(/ nad podporą$/, ''), Number.isFinite(s.wytezenie) ? wykorzystanie(s.wytezenie) : '', gdzie(s.x, projekt)].filter(Boolean).join(' ');
    return `${zdanie}. Nie spełnia ${zle.length} z ${liczone.length} warunków: ${wymien([...nazwy].toReversed().map(opis), 3)}.`;
  }
  if (pominiete && pominiete.length > 0) return `${zdanie}.`;
  const blisko = liczone.filter((s) => s.status === 'blisko').sort((a, b) => b.wytezenie - a.wytezenie);
  const naGranicy = blisko.length > 0 ? `, na granicy: ${wymien([...new Set(blisko.map((s) => zMalej(nazwaPytania(s))))], 3)}` : '';
  const oZapasie = opisZapasu(zapas, projekt, sprawdzenia);
  // Całe pytanie stoi w tabeli pod wnioskiem. Tutaj wystarczy, że „wszystkie” nie znaczy więcej, niż program wie.
  const pytania = [...new Set(sprawdzenia.filter(jestPytaniem).map((s) => zMalej(nazwaPytania(s))))];
  const doUstalenia = pytania.length > 0 ? ` Do ustalenia zostaje ${wymien(pytania, 3)}.` : '';
  return `Belka spełnia wszystkie sprawdzane warunki${naGranicy}. ${oZapasie ?? 'Obecne obciążenia nie wyczerpią jej nośności.'}${doUstalenia}`;
}

export interface Skrot {
  wiersze: ReturnType<typeof warunkiBelki>;
  /** Zasady konstrukcyjne mają na pierwszej stronie jeden wspólny wiersz, a przekroczone także własny. */
  konstrukcja: { spelnione: number; wszystkie: number };
  /** Czy skrót coś pomija, więc notka potrzebuje pełnej tabeli. */
  niepelny: boolean;
}

/** Warunki na pierwszą stronę, te same co na ekranie. */
export function skrotWarunkow(sprawdzenia: readonly Sprawdzenie[]): Skrot {
  const konstrukcyjne = sprawdzenia.filter((s) => s.grupa === 'konstrukcja' && dotyczy(s));
  const wiersze = warunkiBelki(sprawdzenia);
  return {
    wiersze,
    konstrukcja: { spelnione: konstrukcyjne.filter((s) => s.status !== 'przekroczone').length, wszystkie: konstrukcyjne.length },
    niepelny: wiersze.length < sprawdzenia.length,
  };
}

/** Notka mówi, co zmierzono i co z tego wynika do obliczeń, bo klasy taki beton nie ma. */
export function betonZOdwiertow(b: BetonZBadan): string {
  const MPa = (v: number) => zJednostka(v, 'sigmaBetonu');
  const fck = `f_ck = ${MPa(betonZBadan(b).fck)}`;
  return `beton z odwiertów, ${'srednia' in b ? `średnio f_cm = ${MPa(b.srednia)}, do obliczeń ${fck}` : fck}`;
}

export interface DanaPrzyjeta {
  nazwa: string;
  wartosc: string;
  /** Fałsz = projekt jej nie podaje i program przyjął ją sam. */
  podana: boolean;
}

/** Dane, których projekt może nie mieć. Notka mówi, które z nich są czyjąś decyzją, a które założeniem programu. */
export function danePrzyjete(projekt: Projekt): DanaPrzyjeta[] {
  const { belka, srodowisko, materialy, zbrojenie, przekroj } = projekt;
  const mm = (v: number) => zJednostka(v, 'wymiar');
  const podpory = [...belka.podpory].sort((a, b) => a.x - b.x);
  const katowaZeStropem = przekroj.ksztalt === 'katowy' && przekroj.usztywniony;
  const scianki = sciankiNaBelce(projekt);
  return [
    { nazwa: 'Klasa cementu', wartosc: materialy.cement ?? DOMYSLNE.cement, podana: materialy.cement !== undefined },
    { nazwa: 'Mróz i agresja chemiczna', wartosc: srodowisko.ekspozycjaDodatkowa?.join(', ') || 'nie ma', podana: srodowisko.ekspozycjaDodatkowa !== undefined },
    { nazwa: 'Okres użytkowania', wartosc: `${srodowisko.okresUzytkowania ?? DOMYSLNE.okresUzytkowania} lat`, podana: srodowisko.okresUzytkowania !== undefined },
    { nazwa: 'Odchyłka otuliny na budowie', wartosc: mm(zbrojenie.odchylkaOtuliny ?? DOMYSLNE.odchylkaOtuliny), podana: zbrojenie.odchylkaOtuliny !== undefined },
    { nazwa: 'Podparcie belki z boku', wartosc: katowaZeStropem || belka.stezonaZBoku ? 'na całej długości' : 'tylko w podporach', podana: katowaZeStropem || belka.stezonaZBoku !== undefined },
    { nazwa: 'Ugięcie po wykonaniu ścianek', wartosc: scianki === null ? 'bez ograniczenia, ścianek nie będzie' : `do L/${scianki.n}${scianki.podane ? '' : ', jeśli będą ścianki'}`, podana: scianki === null || scianki.podane },
    { nazwa: 'Strzałka odwrotna szalunku', wartosc: mm(belka.strzalkaOdwrotna ?? DOMYSLNE.strzalkaOdwrotna), podana: belka.strzalkaOdwrotna !== undefined },
    ...(belka.obrot ? [{ nazwa: 'Obrót przekroju, belka na spadku', wartosc: `${zapis(belka.obrot, Number.isInteger(belka.obrot) ? 0 : 1)}°`, podana: true }] : []),
    ...podpory.flatMap((p): DanaPrzyjeta[] => [
      ...(oparcieWProjekcie(projekt, p).belkaBiegnieTylkoW !== null
        ? [{ nazwa: `Pręty za licem podpory ${p.id}`, wartosc: mm(dlugoscZaLicem(p, zbrojenie.otulina)), podana: p.zakotwienie !== undefined }] : []),
      { nazwa: `Podpora ${p.id}`, wartosc: opisWiezow(p), podana: true },
      ...(p.wBok ? [{ nazwa: `Podpora ${p.id} w bok`, wartosc: trzyma(p.wBok.obrot) ? 'utwierdzenie' : trzyma(p.wBok.przesuw) ? 'przegubowa' : 'nie trzyma', podana: true }] : []),
      ...(oparta(p) && p.kotwa ? [{ nazwa: `Kotwa na podporze ${p.id}`, wartosc: zJednostka(p.kotwa, 'sila'), podana: true }] : []),
    ]),
    ...(belka.przeguby ?? []).map((g): DanaPrzyjeta => ({ nazwa: `Połączenie w ${zJednostka(g.x, 'polozenie')}`, wartosc: nazwaPrzegubu(g), podana: true })),
  ];
}

const nazwaPrzegubu = (g: PrzegubBelki): string => {
  const rodzaj = rodzajPrzegubu(g);
  return rodzaj ? RODZAJE_PRZEGUBOW[rodzaj].nazwa.toLowerCase() : 'przecięcie';
};

/** Nazwa podpory, a przy sprężystej także jej sztywność. */
function opisWiezow({ wiezy }: Podpora): string {
  const rodzaj = rodzajPodpory({ wiezy });
  const sprezyny = [typeof wiezy.pion === 'object' ? `${zapis(wiezy.pion.sztywnosc, 0)} kN/m` : '', typeof wiezy.obrot === 'object' ? `${zapis(wiezy.obrot.sztywnosc, 0)} kNm/rad` : ''].filter(Boolean);
  return [rodzaj ? RODZAJE_PODPOR[rodzaj].nazwa.toLowerCase() : 'własny zestaw więzi', ...sprezyny].join(', ');
}

/** Warunki, które decydują o belce: najbardziej wykorzystany w nośności i w użytkowalności, każdy przekroczony i każde pytanie. */
export function miarodajne(sprawdzenia: readonly Sprawdzenie[]): string[] {
  const liczone = sprawdzenia.filter(dotyczy);
  const wybrane = new Set((['nosnosc', 'uzytkowalnosc'] as const).flatMap((g) => {
    const wGrupie = liczone.filter((s) => s.grupa === g);
    return wGrupie.length > 0 ? [wGrupie.reduce(naj).id] : [];
  }));
  return sprawdzenia.filter((s) => wybrane.has(s.id) || s.status === 'przekroczone' || jestPytaniem(s)).map((s) => s.id);
}

export interface MiejscePrzekroju {
  x: number;
  rozciagana: 'dol' | 'gora';
}

/** Przekroje w miejscach największych momentów. Drugi pojawia się, gdy belka jest wyraźnie zginana także w drugą stronę. */
export function miejscaPrzekrojow(analiza: Analiza | null, L: number): MiejscePrzekroju[] {
  const dol = analiza && ekstremum(analiza.x, analiza.sgn.Mmax, 1);
  const gora = analiza && ekstremum(analiza.x, analiza.sgn.Mmin, -1);
  const najwiekszy = Math.max(dol?.wartosc ?? 0, -(gora?.wartosc ?? 0));
  const wynik: MiejscePrzekroju[] = [];
  if (dol && dol.wartosc > 0.1 * najwiekszy) wynik.push({ x: dol.x, rozciagana: 'dol' });
  if (gora && -gora.wartosc > 0.1 * najwiekszy) wynik.push({ x: gora.x, rozciagana: 'gora' });
  return wynik.length > 0 ? wynik : [{ x: L / 2, rozciagana: 'dol' }];
}

export interface Kombinacja {
  nazwa: string;
  /** LaTeX. */
  wzor: string;
  punkt: string;
}

const tex = (v: number): string => zapis(v, 2).replace(',', '{,}');

export function kombinacje({ parametry: p, obciazenia }: Projekt): Kombinacja[] {
  const [G, Gred, Q] = [`${tex(p.gammaGsup)}\\,G`, `${tex(p.ksi)} \\cdot ${tex(p.gammaGsup)}\\,G`, tex(p.gammaQ)];
  const towarzyszace = `${Q}\\sum_{i>1} \\psi_{0,i}\\,Q_i`;
  const podstawowe: Kombinacja[] = p.kombinacja === '6.10'
    ? [{ nazwa: 'Obliczeniowa', wzor: `${G} + ${Q}\\,Q_1 + ${towarzyszace}`, punkt: '6.10' }]
    : [
        { nazwa: 'Obliczeniowa, pierwsza z pary', wzor: `${G} + ${Q}\\sum_{i} \\psi_{0,i}\\,Q_i`, punkt: '6.10a' },
        { nazwa: 'Obliczeniowa, druga z pary', wzor: `${Gred} + ${Q}\\,Q_1 + ${towarzyszace}`, punkt: '6.10b' },
      ];
  const wyjatkowa: Kombinacja[] = obciazenia.some((o) => TABELA_ODDZIALYWAN[o.dzialanie].grupa === 'wyjatkowe')
    ? [{ nazwa: 'Obliczeniowa wyjątkowa', wzor: 'G + A_d + \\psi_{1,1}\\,Q_1 + \\sum_{i>1} \\psi_{2,i}\\,Q_i', punkt: '6.11b' }]
    : [];
  return [
    ...podstawowe,
    ...wyjatkowa,
    { nazwa: 'Charakterystyczna', wzor: 'G + Q_1 + \\sum_{i>1} \\psi_{0,i}\\,Q_i', punkt: '6.14b' },
    { nazwa: 'Quasi-stała', wzor: 'G + \\sum_{i} \\psi_{2,i}\\,Q_i', punkt: '6.16b' },
  ];
}

export const zakresX = (od: number, doo: number, L: number): string =>
  od <= 0 && doo >= L ? 'cała długość' : `${liczba(od, 'polozenie')}–${zJednostka(doo, 'polozenie')}`;
