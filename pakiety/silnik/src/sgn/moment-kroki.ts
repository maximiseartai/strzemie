import { coZmienia, liczbyW } from '../co-zmienia.ts';
import { ID_CIEZARU_WLASNEGO, ID_OSIADANIA, TABELA_ODDZIALYWAN } from '../dane/oddzialywania.ts';
import { ciag, czlon, Liczba, podstaw, takze, Wybor, wpisz, type Czlon, type Podstawione, type ZrodloLiczby } from '../liczba.ts';
import type { Model } from '../model.ts';
import { przypadkiPodstawowe, type Przypadek } from '../statyka/belka.ts';
import { wyszukiwarka } from '../statyka/kombinacje.ts';
import { momentUtwierdzenia, momentW, W_LICU } from '../statyka/moment-podporowy.ts';
import type { Obwiednia } from '../wyniki.ts';
import { kotwica, przebuduj, przekrojBelki, type Kotwica } from './miejsce.ts';
import { pl, type Strona } from './wspolne.ts';

export interface SzukanyMoment {
  readonly model: Model;
  readonly przypadki: readonly Przypadek[];
  readonly obwiednia: Pick<Obwiednia, 'Mmin' | 'Mmax'>;
  readonly strona: Strona;
  readonly x: number;
  readonly zasieg_m: number;
  readonly MEd: number;
}

interface Skutek {
  readonly gdzie: Kotwica;
  readonly x: number;
  readonly wPrzypadkach: (model: Model, przypadki: readonly Przypadek[]) => Float64Array;
}

interface Czesc {
  readonly dzialanie: Przypadek['dzialanie'];
  readonly mnoznik: number;
  readonly wgObciazen: Map<string, number[]>;
}

export interface MomentZeZrodlami extends Podstawione {
  readonly gdzie: string;
  readonly x: number;
}

const DOKLADNIE = 1e-9;

const tyleSamo = (a: number, b: number): boolean => Math.abs(a - b) <= DOKLADNIE * Math.max(1, Math.abs(a), Math.abs(b));

const PRZYPADEK_WYJATKOWY = { norma: 'EC0:2004', punkt: '6.4.3.3 (6.11)' } as const;

const TABLICA_PSI = { norma: 'EC0:2004', punkt: 'tabl. A1.1' } as const;

const wprost = (gdzie: Kotwica, x: number): Skutek => ({ gdzie, x, wPrzypadkach: (m, q) => Float64Array.from(q, (p) => momentW(m.x, p.sily.M, p.sily.V, gdzie.wModelu(m))) });

function skutkiWStacji({ model, strona }: SzukanyMoment, i: number): readonly Skutek[] {
  const x = model.x[i]!;
  const nr = strona === 'gora' ? model.strefyPodpor.findIndex((s) => x >= s.od - DOKLADNIE && x <= s.do + DOKLADNIE) : -1;
  const strefa = model.strefyPodpor[nr];
  const gdzie = kotwica(model, x);

  if (!strefa) return [wprost(gdzie, x)];

  if (strefa.zasada === 'wierzcholek') {
    return [{
      gdzie, x,
      wPrzypadkach: (m, q) => {
        const s = m.strefyPodpor[nr];
        const [t, miejsce] = [s ? s.do - s.od : Number.NaN, gdzie.wModelu(m)];

        return Float64Array.from(q, (p) => momentW(m.x, p.sily.M, p.sily.V, miejsce) + ((p.reakcje.find((r) => r.idPodpory === s?.id)?.R ?? 0) * Math.max(0, t / 2 - Math.abs(miejsce - (s?.x ?? 0))) ** 2) / (2 * t));
      },
    }];
  }

  const lica = [strefa.od, strefa.do].map((lico) => wprost(kotwica(model, lico), lico));

  const utwierdzone = (['lewe', 'prawe'] as const).flatMap((bok): Skutek[] => {
    const przeslo = strefa[bok];

    if (!przeslo) return [];
    const lico = kotwica(model, przeslo.odLica);

    return [{
      gdzie: { ...lico, opis: `${lico.opis}, przy pełnym utwierdzeniu` }, x: przeslo.odLica,
      wPrzypadkach: (m, q) => {
        const nowe = m.strefyPodpor[nr]?.[bok];

        return Float64Array.from(q, (p) => (nowe ? W_LICU * momentUtwierdzenia(m.x, p.sily, nowe) : Number.NaN));
      },
    }];
  });

  return [...lica, ...utwierdzone, wprost(gdzie, x)];
}

