import type { CzescRysunku, RodzajCzesci, RysunekZbrojenia } from '@strzemie/silnik';
import { MM, ODSTEP, szerokoscWykazu, WIERSZE_NAGLOWKA, wnetrze, WYS_POZYCJI, WYS_WIERSZA, wysokoscWykazu, type Format } from '../prety/arkusz.ts';
import { rozmiarKresek, type RozmiarKresek } from '../prety/Kreski.tsx';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';

export type Klocek = RozmiarKresek & (
  | { readonly rodzaj: 'czesc'; readonly czesc: CzescRysunku; readonly skala: number }
  | { readonly rodzaj: 'wykaz'; readonly od: number; readonly do: number; readonly zSumami: boolean; readonly uwagi: readonly string[] }
);

export interface NaKartce {
  readonly klocek: Klocek;
  readonly x: number;
  readonly y: number;
}

export interface Arkusz {
  readonly skale: readonly number[];
  readonly skala: Readonly<Record<RodzajCzesci, number>>;
  readonly kartki: readonly (readonly NaKartce[])[];
}

const SKALE = [10, 20, 25, 50, 100, 200, 500] as const;

const NAJWIEKSZY_PRZEKROJ_MM = { szerokosc: 95, wysokosc: 85 };

const NAJMNIEJSZA_CZYTELNA = 50;

interface Wolne extends RozmiarKresek {
  readonly x: number;
  readonly y: number;
}

const miesciSie = (k: RozmiarKresek, w: RozmiarKresek): boolean => k.szerokosc <= w.szerokosc + 0.5 && k.wysokosc <= w.wysokosc + 0.5;

const zawiera = (a: Wolne, b: Wolne): boolean => a.x <= b.x && a.y <= b.y && a.x + a.szerokosc >= b.x + b.szerokosc && a.y + a.wysokosc >= b.y + b.wysokosc;

function wytnij(w: Wolne, z: Wolne): Wolne[] {
  const [wPrawo, wDol] = [z.x + z.szerokosc, z.y + z.wysokosc];
  const osobno = z.x >= w.x + w.szerokosc || wPrawo <= w.x || z.y >= w.y + w.wysokosc || wDol <= w.y;

  if (osobno) return [w];

  return [
    { ...w, szerokosc: z.x - w.x }, { ...w, x: wPrawo, szerokosc: w.x + w.szerokosc - wPrawo },
    { ...w, wysokosc: z.y - w.y }, { ...w, y: wDol, wysokosc: w.y + w.wysokosc - wDol },
  ].filter((q) => q.szerokosc > 0 && q.wysokosc > 0);
}

function polozNa(wolne: readonly Wolne[], k: RozmiarKresek): { miejsce: Wolne; reszta: Wolne[] } | null {
  const [miejsce] = wolne.filter((w) => miesciSie(k, w)).toSorted((a, b) => a.y - b.y || a.x - b.x);

  if (!miejsce) return null;
  const zajete = { x: miejsce.x, y: miejsce.y, szerokosc: k.szerokosc + ODSTEP, wysokosc: k.wysokosc + ODSTEP };
  const kawalki = wolne.flatMap((w) => wytnij(w, zajete));

  return { miejsce, reszta: kawalki.filter((w, i) => !kawalki.some((q, j) => q !== w && zawiera(q, w) && (!zawiera(w, q) || j < i))) };
}

interface ZajetaKartka {
  readonly rzeczy: NaKartce[];
  wolne: readonly Wolne[];
}

function rozloz(klocki: readonly Klocek[], kartka: RozmiarKresek): NaKartce[][] {
  const kartki: ZajetaKartka[] = [];

  for (const klocek of klocki) {
    const nowa: ZajetaKartka = { rzeczy: [], wolne: [{ x: 0, y: 0, ...kartka }] };
    const gdzie = [...kartki.slice(-1), nowa].map((k) => ({ k, p: polozNa(k.wolne, klocek) })).find(({ p }) => p !== null) ?? { k: nowa, p: { miejsce: { x: 0, y: 0 }, reszta: [] } };

    if (gdzie.k === nowa) kartki.push(nowa);
    gdzie.k.rzeczy.push({ klocek, x: gdzie.p!.miejsce.x, y: gdzie.p!.miejsce.y });
    gdzie.k.wolne = gdzie.p!.reszta;
  }

  return kartki.map((k) => k.rzeczy);
}

