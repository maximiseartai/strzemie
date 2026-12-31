/** Słup i stopa w stropie: te same liczby co na ich ekranach, zapis bez zmian w starych plikach i dobór od płyty po stopę. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analizuj, analizujPlyte, policzStope, RODZAJE_PODPOR, silyZReakcji, wymiarujPlyte, type ZbrojenieSlupa } from '@strzemie/silnik';
import { ID_SLUPA, policzSlupUkladu, policzStopeUkladu, ID_STOPY, reakcjaWezla, type ElementSlup, type ElementStopa, type Uklad } from '@strzemie/uklady';
import {
  bilans, dobierzStrop, doSprawdzenia, policzSily, projektZSilami, przelicz, rowneOsie, rozniceDrog, rzutTeczki, silySztuki, slupZUkladu, stanElementu, stopaZUkladu, stropHali, teczkaZRzutu, ukladSlupa, ukladStopy, wczytajDokument, zdanieDrog, zestawySil, zTeczka,
  type Element, type Slup, type Stopa, type Teczka,
} from '../src/index.ts';
import { belka, wroclaw, zmienElement } from './pomoc.ts';

const jaki = <R extends Element['rodzaj']>(t: Teczka, id: string, _rodzaj: R) => t.elementy.find((e): e is Extract<Element, { rodzaj: R }> => e.id === id)!;
const zeSlupem = (t: Teczka, z: Partial<Slup>): Teczka => zmienElement(t, 'slup', (e) => (e.rodzaj === 'slup' ? { ...e, slup: { ...e.slup, ...z } } : e));
const zeStopa = (t: Teczka, z: Partial<Stopa>): Teczka => zmienElement(t, 'stopa', (e) => (e.rodzaj === 'stopa' ? { ...e, stopa: { ...e.stopa, ...z } } : e));
/** Podciąg o nierównych przęsłach, sztywno połączony ze słupem, więc w głowicy jest moment. */
const zMomentem = zmienElement(wroclaw(), 'podciag', (e) => {
  if (e.rodzaj !== 'belka') return e;
  const p = belka('Podciąg', [4.5, 9], { ksztalt: 'prostokat', b: 350, h: 650 });
  return { ...e, projekt: { ...p, belka: { ...p.belka, podpory: p.belka.podpory.map((q) => (q.id === 'B' ? { ...q, wiezy: { ...RODZAJE_PODPOR.utwierdzenieSprezyste.wiezy } } : q)) } } };
});
const sztuka = (t: Teczka, id: 'slup' | 'stopa', nr = 0) => silySztuki(policzSily(t), id, nr)!;
const stany = (t: Teczka) => { const p = przelicz(t); return Object.fromEntries(t.elementy.map((e) => [e.id, stanElementu(t, p.sily, p.sprawdzone, e.id).stan])); };
const wytezenie = (t: Teczka, id: string) => { const w = przelicz(t).sprawdzone.get(id)!; return w.wersje[w.miarodajny]!.wytezenie; };

describe('strop zapisany, zanim słup i stopa miały pręty', () => {
  const plik = readFileSync(new URL('./strop-sprzed-pretow-slupa.json', import.meta.url), 'utf8');

  it('czyta się bez zmian i mówi, że trzeba dobrać pręty, a nie że słup jest policzony', () => {
    const w = wczytajDokument(JSON.parse(plik));
    if (w.rodzaj !== 'teczka') throw new Error('to nie strop');
    expect(w.teczka).toEqual(JSON.parse(plik));
    // Podciąg ma w nim strzemiona bez podwieszenia żeber, którego program wtedy nie sprawdzał.
    expect(stany(w.teczka)).toEqual({ plyta: 'policzony', zebro: 'policzony', podciag: 'przekroczony', slup: 'bezPretow', stopa: 'bezPretow' });
    // Bez prętów pierwsza jest sztuka z największą siłą, bo to ją ktoś otworzy.
    for (const v of przelicz(w.teczka).sprawdzone.get('slup')!.wersje) expect(v).toMatchObject({ wytezenie: 0, decyduje: null, wynik: null });
  });
});

