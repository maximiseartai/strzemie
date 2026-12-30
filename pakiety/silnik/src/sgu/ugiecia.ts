/** Ugięcia wg 7.4: porównanie z L/n w każdym przęśle i na każdym wsporniku oraz metoda smukłości L/d jako informacja. */
import { pracujacy, type Model } from '../model.ts';
import { tex, wysokoscUzyteczna, polePretow, type Strona } from '../sgn/wspolne.ts';
import { podzialZginania, podzialZginaniaWBok, type Odcinek } from '../statyka/uklad.ts';
import type { Krok, Tablica } from '../wyniki.ts';

/** Ugięcie stacji `i` względem cięciwy przęsła, mm, a na wsporniku względem podpory. Osiadanie podpór go nie zmienia. */
export function odCieciwy(x: Tablica, ugiecie: Tablica, { od, do: do_, dlugosc, rodzaj }: Odcinek, i: number): number {
  const wLewo = rodzaj === 'wspornikLewy' ? ugiecie[do_]! : ugiecie[od]!;
  const wPrawo = rodzaj === 'wspornikPrawy' ? ugiecie[od]! : ugiecie[do_]!;
  return ugiecie[i]! - wLewo - ((wPrawo - wLewo) * (x[i]! - x[od]!)) / dlugosc;
}

/** Kształt wygiętego w górę szalunku: parabola w przęśle, a na wsporniku parabola rosnąca od podpory. Od 0 do 1. */
function ksztaltStrzalki(x: Tablica, { od, dlugosc, rodzaj }: Odcinek, i: number): number {
  const t = (x[i]! - x[od]!) / dlugosc;
  return rodzaj === 'przeslo' ? 4 * t * (1 - t) : rodzaj === 'wspornikPrawy' ? t * t : (1 - t) ** 2;
}

export interface UgieciePrzesla {
  /** Numer części belki od lewej, licząc wsporniki. */
  numer: number;
  odcinek: Odcinek;
  /** Rozpiętość do porównania z L/n, m. Dla wspornika podwójna długość. */
  L: number;
  /** Stacja największego ugięcia. */
  stacja: number;
  /**
   * Największe ugięcie względem cięciwy łączącej podpory, mm. Ujemne = w górę. Strzałka odwrotna jest już odjęta.
   * W belce, która wygina się też w bok, to ugięcie wypadkowe, bez znaku.
   */
  w: number;
  granica: number;
  /** Składowe ugięcia wypadkowego w tym miejscu, mm. Tylko w belce, która wygina się w bok. */
  skladowe?: { pion: number; bok: number };
}

/** Część belki między podporami trzymającymi ją w bok, w której leży stacja. */
export function odcinekWBok(model: Model): (i: number) => Odcinek | null {
  const podzial = podzialZginaniaWBok(model);
  return (i) => (podzial.ok ? podzial.wartosc.odcinki.find((o) => i >= o.od && i <= o.do) ?? null : null);
}

/** Ugięcie stacji `i` po odjęciu strzałki odwrotnej, mm. W belce, która wygina się też w bok, wypadkowe. */
export function ugiecieWMiejscu(model: Model, odcinek: Odcinek, i: number, ugiecie: Tablica, strzalka: number, bok?: Tablica | null): number {
  const pion = odCieciwy(model.x, ugiecie, odcinek, i) - strzalka * ksztaltStrzalki(model.x, odcinek, i);
  const boczny = bok ? odcinekWBok(model)(i) : null;
  return bok ? Math.hypot(pion, boczny ? odCieciwy(model.x, bok, boczny, i) : 0) : pion;
}

/**
 * @param strzalka o ile szalunek jest wygięty w górę, mm
 * @param bok ugięcie w bok, mm. Norma nie odróżnia kierunków, więc z granicą porównujemy ugięcie wypadkowe, co jest przyjęciem własnym.
 */
export function ugieciaPrzesel(model: Model, ugiecie: Tablica, strzalka = 0, bok?: Tablica | null): { przesla: UgieciePrzesla[]; wykorzystanie: Tablica } {
  const { x, projekt: { parametry } } = model;
  const wykorzystanie = new Float64Array(x.length);
  const podzial = podzialZginania(model);
  if (!podzial.ok) return { przesla: [], wykorzystanie };
  const wBok = bok ? odcinekWBok(model) : null;
  const przesla = podzial.wartosc.odcinki.map((odcinek, k): UgieciePrzesla => {
    const { od, do: do_, dlugosc, rodzaj } = odcinek;
    const L = rodzaj === 'przeslo' ? dlugosc : 2 * dlugosc;
    const granica = (L * 1000) / parametry.ugiecieGraniczne;
    let stacja = od;
    let w = 0;
    let skladowe: { pion: number; bok: number } | undefined;
    for (let i = od; i <= do_; i++) {
      let wzgledne = odCieciwy(x, ugiecie, odcinek, i) - strzalka * ksztaltStrzalki(x, odcinek, i);
      if (wBok) {
        const boczny = wBok(i);
        const poziome = boczny ? odCieciwy(x, bok!, boczny, i) : 0;
        const wypadkowe = Math.hypot(wzgledne, poziome);
        if (wypadkowe > Math.abs(w)) skladowe = { pion: wzgledne, bok: poziome };
        wzgledne = wypadkowe;
      }
      wykorzystanie[i] = Math.abs(wzgledne) / granica;
      if (Math.abs(wzgledne) > Math.abs(w)) {
        w = wzgledne;
        stacja = i;
      }
    }
    return { numer: k + 1, odcinek, L, stacja, w, granica, ...(skladowe && { skladowe }) };
  });
  return { przesla, wykorzystanie };
}

