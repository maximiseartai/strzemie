import {
  bezWymiarowania, ileUniesie, liniaWplywu, miejscaWymiarowania, najgorszeUstawienie, proba, przygotujRachunek, rozpoznaj, stacjaPrzy, ugiecieWCzasie, ukladKrokami, wykazStali, wymiarujZginanie, type CudzaLiczba, type IdOddzialywania, type Projekt, type WynikAnalizy,
} from '@strzemie/silnik';
import { TABELE_KONSTRUKCJI } from '@strzemie/edycja/tabele-ramy';
import { krokiUkladu } from '@strzemie/uklady';
import { z } from 'zod';
import { jestUkladem, type Cel } from '../cel.ts';
import { czytaj } from '../czytaj.ts';
import { normyWZdaniach, statusyNorm } from '../norma.ts';
import { zWersjaArgumentu } from '../okno.ts';
import { naprezeniaWPretach } from '../rodzaje/naprezenia-pretow.ts';
import { policzonyUklad } from '../rodzaje/sily-ramy.ts';
import { reakcjeRamy, tabelaRamy, zTabela, type Tabela } from '../rodzaje/tabele-ramy.ts';
import { BladNarzedzia, narzedzie } from '../typ.ts';
import { krok, liczba, warunek, wTekscie, zKrok, zLiczba, zdania, zWarunek, type Liczba, type Warunek } from '../wspolne.ts';
import { cudze, cytat, idy, zdanie, zUwag } from '../zdanie.ts';

const ZNAKOW_NA_WARUNKI = 7500;

function ileSieMiesci(warunki: readonly Warunek[]): Warunek[] {
  let znakow = 0;

  return warunki.filter((w) => (znakow += JSON.stringify(w).length + 1) <= ZNAKOW_NA_WARUNKI);
}

const Z_PRETOW: ReadonlySet<string> = new Set(['konstrukcja z prętów', 'belka stalowa']);

const NAJWIECEJ_KROKOW = 40;

const ZLOZONE: ReadonlySet<string> = new Set(['strop', 'konstrukcja z prętów']);

const UZYTKOWE = ['A', 'B', 'C', 'D', 'E', 'F', 'Gp', 'H'] as const satisfies readonly IdOddzialywania[];

const WIELKOSCI_OBCE = ['M', 'V', 'R', 'As', 'MRd', 'ugiecie', 'rysa'] as const;

const zPytanie = z.discriminatedUnion('o', [
  z.object({ o: z.literal('warunki') }),
  z.object({ o: z.literal('kroki'), zrodlo: z.string().describe('id warunku: zginanie, zebro/zginanie') }),
  z.object({ o: z.literal('sily'), x: z.number().nonnegative().optional().describe('m; bez tego największe') }),
  z.object({ o: z.enum(['reakcje', 'ugiecie_w_czasie', 'proba_zniszczenia', 'wykaz_stali', 'wymiarowanie', 'mechanika', 'statecznosc']) }),
  z.object({ o: z.literal('tabela'), jaka: z.enum(TABELE_KONSTRUKCJI), id: z.string().optional().describe('pręt albo węzeł'), schemat: z.string().optional().describe('bez tego to, co na ekranie: obwiednia albo wszystko naraz') }),
  z.object({ o: z.literal('naprezenia'), pret: z.string().optional().describe('bez tego największe w każdym pręcie ze stali albo własnego materiału'), x: z.number().nonnegative().optional().describe('m'), schemat: z.string().optional() }),
  z.object({ o: z.literal('linia_wplywu'), wielkosc: z.enum(['M', 'V', 'R']), x: z.number().nonnegative().optional().describe('m, przekrój dla M i V'), podpora: z.string().optional().describe('dla R') }),
  z.object({ o: z.literal('ile_uniesie'), obciazenie: z.enum(['liniowe', 'sila']), x: z.number().nonnegative().optional().describe('m, miejsce siły'), kategoria: z.enum(UZYTKOWE).optional(), zUgieciem: z.boolean().optional().describe('true = także rysy i ugięcia') }),
  z.object({ o: z.literal('porownaj'), liczby: z.array(z.object({ wielkosc: z.enum(WIELKOSCI_OBCE), wartosc: z.number(), miejsce: z.enum(['przeslo', 'podpora']), nr: z.number().describe('od 0, od lewej') })).min(1).max(12) }),
]);

type Pytanie = z.output<typeof zPytanie>;

