import { UWAGA_O_PODZIALE, type CzescRysunku, type RodzajCzesci, type RysunekZbrojenia } from '@strzemie/silnik';
import { MM, ODSTEP, szerokoscWykazu, WIERSZE_NAGLOWKA, wnetrze, WYS_POZYCJI, WYS_WIERSZA, wysokoscWykazu, type Format } from '../prety/arkusz.ts';
import { rozmiarKresek, type RozmiarKresek } from '../prety/Kreski.tsx';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { wymagane } from '@strzemie/silnik/krotki';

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

const NAJMNIEJSZA_SKALA = Math.max(...SKALE);

const NAJWIEKSZY_PRZEKROJ_MM = { szerokosc: 95, wysokosc: 85 };

const NAJMNIEJSZA_CZYTELNA = 50;

const NAJMNIEJSZA_CZYTELNA_RZUTU = 100;

const NAJWIECEJ_CZESCI = 12;

const NAJWIEKSZY_PLAN_MM = { szerokosc: 90, wysokosc: 60 };

const SKALE_PLANU = [100, 200, 500, 1000, 2000, 5000] as const;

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

    const gdzie = [...kartki.slice(-1), nowa].flatMap((k) => {
      const p = polozNa(k.wolne, klocek);

      return p ? [{ k, p }] : [];
    })[0] ?? { k: nowa, p: { miejsce: { x: 0, y: 0 }, reszta: [] } };

    if (gdzie.k === nowa) kartki.push(nowa);
    gdzie.k.rzeczy.push({ klocek, x: gdzie.p.miejsce.x, y: gdzie.p.miejsce.y });
    gdzie.k.wolne = gdzie.p.reszta;
  }

  return kartki.map((k) => k.rzeczy);
}

const INTERLINIA = 1.4;

const ZAPAS_NA_LAMANIE = 1.12;

export function wysokoscUwag(uwagi: readonly string[], szerokosc: number): number {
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

const naKlocek = (czesc: CzescRysunku, skala: number): Klocek => ({ rodzaj: 'czesc', czesc, skala: MM / skala, ...rozmiarKresek(czesc.elementy, MM / skala) });

interface Widoki {
  readonly klocki: readonly Klocek[];
  readonly plan: ((pismo: number) => CzescRysunku) | null;
  readonly mieszczaSie: boolean;
}

function widokiW(r: RysunekZbrojenia, skala: number, kartka: RozmiarKresek): Widoki {
  let plan: Widoki['plan'] = null;

  const klocki = r.narysuj({ widok: pismoW(skala), przekroj: pismoW(skala) }).filter((c) => c.rodzaj === 'widok').flatMap((czesc) => {
    const caly = naKlocek(czesc, skala);
    const podzial = miesciSie(caly, kartka) ? null : czesc.podziel?.({ szerokosc: (kartka.szerokosc * skala) / MM, wysokosc: (kartka.wysokosc * skala) / MM, najwiecejCzesci: NAJWIECEJ_CZESCI });

    if (!podzial) return [caly];
    plan = podzial.plan;

    return podzial.czesci.map((q) => naKlocek(q, skala));
  });

  return { klocki, plan, mieszczaSie: klocki.every((k) => miesciSie(k, kartka)) };
}

function planNaKartce(plan: NonNullable<Widoki['plan']>): Klocek {
  const naj = { szerokosc: NAJWIEKSZY_PLAN_MM.szerokosc * MM, wysokosc: NAJWIEKSZY_PLAN_MM.wysokosc * MM };
  const wSkali = (skala: number): Klocek => naKlocek(plan(pismoW(skala)), skala);

  return wSkali(SKALE_PLANU.find((s) => miesciSie(wSkali(s), naj)) ?? wymagane(SKALE_PLANU.at(-1), 'skala planu'));
}

function skaleDoWyboru(pasujace: readonly number[], podzielone: ReadonlySet<number>): readonly number[] {
  const cale = pasujace.filter((s) => !podzielone.has(s));
  const czytelne = cale.filter((s) => s <= NAJMNIEJSZA_CZYTELNA);

  if (czytelne.length > 0) return czytelne;
  const wCzesciach = pasujace.filter((s) => podzielone.has(s) && s <= NAJMNIEJSZA_CZYTELNA_RZUTU);

  return cale.length > 0 && (wymagane(cale[0], 'całość') <= NAJMNIEJSZA_CZYTELNA_RZUTU || wCzesciach.length === 0) ? cale.slice(0, 1) : wCzesciach;
}

function wspolnaSkala(przekrojeW: (skala: number) => readonly Klocek[], kartka: RozmiarKresek): number {
  const samePodpisy = przekrojeW(NAJMNIEJSZA_SKALA);
  const [szerokosc, wysokosc] = [Math.min(NAJWIEKSZY_PRZEKROJ_MM.szerokosc * MM, kartka.szerokosc), Math.min(NAJWIEKSZY_PRZEKROJ_MM.wysokosc * MM, kartka.wysokosc)];
  const miejsce = samePodpisy.map((k): RozmiarKresek => ({ szerokosc: Math.max(szerokosc, k.szerokosc), wysokosc: Math.max(wysokosc, k.wysokosc) }));

  return SKALE.find((s) => przekrojeW(s).every((k, i) => { const m = miejsce[i];

    return m !== undefined && miesciSie(k, m); })) ?? NAJMNIEJSZA_SKALA;
}

export function zlozArkusz(r: RysunekZbrojenia, format: Format, wybrana: number | null): Arkusz {
  const kartka = wnetrze(format);
  const przekrojeW = (skala: number): Klocek[] => r.narysuj({ widok: pismoW(skala), przekroj: pismoW(skala) }).flatMap((c) => (c.rodzaj === 'przekroj' ? [naKlocek(c, skala)] : []));
  const widoki = new Map<number, ReturnType<typeof widokiW>>(SKALE.map((s) => [s, widokiW(r, s, kartka)]));
  const pasujace = SKALE.filter((s) => wymagane(widoki.get(s), 'widok').mieszczaSie);
  const skale: readonly number[] = pasujace.length > 0 ? pasujace : [NAJMNIEJSZA_SKALA];
  const skalaPrzekroju = wspolnaSkala(przekrojeW, kartka);

  const zloz = (s: number): NaKartce[][] => {
    const { klocki, plan } = wymagane(widoki.get(s), 'widok');

    return rozloz([...klocki, ...przekrojeW(skalaPrzekroju), ...(plan ? [planNaKartce(plan)] : []), ...czesciWykazu(plan ? { ...r, uwagi: [UWAGA_O_PODZIALE, ...r.uwagi] } : r, kartka.wysokosc)], kartka);
  };

  const podzielone = new Set(skale.filter((s) => wymagane(widoki.get(s), 'widok').plan !== null));
  const proby = (wybrana !== null && skale.includes(wybrana) ? [wybrana] : skaleDoWyboru(skale, podzielone)).map((s) => ({ s, kartki: zloz(s) }));
  const najlepsza = proby.reduce((a, b) => (koszt(b) < koszt(a) - 1e-9 ? b : a));

  return { skale, skala: { widok: najlepsza.s, przekroj: skalaPrzekroju }, kartki: najlepsza.kartki };
}
