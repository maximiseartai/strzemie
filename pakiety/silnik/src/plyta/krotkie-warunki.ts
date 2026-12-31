import { coZmienia, liczbyW } from '../co-zmienia.ts';
import { wytrzymaloscKrzyzulca } from '../kratownica/index.ts';
import { Liczba, podstaw, wpisz, type ZrodloLiczby } from '../liczba.ts';
import { zaokraglijX, type Model } from '../model.ts';
import { zamocowana } from '../podpory.ts';
import type { Podpora } from '../schemat.ts';
import { fcd, fyd, ni, pl, polePretow, sprawdzenie, wGore, wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import { zeSladu } from '../sgn/zrodla.ts';
import { geometriaRys, KT, szerokoscRysy } from '../sgu/rysy.ts';
import { przygotujUzytkowanie } from '../sgu/index.ts';
import { przypadkiPodstawowe } from '../statyka/belka.ts';
import { obwiedniaSgn } from '../statyka/kombinacje.ts';
import { zmniejszNadPodporami } from '../statyka/moment-podporowy.ts';
import type { Krok, Obwiednia, Sprawdzenie } from '../wyniki.ts';
import { krotkieCzesci, nazwaCzesci, proporcja, RAMIE, ramieTarczy, WSPORNIK, type Brzeg, type Czesc, type Uklad } from './krotkie-przeslo.ts';
import { modelPlyty, PASMO } from './model.ts';
import type { Plyta } from './schemat.ts';

const HEFT_240 = 'DAfStb, zeszyt 240, ramię sił w belce-ścianie';

const RAMIE_PRZEKROJU = 0.9;

export interface PlytaZModelem {
  readonly plyta: Plyta;
  readonly model: Model;
  readonly obwiednia: Pick<Obwiednia, 'Mmin' | 'Mmax' | 'Vmin' | 'Vmax'>;
}

interface Sciag {
  readonly czesc: Czesc;
  readonly strona: Strona;
  readonly x: number;
  readonly M: number;
  readonly uklad: Uklad;
  readonly L: number;
  readonly d: number;
  readonly z: number;
  readonly As: number;
  readonly F: number;
}

type Momenty = Pick<Obwiednia, 'Mmin' | 'Mmax'>;

const W_OSI = 1e-9;

const stacje = ({ x }: Model, od: number, dokad: number): number[] => [...x.keys()].filter((i) => (x[i] ?? Number.NaN) >= od - W_OSI && (x[i] ?? Number.NaN) <= dokad + W_OSI);

const najwiekszy = (indeksy: readonly number[], wartosc: (i: number) => number): { i: number; v: number } | null =>
  indeksy.reduce<{ i: number; v: number } | null>((naj, i) => { const v = wartosc(i);

    return v > (naj?.v ?? 0) ? { i, v } : naj; }, null);

function sciagi({ plyta, model }: Pick<PlytaZModelem, 'plyta' | 'model'>, { Mmin, Mmax }: Momenty): Sciag[] {
  const { h } = model.geometria;

  return krotkieCzesci(plyta).flatMap((czesc) => {
    const wCzesci = stacje(model, czesc.od, czesc.do);
    const sekcje = model.sekcje.filter((q) => q.odX < czesc.do - 1e-6 && q.doX > czesc.od + 1e-6);

    const sciag = (strona: Strona, naj: { i: number; v: number } | null, miejsce: Pick<Brzeg, 'uklad' | 'L'>, przez: typeof sekcje): Sciag[] => {
      if (!naj) return [];
      const d = Math.min(...przez.map((q) => wysokoscUzyteczna(model, q, strona)));
      const z = Math.min(ramieTarczy({ h, ...miejsce }), RAMIE_PRZEKROJU * d);

      return [{ czesc, strona, x: model.x[naj.i] ?? czesc.od, M: naj.v, ...miejsce, d, z, As: Math.min(...przez.map((q) => polePretow(model, q, strona))), F: (1000 * naj.v) / z }];
    };

    const nadPodporami = czesc.brzegi.flatMap((b) => {
      const os = zaokraglijX(b.podpora.x);
      const wOsi = stacje(model, os, os);
      const wPodporze = model.sekcje.filter((q) => wOsi.some((i) => model.sekcje[model.sekcjaStacji[i] ?? -1] === q));

      return sciag('gora', najwiekszy(wOsi, (i) => -(Mmin[i] ?? 0)), b, wPodporze);
    });

    return [...(czesc.uklad === 'wspornik' ? [] : sciag('dol', najwiekszy(wCzesci, (i) => Mmax[i] ?? 0), czesc, sekcje)), ...nadPodporami];
  });
}

const najgorszy = <T>(lista: readonly T[], wykorzystanie: (t: T) => number): T | null => lista.reduce<T | null>((naj, t) => (naj === null || wykorzystanie(t) > wykorzystanie(naj) ? t : naj), null);

function obwiedniaPo(plyta: Plyta): { model: Model; obwiednia: Obwiednia } | null {
  const model = modelPlyty(plyta);
  const statyka = przypadkiPodstawowe(model);

  return statyka.ok ? { model, obwiednia: zmniejszNadPodporami(model, statyka.wartosc, obwiedniaSgn(model, statyka.wartosc)) } : null;
}

function skadSila(plyta: Plyta, odczyt: (z: PlytaZModelem) => number): () => readonly ZrodloLiczby[] {
  return () => {
    const { belka, obciazenia, grubosc, materialy } = Liczba.dane(plyta);

    return coZmienia(plyta, [...liczbyW(obciazenia), ...liczbyW(belka), grubosc, materialy.ciezar], (p) => {
      const po = obwiedniaPo(p);

      return [po ? odczyt({ plyta: p, ...po }) : Number.NaN];
    }).flat();
  };
}

function rozpietosc(plyta: Plyta, { od, do: dokad, L, uklad }: Czesc): Liczba {
  const { belka } = Liczba.dane(plyta);
  const osie = belka.podpory.flatMap(({ x }) => (x.wartosc === od || x.wartosc === dokad ? [x] : []));

  return Liczba.zRachunku(uklad === 'wspornik' ? 'Wysięg' : 'Rozpiętość', L, 'mm', dokad === plyta.belka.dlugosc && uklad === 'wspornik' ? [...osie, belka.dlugosc] : osie);
}

const zTablicy = (wartosc: number): Liczba => Liczba.przyjeta(HEFT_240, wartosc, '');

function krokRamienia(plyta: Plyta, { h, sciag: { L, uklad, z, d, czesc } }: { h: number; sciag: Sciag }): Krok {
  const { grubosc } = Liczba.dane(plyta);
  const dlugosc = wpisz(L === czesc.L ? rozpietosc(plyta, czesc) : Liczba.zRachunku('Średnia rozpiętość przęseł obok podpory', L, 'mm', Liczba.dane(plyta).belka.podpory.map((p) => p.x)), 0);
  const uzyteczna = wpisz(Liczba.zRachunku('Wysokość użyteczna', d, 'mm', [grubosc, Liczba.dane(plyta).zbrojenie.otulina]));
  const wspolne = { symbol: 'z', nazwa: 'Ramię sił w krótkim przęśle', punkt: '5.3.1(3)', jednostka: 'mm', wynik: z, opis: 'W tak krótkim przęśle przekrój nie zostaje płaski, więc ramię jest krótsze niż w belce. Wzór jest z zeszytu 240 DAfStb o belkach-ścianach, a więcej niż w zwykłym przekroju nie wolno wziąć.' };
  const przekroj = String.raw`0{,}9 \cdot d`;
  const zPrzekroju = wpisz(zTablicy(RAMIE_PRZEKROJU), 1);

  if (uklad === 'wspornik') {
    return h >= 2 * L
      ? { ...wspolne, wzor: String.raw`\min(0{,}85 \cdot l_k; ${przekroj})`, ...podstaw`\min(${wpisz(zTablicy(WSPORNIK.wysoki), 2)} \cdot ${dlugosc}; ${zPrzekroju} \cdot ${uzyteczna})` }
      : { ...wspolne, wzor: String.raw`\min(0{,}65 \cdot l_k + 0{,}1 \cdot h; ${przekroj})`, ...podstaw`\min(${wpisz(zTablicy(WSPORNIK.zDlugosci), 2)} \cdot ${dlugosc} + ${wpisz(zTablicy(WSPORNIK.zGrubosci), 1)} \cdot ${wpisz(grubosc, 0)}; ${zPrzekroju} \cdot ${uzyteczna})` };
  }

  const { wysoka, smukla: { udzial, odejmowana } } = RAMIE[uklad];

  return h >= L
    ? { ...wspolne, wzor: String.raw`\min(k \cdot L; ${przekroj})`, ...podstaw`\min(${wpisz(zTablicy(wysoka), 2)} \cdot ${dlugosc}; ${zPrzekroju} \cdot ${uzyteczna})` }
    : { ...wspolne, wzor: String.raw`\min(k_1 \cdot h \cdot (k_2 - \frac{h}{L}); ${przekroj})`, ...podstaw`\min(${wpisz(zTablicy(udzial), 1)} \cdot ${wpisz(grubosc, 0)} \cdot (${wpisz(zTablicy(odejmowana), 1)} - \frac{${wpisz(grubosc, 0)}}{${dlugosc}}); ${zPrzekroju} \cdot ${uzyteczna})` };
}

function krokProporcji(plyta: Plyta, czesc: Czesc): Krok {
  const h = wpisz(Liczba.dane(plyta).grubosc, 0);
  const L = wpisz(rozpietosc(plyta, czesc), 0);
  const wspolne = { punkt: '5.3.1(3)', jednostka: '', wynik: proporcja(czesc, plyta.grubosc) };

  return czesc.uklad === 'wspornik'
    ? { ...wspolne, symbol: String.raw`\frac{2 \cdot l_k}{h}`, opis: `${nazwaCzesci(czesc)} jest krótszy niż półtorej grubości płyty, więc siła idzie w nim prosto do podpory, jak w krótkim wsporniku.`, wzor: String.raw`\frac{2 \cdot l_k}{h} < 3`, ...podstaw`\frac{2 \cdot ${L}}{${h}}` }
    : { ...wspolne, symbol: String.raw`\frac{L}{h}`, opis: `${nazwaCzesci(czesc)} jest krótsze niż trzy grubości płyty, więc siła idzie w nim prosto do podpory, jak w tarczy.`, wzor: String.raw`\frac{L}{h} < 3`, ...podstaw`\frac{${L}}{${h}}` };
}

function polePretowNaMetr(plyta: Plyta, { As, strona }: Pick<Sciag, 'As' | 'strona'>): Liczba {
  const zrodla = Liczba.dane(plyta).zbrojenie.prety.flatMap((g, i) => (plyta.zbrojenie.prety[i]?.polozenie === strona ? [g.srednica, g.rozstaw] : []));

  return Liczba.zRachunku('Pole prętów na metr', As, 'mm²/m', zrodla);
}

const STRONA_PRETOW: Readonly<Record<Strona, string>> = { dol: 'dolne', gora: 'górne' };

const wTejSamejCzesci = (czesc: Czesc) => (c: Czesc): boolean => c.od === czesc.od && c.do === czesc.do;

function tenSam({ czesc, strona }: Sciag) {
  return (z: PlytaZModelem): Sciag | undefined => sciagi(z, z.obwiednia).find((q) => q.strona === strona && (wTejSamejCzesci(czesc)(q.czesc) || nazwaCzesci(q.czesc) === nazwaCzesci(czesc)));
}

export function krotkiSciag(k: PlytaZModelem, slad?: Krok[]): Sprawdzenie | null {
  const { plyta, model, obwiednia } = k;
  const wytrzymalosc = fyd(model);
  const n = najgorszy(sciagi(k, obwiednia), (q) => q.F / (q.As * wytrzymalosc));

  if (!n) return null;
  const FRd = (n.As * wytrzymalosc) / 1000;

  if (slad) {
    fyd(model, slad);
    const M: Krok = { symbol: 'M_{Ed}', punkt: '5.3.1(3)', jednostka: 'kNm/m', wynik: n.M, opis: 'Największy moment w tym przęśle, z obwiedni belki ciągłej.', wzor: String.raw`M_{Ed}`, ...podstaw`${wpisz(Liczba.zRachunku('Moment z obwiedni', n.M, 'kNm/m', skadSila(plyta, (z) => tenSam(n)(z)?.M ?? 0)), 2)}` };
    const z = krokRamienia(plyta, { h: model.geometria.h, sciag: n });
    const F: Krok = { symbol: 'F_t', punkt: '6.5.3(1)', jednostka: 'kN/m', wynik: n.F, opis: `Tyle rozciąga pręty ${STRONA_PRETOW[n.strona]} na całej długości tego przęsła.`, wzor: String.raw`F_t = \frac{M_{Ed}}{z}`, ...podstaw`\frac{${wpisz(Liczba.zKroku(M), 2)} \cdot 10^{3}}{${wpisz(Liczba.zKroku(z))}}` };
    slad.push(krokProporcji(plyta, n.czesc), M, z, F, {
      symbol: 'F_{Rd}', punkt: '6.5.3(1)', jednostka: 'kN/m', wynik: FRd, opis: 'Tyle te pręty przeniosą, gdy zaczną płynąć.', wzor: String.raw`F_{Rd} = A_s \cdot f_{yd}`, ...podstaw`${wpisz(polePretowNaMetr(plyta, n), 0)} \cdot ${wpisz(zeSladu(slad, 'f_{yd}'))} \cdot 10^{-3}`,
    });
  }

  const potrzebne = (1000 * n.F) / wytrzymalosc;

  return sprawdzenie({
    id: 'plyta-krotkiSciag', nazwa: 'Ściąg w krótkim przęśle', grupa: 'nosnosc', punkt: '5.3.1(3), 6.5.3(1)', warunek: 'max', jednostka: 'kN/m', wartosc: n.F, granica: FRd, x: n.x,
    opis: {
      dobrze: `${nazwaCzesci(n.czesc)} działa jak tarcza, a pręty ${STRONA_PRETOW[n.strona]} przenoszą w nim całe rozciąganie.`,
      zle: `${nazwaCzesci(n.czesc)} działa jak tarcza i pręty ${STRONA_PRETOW[n.strona]} nie wystarczą: potrzeba ${wGore(potrzebne / 100, 2)} cm²/m, a jest ${pl(n.As / 100, 2)} cm²/m.`,
    },
  });
}

export function ramieSciagu(k: PlytaZModelem, strona: Strona, x: number): number | null {
  const tutaj = sciagi(k, k.obwiednia).filter((q) => q.strona === strona && x >= q.czesc.od - W_OSI && x <= q.czesc.do + W_OSI);

  return tutaj.length > 0 ? Math.min(...tutaj.map((q) => q.z)) : null;
}

export function silaSciagu(k: PlytaZModelem, podpora: Podpora, znak: 1 | -1): Sciag | null {
  return sciagi(k, k.obwiednia).find((q) => q.strona === 'dol' && q.czesc.brzegi.some((b) => b.podpora === podpora && b.znak === znak)) ?? null;
}

interface Krzyzulec {
  readonly czesc: Czesc;
  readonly brzeg: Brzeg;
  readonly V: number;
  readonly doWypadkowej: number;
  readonly z: number;
  readonly potrzebna: number;
  readonly jest: number;
}

function krzyzulce(k: PlytaZModelem): Krzyzulec[] {
  const { plyta, model, obwiednia } = k;
  const wytrzymalosc = wytrzymaloscKrzyzulca({ fck: model.beton.fck, fcd: fcd(model) }, 'rozciagany');
  const wszystkie = sciagi(k, obwiednia);

  const sila = (podpora: Podpora, znak: 1 | -1): number => {
    const wOsi = stacje(model, zaokraglijX(podpora.x), zaokraglijX(podpora.x));
    const i = (znak > 0 ? wOsi.at(-1) : wOsi.at(0)) ?? -1;

    return Math.max(Math.abs(obwiednia.Vmin[i] ?? 0), Math.abs(obwiednia.Vmax[i] ?? 0));
  };

  return krotkieCzesci(plyta).flatMap((czesc) => czesc.brzegi.filter((b) => !zamocowana(b.podpora)).flatMap((brzeg): Krzyzulec[] => {
    const V = sila(brzeg.podpora, brzeg.znak);

    if (V <= 1e-6) return [];
    const swoje = wszystkie.filter((q) => q.czesc === czesc || (q.czesc.od === czesc.od && q.czesc.do === czesc.do));
    const przeslo = swoje.find((q) => q.strona === 'dol');
    const podpora = swoje.find((q) => q.strona === 'gora' && Math.abs(q.x - brzeg.podpora.x) < 1e-6);
    const zmianaMomentu = (przeslo?.M ?? 0) + (podpora?.M ?? 0);
    const [najblizej, najdalej] = czesc.uklad === 'wspornik' ? [czesc.L / 2, czesc.L] : [czesc.L / 4, czesc.L];
    const doWypadkowej = Math.min(Math.max((1000 * zmianaMomentu) / V, najblizej), najdalej);
    const z = Math.min(...swoje.map((q) => q.z));
    const druga = sila(brzeg.podpora, brzeg.znak > 0 ? -1 : 1);
    const potrzebna = (1000 * V * (1 + (doWypadkowej / z) ** 2)) / (PASMO * wytrzymalosc);

    return [{ czesc, brzeg, V, doWypadkowej, z, potrzebna, jest: (brzeg.podpora.szerokosc * V) / (V + druga) }];
  }));
}

const wMilimetrach = (v: number): number => Math.ceil(v / 10 - 1e-9) * 10;

export function krotkiKrzyzulec(k: PlytaZModelem, slad?: Krok[]): Sprawdzenie | null {
  const { plyta, model } = k;
  const n = najgorszy(krzyzulce(k), (q) => q.potrzebna / Math.max(q.jest, 1e-9));

  if (!n) return null;
  const { podpora } = n.brzeg;
  const zeStrony = n.jest < podpora.szerokosc - 1e-6;
  const szerokoscPodpory = wMilimetrach(n.jest > 0 ? (n.potrzebna * podpora.szerokosc) / n.jest : n.potrzebna);

  if (slad) {
    fcd(model, slad);
    ni(model, slad);
    const nr = plyta.belka.podpory.indexOf(podpora);
    const V = Liczba.zRachunku('Siła poprzeczna przy podporze', n.V, 'kN/m', skadSila(plyta, (z) => krzyzulce(z).find((q) => q.brzeg.podpora.id === podpora.id && q.brzeg.znak === n.brzeg.znak)?.V ?? 0));

    const cot: Krok = {
      symbol: String.raw`\cot\theta`, punkt: '6.5.2(2), rys. 6.23', jednostka: '', wynik: n.doWypadkowej / n.z, opis: 'Nachylenie krzyżulca: jak daleko od podpory działa wypadkowa obciążenia, względem ramienia sił.', wzor: String.raw`\cot\theta = \frac{a}{z}`,
      ...podstaw`\frac{${wpisz(Liczba.zRachunku('Odległość wypadkowej od podpory', n.doWypadkowej, 'mm', [rozpietosc(plyta, n.czesc), V]), 0)}}{${wpisz(Liczba.zRachunku('Ramię sił', n.z, 'mm', [rozpietosc(plyta, n.czesc), Liczba.dane(plyta).grubosc]))}}`,
    };

    slad.push(krokProporcji(plyta, n.czesc), cot, {
      symbol: 'a_{potrz}', punkt: '6.5.2(2) (6.56)', jednostka: 'mm', wynik: n.potrzebna, opis: 'Taka szerokość podparcia wystarczy, żeby beton w ukośnym paśmie nad podporą się nie zmiażdżył.', wzor: String.raw`a_{potrz} = \frac{V_{Ed} \cdot (1 + \cot^2\theta)}{b \cdot \nu \cdot f_{cd}}`,
      ...podstaw`\frac{${wpisz(V, 2)} \cdot 10^{3} \cdot (1 + ${wpisz(Liczba.zKroku(cot), 3)}^2)}{1000 \cdot ${wpisz(zeSladu(slad, String.raw`\nu`), 4)} \cdot ${wpisz(zeSladu(slad, 'f_{cd}'), 2)}}`,
    });

    const szerokosc = Liczba.dane(plyta).belka.podpory[nr]?.szerokosc;

    if (zeStrony && szerokosc) {
      slad.push({ symbol: 'a_1', punkt: '6.5.4(4), rys. 6.27', jednostka: 'mm', wynik: n.jest, opis: 'Podpora trzyma płytę z obu stron, więc to przęsło dostaje część jej szerokości, taką jak jego udział w reakcji.', wzor: String.raw`a_1 = a \cdot \frac{V_{Ed}}{R_{Ed}}`, ...podstaw`${wpisz(szerokosc, 0)} \cdot ${wpisz(Liczba.zRachunku('Udział w reakcji', n.jest / podpora.szerokosc, '', [V]), 3)}` });
    }
  }

  return sprawdzenie({
    id: 'plyta-krotkiKrzyzulec', nazwa: 'Krzyżulec w krótkim przęśle', grupa: 'nosnosc', punkt: '6.5.2(2) (6.56)', warunek: 'max', jednostka: 'mm', wartosc: n.potrzebna, granica: n.jest, x: podpora.x,
    opis: {
      dobrze: `${nazwaCzesci(n.czesc)} opiera się na podporze ${podpora.id} ukośnym pasmem betonu, które się nie zmiażdży.`,
      zle: `${nazwaCzesci(n.czesc)} opiera się na podporze ${podpora.id} ukośnym pasmem betonu${podpora.szerokosc > 0 ? ', a ono jest za wąskie. Poszerz podporę do co najmniej' : ', a podpora ma szerokość 0. Wpisz co najmniej'} ${pl(szerokoscPodpory)} mm${podpora.szerokosc > 0 ? ' albo weź mocniejszy beton' : ''}.`,
    },
  });
}

interface RysaCzesci {
  readonly sciag: Sciag;
  readonly sigma: number;
  readonly w: number;
}

function rysaCzesci({ model }: PlytaZModelem, sciag: Sciag, slad?: Krok[]): RysaCzesci {
  const i = model.x.findIndex((x) => x >= sciag.x - W_OSI);
  const sekcja = model.sekcje[model.sekcjaStacji[i] ?? 0];
  const sigma = (1000 * sciag.F) / sciag.As;

  return { sciag, sigma, w: sekcja ? szerokoscRysy(geometriaRys(model, sekcja, sciag.strona), model.geometria.h, () => sigma / model.stal.Es, KT.dlugotrwale, slad).w : 0 };
}

function sciagiUzytkowe(k: Pick<PlytaZModelem, 'plyta' | 'model'>): Sciag[] {
  const statyka = przypadkiPodstawowe(k.model);

  if (!statyka.ok) return [];
  const { min, max } = przygotujUzytkowanie(k.model, statyka.wartosc).momenty.quasiStala;

  return sciagi(k, { Mmin: min, Mmax: max });
}

export function krotkieRysy(k: PlytaZModelem, slad?: Krok[]): Sprawdzenie | null {
  const { plyta, model } = k;
  const { wMax } = model.projekt.parametry;
  const n = najgorszy(sciagiUzytkowe(k).filter((q) => q.As > 0).map((q) => rysaCzesci(k, q)), (q) => q.w);

  if (!n) return null;

  if (slad) {
    const M: Krok = {
      symbol: 'M_{qp}', punkt: '7.3.4(1)', jednostka: 'kNm/m', wynik: n.sciag.M, opis: 'Moment od obciążeń prawie stałych, od których rysy zostają otwarte.', wzor: 'M_{qp}',
      ...podstaw`${wpisz(Liczba.zRachunku('Moment prawie stały', n.sciag.M, 'kNm/m', skadSila(plyta, (z) => sciagiUzytkowe(z).find((q) => q.strona === n.sciag.strona && nazwaCzesci(q.czesc) === nazwaCzesci(n.sciag.czesc))?.M ?? 0)), 2)}`,
    };

    const z = krokRamienia(plyta, { h: model.geometria.h, sciag: n.sciag });

    slad.push(M, z, { symbol: String.raw`\sigma_s`, punkt: '7.3.4(2)', jednostka: 'MPa', wynik: n.sigma, opis: 'Naprężenie w prętach ściągu przy tym momencie.', wzor: String.raw`\sigma_s = \frac{M_{qp}}{z \cdot A_s}`, ...podstaw`\frac{${wpisz(Liczba.zKroku(M), 2)} \cdot 10^{6}}{${wpisz(Liczba.zKroku(z))} \cdot ${wpisz(polePretowNaMetr(plyta, n.sciag), 0)}}` });
    rysaCzesci(k, n.sciag, slad);
  }

  return sprawdzenie({
    id: 'plyta-krotkieRysy', nazwa: 'Rysy w krótkim przęśle', grupa: 'uzytkowalnosc', punkt: '7.3.4 (7.8), tabl. 7.1N', warunek: 'max', jednostka: 'mm', wartosc: n.w, granica: wMax, x: n.sciag.x,
    opis: { dobrze: 'Rysy w krótkim przęśle są na tyle wąskie, że stal jest chroniona.', zle: `Rysy w krótkim przęśle są za szerokie. Zagęść pręty ${STRONA_PRETOW[n.sciag.strona]} albo weź cieńsze o tym samym polu.` },
  });
}
