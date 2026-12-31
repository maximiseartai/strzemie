/** Ugięcia wg 7.4: porównanie z L/n w każdym przęśle i na każdym wsporniku oraz metoda smukłości L/d jako informacja. */
import { pracujacy, type Model } from '../model.ts';
import { pl, tex, wysokoscUzyteczna, polePretow, type Strona } from '../sgn/wspolne.ts';
import type { CiagleKonce } from '../statyka/belka.ts';
import { podzialZginania, podzialZginaniaWBok, type Odcinek, type Przeslo } from '../statyka/uklad.ts';
import type { Krok, Tablica } from '../wyniki.ts';
import { sciankiNaBelce } from './scianki.ts';

/** Ugięcie stacji `i` względem cięciwy przęsła, mm, a na wsporniku względem podpory. Osiadanie podpór go nie zmienia. */
export function odCieciwy(x: Tablica, ugiecie: Tablica, { od, do: do_, dlugosc, rodzaj }: Odcinek, i: number): number {
  const wLewo = rodzaj === 'wspornikLewy' ? ugiecie[do_]! : ugiecie[od]!;
  const wPrawo = rodzaj === 'wspornikPrawy' ? ugiecie[od]! : ugiecie[do_]!;
  return ugiecie[i]! - wLewo - ((wPrawo - wLewo) * (x[i]! - x[od]!)) / dlugosc;
}

/** Kształt wygiętego w górę szalunku: parabola w przęśle, jej połowa aż do łyżwy, a na wsporniku parabola rosnąca od podpory. Od 0 do 1. */
function ksztaltStrzalki(x: Tablica, { od, dlugosc, rodzaj, prowadzony }: Odcinek, i: number): number {
  const t = (x[i]! - x[od]!) / dlugosc;
  if (prowadzony) return rodzaj === 'wspornikPrawy' ? t * (2 - t) : 1 - t * t;
  return rodzaj === 'przeslo' ? 4 * t * (1 - t) : rodzaj === 'wspornikPrawy' ? t * t : (1 - t) ** 2;
}

