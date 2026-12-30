/** Znane powody, dla których dwa rachunki tej samej belki się różnią. Nowy powód dopisuje się tutaj: nazwa, waga i warianty założeń. */
import { zbudujModel } from '../model.ts';
import { najwiekszeStrzemie } from '../przekroj/prety.ts';
import { KLASY_BETONU } from '../schemat.ts';
import { fcd, fyd } from '../sgn/wspolne.ts';
import { otulinaZ, type Rachunek } from './rachunek.ts';
import type { CudzaLiczba, IdPowodu, WielkoscWyniku, Zalozenia } from './typy.ts';

export interface OpisPowodu {
  /** Co zrobił drugi rachunek, w kilku słowach. */
  nazwa: string;
  /** Skąd bierze się różnica i kiedy to normalne. */
  dlaczego: string;
}

export const POWODY: Record<IdPowodu, OpisPowodu> = {
  kombinacja: { nazwa: 'Inna kombinacja obciążeń', dlaczego: 'Norma pozwala wybrać jedną regułę 6.10 albo gorszą z pary 6.10a i 6.10b. W Polsce stosuje się parę, a programy i podręczniki często biorą jedną regułę.' },
  ciezar: { nazwa: 'Bez ciężaru własnego', dlaczego: 'Belka sama też waży. W programie ciężar własny trzeba dodać osobno, a na kartce łatwo o nim zapomnieć.' },
  wspolczynniki: { nazwa: 'Bez współczynników obciążeń', dlaczego: 'To wynik od obciążeń charakterystycznych. Do nośności mnoży się je przez współczynniki bezpieczeństwa.' },
  uklady: { nazwa: 'Obciążenie na wszystkich przęsłach', dlaczego: 'Obciążenie zmienne może stać tylko na niektórych przęsłach i wtedy bywa gorsze. Program liczy to tylko wtedy, gdy ma takie przypadki.' },
  ciezarPrzeslami: { nazwa: 'Ciężar z innym współczynnikiem w każdym przęśle', dlaczego: 'Tam, gdzie ciężar pomaga, można go wziąć z mniejszym współczynnikiem. Strzemię daje jeden na całą belkę, bo to jedno oddziaływanie.' },
  podpory: { nazwa: 'Podpora, która się ugina', dlaczego: 'Belka oparta na innej belce siada razem z nią. Moment nad taką podporą maleje, a w przęśle rośnie.' },
  nadPodpora: { nazwa: 'Inny moment nad podporą', dlaczego: 'Programy do statyki stawiają belkę na ostrzu i podają moment w osi podpory. Prawdziwa podpora ma szerokość, więc do prętów bierze się moment mniejszy, 5.3.2.2.' },
  obok: { nazwa: 'Wynik odczytany obok największego', dlaczego: 'Program pokazuje wartości w kilku punktach pręta. Największa może leżeć między nimi.' },
  otulina: { nazwa: 'Inna otulina albo wysokość użyteczna', dlaczego: 'Im głębiej leżą pręty, tym krótsze jest ramię sił i tym więcej stali trzeba.' },
  gammaC: { nazwa: 'Inny współczynnik betonu', dlaczego: 'Polski załącznik podaje γC = 1,4, a norma europejska 1,5. Programy zwykle mają jedno i drugie do wyboru.' },
  beton: { nazwa: 'Inna klasa betonu', dlaczego: 'Mocniejszy beton ma niższą strefę ściskaną, więc ramię sił jest trochę dłuższe.' },
  fyd: { nazwa: 'Inna wytrzymałość stali', dlaczego: 'Dla stali 500 MPa jedni przyjmują 435 MPa, a inni 420 MPa, jak w starszych tablicach.' },
  prostokat: { nazwa: 'Prostokąt zamiast teownika', dlaczego: 'Bez półki ściskany jest węższy pas betonu, więc ramię sił jest krótsze.' },
  sciskane: { nazwa: 'Bez prętów ściskanych', dlaczego: 'Pręty po stronie ściskanej też pomagają. Na zajęciach zwykle się je pomija.' },
  metoda: { nazwa: 'Inny wykres naprężeń w betonie', dlaczego: 'Beton można liczyć parabolą albo prostokątem. Obie drogi są w normie i różnią się o ułamek procenta.' },
  sprezyste: { nazwa: 'Ugięcie belki bez rys', dlaczego: 'Program do statyki nie wie o rysach i pełzaniu. Prawdziwa belka żelbetowa ugina się kilka razy mocniej.' },
  jednostka: { nazwa: 'Inna jednostka', dlaczego: 'Ta sama liczba zapisana na przykład w Nm zamiast kNm albo w mm² zamiast cm².' },
  dziesiec: { nazwa: 'Przesunięty przecinek', dlaczego: 'Wynik jest dziesięć razy za duży albo za mały.' },
  zaokraglenie: { nazwa: 'Zaokrąglenie do trzech cyfr', dlaczego: 'To ten sam wynik, tylko zaokrąglony po drodze.' },
  znak: { nazwa: 'Inna umowa co do znaku', dlaczego: 'W Strzemieniu moment, który rozciąga górę, ma minus. Inne programy robią odwrotnie.' },
};

