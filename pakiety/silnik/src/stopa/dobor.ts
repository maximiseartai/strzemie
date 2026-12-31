/**
 * Najmniejsza stopa płaska, która spełnia warunki. Rzut wynika z gruntu, wysokość z przebicia i ścinania, a pręty z momentu, dlatego idziemy
 * w tej kolejności: od najniższej stopy szukamy najmniejszego rzutu, a gdy beton nie wystarcza, stopa rośnie o 5 cm i rzut liczy się od nowa,
 * bo jest cięższa.
 */
import { poleKola } from '../przekroj/prety.ts';
import { drugi, wymiarySlupa, type DaneStopy, type KierunekStopy, type Stopa } from './dane.ts';
import { ciezarStopy, kombinacjeStopy } from './obciazenia.ts';
import { ocenGrunt, policzStope, sprawdzeniaGruntu, type WynikStopy } from './ocena.ts';
import { rozstawPretow } from './zginanie.ts';

export interface OpcjeDoboruStopy {
  /** Wymiary rzutu i wysokości co tyle, m. */
  modul: number;
  modulWysokosci: number;
  /** Dłuższy bok najwyżej tyle razy większy od krótszego. 1 = stopa kwadratowa. */
  proporcja: number;
  najwiekszyBok: number;
  najmniejszaWysokosc: number;
  srednice: readonly number[];
}
export const OPCJE_DOBORU_STOPY: OpcjeDoboruStopy = { modul: 0.1, modulWysokosci: 0.05, proporcja: 2, najwiekszyBok: 8, najmniejszaWysokosc: 0.3, srednice: [12, 16, 20, 25] };

export type DoborStopy = { ok: true; stopa: Stopa; wynik: WynikStopy } | { ok: false; powod: string };

/** Ile sztuk modułu mieści się w wymiarze, w górę. */
const wGoreDo = (v: number, modul: number): number => Math.ceil(v / modul - 1e-9);
const zaokraglij = (v: number): number => Math.round(v * 1e6) / 1e6;

export function dobierzStope(dane: DaneStopy, opcje: OpcjeDoboruStopy = OPCJE_DOBORU_STOPY, poKroku: () => void = () => undefined): DoborStopy {
  const { stopa } = dane;
  const zWymiarami = (L: number, B: number, h: number): DaneStopy => {
    const { poziomSil, ...reszta } = stopa;
    return { ...dane, stopa: { ...reszta, stopnie: [{ L, B, h }], ...(poziomSil !== undefined && { poziomSil: Math.max(poziomSil, h) }) } };
  };
  let powod = 'Grunt nie przeniesie tych sił nawet pod największą dozwoloną stopą. Posadów ją głębiej albo na palach.';
  for (let i = wGoreDo(opcje.najmniejszaWysokosc, opcje.modulWysokosci); i * opcje.modulWysokosci <= stopa.glebokosc + 1e-9; i++) {
    const h = zaokraglij(i * opcje.modulWysokosci);
    const rzut = najmniejszyRzut((L, B) => zWymiarami(L, B, h), dane, opcje, poKroku);
    if (!rzut) return { ok: false, powod };
    powod = 'Beton nie wystarcza nawet w stopie wysokiej na całą głębokość posadowienia. Posadów ją głębiej, powiększ słup albo weź mocniejszy beton.';
    const gotowa = zPretami(zWymiarami(rzut.L, rzut.B, h), opcje.srednice);
    if (gotowa) return { ok: true, ...gotowa };
  }
  return { ok: false, powod };
}

/**
 * Dla gruntu tuż pod spodem większa stopa nie jest gorsza, więc najmniejszą szerokość znajduje połowienie. Głębsza warstwa bywa gorsza pod większą
 * stopą, bo nacisk rozchodzi się wtedy mniej, dlatego od tej szerokości w górę sprawdzamy każdą po kolei.
 */
