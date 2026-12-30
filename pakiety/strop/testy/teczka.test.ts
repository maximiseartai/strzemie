/** Teczka: co idzie w dół po zmianie, co się liczy od nowa, stany elementów, pętla i błędne połączenia. */
import { describe, expect, it } from 'vitest';
import {
  bilans, czyZeStyku, doSprawdzenia, drogaDoGruntu, policzSily, projektZSilami, przelicz, silySztuki, stanElementu, zawyzenie, zestawySil, zTeczka, type Element, type PoliczonyStrop, type Teczka,
} from '../src/index.ts';
import { RODZAJE_PODPOR } from '@strzemie/silnik';
import { styk, wroclaw, zGruboscia, zmienElement } from './pomoc.ts';

const stany = ({ teczka, sily, sprawdzone }: PoliczonyStrop) => Object.fromEntries(teczka.elementy.map((e) => [e.id, stanElementu(teczka, sily, sprawdzone, e.id).stan]));
const N = (t: Teczka) => zestawySil(silySztuki(policzSily(t), 'stopa')!.przekroje!, t.ustawienia.skladanie, (t.elementy.find((e) => e.id === 'stopa') as Extract<Element, { rodzaj: 'stopa' }>).stopa.parametry)[0]!.Ndol;

describe('zmiana idzie w dół sama', () => {
  it('grubsza płyta obciąża wszystko pod nią', () => {
    const [cienka, gruba] = [zGruboscia(wroclaw(), 100), zGruboscia(wroclaw(), 140)];
    // 4 cm betonu to 1 kN/m². Współczynnik reakcji podpory B jest z zadania 5: 8,2634 / 3,34.
    expect(styk(gruba, 'plyta', 'B').stale - styk(cienka, 'plyta', 'B').stale).toBeCloseTo(8.2634 / 3.34, 3);
    for (const [element, podpora] of [['zebro', 'B'], ['podciag', 'B'], ['slup', 'podstawa'], ['stopa', 'podstawa']] as const) {
      expect(styk(gruba, element, podpora).stale, element).toBeGreaterThan(styk(cienka, element, podpora).stale + 1);
    }
    expect(N(gruba)).toBeGreaterThan(N(cienka));
  });

  it('po zmianie grubości od nowa liczą się wszystkie, a po zmianie prętów w żebrze tylko ono', () => {
    const przed = przelicz(wroclaw());
    expect(przed.przeliczone).toEqual(['plyta', 'zebro', 'podciag', 'slup', 'stopa']);
    expect(przelicz(zGruboscia(przed.teczka, 120), przed).przeliczone).toEqual(['plyta', 'zebro', 'podciag', 'slup', 'stopa']);
    const zPretami = zmienElement(przed.teczka, 'zebro', (e) => (e.rodzaj === 'belka' ? { ...e, projekt: { ...e.projekt, zbrojenie: { ...e.projekt.zbrojenie, prety: e.projekt.zbrojenie.prety.map((g) => ({ ...g, liczba: 5 })) } } } : e));
    const po = przelicz(zPretami, przed);
    expect(po.przeliczone).toEqual(['zebro']);
    expect(po.sprawdzone.get('podciag')).toBe(przed.sprawdzone.get('podciag'));
    expect(przelicz(przed.teczka, przed).przeliczone).toEqual([]);
  });

  it('większe obciążenie samego podciągu nie rusza płyty ani żebra', () => {
    const przed = przelicz(wroclaw());
    const t = zmienElement(przed.teczka, 'podciag', (e) => (e.rodzaj === 'belka' ? { ...e, projekt: { ...e.projekt, obciazenia: [{ id: 'mur', nazwa: 'Mur', dzialanie: 'G', rodzaj: 'sila', x: 3, P: 20, mimosrod: 0 }] } } : e));
    expect(przelicz(t, przed).przeliczone).toEqual(['podciag', 'slup', 'stopa']);
  });

  it('między zmianą a sprawdzeniem elementy są nieaktualne i wiadomo dlaczego', () => {
    const przed = przelicz(wroclaw());
    const t = zGruboscia(przed.teczka, 130);
    const sily = policzSily(t);
    expect(doSprawdzenia(t, sily, przed.sprawdzone)).toEqual(['plyta', 'zebro', 'podciag', 'slup', 'stopa']);
    expect(stanElementu(t, sily, przed.sprawdzone, 'plyta')).toEqual({ stan: 'nieaktualny', powod: 'Zmienił się sam element.' });
    expect(stanElementu(t, sily, przed.sprawdzone, 'podciag')).toEqual({ stan: 'nieaktualny', powod: 'Zmieniły się siły, które dostaje.' });
    expect(Object.values(stany(przelicz(t, przed)))).not.toContain('nieaktualny');
  });

  it('za słaby element jest przekroczony, a zdanie mówi, co zmienić', () => {
    const t = zmienElement(wroclaw(), 'zebro', (e) => (e.rodzaj === 'belka' ? { ...e, projekt: { ...e.projekt, zbrojenie: { ...e.projekt.zbrojenie, prety: e.projekt.zbrojenie.prety.map((g) => ({ ...g, srednica: 12 })) } } } : e));
    const p = przelicz(t);
    expect(stany(p)).toMatchObject({ plyta: 'policzony', zebro: 'przekroczony' });
    expect(stanElementu(t, p.sily, p.sprawdzone, 'zebro').powod.length).toBeGreaterThan(20);
  });
});

