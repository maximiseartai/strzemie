/** Liczby poprawiane tam, gdzie stoją: wymiar całości, odległość okna od krawędzi i wartość obciążenia. */
import { usePowierzchnia, zakonczGestPowierzchni, zmienPowierzchnie } from '../stan/powierzchnia.ts';
import { useKamera } from '../kamera/ekran.ts';
import { bezZer } from '../uklad/rozmieszczenie.ts';
import { czytajLiczby } from '../uklad/wpisy.ts';
import { obszar, obszarOtworu, rozsun, ustawOtwor, zmienObciazenie, type Obciazenie } from '@strzemie/edycja/powierzchnia';
import { naEkran } from './przestrzen.ts';
import type { Podpis } from './rozmieszczenie.ts';
import { ekran, ustaw } from './stan.ts';
import { obciazeniaZ } from './czesci.ts';
import { wymagane } from '@strzemie/silnik/krotki';

let pole: HTMLInputElement | null = null;
export const podlaczPole = (p: HTMLInputElement | null): void => { pole = p; };

export function zatwierdzWpis(): boolean {
  const { wpis } = ekran();
  if (!wpis) return false;
  const tekst = pole?.value ?? '';
  ustaw({ wpis: null });
  const liczby = czytajLiczby(tekst);
  if (liczby.length === 0 || (wpis.bezZmian && tekst === wpis.tekst)) return false;
  wpis.zatwierdz(liczby);
  zakonczGestPowierzchni();

  return true;
}

const wartosc = (o: Obciazenie): { v: number; jednostka: string } => (o.rodzaj === 'sila' ? { v: o.P, jednostka: 'kN' } : { v: o.q, jednostka: o.rodzaj === 'powierzchniowe' ? 'kN/m²' : 'kN/m' });
export const zWartoscia = (o: Obciazenie, v: number): Obciazenie => ('P' in o ? { ...o, P: v } : { ...o, q: v });
export { wartosc as wartoscObciazenia };

/** @param tekst pierwsza cyfra, gdy to ona otworzyła pole */
export function otworzWpis({ cel, pole: p }: Pick<Podpis, 'cel' | 'pole'>, tekst?: string): void {
  const [x, y] = [(p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2];
  const wspolne = { x, y, bezZmian: tekst === undefined };
  if (cel.co === 'wartosc') {
    const o = obciazeniaZ(wymagane(usePowierzchnia.getState().powierzchnia, 'otwarta tarcza albo płyta')).find((v) => v.id === cel.id);
    if (!o) return;
    const { v, jednostka } = wartosc(o);
    return ustaw({
      wpis: {
        ...wspolne, jednostka, nazwa: 'Wartość', tekst: tekst ?? bezZer(v, 3), zatwierdz: ([nowa]) => {
          if (nowa === undefined) return;
          zmienPowierzchnie((s) => zmienObciazenie(s, cel.id, (q) => zWartoscia(q, nowa)));
          // Następne będzie takie samo, bo w zadaniach wartości się powtarzają.
          ustaw(o.rodzaj === 'sila' ? { sila: nowa } : { rozlozone: nowa });
        },
      },
    });
  }
  ustaw({
    wpis: {
      ...wspolne, jednostka: 'm', nazwa: 'Wymiar', tekst: tekst ?? bezZer(cel.wartosc, 3), zatwierdz: ([nowa]) => {
        if (nowa === undefined || !(nowa >= 0)) return;
        zmienPowierzchnie((s) => {
          if (cel.co === 'wymiar') return nowa > 0.1 ? rozsun(s, cel.os, cel.odcinek, nowa) : s;
          const o = s.otwory.find((v) => v.id === cel.id);
          if (!o) return s;
          const [t, c] = [obszarOtworu(o), obszar(s.obrys)];
          // Odległość liczy się od najbliższego betonu, a okno przesuwa się o tyle, o ile ona się zmieniła.
          const d = nowa - cel.wartosc;
          switch (cel.pole) {
            case 'x': return ustawOtwor(s, cel.id, { x: t.x0 - c.x0 + d });
            case 'doPrawej': return ustawOtwor(s, cel.id, { x: t.x0 - c.x0 - d });
            case 'y': return ustawOtwor(s, cel.id, { y: t.y0 - c.y0 + d });
            case 'doGory': return ustawOtwor(s, cel.id, { y: t.y0 - c.y0 - d });
            case 'b': return ustawOtwor(s, cel.id, { b: nowa });
            case 'h': return ustawOtwor(s, cel.id, { h: nowa });
            default: return cel.pole satisfies never;
          }
        });
      },
    },
  });
}

/** Wymiary rysowanego kształtu z klawiatury: „5,4 3” to prostokąt, a jedna liczba krawędź w stronę kursora. */
export function otworzWymiaryPiora(tekst: string, postaw: (dx: number, dy: number | null) => void): boolean {
  const { pioro, cel } = ekran();
  const p = usePowierzchnia.getState().powierzchnia;
  const od = pioro.at(-1);
  if (!p || !od) return false;
  const [x, y] = naEkran(p, useKamera.getState())(cel ?? od);
  ustaw({ wpis: { x, y: y - 40, tekst, jednostka: 'm', nazwa: 'Wymiary', bezZmian: false, zatwierdz: ([a, b]) => { if (a !== undefined && a !== 0) postaw(a, b ?? null); } } });
  return true;
}
