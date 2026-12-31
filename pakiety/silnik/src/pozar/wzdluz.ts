/** Nośność całej belki w każdej chwili pożaru: gdzie i kiedy obciążenie wyczerpie zginanie, ścinanie albo skręcanie. */
import type { Model, Sekcja } from '../model.ts';
import { czySkreca } from '../sgn/konstrukcja.ts';
import { silaPrzyPodporach, type SilaPoprzeczna } from '../sgn/przypodporze.ts';
import { zakotwieniaGrup, zakotwioneWMiejscu, type Strona } from '../sgn/index.ts';
import { nosnoscScinania } from '../sgn/scinanie.ts';
import { najmniejszeD, polePretow, przeciwna, stosunek, wysokoscUzyteczna } from '../sgn/wspolne.ts';
import { poleZaPrzekrojem } from '../sgn/zakotwienie.ts';
import type { Przypadek } from '../statyka/belka.ts';
import type { Nosnosci, Obwiednia, Tablica } from '../wyniki.ts';
import { belkaSprezysta, belkaSwobodna, obwiedniaPozaru } from './obciazenie.ts';
import { PracaTarcz } from '../tarcza/tarcze.ts';
import { mnoznikNosnosci } from '../tarcza/zastepcze.ts';
import { CZAS_MAX, KROK_KLATKI } from './pole.ts';
import { przekrojeZredukowane, type Pret, type PrzekrojWOgniu, type PrzekrojZredukowany } from './przekroj.ts';
import { nosnoscGraniczna, type BelkaDoRozwiazania, type NosnoscGraniczna } from './redystrybucja.ts';
import {
  nosnoscScinaniaWOgniu, nosnoscSkrecaniaWOgniu, punktStrzemienia, scinaniePrzyKacie, skrecaniePrzyKacie,
  type NosnoscScinaniaWOgniu, type NosnoscSkrecaniaWOgniu, type PunktStrzemienia, type UstawieniaScinania,
} from './scinanie.ts';
import { przebiegZginania, redukcjaOdksztalcen } from './zginanie.ts';

/** To, co analiza belki wie już bez pożaru. */
export interface BelkaNaZimno {
  przypadki: readonly Przypadek[];
  /** Kombinacja podstawowa. */
  sgn: Obwiednia;
  nosnosci: Pick<Nosnosci, 'MRdDol' | 'MRdGora' | 'VRdmax' | 'cotTheta'>;
}

/** Jedna postać wyczerpania wzdłuż czasu. */
export interface Przebieg {
  /** Ile razy większe obciążenie z pożaru przeniosłaby belka, w każdej klatce. Poniżej 1 = nośność wyczerpana. */
  mnoznik: Tablica;
  /** Stacja, która decyduje w każdej klatce. */
  stacja: Uint16Array;
  /** Minuty do wyczerpania. `CZAS_MAX` = co najmniej tyle. */
  czas: number;
}

export interface ZginanieWPozarze extends Przebieg {
  /** Co obciąża belkę: przy redystrybucji momenty bez momentów podporowych. */
  belka: BelkaDoRozwiazania;
  klatki: NosnoscGraniczna[];
  /** Pręty, które wyznaczają nośność w stacji. Blisko końca pręta to przekrój oddalony o a_l. */
  prety(stacja: number, strona: Strona, klatka: number): { prety: readonly Pret[]; pelne: Sekcja };
  nosnosc(stacja: number, strona: Strona, klatka: number): number;
}

export interface ScinanieWPozarze extends Przebieg {
  sila: SilaPoprzeczna;
  nosnosc(stacja: number, klatka: number): NosnoscScinaniaWOgniu;
  katPoZageszczeniu(stacja: number, gestosc: number): number;
  poZageszczeniu(stacja: number, klatka: number, gestosc: number): NosnoscScinaniaWOgniu;
  dane(stacja: number): { sekcja: Sekcja; strona: Strona; punkt: PunktStrzemienia; ustawienia: UstawieniaScinania };
}

/** Skręcanie razem ze ścinaniem i zginaniem, 6.3.2. Każde ogniwo dodaje wykorzystanie od wszystkich sił, które je obciążają. */
export interface WykorzystanieSkrecania {
  rysa: number;
  beton: number;
  strzemiona: number;
  prety: number;
  razem: number;
}

