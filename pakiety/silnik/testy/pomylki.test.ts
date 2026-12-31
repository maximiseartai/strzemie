import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { trescPliku } from '../../../weryfikacja/laboratorium/rozrzut.ts';
import { dwaPrzeslaZPythona, odchylka, porownajPomylki, projektZPythona, wczytajPomylki } from '../../../weryfikacja/pomylki.ts';
import { nosnoscProby, POMYLKI, probaModelu, skutekPomylki, skutkiPomylek, zbudujModel, zdanieLiczby, zdanieSkutku, type IdPomylki, type Projekt, type SkutekPomylki, type Werdykt } from '../src/index.ts';
import { nosnosciOsobno } from '../src/nieliniowa/osobno.ts';
import { drogaDoZawalenia, fazyBelki, mnoznikZawalenia, type FazaBelki } from '../src/nieliniowa/po-peknieciu.ts';
import { kwantylNormalny, rozkladZawalenia } from '../src/pomylka/rozklad.ts';
import { losowyUklad } from './losowe-podpory.ts';
import { liniowe, swobodna, wspornik } from './pomoc.ts';

const { belki, dwaPrzesla } = wczytajPomylki();

const typowa = (id: string): Projekt => projektZPythona(belki.find((b) => b.id === id)!);

function fazy(projekt: Projekt): readonly [FazaBelki, ...FazaBelki[]] {
  const w = fazyBelki(projekt);

  if (!w.ok) throw new Error(w.powod);

  return w.fazy;
}

const wysokosci = (projekt: Projekt): number[] => zbudujModel(projekt).prety.map((g) => g[0]!.y);

function skutek(projekt: Projekt, pomylka: IdPomylki): SkutekPomylki {
  const w = skutekPomylki(projekt, pomylka);

  if (!w.ok) throw new Error(w.powod);

  return w.skutek;
}

describe('drugi rachunek w Pythonie', () => {
  const porownania = porownajPomylki();

  it.each([['zginanie', 170, 0.005], ['scinanie', 160, 0.02]] as const)('%s: co najmniej %i stanów belek z pomyłką i bez zgadza się do %f', (sposob, ile, tolerancja) => {
    const moje = porownania.filter((p) => p.sposob === sposob);

    expect(moje.length).toBeGreaterThan(ile);
    expect(moje.filter((p) => odchylka(p) > tolerancja)).toEqual([]);
  });
});

