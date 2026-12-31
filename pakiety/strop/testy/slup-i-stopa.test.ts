/** Słup i stopa w stropie: te same liczby co na ich ekranach, zapis bez zmian w starych plikach. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analizuj, analizujPlyte, policzStope, silyZReakcji, wymiarujPlyte, type ZbrojenieSlupa } from '@strzemie/silnik';
import { ID_SLUPA, policzSlupUkladu, policzStopeUkladu, ID_STOPY, reakcjaWezla, type ElementSlup, type ElementStopa, type Uklad } from '@strzemie/uklady';
import {
  bilans, dobierzStrop, doSprawdzenia, policzSily, projektZSilami, rozniceDrog, silySztuki, slupZUkladu, stopaZUkladu, stropHali, ukladSlupa, ukladStopy, wczytajDokument, zdanieDrog, zestawySil, zTeczka,
  type Teczka,
} from '../src/index.ts';
import { wroclaw, zmienElement } from './pomoc.ts';
import { jaki, przeliczony, stany, sztuka, wytezenie, zeSlupem, zeStopa, zMomentem } from './slup-i-stopa-pomoc.ts';

describe('strop zapisany, zanim słup i stopa miały pręty', () => {
  const plik = readFileSync(new URL('./strop-sprzed-pretow-slupa.json', import.meta.url), 'utf8');

  it('czyta się bez zmian i mówi, że trzeba dobrać pręty, a nie że słup jest policzony', () => {
    const w = wczytajDokument(JSON.parse(plik));
    if (w.rodzaj !== 'teczka') throw new Error('to nie strop');
    expect(w.teczka).toEqual(JSON.parse(plik));
    // Podciąg ma w nim strzemiona bez podwieszenia żeber, którego program wtedy nie sprawdzał.
    expect(stany(w.teczka)).toEqual({ plyta: 'policzony', zebro: 'policzony', podciag: 'przekroczony', slup: 'bezPretow', stopa: 'bezPretow' });
    // Bez prętów pierwsza jest sztuka z największą siłą, bo to ją ktoś otworzy.
    for (const v of przeliczony(w.teczka).sprawdzone.get('slup')!.wersje) expect(v).toMatchObject({ wytezenie: 0, decyduje: null, wynik: null });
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
    const { sily } = przeliczony(t);
    const N = zestawySil(silySztuki(sily, 'slup')!.przekroje!, 'zajecia', jaki(t, 'slup', 'slup').slup.parametry)[0]!.Ndol;
    // Beton 2·2·0,5·25, zasypka i posadzka obok słupa 35 × 35 cm.
    const ciezar = 50 + (4 - 0.1225) * (0.7 * 18 + 2);
    const w = policzStopeUkladu(ukladStopy(t, silySztuki(sily, 'stopa')!), ID_STOPY);
    if (!w.ok) throw new Error('stopa');
    // Magazyn ma ψ₀ = 1, więc decyduje (6.10a) z 1,35.
    expect(w.wynik.grunt.opor!.sigma).toBeCloseTo((N + 1.35 * ciezar) / 4, 6);
    const oStopie = przeliczony(t).sprawdzone.get('stopa')!;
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
    const w = przeliczony(stropHali()).sprawdzone.get('slup')!;
    expect(w.wersje[w.miarodajny]!.nry[0]).toBe(0);
  });

  it('beton stropu i słup nad stopą też unieważniają wynik, choć żadna siła się od nich nie zmienia', () => {
    const t = stropHali();
    const { sprawdzone } = przeliczony(t);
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
    const { sprawdzone } = przeliczony(t);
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
