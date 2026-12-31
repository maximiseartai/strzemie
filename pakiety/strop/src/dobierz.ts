/**
 * Dobór całego stropu od góry do dołu: płyta, żebro, podciąg, słup, stopa. Każdy element dostaje siły po tym, co stało się nad nim, więc grubsza płyta
 * dociąża stopę jeszcze w tym samym przejściu. Najpierw próbują same pręty, a wymiary rosną tylko tam, gdzie żadne pręty nie wystarczą.
 *
 * Trwa sekundy, więc uruchamia się go na życzenie. Czego nie da się naprawić, zostaje przekroczone.
 */
import {
  analizuj, analizujPlyte, dobierzPretyStopy, dobierzRozstaw, dobierzSlup, dobierzStope, dobierzZbrojenie, OPCJE_DOBORU_STOPY, poleKola, wymiarujPlyte, type DaneSlupa, type DaneStopy, type Plyta, type Projekt, type Propozycja, type PrzekrojSlupa, type Sprawdzenie, type WynikAnalizy, type ZbrojenieSlupa, zasiegPodwieszenia_m,
} from '@strzemie/silnik';
import { ID_SLUPA, ID_STOPY, policzSlupUkladu, policzStopeUkladu } from '@strzemie/uklady';
import { bezPretowPlyty } from './nad-zebrem.ts';
import { ukladSlupa, ukladStopy } from './na-uklad.ts';
import { bezOdpornosci } from './odpornosc.ts';
import type { Element, Slup, Stopa, Teczka } from './schemat.ts';
import { policzSily, type Sily, type SilySztuki } from './sily.ts';
import { sprawdzElement, type WynikElementu } from './sprawdz.ts';
import { ustawGrubosc } from './zbuduj.ts';

export type CoDobrac = 'prety' | 'wymiaryIPrety';

type PoKroku = () => void;

export function dobierzStrop(teczka: Teczka, co: CoDobrac, poKroku: PoKroku = () => undefined): Teczka {
  const dobrana = dobierzBezOgnia(bezOdpornosci(teczka), co, poKroku);
  return { ...dobrana, ustawienia: teczka.ustawienia };
}

function dobierzBezOgnia(teczka: Teczka, co: CoDobrac, poKroku: PoKroku): Teczka {
  const start = policzSily(teczka);
  if (!start.ok) return teczka;
  const odGory = [...new Set([...start.sztuki.values()].map((s) => s.sztuka.element.id))];
  return odGory.reduce((t, id) => {
    const e = t.elementy.find((q) => q.id === id)!;
    poKroku();
    const sily = policzSily(t);
    if (!sily.ok || sily.nieliczone.has(id)) return t;
    switch (e.rodzaj) {
      case 'plyta': return zPlyta(t, e, co, poKroku);
      case 'belka': return zBelka(t, e, co, poKroku);
      case 'slup': return podmien(t, { ...e, slup: dobranySlup(t, e.slup, wersje(t, sily, e), co, poKroku) });
      case 'stopa': return podmien(t, { ...e, stopa: dobranaStopa(t, e.stopa, wersje(t, sily, e), co, poKroku) });
      default: return e satisfies never;
    }
  }, teczka);
}

const podmien = (t: Teczka, e: Element): Teczka => ({ ...t, elementy: t.elementy.map((q) => (q.id === e.id ? e : q)) });
const spelnia = (sprawdzenia: readonly Sprawdzenie[]): boolean => !sprawdzenia.some((s) => s.status === 'przekroczone');

/** Po jednej sztuce na każdy zestaw sił, który się powtarza. Wszystkie sztuki mają być takie same, więc dobieramy je naraz do każdej z nich. */
function wersje(t: Teczka, sily: Extract<Sily, { ok: true }>, e: Element): SilySztuki[] {
  const w = sprawdzElement({ ...t, elementy: t.elementy.map((q) => (q.id === e.id ? bezZbrojenia(q) : q)) }, sily, e.id);
  return (w?.wersje ?? []).map(({ nry }) => sily.sztuki.get(`${e.id}#${nry[0]}`)!);
}
/** Bez prętów program nie liczy nośności, więc sam podział na wersje nic nie kosztuje. */
function bezZbrojenia(e: Element): Element {
  if (e.rodzaj === 'slup') { const { zbrojenie: _, ...slup } = e.slup; return { ...e, slup }; }
  if (e.rodzaj === 'stopa') { const { zbrojenie: _, ...stopa } = e.stopa; return { ...e, stopa }; }
  return e;
}

