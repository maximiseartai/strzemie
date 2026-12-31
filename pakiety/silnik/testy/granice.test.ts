/** Warunki, o których wzory na nośność nic nie mówią. Dla każdego belka, która go spełnia, i belka, która go nie spełnia, z wartością policzoną ręcznie. */
import { describe, expect, it } from 'vitest';
import {
  analizuj, betonKlasy, betonWWieku, nowyProjekt, PRZYKLADY, sladObliczen, zProjekt, type Obciazenie, type Projekt,
} from '../src/index.ts';
import { rozstawBokow } from '../src/sgu/boki.ts';
import { belkaNaPodporach, liniowe, losowe, policz, sila, swobodna, wspornik } from './pomoc.ts';

const FCD = 30 / 1.4;

const FYD = 500 / 1.15;

const sprawdz = (p: Projekt, id: string) => policz(p).jedno(id);

const g = (q: number, L: number) => [liniowe('g', 'G', q, 0, L)];

describe('stare projekty', () => {
  it('wczytują się bez nowych pól i dają te same wyniki co z wartościami domyślnymi wpisanymi jawnie', () => {
    const stary = nowyProjekt();
    expect(zProjekt.parse(stary)).toEqual(stary);

    const jawny: Projekt = {
      ...stary,
      belka: {
        // Bez `przyrostGraniczny`: brak tego pola to pytanie o ścianki, a nie wartość 500.
        ...stary.belka, stezonaZBoku: false, strzalkaOdwrotna: 0,
        podpory: stary.belka.podpory.map((p) => ({ ...p, kotwa: 0, zakotwienie: p.szerokosc - stary.zbrojenie.otulina })),
      },
      materialy: { ...stary.materialy, cement: 'N' },
      srodowisko: { ...stary.srodowisko, okresUzytkowania: 50, ekspozycjaDodatkowa: [] },
      zbrojenie: { ...stary.zbrojenie, odchylkaOtuliny: 10 },
      obciazenia: stary.obciazenia.map((o): Obciazenie => (o.rodzaj === 'liniowe' ? { ...o, poziom: 'gora' } : o)),
    };

    expect(zProjekt.parse(jawny)).toEqual(jawny);
    expect(policz(jawny).analiza.sprawdzenia).toEqual(policz(stary).analiza.sprawdzenia);
  });
});

describe('belka czy tarcza, 5.3.1(3)', () => {
  it('przęsło krótsze niż 3h to nie belka', () => {
    const tarcza = sprawdz(swobodna(1.5, g(300, 1.5), (p) => { p.przekroj = { ksztalt: 'prostokat', b: 300, h: 1200 }; }), 'granicaBelki');
    expect(tarcza).toMatchObject({ grupa: 'nosnosc', status: 'przekroczone', wartosc: 1.25, granica: 3 });
    expect(tarcza.opis).toContain('tarcza');
    expect(sprawdz(swobodna(1.6, g(10, 1.6)), 'granicaBelki')).toMatchObject({ status: 'blisko', wartosc: 3.2 });
    expect(sprawdz(swobodna(6, g(10, 6)), 'granicaBelki').status).toBe('spelnione');
  });

  it('wspornik liczy się podwójnie, a wystający koniec bez siły skupionej wcale', () => {
    expect(sprawdz(wspornik(0.7, g(20, 0.7)), 'granicaBelki')).toMatchObject({ status: 'przekroczone', wartosc: 2.8 });
    expect(sprawdz(wspornik(2, g(20, 2)), 'granicaBelki').status).toBe('spelnione');
    const zWystajacym = (o: Obciazenie[]) => belkaNaPodporach([0, 6], 6.3, [...g(10, 6.3), ...o]);
    expect(sprawdz(zWystajacym([]), 'granicaBelki').status).toBe('spelnione');
    expect(sprawdz(zWystajacym([sila('P', 'G', 6.3, 50)]), 'granicaBelki').status).toBe('przekroczone');
  });
});

