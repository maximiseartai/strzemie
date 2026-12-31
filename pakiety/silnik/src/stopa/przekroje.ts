/** Wytrzymałości obliczeniowe, wysokości użyteczne i odpór netto, czyli to, z czego korzystają zginanie, ścinanie, przebicie i zakotwienie. */
import type { KawalekPreta } from '../przekroj/kawalki.ts';
import { poleKola } from '../przekroj/prety.ts';
import { wspolczynnikiMaterialow } from '../sgn/sytuacje.ts';
import { tex, texKrotko as t } from '../sgn/wspolne.ts';
import { dlugoscZakotwienia, type DlugoscZakotwienia } from '../sgn/zakotwienie.ts';
import type { Krok, Sytuacja } from '../wyniki.ts';
import { drugi, KIERUNKI_STOPY, wymiarySlupa, wysokosc, type DaneStopy, type KierunekStopy, type WKierunkach } from './dane.ts';
import type { CiezarStopy, KombinacjaStopy } from './obciazenia.ts';
import { odporNa } from './odpor.ts';
import { calka, type Calka, type PunktRzutu, type RozkladNacisku } from './pole.ts';

export interface MaterialyStopy {
  fcd: number;
  fyd: number;
  gammaC: number;
}

export function materialyStopy({ beton, stal, parametry }: DaneStopy, sytuacja: Sytuacja, slad?: Krok[]): MaterialyStopy {
  const { gammaC, gammaS } = wspolczynnikiMaterialow(parametry, sytuacja);
  const fcd = (parametry.alfaCC * beton.fck) / gammaC;
  const fyd = stal.fyk / gammaS;
  slad?.push(
    { symbol: 'f_{cd}', nazwa: 'Wytrzymałość betonu', opis: 'Wytrzymałość charakterystyczna z zapasem bezpieczeństwa.', wynik: fcd, jednostka: 'MPa', punkt: '3.1.6 (3.15)',
      wzor: String.raw`f_{cd} = \frac{\alpha_{cc} \cdot f_{ck}}{\gamma_C}`, podstawienie: String.raw`\frac{${t(parametry.alfaCC)} \cdot ${t(beton.fck)}}{${t(gammaC)}}` },
    { symbol: 'f_{yd}', nazwa: 'Granica plastyczności stali', opis: 'Przy tym naprężeniu pręty zaczynają płynąć. Do wzorów na zbrojenie wchodzi f_yd, a nie f_yk.', wynik: fyd, jednostka: 'MPa', punkt: '3.2.7',
      wzor: String.raw`f_{yd} = \frac{f_{yk}}{\gamma_S}`, podstawienie: String.raw`\frac{${t(stal.fyk)}}{${t(gammaS)}}` },
  );
  return { fcd, fyd, gammaC };
}

/** Pręty jednego kierunku. `As` w mm² na całą szerokość stopy, `rozstaw` osiowy w mm. */
export interface PretyKierunku {
  liczba: number;
  srednica: number;
  As: number;
  rozstaw: number;
  /** Odległość osi pręta od spodu, mm. */
  a: number;
}

export function pretyStopy({ stopa: { rodzaj, stopnie: [podstawa], zbrojenie: z } }: Pick<DaneStopy, 'stopa'>): WKierunkach<PretyKierunku> {
  const prety = (k: KierunekStopy): PretyKierunku => {
    const { liczba, srednica } = z[k];
    return {
      liczba, srednica, As: liczba * poleKola(srednica), a: z.otulina + (z.dolem === k ? 0 : z[drugi(k)].srednica) + srednica / 2,
      // Pręty w poprzek ławy idą jeden za drugim także poza wyciętym metrem.
      rozstaw: rodzaj === 'lawa' && k === 'B' ? 1e3 / liczba : (podstawa![drugi(k)] * 1e3 - 2 * z.otulina - srednica) / (liczba - 1),
    };
  };
  return { L: prety('L'), B: prety('B') };
}

/** Zakotwienie dolnego pręta, tak jak w belce. Pręt leży nisko, w dobrych warunkach. @param sigmaSd brak = pręt w pełni wykorzystany */
export function zakotwieniePreta({ stopa, beton, stal, parametry }: DaneStopy, sytuacja: Sytuacja, kierunek: KierunekStopy, sigmaSd?: number): DlugoscZakotwienia {
  const { srednica, rozstaw } = pretyStopy({ stopa })[kierunek];
  const { otulina, zagiecie } = stopa.zbrojenie;
  return dlugoscZakotwienia({ beton, stal, projekt: { parametry: { ...parametry, ...wspolczynnikiMaterialow(parametry, sytuacja) } } }, srednica, {
    przyczepnosc: 'dobra', cd: Math.min(otulina, (rozstaw - srednica) / 2), zagiety: zagiecie !== undefined, ...(sigmaSd !== undefined && { sigmaSd }),
  });
}