const INTERLINIA = 1.4;

const ZAPAS_NA_LAMANIE = 1.12;

function wysokoscUwag(uwagi: readonly string[], szerokosc: number): number {
  const wierszy = uwagi.reduce((s, u) => s + Math.ceil((ZAPAS_NA_LAMANIE * szerokoscTekstu(u, PISMO)) / szerokosc), 0);

  return uwagi.length > 0 ? ODSTEP + Math.ceil(wierszy * PISMO * INTERLINIA) : 0;
}

function czesciWykazu({ spis, uwagi }: RysunekZbrojenia, wysokosc: number): Klocek[] {
  const ile = spis.pozycje.length;
  const szerokosc = szerokoscWykazu(spis);
  const podSpodem = wysokoscUwag(uwagi, szerokosc);
  const naKartce = Math.floor((wysokosc - WIERSZE_NAGLOWKA * WYS_WIERSZA) / WYS_POZYCJI);
  const czesci: Klocek[] = [];

  for (let od = 0; od < ile;) {
    const calosc = wysokoscWykazu(ile - od, true) + podSpodem;
    const zSumami = calosc <= wysokosc || ile - od === 1;
    const dokad = zSumami ? ile : Math.min(od + naKartce, ile - 1);
    czesci.push({ rodzaj: 'wykaz', od, do: dokad, zSumami, uwagi: zSumami ? uwagi : [], szerokosc, wysokosc: zSumami ? calosc : wysokoscWykazu(dokad - od, false) });
    od = dokad;
  }

  return czesci;
}

const pismoW = (skala: number): number => (PISMO * skala) / MM;

interface Proba {
  readonly s: number;
  readonly kartki: readonly unknown[];
}

const koszt = ({ s, kartki }: Proba): number => kartki.length + Math.log2(s);

export function zlozArkusz(r: RysunekZbrojenia, format: Format, wybrana: number | null): Arkusz {
  const kartka = wnetrze(format);

  const czesciW = (skala: number, rodzaj: RodzajCzesci): Klocek[] => r.narysuj({ widok: pismoW(skala), przekroj: pismoW(skala) }).filter((c) => c.rodzaj === rodzaj)
    .map((czesc) => ({ rodzaj: 'czesc', czesc, skala: MM / skala, ...rozmiarKresek(czesc.elementy, MM / skala) }));

  const najwiekszy = { szerokosc: Math.min(NAJWIEKSZY_PRZEKROJ_MM.szerokosc * MM, kartka.szerokosc), wysokosc: Math.min(NAJWIEKSZY_PRZEKROJ_MM.wysokosc * MM, kartka.wysokosc) };
  const pasujace = SKALE.filter((s) => czesciW(s, 'widok').every((k) => miesciSie(k, kartka)));
  const skale = pasujace.length > 0 ? pasujace : [SKALE.at(-1)!];
  const skalaPrzekroju = SKALE.find((s) => czesciW(s, 'przekroj').every((k) => miesciSie(k, najwiekszy))) ?? SKALE.at(-1)!;
  const koniec = czesciWykazu(r, kartka.wysokosc);
  const czytelne = skale.filter((s) => s <= NAJMNIEJSZA_CZYTELNA);
  const zloz = (s: number): NaKartce[][] => rozloz([...czesciW(s, 'widok'), ...czesciW(skalaPrzekroju, 'przekroj'), ...koniec], kartka);
  const proby = (wybrana !== null && skale.includes(wybrana as (typeof SKALE)[number]) ? [wybrana] : czytelne.length > 0 ? czytelne : skale.slice(0, 1)).map((s) => ({ s, kartki: zloz(s) }));
  const najlepsza = proby.reduce((a, b) => (koszt(b) < koszt(a) - 1e-9 ? b : a));

  return { skale, skala: { widok: najlepsza.s, przekroj: skalaPrzekroju }, kartki: najlepsza.kartki };
}