export interface SkrecanieWPozarze extends Przebieg {
  /** kNm. */
  TEd(stacja: number): number;
  nosnosc(stacja: number, klatka: number): NosnoscSkrecaniaWOgniu;
  wykorzystanie(stacja: number, klatka: number): WykorzystanieSkrecania;
}

export interface WynikWzdluz {
  sily: Obwiednia;
  zredukowane: PrzekrojZredukowany[];
  /** Długość zakotwienia każdej grupy prętów w pożarze, mm. */
  lbd: number[];
  zginanie: ZginanieWPozarze;
  scinanie: ScinanieWPozarze;
  /** null = nic nie skręca belki. */
  skrecanie: SkrecanieWPozarze | null;
}

const sekcjaW = (model: Model, i: number): Sekcja => model.sekcje[model.sekcjaStacji[i]!]!;

/** Chwila, w której mnożnik spada poniżej 1. Między klatkami prosta. */
export function czasWyczerpania(mnoznik: Tablica): number {
  const k = mnoznik.findIndex((m) => m < 1);

  if (k < 0) return CZAS_MAX;

  if (k === 0) return 0;
  const [przed, po] = [Math.min(mnoznik[k - 1]!, 1e6), mnoznik[k]!];

  return KROK_KLATKI * (k - 1 + (przed - 1) / (przed - po));
}

export function belkaWOgniu(o: PrzekrojWOgniu, zimna: BelkaNaZimno): WynikWzdluz {
  const { model } = o;
  const sily = obwiedniaPozaru(model, zimna.przypadki);
  const skreca = czySkreca(sily);
  // W pożarze pręt i beton liczą się bez zapasu, więc pręt kotwi się na krótszym odcinku, załącznik E (E.5).
  const { gammaC, gammaS } = model.projekt.parametry;
  const lbd = zakotwieniaGrup(model).map((l) => (l * gammaS) / gammaC);
  // Skręcanie zajmuje część prętów wszędzie naraz. Zostawiamy wtedy sprężysty rozkład momentów, który zawsze jest bezpieczny.
  const zginanie = policzZginanie(o, skreca ? belkaSprezysta(sily) : belkaSwobodna(model, zimna.przypadki, sily), zimna, lbd);
  const zredukowane = przekrojeZredukowane(o);
  const scinanie = policzScinanie(o, sily, zimna, lbd, zredukowane);

  return {
    sily, zredukowane, lbd, zginanie, scinanie,
    skrecanie: skreca ? policzSkrecanie(o, sily, zredukowane, zginanie, scinanie) : null,
  };
}

// --- Zginanie ---