/** Od końca do końca pręta, m od środka podstawy. Zagięcie w górę też kotwi, więc wydłuża pręt, 9.8.2.2(4). */
export function pretOdKoncaDoKonca({ stopnie: [podstawa], zbrojenie: { otulina, zagiecie = 0 } }: DaneStopy['stopa'], kierunek: KierunekStopy): KawalekPreta {
  const koniec = podstawa![kierunek] / 2 - (otulina - zagiecie) / 1e3;
  return { od: -koniec, do: koniec, lewy: 'wBelce', prawy: 'wBelce' };
}

/** Miejsce, w którym stopa jest utwierdzona: słup albo krawędź wyższego stopnia. */
export interface Podparcie {
  nazwa: string;
  /** Numer stopnia, który jest pod spodem. Słup stoi na ostatnim. */
  stopien: number;
  /** Boki, m, i czy to okrągły słup o tym promieniu. */
  bok: WKierunkach<number>;
  promien: number | null;
  /** Grubość betonu pod podparciem, mm. */
  h: number;
  /** Szerokość ściskanego betonu przy zginaniu w danym kierunku, m. */
  szerokosc: WKierunkach<number>;
}

/** Najpierw słup, potem stopnie od góry. Stopa płaska ma tylko słup. */
export function podparcia({ stopnie, slup }: DaneStopy['stopa']): Podparcie[] {
  const c = wymiarySlupa(slup);
  return stopnie.map((s, i): Podparcie => {
    const wyzszy = stopnie[i + 1];
    return {
      nazwa: wyzszy ? `Krawędź stopnia ${i + 2}` : 'Słup', stopien: i, bok: wyzszy ? { L: wyzszy.L, B: wyzszy.B } : { L: c.L, B: c.B },
      promien: !wyzszy && slup.ksztalt === 'kolo' ? slup.srednica / 2e3 : null, h: 1e3 * wysokosc({ stopnie: stopnie.slice(0, i + 1) }), szerokosc: { L: s.B, B: s.L },
    };
  }).toReversed();
}

/**
 * Odpór, który zgina i przebija stopę. Ciężar stopy i gruntu schodzi wprost w podłoże i niczego nie zgina, więc odejmuje się jego własny nacisk.
 * Tam, gdzie stopa się oderwała, zostaje sam ciężar i wynik jest ujemny: zgina stopę w dół i rozciąga górę.
 */
export interface OdporNetto {
  na(czesc: readonly PunktRzutu[]): Calka;
  /** Gdy cała podstawa dociska grunt, netto też jest płaszczyzną. null = część się oderwała. */
  plaszczyzna: RozkladNacisku | null;
}
export function odporNetto(dane: DaneStopy, ciezar: CiezarStopy, k: KombinacjaStopy): OdporNetto | null {
  const { odpor } = k.obliczeniowe.efektywne;
  if (!odpor) return null;
  const { L, B } = dane.stopa.stopnie[0]!;
  const g = k.gammaCiezaru;
  const pole = L * B;
  const { V, M } = k.obliczeniowe.naziomZmienny;
  const wlasny: RozkladNacisku = { p0: (g * (ciezar.razem - ciezar.wypor) + V) / pole, L: (12 * (g * ciezar.M.L + M.L)) / (pole * L * L), B: (12 * (g * ciezar.M.B + M.B)) / (pole * B * B) };
  if (odpor.udzial === 1) {
    const { p0, L: pL, B: pB } = odpor.plaszczyzna;
    const plaszczyzna = { p0: p0 - wlasny.p0, L: pL - wlasny.L, B: pB - wlasny.B };
    return { plaszczyzna, na: (czesc) => calka(plaszczyzna, czesc) };
  }
  return {
    plaszczyzna: null,
    na: (czesc) => {
      const [a, b] = [odporNa(odpor, czesc), calka(wlasny, czesc)];
      return { R: a.R - b.R, M: { L: a.M.L - b.M.L, B: a.M.B - b.M.B } };
    },
  };
}

export const KIERUNKI_PRACY = (dane: DaneStopy): readonly KierunekStopy[] => (dane.stopa.rodzaj === 'lawa' ? ['B'] : KIERUNKI_STOPY);

export const cm2 = (mm2: number): number => mm2 / 100;
export const liczba = (v: number, miejsca = 1): string => tex(v, miejsca);

export const naSiatceStopy = ({ stopa: { zbrojenie: { otulina, L, B } } }: Pick<DaneStopy, 'stopa'>): number => otulina + L.srednica + B.srednica;

export const naProstoWStopie = (dane: Pick<DaneStopy, 'stopa'>): number => dane.stopa.stopnie.reduce((s, { h }) => s + h * 1000, 0) - naSiatceStopy(dane);