/** Jeden sposób, w jaki ten powód mógł zadziałać. */
export interface Wariant {
  powod: IdPowodu;
  /** Udział w wadze powodu. */
  waga: number;
  /** Własna nazwa, gdy warianty jednego powodu to zupełnie różne rzeczy. Brak = nazwa powodu. */
  nazwa?: string;
  /** Konkret do pokazania, np. „6.10”. */
  opis: string;
  zalozenia: Zalozenia;
  /** Przez ile pomnożono każdą z wpisanych liczb. */
  mnozniki?: readonly number[];
}

/** Który powód ustawia każde z założeń. */
const POWOD_ZALOZENIA: Record<keyof Zalozenia, IdPowodu> = {
  kombinacja: 'kombinacja', bezCiezaru: 'ciezar', bezWspolczynnikow: 'wspolczynniki', calaBelka: 'uklady', ciezarPrzeslami: 'ciezarPrzeslami', podpory: 'podpory', nadPodpora: 'nadPodpora',
  obok: 'obok', otulina: 'otulina', jedenRzad: 'otulina', gammaC: 'gammaC', beton: 'beton', fyd: 'fyd', prostokat: 'prostokat', bezSciskanych: 'sciskane', innaMetoda: 'metoda', sprezyste: 'sprezyste',
};
/** Tylko te założenia, które należą do podanych powodów. Gdy działa kilka naraz, widać dzięki temu, ile zmienia każdy. */
export const zalozeniaPowodow = (z: Zalozenia, powody: readonly IdPowodu[]): Zalozenia =>
  Object.fromEntries(Object.entries(z).filter(([k]) => powody.includes(POWOD_ZALOZENIA[k as keyof Zalozenia])));

export const nazwaWariantu = ({ powod, nazwa }: Pick<Wariant, 'powod' | 'nazwa'>): string => nazwa ?? POWODY[powod].nazwa;

/** Powód z parametrem, którego nikt nie podał, np. miejsce odczytu. Próbki idą po kolei, a między nimi wynik zmienia się płynnie. */
export interface Rodzina {
  powod: IdPowodu;
  opis: (t: number) => string;
  /** Udział w wadze powodu, jak w `Wariant`. */
  waga: number;
  probki: { t: number; zalozenia: Zalozenia }[];
}

export interface Zrodla {
  warianty: Wariant[];
  rodziny: Rodzina[];
  /**
   * Inne sposoby liczenia momentu nad podporą. To umowa danego programu, a nie pomyłka, więc może towarzyszyć każdemu powodowi. `waga` to szansa,
   * że cudzy wynik ją ma, a reszta do jedynki przypada na sposób tej belki. Puste, gdy belka nie ma podpory pośredniej.
   */
  nadPodpora: Wariant[];
}

/** Robot i Soldis podają zwykle moment w osi. Na kartce częściej stoi moment w licu niż szczyt mniejszy o F·t/8. */
const SPOSOBY = {
  os: { nazwa: 'Moment w osi podpory', opis: 'bez zmniejszenia, które wynika z jej szerokości', waga: 0.45 },
  lico: { nazwa: 'Moment w licu podpory', opis: 'tak liczy się belkę zespoloną z podporą', waga: 0.12 },
  szczyt: { nazwa: 'Szczyt nad podporą mniejszy o F·t/8', opis: 'tak liczy się belkę, która na podporze tylko leży', waga: 0.08 },
} as const;

/** Jak często ten powód trafia się naprawdę, w stosunku do pozostałych. Ocena własna z głosów i różnic zebranych w research/16a, 22c i 23. */
export const WAGI: Record<IdPowodu, number> = {
  kombinacja: 10, ciezar: 8, wspolczynniki: 6, uklady: 5, ciezarPrzeslami: 3, podpory: 4, nadPodpora: 0, obok: 4, otulina: 6, gammaC: 5, beton: 3, fyd: 5,
  prostokat: 5, sciskane: 4, metoda: 4, sprezyste: 6, jednostka: 3, dziesiec: 3, zaokraglenie: 0, znak: 0,
};

const pl = (v: number, miejsca = 0): string => v.toFixed(miejsca).replace('.', ',').replace(/,0+$/, '').replace(/\B(?=(\d{3})+$)/g, '\u202f');