describe('belka po pęknięciu nad podporą', () => {
  it.each(dwaPrzesla.map((b) => [b.id, b] as const))('%s: każde przęsło niesie 8·Mu/L², a nad podporą moment jest zerem', (_, b) => {
    const [, druga] = fazy(dwaPrzeslaZPythona(b));

    expect(Math.abs(druga!.osobno.zginanie.mnoznik / b.poPeknieciu - 1)).toBeLessThan(0.005);

    const w = probaModelu(druga!.model, { materialy: 'srednie' });

    if (!w.ok) throw new Error(w.powod);

    const { x, kroki } = w.proba;
    const { M, V } = kroki.at(-1)!.pola.sily;
    const nadPodpora = [...x.keys()].filter((i) => Math.abs(x[i]! - b.L) < 1e-9);

    expect(Math.max(...nadPodpora.map((i) => Math.abs(M[i]!)))).toBeLessThan(1e-6);
    expect(M.reduce((naj, v) => Math.max(naj, v), 0) / b.momentWPrzesle).toBeCloseTo(1, 2);
    expect(nadPodpora.map((i) => V[i]! / b.silaPrzyPodporze)).toEqual([expect.closeTo(-1, 2), expect.closeTo(1, 2)]);
  });

  it('pęka po kolei nad każdą podporą, a wspornik i wysięgnik nie mają drugiego życia', () => {
    const [dwa] = dwaPrzesla;
    const trzy = dwaPrzeslaZPythona(dwa!);
    const dlugosc = 3 * dwa!.L;

    const bezGornych: Projekt = {
      ...trzy,
      belka: { dlugosc, podpory: [...trzy.belka.podpory, { ...trzy.belka.podpory[2]!, id: 'D', x: dlugosc }] },
      zbrojenie: { ...trzy.zbrojenie, prety: trzy.zbrojenie.prety.filter((g) => g.polozenie === 'dol').map((g) => ({ ...g, doX: dlugosc })), strzemiona: trzy.zbrojenie.strzemiona.map((s) => ({ ...s, doX: dlugosc })) },
      obciazenia: [liniowe('q', 'G', dwa!.q, 0, dlugosc)],
    };

    expect(fazy(bezGornych).map((f) => f.pekaNad?.id ?? null)).toEqual(['B', 'C', null]);
    const droga = drogaDoZawalenia(fazy(bezGornych));

    expect(droga.map((o) => o.doMnoznika)).toEqual(droga.map((o) => o.doMnoznika).toSorted((a, b) => a - b));
    expect(droga.at(-1)!.projekt.belka.przeguby).toHaveLength(2);
    expect(fazy(typowa('wspornik'))).toHaveLength(1);
    expect(fazy(typowa('z wysięgnikiem'))).toHaveLength(1);
  });

  it('belka, która po pęknięciu niesie mniej, zawala się od razu przy pierwszym pęknięciu', () => {
    const [pierwsza, druga] = fazy(dwaPrzeslaZPythona({ ...dwaPrzesla[0]!, prety: dwaPrzesla[0]!.prety.map((g) => (g.strona === 'gora' ? { ...g, n: 5, fi: 20 } : g)) }));

    expect(druga!.osobno.zginanie.mnoznik).toBeLessThan(pierwsza.osobno.zginanie.mnoznik);
    expect(mnoznikZawalenia([pierwsza, druga!])).toBe(Math.min(pierwsza.osobno.zginanie.mnoznik, pierwsza.osobno.scinanie.mnoznik));
  });
});

describe('pręty po złej stronie', () => {
  it('wspornik z prętami tylko na dole pęka przy momencie rysującym: q = 2·Mcr/L²', () => {
    const L = 2;
    const projekt = wspornik(L, [liniowe('q', 'G', 10, 0, L)], (p) => { p.zbrojenie.prety = p.zbrojenie.prety.filter((g) => g.polozenie === 'dol'); });
    const model = zbudujModel(projekt);
    const { beton: { fctm, Ecm }, stal: { Es } } = model;
    const [b, h] = [300, 500];
    const { y } = model.sekcje[0]!.prety[0]!;
    const As = 4 * Math.PI * 10 ** 2;
    const dodatek = (Es / Ecm - 1) * As;
    const yc = ((b * h * h) / 2 + dodatek * y) / (b * h + dodatek);
    const I = (b * h ** 3) / 12 + b * h * (h / 2 - yc) ** 2 + dodatek * (yc - y) ** 2;
    const Mcr = (fctm * I) / (h - yc) / 1e6;
    const w = nosnoscProby(model, { materialy: 'srednie' });

    expect(w.ok && w.mnoznik / ((2 * Mcr) / L ** 2 / 10)).toBeCloseTo(1, 2);
    expect(w.ok && w.postac).toBe('utrataRownowagi');
  });

  it('opis mówi, że pręty leżą po drugiej stronie, a nie że jest ich za mało', () => {
    const w = probaModelu(zbudujModel(skutek(typowa('wspornik'), 'gorneNaDole').projekt), { materialy: 'srednie' });

    expect(w.ok && w.proba.zdarzenia.at(-1)!.opis).toContain('pręty leżą po drugiej stronie');
  });
});