export interface UgieciePrzesla {
  /** Numer części belki od lewej, licząc wsporniki. */
  numer: number;
  odcinek: Przeslo;
  /** Rozpiętość do porównania z L/n, m. Dla wspornika i dla połowy przęsła przy łyżwie podwójna długość. */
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
  return (i) => (podzial.ok ? podzial.wartosc.przesla.find((o) => i >= o.od && i <= o.do) ?? null : null);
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
  const przesla = podzial.wartosc.przesla.map((odcinek, k): UgieciePrzesla => {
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

export const K_SMUKLOSCI = { swobodne: 1, skrajne: 1.3, srodkowe: 1.5, wspornik: 0.4 } as const;

const kWedlugCiaglosci = ([poczatek, koniec]: CiagleKonce): number => (poczatek && koniec ? K_SMUKLOSCI.srodkowe : poczatek || koniec ? K_SMUKLOSCI.skrajne : K_SMUKLOSCI.swobodne);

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
export function smuklosc(model: Model, { odcinek, numer }: UgieciePrzesla, stacja: number, M: number, sigmaS: number, slad?: Krok[], ciagleKonce?: CiagleKonce): Smuklosc | null {
  const strona: Strona = M < 0 ? 'gora' : 'dol';
  const sekcja = model.sekcje[model.sekcjaStacji[stacja]!]!;
  const d = wysokoscUzyteczna(model, sekcja, strona);
  if (d === 0 || sigmaS <= 0) return null;
  const { polki, bw, A, h } = pracujacy(model, sekcja, strona);
  // Sztywność między rysami zależy od rozciąganego betonu, a ten jest w środniku. Z ρ na szerokości ściskanej półki wzór uznawałby belkę za prawie
  // niezarysowaną i dopuszczał smukłość kilka razy większą, niż wychodzi z dokładnego ugięcia. W trapezie szerokość jest średnia.
  const b = polki.length > 0 ? bw : A / h;
  const sciskana = polki.find((p) => p.strona !== strona)?.b ?? b;
  const ro = polePretow(model, sekcja, strona) / (b * d);
  const roPrim = Math.min(polePretow(model, sekcja, strona === 'dol' ? 'gora' : 'dol') / (b * d), 0.5 * ro);
  const K = ciagleKonce && odcinek.rodzaj === 'przeslo' ? kWedlugCiaglosci(ciagleKonce) : wspolczynnikK(model, odcinek, numer);
  const { fck } = model.beton;
  const ro0 = Math.sqrt(fck) / 1000;
  const podstawowa = smukloscPodstawowa({ K, fck, ro, roPrim });
  // Belka przy łyżwie jest połową przęsła, więc rozpiętością jest tu całe.
  const l = (odcinek.prowadzony ? 2 : 1) * odcinek.dlugosc * 1000;
  const LdoD = l / d;
  const szerokaPolka = sciskana / bw > 3;
  const zeSciankami = l > 7000 && sciankiNaBelce(model.projekt) !== null;
  const [delta1, delta2, delta3] = [szerokaPolka ? 0.8 : 1, zeSciankami ? 7000 / l : 1, 310 / sigmaS];
  const graniczna = podstawowa * delta1 * delta2 * delta3;
  slad?.push(
    {
      symbol: 'l/d', nazwa: 'Smukłość', punkt: '7.4.2(2)', jednostka: '', wynik: LdoD,
      opis: 'Rozpiętość podzielona przez wysokość użyteczną. Im większa, tym belka jest bardziej wiotka.',
      wzor: String.raw`\frac{l}{d}`, podstawienie: String.raw`\frac{${tex(l, 0)}}{${tex(d)}}`,
    },
    {
      symbol: String.raw`\rho`, nazwa: 'Stopień zbrojenia rozciąganego', punkt: '7.4.2(2)', jednostka: '', wynik: ro,
      opis: `Pręty rozciągane na szerokości środnika.${polki.length > 0 ? ' Także gdy ściskana jest półka, bo sztywność między rysami zależy od betonu rozciąganego, a ten jest w środniku.' : ''}`,
      wzor: String.raw`\rho = \frac{A_{s1}}{b_w \cdot d}`, podstawienie: String.raw`\frac{${tex(ro * b * d)}}{${tex(b)} \cdot ${tex(d)}}`,
    },
    {
      symbol: String.raw`\rho_0`, nazwa: 'Porównawczy stopień zbrojenia', punkt: '7.4.2(2)', jednostka: '', wynik: ro0,
      opis: `Od niego zależy, który z dwóch wzorów bierze się dalej. Tu ${ro <= ro0 ? 'pierwszy, dla belki słabo zbrojonej' : 'drugi, dla belki mocniej zbrojonej'}.`,
      wzor: String.raw`\rho_0 = \sqrt{f_{ck}} \cdot 10^{-3}`, podstawienie: String.raw`\sqrt{${tex(fck)}} \cdot 10^{-3}`,
    },
    {
      symbol: '(l/d)_0', nazwa: 'Podstawowa smukłość graniczna', punkt: `7.4.2(2) ${ro <= ro0 ? '(7.16.a)' : '(7.16.b)'}`, jednostka: '', wynik: podstawowa,
      opis: `Zanim uwzględni się półkę, długość i naprężenie. K = ${tex(K).replace('{,}', ',')} zależy od podparcia, tablica 7.4N.${ro <= ro0 ? '' : ` ρ' to stopień zbrojenia ściskanego, ${pl(roPrim, 5)}.`}`,
      wzor: ro <= ro0
        ? String.raw`K \left[11 + 1{,}5\sqrt{f_{ck}}\frac{\rho_0}{\rho} + 3{,}2\sqrt{f_{ck}}\left(\frac{\rho_0}{\rho}-1\right)^{1{,}5}\right]`
        : String.raw`K \left[11 + 1{,}5\sqrt{f_{ck}}\frac{\rho_0}{\rho-\rho'} + \frac{1}{12}\sqrt{f_{ck}}\sqrt{\frac{\rho'}{\rho_0}}\right]`,
      podstawienie: ro <= ro0
        ? String.raw`${tex(K)} \left[11 + 1{,}5 \cdot ${tex(Math.sqrt(fck), 2)} \cdot ${tex(ro0 / ro, 3)} + 3{,}2 \cdot ${tex(Math.sqrt(fck), 2)} \cdot (${tex(ro0 / ro, 3)}-1)^{1{,}5}\right]`
        : String.raw`${tex(K)} \left[11 + 1{,}5 \cdot ${tex(Math.sqrt(fck), 2)} \cdot \frac{${tex(ro0, 5)}}{${tex(ro, 5)} - ${tex(roPrim, 5)}} + \frac{1}{12} \cdot ${tex(Math.sqrt(fck), 2)} \cdot \sqrt{${tex(roPrim / ro0, 3)}}\right]`,
    },
    {
      symbol: String.raw`\delta_1`, nazwa: 'Wpływ szerokiej półki', punkt: '7.4.2(2)', jednostka: '', wynik: delta1,
      opis: szerokaPolka ? 'Półka jest ponad trzy razy szersza od środnika, więc granica maleje o 20%.' : 'Bez zmian, bo ściskana część nie jest ponad trzy razy szersza od środnika.',
      wzor: String.raw`\delta_1 = 0{,}8 \text{ gdy } b_{eff} > 3 \cdot b_w`, podstawienie: String.raw`\frac{${tex(sciskana, 0)}}{${tex(bw, 0)}} = ${tex(sciskana / bw, 2)}`,
    },
    {
      symbol: String.raw`\delta_2`, nazwa: 'Wpływ rozpiętości ponad 7 m', punkt: '7.4.2(2)', jednostka: '', wynik: delta2,
      opis: l <= 7000 ? 'Bez zmian, bo rozpiętość nie przekracza 7 m.' : zeSciankami ? 'Na długiej belce ścianki łatwiej popękają, więc granica maleje.' : 'Bez zmian, bo na belce nie stanie nic kruchego.',
      wzor: String.raw`\delta_2 = \min(1; \frac{7}{l})`, podstawienie: String.raw`l = ${tex(l / 1000, 2)}`,
    },
    {
      symbol: String.raw`\delta_3`, nazwa: 'Wpływ naprężenia w stali', punkt: '7.4.2(2) (7.17)', jednostka: '', wynik: delta3,
      opis: 'Podstawową granicę podano dla 310 MPa. Mniejsze naprężenie to węższe rysy i sztywniejsza belka. Tu jest naprężenie w rysie od kombinacji charakterystycznej.',
      wzor: String.raw`\delta_3 = \frac{310}{\sigma_s}`, podstawienie: String.raw`\frac{310}{${tex(sigmaS)}}`,
    },
    {
      symbol: String.raw`(l/d)_{lim}`, nazwa: 'Graniczna smukłość', punkt: '7.4.2(2)', jednostka: '', wynik: graniczna,
      opis: 'Do takiej smukłości ugięcie na pewno mieści się w normie i nie trzeba go liczyć.',
      wzor: String.raw`(l/d)_{lim} = (l/d)_0 \cdot \delta_1 \cdot \delta_2 \cdot \delta_3`, podstawienie: String.raw`${tex(podstawowa, 2)} \cdot ${tex(delta1)} \cdot ${tex(delta2, 3)} \cdot ${tex(delta3, 3)}`,
    },
  );
  return { LdoD, graniczna };
}

/** Tablica 7.4N: wspornik 0,4, przęsło swobodne 1,0, skrajne 1,3, wewnętrzne 1,5. */
function wspolczynnikK(model: Model, { rodzaj, prowadzony, konce }: Przeslo, numer: number): number {
  if (rodzaj !== 'przeslo' && !prowadzony) return K_SMUKLOSCI.wspornik;
  const podzial = podzialZginania(model);
  if (!podzial.ok) return K_SMUKLOSCI.swobodne;
  const { przesla } = podzial.wartosc;
  const sasiednie = [przesla[numer - 2], przesla[numer]];
  // Przegub w przęśle zabiera mu pomoc sąsiada. O tym, jak bardzo, tablica nie mówi, więc bierzemy przęsło swobodne.
  if (model.projekt.belka.przeguby?.some((g) => g.zwalnia.obrot && g.x >= model.x[konce[0].prawa]! - 1e-6 && g.x <= (model.x[konce[1].lewa] ?? 0) + 1e-6)) return K_SMUKLOSCI.swobodne;
  // Podpora, która tylko hamuje obrót, pomaga mniej niż ciągłość, na którą liczy tablica.
  const ciagly = konce.map((w, i) => (w.sztywnoscObrotu === Infinity && w.sztywnosc > 0) || (w.sztywnosc > 0 && sasiednie[i]?.rodzaj === 'przeslo'));
  const ciagle = prowadzony ? 2 * Number(ciagly.some(Boolean)) : Number(ciagly[0]) + Number(ciagly[1]);
  return ciagle === 0 ? K_SMUKLOSCI.swobodne : ciagle === 1 ? K_SMUKLOSCI.skrajne : K_SMUKLOSCI.srodkowe;
}