interface Odpowiedz {
  warunki?: Warunek[];
  kroki?: z.output<typeof zKrok>[];
  liczby?: Liczba[];
  tabela?: Tabela;
  zdania?: string[];
}

type Policzona = Extract<WynikAnalizy, { ok: true }>;

interface PoliczonaBelka {
  readonly projekt: Projekt;
  readonly wynik: Policzona;
}

function policzonaBelka(c: Cel): PoliczonaBelka {
  const { projekt, wynik } = c.belka();

  if (!wynik.ok) throw new BladNarzedzia(zdanie`Tej belki nie da się policzyć: ${zUwag(wynik.uwagi)}`);

  return { projekt, wynik };
}

const naBelce = ({ belka: { dlugosc } }: Projekt, x: number): number => {
  if (x > dlugosc) throw new BladNarzedzia(zdanie`Belka ma ${dlugosc} m, a x = ${x} m leży poza nią.`);

  return x;
};

const stacjaSkrajnej = (t: Float64Array, znak: 1 | -1): number => t.reduce((n, v, i) => (znak * v > znak * t[n]! ? i : n), 0);

function silyBelki(c: Cel, x: number | undefined): Liczba[] {
  const { projekt, wynik } = policzonaBelka(c);
  const { sgn, stany } = wynik.analiza;
  const os = wynik.model.x;
  const w = (co: string, t: Float64Array, i: number, j: string, zrodlo: string) => liczba(`${co}, x = ${wTekscie(os[i]!)} m`, t[i]!, j, zrodlo);
  const obwiednia = 'obwiednia obliczeniowa (SGN)';
  const teraz = 'obciążenia bez współczynników';

  if (x === undefined) return [w('M_Ed największe', sgn.Mmax, stacjaSkrajnej(sgn.Mmax, 1), 'kNm', obwiednia), w('M_Ed najmniejsze', sgn.Mmin, stacjaSkrajnej(sgn.Mmin, -1), 'kNm', obwiednia), w('V_Ed największe', sgn.Vmax, stacjaSkrajnej(sgn.Vmax, 1), 'kN', obwiednia), w('V_Ed najmniejsze', sgn.Vmin, stacjaSkrajnej(sgn.Vmin, -1), 'kN', obwiednia), w('ugięcie, stan quasi-stały', stany.quasiStala.ugiecie, stacjaSkrajnej(stany.quasiStala.ugiecie, 1), 'mm', 'kombinacja quasi-stała')];
  const i = stacjaPrzy(os, naBelce(projekt, x));

  return [w('M_Ed największe', sgn.Mmax, i, 'kNm', obwiednia), w('M_Ed najmniejsze', sgn.Mmin, i, 'kNm', obwiednia), w('V_Ed największe', sgn.Vmax, i, 'kN', obwiednia), w('V_Ed najmniejsze', sgn.Vmin, i, 'kN', obwiednia), w('M', stany.teraz.sily.M, i, 'kNm', teraz), w('V', stany.teraz.sily.V, i, 'kN', teraz)];
}

function reakcje(c: Cel): Odpowiedz {
  if (c.rodzaj === 'ściana' || c.rodzaj === 'płyta') return { liczby: c.liczby().filter((l) => l.co.startsWith('reakcja')) };

  if (jestUkladem(c.tresc) && Z_PRETOW.has(c.co)) {
    return { liczby: reakcjeRamy(c.tresc), zdania: policzonyUklad(c.tresc).ostrzezenia };
  }

  const { wynik } = policzonaBelka(c);

  return { liczby: [
    ...wynik.analiza.obwiednieReakcji.sgn.flatMap((r) => [liczba(`R podpory ${r.idPodpory}, największa`, r.Rmax, 'kN', 'obwiednia obliczeniowa (SGN)'), liczba(`R podpory ${r.idPodpory}, najmniejsza`, r.Rmin, 'kN', 'obwiednia obliczeniowa (SGN)')]),
    ...wynik.analiza.reakcje.teraz.flatMap((r) => [liczba(`R podpory ${r.idPodpory}`, r.R, 'kN', 'obciążenia bez współczynników'), ...(r.M === 0 ? [] : [liczba(`moment w podporze ${r.idPodpory}`, r.M, 'kNm', 'obciążenia bez współczynników')])]),
  ] };
}