/** @param bez pręt, który stracił otulinę i już nie pracuje. Do sprawdzenia odpryskiwania. */
export function policzZginanie(o: PrzekrojWOgniu, belka: BelkaDoRozwiazania, zimna: BelkaNaZimno, lbd: readonly number[], bez?: Pret): ZginanieWPozarze {
  const { model } = o;
  const { x } = model;
  const n = x.length;
  const zostaje = (p: Pret) => !bez || p.y !== bez.y || p.z !== bez.z;
  // Przekroje różniące się prętami: po jednym na sekcję i po jednym na każdą stację, w której pręt się dopiero kotwi.
  const zestawy: { prety: Pret[]; pelne: Sekcja }[] = [];
  const numery = new Map<Sekcja, number>();

  const nrStacji = Array.from(x, (v, i) => {
    const pelne = sekcjaW(model, i);
    const tutaj = zakotwioneWMiejscu(model, pelne, lbd, v);
    let nr = numery.get(tutaj);

    if (nr === undefined) {
      nr = zestawy.push({ prety: tutaj.prety.filter(zostaje), pelne: bez ? { ...pelne, prety: pelne.prety.filter(zostaje) } : pelne }) - 1;
      numery.set(tutaj, nr);
    }

    return nr;
  });

  // Ukośna rysa przenosi rozciąganie o a_l dalej. Zamiast przesuwać wykres momentów, bierzemy najsłabszy przekrój z tego odcinka.
  const zasieg = model.sekcje.map((s) => najmniejszeD(model, s) / 1000);

  const wPoblizu = Array.from(x, (v, i) => {
    const s = sekcjaW(model, i);
    const al = zasieg[s.indeks]! * (s.strzemiona ? 0.45 * zimna.nosnosci.cotTheta[i]! : 1);
    const numeryObok = new Set<number>();

    for (const krok of [-1, 1]) for (let j = i; j >= 0 && j < n && Math.abs(x[j]! - v) <= al; j += krok) numeryObok.add(nrStacji[j]!);

    return [...numeryObok];
  });

  const praca = PracaTarcz.belki(model);
  const tarcze = praca && mnoznikNosnosci(model, praca);

  // Stacje w środku belki mają zwykle to samo sąsiedztwo, więc najsłabszy przekrój wybieramy raz na sąsiedztwo.
  const krzywe = (strona: Strona) => {
    const redukcje = new Map<number, Tablica | null>();

    const zestawu = zestawy.map(({ prety, pelne }) => {
      if (!redukcje.has(pelne.indeks)) redukcje.set(pelne.indeks, redukcjaOdksztalcen(o, pelne.prety, strona));

      return przebiegZginania(o, prety, strona, redukcje.get(pelne.indeks)!);
    });

    const sasiedztwa = new Map<string, Tablica>();

    const przekrojow = wPoblizu.map((lista) => {
      const klucz = lista.join();
      let najmniejsza = sasiedztwa.get(klucz);

      if (!najmniejsza) {
        najmniejsza = zestawu[lista[0]!]!.slice();

        for (const nr of lista.slice(1)) for (let k = 0; k < najmniejsza.length; k++) najmniejsza[k] = Math.min(najmniejsza[k]!, zestawu[nr]![k]!);
        sasiedztwa.set(klucz, najmniejsza);
      }

      return najmniejsza;
    });

    const stacji = tarcze ? przekrojow.map((t, i) => t.map((M) => M / tarcze(i, strona))) : przekrojow;

    return { zestawu, przekrojow, stacji };
  };

  const skala = belka.Mmax.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const potrzebnaGora = belka.niewiadome > 0 || belka.Mmin.some((m) => m < -1e-9 * skala);
  const nosnosci = { dol: krzywe('dol'), gora: potrzebnaGora ? krzywe('gora') : null };
  const nosnosc = (stacja: number, strona: Strona, klatka: number) => nosnosci[strona]?.stacji[stacja]![klatka] ?? 0;

  const klatki: NosnoscGraniczna[] = [];
  const stacja = new Uint16Array(o.pole.czasy.length);
  const dol = new Float64Array(n);
  const gora = new Float64Array(n);

  for (let k = 0; k < o.pole.czasy.length; k++) {
    for (let i = 0; i < n; i++) {
      dol[i] = nosnosci.dol.stacji[i]![k]!;
      gora[i] = nosnosci.gora ? nosnosci.gora.stacji[i]![k]! : 0;
    }

    const g = nosnoscGraniczna(belka, dol, gora, klatki.at(-1)?.baza);
    klatki.push(g);
    stacja[k] = glownyPrzegub(g)?.stacja ?? 0;
  }

  const mnoznik = Float64Array.from(klatki, (g) => g.mnoznik);

  return {
    mnoznik, stacja, czas: czasWyczerpania(mnoznik), belka, klatki, nosnosc,
    prety: (i, strona, klatka) => zestawy[wPoblizu[i]!.find((nr) => nosnosci[strona]?.zestawu[nr]![klatka] === nosnosci[strona]?.przekrojow[i]?.[klatka]) ?? nrStacji[i]!]!,
  };
}

/** Przegub, od którego zaczyna się opis: w przęśle, a we wsporniku ten nad podporą. */
export const glownyPrzegub = ({ przeguby }: NosnoscGraniczna) =>
  przeguby.reduce<(typeof przeguby)[number] | undefined>((a, p) => (!a || (p.strona === 'dol' && a.strona === 'gora') || (p.strona === a.strona && p.waga > a.waga) ? p : a), undefined);

// --- Ścinanie i skręcanie ---

/**
 * Siłę przy podporach zmniejszamy tylko według 6.2.1(8). Redukcji β dla sił skupionych blisko podpory nie stosujemy,
 * bo wymaga pełnego zakotwienia prętów, a w ogniu nie wiadomo, ile z niego zostało.
 */
