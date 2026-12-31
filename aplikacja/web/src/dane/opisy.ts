/** Słowne opisy danych: nazwy z normy przełożone na zwykły język i jednozdaniowe streszczenia grup. */
import {
  DOMYSLNE, GATUNKI_STALI, KLASY_BETONU, KLASY_EKSPOZYCJI, ODDZIALYWANIA, PARAMETRY_PL, poleKola, RODZAJE_KRUSZYWA, stalGatunku, SZTYWNOSC_KRUSZYWA,
  type BetonZBadan, type GrupaPretow, type IdOddzialywania, type KlasaCementu, type KlasaDodatkowa, type KlasaEkspozycji, type Obciazenie, type Parametry,
  type Podpora, type Projekt, type RodzajKruszywa,
} from '@strzemie/silnik';
import { liczba, zapis, zJednostka } from '../format.ts';
import { nazwaKsztaltu, wymiaryZewnetrzne } from '../przekroj/nazwa.ts';
import { opisKierunku } from '@strzemie/edycja/kierunki';
import type { IdGrupy } from '../stan/widok.ts';

/** Średnice, które można kupić, mm. */
export const SREDNICE = [6, 8, 10, 12, 14, 16, 20, 25, 28, 32, 40] as const;

export const OPCJE_BETONU = KLASY_BETONU.map((k) => ({ wartosc: k, etykieta: k }));

const megapaskale = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 });
export const wartoscZBadan = (b: BetonZBadan): number => ('srednia' in b ? b.srednia : b.charakterystyczna);
/** Klasa albo wytrzymałość z odwiertów, która ją zastępuje. */
export const opisBetonu = ({ beton, betonZBadan }: Projekt['materialy']): string =>
  (betonZBadan ? `${megapaskale.format(wartoscZBadan(betonZBadan))}\u202fMPa` : beton);

/** Wytrzymałość dawnych gatunków nie wynika z nazwy, więc podajemy ją obok. */
export const OPCJE_STALI = GATUNKI_STALI.map((g) => {
  const { fyk, dawna } = stalGatunku(g);
  return { wartosc: g, etykieta: g, ...(dawna ? { opis: `fyk ${fyk} MPa, istniejące belki` } : {}) };
});

const EKSPOZYCJE: Record<KlasaEkspozycji, string> = {
  X0: 'bez zagrożenia korozją',
  XC1: 'wnętrza suche',
  XC2: 'mokro, rzadko sucho',
  XC3: 'umiarkowana wilgoć',
  XC4: 'na przemian mokro i sucho',
  XD1: 'chlorki w powietrzu',
  XD2: 'baseny, ścieki',
  XD3: 'sól drogowa',
  XS1: 'powietrze morskie',
  XS2: 'stale w wodzie morskiej',
  XS3: 'pływy i rozbryzgi',
};
export const OPCJE_EKSPOZYCJI = KLASY_EKSPOZYCJI.map((k) => ({ wartosc: k, etykieta: k, opis: EKSPOZYCJE[k] }));

const DODATKOWE: Record<KlasaDodatkowa, string> = {
  XF1: 'ściana na deszczu',
  XF2: 'ściana, sól drogowa',
  XF3: 'mokra powierzchnia',
  XF4: 'mokra powierzchnia, sól',
  XA1: 'słaba agresja',
  XA2: 'średnia agresja',
  XA3: 'silna agresja',
};
/** Mróz i chemia to dwa osobne pytania. Projekt trzyma odpowiedzi na jednej liście. */
export const RODZAJE_DODATKOWE = [{ przedrostek: 'XF', nazwa: 'Mróz' }, { przedrostek: 'XA', nazwa: 'Chemia' }] as const;
export const opcjeDodatkowe = (przedrostek: 'XF' | 'XA') => [
  { wartosc: 'brak', etykieta: 'Nie ma' },
  ...(Object.keys(DODATKOWE) as KlasaDodatkowa[]).filter((k) => k.startsWith(przedrostek)).map((k) => ({ wartosc: k, etykieta: k, opis: DODATKOWE[k] })),
];