function rozloz(szukany: SzukanyMoment, skutek: Skutek): readonly Czesc[] | null {
  const { model, przypadki, strona, MEd } = szukany;
  const znak = strona === 'dol' ? 1 : -1;
  const skutki = skutek.wPrzypadkach(model, przypadki).map((M) => znak * M);
  const mnozniki = new Float64Array(przypadki.length);
  wyszukiwarka(model, przypadki, 'sgn').uklad(skutki, mnozniki);

  if (!tyleSamo(skutki.reduce((suma, M, k) => suma + mnozniki[k]! * M, 0), MEd)) return null;
  const czesci = new Map<string, Czesc>();

  przypadki.forEach(({ dzialanie, idObciazenia }, k) => {
    const mnoznik = mnozniki[k]!;

    if (mnoznik === 0 || Math.abs(skutki[k]!) <= DOKLADNIE) return;
    const klucz = `${dzialanie}|${mnoznik}`;
    const czesc = czesci.get(klucz) ?? { dzialanie, mnoznik, wgObciazen: new Map<string, number[]>() };
    czesci.set(klucz, czesc);
    czesc.wgObciazen.set(idObciazenia, [...(czesc.wgObciazen.get(idObciazenia) ?? []), k]);
  });

  return [...czesci.values()];
}

const zTablicyPsi = (wartosc: number): Liczba => Liczba.zNormy(wartosc, TABLICA_PSI);

function mnoznikZNormy({ projekt, sytuacja }: Model, { dzialanie, mnoznik }: Czesc): Czlon {
  const p = Liczba.dane(projekt).parametry;
  const psi = TABELA_ODDZIALYWAN[dzialanie].psi;

  const mozliwe: readonly (readonly Liczba[])[] = sytuacja === 'wyjatkowa'
    ? [[Liczba.zNormy(1, PRZYPADEK_WYJATKOWY)], ...(psi ? [[zTablicyPsi(psi.psi1)], [zTablicyPsi(psi.psi2)]] : [])]
    : dzialanie === 'G' ? [[p.gammaGsup], [p.gammaGinf], [p.ksi, p.gammaGsup]]
      : [[p.gammaQ], ...(psi ? [[zTablicyPsi(psi.psi0), p.gammaQ]] : []), [Liczba.zNormy(1, PRZYPADEK_WYJATKOWY)]];

  const czynniki = mozliwe.find((lista) => tyleSamo(lista.reduce((iloczyn, l) => iloczyn * l.wartosc, 1), mnoznik)) ?? [Liczba.zRachunku('Współczynnik kombinacji', mnoznik, '', () => [])];
  const [pierwszy, ...reszta] = czynniki.map((l) => wpisz(l, 2));

  return ciag([pierwszy!, ...reszta], String.raw` \cdot `);
}

function nazwaObciazenia({ projekt }: Model, id: string, przypadek: Przypadek): string {
  if (id === ID_CIEZARU_WLASNEGO) return '„Ciężar własny”';

  if (id === ID_OSIADANIA) return '„Osiadanie podpór”';

  const o = projekt.obciazenia.find((q) => q.id === id);
  const nazwa = o?.nazwa.trim() || TABELA_ODDZIALYWAN[przypadek.dzialanie].nazwa;

  return o && 'x' in o ? `„${nazwa}” w x = ${pl(o.x, 2)} m` : `„${nazwa}”`;
}

const zalezyOdSztywnosci = ({ belka }: Model['projekt']): boolean => belka.podpory.some((p) => p.osiadanie !== 0 || Object.values(p.wiezy).some((w) => Object(w) === w));

function kandydaci({ projekt }: Model, id: string, { gdzie }: Skutek): readonly Liczba[] {
  const dane = Liczba.dane(projekt);
  const nr = projekt.obciazenia.findIndex((o) => o.id === id);

  return [...liczbyW(dane.belka), ...gdzie.dane, ...(nr >= 0 ? liczbyW(dane.obciazenia[nr]!) : []), ...liczbyW(dane.przekroj), dane.materialy.ciezar];
}