// ---------------------------------------------------------------- płyta

const NAJGRUBSZA = 300;
/** Pręty z tabeli wymiarowania, a gdy to za mało, płyta grubsza o centymetr. */
function zPlyta(t: Teczka, e: Extract<Element, { rodzaj: 'plyta' }>, co: CoDobrac, poKroku: PoKroku): Teczka {
  const dobierz = (plyta: Plyta): { plyta: Plyta; dobrze: boolean } => {
    poKroku();
    const w = analizujPlyte(plyta);
    if (!w.ok) return { plyta, dobrze: false };
    const po = zazbrojPlyte(plyta, wymiarujPlyte(w));
    const wynik = analizujPlyte(po);
    return { plyta: po, dobrze: wynik.ok && spelnia(wynik.analiza.sprawdzenia) };
  };
  const pierwsza = dobierz(e.plyta);
  let naj = pierwsza;
  for (let h = e.plyta.grubosc + 10; co === 'wymiaryIPrety' && !naj.dobrze && h <= NAJGRUBSZA; h += 10) naj = dobierz({ ...e.plyta, grubosc: h });
  const { plyta } = naj.dobrze ? naj : pierwsza;
  const zPolkami = ustawGrubosc(t, e.id, plyta.grubosc);
  return podmien(zPolkami, { ...e, plyta });
}

// ---------------------------------------------------------------- belki

/** Wyższa belka jest cięższa, a gęstsze strzemiona przy żebrach zmieniają ścinanie, więc po każdej zmianie sprawdza się ją jeszcze raz. */
const PRZEJSC = 4;
function zBelka(t0: Teczka, e0: Extract<Element, { rodzaj: 'belka' }>, co: CoDobrac, poKroku: PoKroku): Teczka {
  let t = podmien(t0, { ...e0, projekt: zeStrzemionami(e0.projekt, bezPodwieszenia(e0.projekt.zbrojenie.strzemiona)) });
  for (let i = 0; i < PRZEJSC; i++) {
    poKroku();
    const w = sprawdzElement(t, policzSily(t), e0.id) as Extract<WynikElementu, { rodzaj: 'belka' }>;
    const { projekt, wynik } = w.wersje[w.miarodajny]!;
    // Podwieszenie żeber załatwiają strzemiona obok nich. Ogólny dobór zagęściłby je na całej belce, więc go o to nie pytamy.
    const reszta = wynik.ok ? wynik.analiza.sprawdzenia.filter((s) => s.id !== 'podwieszenie') : [];
    if (i > 0 && spelnia(reszta)) break;
    const zPolka = { ...projekt, zbrojenie: { ...projekt.zbrojenie, polki: pretyPolki(projekt, wynik) } };
    const p = wybierz(dobierzZbrojenie(i === 0 ? odGory(zPolka) : zPolka, poKroku).propozycje, co);
    if (i > 0 && !p) break;
    const { zbrojenie, przekroj } = p?.projekt ?? zPolka;
    const po: Projekt = { ...projekt, zbrojenie, ...(co === 'wymiaryIPrety' && { przekroj }) };
    const e = t.elementy.find((q) => q.id === e0.id) as typeof e0;
    t = podmien(t, { ...e, projekt: { ...e.projekt, zbrojenie: bezPretowPlyty({ ...zbrojenie, strzemiona: podwieszone(po, poKroku) }, projekt.zbrojenie, e.projekt.zbrojenie), przekroj: po.przekroj } });
    // Dobór powiedział już, że więcej nie zrobi, więc element zostaje przekroczony. Drugie pytanie trwałoby kolejne sekundy.
    if (p ? p.pozostale.length > 0 : !spelnia(reszta)) break;
  }
  return t;
}

const odGory = (p: Projekt): Projekt => ({ ...p, obciazenia: p.obciazenia.map((o) => ('poziom' in o ? { ...o, poziom: 'gora' as const } : o)) });
const zeStrzemionami = (p: Projekt, strzemiona: Strzemiona): Projekt => ({ ...p, zbrojenie: { ...p.zbrojenie, strzemiona } });