describe('zakotwienie w utwierdzeniu', () => {
  // Góra w złych warunkach: f_bd = 2,25·0,7·0,7·0,3·30^(2/3)/1,4 = 2,281 MPa. Boczna i górna otulina pręta 25 + 8 = 33 mm,
  // połowa odstępu 4 fi 20 w 300 mm: ((300 − 66 − 20)/3 − 20)/2 = 25,7 mm, więc α2 = 1 − 0,15·5,67/20 = 0,9575.
  const fbd = (2.25 * 0.7 * 0.7 * 0.3 * 30 ** (2 / 3)) / 1.4;
  const alfa2 = 1 - (0.15 * (((300 - 66 - 20) / 3 - 20) / 2 - 20)) / 20;

  const belka = (zakotwienie?: number, szerokosc = 0) => wspornik(2.5, g(40, 2.5), (p) => {
    p.zbrojenie.prety = [p.zbrojenie.prety[1]!];
    p.belka.podpory[0]!.szerokosc = szerokosc;

    if (zakotwienie !== undefined) p.belka.podpory[0]!.zakotwienie = zakotwienie;
  });

  // Bez prętów dolnych: x = A_s·f_yd/(0,8095·b·f_cd), z = d − 0,416·x.
  const As = 400 * Math.PI;
  const x = (As * FYD) / ((17 / 21) * 300 * FCD);
  const MRd = (As * FYD * (457 - (99 / 238) * x)) / 1e6;
  const MEd = (1.35 * 40 * 2.5 ** 2) / 2;
  const lbd = (alfa2 * 5 * FYD * (MEd / MRd)) / fbd;

  it('wspornik z prętami uciętymi w licu ściany nie jest zielony', () => {
    const s = sprawdz(belka(), 'zakotwienieWUtwierdzeniu');
    expect(s).toMatchObject({ grupa: 'nosnosc', status: 'przekroczone', granica: 0, x: 0 });
    expect(s.wartosc).toBeCloseTo(lbd, 0);
    expect(s.opis).toContain('kończą się w licu podpory A');
    expect(s.opis).toContain(`${Math.ceil(lbd / 10) * 10} mm`);
  });

  it('liczy się długość podana przy podporze', () => {
    expect(sprawdz(belka(Math.ceil(lbd / 0.9) + 5), 'zakotwienieWUtwierdzeniu').status).toBe('spelnione');
    expect(sprawdz(belka(Math.floor(lbd) - 5), 'zakotwienieWUtwierdzeniu').status).toBe('przekroczone');
  });

  it('bez podanej długości bierze szerokość podpory bez otuliny, a gdy prosty pręt się nie mieści, każe go zagiąć', () => {
    expect(sprawdz(belka(undefined, 1200), 'zakotwienieWUtwierdzeniu')).toMatchObject({ status: 'spelnione', granica: 1175 });
    const s = sprawdz(belka(undefined, 400), 'zakotwienieWUtwierdzeniu');
    // Zagięcie w głąb belki: 375 + (500 − 2·33 − 20) = 789 mm. Z boku jest mniej niż 3 fi betonu, więc α1 = α2 = 1.
    expect(s).toMatchObject({ status: 'blisko', granica: 789 });
    expect(s.wartosc).toBeCloseTo(lbd / alfa2, 0);
    expect(s.opis).toContain('Zagnij');
  });
});

describe('pręty na podporze i w narożach', () => {
  const bezGornych = (p: Projekt) => { p.zbrojenie.prety = [p.zbrojenie.prety[0]!]; };

  it('belka bez prętów górnych nie spełnia 9.2.1.2(1), a z dwoma fi 12 spełnia', () => {
    const p = swobodna(6, g(30, 6), bezGornych);
    // M = 1,35·30·36/8 = 182,25 kNm, z tego 15%.
    expect(sprawdz(p, 'pretyNadPodpora')).toMatchObject({ status: 'przekroczone', wartosc: 0 });
    expect(sprawdz(p, 'pretyNadPodpora').granica).toBeCloseTo(0.15 * 182.25, 6);
    expect(sprawdz(p, 'pretyWNarozach')).toMatchObject({ status: 'przekroczone', wartosc: 0, granica: 2 });
    const z = swobodna(6, g(30, 6), (q) => { q.zbrojenie.prety[1] = { ...q.zbrojenie.prety[1]!, liczba: 2, srednica: 12 }; });
    expect(sprawdz(z, 'pretyNadPodpora').status).toBe('spelnione');
    expect(sprawdz(z, 'pretyWNarozach').status).toBe('spelnione');
  });

  it('jeden pręt górny nie wypełnia dwóch naroży', () => {
    expect(sprawdz(swobodna(6, g(10, 6), (p) => { p.zbrojenie.prety[1]!.liczba = 1; }), 'pretyWNarozach').status).toBe('przekroczone');
  });

  it('nad podporą belki ciągłej brak prętów górnych wykrywa zginanie i zbrojenie minimalne', () => {
    const ciagla = (zmien?: (p: Projekt) => void) => belkaNaPodporach([0, 6, 12], 12, g(20, 12), zmien);

    for (const id of ['zginanie', 'zbrojenieMinimalne']) {
      expect(sprawdz(ciagla(bezGornych), id), id).toMatchObject({ status: 'przekroczone', x: 6 });
      expect(sprawdz(ciagla(), id).status, id).not.toBe('przekroczone');
    }
  });
});