describe('teczka nie jest obowiązkowa', () => {
  it('belka w teczce to zwykły Projekt, a siły ze styków dochodzą dopiero do obliczeń', () => {
    const t = wroclaw();
    const p = przelicz(t);
    const zSilami = projektZSilami(t, silySztuki(p.sily, 'zebro')!)!;
    expect(zSilami.obciazenia.filter(czyZeStyku).map((o) => [o.dzialanie, o.rodzaj])).toEqual([['G', 'liniowe'], ['E', 'liniowe']]);
    const zebro = t.elementy.find((e) => e.id === 'zebro')!;
    expect(zebro.rodzaj === 'belka' && zebro.projekt.obciazenia).toEqual([]);
  });

  it('sam element bez połączeń liczy się jak dotąd', () => {
    const t = { ...wroclaw(), elementy: wroclaw().elementy.filter((e) => e.id === 'zebro'), polaczenia: [] };
    expect(przelicz(t).sprawdzone.get('zebro')!.wersje).toHaveLength(1);
  });

  it('przechodzi przez zapis bez zmian', () => {
    expect(zTeczka.parse(JSON.parse(JSON.stringify(wroclaw())))).toEqual(wroclaw());
  });
});

describe('złe połączenia', () => {
  it('pętla jest wykryta i nazwana, a nic poza nią nie udaje wyniku', () => {
    const t = wroclaw();
    const zPetla: Teczka = { ...t, polaczenia: [...t.polaczenia, { id: 'zle', z: { element: 'podciag', podpora: 'A' }, do: { element: 'zebro', x: 3 } }] };
    const p = przelicz(zPetla);
    if (p.sily.ok) throw new Error();
    expect([...p.sily.petla].sort()).toEqual(['podciag', 'zebro']);
    expect(p.sily.uwagi.at(-1)!.tresc).toMatch(/w kółko: „(Żebro|Podciąg)” → „(Żebro|Podciąg)” → „(Żebro|Podciąg)”/);
    expect(stany(p)).toEqual({ plyta: 'nieaktualny', zebro: 'przekroczony', podciag: 'przekroczony', slup: 'nieaktualny', stopa: 'nieaktualny' });
  });

  it('element, który obciąża sam siebie, też jest pętlą', () => {
    const t = wroclaw();
    const s = policzSily({ ...t, polaczenia: [{ id: 'a', z: { element: 'zebro', podpora: 'A' }, do: { element: 'zebro', x: 1 } }] });
    expect(s.ok ? null : s.petla).toEqual(['zebro']);
  });

  it.each([
    ['brak elementu', { z: { element: 'nie ma', podpora: 'A' }, do: { element: 'zebro' } }, /nie ma już/],
    ['płyta na słupie', { z: { element: 'plyta', podpora: 'C' }, do: { element: 'slup' } }, /nie może oprzeć się/],
    ['brak podpory', { z: { element: 'zebro', podpora: 'Z' }, do: { element: 'podciag', x: 1 } }, /nie ma podpory Z/],
    ['poza belką', { z: { element: 'zebro', podpora: 'A' }, do: { element: 'podciag', x: 99 } }, /poza belką/],
  ])('%s: połączenie nie działa, a reszta liczy się dalej', (_, p, zdanie) => {
    const t = wroclaw();
    const s = policzSily({ ...t, polaczenia: [...t.polaczenia, { id: 'zle', ...p }] });
    expect(s.ok && s.uwagi[0]!.tresc).toMatch(zdanie);
    expect(s.ok && s.sztuki.size).toBe(5);
  });

  it('belka, która nie stoi, zatrzymuje elementy pod nią i mówi, na co czekają', () => {
    const t = zmienElement(wroclaw(), 'zebro', (e) => (e.rodzaj === 'belka' ? { ...e, projekt: { ...e.projekt, belka: { ...e.projekt.belka, podpory: [e.projekt.belka.podpory[1]!] } } } : e));
    const p = przelicz(t);
    expect(stany(p)).toEqual({ plyta: 'policzony', zebro: 'przekroczony', podciag: 'nieaktualny', slup: 'nieaktualny', stopa: 'nieaktualny' });
    expect(stanElementu(t, p.sily, p.sprawdzone, 'podciag').powod).toMatch(/Czeka na „Żebro”/);
  });
});

