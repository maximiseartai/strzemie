import { describe, expect, it } from 'vitest';
import { probaModelu, projektStartowy, PRZYKLADY, ruchZniszczenia, zbudujModel, type IdPomylki, type Projekt } from '@strzemie/silnik';
import { policzPomylki } from '../src/pomylka/licz.ts';
import { odCiezaruWlasnego, type ObrazBelki } from '../src/pomylka/przy-zerze.ts';
import { tempoObciazenia, utworzWspolnyPokaz, type BadanaBelka, type BadanyOdcinek, type WspolnyPokaz } from '../src/pomylka/wspolny-pokaz.ts';
import { przyMnozniku } from '../src/proba/zdarzenia.ts';
import { siatkiRozpadu } from '../src/scena/rozpad-siatki.ts';
import { probaPodCiezarem } from '../src/stan/wlasny-ciezar.ts';

const KLATKA_S = 1 / 60;

const PODCIAG = PRZYKLADY.find((p) => p.id === 'B1')!.projekt;

function odcinek(projekt: Projekt, nosnoscScinaniaRazy = 1): BadanyOdcinek {
  const model = zbudujModel(projekt);
  const w = probaModelu(model, { materialy: 'srednie', nosnoscScinaniaRazy });

  if (w.ok) {
    const przebieg = ruchZniszczenia(model, w.proba);

    return { projekt, proba: w.proba, przebieg, siatki: siatkiRozpadu(model, przebieg), doMnoznika: w.proba.mnoznikGraniczny, podWlasnymCiezarem: false };
  }

  const c = probaPodCiezarem(model, 'srednie')!;
  const przebieg = ruchZniszczenia(c.model, c.proba);

  return { projekt, proba: c.proba, przebieg, siatki: siatkiRozpadu(c.model, przebieg), doMnoznika: 0, podWlasnymCiezarem: true };
}

function zPomylka(projekt: Projekt, id: IdPomylki): BadanaBelka {
  const p = policzPomylki(projekt).find((q) => q.id === id)!;

  if (!p.ok) throw new Error(p.powod);

  return [odcinek(p.projekt, p.nosnoscScinaniaRazy)];
}

interface Klatka {
  czas: number;
  mnoznik: number;
  pekly: readonly [boolean, boolean];
}

function obejrzyj(pokaz: WspolnyPokaz): Klatka[] {
  const klatki: Klatka[] = [];
  const [a, b] = pokaz.belki;

  pokaz.graj();

  for (let czas = 0; pokaz.stan === 'gra' && czas < 60; czas += KLATKA_S) {
    pokaz.krok(KLATKA_S);
    klatki.push({ czas, mnoznik: pokaz.mnoznik, pekly: [pokaz.pekla(a), pokaz.pekla(b)] });
  }

  return klatki;
}

const projektowana = odcinek(PODCIAG);

const bezCoDrugiego = zPomylka(PODCIAG, 'coDrugieStrzemie');

describe('dwie belki pod tym samym ciężarem', () => {
  const pokaz = utworzWspolnyPokaz([projektowana], bezCoDrugiego);
  const klatki = obejrzyj(pokaz);
  const pierwszyRaz = (nr: 0 | 1): Klatka => klatki.find((k) => k.pekly[nr])!;

  it('belka z pomyłką pęka pierwsza, a druga jeszcze stoi', () => {
    expect(pierwszyRaz(1).pekly).toEqual([false, true]);
    expect(pierwszyRaz(1).czas).toBeLessThan(pierwszyRaz(0).czas);
    expect(pokaz.stan).toBe('koniec');
  });

  it('gdy belka pęka, ciężar czeka, więc nic nie umyka', () => {
    const wTrakcie = klatki.filter((k) => k.pekly[1] && k.mnoznik === pokaz.belki[1].peka);

    expect(wTrakcie.length * KLATKA_S).toBeGreaterThan(1.5);
    expect(klatki.every((k, i) => i === 0 || k.mnoznik >= klatki[i - 1]!.mnoznik)).toBe(true);
  });

  it('belka z projektu ostrzega długo: od popłynięcia prętów do pęknięcia mija kilka sekund', () => {
    const plynie = projektowana.proba.zdarzenia.find((z) => z.rodzaj === 'uplastycznienie')!.mnoznik;
    const [odPlyniecia] = klatki.filter((k) => k.mnoznik >= plynie && k.mnoznik > pokaz.belki[1].peka);

    expect(pierwszyRaz(0).czas - odPlyniecia!.czas).toBeGreaterThan(2);
    expect(bezCoDrugiego[0].proba.zdarzenia.some((z) => z.rodzaj === 'uplastycznienie')).toBe(false);
  });

  it('cały pokaz trwa kilkanaście sekund i da się go puścić jeszcze raz', () => {
    expect(klatki.at(-1)!.czas).toBeGreaterThan(8);
    expect(klatki.at(-1)!.czas).toBeLessThan(22);
    pokaz.graj();
    expect(pokaz.mnoznik).toBe(0);
    expect(pokaz.belki.map((b) => pokaz.pekla(b))).toEqual([false, false]);
    pokaz.stoj();
  });
});