describe('siły ze stropu na ekranach słupa i stopy', () => {
  for (const [podstawa, t] of [['utwierdzenie', zMomentem], ['przegub', zeSlupem(zMomentem, { podstawa: 'przegub' })]] as const) {
    it(`słup oddaje w podstawie to samo, co strop posyła stopie, także ze znakiem: ${podstawa}`, () => {
      const s = sztuka(t, 'slup');
      const w = policzSlupUkladu(ukladSlupa(t, s), ID_SLUPA);
      if (!w.ok) throw new Error('słup');
      const zestawy = zestawySil(s.przekroje!, 'zajecia', jaki(t, 'slup', 'slup').slup.parametry);
      expect(zestawy.length).toBe(3);
      expect(Math.abs(zestawy[1]!.M)).toBeGreaterThan(10);
      zestawy.forEach((z, nr) => {
        const { V, H, M } = silyZReakcji(reakcjaWezla(w.rama.stany[nr]!, w.rama.model.numerWezla.get('dol')!));
        expect([V, H.L, M.L]).toEqual([z.Ndol, z.H, z.Mdol].map((v) => expect.closeTo(v, 6)));
        expect(w.dane.zestawy[nr]!.N).toBeCloseTo(z.Ndol, 6);
      });
      expect(w.dlugosci.pion.l0).toBeCloseTo(podstawa === 'przegub' ? 4 : 0.7 * 4, 6);
    });
  }

  it('w spodzie stopy strop i `policzStope` podają tę samą siłę i moment, z zasypką i posadzką', () => {
    for (const t of [zMomentem, zeStopa(zMomentem, { ustawienia: { naziom: 5, glebokosc: 1.8, zasypka: 19, przesuniecie: { L: 0, B: 0.2 } } })]) {
      const s = sztuka(t, 'stopa');
      const w = policzStopeUkladu(ukladStopy(t, s), ID_STOPY);
      if (!w.ok) throw new Error('stopa');
      const [Nmax] = zestawySil(s.przekroje!, 'zajecia', jaki(t, 'stopa', 'stopa').stopa.parametry);
      const zSilnika = w.wynik.kombinacje.reduce((a, k) => (k.obliczeniowe.efektywne.V > a.obliczeniowe.efektywne.V ? k : a)).obliczeniowe.efektywne;
      expect(zSilnika.V).toBeCloseTo(Nmax!.Ndol, 6);
      expect(zSilnika.M.B).toBeCloseTo(Nmax!.Mdol, 6);
      expect(zSilnika.M.L).toBeCloseTo(0, 9);
    }
    const b = bilans(policzSily(stropHali()))!;
    expect(b.naGruncie.stale).toBeCloseTo(b.polozono.stale, 6);
  });

  it('kwadratowa stopa 2 × 2 m bez momentu: naprężenie policzone na kartce', () => {
    const t = zeStopa(wroclaw(), { zbrojenie: { otulina: 50, dolem: 'B', L: { liczba: 14, srednica: 16 }, B: { liczba: 14, srednica: 16 } }, ustawienia: { glebokosc: 1.2, zasypka: 18, naziom: 2 } });
    const { sily } = przelicz(t);
    const N = zestawySil(silySztuki(sily, 'slup')!.przekroje!, 'zajecia', jaki(t, 'slup', 'slup').slup.parametry)[0]!.Ndol;
    // Beton 2·2·0,5·25, zasypka i posadzka obok słupa 35 × 35 cm.
    const ciezar = 50 + (4 - 0.1225) * (0.7 * 18 + 2);
    const w = policzStopeUkladu(ukladStopy(t, silySztuki(sily, 'stopa')!), ID_STOPY);
    if (!w.ok) throw new Error('stopa');
    // Magazyn ma ψ₀ = 1, więc decyduje (6.10a) z 1,35.
    expect(w.wynik.grunt.opor!.sigma).toBeCloseTo((N + 1.35 * ciezar) / 4, 6);
    const oStopie = przelicz(t).sprawdzone.get('stopa')!;
    expect(oStopie.wersje[0]!.wytezenie).toBeCloseTo((N + 1.35 * ciezar) / 4 / 250, 6);
    expect(stany(t)).toMatchObject({ stopa: 'przekroczony' });
  });

  it('słup za cienki na te siły nie wygląda jak gotowy', () => {
    const prety = (liczba: number): ZbrojenieSlupa => ({
      otulina: 30, prety: { uklad: 'boki', dol: { liczba, srednica: 16 }, gora: { liczba, srednica: 16 }, przod: { liczba: 0, srednica: 16 }, tyl: { liczba: 0, srednica: 16 } }, strzemiona: { srednica: 8, rozstaw: 200, rozstawPrzyKoncach: 120, spinki: false },
    });
    expect(stany(zeSlupem(stropHali(), { przekroj: { ksztalt: 'prostokat', b: 200, h: 200 }, zbrojenie: prety(2) }))).toMatchObject({ slup: 'przekroczony' });
    expect(stany(stropHali())).toMatchObject({ slup: 'policzony', stopa: 'policzony' });
    // Dwa słupy tej hali niosą tyle samo, więc pokazuje się pierwszy, a nie ten, który wygrał zaokrągleniem.
    const w = przelicz(stropHali()).sprawdzone.get('slup')!;
    expect(w.wersje[w.miarodajny]!.nry[0]).toBe(0);
  });

  it('beton stropu i słup nad stopą też unieważniają wynik, choć żadna siła się od nich nie zmienia', () => {
    const t = stropHali();
    const { sprawdzone } = przelicz(t);
    const mocniejszy = zmienElement(t, 'plyta', (e) => (e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, materialy: { ...e.plyta.materialy, beton: 'C40/50' } } } : e));
    expect(doSprawdzenia(mocniejszy, policzSily(mocniejszy), sprawdzone)).toEqual(expect.arrayContaining(['slup', 'stopa']));
    const okragly = zeSlupem(t, { przekroj: { ksztalt: 'kolo', srednica: 2 * Math.sqrt((350 * 350) / Math.PI) } });
    expect(doSprawdzenia(okragly, policzSily(okragly), sprawdzone)).toEqual(['slup', 'stopa']);
  });
});

