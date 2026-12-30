/** Teczka z rozstawienia: każde żebro, podciąg, słup i stopa na swoim miejscu, z wymiarami wstępnymi i pierwszym zbrojeniem. */
import {
  dobierzRozstaw, dobierzZbrojenie, nowaPlyta, nowyProjekt, RODZAJE_PODPOR, wymiarujPlyte, type GrupaPretow, type Plyta, type Podpora, type Projekt, type WynikAnalizy,
} from '@strzemie/silnik';
import { policzWariant, przesla, type Rzut, type WymiarBelki, type Zalozenia } from './rozstawienie.ts';
import { PODSTAWA, type Element, type Polaczenie, type Slup, type Stopa, type Teczka } from './schemat.ts';
import type { PoliczonyStrop } from './sprawdz.ts';

/** Szerokość oparcia na ścianie, mm. */
const SCIANA = 250;
export const idPodpory = (i: number): string => String.fromCharCode(65 + i);

const podpora = (x: number, i: number, szerokosc: number, zespolona: boolean): Podpora => ({
  id: idPodpory(i), x, wiezy: { ...RODZAJE_PODPOR[i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna'].wiezy }, blokujeSkrecanie: true, szerokosc, osiadanie: 0, ...(zespolona && { zespolona }),
});

/** @param dotychczasowa teczka z tego samego kreatora. Zostają po niej materiały, przekroje i zbrojenie, a zmieniają się osie, podpory i połączenia. */
export function teczkaZRzutu(rzut: Rzut, zalozenia: Zalozenia, dotychczasowa?: Teczka): Teczka {
  const { siatka: s, wymiary: w } = policzWariant(rzut, zalozenia);
  const naBrzegu = rzut.brzeg === 'slupy';
  const dawny = <R extends Element['rodzaj']>(id: string, rodzaj: R) => dotychczasowa?.elementy.find((e): e is Extract<Element, { rodzaj: R }> => e.id === id && e.rodzaj === rodzaj);
  const [staraPlyta, stareZebro, staryPodciag, starySlup, staraStopa] = [dawny('plyta', 'plyta')?.plyta, dawny('zebro', 'belka')?.projekt, dawny('podciag', 'belka')?.projekt, dawny('slup', 'slup')?.slup, dawny('stopa', 'stopa')?.stopa];
  const grubosc = staraPlyta?.grubosc ?? w.plyta.h;
  const szerokosc = (p: Projekt | undefined, b: number) => (p && 'bw' in p.przekroj ? p.przekroj.bw : p?.przekroj.ksztalt === 'prostokat' ? p.przekroj.b : b);
  const [bZebra, bPodciagu] = [szerokosc(stareZebro, w.zebro.b), szerokosc(staryPodciag, w.podciag.b)];

  const podpory = (osie: number[], pod: number): Podpora[] => osie.map((x, i) => {
    const sciana = !naBrzegu && (i === 0 || i === osie.length - 1);
    return podpora(x, i, sciana ? SCIANA : pod, !sciana);
  });
  const nowa = nowaPlyta();
  const plyta: Plyta = {
    ...(staraPlyta ?? {
      ...nowa, grubosc, materialy: { ...nowa.materialy, beton: zalozenia.beton, stalPodluzna: zalozenia.stal }, parametry: zalozenia.parametry,
      obciazenia: [
        { id: 'g', nazwa: 'Warstwy podłogi', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: s.Lx, q1: zalozenia.g, q2: zalozenia.g, mimosrod: 0 },
        { id: 'q', nazwa: 'Użytkowe', dzialanie: zalozenia.dzialanie, rodzaj: 'liniowe', x1: 0, x2: s.Lx, q1: zalozenia.q, q2: zalozenia.q, mimosrod: 0 },
      ],
      zbrojenie: { ...nowa.zbrojenie, otulina: zalozenia.otulinaPlyty },
    }),
    belka: { ...staraPlyta?.belka, dlugosc: s.Lx, podpory: podpory(s.plyta, bZebra) },
  };
  const skala = s.Lx / (staraPlyta?.belka.dlugosc ?? nowa.belka.dlugosc);
  const rozciagnij = <T extends { odX: number; doX: number }>(lista: readonly T[], k: number, L: number): T[] => lista.map((g) => ({ ...g, odX: g.odX * k, doX: Math.min(L, g.doX * k) }));
  plyta.zbrojenie = { ...plyta.zbrojenie, prety: rozciagnij(plyta.zbrojenie.prety, skala, s.Lx) };
  if (staraPlyta) {
    plyta.obciazenia = staraPlyta.obciazenia.map((o) =>
      (o.rodzaj === 'liniowe' ? { ...o, x1: o.x1 * skala, x2: Math.min(s.Lx, o.x2 * skala) } : 'x' in o ? { ...o, x: Math.min(s.Lx, o.x * skala) } : o)) as Plyta['obciazenia'];
  }

  /** @param obok osie sąsiednich belek, między którymi leży płyta */
  const belka = (stara: Projekt | undefined, nazwa: string, osie: number[], pod: number, { b, h }: WymiarBelki, obok: number[]): Projekt => {
    const L = osie.at(-1)!;
    const p = stara ?? belkaNaStart(nazwa, L, { b, h, hf: grubosc, bf: szerokoscPolki(b, osie, obok) }, zalozenia);
    const k = L / p.belka.dlugosc;
    return {
      ...p, belka: { ...p.belka, dlugosc: L, podpory: podpory(osie, pod) },
      // Półka belki to płyta z tej samej teczki, więc ma jej grubość.
      przekroj: p.przekroj.ksztalt === 'teowy' ? { ...p.przekroj, hf: grubosc } : p.przekroj,
      zbrojenie: { ...p.zbrojenie, prety: rozciagnij(p.zbrojenie.prety, k, L), strzemiona: rozciagnij(p.zbrojenie.strzemiona, k, L) },
    };
  };
  const zebro = belka(stareZebro, 'Żebro', s.zebro, bPodciagu, w.zebro, s.plyta);
  const podciag = belka(staryPodciag, 'Podciąg', s.podciag, w.slup, w.podciag, s.zebro);
  const slup: Slup = starySlup ?? { nazwa: 'Słup', przekroj: { ksztalt: 'prostokat', b: w.slup, h: w.slup }, wysokosc: zalozenia.wysokoscSlupa, ciezar: 25, podstawa: 'utwierdzenie', obciazenia: [], parametry: zalozenia.parametry };
  const stopa: Stopa = staraStopa ?? { nazwa: 'Stopa', B: w.stopa.B, L: w.stopa.B, wysokosc: w.stopa.wysokosc, ciezar: 25, parametry: zalozenia.parametry };

  const [nz, np, ns] = [s.zebra.length, s.podciagi.length, s.slupy.length];
  const ile = (n: number) => (n > 1 ? { ile: n } : {});
  const sztuka = (element: string, nr: number) => (nr > 0 ? { element, nr } : { element });
  const nrPodpory = (osie: number[], x: number) => idPodpory(osie.findIndex((v) => Math.abs(v - x) < 1e-6));
  const elementy: Element[] = [
    { id: 'plyta', rodzaj: 'plyta', plyta },
    ...(nz > 0 ? [{ id: 'zebro', rodzaj: 'belka', projekt: zebro, ...ile(nz) } as const] : []),
    ...(np > 0 && nz > 0 ? [{ id: 'podciag', rodzaj: 'belka', projekt: podciag, ...ile(np) } as const] : []),
    ...(np * ns * nz > 0 ? [{ id: 'slup', rodzaj: 'slup', slup, ...ile(np * ns) } as const, { id: 'stopa', rodzaj: 'stopa', stopa, ...ile(np * ns) } as const] : []),
  ];
  const polaczenia: Polaczenie[] = [
    ...s.zebra.map((x, i): Polaczenie => ({ id: `p-z${i}`, z: { element: 'plyta', podpora: nrPodpory(s.plyta, x) }, do: sztuka('zebro', i) })),
    ...s.zebra.flatMap((x, i) => s.podciagi.map((v, k): Polaczenie => ({ id: `z${i}-b${k}`, z: { ...sztuka('zebro', i), podpora: nrPodpory(s.zebro, v) }, do: { ...sztuka('podciag', k), x } }))),
    ...(nz > 0 ? s.podciagi.flatMap((_, k) => s.slupy.map((x, c): Polaczenie => ({ id: `b${k}-s${c}`, z: { ...sztuka('podciag', k), podpora: nrPodpory(s.podciag, x) }, do: sztuka('slup', k * ns + c) }))) : []),
    ...(nz > 0 ? Array.from({ length: np * ns }, (_, i): Polaczenie => ({ id: `s${i}-f`, z: { ...sztuka('slup', i), podpora: PODSTAWA }, do: sztuka('stopa', i) })) : []),
  ];
  return { rodzaj: 'teczka', wersja: 1, nazwa: dotychczasowa?.nazwa ?? 'Strop hali', elementy, polaczenia, ustawienia: dotychczasowa?.ustawienia ?? { droga: 'reakcja', skladanie: 'zajecia' } };
}

/**
 * Szerokość współpracująca półki, 5.3.2.1, mm. Bierzemy najmniejszą na długości belki, czyli tę nad podporą pośrednią (l₀ = 0,15·(l₁ + l₂)).
 * W przęśle pracuje więcej, więc to po bezpiecznej stronie, a zbrojenie minimalne góry nie liczy się z całej płyty.
 */
function szerokoscPolki(b: number, osie: number[], obok: number[]): number {
  const l = przesla(osie).map((v) => v * 1000);
  const l0 = l.length === 1 ? l[0]! : Math.min(...l.slice(1).map((v, i) => 0.15 * (v + l[i]!)));
  const bi = (Math.min(...przesla(obok)) * 1000 - b) / 2;
  return b + 2 * Math.floor(Math.max(0, Math.min(0.2 * bi + 0.1 * l0, 0.2 * l0, bi)) / 10) * 10;
}

function belkaNaStart(nazwa: string, L: number, { b, h, hf, bf }: { b: number; h: number; hf: number; bf: number }, z: Zalozenia): Projekt {
  const p = nowyProjekt();
  return {
    ...p, nazwa, belka: { ...p.belka, dlugosc: L, stezonaZBoku: true },
    przekroj: bf > b ? { ksztalt: 'teowy', bw: b, h, bf, hf, polka: 'gora' } : { ksztalt: 'prostokat', b, h },
    materialy: { ...p.materialy, beton: z.beton, stalPodluzna: z.stal },
    zbrojenie: { otulina: z.otulinaBelek, ...pierwszePrety(L), polki: { srednica: 8, rozstaw: 190, zamkniete: false } },
    obciazenia: [], parametry: z.parametry,
  };
}

function pierwszePrety(L: number): Pick<Projekt['zbrojenie'], 'prety' | 'strzemiona'> {
  const pret = (polozenie: 'dol' | 'gora'): GrupaPretow => ({ id: `${polozenie}-1`, polozenie, warstwa: 1, liczba: 3, srednica: 20, odX: 0, doX: L });
  return { prety: [pret('dol'), pret('gora')], strzemiona: [{ id: 's-1', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 150 }] };
}
/** Nikt jeszcze nie wybrał prętów, więc wynik dotyczy tych, od których zaczyna każda belka z rzutu. */
export function maPierwszeZbrojenie({ zbrojenie: { prety, strzemiona }, belka: { dlugosc } }: Pick<Projekt, 'zbrojenie' | 'belka'>): boolean {
  const p = pierwszePrety(dlugosc);
  const pola = (z: typeof p) => JSON.stringify([z.prety.map((g) => [g.id, g.polozenie, g.warstwa, g.liczba, g.srednica, g.odX, g.doX, g.zasieg]), z.strzemiona.map((s) => [s.odX, s.doX, s.srednica, s.ramiona, s.rozstaw])]);
  return pola({ prety, strzemiona }) === pola(p);
}

/**
 * Pierwsze zbrojenie dobrane do sił: płyta z tabeli wymiarowania, a belki tą samą drogą co „Dobierz zbrojenie” na ekranie belki. Wymiarów nie zmienia.
 * Trwa sekundy, więc uruchamia się je na życzenie, a nie przy każdym ruchu. Czego nie da się naprawić samym zbrojeniem, zostaje przekroczone.
 */
export function zazbroj({ teczka, sprawdzone }: PoliczonyStrop): Teczka {
  return {
    ...teczka,
    elementy: teczka.elementy.map((e): Element => {
      const w = sprawdzone.get(e.id);
      if (w?.rodzaj === 'plyta' && e.rodzaj === 'plyta') {
        const { wynik } = w.wersje[0]!;
        return wynik.ok ? { ...e, plyta: zazbrojPlyte(e.plyta, wymiarujPlyte(wynik)) } : e;
      }
      if (w?.rodzaj === 'belka' && e.rodzaj === 'belka') {
        const { projekt } = w.wersje[w.miarodajny]!;
        const zPolka = { ...projekt, zbrojenie: { ...projekt.zbrojenie, polki: pretyPolki(projekt, w.wersje[w.miarodajny]!.wynik) } };
        const propozycja = dobierzZbrojenie(zPolka).propozycje.find((p) => p.zmiany.every((q) => q.rodzaj === 'prety' || q.rodzaj === 'strzemiona'));
        return { ...e, projekt: { ...e.projekt, zbrojenie: (propozycja?.projekt ?? zPolka).zbrojenie } };
      }
      return e;
    }),
  };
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

/**
 * Płyta o innej grubości. Półki belek teowych, które pod nią stoją, to ten sam beton, więc zmieniają się razem z nią. Półka, której ktoś dał
 * inną grubość niż płyta, zostaje.
 */
export function ustawGrubosc(t: Teczka, id: string, h: number): Teczka {
  const plyta = t.elementy.find((e) => e.id === id);
  if (plyta?.rodzaj !== 'plyta' || plyta.plyta.grubosc === h) return t;
  const stara = plyta.plyta.grubosc;
  const pod = new Set([id]);
  // Belki pod płytą i pod nimi następne: każde przejście schodzi o jedno piętro, więc tyle przejść, ile elementów, wystarcza.
  for (const _ of t.elementy) for (const p of t.polaczenia) if (pod.has(p.z.element)) pod.add(p.do.element);
  return {
    ...t, elementy: t.elementy.map((e): Element => {
      if (e.id === id && e.rodzaj === 'plyta') return { ...e, plyta: { ...e.plyta, grubosc: h } };
      const p = e.rodzaj === 'belka' ? e.projekt.przekroj : null;
      return e.rodzaj === 'belka' && pod.has(e.id) && p?.ksztalt === 'teowy' && p.polka === 'gora' && p.hf === stara && h < p.h ? { ...e, projekt: { ...e.projekt, przekroj: { ...p, hf: h } } } : e;
    }),
  };
}