describe('obciążenie od dołu, 6.2.1(9)', () => {
  const belka = (rozstaw: number, poziom: 'gora' | 'dolna_polka' = 'dolna_polka') => swobodna(6, [{ ...liniowe('g', 'G', 40, 0, 6), poziom } as Obciazenie], (p) => {
    p.zbrojenie.strzemiona[0]!.rozstaw = rozstaw;
  });

  it('strzemiona na podwieszenie dodają się do strzemion na pełną siłę poprzeczną', () => {
    // q_d = 1,35·40 = 54 kN/m, więc 54/434,78 = 1,242 cm²/m. V = 162 kN w osi podpory: 162/(0,9·457·434,78·2) = 4,529 cm²/m.
    const potrzeba = 10 * (54 / FYD) + (10 * 162e3) / (0.9 * 457 * FYD * 2);
    const jest = (rozstaw: number) => (10 * 2 * Math.PI * 16) / rozstaw;
    expect(sprawdz(belka(150), 'podwieszenie')).toMatchObject({ status: 'spelnione' });
    expect(sprawdz(belka(150), 'podwieszenie').wartosc).toBeCloseTo(potrzeba, 3);
    expect(sprawdz(belka(150), 'podwieszenie').granica).toBeCloseTo(jest(150), 6);
    // Te same strzemiona co 200 mm wystarczą na ścinanie, ale nie na podwieszenie.
    expect(sprawdz(belka(200), 'scinanie').status).not.toBe('przekroczone');
    expect(sprawdz(belka(200), 'podwieszenie').status).toBe('przekroczone');
    expect(sprawdz(belka(200, 'gora'), 'podwieszenie').status).toBe('nieDotyczy');
  });

  it('siłę skupioną podnoszą strzemiona na długości h/3 po obu stronach', () => {
    const p = swobodna(6, [{ ...sila('P', 'G', 3, 100), poziom: 'dolna_polka' } as Obciazenie]);
    // 135 kN na 2·500/3 mm. V = 67,5 kN jest mniejsze od V_Rd,c, więc na ścinanie strzemion nie trzeba.
    expect(sprawdz(p, 'podwieszenie').wartosc).toBeCloseTo((10 * 135e3) / (1000 / 3) / FYD, 6);
  });

  it.each([[0, 2 * (500 / 3)], [100, 100 + 2 * (500 / 3)], [250, 500], [600, 500]])('żebro szerokie na %s mm podnoszą strzemiona na długości %s mm, rys. 9.7', (szerokoscZebra_mm, dlugosc) => {
    const p = swobodna(6, [{ ...sila('P', 'G', 3, 100), poziom: 'dolna_polka', szerokoscZebra_mm } as Obciazenie]);
    expect(sprawdz(p, 'podwieszenie').wartosc).toBeCloseTo((10 * 135e3) / dlugosc / FYD, 6);
  });

  it('strzemiona, które podnoszą wąskie żebro, podnoszą też szersze, także zagęszczone tylko obok niego', () => {
    const r = losowe(17);
    const bilans = { przechodzi: 0, nie: 0 };

    for (let k = 0; k < 60; k++) {
      const [L, x, obok, P, dzialanie] = [6, r.miedzy(0.3, 5.7), r.miedzy(0.1, 0.4), r.miedzy(40, 260), r.z(['G', 'A'] as const)];

      const wytezenie = (szerokoscZebra_mm: number) => sprawdz(swobodna(L, [
        { ...sila('P', dzialanie, x, P), poziom: 'dolna_polka', szerokoscZebra_mm } as Obciazenie, liniowe('g', 'G', 10, 0, L),
      ], (p) => {
        const [od, dokad] = [Math.max(0.05, x - obok), Math.min(L - 0.05, x + obok)];
        p.zbrojenie.strzemiona = ([[0, od, 250], [od, dokad, 80], [dokad, L, 250]] as const).map(([odX, doX, rozstaw], i) => ({ id: `s${i}`, odX, doX, srednica: 8, ramiona: 2, rozstaw }));
      }), 'podwieszenie').wytezenie;

      const przechodzi = wytezenie(0) <= 1;
      bilans[przechodzi ? 'przechodzi' : 'nie']++;

      if (przechodzi) expect(wytezenie(300), `belka ${k}, x = ${x}`).toBeLessThanOrEqual(1);
    }

    expect(Math.min(bilans.przechodzi, bilans.nie)).toBeGreaterThan(10);
  });

  it('siły zawieszonej od dołu nie zmniejsza bliskość podpory', () => {
    const V = (poziom: 'gora' | 'dolna_polka') => policz(swobodna(6, [{ ...sila('P', 'G', 0.6, 200), poziom } as Obciazenie], (p) => {
      for (const s of p.belka.podpory) s.zakotwienie = 1000;
      p.zbrojenie.strzemiona = [];
    })).analiza.VEdMiarodajne[0]!;

    expect(V('dolna_polka')).toBeCloseTo(1.35 * 180, 6);
    expect(V('gora')).toBeLessThan(0.6 * V('dolna_polka'));
  });
});