/**
 * Podstawowa smukłość graniczna (7.16) dla σs = 310 MPa.
 * @param ro stopień zbrojenia rozciąganego, `roPrim` ściskanego
 */
export function smukloscPodstawowa({ K, fck, ro, roPrim }: { K: number; fck: number; ro: number; roPrim: number }): number {
  const ro0 = Math.sqrt(fck) / 1000;
  const pierwiastek = Math.sqrt(fck);
  return ro <= ro0
    ? K * (11 + 1.5 * pierwiastek * (ro0 / ro) + 3.2 * pierwiastek * (ro0 / ro - 1) ** 1.5)
    : K * (11 + 1.5 * pierwiastek * (ro0 / (ro - roPrim)) + (pierwiastek / 12) * Math.sqrt(roPrim / ro0));
}

export interface Smuklosc {
  LdoD: number;
  graniczna: number;
}

/**
 * Sprawdzenie bez liczenia ugięcia, 7.4.2.
 * @param stacja przekrój miarodajny: środek przęsła albo podpora wspornika
 * @param sigmaS naprężenie w stali w tym przekroju, MPa
 */
export function smuklosc(model: Model, { odcinek, numer }: UgieciePrzesla, stacja: number, M: number, sigmaS: number, slad?: Krok[]): Smuklosc | null {
  const strona: Strona = M < 0 ? 'gora' : 'dol';
  const sekcja = model.sekcje[model.sekcjaStacji[stacja]!]!;
  const d = wysokoscUzyteczna(model, sekcja, strona);
  if (d === 0 || sigmaS <= 0) return null;
  const { polki, bw, A, h } = pracujacy(model, sekcja, strona);
  // Szerokość po stronie ściskanej: półka, a gdy jej tam nie ma, środnik. W trapezie średnia.
  const b = polki.find((p) => p.strona !== strona)?.b ?? (polki.length > 0 ? bw : A / h);
  const ro = polePretow(model, sekcja, strona) / (b * d);
  const roPrim = Math.min(polePretow(model, sekcja, strona === 'dol' ? 'gora' : 'dol') / (b * d), 0.5 * ro);
  const K = wspolczynnikK(model, odcinek, numer);
  const mnoznikPolki = b / bw > 3 ? 0.8 : 1;
  const podstawowa = smukloscPodstawowa({ K, fck: model.beton.fck, ro, roPrim });
  const graniczna = podstawowa * mnoznikPolki * (310 / sigmaS);
  const LdoD = (odcinek.dlugosc * 1000) / d;
  slad?.push(
    {
      symbol: 'l/d', punkt: '7.4.2(2)', jednostka: '', wynik: LdoD,
      opis: 'Smukłość: rozpiętość podzielona przez wysokość użyteczną.',
      wzor: String.raw`\frac{l}{d}`, podstawienie: String.raw`\frac{${tex(odcinek.dlugosc * 1000, 0)}}{${tex(d)}}`,
    },
    {
      symbol: String.raw`(l/d)_{lim}`, punkt: '7.4.2(2) (7.16), (7.17)', jednostka: '', wynik: graniczna,
      opis: `Smukłość, przy której ugięcie na pewno mieści się w normie. K = ${tex(K).replace('{,}', ',')} zależy od podparcia, a ostatni czynnik uwzględnia naprężenie w stali.`,
      wzor: ro <= Math.sqrt(model.beton.fck) / 1000
        ? String.raw`K \left[11 + 1{,}5\sqrt{f_{ck}}\frac{\rho_0}{\rho} + 3{,}2\sqrt{f_{ck}}\left(\frac{\rho_0}{\rho}-1\right)^{1{,}5}\right] \cdot \frac{310}{\sigma_s}`
        : String.raw`K \left[11 + 1{,}5\sqrt{f_{ck}}\frac{\rho_0}{\rho-\rho'} + \frac{1}{12}\sqrt{f_{ck}}\sqrt{\frac{\rho'}{\rho_0}}\right] \cdot \frac{310}{\sigma_s}`,
      podstawienie: String.raw`${tex(podstawowa, 2)} \cdot ${tex(mnoznikPolki)} \cdot \frac{310}{${tex(sigmaS)}},\quad \rho = ${tex(ro, 5)},\ \rho' = ${tex(roPrim, 5)}`,
    },
  );
  return { LdoD, graniczna };
}

/** Tablica 7.4N: wspornik 0,4, przęsło swobodne 1,0, skrajne 1,3, wewnętrzne 1,5. */
function wspolczynnikK(model: Model, odcinek: Odcinek, numer: number): number {
  if (odcinek.rodzaj !== 'przeslo') return 0.4;
  const podzial = podzialZginania(model);
  if (!podzial.ok) return 1;
  const { wezly, odcinki } = podzial.wartosc;
  const utwierdzony = (wezel: number, sasiad: Odcinek | undefined) => wezly[wezel]!.rodzaj === 'utwierdzenie' || sasiad?.rodzaj === 'przeslo';
  const ciagle = Number(utwierdzony(numer - 1, odcinki[numer - 2])) + Number(utwierdzony(numer, odcinki[numer]));
  return [1, 1.3, 1.5][ciagle]!;
}