type Strzemiona = Projekt['zbrojenie']['strzemiona'];
const PRZY_ZEBRZE = 'zebro-';
/** Odcinki przy żebrach z poprzedniego doboru wracają do sąsiednich, bo żebra mogły się od tego czasu przesunąć. */
function bezPodwieszenia(strefy: Strzemiona): Strzemiona {
  const zostaja = strefy.filter((s) => !s.id.startsWith(PRZY_ZEBRZE));
  if (zostaja.length === strefy.length || zostaja.length === 0) return strefy;
  return zostaja.reduce<Strzemiona>((w, s, i) => {
    const doX = zostaja[i + 1]?.odX ?? strefy.at(-1)!.doX;
    const ostatnia = w.at(-1);
    if (ostatnia && ostatnia.srednica === s.srednica && ostatnia.rozstaw === s.rozstaw && ostatnia.ramiona === s.ramiona) return [...w.slice(0, -1), { ...ostatnia, doX }];
    return [...w, { ...s, odX: i === 0 ? strefy[0]!.odX : s.odX, doX }];
  }, []);
}

/** Tyle odcinków przyjmuje dokument belki. */
const NAJWIECEJ_ODCINKOW = 12;
const naMilimetr = (s: Strzemiona[number]): number => (s.ramiona * poleKola(s.srednica)) / s.rozstaw;
/** Gdy żeber jest dużo, dwa najbliższe odcinki łączą się razem z przerwą między nimi. Gęściej zawsze wolno. */
function polacz(strefy: Strzemiona): Strzemiona {
  if (strefy.length <= NAJWIECEJ_ODCINKOW) return strefy;
  const przerwy = strefy.flatMap((s, i) => (i > 0 && i < strefy.length - 1 && strefy[i - 1]!.id.startsWith(PRZY_ZEBRZE) && strefy[i + 1]!.id.startsWith(PRZY_ZEBRZE) ? [{ i, dlugosc: s.doX - s.odX }] : []));
  if (przerwy.length === 0) return strefy;
  const { i } = przerwy.reduce((a, b) => (b.dlugosc < a.dlugosc - 1e-9 ? b : a));
  const trzy = strefy.slice(i - 1, i + 2);
  const gesta = trzy.reduce((a, b) => (naMilimetr(b) > naMilimetr(a) ? b : a));
  return polacz([...strefy.slice(0, i - 1), { ...gesta, id: PRZY_ZEBRZE, odX: trzy[0]!.odX, doX: trzy[2]!.doX }, ...strefy.slice(i + 2)]);
}

/** Najgęściej tak, żeby beton dał się jeszcze wygodnie ułożyć, mm. Gdy i cztery ramiona nie wystarczą, wolno do 50, a dalej element zostaje przekroczony. */
const NAJGESCIEJ = 70;
const OSTATECZNIE = 50;
/** Gęstsze strzemiona zmieniają też kąt krzyżulców, a z nim tę część, którą zajmuje ścinanie. Po dwóch, trzech krokach liczba się ustala. */
const KROKOW = 5;
/** Strzemiona, które podnoszą żebra do góry podciągu, po obu stronach każdego z nich, rys. 9.7. */
function podwieszone(p: Projekt, poKroku: PoKroku): Strzemiona {
  const { zbrojenie: { strzemiona }, przekroj: { h }, belka: { dlugosc } } = p;
  const miejsca = new Map(p.obciazenia.flatMap((o) => (o.rodzaj === 'sila' && o.poziom === 'dolna_polka' ? [[o.x, zasiegPodwieszenia_m(h, o.szerokoscZebra_mm)] as const] : [])));
  if (miejsca.size === 0) return strzemiona;
  let strefy = strzemiona;
  for (const [x, zasieg] of miejsca) {
    const obok = Math.ceil((zasieg * 1000) / 50 - 1e-9) * 0.05;
    const samoToZebro = p.obciazenia.map((o) => (o.rodzaj === 'sila' && o.x !== x ? { ...o, poziom: 'gora' as const } : o));
    for (let i = 0; i < KROKOW; i++) {
      poKroku();
      const w = analizuj(zeStrzemionami({ ...p, obciazenia: samoToZebro }, strefy));
      const warunek = w.ok ? w.analiza.sprawdzenia.find((s) => s.id === 'podwieszenie') : undefined;
      if (warunek?.status !== 'przekroczone') break;
      strefy = strefy.flatMap((s) => zageszczona(s, Math.max(0, x - obok), Math.min(dlugosc, x + obok), warunek.wartosc));
    }
  }
  const gotowe = polacz(strefy);
  // Kto sam podzielił belkę na wiele odcinków, zostaje przy swoich, a warunek mówi, czego brakuje.
  if (gotowe.length > NAJWIECEJ_ODCINKOW) return strzemiona;
  return gotowe.map((s, i) => ({ ...s, id: `${s.id.startsWith(PRZY_ZEBRZE) ? PRZY_ZEBRZE : 's-'}${i + 1}` }));
}
/** Średnica rośnie dopiero wtedy, gdy przy obecnej strzemiona stałyby za gęsto, a potem dochodzą dwa ramiona. @param trzeba cm²/m */
function zageszczona(s: Strzemiona[number], od: number, dokad: number, trzeba: number): Strzemiona {
  const [a, b] = [Math.max(s.odX, od), Math.min(s.doX, dokad)];
  if (b - a < 1e-9) return [s];
  const mozliwe = [s.ramiona, 4].flatMap((ramiona) => [8, 10, 12].filter((d) => d >= s.srednica).map((srednica) =>
    // cm²/m to 0,1 mm² na milimetr belki.
    ({ srednica, ramiona, rozstaw: Math.min(s.rozstaw, Math.max(OSTATECZNIE, Math.floor((ramiona * poleKola(srednica)) / trzeba) * 10)) })));
  const nowe = mozliwe.find((q) => q.rozstaw >= NAJGESCIEJ) ?? mozliwe.at(-1)!;
  return [
    ...(a - s.odX > 1e-9 ? [{ ...s, doX: a }] : []), { ...s, ...nowe, id: PRZY_ZEBRZE, odX: a, doX: b }, ...(s.doX - b > 1e-9 ? [{ ...s, odX: b }] : []),
  ];
}