describe('beton przed 28. dniem, 3.1.2(6)', () => {
  it('C30/37 z cementem N po 3 dniach: β_cc = 0,598, f_ck = 14,7 MPa', () => {
    const beta = Math.exp(0.25 * (1 - Math.sqrt(28 / 3)));
    const b = betonWWieku(betonKlasy('C30/37'), 3, 'N');
    expect(beta).toBeCloseTo(0.598, 3);
    expect([b.fcm, b.fck, b.fctm, b.Ecm]).toEqual([38 * beta, 38 * beta - 8, 0.3 * 30 ** (2 / 3) * beta, 22_000 * (3.8 * beta) ** 0.3]);
    expect(betonWWieku(betonKlasy('C30/37'), 28, 'S')).toEqual(betonKlasy('C30/37'));
    // Szybki cement twardnieje szybciej, wolny wolniej.
    expect(betonWWieku(betonKlasy('C30/37'), 3, 'R').fcm).toBeGreaterThan(b.fcm);
    expect(betonWWieku(betonKlasy('C30/37'), 3, 'S').fcm).toBeLessThan(b.fcm);
  });

  it('nośność maleje razem z betonem, a zbrojenie minimalne i otulina dalej zależą od klasy', () => {
    const [mlody, dojrzaly] = [3, 28].map((wiek) => policz(swobodna(6, g(20, 6), (p) => { p.srodowisko.wiekObciazenia = wiek; })));

    for (const id of ['zginanie', 'scinanie', 'docisk']) expect(mlody!.jedno(id).granica, id).toBeLessThanOrEqual(dojrzaly!.jedno(id).granica);
    expect(mlody!.jedno('zginanie').granica).toBeLessThan(dojrzaly!.jedno('zginanie').granica);

    for (const id of ['zbrojenieMinimalne', 'stopienStrzemion', 'otulina', 'klasaBetonu', 'sgu-as-min-dol']) {
      expect(mlody!.jedno(id).granica, id).toBeCloseTo(dojrzaly!.jedno(id).granica, 9);
    }

    const uwaga = (w: typeof mlody) => w!.analiza.uwagi.find((u) => u.pole === 'srodowisko.wiekObciazenia');
    expect(uwaga(mlody)!.tresc).toContain('60%');
    expect(uwaga(dojrzaly)).toBeUndefined();
  });
});