describe('słup i stopa po zmianach na ich ekranie', () => {
  const zmienElementUkladu = <E extends ElementSlup | ElementStopa>(u: Uklad, f: (e: E) => E): Uklad => ({ ...u, elementy: u.elementy!.map((e) => f(e as E)) });

  it('samo obejrzenie nic nie zapisuje, a każda zmiana wraca i przechodzi przez schemat', () => {
    const t = stropHali();
    const slup = jaki(t, 'slup', 'slup').slup;
    const poczatek = ukladSlupa(t, sztuka(t, 'slup'));
    expect(slupZUkladu(slup, poczatek, poczatek, true)).toBe(slup);
    const po = zmienElementUkladu<ElementSlup>({ ...poczatek, przekroje: [{ id: 'slup', rodzaj: 'kolo', srednica: 400 }], materialy: poczatek.materialy.map((m) => ({ ...m, beton: 'C40/50', wiek: 14 }) as typeof m) }, (e) => ({
      ...e, metoda: 'sztywnosc', wyboczenie: { ...e.wyboczenie, bok: { l0: 5, stezony: true } }, zbrojenie: { ...e.zbrojenie, prety: { uklad: 'okrag', liczba: 8, srednica: 20 } },
    }));
    const nowy = slupZUkladu(slup, poczatek, po, true);
    expect(nowy).toMatchObject({ przekroj: { ksztalt: 'kolo', srednica: 400 }, wysokosc: 4, podstawa: 'utwierdzenie', ustawienia: { beton: 'C40/50', wiek: 14, metoda: 'sztywnosc', wyboczenie: { bok: { l0: 5 } } } });
    // Czego nikt nie ruszył, dalej idzie za stropem.
    expect(Object.keys(nowy.ustawienia!).sort()).toEqual(['beton', 'metoda', 'wiek', 'wyboczenie']);
    const zNowym = zeSlupem(t, nowy);
    expect(zTeczka.parse(JSON.parse(JSON.stringify(zNowym)))).toEqual(zNowym);
    // Otwarty jeszcze raz jest taki, jaki był. Tylko siła urosła o ciężar.
    const { przypadki: _, obciazenia: __, kombinacje: ___, ...bezSil } = ukladSlupa(zNowym, sztuka(zNowym, 'slup'));
    expect(bezSil).toMatchObject({ przekroje: po.przekroje, materialy: po.materialy, elementy: po.elementy });
    expect(slupZUkladu(slup, poczatek, po, false).zbrojenie).toBeUndefined();
  });

  it('schodkowa stopa z własnym gruntem przechodzi w obie strony', () => {
    const t = stropHali();
    const stopa = jaki(t, 'stopa', 'stopa').stopa;
    const poczatek = ukladStopy(t, sztuka(t, 'stopa'));
    expect(stopaZUkladu(stopa, poczatek, poczatek)).toBe(stopa);
    const po = zmienElementUkladu<ElementStopa>(poczatek, (e) => ({
      ...e, grunt: { rodzaj: 'parametry', ciezar: 19, fi: 32, c: 5 }, opcje: { przekroj: 'lico' },
      stopa: { ...e.stopa, stopnie: [{ L: 2.4, B: 2.8, h: 0.3 }, { L: 1, B: 1.2, h: 0.25 }], glebokosc: 1.5, naziom: 3 },
    }));
    const nowa = stopaZUkladu(stopa, poczatek, po);
    expect(nowa).toMatchObject({ B: 2.8, L: 2.4, wysokosc: 0.55, ustawienia: { wyzszeStopnie: [{ L: 1, B: 1.2, h: 0.25 }], glebokosc: 1.5, naziom: 3, grunt: { fi: 32 }, opcje: { przekroj: 'lico' } } });
    const zNowa = zeStopa(t, nowa);
    expect(zTeczka.parse(JSON.parse(JSON.stringify(zNowa)))).toEqual(zNowa);
    expect(ukladStopy(zNowa, sztuka(zNowa, 'stopa')).elementy).toEqual(po.elementy);
    // Ten sam rachunek w stropie i na ekranie.
    const w = policzStopeUkladu(ukladStopy(zNowa, sztuka(zNowa, 'stopa')), ID_STOPY);
    expect(w.ok && Math.max(...policzStope(w.dane).sprawdzenia.filter((s) => s.grupa !== 'konstrukcja' && s.status !== 'nieDotyczy').map((s) => s.wytezenie))).toBeCloseTo(wytezenie(zNowa, 'stopa'), 9);
    // Powrót do płaskiej usuwa stopnie także ze stropu.
    const plaska = zmienElementUkladu<ElementStopa>(po, (e) => ({ ...e, stopa: { ...e.stopa, stopnie: [{ L: 2.4, B: 2.8, h: 0.55 }] } }));
    expect(stopaZUkladu(nowa, po, plaska).ustawienia).not.toHaveProperty('wyzszeStopnie');
  });
});