const JEDNOSTKI: Record<WielkoscWyniku, readonly { razy: number; opis: string }[]> = {
  M: [{ razy: 1000, opis: 'Nm zamiast kNm' }, { razy: 1e-3, opis: 'MNm zamiast kNm' }, { razy: 100, opis: 'kNcm zamiast kNm' }],
  V: [{ razy: 1000, opis: 'N zamiast kN' }, { razy: 1e-3, opis: 'MN zamiast kN' }],
  R: [{ razy: 1000, opis: 'N zamiast kN' }, { razy: 1e-3, opis: 'MN zamiast kN' }],
  As: [{ razy: 100, opis: 'mm² zamiast cm²' }, { razy: 1e-4, opis: 'm² zamiast cm²' }],
  MRd: [{ razy: 1000, opis: 'Nm zamiast kNm' }, { razy: 1e-3, opis: 'MNm zamiast kNm' }, { razy: 100, opis: 'kNcm zamiast kNm' }],
  ugiecie: [{ razy: 0.1, opis: 'cm zamiast mm' }, { razy: 1e-3, opis: 'm zamiast mm' }],
  rysa: [{ razy: 1e-3, opis: 'm zamiast mm' }],
};

export function zrodlaRoznicy(rachunek: Rachunek, liczby: readonly CudzaLiczba[]): Zrodla {
  const { projekt, podpory } = rachunek;
  const { parametry: p, przekroj, zbrojenie } = projekt;
  const warianty: Wariant[] = [];
  const dodaj = (powod: IdPowodu, ...lista: [opis: string, zalozenia: Zalozenia, waga?: number][]) => {
    const suma = lista.reduce((s, [, , w = 1]) => s + w, 0);
    for (const [opis, zalozenia, w = 1] of lista) warianty.push({ powod, opis, zalozenia, waga: w / suma });
  };

  if (p.kombinacja === '6.10ab') dodaj('kombinacja', ['wzór 6.10 zamiast 6.10a i 6.10b albo ψ₀\u00a0=\u00a01, jak w magazynie', { kombinacja: '6.10' }, 3], ['samo 6.10b, bez 6.10a, albo mniejsze ψ₀', { kombinacja: '6.10b' }]);
  else dodaj('kombinacja', ['wzory 6.10a i 6.10b zamiast 6.10', { kombinacja: '6.10ab' }, 3], ['samo 6.10b', { kombinacja: '6.10b' }]);
  if (projekt.ciezarWlasny) dodaj('ciezar', ['ciężar własny nie jest wliczony', { bezCiezaru: true }]);
  dodaj('wspolczynniki', ['obciążenia bez współczynników', { bezWspolczynnikow: true }]);
  if (p.szachownica) dodaj('uklady', ['obciążenie zmienne na całej belce', { calaBelka: true }]);
  dodaj('ciezarPrzeslami', ['ciężar osobno w każdym przęśle', { ciezarPrzeslami: true }]);
  if (podpory.some((q) => typeof q.wiezy.pion === 'object' || typeof q.wiezy.obrot === 'object')) dodaj('podpory', ['podpory policzone jak sztywne', { podpory: 'sztywne' }]);

  const fiS = najwiekszeStrzemie(projekt);
  const fi = Math.max(12, ...zbrojenie.prety.filter((g) => g.polozenie === 'dol').map((g) => g.srednica));
  const c = zbrojenie.otulina;
  dodaj('otulina',
    ...[15, 20, 25, 30, 35, 40, 45, 50].filter((v) => v !== c && Math.abs(v - c) <= 20).map((v): [string, Zalozenia, number] => [`otulina ${v} mm`, { otulina: v }, Math.abs(v - c) <= 10 ? 2 : 1]),
    ['wszystkie pręty w jednym rzędzie', { jedenRzad: true }, 2],
    ['wysokość użyteczna bez strzemienia', { otulina: c - fiS }, 2],
    ['wysokość użyteczna 0,9·h', { otulina: otulinaZ(projekt, 0.1 * przekroj.h, fi) }, 2],
    ['pręty 50 mm od krawędzi', { otulina: otulinaZ(projekt, 50, fi) }, 1]);

  const model = zbudujModel(projekt);
  const wlasne = new Set(model.strefyPodpor.map((s) => (s.zasada === 'lico' ? 'lico' : 'szczyt')));
  // Sposób, którym ta belka sama liczy swoje podpory, nie jest żadną różnicą.
  const nadPodpora = wlasne.size === 0 ? [] : (Object.keys(SPOSOBY) as (keyof typeof SPOSOBY)[]).filter((s) => s !== 'szczyt' || wlasne.has('lico'))
    // Belka zespolona też liczy moment w licu, ale nie mniejszy niż 65% pełnego utwierdzenia. Różnica jest tylko wtedy, gdy decyduje ta granica.
    .map((s): Wariant => ({ powod: 'nadPodpora', ...SPOSOBY[s], ...(s === 'lico' && wlasne.has('lico') && { opis: 'bez dolnej granicy, 65% pełnego utwierdzenia' }), zalozenia: { nadPodpora: s } }));
  const inne = [1.4, 1.5].filter((g) => Math.abs(g - p.gammaC) > 1e-6);
  dodaj('gammaC', ...inne.map((g): [string, Zalozenia] => [`γC = ${pl(g, 1)} zamiast ${pl(p.gammaC, 2)}`, { gammaC: g }]));
  const nr = KLASY_BETONU.indexOf(projekt.materialy.beton);
  if (!projekt.materialy.betonZBadan) {
    dodaj('beton', ...[-2, -1, 1, 2].flatMap((k): [string, Zalozenia, number][] => {
      const klasa = KLASY_BETONU[nr + k];
      return klasa ? [[`${klasa} zamiast ${projekt.materialy.beton}`, { beton: klasa }, Math.abs(k) === 1 ? 2 : 1]] : [];
    }));
  }
  const granice = model.stal.fyk === 500 ? [420, 500 / 1.15] : [350, model.stal.fyk / 1.15];
  dodaj('fyd', ...granice.filter((f) => Math.abs(f - fyd(model)) > 1).map((f): [string, Zalozenia] => [`fyd = ${pl(f)} MPa zamiast ${pl(fyd(model))} MPa`, { fyd: f }]));
  if ('bw' in przekroj) dodaj('prostokat', [`prostokąt ${pl(przekroj.bw)} × ${pl(przekroj.h)} mm`, { prostokat: true }]);
  if (fcd(model) > 0) {
    dodaj('sciskane', ['tylko pręty rozciągane', { bezSciskanych: true }]);
    dodaj('metoda', ['druga z dwóch metod z normy', { innaMetoda: true }]);
  }
  dodaj('sprezyste', ['sztywność betonu bez rys, obciążenie prawie stałe', { sprezyste: 'quasiStala' }], ['sztywność betonu bez rys, obciążenie charakterystyczne', { sprezyste: 'charakterystyczna' }]);

  // Pomyłka w zapisie dotyczy jednej liczby albo wszystkich sił naraz.
  const wpis = (powod: IdPowodu, razy: (w: WielkoscWyniku) => readonly { razy: number; opis: string }[]) => {
    const lista = liczby.flatMap((l, i) => razy(l.wielkosc).map((j) => ({ opis: j.opis, mnozniki: liczby.map((_, k) => (k === i ? j.razy : 1)) })));
    const sily = liczby.map((l) => l.wielkosc === 'M' || l.wielkosc === 'V' || l.wielkosc === 'R');
    if (sily.filter(Boolean).length > 1) for (const r of new Set(razy('V').map((j) => j.razy))) {
      lista.push({ opis: razy('V').find((j) => j.razy === r)!.opis, mnozniki: sily.map((s) => (s ? r : 1)) });
    }
    for (const w of lista) warianty.push({ powod, zalozenia: {}, waga: 1 / lista.length, ...w });
  };
  wpis('jednostka', (w) => JEDNOSTKI[w]);
  wpis('dziesiec', () => [{ razy: 10, opis: 'dziesięć razy za dużo' }, { razy: 0.1, opis: 'dziesięć razy za mało' }]);

  const rodziny: Rodzina[] = [];
  const L = Math.min(...rachunek.podzial.przesla.map((q) => q.dlugosc));
  // W symetrycznym przęśle obie strony dają to samo, a przy podporze i sile skupionej już nie.
  // Liczba z tabeli ma swoje miejsce, więc nikt jej obok nie odczytał.
  for (const znak of liczby.some((l) => l.miejsce.x !== undefined) ? [] : [1, -1]) {
    rodziny.push({
      powod: 'obok', waga: 0.5, opis: (t) => `${pl(Math.abs(t), 2)} m w ${t > 0 ? 'prawo' : 'lewo'} od największej wartości`,
      probki: Array.from({ length: 25 }, (_, i) => { const t = znak * Math.max((0.15 * L * i) / 24, 1e-4); return { t, zalozenia: { obok: t } }; }),
    });
  }
  if (podpory.slice(1, -1).some((q) => q.wiezy.pion === 'zablokowany')) {
    rodziny.push({
      powod: 'podpory', waga: 1, opis: (t) => `podpora w środku o sztywności ${pl(Number((10 ** t).toPrecision(2)))} kN/m`,
      probki: Array.from({ length: 25 }, (_, i) => { const t = 6.2 - (2.8 * i) / 24; return { t, zalozenia: { podpory: 10 ** t } }; }),
    });
  }
  return { warianty, rodziny, nadPodpora };
}
