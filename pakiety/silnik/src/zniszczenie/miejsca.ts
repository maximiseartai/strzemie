/** Gdzie belka może pęknąć: główne pęknięcie z próby i przekroje, które puszczą po nim. */
import { zaokraglijX, type Model } from '../model.ts';
import { krzywaMK } from '../nieliniowa/krzywa-mk.ts';
import { oparcieWModelu } from '../oparcie.ts';
import { oparta, zamocowana } from '../podpory.ts';
import { ostatniaStacja, pierwszaStacja } from '../statyka/uklad.ts';
import { lyzwa, polaczeniaBelki } from './polaczenia.ts';
import type { PolaStanu, Proba, Tablica, Zniszczenie } from '../wyniki.ts';
import type { Mechanizm, Pekniecie } from './typy.ts';
import { MM, odspojoneDo, sekcjaW, strzemionaW, pretyW, wartosc } from './wspolne.ts';

const ZAPAS_PRZESLA = 0.4;

/** Rodzaj zniszczenia, który widać. Kształt z próby nie mówi, czy stal zdążyła popłynąć. */
export function rozpoznaj(model: Model, proba: Proba): Mechanizm {
  const z = proba.zniszczenie;
  switch (z.rodzaj) {
    case 'pekniecie':
      return pretyW(model, z.x, z.strona).length > 0 ? 'zerwaniePretow' : 'pekniecieBezPretow';
    case 'zerwaniePretow': return 'zerwaniePretow';
    case 'zmiazdzenie': {
      const h = model.geometria.h * MM;
      return proba.przeguby.some((p) => p.strona === z.strona && Math.abs(p.x - z.x) < 1.5 * h) ? 'zginanie' : 'wykruszenie';
    }
    case 'rysaUkosna': return strzemionaW(model, z.xSrodka) ? 'scinanieZeStrzemionami' : 'scinanieBezStrzemion';
    case 'rysaSpiralna': return 'skrecanie';
    default: return z satisfies never;
  }
}

export interface MiejsceZlacza {
  pekniecie: Pekniecie;
  glowne: boolean;
  /** Skręcanie rozrywa także ten przekrój. */
  skret: boolean;
}

const puste = { naPodporze: null, odprysk: null, odspojenieDo: null, skret: 1 as const, yOsi: 0, t: null, kat: 0, prety: [], strzemiona: [], zmiazdzenie: { dlugosc: 0, glebokosc: 0 } };