describe('dobór od płyty po stopę', () => {
  const wymiary = (t: Teczka) => t.elementy.map((e) => (e.rodzaj === 'plyta' ? e.plyta.grubosc : e.rodzaj === 'belka' ? e.projekt.przekroj : e.rodzaj === 'slup' ? e.slup.przekroj : [e.stopa.B, e.stopa.L, e.stopa.wysokosc]));
  const WSZYSTKO = { plyta: 'policzony', zebro: 'policzony', podciag: 'policzony', slup: 'policzony', stopa: 'policzony' };

  it('same pręty nie ruszają żadnego wymiaru, a stopa, której grunt nie uniesie, zostaje przekroczona', () => {
    const t = dobierzStrop(zMomentem, 'prety');
    expect(wymiary(t)).toEqual(wymiary(zMomentem));
    expect(stany(t)).toMatchObject({ slup: 'policzony', stopa: 'przekroczony' });
  });

  it('z wymiarami spełnione jest wszystko, a strop bez momentu dostaje kwadratową stopę', () => {
    const t = dobierzStrop(wroclaw(), 'wymiaryIPrety');
    expect(stany(t)).toEqual(WSZYSTKO);
    // Żebro, podciąg i słup dało się uratować prętami, więc ich wymiary zostały.
    expect(wymiary(t).slice(0, 4)).toEqual(wymiary(wroclaw()).slice(0, 4));
    const { B, L } = jaki(t, 'stopa', 'stopa').stopa;
    expect(B).toBe(L);
    expect(zTeczka.parse(JSON.parse(JSON.stringify(t)))).toEqual(t);
  });

  it('za cienki słup rośnie, a stopa liczy się już z jego nowym przekrojem', () => {
    const t = dobierzStrop(zeSlupem(stropHali(), { przekroj: { ksztalt: 'prostokat', b: 200, h: 200 } }), 'wymiaryIPrety');
    const { przekroj } = jaki(t, 'slup', 'slup').slup;
    expect(przekroj).toMatchObject({ ksztalt: 'prostokat', b: 250, h: 250 });
    expect(stany(t)).toEqual(WSZYSTKO);
    const zaCienki = dobierzStrop(zeSlupem(stropHali(), { przekroj: { ksztalt: 'prostokat', b: 200, h: 200 } }), 'prety');
    // Nie da się go uratować prętami, więc strop mówi, że nie wytrzyma, a nie że znowu trzeba je dobrać.
    expect(stany(zaCienki)).toMatchObject({ slup: 'przekroczony' });
  });
});