const zmienia = (p: Propozycja, ...co: readonly Propozycja['zmiany'][number]['rodzaj'][]): boolean => p.zmiany.some((z) => co.includes(z.rodzaj));
/** Najpierw same pręty, potem wyższa belka. Betonu nie zmieniamy, bo cały strop wylewa się z jednego. */
function wybierz(propozycje: readonly Propozycja[], co: CoDobrac): Propozycja | undefined {
  const prety = propozycje.filter((p) => !zmienia(p, 'wysokosc', 'otulina', 'beton'));
  if (co === 'prety') return prety[0];
  return prety.find((p) => p.pozostale.length === 0) ?? propozycje.find((p) => !zmienia(p, 'beton')) ?? propozycje[0];
}

/** Pręty w poprzek półki zagęszczone tak, żeby nie oderwała się od środnika. To pręty płyty, więc dobór belki ich nie rusza. */
function pretyPolki({ zbrojenie: { polki } }: Projekt, wynik: WynikAnalizy): Projekt['zbrojenie']['polki'] {
  const w = wynik.ok ? wynik.analiza.sprawdzenia.find((s) => s.id === 'polkaISrodnik')?.wytezenie ?? 0 : 0;
  if (!polki || w <= 1 || !Number.isFinite(w)) return polki;
  for (const srednica of [polki.srednica, 10, 12]) {
    const rozstaw = Math.floor((polki.rozstaw * (srednica / polki.srednica) ** 2) / w / 10) * 10;
    if (rozstaw >= 80) return { ...polki, srednica, rozstaw };
  }
  return polki;
}

/** Jeden rozstaw dołem i jeden górą na całej płycie, z największego potrzebnego pola. Tak zaczyna się na zajęciach. */
function zazbrojPlyte(plyta: Plyta, wiersze: ReturnType<typeof wymiarujPlyte>): Plyta {
  return {
    ...plyta,
    zbrojenie: {
      ...plyta.zbrojenie,
      prety: plyta.zbrojenie.prety.map((g) => {
        const As = Math.max(0, ...wiersze.filter((r) => r.strona === g.polozenie).map((r) => Math.max(r.As1, r.AsMin)));
        const r = As > 0 ? [g.srednica, 8, 10, 12].map((s) => dobierzRozstaw(s, As, plyta.grubosc)).find((q) => q !== null) : null;
        return r ? { ...g, srednica: r.srednica, rozstaw: r.rozstaw } : g;
      }),
    },
  };
}

// ---------------------------------------------------------------- słup

const [KROK_SLUPA, NAJGRUBSZY_SLUP] = [50, 1500];
const wiekszy = (p: PrzekrojSlupa): PrzekrojSlupa => (p.ksztalt === 'kolo' ? { ...p, srednica: p.srednica + KROK_SLUPA } : { ...p, b: p.b + KROK_SLUPA, h: p.h + KROK_SLUPA });
const wymiar = (p: PrzekrojSlupa): number => (p.ksztalt === 'kolo' ? p.srednica : Math.max(p.b, p.h));