export function miejscaZlaczy(model: Model, proba: Proba, pola: PolaStanu, niewyznaczalna: boolean): MiejsceZlacza[] {
  const h = model.geometria.h * MM;
  const L = model.projekt.belka.dlugosc;
  const z = proba.zniszczenie;
  const glowne = wBelce(model, przyLicuPodpory(model, proba, glownePekniecie(model, proba)));
  const wynik: MiejsceZlacza[] = [{ pekniecie: glowne, glowne: true, skret: z.rodzaj === 'rysaSpiralna' }];
  const poprzeczne = (x: number, strona: 'dol' | 'gora'): Pekniecie =>
    wBelce(model, przyLicuPodpory(model, proba, { ...puste, ksztalt: 'poprzeczne', x, strona, odX: x, xSrodka: x, doX: x, yPretow: 0, prety: [], strzemiona: [] }));
  const dodaj = (m: MiejsceZlacza) => {
    const [a, b] = [Math.min(m.pekniecie.odX, m.pekniecie.doX), Math.max(m.pekniecie.odX, m.pekniecie.doX)];
    const wolne = wynik.every(({ pekniecie: p }) => a - Math.max(p.odX, p.doX) > 0.6 * h || Math.min(p.odX, p.doX) - b > 0.6 * h);
    // Kawałek belki krótszy niż pół wysokości nie jest osobną częścią, chyba że pęknięcie leży na samej ścianie.
    const { x } = m.pekniecie;
    const przyKoncu = (x > 1e-6 && x < 0.5 * h) || (x < L - 1e-6 && x > L - 0.5 * h) || polaczeniaBelki(model).some((g) => Math.abs(g.x - x) < 0.499 * h);
    if (wolne && !przyKoncu) wynik.push(m);
  };

  if (z.rodzaj === 'rysaSpiralna') {
    // Skręcanie między dwiema podporami trzyma belkę z obu stron, więc musi puścić także druga strona.
    const blokujace = model.projekt.belka.podpory.filter((p) => p.blokujeSkrecanie).map((p) => p.x).sort((a, b) => a - b);
    const lewa = blokujace.filter((x) => x < glowne.x - 1e-3).at(-1);
    const prawa = blokujace.find((x) => x > glowne.x + 1e-3);
    if (lewa !== undefined && prawa !== undefined) {
      // Druga spirala leży tam, gdzie moment skręcający ma przeciwny znak, czyli za miejscem, w którym belkę ukręcamy.
      const { T } = pola.sily;
      const znak = Math.sign(wartosc(model.x, T, zaokraglijX(glowne.x), 'lewa'));
      const przeciwne = Array.from(model.x.keys()).filter((k) => model.x[k]! > lewa && model.x[k]! < prawa && T[k]! * znak < 0).map((k) => model.x[k]!);
      const [od, do_] = przeciwne.length > 0 ? [Math.min(...przeciwne), Math.max(...przeciwne)] : [lewa, prawa];
      const poPrawej = (od + do_) / 2 > glowne.x;
      const wolneOd = poPrawej ? Math.max(od, glowne.doX) : od;
      const wolneDo = poPrawej ? do_ : Math.min(do_, glowne.odX);
      const polowa = Math.min(Math.abs(glowne.doX - glowne.odX) / 2, 0.48 * (wolneDo - wolneOd));
      const lustro = lewa + prawa - glowne.x;
      const x = Math.min(Math.max(lustro, wolneOd + polowa), wolneDo - polowa);
      if (przeciwne.length > 0 && polowa > 0.15 * h) {
        wynik.push({
          glowne: false, skret: true,
          pekniecie: { ...glowne, odprysk: null, prety: [], strzemiona: [], x, xSrodka: x, odX: x - polowa, doX: x + polowa, skret: znak > 0 ? -1 : 1 },
        });
      }
    }
    return wynik.sort((a, b) => a.pekniecie.x - b.pekniecie.x);
  }
  if (niewyznaczalna) {
    const { M } = pola.sily;
    const podpory = [...model.projekt.belka.podpory].sort((a, b) => a.x - b.x);
    // W przegubie moment jest zerowy, także nad podporą. Łyżwa jest osią symetrii, więc belka pęka przy niej jak w środku przęsła.
    const wPrzegubie = (x: number) => polaczeniaBelki(model).some((g) => g.zwalnia.obrot && Math.abs(g.x - x) < 1e-6);
    const nadPodporami = podpory.filter((p) => (zamocowana(p) || (p.x > 0 && p.x < L)) && !lyzwa(p) && !wPrzegubie(p.x)).map((p) => zaokraglijX(p.x));
    const wPrzeslach = podpory.slice(1).map((p, k) => {
      const [od, do_] = [pierwszaStacja(model.x, zaokraglijX(podpory[k]!.x)), ostatniaStacja(model.x, zaokraglijX(p.x))];
      let naj = od;
      for (let i = od; i <= do_; i++) if (M[i]! > M[naj]! * (1 + 1e-9)) naj = i;
      // Przęsło, które nawet jako osobna belka ma duży zapas, nie runie razem z sąsiednim.
      const swobodny = M[naj]! + (Math.abs(M[od]!) + Math.abs(M[do_]!)) / 2;
      const { Mu } = krzywaMK(model, sekcjaW(model, model.x[naj]!), 'dol', proba.materialy);
      if (swobodny < ZAPAS_PRZESLA * Mu) return null;
      if ([podpory[k]!, p].some((q) => lyzwa(q) && Math.abs(q.x - model.x[naj]!) < 0.15 * h)) return model.x[naj]!;
      const odKonca = Math.min(model.x[naj]! - model.x[od]!, model.x[do_]! - model.x[naj]!);
      return odKonca < 0.15 * (p.x - podpory[k]!.x) ? (podpory[k]!.x + p.x) / 2 : model.x[naj]!;
    });
    const przegub = (x: number) => proba.przeguby.some((p) => Math.abs(p.x - x) < 0.6 * h);
    // Przegub, który już płynie, jest ważniejszy niż miejsce, które mogłoby popłynąć.
    const kandydaci = [
      ...proba.przeguby.map((p) => ({ x: p.x, strona: p.strona })),
      ...nadPodporami.filter((x) => !przegub(x)).map((x) => ({ x, strona: 'gora' as const })),
      ...wPrzeslach.filter((x) => x !== null && !przegub(x)).map((x) => x!).map((x) => ({ x, strona: wartosc(model.x, M, zaokraglijX(x), 'lewa') < 0 ? 'gora' as const : 'dol' as const })),
    ];
    for (const { x, strona } of kandydaci) dodaj({ glowne: false, skret: false, pekniecie: poprzeczne(x, strona) });
  }
  return wynik.sort((a, b) => a.pekniecie.x - b.pekniecie.x);
}

