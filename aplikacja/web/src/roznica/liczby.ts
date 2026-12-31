/** Liczby, o które pytamy silnik: z pól albo z tabeli ze schowka. */
import { czytajTabele, naLiczbe, ulozNaBelce, type CudzaLiczba, type CudzeSily, type PytanieOWynik, type Rachunek, type TabelaSil } from '@strzemie/silnik';
import { klucz, pytanieZ, WIELKOSCI, type KluczPytania, type StanRoznicy } from './stan.ts';
import { plKrotko } from '@strzemie/silnik/zapis';
import { element, wymagane, type Niepusta } from '@strzemie/silnik/krotki';

/** Z „165” wynika, że wynik jest znany do połowy kiloniutonometra, a z „165,0” że do pięciu setnych. */
export function zWpisu(pytanie: PytanieOWynik, tekst: string): CudzaLiczba | null {
  const wartosc = naLiczbe(tekst);
  if (!Number.isFinite(wartosc) || wartosc === 0) return null;
  return { ...pytanie, wartosc, dokladnosc: 0.5 * 10 ** -(/[.,](\d+)$/.exec(tekst.trim())?.[1]?.length ?? 0) };
}

/** Wiersze, które stoją od razu: moment tam, gdzie jest największy, moment nad podporą albo reakcja, i pręty do tego momentu. */
export function domyslnePytania(r: Rachunek): KluczPytania[] {
  const naj = (rodzaj: 'przeslo' | 'podpora', ile: number): PytanieOWynik | null => {
    const wartosci = Array.from({ length: ile }, (_, nr): [PytanieOWynik, number] => { const p: PytanieOWynik = { wielkosc: 'M', miejsce: { rodzaj, nr } }; return [p, Math.abs(r.licz(p, {}))]; }).filter(([, v]) => Number.isFinite(v));
    // W belce symetrycznej skrajne przęsła różnią się na dziewiątym miejscu, a wybrać trzeba pierwsze.
    return wartosci.reduce<[PytanieOWynik, number] | null>((a, b) => (!a || b[1] > a[1] * (1 + 1e-6) ? b : a), null)?.[0] ?? null;
  };
  const [przeslo, podpora] = [naj('przeslo', r.podzial.przesla.length), naj('podpora', r.podpory.length)];
  const wzor = przeslo ?? podpora;
  return [
    ...(przeslo ? [przeslo] : []), ...(podpora ? [podpora] : []), ...(!podpora || !przeslo ? [{ wielkosc: 'R', miejsce: { rodzaj: 'podpora', nr: 0 } } as const] : []),
    ...(wzor && Number.isFinite(r.licz({ ...wzor, wielkosc: 'As' }, {})) ? [{ ...wzor, wielkosc: 'As' } as const] : []),
  ].map(klucz);
}

/** Wszystko, o co da się zapytać w tej belce. Ugięcia i rysy nie liczymy na zapas, bo trwają dłużej niż klatka. */
export function mozliwePytania(r: Rachunek): PytanieOWynik[] {
  const miejsca = [...r.podzial.przesla.map((_, nr) => ({ rodzaj: 'przeslo' as const, nr })), ...r.podpory.map((_, nr) => ({ rodzaj: 'podpora' as const, nr }))];
  return WIELKOSCI.flatMap((wielkosc) => miejsca.filter((miejsce) => {
    if (wielkosc === 'ugiecie') return miejsce.rodzaj === 'przeslo';
    if (wielkosc === 'rysa') return Number.isFinite(r.licz({ wielkosc: 'M', miejsce }, {}));
    return Number.isFinite(r.licz({ wielkosc, miejsce }, {}));
  }).map((miejsce) => ({ wielkosc, miejsce })));
}

export interface OdczytanaTabela {
  tabela: TabelaSil;
  przypadki: string[];
  /** Siły w znakach Strzemienia, z prętami ułożonymi jeden za drugim. */
  sily: CudzeSily;
  odwrocM: boolean;
  liczby: CudzaLiczba[];
  /** Zdanie, gdy tabela nie pasuje do belki. */
  problem: string | null;
}

