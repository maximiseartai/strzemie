/** Liczby, o które pytamy silnik: z pól albo z tabeli ze schowka. */
import { czytajTabele, naLiczbe, ulozNaBelce, type CudzaLiczba, type CudzeSily, type PytanieOWynik, type Rachunek, type TabelaSil } from '@strzemie/silnik';
import { klucz, pytanieZ, type KluczPytania, type StanRoznicy } from './stan.ts';
import { plKrotko } from '@strzemie/silnik/zapis';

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
  return (['M', 'V', 'R', 'As', 'MRd', 'ugiecie', 'rysa'] as const).flatMap((wielkosc) => miejsca.filter((miejsce) => {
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
  const M = r.obwiednia({})!;
  // Kształt obu wykresów mówi, po której stronie tamten program rysuje plus. Sama liczba by nie wystarczyła, a wybór i tak widać na ekranie.
  const zgodnosc = (s: CudzeSily) => s.x.reduce((suma, x, i) => suma + (Number.isFinite(s.Mmax[i]!) ? (s.Mmax[i]! + s.Mmin[i]!) * wX(r.x, M.Mmax, M.Mmin, x) : 0), 0);
  const odwroc = odwrocM ?? zgodnosc(ulozNaBelce(tabela, false, wybrany)) < 0;
  const sily = ulozNaBelce(tabela, odwroc, wybrany);
  const L = r.projekt.belka.dlugosc;
  const problem = Math.abs(sily.dlugosc - L) > 0.02 * L ? `Tabela kończy się w ${pl(sily.dlugosc)} m, a belka ma ${pl(L)} m. Porównuję to, co jest wspólne.` : null;
  return { tabela, przypadki, sily, odwrocM: odwroc, liczby: skrajne(sily, r, tabela.dokladnosc), problem };
}

const pl = (v: number) => plKrotko(v);
function wX(x: Float64Array, a: Float64Array, b: Float64Array, w: number): number {
  let i = 0;
  while (i < x.length - 1 && x[i]! < w) i++;
  return a[i]! + b[i]!;
}

/** Największy moment każdego przęsła i moment nad każdą podporą, w miejscach, które naprawdę są w tabeli. */
function skrajne(s: CudzeSily, r: Rachunek, dokladnosc: number): CudzaLiczba[] {
  const wynik: CudzaLiczba[] = [];
  const dodaj = (rodzaj: 'przeslo' | 'podpora', nr: number, i: number, wartosc: number) => {
    if (i >= 0 && Number.isFinite(wartosc) && Math.abs(wartosc) > 1e-6) wynik.push({ wielkosc: 'M', miejsce: { rodzaj, nr, x: s.x[i]! }, wartosc, dokladnosc });
  };
  r.podzial.przesla.forEach((p, nr) => {
    const [od, doo] = [r.x[p.od]!, r.x[p.do]!];
    let naj = -1;
    s.x.forEach((x, i) => { if (x >= od && x <= doo && Number.isFinite(s.Mmax[i]!) && s.Mmax[i]! > (naj < 0 ? 0 : s.Mmax[naj]!)) naj = i; });
    dodaj('przeslo', nr, naj, s.Mmax[naj] ?? NaN);
    // Kształt wykresu mówi więcej niż jego szczyt. W belce ciągłej jeden przypadek nie pokrywa się z obwiednią poza szczytem, więc tam bierzemy go tylko z obwiedni.
    const obwiednia = s.Mmin.some((v, i) => v !== s.Mmax[i]);
    if (r.podpory.length === 2 || obwiednia) for (const u of [0.25, 0.5, 0.75]) {
      const cel = od + u * (doo - od);
      const i = s.x.reduce((a, x, k) => (Math.abs(x - cel) < Math.abs(s.x[a]! - cel) ? k : a), 0);
      if (i !== naj && Math.abs(s.x[i]! - cel) < 0.1 * (doo - od) && s.Mmax[i]! > 0.2 * s.Mmax[naj]!) dodaj('przeslo', nr, i, s.Mmax[i]!);
    }
  });
  r.podpory.forEach((p, nr) => {
    let naj = -1;
    s.x.forEach((x, i) => { if (Math.abs(x - p.x) < 1e-3 && s.Mmin[i]! < (naj < 0 ? 0 : s.Mmin[naj]!)) naj = i; });
    dodaj('podpora', nr, naj, s.Mmin[naj] ?? NaN);
  });
  return wynik;
}

export function liczbyZPol(r: Rachunek, { wpisy, dodane }: Pick<StanRoznicy, 'wpisy' | 'dodane'>): { widoczne: KluczPytania[]; liczby: CudzaLiczba[] } {
  const widoczne = [...new Set([...domyslnePytania(r), ...dodane])];
  return { widoczne, liczby: widoczne.flatMap((k) => { const l = zWpisu(pytanieZ(k), wpisy[k] ?? ''); return l ? [l] : []; }) };
}