describe('trwałość', () => {
  const w = (zmien: (p: Projekt) => void) => policz(swobodna(6, g(10, 6), zmien));

  it('klasa betonu zależy od najostrzejszej z klas ekspozycji, tablica E.1N', () => {
    const klasa = (beton: Projekt['materialy']['beton'], glowna: Projekt['srodowisko']['ekspozycja'], dodatkowa: Projekt['srodowisko']['ekspozycjaDodatkowa'] = []) =>
      w((p) => { p.materialy.beton = beton; p.srodowisko.ekspozycja = glowna; p.srodowisko.ekspozycjaDodatkowa = dodatkowa; }).jedno('klasaBetonu');

    expect(klasa('C20/25', 'XD3')).toMatchObject({ status: 'przekroczone', granica: 35 });
    expect(klasa('C20/25', 'XD3').opis).toContain('C35/45');
    expect(klasa('C35/45', 'XD3').status).toBe('spelnione');
    expect(klasa('C20/25', 'XC1').status).toBe('spelnione');
    expect(klasa('C20/25', 'XC1', ['XF1'])).toMatchObject({ status: 'przekroczone', granica: 30 });
    expect(klasa('C30/37', 'XC1', ['XF1', 'XA3'])).toMatchObject({ status: 'przekroczone', granica: 35 });
  });

  it('klasa mrozu włącza ograniczenie ściskania betonu, 7.2(2)', () => {
    expect(w(() => {}).jedno('sgu-beton-charakterystyczna').status).toBe('nieDotyczy');
    expect(w((p) => { p.srodowisko.ekspozycjaDodatkowa = ['XF1']; }).jedno('sgu-beton-charakterystyczna').status).toBe('spelnione');
  });

  it('100 lat podnosi klasę konstrukcji o 2, a odchyłka wchodzi do otuliny wprost', () => {
    // XC3 i C30/37: S4 daje 25 mm, S6 daje 35 mm.
    const otulina = (zmien: (p: Projekt) => void) => w((p) => { p.srodowisko.ekspozycja = 'XC3'; p.zbrojenie.otulina = 40; zmien(p); }).jedno('otulina');
    expect(otulina(() => {})).toMatchObject({ granica: 35, status: 'spelnione' });
    expect(otulina((p) => { p.srodowisko.okresUzytkowania = 100; })).toMatchObject({ granica: 45, status: 'przekroczone' });
    expect(otulina((p) => { p.srodowisko.okresUzytkowania = 100; p.zbrojenie.odchylkaOtuliny = 5; })).toMatchObject({ granica: 40, status: 'blisko' });
  });

  it('obciążenia dynamiczne i wyjątkowe wymagają stali klasy C', () => {
    const stal = (gatunek: Projekt['materialy']['stalPodluzna'], dzialanie: Obciazenie['dzialanie']) =>
      policz(swobodna(6, [sila('P', dzialanie, 3, 30)], (p) => { p.materialy.stalPodluzna = gatunek; })).jedno('klasaStali');

    for (const d of ['suwnica', 'wyjatkowe'] as const) {
      expect(stal('B500A', d)).toMatchObject({ status: 'przekroczone', granica: 7.5 });
      expect(stal('B500B', d).status).toBe('przekroczone');
      expect(stal('B500SP', d).status).toBe('spelnione');
    }

    expect(stal('B500A', 'A').status).toBe('nieDotyczy');
  });
});

describe('smukłość w poziomie, 5.9(3)', () => {
  it('belka 150 × 900 mm o rozpiętości 14 m może się przechylić na bok', () => {
    const waska = (stezona?: boolean) => swobodna(14, g(6, 14), (p) => {
      p.przekroj = { ksztalt: 'prostokat', b: 150, h: 900 };

      if (stezona !== undefined) p.belka.stezonaZBoku = stezona;
    });

    // (5.40a) mówi tylko, kiedy przechylania wolno nie liczyć. Za tą granicą rozstrzyga policzona stateczność.
    const s = sprawdz(waska(), 'smukloscBoczna');
    expect(s).toMatchObject({ grupa: 'nosnosc', status: 'nieDotyczy' });
    expect(sprawdz(waska(), 'statecznoscBoczna')).toMatchObject({ grupa: 'nosnosc', status: 'spelnione' });
    expect(s.wartosc).toBeCloseTo(14_000 / 150, 9);
    expect(s.granica).toBeCloseTo(50 / 6 ** (1 / 3), 9);
    expect(sprawdz(waska(true), 'smukloscBoczna').status).toBe('nieDotyczy');
    expect(sprawdz(swobodna(6, g(10, 6)), 'smukloscBoczna').status).toBe('spelnione');
  });

  it('proporcja h/b ponad 2,5 wystarcza, żeby warunku nie spełnić', () => {
    const s = sprawdz(swobodna(3, g(10, 3), (p) => { p.przekroj = { ksztalt: 'prostokat', b: 200, h: 600 }; }), 'smukloscBoczna');
    expect(s).toMatchObject({ status: 'nieDotyczy', wartosc: 3, granica: 2.5 });
  });
});