describe('pomyłka jako osobna belka', () => {
  it('nie zmienia projektu i zmienia dokładnie jedną rzecz', () => {
    for (const id of ['podciąg', 'wspornik', 'z wysięgnikiem']) {
      const projekt = typowa(id);
      const przedtem = structuredClone(projekt);

      for (const pomylka of POMYLKI) {
        const { projekt: zmieniony } = skutek(projekt, pomylka);

        expect(projekt).toEqual(przedtem);
        expect(zmieniony).not.toEqual(projekt);
        expect({ ...zmieniony, zbrojenie: projekt.zbrojenie, materialy: projekt.materialy }).toEqual(projekt);
      }
    }
  });

  it('osiadłe pręty leżą głębiej dokładnie o otulinę, a reszta stoi', () => {
    const projekt = typowa('wspornik');
    const [dol, gora] = wysokosci(projekt);

    expect(wysokosci(skutek(projekt, 'pretyOsiadly').projekt)).toEqual([dol, gora! - projekt.zbrojenie.otulina]);
  });

  it('gdy pomyłki nie da się popełnić, mówi dlaczego', () => {
    const { obciazenia, ...bez } = typowa('balkon');

    expect(skutekPomylki({ ...bez, obciazenia }, 'coDrugieStrzemie')).toEqual({ ok: false, powod: 'W tej belce nie ma strzemion.' });
    expect(skutekPomylki(swobodna(6, [liniowe('q', 'G', 400, 0, 6)]), 'zgubionyPret')).toMatchObject({ ok: false, powod: expect.stringContaining('już bez pomyłki') });
  });
});

describe('rozrzut z laboratoriów', () => {
  it('silnik ma te same liczby, które wychodzą z wyników badań', () => {
    expect(readFileSync(new URL('../src/dane/rozrzut-laboratoriow.ts', import.meta.url), 'utf8')).toBe(trescPliku());
  });

  it('kwantyle rozkładu normalnego z tablic', () => {
    for (const [p, z] of [[0.5, 0], [0.05, -1.6449], [0.95, 1.6449], [0.995, 2.5758]] as const) expect(Math.abs(kwantylNormalny(p) - z)).toBeLessThan(5e-4);
  });

  it('belka, która może się tylko zgiąć, ma rozrzut zginania, a ciężar własny liczy się raz', () => {
    const [faza] = fazy(typowa('balkon'));
    const { zginanie } = faza.osobno;
    const { mediana, bezOstrzezenia, udzial } = rozkladZawalenia([faza]);

    expect(udzial).toEqual({ zginanie: 1, scinanie: 0, pekniecieBetonu: 0, osobnePrzesla: 0 });
    expect(bezOstrzezenia).toBe(0);

    const zmierzoneDoObliczonych = (mediana + zginanie.ciezarWlasnyDoObciazen) / (zginanie.mnoznik + zginanie.ciezarWlasnyDoObciazen);

    expect(zmierzoneDoObliczonych).toBeGreaterThan(1.03);
    expect(zmierzoneDoObliczonych).toBeLessThan(1.07);
  });

  it('mniejsza z nośności na zginanie i ścinanie to wynik zwykłej próby', () => {
    for (const b of belki.slice(0, 16)) {
      const model = zbudujModel(projektZPythona(b));
      const [cala, osobno] = [nosnoscProby(model, { materialy: 'srednie' }), nosnosciOsobno(model)];

      if (!cala.ok || !osobno.ok) throw new Error(b.id);

      expect(Math.min(osobno.osobno.zginanie.mnoznik, osobno.osobno.scinanie.mnoznik) / cala.mnoznik).toBeCloseTo(1, 5);
    }
  });
});