/** Pęknięcie przy samym swobodnym końcu odcięłoby okruch bez masy. Zostawiamy tam tyle belki, żeby było co oderwać. */
function wBelce(model: Model, pekniecie: Pekniecie): Pekniecie {
  const { geometria: { h }, projekt: { belka: { dlugosc: L, podpory } } } = model;
  const p = wCzesci(model, pekniecie);
  const najmniej = Math.min(0.2 * h * MM, L / 4);
  const wSciane = (koniec: number) => podpory.some((q) => zamocowana(q) && Math.abs(q.x - koniec) < 1e-5);
  const [od, dokad] = [wSciane(0) ? 0 : najmniej, wSciane(L) ? L : L - najmniej];
  const w = (x: number) => Math.min(Math.max(x, od), dokad);
  return { ...p, x: w(p.x), odX: w(p.odX), xSrodka: w(p.xSrodka), doX: w(p.doX) };
}

/**
 * To samo przy połączeniu, które przecina belkę: rysa nie może przejść z jednej części do drugiej, więc cała odsuwa się od niego.
 * Przy łyżwie moment prawie się nie zmienia, więc pęknięcie staje pół wysokości dalej i zostawia przy niej porządny kawałek belki.
 */
function wCzesci(model: Model, p: Pekniecie): Pekniecie {
  const { geometria: { h }, projekt: { belka: { dlugosc: L } } } = model;
  const polaczenia = polaczeniaBelki(model);
  if (polaczenia.length === 0) return p;
  const lewe = polaczenia.filter((g) => g.x < p.x - 1e-9).at(-1);
  // Pęknięcie dokładnie w połączeniu należy do dłuższej z dwóch części.
  const [prawe, dalsze] = polaczenia.filter((g) => g.x >= p.x - 1e-9);
  const wPolaczeniu = prawe && prawe.x - p.x < 1e-9 && (dalsze?.x ?? L) - prawe.x > prawe.x - (lewe?.x ?? 0);
  const [a, b] = wPolaczeniu ? [prawe, dalsze] : [lewe, prawe];
  const zostaje = (g: typeof a) => (g ? (g.zwalnia.obrot ? 0.2 : 0.5) * h * MM : 0);
  const dlugosc = (b?.x ?? L) - (a?.x ?? 0);
  const [od, dokad] = [(a?.x ?? 0) + Math.min(zostaje(a), dlugosc / 4), (b?.x ?? L) - Math.min(zostaje(b), dlugosc / 4)];
  const [min, max] = [Math.min(p.x, p.odX, p.doX), Math.max(p.x, p.odX, p.doX)];
  // Najpierw przesuwamy ją w całości, żeby zachowała nachylenie, a dopiero resztę przycinamy.
  const przesun = a && min < od ? od - min : b && max > dokad ? dokad - max : 0;
  const w = (x: number) => Math.min(Math.max(x + przesun, a ? od : -Infinity), b ? dokad : Infinity);
  return { ...p, x: w(p.x), odX: w(p.odX), xSrodka: w(p.xSrodka), doX: w(p.doX) };
}