describe('docisk nad podporą', () => {
  it('podpora skrajna: decyduje płaski krzyżulec, a nie sam nacisk', () => {
    const belka = (szerokosc: number) => swobodna(6, g(40, 6), (p) => { for (const s of p.belka.podpory) s.szerokosc = szerokosc; });
    // R = V = 162 kN. V_Rd,s przy cot θ = 1: 0,6702·0,9·457·434,78 = 119,85 kN, więc krzyżulec nie może być bardziej stromy niż cot θ = 1,352.
    const cot = 162e3 / (((2 * Math.PI * 16) / 150) * 0.9 * 457 * FYD);
    const sin2 = 1 / (1 + cot ** 2);
    const granica = 0.85 * (1 - 30 / 250) * FCD;
    const sigma = (a: number) => 162e3 / (a * 300) / sin2;
    expect(sprawdz(belka(100), 'docisk').wartosc).toBeCloseTo(sigma(100), 6);
    expect(sprawdz(belka(100), 'docisk').granica).toBeCloseTo(granica, 9);
    expect(sprawdz(belka(100), 'docisk').status).toBe('blisko');
    expect(sprawdz(belka(90), 'docisk')).toMatchObject({ grupa: 'nosnosc', status: 'przekroczone' });
    // Sam nacisk R/(a·b) = 6 MPa mieści się w f_cd z dużym zapasem.
    expect(162e3 / (90 * 300)).toBeLessThan(0.3 * FCD);
    expect(sprawdz(belka(0), 'docisk').status).toBe('nieDotyczy');
  });

  it('podpora pośrednia: największa reakcja na szerokości podpory', () => {
    // R_B = 1,25·q·L = 1,25·1,35·60·6 = 607,5 kN, granica 0,88·f_cd.
    const s = sprawdz(belkaNaPodporach([0, 6, 12], 12, g(60, 12), (p) => {
      p.belka.podpory.forEach((q, i) => { q.szerokosc = i === 1 ? 100 : 400; });
      p.zbrojenie.strzemiona[0]!.rozstaw = 80;
    }), 'docisk');

    expect(s).toMatchObject({ x: 6, status: 'przekroczone' });
    expect(s.wartosc).toBeCloseTo(607.5e3 / (100 * 300), 6);
    expect(s.granica).toBeCloseTo(0.88 * FCD, 9);
  });
});

describe('pręty boczne wysokiej belki, 7.3.3(3)', () => {
  const wysoka = (h: number, boczne: number) => sprawdz(swobodna(9, g(20, 9), (p) => {
    p.przekroj = { ksztalt: 'prostokat', b: 400, h };
    p.belka.stezonaZBoku = true;

    if (boczne > 0) p.zbrojenie.prety.push({ id: 'b', polozenie: 'bok', warstwa: 1, liczba: boczne, srednica: 12, odX: 0, doX: 9 });
  }), 'sgu-boki');

  it('od 1000 mm wymaga prętów z (7.1) przy k = 0,5', () => {
    expect(wysoka(990, 0).status).toBe('nieDotyczy');
    expect(wysoka(1200, 0)).toMatchObject({ status: 'przekroczone', wartosc: 0 });
    // 0,4·0,5·f_ctm·A_ct/f_yk z A_ct = połowa przekroju. Pręty przesuwają oś ciężkości o 1 do 3%.
    const oczekiwane = (0.4 * 0.5 * 0.3 * 30 ** (2 / 3) * 400 * 600) / 500;
    expect(Math.abs(wysoka(1200, 0).granica / oczekiwane - 1)).toBeLessThan(0.03);
    expect(wysoka(1200, 8).status).toBe('spelnione');
  });

  it('rozstaw prętów bocznych: tablica 7.3N', () => {
    for (const [w, sigma, s] of [[0.3, 160, 300], [0.3, 200, 250], [0.3, 280, 150], [0.4, 200, 300], [0.4, 320, 150], [0.2, 160, 200], [0.2, 240, 100]] as const) {
      expect(rozstawBokow(w, sigma), `${w} mm, ${sigma} MPa`).toBeCloseTo(s, 9);
    }
  });
});