export function odczytajTabele({ tekst, odwrocM, przypadek }: NonNullable<StanRoznicy['tabela']>, r: Rachunek): OdczytanaTabela | null {
  const tabela = czytajTabele(tekst);
  if (!tabela || tabela.wiersze.length === 0) return null;
  const przypadki = [...new Set(tabela.wiersze.map((w) => w.przypadek))].filter((p) => p !== '');
  const wybrany = przypadek !== null && przypadki.includes(przypadek) ? przypadek : null;
  const M = wymagane(r.obwiednia({}), 'obwiednia momentów');
  // Kształt obu wykresów mówi, po której stronie tamten program rysuje plus. Sama liczba by nie wystarczyła, a wybór i tak widać na ekranie.
  const zgodnosc = (s: CudzeSily) => punktyTabeli(s).reduce((suma, p) => suma + (Number.isFinite(p.Mmax) ? (p.Mmax + p.Mmin) * wX(r.x, M.Mmax, M.Mmin, p.x) : 0), 0);
  const odwroc = odwrocM ?? zgodnosc(ulozNaBelce(tabela, false, wybrany)) < 0;
  const sily = ulozNaBelce(tabela, odwroc, wybrany);
  const L = r.projekt.belka.dlugosc;
  const problem = Math.abs(sily.dlugosc - L) > 0.02 * L ? `Tabela kończy się w ${pl(sily.dlugosc)} m, a belka ma ${pl(L)} m. Porównuję to, co jest wspólne.` : null;
  return { tabela, przypadki, sily, odwrocM: odwroc, liczby: skrajne(sily, r, tabela.dokladnosc), problem };
}

const pl = (v: number) => plKrotko(v);

function wX(x: Float64Array, a: Float64Array, b: Float64Array, w: number): number {
  let i = 0;

  while (i < x.length - 1 && element(x, i) < w) i++;

  return element(a, i) + element(b, i);
}

interface PunktTabeli {
  readonly x: number;
  readonly Mmax: number;
  readonly Mmin: number;
}

const punktyTabeli = ({ x, Mmax, Mmin }: CudzeSily): PunktTabeli[] => x.map((v, i) => ({ x: v, Mmax: element(Mmax, i), Mmin: element(Mmin, i) }));

const najwiekszy = (punkty: readonly PunktTabeli[], moment: (p: PunktTabeli) => number): PunktTabeli | null =>
  punkty.reduce<PunktTabeli | null>((naj, p) => (moment(p) > (naj === null ? 0 : moment(naj)) ? p : naj), null);

const najblizszy = ([pierwszy, ...dalsze]: Niepusta<PunktTabeli>, cel: number): PunktTabeli => dalsze.reduce((a, p) => (Math.abs(p.x - cel) < Math.abs(a.x - cel) ? p : a), pierwszy);

/** Największy moment każdego przęsła i moment nad każdą podporą, w miejscach, które naprawdę są w tabeli. */
function skrajne(s: CudzeSily, r: Rachunek, dokladnosc: number): CudzaLiczba[] {
  const [pierwszy, ...dalsze] = punktyTabeli(s);

  if (!pierwszy) return [];

  const punkty: Niepusta<PunktTabeli> = [pierwszy, ...dalsze];
  const wynik: CudzaLiczba[] = [];

  const dodaj = (miejsce: PytanieOWynik['miejsce'], x: number, wartosc: number) => {
    if (Number.isFinite(wartosc) && Math.abs(wartosc) > 1e-6) wynik.push({ wielkosc: 'M', miejsce: { ...miejsce, x }, wartosc, dokladnosc });
  };

  // Kształt wykresu mówi więcej niż jego szczyt. W belce ciągłej jeden przypadek nie pokrywa się z obwiednią poza szczytem, więc tam bierzemy go tylko z obwiedni.
  const obwiednia = punkty.some((p) => p.Mmin !== p.Mmax);

  r.podzial.przesla.forEach((p, nr) => {
    const [od, dokad] = [element(r.x, p.od), element(r.x, p.do)];
    const naj = najwiekszy(punkty.filter((q) => q.x >= od && q.x <= dokad && Number.isFinite(q.Mmax)), (q) => q.Mmax);

    if (!naj) return;
    dodaj({ rodzaj: 'przeslo', nr }, naj.x, naj.Mmax);

    if (r.podpory.length === 2 || obwiednia) for (const u of [0.25, 0.5, 0.75]) {
      const cel = od + u * (dokad - od);
      const obok = najblizszy(punkty, cel);

      if (obok !== naj && Math.abs(obok.x - cel) < 0.1 * (dokad - od) && obok.Mmax > 0.2 * naj.Mmax) dodaj({ rodzaj: 'przeslo', nr }, obok.x, obok.Mmax);
    }
  });
  r.podpory.forEach((p, nr) => {
    const naj = najwiekszy(punkty.filter((q) => Math.abs(q.x - p.x) < 1e-3), (q) => -q.Mmin);

    if (naj) dodaj({ rodzaj: 'podpora', nr }, naj.x, naj.Mmin);
  });

  return wynik;
}

export function liczbyZPol(r: Rachunek, { wpisy, dodane }: Pick<StanRoznicy, 'wpisy' | 'dodane'>): { widoczne: KluczPytania[]; liczby: CudzaLiczba[] } {
  const widoczne = [...new Set([...domyslnePytania(r), ...dodane])];
  return { widoczne, liczby: widoczne.flatMap((k) => { const l = zWpisu(pytanieZ(k), wpisy[k] ?? ''); return l ? [l] : []; }) };
}
