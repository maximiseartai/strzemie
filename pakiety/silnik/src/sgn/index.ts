/**
 * Stany graniczne nośności wzdłuż całej belki.
 *
 * Każda stacja jest liczona tą samą funkcją, która na żądanie zapisuje ślad (`sladSprawdzenia`), więc notka nie może się rozejść z wykresem.
 * W obwiedni największe M, V i T mogą pochodzić z różnych kombinacji. Łączymy je razem, co jest po bezpiecznej stronie.
 */
import { coZmienia, liczbyW } from '../co-zmienia.ts';
import { bezZrodel, Liczba, podstaw, wpisz, zrodlaKroku } from '../liczba.ts';
import type { Model, Sekcja } from '../model.ts';
import { przypadkiBelki, przypadkiPodstawowe, type Przypadek } from '../statyka/belka.ts';
import { obwiedniaSgn } from '../statyka/kombinacje.ts';
import { opiszMomentPodporowy, zmniejszNadPodporami } from '../statyka/moment-podporowy.ts';
import type { Analiza, Krok, Nosnosci, NosnosciBok, Obwiednia, Sprawdzenie, Tablica, Uwaga, Wytezenia } from '../wyniki.ts';
import {
  czyKonstrukcyjny, czySkreca, ilePretow, sladKonstrukcyjny, sprawdzeniaKonstrukcyjne, srednicaStrony, type IdWarunkuKonstrukcyjnego,
} from './konstrukcja.ts';
import { kawalkiW } from '../przekroj/kawalki.ts';
import { poleKola } from '../przekroj/prety.ts';
import { nosnosciPrzestrzenne, sladPrzestrzenny } from './przestrzennie.ts';
import { silaPrzyPodporach, strzemionaPrzySile, type SilaPoprzeczna } from './przypodporze.ts';
import { katSamegoSkrecania, najwiekszyCot, nosnoscScinania, polaczeniePolki, type NosnoscScinania, type SilaNaKratownice } from './scinanie.ts';
import { opiszStrone, przygotujStrony } from './strona-scinania.ts';
import { nosnoscSkrecania, podzialPretow, silaWSciance, type NosnoscSkrecania, type PodzialPretow } from './skrecanie.ts';
import {
  fcd, fywd, indeksNajwiekszego, najmniejszeD, ni, nieDotyczy, pl, przeciwna, sprawdzenie, stosunek, tex, wGore, wysokoscUzyteczna, type Strona,
} from './wspolne.ts';
import {
  brakDoMinimum, najgorszyStyk, NAZWA, naMetr, przesun, sekcjaW, radaZageszczenia, rozstawyTrzymajace, sprawdzPolke, stykiWzdluz, wDol10, wMiejscu, zageszczenie, zapas, zMinimum, type NajgorszyStyk, type Zageszczenie,
} from './wzdluz.ts';
import { jestZPrawej, kotwica, przebuduj, stacjaW } from './miejsce.ts';
import { momentZeZrodlami } from './moment-kroki.ts';
import { zrodlaNadPodpora } from './podpora-kroki.ts';
import { zeSladu } from './zrodla.ts';
import { poleZaPrzekrojem, zakotwieniaGrup } from './zakotwienie.ts';
import { nosnoscSciagu, opiszNosnoscSciagu } from '../tarcza/sciag.ts';
import { PracaTarcz } from '../tarcza/tarcze.ts';
import { warunekBeta } from './zakotwienie-podpory.ts';
import { nosnoscZginania, udzialZakotwienia, zakotwioneWMiejscu, type NosnoscZginania } from './zginanie.ts';

export { sprawdzeniaKonstrukcyjne } from './konstrukcja.ts';

export {
  katSamegoSkrecania, nosnoscScinania, polaczeniePolki, stykiPolek,
  type NosnoscScinania, type PolaczeniePolki, type SilyPrzekroju, type SilyStyku, type StykPolki,
} from './scinanie.ts';

export {
  nosnoscSkrecania, podzialPretow, przekrojZastepczy, silaWSciance,
  type NosnoscSkrecania, type PodzialPretow, type PrzekrojZastepczy, type SilyPasa,
} from './skrecanie.ts';

export { statusWytezenia, type Strona } from './wspolne.ts';

export {
  dlugoscZakotwienia, przyczepnoscPreta, warunkiGrup, zakotwieniaGrup, type DlugoscZakotwienia, type WarunkiZakotwienia,
} from './zakotwienie.ts';

export { nosnoscZginania, udzialZakotwienia, zakotwioneWMiejscu, type NosnoscZginania, type PostacWyczerpania } from './zginanie.ts';

export type RodzajNosnosci = 'zginanie' | 'scinanie' | 'skrecanie' | 'scinanieISkrecanie';

export type IdSprawdzeniaSgn = RodzajNosnosci | 'polkaISrodnik' | IdWarunkuKonstrukcyjnego;

export interface NosnosciWzdluz {
  nosnosci: Nosnosci;
  wytezenia: Pick<Wytezenia, RodzajNosnosci>;
  /** Obwiednia momentów przesunięta o a_l. */
  sgnPrzesunieta: Analiza['sgnPrzesunieta'];
  /** Siła poprzeczna porównywana z V_Rd, po redukcji przy podporach, kN. Różni się od obwiedni tylko blisko podpór. */
  VEdMiarodajne: Tablica;
  sprawdzenia: Sprawdzenie[];
  uwagi: Uwaga[];
  /** Tylko w belce, która zgina się też w bok. */
  nosnosciBok?: NosnosciBok | null;
  /** Krzywe nośności sekcji. Tylko w belce, która zgina się ukośnie. */
  krzywe?: Analiza['krzywe'];
}

const STRONY = ['dol', 'gora'] as const;

/** Wszystko, co wspólne dla stacji jednej belki. */
interface Belka {
  model: Model;
  lbd: number[];
  skreca: boolean;
  sila: SilaPoprzeczna;
  TEd: Tablica;
  obwiednia: Obwiednia;
  /** Momenty przesunięte o największe możliwe a_l. Wybierają stronę rozciąganą i ograniczają dobór kąta. */
  wstepne: Analiza['sgnPrzesunieta'];
  /** Strona rozciągana z tego samego układu co siła poprzeczna. */
  strony: ReturnType<typeof przygotujStrony>;
  zginanie: (i: number, strona: Strona, slad?: Krok[]) => NosnoscZginania;
  tarcze: PracaTarcz | null;
  przypadki: () => readonly Przypadek[];
  /** Te same siły na belce z innymi strzemionami. */
  zModelem: (model: Model) => Belka;
}

/** @param przypadki z `przypadkiPodstawowe`. Bez nich policzy je sama, gdy będą potrzebne: w belce z drugim kierunkiem i tam, gdzie moment zmienia znak. */
export function nosnosciWzdluz(model: Model, obwiednia: Obwiednia, przypadki?: readonly Przypadek[]): NosnosciWzdluz {
  return model.przestrzen ? nosnosciPrzestrzenne(model, obwiednia, przypadki) : policz(przygotuj(model, obwiednia, przypadki)).wynik;
}