describe('długość handlowa prętów', () => {
  it('pręt dłuższy niż 12 m wymaga zakładu, a krótszy nie', () => {
    const uwagi = (osie: number[]) => policz(belkaNaPodporach(osie, osie.at(-1)!, g(10, osie.at(-1)!))).analiza.uwagi.filter((u) => u.pole.startsWith('zbrojenie.prety'));
    expect(uwagi([0, 5.5, 11])).toEqual([]);
    const dlugie = uwagi([0, 6, 12, 18]);
    expect(dlugie.map((u) => u.pole)).toEqual(['zbrojenie.prety.0', 'zbrojenie.prety.1']);
    // Pręt dolny jest najmniej potrzebny przy podporach pośrednich, a górny w przęśle.
    const miejsce = (tresc: string) => Number(/x = ([\d,]+)/.exec(tresc)![1]!.replace(',', '.'));
    expect(Math.min(...[6, 12].map((x) => Math.abs(miejsce(dlugie[0]!.tresc) - x)))).toBeLessThan(1);
    expect(Math.min(...[6, 12].map((x) => Math.abs(miejsce(dlugie[1]!.tresc) - x)))).toBeGreaterThan(1);
  });
});

describe('dziwne dane', () => {
  it('zakład dłuższy niż pół pręta: program każe połączyć pręty inaczej, zamiast szukać dla niego miejsca', () => {
    const p = swobodna(25, g(1, 25), (q) => { q.materialy = { ...q.materialy, beton: 'C12/15', stalPodluzna: 'St3SX-b' }; q.zbrojenie.prety[1]!.srednica = 40; q.srodowisko.wiekObciazenia = 3; });
    expect(policz(p).analiza.uwagi.find((u) => u.pole === 'zbrojenie.prety.1')!.tresc).toContain('łącznikami');
  });

  it('belka wielokrotnie przeciążona dalej ma skończone ugięcie, a wynik nie jest zielony', () => {
    const p = belkaNaPodporach([0, 6, 12], 12, g(200, 12), (q) => { q.zbrojenie.prety = [q.zbrojenie.prety[0]!]; q.belka.przyrostGraniczny = 500; });

    for (const id of ['sgu-ugiecie-1', 'sgu-przyrost-1']) {
      expect(Number.isFinite(sprawdz(p, id).wartosc), id).toBe(true);
      expect(sprawdz(p, id).status, id).toBe('przekroczone');
    }
  });

  it('rysa, która pod stałym obciążeniem się zamyka, ma szerokość 0', () => {
    // Śnieg ma ψ2 = 0, więc pod obciążeniem prawie stałym nie ma żadnego momentu, choć belka już pękła.
    const s = sprawdz(swobodna(6, [liniowe('s', 'snieg', 30, 0, 6)]), 'sgu-rysa');
    expect(s).toMatchObject({ wartosc: 0, status: 'spelnione' });
    expect(s.opis).toContain('zamykają');
  });

  it('200 losowych belek z brakami i skrajnymi wymiarami: żadnej wartości NaN i żadnego wyjątku', () => {
    const r = losowe(5);
    let policzone = 0;

    for (let k = 0; k < 200; k++) {
      const L = r.z([0.8, 2, 6, 14]);
      const osie = [...new Set(Array.from({ length: r.z([1, 2, 3]) }, () => r.z([0, L, Math.round(r.miedzy(0, L) * 100) / 100])))].sort((a, b) => a - b);
      const poziom = r.z(['gora', 'dolna_polka'] as const);

      const p = belkaNaPodporach(osie, L, [
        { ...liniowe('q', r.z(['G', 'A', 'snieg', 'wiatr']), r.miedzy(-10, 60), 0, L, r.miedzy(-10, 60)), poziom } as Obciazenie,
        { ...sila('P', r.z(['G', 'A', 'suwnica', 'wyjatkowe']), r.miedzy(0, L), r.miedzy(-50, 150)), poziom, mimosrod: r.z([0, 0, 80]) } as Obciazenie,
      ], (q) => {
        q.przekroj = r.z([{ ksztalt: 'prostokat', b: 150, h: 1200 }, { ksztalt: 'prostokat', b: 300, h: 500 }, { ksztalt: 'teowy', bw: 250, h: 1100, bf: 900, hf: 120, polka: r.z(['gora', 'dol']) }]);
        q.materialy.beton = r.z(['C12/15', 'C30/37', 'C90/105']);
        q.srodowisko.wiekObciazenia = r.z([0.5, 3, 28]);
        q.zbrojenie.prety = q.zbrojenie.prety.filter(() => r.los() < 0.7).map((b) => ({ ...b, odX: r.z([0, L / 4]), srednica: r.z([8, 40]) }));
        q.zbrojenie.strzemiona = q.zbrojenie.strzemiona.filter(() => r.los() < 0.7);
        q.belka.podpory.forEach((s) => { s.wiezy.obrot = r.z(['wolny', 'zablokowany']); s.szerokosc = r.z([0, 20, 250]); });
      });

      const w = analizuj(p);

      if (!w.ok) continue;
      policzone++;

      for (const s of w.analiza.sprawdzenia) {
        expect([s.wartosc, s.granica, s.wytezenie].some(Number.isNaN), `belka ${k}, ${s.id}`).toBe(false);
        expect(s.opis, `belka ${k}, ${s.id}`).not.toMatch(/NaN|Infinity|undefined/);
      }

      for (const u of w.analiza.uwagi) expect(u.tresc).not.toMatch(/NaN|Infinity|undefined/);
    }

    expect(policzone).toBeGreaterThan(100);
  });
});