/** Spirala mieści się tam, gdzie moment skręcający ma jeden znak: po drugiej stronie miejsca, w którym belkę ukręcamy, rysy biegną odwrotnie. */
function zasiegSpirali({ x, projekt }: Model, T: Tablica, z: Extract<Zniszczenie, { rodzaj: 'rysaSpiralna' }>): { odX: number; doX: number } {
  const [l, p] = [pierwszaStacja(x, zaokraglijX(z.x)), ostatniaStacja(x, zaokraglijX(z.x))];
  const start = Math.abs(T[p]!) > Math.abs(T[l]!) ? p : l;
  let [a, b] = [start, start];
  while (a > 0 && T[a - 1]! * T[start]! > 0) a--;
  while (b < x.length - 1 && T[b + 1]! * T[start]! > 0) b++;
  const [od, do_] = [Math.max(z.odX, x[a]!), Math.min(z.doX, x[b]!)];
  // Z krótkiego odcinka zostaje jeszcze tyle, żeby rysa miała gdzie się owinąć.
  return do_ - od > projekt.przekroj.h * 3e-4 ? { odX: od, doX: do_ } : { odX: z.odX, doX: z.doX };
}

/**
 * Gdy siła stoi blisko podpory, wzory dają rysę dłuższą niż odstęp między nimi. Naprawdę biegnie ona od lica podpory do siły,
 * bo inaczej obie części leżałyby na podporze i nic by nie spadło.
 */
function konceRysyUkosnej(model: Model, z: Extract<Zniszczenie, { rodzaj: 'rysaUkosna' }>): { x1: number; x2: number } {
  const { geometria: { h }, projekt: { belka, obciazenia } } = model;
  // Przy rozciąganym dole rysa schodzi ku podporze, przy rozciąganej górze wznosi się od niej.
  const kuPodporze = Math.sign(z.strona === 'dol' ? z.x1 - z.x2 : z.x2 - z.x1);
  let [dol, gora] = z.strona === 'dol' ? [z.x1, z.x2] : [z.x2, z.x1];
  const zaSrodkiem = (x: number) => (x - z.xSrodka) * kuPodporze;
  const podpora = belka.podpory.filter((p) => zaSrodkiem(p.x) > -0.5 * h * MM).sort((a, b) => zaSrodkiem(a.x) - zaSrodkiem(b.x))[0];
  if (podpora && !polaczeniaBelki(model).some((g) => (g.x - z.xSrodka) * (podpora.x - g.x) > 0)) {
    const lico = podpora.x - kuPodporze * (zamocowana(podpora) ? 0 : Math.max(oparcieWModelu(model, podpora).doOsiTeoretycznej_m, 0.06 * h * MM));
    if ((dol - lico) * kuPodporze > 0) dol = lico;
    const sily = obciazenia.flatMap((o) => (o.rodzaj === 'sila' ? [o.x] : o.rodzaj === 'pojazd' ? o.osie.map((s) => o.x + s.dx) : []));
    for (const x of sily) if ((x - gora) * kuPodporze > 0 && (lico - x) * kuPodporze > 0.1 * h * MM) gora = x + kuPodporze * 0.09 * h * MM;
  }
  const [x1, x2] = z.strona === 'dol' ? [dol, gora] : [gora, dol];
  return Math.sign(x1 - x2) === Math.sign(z.x1 - z.x2) ? { x1, x2 } : { x1: z.x1, x2: z.x2 };
}

/**
 * Dolna otulina odpada od rysy aż do lica podpory, a na samej podporze zostaje, bo nie ma dokąd spaść. Górna leży na prętach.
 */