function mechanika(c: Cel): Odpowiedz {
  if (jestUkladem(c.tresc) && Z_PRETOW.has(c.co)) {
    const { w, ostrzezenia } = policzonyUklad(c.tresc);
    const rozdzialy = krokiUkladu(w);

    return { zdania: [...ostrzezenia, ...rozdzialy.flatMap((r) => (r.uwaga ? [`${r.tytul}: ${r.uwaga}`] : [r.tytul]))], kroki: rozdzialy.flatMap((r) => r.czesci.flatMap((q) => q.kroki)).slice(0, NAJWIECEJ_KROKOW).map(krok) };
  }

  const { wynik } = policzonaBelka(c);
  const u = ukladKrokami(wynik.model, wynik.analiza.reakcje.teraz);

  return { zdania: u.metoda ? [u.metoda] : [], kroki: [u.wyznaczalnosc, ...u.kroki, ...u.sprawdzenie].slice(0, NAJWIECEJ_KROKOW).map(krok) };
}

function liniaWplywuBelki(c: Cel, p: Extract<Pytanie, { o: 'linia_wplywu' }>): Odpowiedz {
  const { projekt, wynik } = policzonaBelka(c);

  if (p.wielkosc === 'R' && !projekt.belka.podpory.some((s) => s.id === p.podpora)) throw new BladNarzedzia(zdanie`Podaj podpora: ${idy(projekt.belka.podpory.map((s) => s.id))}.`);

  if (p.wielkosc !== 'R' && p.x === undefined) throw new BladNarzedzia(zdanie`Podaj x przekroju w metrach.`);
  const linia = liniaWplywu(wynik.model, p.wielkosc === 'R' ? { rodzaj: 'R', idPodpory: p.podpora! } : { rodzaj: p.wielkosc, x: naBelce(projekt, p.x!) });

  if (!linia) throw new BladNarzedzia(zdanie`Tej linii wpływu silnik nie liczy.`);
  const j = p.wielkosc === 'M' ? 'm' : '';

  return {
    liczby: ([1, -1] as const).flatMap((znak) => {
      const u = najgorszeUstawienie(linia, znak);
      const co = znak === 1 ? 'największy dodatni' : 'największy ujemny';

      return u ? [liczba(`${co}: gdzie postawić siłę`, u.sila.x, 'm', 'linia wpływu'), liczba(`${co}: rzędna, wynik od 1 kN`, u.sila.rzedna, j, 'linia wpływu'), liczba(`${co}: wynik od 1 kN/m na ${u.odcinki.map((o) => `${wTekscie(o.od)} do ${wTekscie(o.do)} m`).join(' i ')}`, u.pole, j ? 'm²' : 'm', 'linia wpływu')] : [];
    }),
  };
}