function najmniejszyRzut(stopaO: (L: number, B: number) => DaneStopy, dane: DaneStopy, { modul, proporcja, najwiekszyBok }: OpcjeDoboruStopy, poKroku: () => void): { L: number; B: number } | null {
  const { stopa: { rodzaj, slup, przesuniecie } } = dane;
  const c = wymiarySlupa(slup);
  const najmniej = (k: KierunekStopy) => wGoreDo(c[k] + 2 * Math.abs(przesuniecie[k]), modul);
  const najwiecej = Math.floor(najwiekszyBok / modul + 1e-9);

  const przekroczone = (nL: number, nB: number, zGlebszymi: boolean): boolean => {
    const d = stopaO(rodzaj === 'lawa' ? 1 : zaokraglij(nL * modul), zaokraglij(nB * modul));
    const kombinacje = kombinacjeStopy(d, ciezarStopy(d));

    return sprawdzeniaGruntu(d, ocenGrunt(d, kombinacje, zGlebszymi), kombinacje).some((s) => s.status === 'przekroczone');
  };

  const dobraPodSpodem = (nL: number, nB: number): boolean => !przekroczone(nL, nB, false);

  let naj: { nL: number; nB: number } | null = null;
  const lepsza = (nL: number, nB: number) => !naj || nL * nB < naj.nL * naj.nB || (nL * nB === naj.nL * naj.nB && Math.abs(nL - nB) < Math.abs(naj.nL - naj.nB));
  for (let nL = rodzaj === 'lawa' ? 1 : najmniej('L'); nL <= (rodzaj === 'lawa' ? 1 : najwiecej); nL++) {
    poKroku();
    let od = najmniej('B');
    let kon = najwiecej;
    if (rodzaj === 'stopa') {
      od = Math.max(od, Math.ceil(nL / proporcja - 1e-9));
      kon = Math.min(kon, Math.floor(nL * proporcja + 1e-9));
      // Szersza od dotychczasowej najlepszej już jej nie poprawi.
      if (naj) kon = Math.min(kon, Math.floor((naj.nL * naj.nB) / nL));
    }
    if (od > kon || !dobraPodSpodem(nL, kon)) continue;

    const najszersza = kon;

    while (od < kon) {
      const srodek = (od + kon) >> 1;
      if (dobraPodSpodem(nL, srodek)) kon = srodek; else od = srodek + 1;
    }
    while (kon <= najszersza && przekroczone(nL, kon, true)) kon++;
    if (kon <= najszersza && lepsza(nL, kon)) naj = { nL, nB: kon };
  }
  if (!naj) return null;
  const { nL, nB } = naj;
  return { L: rodzaj === 'lawa' ? 1 : zaokraglij(nL * modul), B: zaokraglij(nB * modul) };
}

/** Warunki, które zależą od prętów. Reszta mówi już, że stopa jest za niska. */
const OD_PRETOW = /^(zginanie|zakotwienie|minimum|rozstaw|odstep|rysy)Stopy-/;

const OD_POLACZENIA: ReadonlySet<string> = new Set(['stykSlupa', 'zakotwienieSlupa', 'zakladSlupa']);

const winaSlupa = ({ polaczenie: { styk } }: WynikStopy, id: string): boolean => styk.samSlup > 1 && OD_POLACZENIA.has(id);

/** Pręty do stopy o tych wymiarach. Przebicia nie ratujemy dodatkowymi prętami, bo pomagają mało, a wyższa stopa dużo. null = stopa jest za niska. */
function zPretami(dane: DaneStopy, srednice: readonly number[]): { stopa: Stopa; wynik: WynikStopy } | null {
  const w = dobierzPretyStopy(dane, srednice);
  return w && !w.wynik.sprawdzenia.some((s) => s.status === 'przekroczone' && !winaSlupa(w.wynik, s.id)) ? w : null;
}

/**
 * Najlżejsze pręty jednej średnicy, proste, a gdy się nie zakotwią albo są za krótkie na ścinanie, zagięte w górę. Wymiarów nie zmienia, więc grunt
 * i przebicie mogą zostać przekroczone. null = przy tej wysokości nie wystarczą żadne pręty.
 */
