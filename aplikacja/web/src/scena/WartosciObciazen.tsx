/** Wartości obciążeń w próbie. Liczba zmienia się w tej samej klatce co długość strzałki, więc nie przechodzi przez Reacta. */
import { useLayoutEffect, useRef } from 'react';
import type { PerspectiveCamera } from 'three';
import { PISMO, rozsun, szerokoscTekstu } from '../ui/etykiety.ts';
import { rozstawPodpisy, WYSOKOSC } from './etykiety.ts';
import type { Most } from './most.ts';
import type { RosnaceObciazenie, Wyposazenie } from './obciazenia.ts';
import css from './scena.module.css';
import { naBelce, naEkran, type Cel } from './wskazanie.ts';
import { zKropka } from '@strzemie/silnik/zapis';

/** `--t-2` z tokenów. W wąskim obrazie podpisy są mniejsze, bo zabierają belce szerokość. */
const PISMO_TRESCI = 16;
const WASKI = 560;
const ODSTEP = 2;

interface Props {
  most: Most;
  cel: Cel;
  obciazenie: RosnaceObciazenie;
}

interface Napis {
  tekst: string;
  lewa: number;
  srodekY: number;
  szerokosc: number;
}

/**
 * Miejsce wybieramy raz, dla najdłuższych strzałek. Potem podpis już tylko jedzie za swoją strzałką, bo szukany w każdej klatce od nowa
 * przeskakiwałby z jednego końca belki na drugi. Przy małym obciążeniu, gdy strzałki są krótkie, podpisy stoją jeden nad drugim.
 */
export function ustawWartosci(cel: Cel, pelne: Wyposazenie, teraz: Wyposazenie, kamera: PerspectiveCamera, szer: number, wys: number): (Napis | null)[] {
  const pismo = szer < WASKI ? PISMO : PISMO_TRESCI;
  const szerokosc = (tekst: string) => Math.ceil(szerokoscTekstu(tekst, pismo)) + 8;
  const { rozpad } = cel.obraz;
  const naObrazie = (w: Wyposazenie) => w.etykiety.map(({ element, miejsca }) => miejsca.map(({ punkt, strona }) => ({ ...naEkran(naBelce(cel, w.elementy[element]!, punkt), kamera, szer, wys), strona })));
  const [najdalej, obecnie] = [naObrazie(pelne), naObrazie(teraz)];
  const pola = rozstawPodpisy(pelne.etykiety.map(({ element, tekst, miejsca }, i) => {
    const lezy = rozpad?.trzymaSie(pelne.elementy[element]!.kx ?? miejsca[0]!.punkt.x) ?? true;
    // Każde rosnące obciążenie ma swoją liczbę, choćby przysuniętą do brzegu obrazu.
    return { element, szerokosc: szerokosc(tekst), miejsca: najdalej[i]!, aktywny: lezy, ukryty: !lezy };
  }), szer, wys);
  const napisy = pola.map((pole, i): Napis | null => {
    if (!pole) return null;
    const [srodekX, srodekY] = [pole.lewa + pole.szerokosc / 2, pole.gora + pole.wysokosc / 2];
    const odleglosc = (k: number) => Math.hypot(najdalej[i]![k]!.x - srodekX, najdalej[i]![k]!.y - srodekY);
    const nr = najdalej[i]!.reduce((n, _, k) => (odleglosc(k) < odleglosc(n) ? k : n), 0);
    const [koniec, tu] = [najdalej[i]![nr]!, obecnie[i]![nr]!];
    const { tekst } = teraz.etykiety[i]!;
    const luz = pole.szerokosc - szerokosc(tekst);
    // Od strony strzałki podpis ma stały brzeg, a nad nią stały środek.
    const wyrownanie = koniec.strona === 'obok' ? (srodekX > koniec.x ? 0 : luz) : luz / 2;
    return { tekst, szerokosc: szerokosc(tekst), lewa: pole.lewa + tu.x - koniec.x + wyrownanie, srodekY: srodekY + tu.y - koniec.y };
  });
  const widoczne = napisy.filter((n) => n !== null);
  const obok = (a: Napis, b: Napis) => a.lewa < b.lewa + b.szerokosc + ODSTEP && b.lewa < a.lewa + a.szerokosc + ODSTEP;
  const wolne = new Set(widoczne);
  for (const pierwszy of widoczne) {
    if (!wolne.delete(pierwszy)) continue;
    const slupek = [pierwszy];
    for (const n of slupek) for (const q of wolne) if (obok(n, q)) { slupek.push(q); wolne.delete(q); }
    const srodki = rozsun(slupek.map((n) => ({ srodek: n.srodekY, rozmiar: WYSOKOSC })), 0, wys, ODSTEP);
    slupek.forEach((n, i) => { n.srodekY = srodki[i]!; });
  }
  return napisy;
}

export function WartosciObciazen({ most, cel, obciazenie }: Props) {
  const warstwa = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const rozstaw = () => {
      const el = warstwa.current;
      const obraz = el?.offsetParent;
      if (!el || !obraz || !most.kamera) return;
      el.toggleAttribute('data-waski', obraz.clientWidth < WASKI);
      const teraz = obciazenie.teraz();
      // Bez obciążenia nie ma strzałek, więc zera nie miałyby przy czym stać.
      const napisy = obciazenie.jest() ? ustawWartosci(cel, obciazenie.pelne, teraz, most.kamera, obraz.clientWidth, obraz.clientHeight) : [];
      [...el.children].forEach((wezel, i) => {
        const n = napisy[i];
        wezel.toggleAttribute('data-widoczna', Boolean(n));
        if (!n) return;
        wezel.textContent = n.tekst;
        (wezel as HTMLElement).style.transform = `translate(${zKropka(n.lewa)}px, ${zKropka(n.srodekY - WYSOKOSC / 2)}px)`;
      });
    };
    most.nakladki.add(rozstaw);
    return () => void most.nakladki.delete(rozstaw);
  }, [most, cel, obciazenie]);
  return (
    <div ref={warstwa} className={css.etykiety} data-rysunek="" aria-hidden>
      {obciazenie.pelne.etykiety.map((_, i) => <div key={i} className={css.etykieta} />)}
    </div>
  );
}