/** Kroki obliczeń jednego sprawdzenia w jego miejscu miarodajnym. Puste, gdy sprawdzenie nie dotyczy tej belki. */
export function sladSprawdzenia(model: Model, obwiednia: Obwiednia, id: IdSprawdzeniaSgn, przypadki?: readonly Przypadek[]): Krok[] {
  if (czyKonstrukcyjny(id)) return sladKonstrukcyjny(model, obwiednia, id);

  if (model.przestrzen) return sladPrzestrzenny(model, obwiednia, id, przypadki);
  const belka = przygotuj(model, obwiednia, przypadki);
  const { wynik, scinania, przesuniete } = policz(belka);
  const slad: Krok[] = [];

  if (id === 'polkaISrodnik') {
    const n = najgorszyStyk(stykiWzdluz(belka, scinania));

    if (n) polaczeniePolki(model, n.sily, slad);

    return slad;
  }

  const i = id === 'zginanie' ? miejsceZginania(belka, wynik.wytezenia.zginanie) : indeksNajwiekszego(wynik.wytezenia[id]);

  if (wynik.wytezenia[id][i] === 0) return slad;

  switch (id) {
    case 'zginanie':
      wykorzystanieZginania(belka, przesuniete, scinania[i]!, i, slad);
      break;
    case 'scinanie':
      wykorzystanieScinania(belka, scinanieW(belka, i, slad), i, slad);
      break;
    case 'skrecanie':
      wykorzystanieSkrecania(belka, nosnoscSkrecania(model, sekcjaW(model, i), scinania[i]!.cotTheta, slad), i, slad);
      break;
    case 'scinanieISkrecanie': {
      const n = scinanieW(belka, i, slad);
      wykorzystanieLaczne(belka, przesuniete, n, nosnoscSkrecania(model, sekcjaW(model, i), n.cotTheta, slad), i, slad);
      break;
    }

    default:
      id satisfies never;
  }

  return slad;
}

function przygotuj(model: Model, obwiednia: Obwiednia, przypadki?: readonly Przypadek[]): Belka {
  const lbd = zakotwieniaGrup(model);
  const d = model.sekcje.map((s) => najmniejszeD(model, s));
  const p = model.projekt.parametry;
  const cotMax = p.cotTheta ?? p.cotThetaMax;
  const alMax = model.sekcje.map((s, i) => (s.strzemiona ? (0.9 * d[i]! * cotMax) / 2 : d[i]!));
  const policzone = new Map<Sekcja, Partial<Record<Strona, NosnoscZginania>>>();
  const tarcze = PracaTarcz.belki(model);

  return {
    model, lbd, obwiednia, tarcze,
    skreca: czySkreca(obwiednia),
    sila: silaPrzyPodporach(model, obwiednia, d, warunekBeta(model, obwiednia)),
    TEd: model.x.map((_, i) => Math.max(Math.abs(obwiednia.Tmin[i]!), Math.abs(obwiednia.Tmax[i]!))),
    wstepne: zeSciagami({ tarcze, obwiednia }, przesun(model.x, obwiednia, (i) => alMax[model.sekcjaStacji[i]!]!)),
    przypadki: () => przypadki ?? przypadkiBelki(model),
    strony: przygotujStrony(model, obwiednia, () => przypadki ?? przypadkiBelki(model)),
    zginanie(i, strona, slad) {
      const sekcja = zakotwioneWMiejscu(model, sekcjaW(model, i), lbd, model.x[i]!);

      const miejsce = { model, tarcze, sekcja, i, strona };

      if (slad) {
        const przekroju = nosnoscZginania(model, sekcja, strona);

        if (!opiszNosnoscSciagu(miejsce, przekroju, slad)) nosnoscZginania(model, sekcja, strona, slad);

        return nosnoscSciagu(miejsce, przekroju);
      }

      let zapamietane = policzone.get(sekcja);

      if (!zapamietane) policzone.set(sekcja, (zapamietane = {}));

      return nosnoscSciagu(miejsce, (zapamietane[strona] ??= nosnoscZginania(model, sekcja, strona)));
    },
    zModelem: (inny) => przygotuj(inny, obwiednia, przypadki),
  };
}

const zeSciagami = ({ tarcze, obwiednia }: Pick<Belka, 'tarcze' | 'obwiednia'>, przesuniete: Analiza['sgnPrzesunieta']): Analiza['sgnPrzesunieta'] => tarcze?.sciagi(obwiednia, przesuniete) ?? przesuniete;

/** Samo zginanie, razem ze ścinaniem, od którego zależy przesunięcie wykresu momentów. */
function policzZginanie(belka: Belka): { belka: Belka; scinania: ScinanieStacji[]; przesuniete: Analiza['sgnPrzesunieta']; zginanie: Tablica } {
  const { model, obwiednia } = belka;
  const scinania = Array.from(model.x, (_, i) => scinanieW(belka, i));
  const przesuniete = zeSciagami(belka, przesun(model.x, obwiednia, (i) => scinania[i]!.al));

  return { belka, scinania, przesuniete, zginanie: model.x.map((_, i) => wykorzystanieZginania(belka, przesuniete, scinania[i]!, i).wytezenie) };
}

function policz(belka: Belka) {
  const { model, sila, TEd } = belka;
  const n = model.x.length;
  const tablica = () => new Float64Array(n);

  const nosnosci: Nosnosci = {
    MRdDol: tablica(), MRdGora: tablica(), VRdc: tablica(), VRds: tablica(), VRdmax: tablica(), VRd: tablica(),
    cotTheta: tablica(), cotThetaT: tablica(), TRdc: tablica(), TRdmax: tablica(), TRd: tablica(),
  };

  const { scinania, przesuniete, zginanie } = policzZginanie(belka);
  const wytezenia = { zginanie, scinanie: tablica(), skrecanie: tablica(), scinanieISkrecanie: tablica() };
  const VEdMiarodajne = tablica();

  const skrecania = new Map<string, NosnoscSkrecania>();
  const katySkrecania = belka.skreca ? null : model.sekcje.map((s) => katSamegoSkrecania(model, s));

  for (let i = 0; i < n; i++) {
    const v = scinania[i]!;
    const katT = katySkrecania?.[model.sekcjaStacji[i]!] ?? v.cotTheta;
    const klucz = `${model.sekcjaStacji[i]}/${katT}`;
    let t = skrecania.get(klucz);

    if (!t) skrecania.set(klucz, (t = nosnoscSkrecania(model, sekcjaW(model, i), katT)));
    nosnosci.MRdDol[i] = belka.zginanie(i, 'dol').MRd;
    nosnosci.MRdGora[i] = belka.zginanie(i, 'gora').MRd;
    nosnosci.VRdc[i] = v.VRdc;
    nosnosci.VRds[i] = v.VRds;
    nosnosci.VRdmax[i] = v.VRdmax;
    nosnosci.VRd[i] = v.VRd;
    nosnosci.cotTheta[i] = v.cotTheta;
    nosnosci.cotThetaT[i] = katT;
    nosnosci.TRdc[i] = t.TRdc;
    nosnosci.TRdmax[i] = t.TRdmax;
    nosnosci.TRd[i] = t.TRd;
    const s = wykorzystanieScinania(belka, v, i);
    wytezenia.scinanie[i] = s.wytezenie;
    VEdMiarodajne[i] = s.poRedukcji;

    if (belka.skreca) {
      wytezenia.skrecanie[i] = stosunek(TEd[i]!, t.TRd);
      wytezenia.scinanieISkrecanie[i] = wykorzystanieLaczne(belka, przesuniete, v, t, i).wytezenie;
    }
  }

  const sprawdzenia = [
    sprawdzZginanie(belka, wytezenia.zginanie, przesuniete, scinania),
    sprawdzScinanie(belka, wytezenia.scinanie, scinania, sila),
    ...sprawdzSkrecanie(belka, wytezenia, scinania, przesuniete),
  ];

  const styki = stykiWzdluz(belka, scinania);
  const styk = najgorszyStyk(styki);

  if (styk) sprawdzenia.push(sprawdzPolke(belka, styk));
  sprawdzenia.push(...sprawdzeniaKonstrukcyjne(model, belka.obwiednia));

  const wynik: NosnosciWzdluz = {
    nosnosci, wytezenia, sgnPrzesunieta: przesuniete, VEdMiarodajne, sprawdzenia,
    uwagi: zbierzUwagi(belka, wytezenia, przesuniete, scinania, styki),
  };

  return { wynik, scinania, przesuniete };
}