function odpowiedz(c: Cel, p: Pytanie): Odpowiedz {
  switch (p.o) {
    case 'warunki': {
      const { sprawdzenia, bledy, niesprawdzone, nieObejmuje, uwagi } = c.rachunek();
      const wazne = sprawdzenia.toSorted((a, b) => Number(b.status === 'przekroczone') - Number(a.status === 'przekroczone') || b.wytezenie - a.wytezenie);

      const warunki = ileSieMiesci(wazne.map(warunek));

      return { warunki, zdania: [...bledy, ...niesprawdzone, ...(ZLOZONE.has(c.co) ? ['Zastrzeżenia podaje stan.'] : [...nieObejmuje, ...new Set(zdania(uwagi))]), ...(wazne.length > warunki.length ? [`Pokazano ${warunki.length} z ${wazne.length} warunków, od najgorszego.${ZLOZONE.has(c.co) ? ' Resztę podaje to samo pytanie z polem element.' : ''}`] : [])] };
    }

    case 'kroki': {
      const r = c.rachunek();
      const kroki = r.kroki(p.zrodlo);

      if (kroki.length === 0) throw new BladNarzedzia(zdanie`Nie ma kroków dla ${cudze(p.zrodlo)}. Są: ${idy(r.sprawdzenia.map((s) => s.id).slice(0, 40))}.`);

      return { kroki: kroki.slice(0, NAJWIECEJ_KROKOW).map(krok) };
    }

    case 'sily': return { liczby: c.sily(p.x) ?? silyBelki(c, p.x), ...(jestUkladem(c.tresc) && { zdania: policzonyUklad(c.tresc).ostrzezenia }) };
    case 'reakcje': return reakcje(c);
    case 'tabela': {
      if (!jestUkladem(c.tresc) || c.rodzaj !== 'konstrukcja') throw new BladNarzedzia(zdanie`Tabele ma konstrukcja z prętów. O belkę zapytaj przez sily i reakcje.`);
      const t = tabelaRamy(c.tresc, p.jaka, p);

      return { tabela: t.tabela, zdania: [...t.zdania, ...policzonyUklad(c.tresc).ostrzezenia] };
    }

    case 'naprezenia': {
      if (!jestUkladem(c.tresc) || c.rodzaj !== 'konstrukcja') throw new BladNarzedzia(zdanie`Naprężenia sprężyste ma pręt konstrukcji ze stali albo własnego materiału. O inne elementy zapytaj przez warunki.`);

      return naprezeniaWPretach(c.tresc, p);
    }

    case 'statecznosc': {
      const { kroki, ...reszta } = c.statecznosc();

      return { ...reszta, ...(kroki && { kroki: kroki.slice(0, NAJWIECEJ_KROKOW).map(krok) }) };
    }

    case 'mechanika': return mechanika(c);
    case 'linia_wplywu': return liniaWplywuBelki(c, p);
    case 'ugiecie_w_czasie': {
      const u = ugiecieWCzasie(policzonaBelka(c).wynik);

      if (!u) throw new BladNarzedzia(zdanie`Ugięcia tej belki nie da się policzyć w czasie.`);
      const chwile = [0, Math.floor(u.czasy.length / 2), u.czasy.length - 1];

      return { zdania: [u.zdanie, ...u.zalozenia], liczby: u.czesci.flatMap((q) => [...chwile.map((i) => liczba(`ugięcie przęsła ${q.numer} po ${u.czasy[i]!} dniach`, q.w[i]!, 'mm', 'ugięcie w czasie')), liczba(`granica w przęśle ${q.numer}`, q.granica, 'mm', 'ugięcie w czasie')]) };
    }

    case 'proba_zniszczenia': {
      const { projekt } = policzonaBelka(c);
      const w = proba(projekt, { materialy: 'srednie' });

      if (!w.ok) throw new BladNarzedzia(cytat(w.powod));
      const q = w.proba;

      return { zdania: ['To wynik na średnich wytrzymałościach, bez współczynników bezpieczeństwa. Nie zastępuje warunków normy.', ...q.zdarzenia.map((e) => e.opis), ...q.uwagi.map((u) => u.tresc)], liczby: [...q.zdarzenia.map((e) => liczba(`${e.rodzaj} w x = ${wTekscie(e.x)} m, krotność obciążeń`, e.mnoznik, '', 'próba do zniszczenia')), liczba('zniszczenie, krotność obciążeń', q.mnoznikGraniczny, '', 'próba do zniszczenia')] };
    }

    case 'wykaz_stali': {
      const { projekt, wynik } = policzonaBelka(c);
      const w = wykazStali(projekt, wynik);

      return { zdania: w.uwagi, liczby: [...w.sumy.flatMap((s) => [liczba(`${s.gatunek} ⌀${s.srednica}, długość`, s.dlugosc, 'm', 'wykaz stali'), liczba(`${s.gatunek} ⌀${s.srednica}, masa`, s.masa, 'kg', 'wykaz stali')]), liczba('stal razem', w.masa, 'kg', 'wykaz stali')] };
    }

    case 'wymiarowanie': {
      const { wynik } = policzonaBelka(c);
      const brak = bezWymiarowania(wynik.model);

      if (brak) throw new BladNarzedzia(cytat(brak));
      const zrodlo = 'wymiarowanie na zginanie metodą uproszczoną';

      return { liczby: miejscaWymiarowania(wynik.model).flatMap((m) => {
        const w = wymiarujZginanie(wynik.model, wynik.analiza, m.strona, m);

        if (!w) return [];
        const gdzie = `${m.nazwa}, pręty ${m.strona === 'dol' ? 'dolne' : 'górne'}`;

        return [liczba(`${gdzie}: M_Ed`, w.MEd, 'kNm', zrodlo), liczba(`${gdzie}: potrzebne A_s1`, Math.max(w.As1, w.AsMin) / 100, 'cm²', w.AsMin > w.As1 ? `${zrodlo}, decyduje zbrojenie minimalne` : zrodlo), liczba(`${gdzie}: jest w belce`, w.AsWBelce / 100, 'cm²', zrodlo), ...(w.prety ? [liczba(`${gdzie}: wystarczy prętów ⌀${w.prety.srednica}`, w.prety.liczba, 'szt.', zrodlo)] : [])];
      }) };
    }

    case 'ile_uniesie': {
      const { projekt } = policzonaBelka(c);
      const x = p.x ?? projekt.belka.dlugosc / 2;
      const w = ileUniesie(projekt, { obciazenie: p.obciazenie === 'sila' ? { rodzaj: 'sila', x: naBelce(projekt, x) } : { rodzaj: 'liniowe' }, pochodzenie: { rodzaj: 'uzytkowe', ...(p.kategoria && { kategoria: p.kategoria }) }, warunki: p.zUgieciem ? 'nosnoscIUzytkowalnosc' : 'nosnosc' });

      if (w.rodzaj !== 'uniesie') return { zdania: [w.zdanie], ...(w.rodzaj === 'nieUniesieObecnego' && { warunki: w.przekroczone.map(warunek) }) };

      return { zdania: [w.zdanie, ...w.zastrzezenia.map((s) => s.opis)], liczby: [liczba('dodatkowe obciążenie, bez współczynników', w.wartosc, w.jednostka, 'ile uniesie'), liczba('to samo w kilogramach', w.kilogramy, w.jednostka.replace('kN', 'kg'), 'ile uniesie')], warunki: [warunek(w.decyduje.sprawdzenie)] };
    }

    case 'porownaj': {
      const r = przygotujRachunek(policzonaBelka(c).projekt);

      if (!r) throw new BladNarzedzia(zdanie`Porównanie z innym wynikiem działa tylko dla belki zginanej w pionie.`);
      const obce = p.liczby.map((l): CudzaLiczba => ({ wielkosc: l.wielkosc, miejsce: { rodzaj: l.miejsce, nr: l.nr }, wartosc: l.wartosc, dokladnosc: Math.max(Math.abs(l.wartosc) * 0.005, 1e-3) }));
      const w = rozpoznaj(r, obce);

      return {
        liczby: obce.map((l, i) => liczba(`Strzemię: ${l.wielkosc}, ${l.miejsce.rodzaj} ${l.miejsce.nr}`, w.wlasne[i]!, l.wielkosc === 'As' ? 'cm²' : l.wielkosc === 'ugiecie' || l.wielkosc === 'rysa' ? 'mm' : l.wielkosc === 'M' || l.wielkosc === 'MRd' ? 'kNm' : 'kN', 'porównanie z innym wynikiem')),
        zdania: [w.wniosek === 'zgodne' ? 'Liczby zgadzają się w granicach zaokrąglenia.' : w.wniosek === 'zaden' ? 'Żaden znany powód nie pasuje.' : w.wniosek === 'jeden' ? 'Najpewniej jeden powód.' : 'Pasuje kilka powodów.', ...w.dopasowania.slice(0, 3).map((d) => d.nazwy.map((n, i) => `${n}: ${d.opisy[i] ?? ''}`).join(' i '))],
      };
    }

    default: return p satisfies never;
  }
}