const KRUSZYWA: Record<RodzajKruszywa, { nazwa: string; zSkaly: string }> = {
  kwarcyt: { nazwa: 'Kwarcyt', zSkaly: 'z kwarcytu' }, wapien: { nazwa: 'Wapień', zSkaly: 'z wapienia' },
  piaskowiec: { nazwa: 'Piaskowiec', zSkaly: 'z piaskowca' }, bazalt: { nazwa: 'Bazalt', zSkaly: 'z bazaltu' },
};
const ileSztywniejszy = (r: RodzajKruszywa): string => {
  const ile = Math.round((SZTYWNOSC_KRUSZYWA[r] - 1) * 100);
  return ile === 0 ? '' : `beton o ${Math.abs(ile)}% ${ile < 0 ? 'mniej' : 'bardziej'} sztywny`;
};
export const OPCJE_KRUSZYWA = RODZAJE_KRUSZYWA.map((k) => ({ wartosc: k, etykieta: KRUSZYWA[k].nazwa, ...(ileSztywniejszy(k) ? { opis: ileSztywniejszy(k) } : {}) }));
/** Do notki. Zwykłego kruszywa nie wymieniamy, bo dla niego są wartości w normie. */
export const opisKruszywa = ({ rodzajKruszywa: r = DOMYSLNE.rodzajKruszywa }: Projekt['materialy']): string => (r === DOMYSLNE.rodzajKruszywa ? '' : `kruszywo ${KRUSZYWA[r].zSkaly}`);

const CEMENTY: Record<KlasaCementu, string> = { R: 'Szybki (R)', N: 'Zwykły (N)', S: 'Wolny (S)' };
export const OPCJE_CEMENTU = (['R', 'N', 'S'] as const).map((k) => ({ wartosc: k, etykieta: CEMENTY[k] }));

const POCHODZENIE: Record<IdOddzialywania, string> = {
  G: 'Stałe',
  A: 'Mieszkania',
  B: 'Biura',
  C: 'Miejsca zebrań',
  D: 'Sklepy',
  E: 'Magazyny',
  F: 'Pojazdy do 30 kN',
  Gp: 'Pojazdy do 160 kN',
  H: 'Dachy',
  snieg: 'Śnieg do 1000 m',
  sniegGory: 'Śnieg ponad 1000 m',
  wiatr: 'Wiatr',
  temperatura: 'Temperatura',
  suwnica: 'Suwnica',
  wyjatkowe: 'Wyjątkowe',
};
export const OPCJE_POCHODZENIA = ODDZIALYWANIA.map((o) => ({ wartosc: o, etykieta: POCHODZENIE[o] }));

export const NAZWA_POLOZENIA: Record<GrupaPretow['polozenie'], string> = { dol: 'Dół', gora: 'Góra', bok: 'Boki' };

/** O ile pręt wchodzi za lico podpory, mm. Tak samo przyjmuje silnik, gdy projekt tego nie podaje: do drugiej krawędzi bez otuliny. */
export const dlugoscZaLicem = ({ zakotwienie, szerokosc }: Pick<Podpora, 'zakotwienie' | 'szerokosc'>, otulina: number): number =>
  zakotwienie ?? Math.max(szerokosc - otulina, 0);

/** Pole grupy prętów, cm². */
export const poleGrupy = (g: Pick<GrupaPretow, 'liczba' | 'srednica'>): number => (g.liczba * poleKola(g.srednica)) / 100;

/** Polska odmiana: 1 siła, 2 siły, 5 sił. */
export function odmiana(n: number, jeden: string, kilka: string, wiele: string): string {
  const d = n % 10;
  const s = n % 100;
  if (n === 1) return jeden;
  return d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele;
}

/** Wartość obciążenia jednym napisem, razem z kierunkiem, gdy nie działa ono w dół. */
export const wartoscObciazenia = (o: Obciazenie): string => [bezKierunku(o), opisKierunku(o)].filter(Boolean).join(', ');

function bezKierunku(o: Obciazenie): string {
  switch (o.rodzaj) {
    case 'sila': return zJednostka(o.P, 'sila');
    case 'liniowe': return o.q1 === o.q2 ? zJednostka(o.q1, 'liniowe') : `${liczba(o.q1, 'liniowe')} do ${zJednostka(o.q2, 'liniowe')}`;
    case 'moment': return zJednostka(o.M, 'moment');
    case 'skrecajacy': return zJednostka(o.T, 'moment');
    case 'skrecajace_liniowe':
      return `${o.t1 === o.t2 ? '' : `${liczba(o.t1, 'moment')} do `}${zJednostka(o.t2, 'moment')}/m`;
    case 'pojazd': return `${zJednostka(o.osie.reduce((s, os) => s + os.P, 0), 'sila')}${o.poziome?.H ? `, w bok po ${zJednostka(o.poziome.H, 'sila')}` : ''}`;
    case 'temperatura': return `${liczba(o.roznica, 'wymiar')}\u202f°C`;
    default: return o satisfies never;
  }
}