describe('suwak', () => {
  it('ustawia obie belki od razu, a cofnięty oddaje całe', () => {
    const pokaz = utworzWspolnyPokaz([projektowana], bezCoDrugiego);
    const [a, b] = pokaz.belki;

    pokaz.ustaw((a.peka + b.peka) / 2);
    expect([pokaz.pekla(a), pokaz.pekla(b), pokaz.stan]).toEqual([false, true, 'stoi']);
    pokaz.ustaw(pokaz.koniec);
    expect([pokaz.pekla(a), pokaz.pekla(b), pokaz.stan]).toEqual([true, true, 'koniec']);
    pokaz.ustaw(0.5);
    expect([pokaz.pekla(a), pokaz.pekla(b), pokaz.stan]).toEqual([false, false, 'stoi']);
    pokaz.ustaw(0);
    expect(pokaz.stan).toBe('poczatek');
  });

  it('przystanki stoją tuż przed każdym pęknięciem i tuż po nim', () => {
    const pokaz = utworzWspolnyPokaz([projektowana], bezCoDrugiego);

    const stany = pokaz.przystanki.map((m) => {
      pokaz.ustaw(m);

      return pokaz.belki.map((b) => pokaz.pekla(b)).join();
    });

    expect(stany).toEqual(['false,false', 'false,false', 'false,false', 'false,true', 'false,true', 'true,true']);
  });
});

it('belka, która nie unosi siebie, spada od razu po starcie, a druga dalej się obciąża', () => {
  const ciezka: Projekt = { ...PODCIAG, przekroj: { ksztalt: 'prostokat', b: 300, h: 550 }, belka: { ...PODCIAG.belka, dlugosc: 12, podpory: PODCIAG.belka.podpory.map((p, i) => ({ ...p, x: 12 * i })) }, zbrojenie: { ...PODCIAG.zbrojenie, prety: PODCIAG.zbrojenie.prety.filter((g) => g.polozenie === 'gora').map((g) => ({ ...g, doX: 12 })) }, obciazenia: PODCIAG.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, x2: 12 } : o)) };
  const spada = odcinek(ciezka);

  expect(spada.podWlasnymCiezarem).toBe(true);

  const pokaz = utworzWspolnyPokaz([projektowana], [spada]);
  const klatki = obejrzyj(pokaz);

  expect(klatki[0]).toMatchObject({ mnoznik: 0, pekly: [false, true] });
  expect(pokaz.stan).toBe('koniec');
});

const obrazPrzyZerze = (projekt: Projekt): ObrazBelki => odCiezaruWlasnego(zbudujModel(projekt), utworzWspolnyPokaz([odcinek(projekt)], [odcinek(projekt)]).belki[0].odcinki[0]!.pokaz.proba);

const obciazona = (projekt: Projekt, razy: number): Projekt => ({ ...projekt, obciazenia: projekt.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, q1: razy * o.q1, q2: razy * o.q2 } : o.rodzaj === 'sila' ? { ...o, P: razy * o.P } : o)) });

const najwieksza = (t: ArrayLike<number>): number => Array.from(t).reduce((naj, v) => Math.max(naj, Math.abs(v)), 0);

const najwiekszaRoznica = (a: ArrayLike<number>, b: ArrayLike<number>): number => najwieksza(Array.from(a, (v, i) => v - b[i]!));

const zPomylkami = (projekt: Projekt): Projekt[] => [projekt, ...policzPomylki(projekt).flatMap((q) => (q.ok ? [q.projekt] : []))];

describe('przy suwaku na zerze', () => {
  it.each(PRZYKLADY.filter((p) => p.id !== 'B3' && p.id !== 'B6').map((p) => [p.id, p.projekt] as const))('%s: obraz nie zależy od obciążeń z projektu, także z pomyłką', (_, projekt) => {
    for (const p of zPomylkami(projekt)) {
      const [zwykla, ciezsza] = [obrazPrzyZerze(p), obrazPrzyZerze(obciazona(p, 1.2))];

      expect(najwiekszaRoznica(ciezsza.pola.ugiecie, zwykla.pola.ugiecie)).toBeLessThan(1e-9);
      expect(najwiekszaRoznica(ciezsza.pola.rysa, zwykla.pola.rysa)).toBeLessThan(1e-9);
    }
  });

  it.each([PODCIAG, projektStartowy()].map((p) => [p.nazwa, p] as const))('%s: belka jest prosta i bez rys, z każdą pomyłką', (_, projekt) => {
    for (const p of zPomylkami(projekt)) {
      const { pola } = obrazPrzyZerze(p);

      expect(najwieksza(pola.rysa)).toBe(0);
      expect(najwieksza(pola.rysaSkosna)).toBe(0);
      expect(najwieksza(pola.ugiecie)).toBeLessThan(p.belka.dlugosc);
    }
  });
});

describe('tempo obciążenia', () => {
  const tempo = tempoObciazenia([{ peka: projektowana.doMnoznika, ugiecieMm: (m) => przyMnozniku(projektowana.proba, m, (k) => k.ugiecieMax) }]);

  it('idzie za ugięciem, więc płynięcie trwa dłużej niż ostatnie procenty obciążenia', () => {
    const { peka, plynie } = { peka: projektowana.doMnoznika, plynie: projektowana.proba.zdarzenia.find((z) => z.rodzaj === 'uplastycznienie')!.mnoznik };

    expect((tempo.czas - tempo.czasDla(plynie)) / tempo.czas).toBeGreaterThan(5 * ((peka - plynie) / peka));
  });

  it('czas i obciążenie zamieniają się w obie strony', () => {
    for (let m = 0; m <= projektowana.doMnoznika; m += 0.1) expect(tempo.mnoznikPo(tempo.czasDla(m))).toBeCloseTo(m, 6);
  });
});