export const policz = narzedzie({
  nazwa: 'policz',
  tytul: 'Zapytaj silnik',
  dostep: 'odczyt',
  opis: [
    'Zadaje silnikowi jedno pytanie o otwarty dokument albo jego element. Każda liczba ma jednostkę i zrodlo, a warunek także granicę, normę z wydaniem i punkt.',
    'Siły w miejscu, linie wpływu, próba, wykaz i wymiarowanie dotyczą belki, rygla, żebra i podciągu. Niczego nie zmienia i nie szacuje.',
    'Liczby, której tu nie ma, nie podawaj. Rys i przebicia płyty nie liczy.',
  ].join(' '),
  wejscie: z.object({ pytanie: zPytanie, element: z.string().max(40).optional(), wersja: zWersjaArgumentu.optional() }),
  wynik: z.object({ wersja: z.string(), warunki: z.array(zWarunek).optional(), kroki: z.array(zKrok).optional(), liczby: z.array(zLiczba).optional(), tabela: zTabela.optional(), zdania: z.array(z.string()).optional(), normy: z.array(z.string()).optional().describe('do kiedy wolno stosować użyte normy') }),
  wykonaj: async ({ pytanie, element, wersja }, otoczenie) => {
    const m = await czytaj(otoczenie, { element, wersja });

    const o = odpowiedz(m.cel, pytanie);
    const normy = statusyNorm([...[...(o.warunki ?? []), ...(o.kroki ?? [])].map((q) => q.norma), ...normyWZdaniach(o.zdania ?? [])]);

    return { wersja: m.wersja, ...o, ...(normy.length > 0 && { normy }) };
  },
});