describe('pasmo i reakcja', () => {
  it('łańcuch z Wrocławia: podciąg dostaje z pasma 154,6 kN zamiast 210,1 kN, a w słupie różnica jest jeszcze większa', () => {
    const drogi = rozniceDrog(wroclaw());
    expect(drogi.map((r) => `${r.dawca}>${r.odbiorca}`)).toEqual(['podciag>slup', 'zebro>podciag', 'plyta>zebro']);
    // Pasmo płyty 2,1625 m, a potem pasmo żebra 6,8125 m. Żebro waży bez płyty 2,5 kN/m.
    const zPasma = 6.8125 * (2.1625 * (3.34 + 6) + 2.5);
    expect(drogi[1]!.udzial).toBeCloseTo(zPasma / (80.84 + 129.24) - 1, 4);
    expect(zdanieDrog(wroclaw())).toBe('Słup dostaje z pasma o 39% mniej niż z reakcji belki ciągłej.');
    // Zdanie jest o stropie, a nie o tym, którą drogę ktoś teraz wybrał.
    expect(zdanieDrog(wroclaw({ droga: 'pasmo' }))).toBe(zdanieDrog(wroclaw()));
  });

  it('belki swobodnie podparte oddają obiema drogami to samo, więc zdania nie ma', () => {
    const swobodne = { ...wroclaw(), polaczenia: wroclaw().polaczenia.filter((p) => p.z.element === 'slup') };
    expect(zdanieDrog(swobodne)).toBeNull();
  });
});