function zrodlaObciazenia({ model, przypadki }: SzukanyMoment, id: string, ktore: readonly number[], skutek: Skutek): readonly ZrodloLiczby[] {
  const { projekt } = model;

  if (przypadki.some((p) => p.zUkladu)) return [];

  const wybrane = new Map(kandydaci(model, id, skutek).map((l) => [l.pochodzenie.rodzaj === 'dane' ? l.pochodzenie.sciezka.join('.') : '', l]));

  const znalezione = coZmienia(projekt, [...wybrane.values()], (p) => {
    const m = przebuduj(model, p);
    const nowe = przypadkiPodstawowe(m);

    if (!nowe.ok || nowe.wartosc.length !== przypadki.length) return [Number.NaN];
    const M = skutek.wPrzypadkach(m, nowe.wartosc);

    return [ktore.reduce((suma, k) => suma + M[k]!, 0)];
  }).flat();

  return zalezyOdSztywnosci(projekt) ? [...znalezione, Wybor.zPola(Liczba.dane(projekt).materialy, 'beton')] : znalezione;
}

function czescMomentu(szukany: SzukanyMoment, skutek: Skutek, { dzialanie, wgObciazen }: Czesc): Liczba {
  const { model, przypadki, strona } = szukany;
  const znak = strona === 'dol' ? 1 : -1;
  const M = skutek.wPrzypadkach(model, przypadki);

  const obciazenia = [...wgObciazen].map(([id, ktore]) => {
    const wartosc = znak * ktore.reduce((suma, k) => suma + M[k]!, 0);

    return Liczba.zRachunku(`Moment od obciążenia ${nazwaObciazenia(model, id, przypadki[ktore[0]!]!)}`, wartosc, 'kNm', () => zrodlaObciazenia(szukany, id, ktore, skutek));
  });

  if (obciazenia.length === 1) return obciazenia[0]!;

  const razem = obciazenia.reduce((suma, l) => suma + l.wartosc, 0);
  const nazwa = dzialanie === 'G' ? `Moment od obciążeń stałych, które go ${razem < 0 ? 'zmniejszają' : 'zwiększają'}` : `Moment od obciążeń: ${TABELA_ODDZIALYWAN[dzialanie].nazwa}`;

  return Liczba.zRachunku(nazwa, razem, 'kNm', obciazenia);
}

function stacje({ model: { x }, obwiednia, strona, x: x0, zasieg_m, MEd }: SzukanyMoment): readonly number[] {
  const wartosc = (i: number): number => (strona === 'dol' ? obwiednia.Mmax[i]! : -obwiednia.Mmin[i]!);
  const pasujace = [...x.keys()].filter((i) => Math.abs(x[i]! - x0) <= zasieg_m + DOKLADNIE && tyleSamo(wartosc(i), MEd));

  return pasujace.toSorted((a, b) => Math.abs(x[a]! - x0) - Math.abs(x[b]! - x0));
}

export function momentZeZrodlami(szukany: SzukanyMoment): MomentZeZrodlami | null {
  for (const i of stacje(szukany)) {
    for (const skutek of skutkiWStacji(szukany, i)) {
      const czesci = rozloz(szukany, skutek);

      if (!czesci || czesci.length === 0) continue;

      const czlony = czesci.map((czesc) => {
        const M = czescMomentu(szukany, skutek, czesc);

        return M.wartosc < 0 ? czlon`${mnoznikZNormy(szukany.model, czesc)} \cdot (${wpisz(M, 2)})` : czlon`${mnoznikZNormy(szukany.model, czesc)} \cdot ${wpisz(M, 2)}`;
      });

      const [pierwszy, ...reszta] = czlony;

      return { ...podstaw`${ciag([pierwszy!, ...reszta], ' + ')}${takze([przekrojBelki(szukany.model, skutek.x, skutek.gdzie)])}`, gdzie: skutek.gdzie.opis, x: skutek.x };
    }
  }

  return null;
}