function policzScinanie(o: PrzekrojWOgniu, sily: Obwiednia, zimna: BelkaNaZimno, lbd: readonly number[], zredukowane: PrzekrojZredukowany[]): ScinanieWPozarze {
  const { model } = o;
  const { x } = model;
  const d = model.sekcje.map((s) => najmniejszeD(model, s));
  const sila = silaPrzyPodporach(model, sily, d);
  let naZimno: SilaPoprzeczna | undefined;

  type Grupa = { sekcja: Sekcja; strona: Strona; punkt: PunktStrzemienia; zakotwione: number; nosnosci: NosnoscScinaniaWOgniu[] };

  const grupy = new Map<string, Grupa>();
  const punkty = new Map<string, PunktStrzemienia>();
  const naj = sily.Mmax.reduce((m, v, i) => Math.max(m, Math.abs(v), Math.abs(sily.Mmin[i]!)), 0);

  /** Strona rozciągana. Gdy moment w różnych układach ma różny znak, bierzemy słabszą, bo największa siła może przyjść z każdym z nich. */
  const stronaStacji = (i: number, nosnosc: (s: Strona) => number): Strona => {
    const sekcja = sekcjaW(model, i);
    const wieksza: Strona = sily.Mmax[i]! >= -sily.Mmin[i]! ? 'dol' : 'gora';

    if (polePretow(model, sekcja, wieksza) === 0) return przeciwna(wieksza);
    const obie = sily.Mmax[i]! > 1e-6 * naj && -sily.Mmin[i]! > 1e-6 * naj && polePretow(model, sekcja, przeciwna(wieksza)) > 0;

    return obie && nosnosc(przeciwna(wieksza)) < nosnosc(wieksza) ? przeciwna(wieksza) : wieksza;
  };

  const grupaStacji = Array.from(x, (v, i) => {
    const sekcja = sekcjaW(model, i);

    const naStarcie = (s: Strona) => {
      const { nosnosci, sekcja: q } = grupaStrony(sekcja, s, v);

      return scinaniePrzyKacie(nosnosci[0]!, zimna.nosnosci.cotTheta[i]!, q.strzemiona !== null).VRd;
    };

    return grupaStrony(sekcja, stronaStacji(i, naStarcie), v);
  });

  function grupaStrony(sekcja: Sekcja, strona: Strona, v: number): Grupa {
    const As = polePretow(model, sekcja, strona);
    const zakotwione = As > 0 ? poleZaPrzekrojem(model, sekcja, strona, lbd, wysokoscUzyteczna(model, sekcja, strona), v) / As : 0;
    const klucz = `${sekcja.indeks}/${strona}/${zakotwione}`;
    let g = grupy.get(klucz);

    if (!g) {
      const kluczPunktu = `${sekcja.indeks}/${strona}`;
      let punkt = punkty.get(kluczPunktu);

      if (!punkt) punkty.set(kluczPunktu, (punkt = punktStrzemienia(o, sekcja, strona)));
      const nosnosci = zredukowane.map((r, k) => nosnoscScinaniaWOgniu(o, sekcja, strona, k, r, punkt, { cotTheta: 1, zakotwione }));
      grupy.set(klucz, (g = { sekcja, strona, punkt, zakotwione, nosnosci }));
    }

    return g;
  }

  const { cotTheta } = zimna.nosnosci;

  const nosnosc = (i: number, klatka: number) => {
    const { nosnosci, sekcja } = grupaStacji[i]!;

    return scinaniePrzyKacie(nosnosci[klatka]!, cotTheta[i]!, sekcja.strzemiona !== null);
  };

  const katPoZageszczeniu = (i: number, gestosc: number): number => {
    const { sekcja, strona } = grupaStacji[i]!;
    const { Mmin, Mmax, Tmin, Tmax } = zimna.sgn;
    const strzemiona = { ...sekcja.strzemiona!, rozstaw: sekcja.strzemiona!.rozstaw / gestosc };
    naZimno ??= silaPrzyPodporach(model, zimna.sgn, d);

    return nosnoscScinania(model, { ...sekcja, strzemiona }, {
      VEd: naZimno.pelna[i]!, VEdNaStrzemiona: naZimno.wOdleglosciD[i]!,
      MEd: strona === 'dol' ? Math.max(0, Mmax[i]!) : Math.min(-1e-9, Mmin[i]!), TEd: Math.max(Math.abs(Tmin[i]!), Math.abs(Tmax[i]!)), zTarczy: PracaTarcz.belki(model)?.krokRamienia(i, strona),
    }).cotTheta;
  };

  const przebieg = najgorszaStacja(o, (i, k) => {
    const v = nosnosc(i, k);

    return Math.max(stosunek(sila.wOdleglosciD[i]!, v.VRd), stosunek(sila.pelna[i]!, v.VRdmax));
  });

  return {
    ...przebieg, sila, nosnosc,
    katPoZageszczeniu,
    poZageszczeniu(i, klatka, gestosc) {
      const przy45 = grupaStacji[i]!.nosnosci[klatka]!;

      return scinaniePrzyKacie({ ...przy45, VRds: przy45.VRds * gestosc }, katPoZageszczeniu(i, gestosc), true);
    },
    dane(i) {
      const { sekcja, strona, punkt, zakotwione } = grupaStacji[i]!;

      return { sekcja, strona, punkt, ustawienia: { cotTheta: cotTheta[i]!, zakotwione } };
    },
  };
}