describe('żebro dochodzi do podciągu z boku, 9.2.5', () => {
  const podciag = (t: Teczka) => {
    const w = przelicz(t).sprawdzone.get('podciag')!;
    if (w.rodzaj !== 'belka') throw new Error('to nie podciąg');
    const { projekt, wynik } = w.wersje[w.miarodajny]!;
    return { projekt, podwieszenie: wynik.ok ? wynik.analiza.sprawdzenia.find((s) => s.id === 'podwieszenie')! : null, wytezenie: w.wersje[w.miarodajny]!.wytezenie };
  };

  it('strzemiona podnoszą całą reakcję, a żebro nad słupem oddaje ją wprost jemu', () => {
    const { projekt, podwieszenie } = podciag(wroclaw());
    const odDolu = projekt.obciazenia.flatMap((o) => (o.rodzaj === 'sila' && o.poziom === 'dolna_polka' ? [o.x] : []));
    expect([...new Set(odDolu)]).toEqual([2.25, 4.5, 9, 11.25]);
    // Na kartce: 1,35 · 80,84 + 1,5 · 129,24 = 303 kN przez f_ywd = 435 MPa. Żebro ma 250 mm, więc odcinek to 2 · min(125 + 650/3; 650/2) = 650 mm.
    const R = 1.35 * 80.84 + 1.5 * 129.24;
    const samoPodwieszenie = (R * 1e3) / 650 / (500 / 1.15);
    expect(samoPodwieszenie * 10).toBeCloseTo(10.72, 1);
    // Do tego dochodzi część, którą zajmuje ścinanie, więc trzeba więcej, a ⌀8 co 150 to 6,7 cm²/m.
    expect(podwieszenie!.wartosc).toBeGreaterThan(samoPodwieszenie * 10);
    expect(podwieszenie).toMatchObject({ status: 'przekroczone', granica: expect.closeTo(6.7, 1) });
  });

  it('dobór zagęszcza strzemiona tylko przy żebrach, a drugi raz nic już nie zmienia', () => {
    const t = dobierzStrop(wroclaw(), 'prety');
    const { projekt, podwieszenie } = podciag(t);
    const strefy = jaki(t, 'podciag', 'belka').projekt.zbrojenie.strzemiona;
    expect(strefy.filter((s) => s.id.startsWith('zebro-')).map((s) => [s.odX, s.doX])).toEqual([2.25, 4.5, 9, 11.25].map((x) => [expect.closeTo(x - 0.35, 9), expect.closeTo(x + 0.35, 9)]));
    // Odcinki stykają się i pokrywają całą belkę.
    expect([strefy[0]!.odX, strefy.at(-1)!.doX]).toEqual([0, projekt.belka.dlugosc]);
    strefy.slice(1).forEach((s, i) => expect(s.odX).toBeCloseTo(strefy[i]!.doX, 9));
    expect(podwieszenie!.status).not.toBe('przekroczone');
    expect(jaki(dobierzStrop(t, 'prety'), 'podciag', 'belka').projekt.zbrojenie.strzemiona).toEqual(strefy);
  });

  it('podciąg z wieloma żebrami dalej da się zapisać, bo najbliższe odcinki łączą się w jeden', () => {
    const { rzut, zalozenia } = rzutTeczki(stropHali())!;
    // Jeden podciąg wzdłuż hali: osiem żeber, z tego sześć między słupami.
    const t = dobierzStrop(teczkaZRzutu({ ...rzut, podciagi: 'dlugosc', osiePodciagow: [6.75], osieSlupow: [6.75, 13.5], osieZeber: rowneOsie(20.25, 9) }, zalozenia), 'wymiaryIPrety');
    const strefy = jaki(t, 'podciag', 'belka').projekt.zbrojenie.strzemiona;
    expect(strefy.length).toBeLessThanOrEqual(12);
    expect(zTeczka.parse(JSON.parse(JSON.stringify(t)))).toEqual(t);
    strefy.slice(1).forEach((s, i) => expect(s.odX).toBeCloseTo(strefy[i]!.doX, 9));
    expect(podciag(t).podwieszenie!.status).not.toBe('przekroczone');
    expect(stany(t)).toMatchObject({ podciag: 'policzony', slup: 'policzony', stopa: 'policzony' });
  });

  it('żebra tak ciężkie, że żadne strzemiona ich nie podniosą: podciąg zostaje przekroczony, a strop dalej da się zapisać', () => {
    const ciezkie = zmienElement(wroclaw(), 'plyta', (e) => (e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, obciazenia: e.plyta.obciazenia.map((o) => (o.rodzaj === 'liniowe' && o.dzialanie !== 'G' ? { ...o, q1: 60, q2: 60 } : o)) as typeof e.plyta.obciazenia } } : e));
    const t = dobierzStrop(ciezkie, 'prety');
    expect(jaki(t, 'podciag', 'belka').projekt.zbrojenie.strzemiona.every((s) => s.rozstaw >= 50)).toBe(true);
    expect(stany(t)).toMatchObject({ podciag: 'przekroczony' });
    expect(zTeczka.safeParse(JSON.parse(JSON.stringify(t))).success).toBe(true);
  });

  it('żebro tuż przy podporze: odcinek zaczyna się na początku belki i po następnym doborze nie zostaje po nim dziura', () => {
    const zeZebremW = (x: number): Teczka => ({ ...wroclaw(), polaczenia: wroclaw().polaczenia.map((p) => (p.do.x === 2.25 ? { ...p, do: { ...p.do, x } } : p)) });
    const t = dobierzStrop(zeZebremW(0.2), 'prety');
    expect(jaki(t, 'podciag', 'belka').projekt.zbrojenie.strzemiona[0]).toMatchObject({ id: 'zebro-1', odX: 0 });
    const zPowrotem = dobierzStrop({ ...t, polaczenia: wroclaw().polaczenia }, 'prety');
    const strefy = jaki(zPowrotem, 'podciag', 'belka').projekt.zbrojenie.strzemiona;
    expect([strefy[0]!.id, strefy[0]!.odX, strefy.at(-1)!.doX]).toEqual(['s-1', 0, 13.5]);
  });

  it('po przesunięciu żebra zagęszczenie idzie za nim, a po poprzednim nie zostaje ślad', () => {
    const t = dobierzStrop(wroclaw(), 'prety');
    const przesuniete = { ...t, polaczenia: t.polaczenia.map((p) => (p.do.x === 2.25 ? { ...p, do: { ...p.do, x: 1.5 } } : p)) };
    const strefy = jaki(dobierzStrop(przesuniete, 'prety'), 'podciag', 'belka').projekt.zbrojenie.strzemiona;
    expect(strefy.filter((s) => s.id.startsWith('zebro-')).map((s) => (s.odX + s.doX) / 2)).toEqual([1.5, 4.5, 9, 11.25].map((x) => expect.closeTo(x, 9)));
  });
});

