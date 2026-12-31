/**
 * Droga siły do gruntu. Dla 1 kN położonego w jednym punkcie podłogi mówi, ile z niego przechodzi przez każdy styk, a obok podaje siłę,
 * którą ten styk przenosi z całego stropu. Udziały to rzędne linii wpływu reakcji, więc na gruncie dają razem jedność.
 */
import { liniaWplywu, rzedna, type LiniaWplywu, type Model, type Projekt } from '@strzemie/silnik';
import { kluczSztuki, podporyElementu, punktSztuki } from './graf.ts';
import { odpowiedz } from './odpowiedz.ts';
import { skrajneStyku, type Oddana, type Sily, type SilySztuki, type SkrajneStyku } from './sily.ts';
import type { Droga, Teczka } from './schemat.ts';

export interface StykDrogi {
  /** Połączenie, a null = podpora, za którą jest grunt albo ściana. */
  polaczenie: string | null;
  z: { element: string; nr: number; podpora: string };
  do: { element: string; nr: number } | null;
  /** Miejsce styku w rzucie, m. Pod płytą to miejsce na belce, w którym działa ta siła. */
  punkt: { x: number; z: number };
  /** Ile z 1 kN przechodzi tędy, kN. Ujemne = ten styk siła unosi. */
  udzial: number;
  /** Co styk przenosi z całego stropu, charakterystycznie, i w czym. */
  razem: SkrajneStyku;
  jednostka: 'kN' | 'kN/m';
}

export interface DrogaDoGruntu {
  /** Wszystkie styki, od góry stropu w dół. */
  styki: StykDrogi[];
  /** Najgrubszy strumień: na każdym poziomie styk z największym udziałem. To on świeci na bryle po kliknięciu. */
  glowna: StykDrogi[];
}

/** Mniejszy udział to już zaokrąglenie. */
const PROG = 1e-12;

/** null = w tym miejscu nie ma płyty albo stropu nie da się policzyć. */
export function drogaDoGruntu(teczka: Teczka, sily: Sily, punkt: { x: number; z: number }): DrogaDoGruntu | null {
  if (!sily.ok) return null;
  /** Siły z 1 kN, które stoją na każdej sztuce: miejsce od jej początku i wielkość. */
  const naSztukach = new Map<string, { t: number; P: number }[]>();
  const poloz = (klucz: string, t: number, P: number) => naSztukach.set(klucz, [...(naSztukach.get(klucz) ?? []), { t, P }]);
  const start = [...sily.sztuki.values()].find((s) => {
    const m = sily.polozenia.get(s.sztuka.klucz)!;
    return s.sztuka.element.rodzaj === 'plyta' && punkt.x >= m.x - 1e-9 && punkt.x <= m.x + s.sztuka.element.plyta.belka.dlugosc + 1e-9;
  });
  if (!start) return null;
  poloz(start.sztuka.klucz, punkt.x - sily.polozenia.get(start.sztuka.klucz)!.x, 1);

  const styki: StykDrogi[] = [];
  for (const s of sily.sztuki.values()) {
    const { klucz, element, nr } = s.sztuka;
    const stoi = naSztukach.get(klucz);
    if (!stoi) continue;
    const plyta = element.rodzaj === 'plyta';
    const m = sily.polozenia.get(klucz)!;
    /** Podpora oddaje siłę raz. Na zajęciach jedno żebro obciąża podciąg w kilku miejscach, a wtedy liczy się pierwsze. */
    const oddane = new Set<string>();
    for (const o of s.oddaje) {
      if (oddane.has(o.podpora)) continue;
      const linia = wplyw(teczka, s, o);
      const P = stoi.reduce((suma, q) => suma + q.P * (linia ? rzedna(linia, q.t).lewa : 1), 0);
      if (Math.abs(P) < PROG) continue;
      const cel = o.polaczenie && { element: o.polaczenie.do.element, nr: o.polaczenie.do.nr ?? 0 };
      const gdzie = plyta ? { x: m.x + o.x, z: punkt.z } : punktSztuki(m, o.x);
      if (cel) {
        const klucz2 = kluczSztuki(cel.element, cel.nr);
        const t = plyta ? punkt.z - sily.polozenia.get(klucz2)!.z : (o.polaczenie!.do.x ?? 0);
        const odbiorca = sily.sztuki.get(klucz2);
        // Siła doszła do elementu, którego nie da się policzyć, więc nikt nie wie, dokąd idzie dalej.
        if (!odbiorca) return null;
        // Płyta leży na kilku żebrach w jednej linii, a siła stoi tylko nad jednym z nich.
        const { dokument } = odbiorca;

        if (plyta && (t < -1e-9 || ('belka' in dokument && t > dokument.belka.dlugosc + 1e-9))) continue;
        poloz(klucz2, t, P);
      }
      oddane.add(o.podpora);
      styki.push({ polaczenie: o.polaczenie?.id ?? null, z: { element: element.id, nr, podpora: o.podpora }, do: cel, punkt: gdzie, udzial: P, razem: skrajneStyku(o.sila[teczka.ustawienia.skladanie]), jednostka: plyta ? 'kN/m' : 'kN' });
    }
  }

  const glowna: StykDrogi[] = [];
  const najgrubszy = (element: string, nr: number): StykDrogi | undefined =>
    styki.filter((q) => q.z.element === element && q.z.nr === nr).reduce<StykDrogi | undefined>((a, b) => (!a || b.udzial > a.udzial + PROG ? b : a), undefined);
  for (let styk = najgrubszy(start.sztuka.element.id, start.sztuka.nr); styk; styk = styk.do ? najgrubszy(styk.do.element, styk.do.nr) : undefined) glowna.push(styk);
  return { styki, glowna };
}

const linie = new WeakMap<Model, Map<string, LiniaWplywu | null>>();

/** Linia wpływu reakcji tej podpory. null = słup i stopa oddają wszystko, co dostają. */
function wplyw({ ustawienia }: Teczka, { sztuka, dokument }: SilySztuki, { podpora, polaczenie }: Oddana): LiniaWplywu | null {
  if (podporyElementu(sztuka.element).length === 0) return null;
  const droga: Droga = polaczenie?.droga ?? ustawienia.droga;
  const o = odpowiedz(dokument as Projekt, droga, []);
  if (!o.ok) return null;
  const wgPodpory = linie.get(o.model) ?? new Map<string, LiniaWplywu | null>();
  linie.set(o.model, wgPodpory);
  if (!wgPodpory.has(podpora)) wgPodpory.set(podpora, liniaWplywu(o.model, { rodzaj: 'R', idPodpory: podpora }));
  return wgPodpory.get(podpora)!;
}