export function zmienioneParametry(p: Parametry): (keyof Parametry)[] {
  return (Object.keys(PARAMETRY_PL) as (keyof Parametry)[]).filter((k) => p[k] !== PARAMETRY_PL[k]);
}

/** Jedno zdanie na grupę. Zwinięta grupa nadal mówi, co w niej jest, a okno konfliktu pokazuje różnice. */
export const STRESZCZENIE: Record<IdGrupy, (p: Projekt) => string> = {
  // Obok liczby podpór długość jest bez zer, bo inaczej liczba nie mieści się w wierszu.
  belka: ({ belka: { dlugosc, podpory } }) => (podpory.length === 2 ? zJednostka(dlugosc, 'polozenie')
    : `${zapis(dlugosc, Number.isInteger(dlugosc) ? 0 : 2)}\u202fm, ${podpory.length}\u00a0${odmiana(podpory.length, 'podpora', 'podpory', 'podpór')}`),
  przekroj: ({ przekroj: s }) => (s.ksztalt === 'prostokat'
    ? `${liczba(s.b, 'wymiar')}\u00a0×\u00a0${zJednostka(s.h, 'wymiar')}`
    : s.ksztalt === 'teowy' ? `T\u00a0${liczba(s.bw, 'wymiar')}\u00a0×\u00a0${zJednostka(s.h, 'wymiar')}` : `${nazwaKsztaltu(s)} ${wymiaryZewnetrzne(s)}`),
  materialy: (p) => `${opisBetonu(p.materialy)}, ${p.materialy.stalPodluzna}`,
  zbrojenie: ({ zbrojenie: { prety, strzemiona } }) => {
    const gdzie = prety.some((g) => g.polozenie === 'dol') ? 'dol' : 'gora';
    const glowne = prety.filter((g) => g.polozenie === gdzie);
    const [pierwsza] = glowne;
    if (!pierwsza) return 'bez prętów';
    // Kilka średnic nie zmieści się w wierszu, wtedy wystarczy pole.
    const ile = glowne.length === 1 ? `${pierwsza.liczba}⌀${pierwsza.srednica}` : zJednostka(glowne.reduce((s, g) => s + poleGrupy(g), 0), 'pole');
    return `${ile} ${gdzie === 'dol' ? 'dołem' : 'górą'}${strzemiona.length === 0 ? ', bez strzemion' : ''}`;
  },
  obciazenia: (p) => {
    // Strop to jeden wiersz, choć belka dostaje z niego kilka obciążeń.
    const n = new Set(p.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? o.zeStropu?.strop.id : undefined) ?? o.id)).size;
    if (n === 0) return p.ciezarWlasny ? 'tylko ciężar własny' : 'brak';
    return String(n);
  },
  zalozenia: (p) => {
    const n = zmienioneParametry(p.parametry).length;
    return n === 0 ? 'załącznik PL' : `${n} ${odmiana(n, 'zmieniona', 'zmienione', 'zmienionych')}`;
  },
};

export const NAZWA_GRUPY: Record<IdGrupy, string> = {
  belka: 'Długość i podpory',
  przekroj: 'Kształt',
  materialy: 'Materiały',
  zbrojenie: 'Zbrojenie',
  obciazenia: 'Obciążenia',
  zalozenia: 'Norma',
};

const WYCINEK: Record<IdGrupy, (p: Projekt) => unknown> = {
  belka: (p) => p.belka,
  przekroj: (p) => p.przekroj,
  materialy: (p) => [p.materialy, p.srodowisko],
  zbrojenie: (p) => p.zbrojenie,
  obciazenia: (p) => [p.obciazenia, p.ciezarWlasny],
  zalozenia: (p) => p.parametry,
};

/** Części belki do porównania dwóch wersji projektu. */
export const CZESCI_BELKI = [
  { nazwa: 'Nazwa', wartosc: (p: Projekt): unknown => p.nazwa, opis: (p: Projekt) => p.nazwa },
  ...(Object.keys(NAZWA_GRUPY) as IdGrupy[]).map((id) => ({ nazwa: NAZWA_GRUPY[id], wartosc: WYCINEK[id], opis: STRESZCZENIE[id] })),
];

/** Czy strop, żebro albo inny element trzyma belkę z boku. W przekroju kątowym mówi o tym także sam przekrój. */
export const trzymanaZBoku = ({ belka, przekroj }: Projekt): boolean =>
  (belka.stezonaZBoku ?? DOMYSLNE.stezonaZBoku) || (przekroj.ksztalt === 'katowy' && przekroj.usztywniony);
