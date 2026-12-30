/** Słowne opisy danych: nazwy z normy przełożone na zwykły język i jednozdaniowe streszczenia grup. */
import {
  GATUNKI_STALI, KLASY_BETONU, KLASY_EKSPOZYCJI, ODDZIALYWANIA, PARAMETRY_PL, betonKlasy, poleKola, stalGatunku,
  type GrupaPretow, type IdOddzialywania, type KlasaEkspozycji, type Obciazenie, type Parametry, type Projekt,
} from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import type { IdGrupy } from './uwagi.ts';

/** Średnice, które można kupić, mm. */
export const SREDNICE = [6, 8, 10, 12, 14, 16, 20, 25, 28, 32, 40] as const;

export const OPCJE_BETONU = KLASY_BETONU.map((k) => {
  const b = betonKlasy(k);
  return { wartosc: k, etykieta: k, opis: `fck ${b.fck}, fctm ${liczba(b.fctm, 'sigmaBetonu')} MPa` };
});

export const OPCJE_STALI = GATUNKI_STALI.map((g) => {
  const { fyk, dawna } = stalGatunku(g);
  return { wartosc: g, etykieta: g, opis: `fyk ${fyk} MPa${dawna ? ', istniejące belki' : ''}` };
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

const POCHODZENIE: Record<IdOddzialywania, [string, string?]> = {
  G: ['Stałe'],
  A: ['Mieszkania', 'kat. A'],
  B: ['Biura', 'kat. B'],
  C: ['Miejsca zebrań', 'kat. C'],
  D: ['Sklepy', 'kat. D'],
  E: ['Magazyny', 'kat. E'],
  F: ['Pojazdy do 30 kN', 'kat. F'],
  Gp: ['Pojazdy do 160 kN', 'kat. G'],
  H: ['Dachy', 'kat. H'],
  snieg: ['Śnieg', 'do 1000 m n.p.m.'],
  sniegGory: ['Śnieg w górach', 'powyżej 1000 m'],
  wiatr: ['Wiatr'],
  temperatura: ['Temperatura'],
  suwnica: ['Suwnica'],
  wyjatkowe: ['Wyjątkowe'],
};
export const OPCJE_POCHODZENIA = ODDZIALYWANIA.map((o) => {
  const [etykieta, opis] = POCHODZENIE[o];
  return { wartosc: o, etykieta, ...(opis ? { opis } : {}) };
});

export const NAZWA_POLOZENIA: Record<GrupaPretow['polozenie'], string> = { dol: 'Dół', gora: 'Góra', bok: 'Boki' };

/** Pole grupy prętów, cm². */
export const poleGrupy = (g: Pick<GrupaPretow, 'liczba' | 'srednica'>): number => (g.liczba * poleKola(g.srednica)) / 100;

/** Polska odmiana: 1 siła, 2 siły, 5 sił. */
export function odmiana(n: number, jeden: string, kilka: string, wiele: string): string {
  const d = n % 10;
  const s = n % 100;
  if (n === 1) return jeden;
  return d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele;
}

/** Wartość obciążenia jednym napisem, dla wierszy, których nie da się zapisać jedną liczbą. */
export function wartoscObciazenia(o: Obciazenie): string {
  switch (o.rodzaj) {
    case 'sila': return zJednostka(o.P, 'sila');
    case 'liniowe': return o.q1 === o.q2 ? zJednostka(o.q1, 'liniowe') : `${liczba(o.q1, 'liniowe')} do ${zJednostka(o.q2, 'liniowe')}`;
    case 'moment': return zJednostka(o.M, 'moment');
    case 'skrecajacy': return zJednostka(o.T, 'moment');
    case 'skrecajace_liniowe':
      return `${o.t1 === o.t2 ? '' : `${liczba(o.t1, 'moment')} do `}${zJednostka(o.t2, 'moment')}/m`;
    case 'pojazd': return zJednostka(o.osie.reduce((s, os) => s + os.P, 0), 'sila');
    case 'temperatura': return `${liczba(o.roznica, 'wymiar')}\u202f°C`;
    default: return o satisfies never;
  }
}

export function zmienioneParametry(p: Parametry): (keyof Parametry)[] {
  return (Object.keys(PARAMETRY_PL) as (keyof Parametry)[]).filter((k) => p[k] !== PARAMETRY_PL[k]);
}

/** Jedno zdanie na grupę. Zwinięta grupa nadal mówi, co w niej jest, a okno konfliktu pokazuje różnice. */
export const STRESZCZENIE: Record<IdGrupy, (p: Projekt) => string> = {
  belka: (p) => `${zJednostka(p.belka.dlugosc, 'polozenie')}, ${p.belka.podpory.length} ${odmiana(p.belka.podpory.length, 'podpora', 'podpory', 'podpór')}`,
  przekroj: ({ przekroj: s }) => (s.ksztalt === 'prostokat'
    ? `${liczba(s.b, 'wymiar')} × ${zJednostka(s.h, 'wymiar')}`
    : `T ${liczba(s.bw, 'wymiar')} × ${zJednostka(s.h, 'wymiar')}`),
  materialy: (p) => `${p.materialy.beton}, ${p.materialy.stalPodluzna}`,
  zbrojenie: (p) => {
    const { prety, strzemiona } = p.zbrojenie;
    const razem = (polozenie: GrupaPretow['polozenie']) =>
      prety.filter((g) => g.polozenie === polozenie).reduce((s, g) => s + poleGrupy(g), 0);
    const czesci = [razem('dol') > 0 ? `dół ${zJednostka(razem('dol'), 'pole')}` : '', strzemiona.length === 0 ? 'bez strzemion' : ''];
    return czesci.filter(Boolean).join(', ') || `${prety.length} ${odmiana(prety.length, 'grupa', 'grupy', 'grup')} prętów`;
  },
  obciazenia: (p) => {
    const n = p.obciazenia.length;
    if (n === 0) return p.ciezarWlasny ? 'tylko ciężar własny' : 'brak';
    return `${n} ${odmiana(n, 'obciążenie', 'obciążenia', 'obciążeń')}`;
  },
  zalozenia: (p) => {
    const n = zmienioneParametry(p.parametry).length;
    return n === 0 ? 'domyślne, załącznik PL' : `${n} ${odmiana(n, 'zmieniona', 'zmienione', 'zmienionych')}`;
  },
};

export const NAZWA_GRUPY: Record<IdGrupy, string> = {
  belka: 'Belka i podpory',
  przekroj: 'Przekrój',
  materialy: 'Materiały',
  zbrojenie: 'Zbrojenie',
  obciazenia: 'Obciążenia',
  zalozenia: 'Założenia',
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