function odpadaOtulina(model: Model, proba: Proba, x1: number): number | null {
  const { geometria: { h }, projekt: { belka } } = model;
  const { zniszczenie: z } = proba;
  const odspojenieDo = odspojoneDo(model, proba);
  if (odspojenieDo === null || z.rodzaj !== 'rysaUkosna' || z.strona === 'gora') return null;
  const podpora = belka.podpory.find((p) => Math.abs(p.x - odspojenieDo) < 1e-3);
  const polowa = podpora ? Math.max(oparcieWModelu(model, podpora).doOsiTeoretycznej_m, 0.06 * h * MM) : 0;
  const kier = odspojenieDo < x1 ? 1 : -1;
  return (x1 - odspojenieDo) * kier > polowa + 0.02 ? odspojenieDo + kier * polowa : null;
}

/**
 * Nad podporą pośrednią beton jest dociśnięty, więc kruszy się obok niej, przy licu. Rysa zaczyna się od góry nad środkiem podpory,
 * a kończy przy licu od strony przęsła, które już się załamuje. Dzięki temu druga część belki dalej leży na podporze.
 */
function przyLicuPodpory(model: Model, proba: Proba, p: Pekniecie): Pekniecie {
  if (p.ksztalt !== 'poprzeczne' || p.strona !== 'gora') return p;
  const L = model.projekt.belka.dlugosc;
  const podpory = [...model.projekt.belka.podpory].sort((a, b) => a.x - b.x);
  const k = podpory.findIndex((q) => oparta(q) && Math.abs(q.x - p.x) < 1e-6 && q.x > 0 && q.x < L);
  if (k < 0) return p;
  const [poprzednia, nastepna] = [podpory[k - 1]?.x ?? 0, podpory[k + 1]?.x ?? L];
  const obrot = (od: number, do_: number) => proba.przeguby.filter((q) => q.x > od + 1e-6 && q.x < do_ - 1e-6).reduce((m, q) => Math.max(m, q.obrot), 0);
  const { V } = proba.kroki.at(-1)!.pola.sily;
  const [lewy, prawy] = [obrot(poprzednia, p.x), obrot(p.x, nastepna)];
  const wLewo = Math.abs(lewy - prawy) > 1e-6 ? lewy > prawy
    : Math.abs(wartosc(model.x, V, zaokraglijX(p.x), 'lewa')) >= Math.abs(wartosc(model.x, V, zaokraglijX(p.x), 'prawa'));
  const lico = p.x + (wLewo ? -1 : 1) * Math.max(oparcieWModelu(model, podpory[k]!).doOsiTeoretycznej_m, 0.06 * model.geometria.h * MM);
  return { ...p, x: lico, doX: lico, naPodporze: wLewo ? 'prawa' : 'lewa' };
}

