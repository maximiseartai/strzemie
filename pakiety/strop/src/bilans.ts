/** Czy wszystko, co położono na stropie, dochodzi do gruntu. Lewa strona to same obciążenia, bez statyki, prawa to reakcje na końcu drogi. */
import { geometriaPrzekroju, type Obciazenie, type Plyta, type Projekt } from '@strzemie/silnik';
import { punktSztuki } from './graf.ts';
import { ciezarSlupa, type Sily, type SilySztuki } from './sily.ts';
import type { Slup } from './schemat.ts';
import { zKropka } from '@strzemie/silnik/zapis';

export interface Bilans {
  /** Charakterystyczne, wszystko naraz, kN. */
  polozono: { stale: number; zmienne: number };
  naGruncie: { stale: number; zmienne: number };
  /** Ile z tego idzie na ściany i inne podpory spoza teczki. */
  pozaTeczka: number;
  /** Podpory, z których ta sama siła idzie do kilku miejsc, jak na zajęciach, gdy jedno żebro zastępuje wszystkie. Wtedy strony nie mogą się równać. */
  powielone: { element: string; podpora: string; ile: number }[];
}

const stopnie = (kat = 0): number => Math.cos((kat * Math.PI) / 180);
const pionowo = (o: Obciazenie): number => ('kat' in o ? stopnie(o.kat) : 1) * ('pochylenie' in o ? stopnie(o.pochylenie) : 1);

/** Siła w dół z jednego obciążenia, tylko z części, która leży na belce, kN. */
function wypadkowa(o: Obciazenie, L: number): number {
  switch (o.rodzaj) {
    case 'sila': return o.x <= L ? o.P * pionowo(o) : 0;
    case 'liniowe': {
      if (o.x2 <= o.x1) return 0;
      const q = (x: number) => o.q1 + ((o.q2 - o.q1) * (x - o.x1)) / (o.x2 - o.x1);
      const [a, b] = [Math.max(0, o.x1), Math.min(L, o.x2)];
      return b > a ? ((q(a) + q(b)) / 2) * (b - a) * pionowo(o) : 0;
    }
    case 'pojazd': return o.osie.reduce((s, os) => (o.x + os.dx >= 0 && o.x + os.dx <= L ? s + os.P : s), 0);
    case 'moment':
    case 'skrecajacy':
    case 'skrecajace_liniowe':
    case 'temperatura': return 0;
    default: return o satisfies never;
  }
}

function naElemencie({ dokument: d, przekroje }: SilySztuki): { stale: number; zmienne: number } {
  if ('podstawa' in d) {
    const suma = (stale: boolean) => (d as Slup).obciazenia.filter((o) => (o.dzialanie === 'G') === stale).reduce((s, o) => s + o.N, 0);
    return { stale: suma(true) + ciezarSlupa(d as Slup), zmienne: suma(false) };
  }
  // Ciężar stopy razem z gruntem zna tylko silnik, a siły już go od niego wzięły.
  if (!('belka' in d)) return { stale: przekroje!.dol.uklad.stale.R - przekroje!.gora.uklad.stale.R, zmienne: 0 };
  const L = d.belka.dlugosc;
  const pole = 'rodzaj' in d ? (d as Plyta).grubosc * 1000 : geometriaPrzekroju((d as Projekt).przekroj).A;
  const suma = (stale: boolean) => d.obciazenia.filter((o) => (o.dzialanie === 'G') === stale).reduce((s, o) => s + wypadkowa(o, L), 0);
  return { stale: suma(true) + (d.ciezarWlasny ? pole * 1e-6 * d.materialy.ciezar * L : 0), zmienne: suma(false) };
}

/** Długość, na której płyta leży, w poprzek jej pasma, m. Bez belek pod spodem 1, bo wtedy liczymy samo pasmo. */
export function dlugoscPlyty({ sztuka }: SilySztuki, sily: Extract<Sily, { ok: true }>): number {
  const wgPodpory = new Map<string, number>();
  for (const p of sztuka.odchodzi) {
    const d = sily.sztuki.get(`${p.do.element}#${p.do.nr ?? 0}`)?.dokument as Projekt | undefined;
    if (d) wgPodpory.set(p.z.podpora, (wgPodpory.get(p.z.podpora) ?? 0) + d.belka.dlugosc);
  }
  return Math.max(0, ...wgPodpory.values()) || 1;
}

/** null = teczka z pętlą albo z elementem, którego nie da się policzyć. */
export function bilans(sily: Sily): Bilans | null {
  if (!sily.ok || sily.nieliczone.size > 0) return null;
  const wynik: Bilans = { polozono: { stale: 0, zmienne: 0 }, naGruncie: { stale: 0, zmienne: 0 }, pozaTeczka: 0, powielone: [] };
  for (const s of sily.sztuki.values()) {
    const plyta = s.sztuka.element.rodzaj === 'plyta';
    const mnoznik = plyta ? dlugoscPlyty(s, sily) : 1;
    const { stale, zmienne } = naElemencie(s);
    wynik.polozono.stale += mnoznik * stale;
    wynik.polozono.zmienne += mnoznik * zmienne;
    for (const { polaczenie, sila: { uklad } } of s.oddaje) {
      if (polaczenie) continue;
      const [G, Q] = [mnoznik * uklad.stale.R, mnoznik * [...uklad.pola.values()].reduce((a, p) => a + p.R, 0)];
      wynik.naGruncie.stale += G;
      wynik.naGruncie.zmienne += Q;
      if (s.sztuka.element.rodzaj !== 'stopa' && s.sztuka.element.rodzaj !== 'slup') wynik.pozaTeczka += G + Q;
    }
    const wgPodpory = Map.groupBy(s.sztuka.odchodzi, (p) => p.z.podpora);
    for (const [podpora, lista] of wgPodpory) {
      // Płyta może leżeć na kilku żebrach w jednej linii, jedno za drugim. To nie to samo co jedna siła w kilku miejscach.
      const obok = plyta && new Set(lista.map((p) => { const m = sily.polozenia.get(`${p.do.element}#${p.do.nr ?? 0}`)!; return zKropka(punktSztuki(m, 0).z, 3); })).size === lista.length;
      if (lista.length > 1 && !obok) wynik.powielone.push({ element: s.sztuka.element.id, podpora, ile: lista.length });
    }
  }
  return wynik;
}