describe('ślad nowych warunków', () => {
  const NOWE = [
    'granicaBelki', 'smukloscBoczna', 'docisk', 'podwieszenie', 'pretyNadPodpora', 'pretyWNarozach', 'klasaBetonu', 'klasaStali',
    'zakotwienieWUtwierdzeniu', 'odrywanie', 'sgu-boki', 'sgu-przyrost-1', 'sgu-beton-quasi-stala', 'sgu-ugiecie-1',
  ];

  it('każdy warunek, który dotyczy belki, ma czytelne kroki bez dziur, a wartość sprawdzenia jest wśród nich', () => {
    const widziane = new Set<string>();

    const belki: Projekt[] = [
      ...PRZYKLADY.map((p) => p.projekt),
      wspornik(2.5, [{ ...liniowe('g', 'G', 40, 0, 2.5), poziom: 'dolna_polka' } as Obciazenie]),
      swobodna(9, [...g(60, 9), sila('U', 'wyjatkowe', 3, 50)], (p) => { p.przekroj = { ksztalt: 'prostokat', b: 400, h: 1200 }; p.srodowisko.wiekObciazenia = 5; }),
      belkaNaPodporach([0, 3, 9], 9, [liniowe('g', 'G', 5, 0, 9), liniowe('q', 'A', 20, 0, 9)]),
    ];

    for (const p of belki) {
      const w = analizuj(p);

      if (!w.ok) throw new Error('statyka');

      for (const id of NOWE) {
        const s = w.analiza.sprawdzenia.find((q) => q.id === id);

        if (!s || (s.status === 'nieDotyczy' && id !== 'sgu-beton-quasi-stala')) continue;
        widziane.add(id);
        const slad = sladObliczen(w, id);

        for (const k of slad) {
          expect(k.podstawienie + k.wzor, `${p.nazwa}, ${id}, ${k.symbol}`).not.toMatch(/\d\.\d|NaN|Infinity|undefined/);
          expect([k.opis.length > 20, k.punkt.length > 0, Number.isFinite(k.wynik)], `${id}, ${k.symbol}`).toEqual([true, true, true]);
        }

        const wartosci = slad.map((k) => k.wynik);
        const jest = (v: number) => wartosci.some((q) => Math.abs(q - v) <= 1e-9 * Math.abs(v));
        expect(jest(s.wartosc) || jest(s.granica), `${p.nazwa}, ${id}: ${s.wartosc} / ${s.granica} w ${wartosci.join(', ')}`).toBe(true);
      }
    }

    expect([...widziane].sort()).toEqual([...NOWE].sort());
  });
});