describe('górne pręty płyty nad żebrem, 6.2.4(5)', () => {
  const zebro = (t: Teczka, nr = 0) => {
    const projekt = projektZSilami(t, silySztuki(policzSily(t), 'zebro', nr)!)!;
    const w = analizuj(projekt);
    return { prety: projekt.zbrojenie.polki!.zginaniePlyty, warunek: w.ok ? w.analiza.sprawdzenia.find((s) => s.id === 'polkaISrodnik')! : null };
  };

  it('żebro bierze z płyty tyle, ile wychodzi z jej wymiarowania nad tą podporą, i liczy je razem ze ścinaniem półki', () => {
    const t = stropHali();
    const w = analizujPlyte(jaki(t, 'plyta', 'plyta').plyta);
    if (!w.ok) throw new Error('płyta');
    const podpory = wymiarujPlyte(w).filter((r) => r.rodzaj === 'podpora' && r.strona === 'gora');
    expect(podpory).toHaveLength(5);
    podpory.forEach((r, nr) => expect(zebro(t, nr).prety).toBeCloseTo(r.As1 / 100, 1));
    const { prety, warunek } = zebro(t);
    // Moment 6,19 kNm nad pierwszą podporą pośrednią, d = 76 mm: na kartce 6,19 / (0,97 · 0,076 · 434,8) = 1,93 cm²/m.
    expect(prety).toBeCloseTo((6.19 / (0.97 * 0.076 * 434.8)) * 10, 1);
    expect(warunek!.punkt).toContain('6.2.4(5)');
    expect(warunek!.wartosc).toBeGreaterThan(prety!);
    expect(warunek!.opis).not.toMatch(/nie jest tu doliczone/);
  });

  it('w zapisanym żebrze tej liczby nie ma, także po doborze, a cieńsza płyta każe sprawdzić żebro od nowa', () => {
    const t = dobierzStrop(stropHali(), 'wymiaryIPrety');
    for (const id of ['zebro', 'podciag']) expect(jaki(t, id, 'belka').projekt.zbrojenie.polki).not.toHaveProperty('zginaniePlyty');
    const { sprawdzone } = przelicz(t);
    // Większa otulina zmienia same pręty płyty, a siły i ciężar zostają.
    const nizej = zmienElement(t, 'plyta', (e) => (e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, zbrojenie: { ...e.plyta.zbrojenie, otulina: 35 } } } : e));
    expect(doSprawdzenia(nizej, policzSily(nizej), sprawdzone)).toEqual(['plyta', 'zebro']);
    expect(zebro(nizej).prety!).toBeGreaterThan(zebro(t).prety! * 1.1);
  });

  it('na podciągu płyta nie leży, więc tam program dalej mówi, czego nie doliczył', () => {
    const p = projektZSilami(stropHali(), silySztuki(policzSily(stropHali()), 'podciag')!)!;
    expect(p.zbrojenie.polki).not.toHaveProperty('zginaniePlyty');
  });
});