// --- Jedna stacja ---

/** Nośność na ścinanie w stacji i część siły, która działa przy tej stronie rozciąganej. */
export interface ScinanieStacji extends NosnoscScinania {
  udzialSily: number;
}

/**
 * Tam, gdzie moment ma oba znaki, stronę rozciąganą wyznacza układ dający siłę poprzeczną. Gdzie indziej jest nią ta, po której przesunięty
 * moment jest większy.
 */
function scinanieW(belka: Belka, i: number, slad?: Krok[]): ScinanieStacji {
  const { wstepne, strony } = belka;
  const zObwiedni: Strona = wstepne.Mmax[i]! >= -wstepne.Mmin[i]! ? 'dol' : 'gora';
  const gotowe: Partial<Record<Strona, NosnoscScinania>> = {};
  const poStronie = (s: Strona) => (gotowe[s] ??= scinaniePoStronie(belka, i, s));
  const wybor = strony(i, (s) => poStronie(s).VRd);

  if (!wybor || (wybor.strona === zObwiedni && wybor.udzial === 1)) {
    return { ...(slad ? scinaniePoStronie(belka, i, zObwiedni, slad) : poStronie(zObwiedni)), udzialSily: 1 };
  }

  if (slad) opiszStrone(wybor, wysokoscUzyteczna(belka.model, sekcjaW(belka.model, i), wybor.strona), slad);

  // Przesunięcie wykresu momentów dotyczy zginania, więc zostaje dla strony, która zgina się mocniej.
  return { ...(slad ? scinaniePoStronie(belka, i, wybor.strona, slad) : poStronie(wybor.strona)), al: poStronie(zObwiedni).al, udzialSily: wybor.udzial };
}

function scinaniePoStronie(belka: Belka, i: number, strona: Strona, slad?: Krok[]): NosnoscScinania {
  const { model, sila } = belka;
  const [zwykla, zBeta] = [sila.wOdleglosciD[i]!, sila.zBeta[i]!];
  const katZalezyOdSily = model.projekt.parametry.cotTheta === null && sekcjaW(model, i).strzemiona !== null;

  if (!katZalezyOdSily || zBeta >= zwykla) {
    return scinanieZSily(belka, i, strona, zwykla, slad);
  }

  const wytezenie = (nosnosc: NosnoscScinania) => wykorzystanieScinania(belka, { ...nosnosc, udzialSily: 1 }, i).wytezenie;
  const [przyZwyklej, przyZBeta] = [scinanieZSily(belka, i, strona, zwykla), scinanieZSily(belka, i, strona, zBeta)];
  const zBetaLepiej = wytezenie(przyZBeta) < wytezenie(przyZwyklej);

  if (slad) {
    return scinanieZSily(belka, i, strona, zBetaLepiej ? zBeta : zwykla, slad);
  }

  return zBetaLepiej ? przyZBeta : przyZwyklej;
}

function scinanieZSily({ model, sila, TEd, skreca, lbd, wstepne, zginanie, tarcze }: Belka, i: number, strona: Strona, VEdNaStrzemiona: number, slad?: Krok[]): NosnoscScinania {
  const sekcja = sekcjaW(model, i);
  const d = wysokoscUzyteczna(model, sekcja, strona);

  return nosnoscScinania(model, sekcja, {
    VEd: sila.pelna[i]!, VEdNaStrzemiona,
    MEd: strona === 'dol' ? Math.max(0, wstepne.Mmax[i]!) : wstepne.Mmin[i]!,
    TEd: skreca ? TEd[i]! : 0,
    Asl: poleZaPrzekrojem(model, sekcja, strona, lbd, d, model.x[i]!),
    ...(skreca ? { MRd: zginanie(i, strona).MRd } : {}),
    zTarczy: tarcze?.krokRamienia(i, strona),
  }, slad);
}

function zasiegRysy({ model }: Belka, i: number, zasieg_m: number): Liczba {
  const [gdzie, zPrawej] = [kotwica(model, model.x[i] ?? Number.NaN), jestZPrawej(model, i)];

  return Liczba.prostoZDanych('Zasięg ukośnej rysy a_l', zasieg_m, 'm', () => coZmienia(model.projekt, liczbyW(Liczba.dane(model.projekt)), (projekt) => {
    const inny = przebuduj(model, projekt);
    const przypadki = przypadkiPodstawowe(inny);

    if (!przypadki.ok) return [Number.NaN];
    const belka = przygotuj(inny, zmniejszNadPodporami(inny, przypadki.wartosc, obwiedniaSgn(inny, przypadki.wartosc)), przypadki.wartosc);

    return [scinanieW(belka, stacjaW(inny, gdzie.wModelu(inny), zPrawej)).al / 1000];
  }).flat());
}