function dobranySlup(t: Teczka, slup: Slup, sztuki: readonly SilySztuki[], co: CoDobrac, poKroku: PoKroku): Slup {
  // Większy słup jest cięższy najwyżej o kilka kN, a zapas prętów to przykrywa. Dokładnie sprawdzi go i tak następne przejście w tle.
  const dane = (s: Slup): DaneSlupa | null => {
    const wyniki = sztuki.map((q) => policzSlupUkladu(ukladSlupa(t, { ...q, sztuka: { ...q.sztuka, element: { ...q.sztuka.element, rodzaj: 'slup', slup: s } } }), ID_SLUPA));
    const dobre = wyniki.flatMap((w) => (w.ok ? [w.dane] : []));
    return dobre.length === 0 || dobre.length < wyniki.length ? null : { ...dobre[0]!, zestawy: dobre.flatMap((d) => d.zestawy), opcje: { ...dobre[0]!.opcje, udzialDlugotrwaly: Math.max(...dobre.map((d) => d.opcje.udzialDlugotrwaly)) } };
  };
  const pierwsze = dane(slup);
  if (!pierwsze) return slup;
  for (let s = slup, d: DaneSlupa | null = pierwsze; d; s = { ...s, przekroj: wiekszy(s.przekroj) }, d = dane(s)) {
    poKroku();
    const [p] = dobierzSlup(d).propozycje;
    if (p) return { ...s, zbrojenie: wybrane(p.zbrojenie) };
    if (co === 'prety' || wymiar(s.przekroj) >= NAJGRUBSZY_SLUP) break;
  }
  // Żadne pręty nie wystarczą. Słup dostaje te, od których zaczyna, żeby było widać, że nie wytrzyma, a nie że czeka na dobór.
  return { ...slup, zbrojenie: wybrane(pierwsze.zbrojenie) };
}
/** Pręty, które ktoś wybrał, ekran słupa poznaje po odchyłce otuliny zapisanej wprost. Bez niej wziąłby je za przykładowe. */
const wybrane = (z: ZbrojenieSlupa): ZbrojenieSlupa => ({ ...z, odchylkaOtuliny: z.odchylkaOtuliny ?? 10 });

// ---------------------------------------------------------------- stopa

function dobranaStopa(t: Teczka, stopa: Stopa, sztuki: readonly SilySztuki[], co: CoDobrac, poKroku: PoKroku): Stopa {
  if (sztuki.every((s) => s.dostaje.length === 0)) return stopa;
  const wyniki = sztuki.map((s) => policzStopeUkladu(ukladStopy(t, s), ID_STOPY));
  const dobre = wyniki.flatMap((w) => (w.ok ? [w.dane] : []));
  const dane: DaneStopy | null = dobre.length > 0 ? { ...dobre[0]!, zestawy: dobre.flatMap((d) => d.zestawy) } : null;
  poKroku();
  const prety = dane && dobre.length === wyniki.length ? dobierzPretyStopy(dane) : null;
  if (prety && spelnia(prety.wynik.sprawdzenia)) return { ...stopa, zbrojenie: prety.stopa.zbrojenie };
  // Bez momentu nic nie wyróżnia żadnego boku, więc stopa jest kwadratowa.
  const proporcja = dane && dane.zestawy.every((z) => z.sily.rodzaj === 'charakterystyczne' && Math.hypot(z.sily.stale.M.B, z.sily.zmienne.M.B, z.sily.stale.M.L, z.sily.zmienne.M.L) < 0.5) ? 1 : OPCJE_DOBORU_STOPY.proporcja;
  const wieksza = dane && co === 'wymiaryIPrety' ? dobierzStope(dane, { ...OPCJE_DOBORU_STOPY, proporcja }, poKroku) : null;
  if (wieksza?.ok) {
    const { wyzszeStopnie: _, ...ustawienia } = stopa.ustawienia ?? {};
    const { ustawienia: __, ...reszta } = stopa;
    const [{ B, L, h }] = wieksza.stopa.stopnie as [(typeof wieksza.stopa.stopnie)[number]];
    return { ...reszta, B, L, wysokosc: h, zbrojenie: wieksza.stopa.zbrojenie, ...(Object.keys(ustawienia).length > 0 && { ustawienia }) };
  }
  return { ...stopa, zbrojenie: (prety?.stopa ?? dane?.stopa)?.zbrojenie ?? stopa.zbrojenie };
}