describe('słup i stopa', () => {
  /** Podciąg sztywno połączony ze słupem, więc słup dostaje też moment. */
  const zMomentem = zmienElement(wroclaw(), 'podciag', (e) => (e.rodzaj === 'belka' ? {
    ...e, projekt: { ...e.projekt, belka: { ...e.projekt.belka, podpory: e.projekt.belka.podpory.map((p) => (p.id === 'B' ? { ...p, wiezy: { ...RODZAJE_PODPOR.utwierdzenieSprezyste.wiezy } } : p)) } },
  } : e));
  const przekroje = (t: Teczka, id: string) => silySztuki(policzSily(t), id)!.przekroje!;
  const parametry = (zMomentem.elementy.find((e) => e.rodzaj === 'slup') as Extract<Element, { rodzaj: 'slup' }>).slup.parametry;

  it('dostaje trzy zestawy, a w każdym obie siły są z jednego układu', () => {
    const [Nmax, Mmax, Mmin] = zestawySil(przekroje(zMomentem, 'slup'), 'uklad', parametry);
    expect([Nmax!.id, Mmax!.id, Mmin!.id]).toEqual(['Nmax', 'Mmax', 'Mmin']);
    expect(Nmax!.Ndol).toBeGreaterThan(Math.max(Mmax!.Ndol, Mmin!.Ndol));
    expect(Mmax!.M).toBeGreaterThan(1);
    expect(Mmin!.M).toBeCloseTo(-Mmax!.M, 6);
    // Dwa równe przęsła obciążone razem nie obracają środkowej podpory.
    expect(Math.abs(Nmax!.M)).toBeLessThan(1e-6);
  });

  it('moment w spodzie stopy to M + H·h', () => {
    const g = zestawySil(przekroje(zMomentem, 'slup'), 'uklad', parametry)[1]!;
    const s = zestawySil(przekroje(zMomentem, 'stopa'), 'uklad', parametry).find((q) => q.id === 'Mmax')!;
    expect(g.Mdol).toBeCloseTo(0.5 * g.M, 9);
    expect(g.H).toBeCloseTo((1.5 * g.M) / 4, 9);
    expect(s.Mdol).toBeCloseTo(g.Mdol + g.H * 0.5, 6);
  });

  it('bez momentu wystarcza jeden zestaw', () => {
    expect(zestawySil(przekroje(wroclaw(), 'slup'), 'zajecia', parametry).map((z) => z.id)).toEqual(['Nmax']);
  });

  it('siły z dachu wpisane w słupie dochodzą do stopy', () => {
    const t = zmienElement(wroclaw(), 'slup', (e) => (e.rodzaj === 'slup' ? { ...e, slup: { ...e.slup, obciazenia: [{ id: 'dach', nazwa: 'Dach', dzialanie: 'G', N: 200, M: 0 }] } } : e));
    expect(styk(t, 'stopa', 'podstawa').stale - styk(wroclaw(), 'stopa', 'podstawa').stale).toBeCloseTo(200, 9);
  });

  it('jedno żebro zamiast wszystkich nie wie, co stoi obok, więc nie pokaże zawyżenia', () => {
    const z = zawyzenie(przekroje(wroclaw(), 'slup'), parametry);
    expect(Math.abs(z.udzial)).toBeLessThan(0.01);
    expect(z.zajecia).toBeCloseTo(z.uklad * (1 + z.udzial), 9);
  });
});

describe('łańcuch z jednym żebrem zamiast wszystkich', () => {
  it('bilans mówi, że ta sama siła idzie w kilka miejsc', () => {
    expect(bilans(policzSily(wroclaw()))!.powielone).toEqual([{ element: 'zebro', podpora: 'B', ile: 5 }]);
  });

  it('droga siły i tak daje na gruncie jedność', () => {
    const t = wroclaw();
    const d = drogaDoGruntu(t, policzSily(t), { x: 2.225, z: 6.625 })!;
    expect(d.glowna.map((s) => s.z.element)).toEqual(['plyta', 'zebro', 'podciag', 'slup', 'stopa'].slice(0, d.glowna.length));
    expect(d.styki.filter((s) => !s.do).reduce((a, s) => a + s.udzial, 0)).toBeCloseTo(1, 9);
  });

  it('poza płytą nie ma drogi', () => {
    const t = wroclaw();
    expect(drogaDoGruntu(t, policzSily(t), { x: 50, z: 1 })).toBeNull();
  });
});