describe('co mówi program', () => {
  it('co drugie strzemię: prawie ta sama nośność, ale pęka bez ostrzeżenia', () => {
    const s = skutek(typowa('podciąg'), 'coDrugieStrzemie');

    expect(s.werdykt).toBe('bezOstrzezenia');
    expect(s.po.rozklad.mediana / s.przed.rozklad.mediana).toBeGreaterThan(0.85);
    expect(zdanieSkutku(s)).toMatch(/^Uniesie prawie tyle samo, ale w \d przypadkach na 10 pęknie bez ostrzeżenia\.$/);
  });

  it('pokaz ścięcia pokazuje ścięcie, a nośność osłabia nie bardziej, niż bywało w badaniach', () => {
    const doPokazania = belki.flatMap((b) => {
      const w = skutekPomylki(projektZPythona(b), 'coDrugieStrzemie');

      return w.ok && w.skutek.werdykt === 'bezOstrzezenia' ? [w.skutek] : [];
    });

    expect(doPokazania.length).toBeGreaterThan(4);

    for (const { projekt, nosnoscScinaniaRazyWPokazie, po } of doPokazania) {
      const w = probaModelu(zbudujModel(projekt), { materialy: 'srednie', nosnoscScinaniaRazy: nosnoscScinaniaRazyWPokazie });

      expect(w.ok && w.proba.postac).toBe('scinanie');
      expect(nosnoscScinaniaRazyWPokazie).toBeGreaterThan(0.7);
      expect(nosnoscScinaniaRazyWPokazie).toBeLessThanOrEqual(1);
      expect(w.ok && w.proba.mnoznikGraniczny).toBeGreaterThan(po.rozklad.szeroko[0]);
      expect(w.ok && w.proba.mnoznikGraniczny).toBeLessThan(po.rozklad.szeroko[1]);
    }
  });

  it('ścięcie po popłynięciu prętów to nie jest pęknięcie bez ostrzeżenia', () => {
    const [faza] = fazy(skutek(typowa('podciąg'), 'coDrugieStrzemie').projekt);
    const { zginanie } = faza.osobno;
    const zeScinaniem = (mnoznik: number): FazaBelki => ({ ...faza, osobno: { ...faza.osobno, scinanie: { ...faza.osobno.scinanie, mnoznik, ciezarWlasnyDoObciazen: zginanie.ciezarWlasnyDoObciazen } } });
    const [przedPlynieciem, poPlynieciu, dawnoPo] = [0.7 * zginanie.mnoznikPlyniecia, 0.99 * zginanie.mnoznik, 2 * zginanie.mnoznik].map((m) => rozkladZawalenia([zeScinaniem(m)]).bezOstrzezenia);

    expect(zginanie.mnoznikPlyniecia).toBeLessThan(zginanie.mnoznik);
    expect(przedPlynieciem).toBeGreaterThan(0.9);
    expect(poPlynieciu).toBeLessThan(przedPlynieciem!);
    expect(dawnoPo).toBe(0);
  });

  it('ta sama pomyłka kończy się różnie: wspornik spada, balkon stoi do pierwszej rysy, dwa przęsła niosą dalej', () => {
    const dwa = dwaPrzeslaZPythona({ ...dwaPrzesla[0]!, q: dwaPrzesla[0]!.q / 2, prety: [...dwaPrzesla[0]!.prety, { id: 'n', strona: 'gora', n: 4, fi: 16, od: 0.7 * dwaPrzesla[0]!.L, do: 0, warstwa: 1 }] });
    const zPretamiNadPodpora: Projekt = { ...dwa, zbrojenie: { ...dwa.zbrojenie, prety: dwa.zbrojenie.prety.map((g) => (g.id === 'n' ? { ...g, doX: 1.3 * dwaPrzesla[0]!.L } : g)) } };

    expect(skutek(typowa('wspornik'), 'gorneNaDole').werdykt).toBe('nieUniesie');
    expect(skutek(typowa('balkon'), 'gorneNaDole').werdykt).toBe('dopokiNiePeknie');
    expect(skutek(zPretamiNadPodpora, 'gorneNaDole').po.rozklad.podSwoimObciazeniem).toBeLessThan(0.05);
  });

  it('poza miarką zakres jest szeroki i ma powód, a w miarce stoi jedna liczba', () => {
    const [poza, wMiarce] = [skutek(typowa('wspornik'), 'gorneNaDole'), skutek(typowa('wspornik'), 'zgubionyPret')];

    expect(poza.po.miarka.wMiarce).toBe(false);
    expect(poza.po.zakres).toEqual(poza.po.rozklad.szeroko);
    expect(zdanieLiczby(poza)).toContain('Zakres jest szeroki, bo belek z prętami po złej stronie');
    expect(wMiarce.po.miarka).toEqual({ wMiarce: true, powody: [] });
    expect(zdanieLiczby(wMiarce)).toMatch(/^W 9 przypadkach na 10 pęknie między \d+ a \d+% obciążenia z projektu, a bez pomyłki przy około \d+%\.$/);
  });

  it('nie obiecuje ostrzeżenia belce, która już w projekcie może pęknąć bez niego', () => {
    const wzor = skutek(typowa('podciąg'), 'zgubionyPret');
    const krucha: SkutekPomylki = { ...wzor, po: { ...wzor.po, rozklad: { ...wzor.po.rozklad, bezOstrzezenia: 0.8 } } };

    expect(zdanieSkutku(wzor)).toContain('ostrzeże');
    expect(zdanieSkutku(krucha)).toBe('Uniesie wyraźnie mniej. Bez ostrzeżenia może pęknąć także belka z projektu.');
  });

  it('o belce skręcanej nie mówi, bo rozrzut wziąłby z belek, które się nie skręcały', () => {
    const projekt = swobodna(6, [{ id: 'q', nazwa: 'q', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: 6, q1: 10, q2: 10, mimosrod: 200 }]);

    expect(skutekPomylki(projekt, 'coDrugieStrzemie')).toMatchObject({ ok: false, powod: expect.stringContaining('skręca') });
  });

  it('liczba bez pomyłki w zdaniu to ta sama, przy której belka z projektu pęka w próbie', () => {
    for (const id of ['podciąg', 'wspornik', 'z wysięgnikiem', 'mocno zbrojona']) {
      const s = skutek(typowa(id), 'zgubionyPret');
      const w = nosnoscProby(zbudujModel(typowa(id)), { materialy: 'srednie' });

      expect(zdanieLiczby(s)).toContain(`bez pomyłki przy około ${5 * Math.round((w.ok ? w.mnoznik : 0) * 20)}%`);
    }
  });

  it('każda pomyłka ma zdanie na każdy wynik', () => {
    const wzor = skutek(typowa('podciąg'), 'coDrugieStrzemie');
    const werdykty: Record<Werdykt, true> = { nieUniesie: true, raczejNieUniesie: true, dopokiNiePeknie: true, nieWiadomo: true, osobnePrzesla: true, bezOstrzezenia: true, szerokaRysa: true, uniesieMniej: true, szerszeRysy: true, prawieNic: true };

    for (const pomylka of POMYLKI) {
      for (const werdykt of Object.keys(werdykty) as Werdykt[]) expect(zdanieSkutku({ ...wzor, pomylka, werdykt })).toMatch(/^[A-ZŚ][^!?]+\.$/);
    }
  });
});

describe('belka, której zniszczenie przy tym samym obciążeniu raz widać, a raz nie', () => {
  it('nośność na ścinanie bierze miejsce, które znalazła, i nie liczy go drugi raz', () => {
    const projekt = losowyUklad(50_180);
    const skutki = skutkiPomylek(projekt);

    expect(skutki.length).toBeGreaterThan(0);

    for (const { osobno: { scinanie } } of fazy(projekt)) {
      expect(scinanie.mnoznik).toBeGreaterThan(0);
      expect(scinanie.x).toBeGreaterThanOrEqual(0);
      expect(scinanie.x).toBeLessThanOrEqual(projekt.belka.dlugosc);
    }
  });
});