function policzSkrecanie(
  o: PrzekrojWOgniu, sily: Obwiednia, zredukowane: PrzekrojZredukowany[], zginanie: ZginanieWPozarze, scinanie: ScinanieWPozarze,
): SkrecanieWPozarze {
  const sekcje = new Map<string, NosnoscSkrecaniaWOgniu[]>();
  const TEd = (i: number) => Math.max(Math.abs(sily.Tmin[i]!), Math.abs(sily.Tmax[i]!));

  const nosnosc = (i: number, klatka: number) => {
    const { sekcja, strona, punkt, ustawienia } = scinanie.dane(i);
    const klucz = `${sekcja.indeks}/${strona}`;
    let n = sekcje.get(klucz);

    if (!n) sekcje.set(klucz, (n = zredukowane.map((r, k) => nosnoscSkrecaniaWOgniu(o, sekcja, k, r, punkt, 1))));

    return skrecaniePrzyKacie(n[klatka]!, ustawienia.cotTheta);
  };

  const wykorzystanie = (i: number, klatka: number): WykorzystanieSkrecania => {
    const t = nosnosc(i, klatka);
    const v = scinanie.nosnosc(i, klatka);
    const [T, V] = [TEd(i), scinanie.sila.wOdleglosciD[i]!];

    const zginania = Math.max(
      stosunek(sily.Mmax[i]!, zginanie.nosnosc(i, 'dol', klatka)),
      stosunek(-sily.Mmin[i]!, zginanie.nosnosc(i, 'gora', klatka)),
    );

    // Skrzynka jak na zimno: decyduje ścianka, w której ścinanie i skręcanie mają ten sam kierunek, a ulgi (6.31) nie ma.
    const wSciance = t.sciance === null ? null : t.sciance * T;
    const pelna = scinanie.sila.pelna[i]!;
    const rysa = wSciance === null || T === 0 ? stosunek(T, t.TRdc) + stosunek(V, v.VRdc) : Infinity;

    const beton = wSciance === null ? stosunek(T, t.TRdmax) + stosunek(pelna, v.VRdmax)
      : Math.max(stosunek(T, t.TRdmax), stosunek(pelna / 2 + wSciance, v.VRdmax / 2));

    const strzemiona = (wSciance === null ? stosunek(T, t.TRdsStrzemiona) : stosunek(wSciance, v.VRds / 2)) + stosunek(V, v.VRds);
    const prety = stosunek(T, t.TRdsPodluzne) + zginania;

    return { rysa, beton, strzemiona, prety, razem: Math.min(rysa, Math.max(beton, strzemiona, prety)) };
  };

  return { ...najgorszaStacja(o, (i, k) => wykorzystanie(i, k).razem), TEd, nosnosc, wykorzystanie };
}

/** Największe wykorzystanie wśród stacji w każdej klatce. */
function najgorszaStacja(o: PrzekrojWOgniu, wykorzystanie: (stacja: number, klatka: number) => number): Przebieg {
  const { x } = o.model;
  const mnoznik = new Float64Array(o.pole.czasy.length);
  const stacja = new Uint16Array(mnoznik.length);

  for (let k = 0; k < mnoznik.length; k++) {
    let najwieksze = 0;

    for (let i = 0; i < x.length; i++) {
      const u = wykorzystanie(i, k);

      // Próg trzyma to samo miejsce, gdy dwa symetryczne różnią się tylko zaokrągleniem.
      if (u > najwieksze * (1 + 1e-9)) {
        najwieksze = u;
        stacja[k] = i;
      }
    }

    mnoznik[k] = 1 / najwieksze;
  }

  return { mnoznik, stacja, czas: czasWyczerpania(mnoznik) };
}