function wykorzystanieZginania(belka: Belka, { Mmin, Mmax }: Analiza['sgnPrzesunieta'], v: NosnoscScinania, i: number, slad?: Krok[]) {
  const strony = STRONY.map((strona) => {
    const MEd = Math.max(0, strona === 'dol' ? Mmax[i]! : -Mmin[i]!);

    return { strona, MEd, wytezenie: stosunek(MEd, belka.zginanie(i, strona).MRd) };
  });

  const n = strony[0]!.wytezenie >= strony[1]!.wytezenie ? strony[0]! : strony[1]!;

  if (slad) {
    const [x, al] = [belka.model.x[i]!, v.al / 1000];
    const podporowy = n.strona === 'gora' && belka.obwiednia.nadPodporami?.podpory.find((p) => x >= p.od - al - 1e-9 && x <= p.do + al + 1e-9 && Math.abs(p.przyjety - n.MEd) <= 1e-9 * n.MEd);

    const obciazona = { model: belka.model, przypadki: belka.przypadki() };

    const nadPodpora = podporowy ? opiszMomentPodporowy(podporowy, slad, zrodlaNadPodpora(obciazona, podporowy)) : null;
    const tarcza = belka.tarcze?.wStacji(i);
    const zasieg = tarcza ? { zasieg_m: tarcza.czesc.do - tarcza.czesc.od, zasieg: null } : { zasieg_m: al, zasieg: zasiegRysy(belka, i, al) };
    const moment = momentZeZrodlami({ ...obciazona, ...zasieg, obwiednia: belka.obwiednia, strona: n.strona, x, MEd: n.MEd });
    const zrodla = nadPodpora && zrodlaKroku(nadPodpora) ? podstaw`${wpisz(Liczba.zKroku(nadPodpora), 2)}` : moment?.podstawione;

    const krokMEd: Krok = {
      symbol: 'M_{Ed}', punkt: tarcza ? '6.5.3, 9.7(3)' : '9.2.1.3(2)', jednostka: 'kNm', wynik: n.MEd,
      opis: `${tarcza ? 'Największy moment w tej części belki, bo ściąg ciągnie z tą samą siłą aż do podpory.' : `Największy moment z odcinka ${pl(v.al)} mm w obie strony od przekroju, bo ukośna rysa przenosi rozciąganie o a_l.`}${moment ? ` Wypada ${moment.gdzie}, w x = ${pl(moment.x, 2)} m.` : ''}`,
      wzor: String.raw`${tarcza ? String.raw`M_{Ed} = \max |M(x')|` : String.raw`M_{Ed} = \max_{|x' - x| \le a_l} |M(x')|`}${podporowy ? String.raw` = M_{\text{podp}}` : ''}`,
      ...(zrodla ?? bezZrodel('Momentu nie da się rozłożyć na pojedyncze obciążenia.', tex(n.MEd, 2))),
    };

    slad.push(krokMEd);
    const maPrety = belka.zginanie(i, n.strona, slad).MRd > 0;
    const nosnosc = maPrety ? zeSladu(slad, 'M_{Rd}') : Liczba.przyjeta('Po rozciąganej stronie nie ma prętów, więc nośności też nie ma', 0, 'kNm');
    slad.push({
      symbol: String.raw`\frac{M_{Ed}}{M_{Rd}}`, punkt: '6.1', jednostka: '', wynik: n.wytezenie,
      opis: 'Wykorzystanie nośności na zginanie. Wartość 1 oznacza wyczerpanie.',
      wzor: String.raw`\frac{M_{Ed}}{M_{Rd}} \le 1`, ...podstaw`\frac{${wpisz(Liczba.zKroku(krokMEd), 2)}}{${wpisz(nosnosc, 2)}}`,
    });
  }

  return n;
}

interface WykorzystanieScinania {
  /** Para, która decyduje: siła i nośność, kN. */
  VEd: number;
  VRd: number;
  decyduje: 'nosnosc' | 'zmiazdzenie';
  wytezenie: number;
  /** Siła porównywana z V_Rd, kN. */
  poRedukcji: number;
  /** Wykorzystanie samych strzemion przez ścinanie. */
  strzemion: number;
}

function wykorzystanieScinania({ model, sila }: Belka, v: ScinanieStacji, i: number, slad?: Krok[]): WykorzystanieScinania {
  const { strzemiona: s } = sekcjaW(model, i);
  const pelna = sila.pelna[i]!;
  let VEd = v.udzialSily * sila.wOdleglosciD[i]!;
  let VRd = v.VRd;
  let strzemion = stosunek(VEd, v.VRds);
  // Redukcję β wolno zastosować, a nie trzeba: ze strzemionami wchodzi za nią dodatkowy warunek (6.19).
  const VBeta = v.udzialSily * sila.zBeta[i]!;

  if (VBeta < VEd) {
    const VRds619 = s ? strzemionaPrzySile(model, sila, i, s) : 0;
    // Dolnej granicy (6.2.b) norma tu nie dopuszcza, 6.2.2(6).
    const VRdBeta = Math.max(v.VRdcA, Math.min(v.VRds, v.VRdmax, VRds619));
    strzemion = Math.min(strzemion, stosunek(VBeta, Math.min(v.VRds, VRds619)));

    if (stosunek(VBeta, VRdBeta) < stosunek(VEd, VRd)) {
      slad?.push({
        symbol: 'V_{Ed,red}', punkt: '6.2.2(6), 6.2.3(8)', jednostka: 'kN', wynik: VBeta,
        opis: `Siła skupiona blisko podpory schodzi do niej częściowo wprost przez beton, więc ścinanie z ${pl(VEd, 1)} kN maleje. Dotyczy to siły przyłożonej od góry.`,
        wzor: String.raw`V_{Ed,red} = V_{Ed} - \sum (1 - \frac{a_v}{2 \cdot d}) \cdot V_{P}`,
        podstawienie: `${tex(VEd, 2)} - ${tex(VEd - VBeta, 2)}`,
      });

      if (s) {
        const stoi = sila.strzemionaBeta[i]!;
        const policzone = stoi < (s.Asw / s.rozstaw) * sila.odcinekBeta[i]!;
        slad?.push({
          symbol: 'V_{Rd,s,av}', punkt: '6.2.3(8) (6.19)', jednostka: 'kN', wynik: VRds619,
          opis: `Strzemiona między siłą a podporą, na środkowych trzech czwartych tego odcinka, muszą przenieść zmniejszoną siłę.${policzone ? ` Liczymy te, które tam stoją: ${pl(stoi / s.Asw)}.` : ''}`,
          wzor: policzone ? String.raw`V_{Rd,s,av} = \sum A_{sw} \cdot f_{ywd}` : String.raw`V_{Rd,s,av} = \frac{A_{sw}}{s} \cdot 0{,}75 \cdot a_v \cdot f_{ywd}`,
          podstawienie: policzone ? String.raw`${tex(stoi, 2)} \cdot ${tex(fywd(model))} \cdot 10^{-3}` : String.raw`\frac{${tex(s.Asw, 2)}}{${tex(s.rozstaw)}} \cdot ${tex(sila.odcinekBeta[i]!)} \cdot ${tex(fywd(model))} \cdot 10^{-3}`,
        });
      }

      if (VRdBeta === v.VRdcA) {
        slad?.push({
          symbol: 'V_{Rd,c}', punkt: '6.2.2(6), 6.2.2(1) (6.2.a)', jednostka: 'kN', wynik: v.VRdcA,
          opis: 'Zmniejszoną siłę norma pozwala porównać tylko z tym wzorem. Niektóre podręczniki dopuszczają też dolną granicę z v_min.',
          wzor: String.raw`V_{Rd,c} = \frac{0{,}18}{\gamma_C} \cdot k \cdot (100 \cdot \rho_l \cdot f_{ck})^{1/3} \cdot b_w \cdot d`, podstawienie: tex(v.VRdcA, 2),
        });
      }

      VEd = VBeta;
      VRd = VRdBeta;
    }
  }

  const poRedukcji = VEd;
  const wytezenie = stosunek(VEd, VRd);
  const zmiazdzenie = stosunek(pelna, v.VRdmax);
  const decyduje = zmiazdzenie > wytezenie ? 'zmiazdzenie' : 'nosnosc';

  if (decyduje === 'zmiazdzenie') {
    VEd = pelna;
    VRd = v.VRdmax;
  }

  const wynik = { VEd, VRd, decyduje, wytezenie: Math.max(wytezenie, zmiazdzenie), poRedukcji, strzemion } as const;
  slad?.push({
    symbol: String.raw`\frac{V_{Ed}}{V_{Rd}}`, punkt: decyduje === 'zmiazdzenie' ? '6.2.1(8)' : '6.2.1(8), 6.2.3(3)', jednostka: '', wynik: wynik.wytezenie,
    opis: decyduje === 'zmiazdzenie'
      ? 'Wykorzystanie betonu na zmiażdżenie, dla pełnej siły w licu podpory.'
      : 'Wykorzystanie nośności na ścinanie. Bliżej podpory niż d bierze się siłę z odległości d od jej lica.',
    wzor: String.raw`\frac{V_{Ed}}{V_{Rd}} \le 1`, podstawienie: String.raw`\frac{${tex(VEd, 2)}}{${tex(VRd, 2)}}`,
  });

  return wynik;
}

function wykorzystanieSkrecania({ TEd }: Belka, { TRd }: NosnoscSkrecania, i: number, slad?: Krok[]): void {
  slad?.push({
    symbol: String.raw`\frac{T_{Ed}}{T_{Rd}}`, punkt: '6.3.2', jednostka: '', wynik: stosunek(TEd[i]!, TRd),
    opis: 'Wykorzystanie nośności na samo skręcanie. Wartość 1 oznacza wyczerpanie.',
    wzor: String.raw`\frac{T_{Ed}}{T_{Rd}} \le 1`, podstawienie: String.raw`\frac{${tex(TEd[i]!, 3)}}{${tex(TRd, 3)}}`,
  });
}

interface WykorzystanieLaczne {
  wytezenie: number;
  decyduje: 'rysa' | 'beton' | 'strzemiona' | 'prety';
  /** Pas, w którym prętów zostaje najmniej. */
  pas: Strona;
  podzial: PodzialPretow;
}

/**
 * Ścinanie ze skręcaniem, a w prętach podłużnych także ze zginaniem. Każde ogniwo sumuje swoje wykorzystania,
 * a zbrojenie obliczeniowe jest zbędne, gdy beton nie zarysuje się ukośnie (6.31).
 */
function wykorzystanieLaczne(
  belka: Belka, { Mmin, Mmax }: Analiza['sgnPrzesunieta'], v: ScinanieStacji, t: NosnoscSkrecania, i: number, slad?: Krok[],
): WykorzystanieLaczne {
  const { model, sila, obwiednia } = belka;
  const TEd = belka.TEd[i]!;
  const V = wykorzystanieScinania(belka, v, i);
  const pelna = sila.pelna[i]!;
  const [zwykla, zBeta] = [{ V: sila.wOdleglosciD[i]!, VRdc: v.VRdc }, { V: sila.zBeta[i]!, VRdc: v.VRdcA }];
  const bezRysy = stosunek(zBeta.V, zBeta.VRdc) < stosunek(zwykla.V, zwykla.VRdc) ? zBeta : zwykla;

  // W skrzynce każda ścianka pracuje osobno, więc sprawdzamy tę, w której ścinanie i skręcanie mają ten sam kierunek.
  const scianka = t.lity || t.Ak === 0 ? null : t.rury[0]!;
  const odSkrecania = scianka ? silaWSciance(scianka, 0, TEd) : 0;

  // Ulga (6.31) dotyczy przekrojów litych. Bez skręcania skrzynka jest zwykłą belką ścinaną.
  const rysa = t.lity || TEd === 0 ? stosunek(TEd, t.TRdc) + stosunek(bezRysy.V, bezRysy.VRdc) : Infinity;

  const beton = scianka
    ? Math.max(stosunek(TEd, t.TRdmax), stosunek(silaWSciance(scianka, pelna, TEd), v.VRdmax / 2))
    : stosunek(TEd, t.TRdmax) + stosunek(pelna, v.VRdmax);

  const strzemiona = (scianka ? stosunek(odSkrecania, v.VRds / 2) : stosunek(TEd, t.TRdsStrzemiona)) + V.strzemion;
  const sekcja = zakotwioneWMiejscu(model, sekcjaW(model, i), belka.lbd, model.x[i]!);

  const pasy = STRONY.map((pas) => {
    const [MEd, MPrzesuniety] = pas === 'dol' ? [obwiednia.Mmax[i]!, Mmax[i]!] : [-obwiednia.Mmin[i]!, -Mmin[i]!];

    const sily = {
      MEd, MPrzesuniety, MRd: belka.zginanie(i, pas).MRd,
      zSciskania: MPrzesuniety < 0 ? belka.zginanie(i, przeciwna(pas)).z : 0, TEd, cotTheta: v.cotTheta,
    };

    const podzial = podzialPretow(model, sekcja, pas, sily);

    return { pas, sily, podzial, wytezenie: stosunek(podzial.calkowite - podzial.wolne, podzial.calkowite) };
  });

  const prety = pasy[0]!.wytezenie >= pasy[1]!.wytezenie ? pasy[0]! : pasy[1]!;

  const kratownica = Math.max(beton, strzemiona, prety.wytezenie);
  const wytezenie = Math.min(rysa, kratownica);
  const decyduje = rysa <= kratownica && Number.isFinite(rysa) ? 'rysa' : kratownica === beton ? 'beton' : kratownica === strzemiona ? 'strzemiona' : 'prety';

  if (slad) {
    const suma = (T: number, TRd: number, Vsk: string, wynik: number, k: Omit<Krok, 'podstawienie' | 'wynik' | 'jednostka'>) =>
      slad.push({ ...k, jednostka: '', wynik, podstawienie: String.raw`\frac{${tex(T, 3)}}{${tex(TRd, 3)}} + ${Vsk}` });

    if (scianka && v.VRdmax > 0) {
      const Vi = silaWSciance(scianka, pelna, TEd);
      slad.push({
        symbol: 'V_{i}', punkt: '6.3.2(1) (6.27)', jednostka: 'kN', wynik: Vi,
        opis: 'Siła w bardziej obciążonej ściance: połowa ścinania i przepływ od skręcania. W drugiej ściance ten przepływ się odejmuje.',
        wzor: String.raw`V_i = \frac{V_{Ed}}{2} + \frac{T_{Ed} \cdot z_i}{2 \cdot A_k}`,
        podstawienie: String.raw`\frac{${tex(pelna, 2)}}{2} + ${tex(odSkrecania, 2)}`,
      }, {
        symbol: String.raw`\eta_{beton}`, punkt: '6.3.2(4), 6.2.3 (6.9)', jednostka: '', wynik: beton,
        opis: 'Wykorzystanie krzyżulców: w tej ściance od obu sił razem, a w najcieńszej ściance obwodu od samego skręcania. Liczy się większe.',
        wzor: String.raw`\max(\frac{V_i}{V_{Rd,max} / 2}; \frac{T_{Ed}}{T_{Rd,max}})`,
        podstawienie: String.raw`\max(\frac{${tex(Vi, 2)}}{${tex(v.VRdmax / 2, 2)}}; \frac{${tex(TEd, 3)}}{${tex(t.TRdmax, 3)}})`,
      });
    } else if (t.TRdc > 0 && v.VRdc > 0) {
      suma(TEd, t.TRdc, String.raw`\frac{${tex(bezRysy.V, 2)}}{${tex(bezRysy.VRdc, 2)}}`, rysa, {
        symbol: String.raw`\eta_{rysa}`, punkt: '6.3.2(5) (6.31)',
        opis: 'Do wartości 1 beton nie rysuje się ukośnie i wystarcza zbrojenie minimalne. Powyżej 1 całość przejmuje kratownica.',
        wzor: String.raw`\frac{T_{Ed}}{T_{Rd,c}} + \frac{V_{Ed}}{V_{Rd,c}} \le 1`,
      });
      suma(TEd, t.TRdmax, String.raw`\frac{${tex(pelna, 2)}}{${tex(v.VRdmax, 2)}}`, beton, {
        symbol: String.raw`\eta_{beton}`, punkt: '6.3.2(4) (6.29)',
        opis: 'Ścinanie i skręcanie ściskają te same krzyżulce, więc ich wykorzystania się dodają.',
        wzor: String.raw`\frac{T_{Ed}}{T_{Rd,max}} + \frac{V_{Ed}}{V_{Rd,max}} \le 1`,
      });
    }

    if (scianka && v.VRds > 0) {
      suma(odSkrecania, v.VRds / 2, tex(V.strzemion, 4), strzemiona, {
        symbol: String.raw`\eta_{strzemiona}`, punkt: '6.3.2(2)',
        opis: 'Ramiona ścianki przenoszą swoją połowę ścinania i przepływ od skręcania.',
        wzor: String.raw`\frac{T_{Ed} \cdot z_i / (2 \cdot A_k)}{V_{Rd,s} / 2} + \frac{V_{Ed}}{V_{Rd,s}} \le 1`,
      });
    } else if (t.TRdsStrzemiona > 0 && v.VRds > 0) {
      suma(TEd, t.TRdsStrzemiona, tex(V.strzemion, 4), strzemiona, {
        symbol: String.raw`\eta_{strzemiona}`, punkt: '6.3.2(2)',
        opis: 'Zewnętrzne ramię strzemienia pracuje na skręcanie i na swoją część ścinania, więc te wykorzystania też się dodają.',
        wzor: String.raw`\frac{T_{Ed}}{T_{Rd,s,w}} + \frac{V_{Ed}}{V_{Rd,s}} \le 1`,
      });
    }

    podzialPretow(model, sekcja, prety.pas, prety.sily, slad);

    if (prety.podzial.calkowite > 0) {
      slad.push({
        symbol: String.raw`\eta_{prety}`, punkt: '6.3.2(3)', jednostka: '', wynik: prety.wytezenie,
        opis: 'Jaka część prętów tego pasa jest zajęta przez zginanie, ścinanie i skręcanie razem.',
        wzor: String.raw`\frac{A_{sl} - A_{sl,wolne}}{A_{sl}} \le 1`,
        podstawienie: String.raw`\frac{${tex(prety.podzial.calkowite)} - (${tex(prety.podzial.wolne)})}{${tex(prety.podzial.calkowite)}}`,
      });
    }

    slad.push({
      symbol: String.raw`\eta_{V+T}`, punkt: '6.3.2', jednostka: '', wynik: wytezenie,
      opis: 'Wykorzystanie przy wszystkich siłach razem: najsłabsze ogniwo kratownicy albo beton niezarysowany, jeśli wystarcza.',
      wzor: String.raw`\eta_{V+T} = \min(\eta_{rysa}; \max(\eta_{beton}; \eta_{strzemiona}; \eta_{prety}))`,
      podstawienie: [rysa, beton, strzemiona, prety.wytezenie].every(Number.isFinite)
        ? String.raw`\min(${tex(rysa, 3)}; \max(${tex(beton, 3)}; ${tex(strzemiona, 3)}; ${tex(prety.wytezenie, 3)}))` : tex(wytezenie, 3),
    });
  }

  return { wytezenie, decyduje, pas: prety.pas, podzial: prety.podzial };
}

// --- Sprawdzenia dla użytkownika ---

/** Przesunięty wykres ma płaski wierzchołek. Pokazujemy na nim miejsce, w którym moment naprawdę jest największy. */
const miejsceZginania = ({ obwiednia: { Mmin, Mmax } }: Belka, wytezenia: Tablica): number =>
  indeksNajwiekszego(wytezenia, (i) => Math.max(Mmax[i]!, -Mmin[i]!));

function sprawdzZginanie(belka: Belka, wytezenia: Tablica, przesuniete: Analiza['sgnPrzesunieta'], scinania: NosnoscScinania[]): Sprawdzenie {
  const { model } = belka;
  const i = miejsceZginania(belka, wytezenia);
  const opis = { id: 'zginanie', nazwa: 'Zginanie', grupa: 'nosnosc', punkt: '6.1', warunek: 'max', jednostka: 'kNm' } as const;

  if (wytezenia[i] === 0) return nieDotyczy({ ...opis, opis: 'Brak zginania.' });
  const { strona, MEd, wytezenie } = wykorzystanieZginania(belka, przesuniete, scinania[i]!, i);
  const n = belka.zginanie(i, strona);

  return sprawdzenie({
    ...opis, wartosc: MEd, granica: n.MRd, x: model.x[i]!,
    opis: {
      dobrze: `Pręty ${NAZWA[strona]} przenoszą moment w ${wMiejscu(model, i)}. ${zapas(wytezenie)}`,
      zle: radaNaZginanie(belka, wytezenia, przesuniete, n, strona, MEd, i),
    },
  });
}

/** O ile przedłużyć pręty, które w tym miejscu nie są zakotwione, żeby moment się zmieścił. null = przedłużenie nie wystarczy. */
function brakujacaDlugosc(
  { model, lbd }: Belka, { Mmin, Mmax }: Analiza['sgnPrzesunieta'], strona: Strona, MEd: number, i: number,
): { mm: number; doKoncaBelki: boolean } | null {
  const { zbrojenie: { prety: grupy }, belka: { dlugosc } } = model.projekt;
  const x = model.x[i]!;
  const zaKrotkie = grupy.flatMap((g, k) => (g.polozenie === strona && udzialZakotwienia(model.kawalki[k]!, lbd[k]!, x) < 1 ? [k] : []));

  if (zaKrotkie.length === 0) return null;
  const sekcja = sekcjaW(model, i);
  const pozostale = sekcja.prety.filter((p) => !zaKrotkie.includes(p.indeksGrupy));
  const bez = nosnoscZginania(model, { ...sekcja, prety: pozostale }, strona).MRd;
  const z = nosnoscZginania(model, { ...sekcja, prety: [...pozostale, ...zaKrotkie.flatMap((k) => model.prety[k]!)] }, strona).MRd;

  if (z < MEd) return null;

  let mm = 0;
  let doKoncaBelki = false;

  for (const k of zaKrotkie) {
    const { od: odX, do: doX } = kawalkiW(model.kawalki[k]!, x)[0] ?? { od: grupy[k]!.odX, do: grupy[k]!.doX };
    const lewy = x - odX < doX - x;
    const doKonca = (xj: number) => (lewy ? xj - odX : doX - xj) * 1000;
    let brak = 0;

    // W obie strony od miejsca miarodajnego, dopóki pręt jest potrzebny i niezakotwiony.
    for (const krok of [-1, 1]) {
      for (let j = i; j >= 0 && j < model.x.length; j += krok) {
        const udzial = ((strona === 'dol' ? Mmax[j]! : -Mmin[j]!) - bez) / (z - bez);

        if (udzial <= 0 || doKonca(model.x[j]!) >= lbd[k]!) break;
        brak = Math.max(brak, Math.min(1, udzial) * lbd[k]! - doKonca(model.x[j]!));
      }
    }

    mm = Math.max(mm, brak);
    doKoncaBelki ||= brak >= (lewy ? odX : dlugosc - doX) * 1000;
  }

  return { mm, doKoncaBelki };
}

const zagesc = (belka: Belka, wytezenia: Tablica): Zageszczenie<ReturnType<typeof policzZginanie>> | null =>
  zageszczenie(belka.model, wytezenia, (gestsza) => policzZginanie(belka.zModelem(gestsza)));

function radaNaZginanie(belka: Belka, wytezenia: Tablica, przesuniete: Analiza['sgnPrzesunieta'], n: NosnoscZginania, strona: Strona, MEd: number, i: number): string {
  const { model } = belka;
  const wx = wMiejscu(model, i);
  const srednica = srednicaStrony(model, strona);
  const sekcja = sekcjaW(model, i);
  const f = model.stal.fyk / model.projekt.parametry.gammaS;
  const gestsze = zagesc(belka, wytezenia);

  if (gestsze) {
    const { MRd } = gestsze.wynik.belka.zginanie(i, strona);

    return radaZageszczenia(wx, przeciwna(strona), sekcja.strzemiona?.rozstaw ?? 0, gestsze, `nośność wzrośnie z ${pl(n.MRd)} do ${pl(MRd)} kNm i wystarczy`);
  }

  const przedluzenie = brakujacaDlugosc(belka, przesuniete, strona, MEd, i);

  if (przedluzenie) {
    return `W ${wx} pręty ${NAZWA[strona]} kończą się za wcześnie albo nie są jeszcze zakotwione. ${przedluzenie.doKoncaBelki
      ? 'Doprowadź je do końca belki' : `Przedłuż je o co najmniej ${pl(Math.ceil(przedluzenie.mm / 10) * 10)} mm`}.`;
  }

  if (n.d === 0) {
    const d = model.geometria.h - model.projekt.zbrojenie.otulina - 20;

    return `W ${wx} brakuje prętów po stronie rozciąganej. Dodaj pręty ${NAZWA[strona]}, około ${ilePretow((MEd * 1e6) / (0.8 * d * f), srednica)}.`;
  }

  const pelna = nosnoscZginania(model, sekcja, strona);
  // Przyrost nośności na jednostkę pola maleje ze zbrojeniem, stąd ramię od osi obojętnej, a nie od wypadkowej.
  const wTarczy = belka.tarcze?.ramie(i, strona) ?? Infinity;
  const ramie = Math.min(pelna.d - pelna.x * Math.max(1, MEd / pelna.MRd), wTarczy);
  const jest = nosnoscSciagu({ model, tarcze: belka.tarcze, sekcja, i, strona }, pelna).MRd;
  const brakuje = ((MEd - jest) * 1e6) / (f * ramie);

  if (n.postac === 'przezbrojony' || (ramie < 0.4 * pelna.d && wTarczy > ramie)) {
    return `W ${wx} miażdży się beton, zanim zadziała cała stal, więc samo dokładanie prętów nie pomoże. Zwiększ wysokość lub szerokość przekroju albo klasę betonu.`;
  }

  return `Dodaj w ${wx} pręty ${NAZWA[strona]}: brakuje około ${wGore(brakuje / 100, 1)} cm², czyli ${ilePretow(brakuje, srednica)}. Możesz też zwiększyć wysokość belki.`;
}

/** Największy rozstaw istniejących strzemion, który przeniesie siłę, mm. null = nie wytrzyma już beton. */
function potrzebnyRozstaw(model: Model, z: number, Asw: number, { naStrzemiona, naBeton }: SilaNaKratownice): number | null {
  const cot = najwiekszyCot(model, naBeton, (model.geometria.bw * z * ni(model) * fcd(model)) / 2e3);

  return cot === null ? null : (Asw * z * fywd(model) * cot) / (naStrzemiona * 1e3);
}

function sprawdzScinanie(belka: Belka, wytezenia: Tablica, scinania: ScinanieStacji[], sila: SilaPoprzeczna): Sprawdzenie {
  const { model } = belka;
  const i = indeksNajwiekszego(wytezenia);
  const v = scinania[i]!;
  const { strzemiona: s } = sekcjaW(model, i);
  const opis = { id: 'scinanie', nazwa: 'Ścinanie', grupa: 'nosnosc', warunek: 'max', jednostka: 'kN' } as const;

  if (wytezenia[i] === 0) return nieDotyczy({ ...opis, punkt: '6.2.3 (6.8)', opis: 'Brak ścinania.' });
  const { VEd, VRd, decyduje, wytezenie } = wykorzystanieScinania(belka, v, i);
  const wx = wMiejscu(model, i);

  const rada = (): string => {
    if (v.d === 0) return `W ${wx} brakuje prętów podłużnych po stronie rozciąganej, a bez nich strzemiona nie mają się o co oprzeć. Dodaj pręty ${NAZWA[v.strona]}.`;
    const Asw = s?.Asw ?? 2 * model.geometria.srodniki.length * poleKola(8);
    const rozstaw = potrzebnyRozstaw(model, Math.min(0.9 * v.d, belka.tarcze?.ramie(i, v.strona) ?? Infinity), Asw, { naStrzemiona: v.udzialSily * sila.wOdleglosciD[i]!, naBeton: sila.pelna[i]! });

    if (decyduje === 'zmiazdzenie' || rozstaw === null) {
      return `W ${wx} miażdży się beton, więc gęstsze strzemiona nie pomogą. Zwiększ szerokość lub wysokość środnika albo klasę betonu.`;
    }

    const co = pl(Math.max(10, wDol10(rozstaw)));

    if (!s) return `Beton sam nie przeniesie tej siły. Dodaj w ${wx} strzemiona dwuramienne fi 8 co najwyżej co ${co} mm.`;

    return `Zagęść strzemiona w ${wx} do najwyżej ${co} mm${rozstaw < 80 ? ' albo użyj grubszych lub z większą liczbą ramion' : ''}.`;
  };

  const punkt = decyduje === 'zmiazdzenie' ? (s ? '6.2.3 (6.9)' : '6.2.2 (6.5)') : v.VRd === v.VRdc ? '6.2.2 (6.2)' : v.VRds < v.VRdmax ? '6.2.3 (6.8)' : '6.2.3 (6.9)';

  return sprawdzenie({
    ...opis, punkt, wartosc: VEd, granica: VRd, x: model.x[i]!,
    opis: { dobrze: `${s ? 'Strzemiona i beton przenoszą' : 'Sam beton przenosi'} siłę poprzeczną w ${wx}. ${zapas(wytezenie)}`, zle: rada() },
  });
}

function sprawdzSkrecanie(
  belka: Belka, wytezenia: NosnosciWzdluz['wytezenia'], scinania: ScinanieStacji[], przesuniete: Analiza['sgnPrzesunieta'],
): Sprawdzenie[] {
  const { model, TEd } = belka;
  const samo = { id: 'skrecanie', nazwa: 'Skręcanie', grupa: 'nosnosc', punkt: '6.3.2', warunek: 'max', jednostka: 'kNm' } as const;
  const razem = { id: 'scinanieISkrecanie', nazwa: 'Ścinanie ze skręcaniem', grupa: 'nosnosc', punkt: '6.3.2(4) (6.29)', warunek: 'max', jednostka: '' } as const;

  if (!belka.skreca) return [samo, razem].map((o) => nieDotyczy({ ...o, opis: 'Brak skręcania.' }));

  const PRZEKROJ_ZA_MALY = 'miażdży się beton, więc gęstsze strzemiona nie pomogą. Zwiększ szerokość lub wysokość środnika albo klasę betonu';
  const i = indeksNajwiekszego(wytezenia.skrecanie);
  const t = nosnoscSkrecania(model, sekcjaW(model, i), scinania[i]!.cotTheta);
  const s = sekcjaW(model, i).strzemiona;
  const ogniwo = Math.min(t.TRdmax, t.TRdsStrzemiona, t.TRdsPodluzne);

  const radaT = t.Ak === 0 ? `Środnik jest za wąski, żeby opierać się skręcaniu. Zwiększ jego szerokość.`
    : t.TRdmax < TEd[i]! ? `W ${wMiejscu(model, i)} ${PRZEKROJ_ZA_MALY}.`
      : !s ? `Beton sam nie przeniesie skręcania. Dodaj w ${wMiejscu(model, i)} zamknięte strzemiona, także pręty w każdym narożu.`
        : ogniwo === t.TRdsStrzemiona ? `Zagęść strzemiona w ${wMiejscu(model, i)} do najwyżej ${pl(Math.max(10, wDol10((s.rozstaw * t.TRdsStrzemiona) / TEd[i]!)))} mm.`
          : `W ${wMiejscu(model, i)} brakuje prętów podłużnych na obwodzie. Dodaj pręty w słabszym pasie albo po bokach.`;

  const j = indeksNajwiekszego(wytezenia.scinanieISkrecanie);
  const v = scinania[j]!;
  const sj = sekcjaW(model, j).strzemiona;
  const l = wykorzystanieLaczne(belka, przesuniete, v, nosnoscSkrecania(model, sekcjaW(model, j), v.cotTheta), j);
  const wx = wMiejscu(model, j);

  const radaVT = !sj ? `Beton sam nie przeniesie ścinania razem ze skręcaniem. Dodaj w ${wx} zamknięte strzemiona i pręty w narożach.`
    : l.decyduje === 'beton' ? `W ${wx} ${PRZEKROJ_ZA_MALY}.`
      : l.decyduje === 'prety' ? `W ${wx} pręty ${NAZWA[l.pas]} nie wystarczą na zginanie i skręcanie razem. Brakuje ${wGore(-l.podzial.wolne / 100, 1)} cm², czyli ${ilePretow(-l.podzial.wolne, srednicaStrony(model, l.pas))}.`
        : `Zagęść strzemiona w ${wx} do najwyżej ${pl(Math.max(10, wDol10(sj.rozstaw / l.wytezenie)))} mm.`;

  const ogniwoBetonu = t.lity && t.TRdc >= ogniwo;
  const OGNIWO = { rysa: 'beton nie rysuje się ukośnie', beton: 'krzyżulce betonowe', strzemiona: 'strzemiona', prety: `pręty ${NAZWA[l.pas]}` };

  return [
    zMinimum(sprawdzenie({
      ...samo, wartosc: TEd[i]!, granica: t.TRd, x: model.x[i]!,
      opis: { dobrze: `Przekrój przenosi moment skręcający w ${wMiejscu(model, i)}. ${zapas(wytezenia.skrecanie[i]!)}`, zle: radaT },
    }), ogniwoBetonu ? brakDoMinimum(model, i, scinania[i]!.strona) : null),
    zMinimum(sprawdzenie({
      ...razem, punkt: l.decyduje === 'rysa' ? '6.3.2(5) (6.31)' : l.decyduje === 'beton' ? '6.3.2(4) (6.29)' : l.decyduje === 'prety' ? '6.3.2(3) (6.28)' : '6.3.2(2)',
      wartosc: l.wytezenie, granica: 1, x: model.x[j]!,
      opis: { dobrze: `Belka przenosi ścinanie, skręcanie i zginanie razem. Najbliżej granicy: ${OGNIWO[l.decyduje]}. ${zapas(l.wytezenie)}`, zle: radaVT },
    }), l.decyduje === 'rysa' ? brakDoMinimum(model, j, v.strona) : null),
  ];
}

function zbierzUwagi(
  belka: Belka, wytezenia: NosnosciWzdluz['wytezenia'], przesuniete: Analiza['sgnPrzesunieta'], scinania: NosnoscScinania[], styki: NajgorszyStyk[],
): Uwaga[] {
  const { model, sila } = belka;
  const { projekt } = model;
  const uwagi: Uwaga[] = [];

  const wysoka = scinania.findIndex((v, i) => v.d > 600 && sekcjaW(model, i).strzemiona === null && sila.wOdleglosciD[i]! > 0);

  if (wysoka >= 0) {
    uwagi.push({
      poziom: 'ostrzezenie', pole: 'zbrojenie.strzemiona',
      tresc: `Belka bez strzemion ma wysokość użyteczną ${pl(scinania[wysoka]!.d)} mm. W badaniach belki wyższe niż 600 mm niszczyły się średnio przy około 85% nośności na ścinanie z normy, więc wynik może być zbyt optymistyczny. Dodaj strzemiona.`,
    });
  }

  const i = miejsceZginania(belka, wytezenia.zginanie);

  if (wytezenia.zginanie[i]! > 0) {
    const { strona } = wykorzystanieZginania(belka, przesuniete, scinania[i]!, i);

    if (belka.zginanie(i, strona).postac === 'przezbrojony') {
      const sekcja = sekcjaW(model, i);
      const gestsze = rozstawyTrzymajace(sekcja).find((rozstaw) => nosnoscZginania(model, { ...sekcja, strzemiona: { ...sekcja.strzemiona!, rozstaw } }, strona).postac === 'stalPlynie');
      uwagi.push({
        poziom: 'ostrzezenie', pole: gestsze === undefined ? 'przekroj' : 'zbrojenie.strzemiona',
        tresc: `W ${wMiejscu(model, i)} przekrój jest przezbrojony: beton zmiażdży się, zanim pręty zaczną płynąć, czyli bez ostrzeżenia. ${gestsze === undefined
          ? 'Zwiększ przekrój albo klasę betonu' : `Zagęść strzemiona do najwyżej ${pl(gestsze)} mm, żeby pręty ściskane pomogły betonowi`}.`,
      });
    }
  }

  const { polki, otwor } = model.geometria;

  if (belka.skreca && polki.length > 0 && !otwor) {
    uwagi.push({
      poziom: 'informacja', pole: 'przekroj',
      tresc: projekt.zbrojenie.polki?.zamkniete
        ? 'Przekrój z półkami skręca się jak kilka osobnych prostokątów. Program próbuje kilku podziałów i bierze najmocniejszy. To przyjęte założenie, bo norma nie mówi, jak dzielić.'
        : 'Skręcanie liczymy na samym środniku, jako prostokącie. Półki trochę by pomogły, więc wynik jest po bezpiecznej stronie.',
    });
  }

  const potrzeba = Math.max(0, ...styki.map((s) => s.wynik.AsfNaS));

  if (potrzeba > 0 && projekt.zbrojenie.polki === null) {
    uwagi.push({
      poziom: 'ostrzezenie', pole: 'przekroj',
      tresc: `Półka potrzebuje prętów poprzecznych: ${naMetr(potrzeba)}. Podaj zbrojenie półek albo dopilnuj go na rysunku.`,
    });
  }

  return uwagi;
}