function glownePekniecie(model: Model, proba: Proba): Pekniecie {
  const h = model.geometria.h * MM;
  const z = proba.zniszczenie;
  const wspolne = { ...puste, prety: [], strzemiona: [], x: z.rodzaj === 'rysaUkosna' ? z.xSrodka : z.x };
  switch (z.rodzaj) {
    case 'rysaUkosna': {
      const prety = pretyW(model, z.x1, z.strona);
      const As = prety.reduce((s, p) => s + p.As, 0);
      const yPretow = As > 0 ? (prety.reduce((s, p) => s + p.As * p.y, 0) / As) * MM : z.strona === 'dol' ? 0.1 * h : 0.9 * h;
      const { x1, x2 } = konceRysyUkosnej(model, z);
      return {
        ...wspolne, ksztalt: 'ukosne', strona: z.strona, odX: x1, xSrodka: Math.min(Math.max(z.xSrodka, Math.min(x1, x2)), Math.max(x1, x2)), doX: x2, yPretow,
        odspojenieDo: odpadaOtulina(model, proba, x1),
      };
    }
    case 'rysaSpiralna': {
      const { odX, doX } = zasiegSpirali(model, proba.kroki.at(-1)!.pola.sily.T, z);
      const x = (odX + doX) / 2;
      const M = wartosc(model.x, proba.kroki.at(-1)!.pola.sily.M, zaokraglijX(x), 'lewa');
      const s = strzemionaW(model, x);
      // Odpada otulina razem z narożem wewnątrz strzemienia, na długości ok. h (UNI-16).
      const bok = (1.5 * (model.projekt.zbrojenie.otulina + (s?.srednica ?? 0)) + 10) * MM;
      const polowa = Math.min(0.55 * h, (doX - odX) / 2);
      const odprysk = { odX: x - polowa, doX: x + polowa, bok: 1 as const, y: 0, doZ: model.geometria.kawalki[0]!.dol.do * MM, bokY: bok, bokZ: bok };
      return { ...wspolne, odprysk, ksztalt: 'spiralne', strona: M < 0 ? 'gora' : 'dol', x, odX, xSrodka: x, doX, yPretow: 0, skret: z.skret };
    }
    case 'zmiazdzenie':
      return { ...wspolne, ksztalt: 'poprzeczne', strona: z.strona, odX: z.x, xSrodka: z.x, doX: z.x, yPretow: 0, zmiazdzenie: { dlugosc: z.dlugosc * MM, glebokosc: z.glebokosc * MM } };
    case 'zerwaniePretow':
    case 'pekniecie':
      return { ...wspolne, ksztalt: 'poprzeczne', strona: z.strona, odX: z.x, xSrodka: z.x, doX: z.x, yPretow: 0 };
    default:
      return z satisfies never;
  }
}

/**
 * Belka ciągła nie wali się, gdy pokruszy się pierwszy przekrój. Musi jeszcze powstać tyle przegubów, żeby któreś przęsło stało się
 * mechanizmem. Zwraca, ile razy większe od nośności z próby jest obciążenie, które to robi: suma nośności przegubów przęsła względem
 * momentu, jakiego żąda od nich równowaga.
 */
export function zapasMechanizmu(model: Model, proba: Proba, pola: PolaStanu, miejsca: readonly MiejsceZlacza[]): number {
  if (miejsca.some((m) => m.skret)) return 1;
  const przeguby = miejsca.map(({ pekniecie: p }) => {
    const M = Math.abs(wartosc(model.x, pola.sily.M, zaokraglijX(p.x), 'lewa'));
    const { Mu, Mcr } = krzywaMK(model, sekcjaW(model, p.x), p.strona, proba.materialy);
    return { x: p.x, strona: p.strona, M, nosnosc: Math.max(M, Mu, Mu > 0 ? 0 : Mcr) };
  });
  const glowny = miejsca.findIndex((m) => m.glowne);
  przeguby[glowny]!.nosnosc = przeguby[glowny]!.M;
  const zapasy = przeguby.flatMap((srodek, i) => {
    // Mechanizm przęsła: przegub w środku i po jednym na końcach, chyba że przęsło kończy się tam swobodnie.
    if (srodek.strona !== 'dol') return [];
    const [lewy, prawy] = [przeguby[i - 1], przeguby[i + 1]];
    if (i !== glowny && i - 1 !== glowny && i + 1 !== glowny) return [];
    const podpory = model.projekt.belka.podpory.map((q) => q.x).sort((a, b) => a - b);
    const a = lewy?.strona === 'gora' ? lewy.x : (podpory.filter((x) => x < srodek.x).at(-1) ?? 0);
    const b = prawy?.strona === 'gora' ? prawy.x : (podpory.find((x) => x > srodek.x) ?? model.projekt.belka.dlugosc);
    const u = (srodek.x - a) / (b - a);
    const suma = (pole: 'M' | 'nosnosc') => srodek[pole] + (lewy?.strona === 'gora' ? (1 - u) * lewy[pole] : 0) + (prawy?.strona === 'gora' ? u * prawy[pole] : 0);
    return [suma('nosnosc') / Math.max(suma('M'), 1e-9)];
  });
  return zapasy.length > 0 ? Math.max(1, Math.min(...zapasy)) : 1;
}