export function dobierzPretyStopy(dane: DaneStopy, srednice: readonly number[] = OPCJE_DOBORU_STOPY.srednice): { stopa: Stopa; wynik: WynikStopy } | null {
  const { stopa } = dane;
  const a = stopa.stopnie[0]!;
  const lawa = stopa.rodzaj === 'lawa';
  const { zagiecie: _, ...bezZagiecia } = stopa.zbrojenie;
  let najlepsze: { stopa: Stopa; wynik: WynikStopy } | null = null;
  for (const zagiecie of [undefined, zaokraglij(Math.max(0, a.h * 1e3 - 2 * stopa.zbrojenie.otulina))]) {
    let naj: { stopa: Stopa; wynik: WynikStopy; masa: number } | null = null;
    for (const srednica of srednice) {
      const zLiczba = (L: number, B: number): Stopa => ({ ...stopa, zbrojenie: { ...bezZagiecia, ...(zagiecie && { zagiecie }), L: { liczba: L, srednica }, B: { liczba: B, srednica } } });
      const ile = (k: KierunekStopy, As: number): number => {
        const { max } = rozstawPretow({ ...dane, stopa: zLiczba(2, 2) }, k);
        const ciagle = lawa && k === 'B';
        const szerokosc = a[drugi(k)] * 1e3 - (ciagle ? 0 : 2 * stopa.zbrojenie.otulina + srednica);
        return Math.max(2, Math.ceil(As / poleKola(srednica) - 1e-9), Math.ceil(szerokosc / max - 1e-9) + (ciagle ? 0 : 1));
      };
      let prety = { L: ile('L', 0), B: ile('B', 0) };
      for (let i = 0; i < 5; i++) {
        const nowa = zLiczba(prety.L, prety.B);
        const wynik = policzStope({ ...dane, stopa: nowa });
        if (!wynik.sprawdzenia.some((s) => s.status === 'przekroczone' && OD_PRETOW.test(s.id))) {
          const masa = wynik.prety.L.As * a.L + wynik.prety.B.As * a.B;
          if (!naj || masa < naj.masa * (1 - 1e-9)) naj = { stopa: nowa, wynik, masa };
          break;
        }
        const potrzebne = (k: KierunekStopy): number => {
          const z = wynik.zginanie[k];
          const minimum = wynik.sprawdzenia.find((s) => s.id === `minimumStopy-${k}`)!.granica * 100;
          const zakotwienie = wynik.zakotwienie[k];
          // Więcej prętów pomaga też zakotwieniu, bo każdy niesie wtedy mniej.
          const zapas = zakotwienie && zakotwienie.wytezenie > 1 && zakotwienie.dostepne > 0 ? Math.min(zakotwienie.wytezenie, 2) : 1;
          const naRysy = Math.min(wynik.rysy[k]?.wytezenie ?? 0, 2);

          return Math.max(z?.As ?? 0, minimum, zapas > 1 ? wynik.prety[k].As * zapas : 0, naRysy > 1 ? wynik.prety[k].As * naRysy : 0);
        };
        const [L, B] = [potrzebne('L'), potrzebne('B')];
        if (!Number.isFinite(L + B)) break;
        const nowe = { L: Math.max(prety.L, ile('L', L)), B: Math.max(prety.B, ile('B', B)) };
        const ciasno = (['L', 'B'] as const).some((k) => { const r = rozstawPretow({ ...dane, stopa: zLiczba(nowe.L, nowe.B) }, k); return r.wSwietle < r.min; });
        if (ciasno || (nowe.L === prety.L && nowe.B === prety.B)) break;
        prety = nowe;
      }
    }
    if (!naj) continue;
    najlepsze = { stopa: naj.stopa, wynik: naj.wynik };
    const zle = naj.wynik.sprawdzenia.filter((s) => s.status === 'przekroczone');
    // Proste pręty mogą być za krótkie, żeby pomagać przy ścinaniu. Zagięte mają zapas długości, więc próbujemy ich przed wyższą stopą.
    if (zle.length === 0 || zle.some((s) => s.id !== 'scinanieStopy') || naj.wynik.scinanie!.Asl > 0) break;
  }
  return najlepsze;
}
