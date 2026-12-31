/** Odporność ogniowa całej belki: własności fizyczne, wzory zamknięte dla belek ciągłych i to, co widzi użytkownik. */
import { describe, expect, it } from 'vitest';
import {
  nowyProjekt, obwiedniaSgn, PRZYKLADY, przypadkiPodstawowe, zbudujModel, type GrupaPretow, type Obciazenie, type Projekt,
} from '../src/index.ts';
import { analizaPozarowa, POZAR_PO_WLACZENIU, przebiegTemperatury, sladPozaru, zPozar, type AnalizaPozarowa, type BelkaNaZimno, type UstawieniaPozaru } from '../src/pozar/index.ts';
import { obwiedniaPozaru } from '../src/pozar/obciazenie.ts';
import { przekrojeZredukowane, przekrojWOgniu } from '../src/pozar/przekroj.ts';
import { nosnoscScinaniaWOgniu, nosnoscSkrecaniaWOgniu, punktStrzemienia } from '../src/pozar/scinanie.ts';
import { nosnoscZginania as zginanieWOgniu } from '../src/pozar/zginanie.ts';
import { nosnosciWzdluz, nosnoscScinania, nosnoscSkrecania, nosnoscZginania } from '../src/sgn/index.ts';
import { limitCzasu, mierz } from './szybkosc.ts';
import { liniowe, losowe as losoweLiczby, przegubowe, utwierdzona } from './pomoc.ts';

// --- Narzędzia ---

/** Powtarzalny generator liczb losowych (mulberry32). */
function losowe(ziarno: number) {
  let a = ziarno;

  const los = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };

  return { los, z: <T>(lista: readonly T[]): T => lista[Math.floor(los() * lista.length)]! };
}

function naZimno(projekt: Projekt) {
  const model = zbudujModel(projekt);
  const przypadki = przypadkiPodstawowe(model);

  if (!przypadki.ok) throw new Error(przypadki.blad.opis);
  const sgn = obwiedniaSgn(model, przypadki.wartosc);
  const wzdluz = nosnosciWzdluz(model, sgn);
  const zimna: BelkaNaZimno = { przypadki: przypadki.wartosc, sgn, nosnosci: wzdluz.nosnosci };

  return { model, zimna, wytezenie: Math.max(...wzdluz.wytezenia.zginanie, ...wzdluz.wytezenia.scinanie) };
}

function pozar(projekt: Projekt, zmiany: Partial<UstawieniaPozaru> = {}): AnalizaPozarowa {
  const { model, zimna } = naZimno(projekt);

  return analizaPozarowa(model, zimna, { ...POZAR_PO_WLACZENIU, ...zmiany });
}

/** Metody pożarowe dotyczą zginania w pionie, a siły z boku odcina przed nimi `pozarBelki`. Tutaj wołamy je wprost, więc suwnica nie pcha szyny w bok. */
const PIONOWE = PRZYKLADY.map((q) => ({
  ...q, projekt: { ...q.projekt, obciazenia: q.projekt.obciazenia.map((o): Obciazenie => (o.rodzaj === 'pojazd' ? { ...o, poziome: { H: 0, ramie: 0 } } : o)) },
}));

const projekt = (zmien: (p: Projekt) => void): Projekt => {
  const p = nowyProjekt();
  zmien(p);

  return p;
};

const rownomierne = (q: number, dzialanie: Obciazenie['dzialanie'] = 'G', x2 = 6, id = `${dzialanie}${q}`): Obciazenie =>
  ({ id, nazwa: id, dzialanie, rodzaj: 'liniowe', x1: 0, x2, q1: q, q2: q, mimosrod: 0 });

const prety = (id: string, polozenie: GrupaPretow['polozenie'], liczba: number, srednica: number, doX = 6): GrupaPretow =>
  ({ id, polozenie, warstwa: 1, liczba, srednica, odX: 0, doX });

const sprawdzenie = (a: AnalizaPozarowa, id: string) => a.sprawdzenia.find((s) => s.id === `pozar-${id}`)!;

/** Belka swobodnie podparta, zaprojektowana tak, że na zimno jest wykorzystana w 60 do 100%. */
function losowaBelka({ los, z }: ReturnType<typeof losowe>): Projekt {
  const [b, h] = [z([200, 250, 300, 400]), z([400, 500, 600])];

  const p = projekt((q) => {
    q.przekroj = los() < 0.3 ? { ksztalt: 'teowy', bw: b, h, bf: b + z([400, 900]), hf: z([100, 150]), polka: 'gora' } : { ksztalt: 'prostokat', b, h };
    q.materialy.beton = z(['C20/25', 'C25/30', 'C30/37', 'C40/50'] as const);
    q.zbrojenie = {
      ...q.zbrojenie, otulina: z([20, 25, 30, 35]),
      prety: [prety('d', 'dol', z([2, 3, 4, 5]), z([12, 16, 20, 25])), prety('g', 'gora', 2, 12)],
      strzemiona: [{ id: 's', odX: 0, doX: 6, srednica: z([6, 8, 10]), ramiona: 2, rozstaw: z([100, 150, 200]) }],
    };

    if (los() < 0.3) q.zbrojenie.prety.push({ ...prety('d2', 'dol', 2, 16), warstwa: 2 });
    q.ciezarWlasny = false;
  });

  const zmienne = z(['A', 'C', 'E', 'snieg'] as const);
  p.obciazenia = [rownomierne(10), rownomierne(8, zmienne)];
  const mnoznik = (0.6 + 0.4 * los()) / naZimno(p).wytezenie;
  p.obciazenia = [rownomierne(10 * mnoznik), rownomierne(8 * mnoznik, zmienne)];

  return p;
}

// --- Obciążenie ---

describe('obciążenie w pożarze', () => {
  it('stałe w całości, wiodące zmienne z ψ1, towarzyszące z ψ2, bez drugiego zdarzenia wyjątkowego', () => {
    const p = projekt((q) => {
      q.ciezarWlasny = false;
      q.obciazenia = [rownomierne(10), rownomierne(8, 'A'), rownomierne(20, 'snieg'), rownomierne(50, 'wyjatkowe')];
    });

    const { model, zimna } = naZimno(p);
    const o = obwiedniaPozaru(model, zimna.przypadki);
    const srodek = model.x.indexOf(3);
    // Mieszkanie: ψ1 = 0,5, ψ2 = 0,3. Śnieg: ψ1 = 0,2, ψ2 = 0. Większe z 10 + 0,5·8 + 0·20 i 10 + 0,2·20 + 0,3·8.
    expect(o.Mmax[srodek]).toBeCloseTo((Math.max(14, 16.4) * 36) / 8, 6);
    expect(o.Mmin[srodek]).toBeCloseTo((10 * 36) / 8, 6);
  });
});

// --- Chwila zero ---

describe('w chwili 0 nośność jest taka jak bez pożaru, przy γ = 1', () => {
  it('zginanie: 200 losowych przekrojów, do 2%, a przezbrojone do 3%', () => {
    const l = losowe(1992);

    for (let i = 0; i < 200; i++) {
      const model = zbudujModel(losowaBelka(l));
      const zwykly = { ...model, projekt: { ...model.projekt, parametry: { ...model.projekt.parametry, gammaC: 1, gammaS: 1 } } };
      // Metoda komórkowa nie dolicza prętów ściskanych, więc porównujemy przekroje bez nich.
      const sekcja = { ...model.sekcje[0]!, prety: model.sekcje[0]!.prety.filter((q) => q.y < model.geometria.h / 2) };
      const zimny = nosnoscZginania(zwykly, sekcja, 'dol');
      const goracy = zginanieWOgniu(przekrojWOgniu(model, POZAR_PO_WLACZENIU), sekcja.prety, 'dol', 0);
      expect.soft(Math.abs(goracy.MRd / zimny.MRd - 1), `belka ${i}`).toBeLessThan(zimny.postac === 'przezbrojony' ? 0.03 : 0.02);
    }
  });

  it('ścinanie i skręcanie: dokładnie', () => {
    for (const { id, projekt: p } of PIONOWE) {
      const model = zbudujModel(p);
      const o = przekrojWOgniu(model, POZAR_PO_WLACZENIU);
      const zwykly = { ...model, projekt: { ...model.projekt, parametry: { ...model.projekt.parametry, gammaC: 1, gammaS: 1, cotTheta: 1.5 } } };

      for (const sekcja of model.sekcje) {
        const strona = sekcja.prety.some((q) => q.y < model.geometria.h / 2) ? 'dol' : 'gora';
        const punkt = punktStrzemienia(o, sekcja, strona);
        const r = przekrojeZredukowane(o)[0]!;
        const v = nosnoscScinania(zwykly, sekcja, { VEd: 0, MEd: strona === 'dol' ? 1 : -1, TEd: 0 });
        const vfi = nosnoscScinaniaWOgniu(o, sekcja, strona, 0, r, punkt, { cotTheta: 1.5, zakotwione: 1 });

        for (const nazwa of ['VRdc', 'VRds', 'VRdmax', 'VRd'] as const) expect.soft(vfi[nazwa], `${id} ${nazwa}`).toBeCloseTo(v[nazwa], 6);
        const t = nosnoscSkrecania(zwykly, sekcja, 1.5);
        const tfi = nosnoscSkrecaniaWOgniu(o, sekcja, 0, r, punkt, 1.5);

        for (const nazwa of ['TRdc', 'TRdmax', 'TRdsStrzemiona', 'TRdsPodluzne'] as const) expect.soft(tfi[nazwa], `${id} ${nazwa}`).toBeCloseTo(t[nazwa], 6);
      }
    }
  });
});

// --- W czasie ---

describe('w miarę pożaru', () => {
  const l = losowe(20261230);
  const belki = Array.from({ length: 200 }, () => losowaBelka(l));

  it('nośność nigdy nie rośnie', () => {
    for (const p of [...belki.slice(0, 60), ...PIONOWE.map((q) => q.projekt)]) {
      for (const w of Object.values(pozar(p).przebieg)) {
        w?.mnoznik.forEach((m, k) => { if (k > 0) expect(m).toBeLessThanOrEqual(w.mnoznik[k - 1]! * (1 + 1e-9)); });
      }
    }
  });

  it('grubsza otulina nigdy nie skraca czasu: 200 losowych belek z prętami rozciąganymi od strony ognia', () => {
    const r = losowe(77);
    let dluzej = 0;

    for (const [i, p] of belki.entries()) {
      const grubsza = structuredClone(p);
      grubsza.zbrojenie.otulina += r.z([5, 10, 15]);
      const [przed, po] = [pozar(p).czas, pozar(grubsza).czas];
      expect.soft(po, `belka ${i}, ${przed} min`).toBeGreaterThanOrEqual(przed);

      if (po > przed + 1) dluzej++;
    }

    // Własność nie jest pusta: w zwykłej belce otulina naprawdę wydłuża czas.
    expect(dluzej).toBeGreaterThan(150);
  });

  it('ogień z czterech stron nie daje dłuższego czasu, a osłona go wydłuża', () => {
    for (const { id, projekt: p } of PIONOWE) {
      const trzy = pozar(p);
      expect.soft(pozar(p, { strony: 'cztery' }).czas, id).toBeLessThanOrEqual(trzy.czas + 1e-9);

      if (trzy.czas < 200) expect.soft(pozar(p, { oslona: 20 }).czas, id).toBeGreaterThan(trzy.czas + 10);
    }
  });

  it('nad grubą dolną półką strzemiona liczą się w gorącym środniku, a nie w chłodnej półce', () => {
    const p = projekt((q) => { q.przekroj = { ksztalt: 'teowy', bw: 160, h: 600, bf: 600, hf: 220, polka: 'dol' }; });
    const a = pozar(p);
    const { ramiona } = a.strzemiona[0]!;
    const wSrodniku = przebiegTemperatury(a.pole, ramiona[0]!.z, 410);
    expect(Math.abs(ramiona[0]!.T[12]! - wSrodniku[12]!)).toBeLessThan(5);
    expect(przebiegTemperatury(a.pole, ramiona[0]!.z, 110)[12]!).toBeLessThan(wSrodniku[12]! - 100);
  });

  it('stal walcowana na zimno słabnie szybciej', () => {
    expect(pozar(nowyProjekt(), { stalNaZimno: true }).przebieg.zginanie.czas).toBeLessThan(pozar(nowyProjekt()).przebieg.zginanie.czas);
    const b500a = projekt((p) => { p.materialy.stalPodluzna = 'B500A'; });
    expect(pozar(b500a).przebieg.zginanie.czas).toBe(pozar(b500a, { stalNaZimno: true }).przebieg.zginanie.czas);
  });
});

// --- Belki ciągłe i utwierdzone ---

describe('przejście momentów na podpory', () => {
  const q = 40;

  /** Belka o stałym zbrojeniu na podporach w podanych miejscach. */
  const stala = (podpory: number[], obrot: 'wolny' | 'zablokowany', zmien: (p: Projekt) => void = () => {}) => projekt((p) => {
    const L = podpory.at(-1)!;
    p.belka = { dlugosc: L, podpory: przegubowe(podpory, { szerokosc: 0 }, (i) => `P${i}`).map((s) => ({ ...s, wiezy: { ...s.wiezy, obrot } })) };
    p.ciezarWlasny = false;
    p.obciazenia = [rownomierne(q, 'G', L)];
    p.zbrojenie = { ...p.zbrojenie, otulina: 30, prety: [prety('d', 'dol', 3, 16, L), prety('g', 'gora', 4, 16, L)], strzemiona: [{ id: 's', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 100 }] };
    zmien(p);
  });

  const nosnosci = (p: Projekt, klatka: number) => {
    const model = zbudujModel(p);
    const o = przekrojWOgniu(model, POZAR_PO_WLACZENIU);

    return (['dol', 'gora'] as const).map((s) => zginanieWOgniu(o, model.sekcje[0]!.prety, s, klatka).MRd) as [number, number];
  };

  it('belka obustronnie utwierdzona: q·L²/8 = M_dół + M_góra', () => {
    const p = stala([0, 6], 'zablokowany');
    const { mnoznik } = pozar(p).przebieg.zginanie;

    for (const klatka of [0, 12, 24, 40]) {
      const [dol, gora] = nosnosci(p, klatka);
      expect(mnoznik[klatka]!).toBeCloseTo((8 * (dol + gora)) / (q * 36), 6);
    }
  });

  it('dwa równe przęsła: przegub w przęśle tam, gdzie równowaga jest najtrudniejsza', () => {
    const p = stala([0, 6, 12], 'wolny');
    const { mnoznik } = pozar(p).przebieg.zginanie;

    for (const klatka of [0, 12, 24, 40]) {
      const [dol, gora] = nosnosci(p, klatka);
      // Równowaga części od skrajnej podpory do przegubu w x: M_dół + M_góra·x/L = q·x·(L - x)/2.
      const najmniejszy = Math.min(...Array.from({ length: 5999 }, (_, i) => (i + 1) / 1000).map((x) => (2 * (dol + (gora * x) / 6)) / (q * x * (6 - x))));
      expect(mnoznik[klatka]! / najmniejszy).toBeCloseTo(1, 3);
    }
  });

  it('osiadanie podpory nie zmienia czasu, bo przeguby je wyrównują', () => {
    const bez = pozar(stala([0, 6, 12], 'wolny')).przebieg.zginanie.czas;
    const z = pozar(stala([0, 6, 12], 'wolny', (p) => { p.belka.podpory[1]!.osiadanie = 15; })).przebieg.zginanie.czas;
    expect(z).toBeCloseTo(bez, 6);
  });

  it('górne pręty nad podporą wydłużają czas, a krótsze pomagają mniej', () => {
    const lzejsza = (zmien: (p: Projekt) => void) => pozar(stala([0, 6, 12], 'wolny', (p) => { p.obciazenia = [rownomierne(20, 'G', 12)]; zmien(p); })).przebieg.zginanie;
    const dlugie = lzejsza(() => {});
    const krotkie = lzejsza((p) => { Object.assign(p.zbrojenie.prety[1]!, { odX: 5, doX: 7 }); });
    const bez = lzejsza((p) => { p.zbrojenie.prety.pop(); });
    expect(dlugie.czas).toBeGreaterThan(krotkie.czas + 5);
    expect(krotkie.czas).toBeGreaterThan(bez.czas + 5);
    expect(dlugie.przeguby.map((g) => g.strona).sort()).toEqual(['dol', 'gora']);
  });

  it('wspornik trzyma się na chłodnych górnych prętach: M_góra/(q·L²/2)', () => {
    const p = stala([0, 3], 'wolny', (r) => { r.belka.podpory = [utwierdzona(r.belka.podpory[0]!)]; });
    const w = pozar(p).przebieg.zginanie;
    expect(w.x).toBe(0);
    expect(w.mnoznik[24]!).toBeCloseTo(nosnosci(p, 24)[1] / ((q * 9) / 2), 6);
  });
});

// --- Wynik dla użytkownika ---

describe('wynik', () => {
  it('nowa belka: zginanie wystarcza na 154 minuty, a strzemiona w x = 1,5 m na 129 (niezależny skrypt)', () => {
    const a = pozar(nowyProjekt());
    expect(Math.abs(a.przebieg.zginanie.czas - 154)).toBeLessThan(2);
    expect(Math.abs(a.przebieg.scinanie.czas - 129)).toBeLessThan(2);
    expect(a).toMatchObject({ przyczyna: 'scinanie', x: 1.5, spelnia: null, sprawdzenia: [] });
    expect(a.zdanie).toBe('W pożarze nośność wystarcza na około 125 minut, licząc uproszczoną metodą normy.');
  });

  it('wykres przecina skutek obciążenia dokładnie w podanym czasie', () => {
    for (const { projekt: p } of PIONOWE) {
      for (const w of Object.values(pozar(p).przebieg)) {
        if (!w || w.czas >= 240) continue;
        const k = Math.floor(w.czas / 5);
        const wTejChwili = w.nosnosc[k]! + ((w.czas - 5 * k) / 5) * (w.nosnosc[k + 1]! - w.nosnosc[k]!);
        expect(wTejChwili / w.skutek).toBeCloseTo(1, 9);
      }
    }
  });

  it('temperatura i reszta wytrzymałości każdego pręta i ramienia strzemienia w 49 klatkach', () => {
    const p = PIONOWE.find((q) => q.id === 'B5')!.projekt;
    const a = pozar(p);
    expect(a.prety.map((g) => g.length)).toEqual(p.zbrojenie.prety.map((g) => g.liczba));
    expect(a.strzemiona.map((s) => s!.ramiona.length)).toEqual(p.zbrojenie.strzemiona.map((s) => s.ramiona));

    for (const s of [...a.prety.flat(), ...a.strzemiona.flatMap((q) => q!.ramiona)]) {
      expect(s.T).toHaveLength(49);
      expect(s.T[48]).toBeGreaterThan(s.T[0]!);
      expect(s.reszta[0]).toBe(1);
      expect(s.reszta[48]).toBeLessThanOrEqual(1);
    }
  });

  it('wystarczy jedna z dwóch dróg, a druga nie świeci wtedy na czerwono', () => {
    const obliczenie = pozar(nowyProjekt(), { wymagana: 120 });
    expect(obliczenie.spelnia).toBe(true);
    expect(sprawdzenie(obliczenie, 'tablica').status).toBe('nieDotyczy');
    // Stara belka: tablica daje R 60, a strzemiona fi 6 ze stali St0S liczą się tylko do ok. 35 minut.
    const tablica = pozar(PIONOWE.find((q) => q.id === 'B8')!.projekt, { wymagana: 60 });
    expect(tablica.spelnia).toBe(true);
    expect(tablica.czas).toBeLessThan(60);
    expect(sprawdzenie(tablica, 'tablica').status).toBe('spelnione');
    expect(sprawdzenie(tablica, 'scinanie').status).toBe('nieDotyczy');
    expect(tablica.uwagi.some((u) => u.poziom === 'ostrzezenie' && u.pole === 'pozar')).toBe(true);
    expect(pozar(nowyProjekt(), { wymagana: 180 }).spelnia).toBe(false);
  });

  it('każde sprawdzenie ma grupę nosnosc, czas w minutach i sens przy każdej klasie R', () => {
    for (const { id, projekt: p } of PIONOWE) {
      for (const wymagana of [15, 30, 60, 90, 120, 180, 240] as const) {
        const a = pozar(p, { wymagana });

        for (const s of a.sprawdzenia) {
          expect(s).toMatchObject({ grupa: 'nosnosc', jednostka: 'min', warunek: 'min' });
          expect(s.id).toMatch(/^pozar-/);
          expect(s.opis.length, `${id} ${s.id}`).toBeGreaterThan(10);

          if (s.status === 'przekroczone') expect(s.wytezenie).toBeGreaterThan(1);
        }

        expect(a.spelnia).toBe(a.sprawdzenia.every((s) => s.status !== 'przekroczone'));
      }
    }
  });

  it('wspornika tablice nie obejmują i program mówi dlaczego', () => {
    const { tablica } = pozar(PIONOWE.find((q) => q.id === 'B4')!.projekt);
    expect(tablica).toMatchObject({ stosuje: false, powod: expect.stringContaining('wspornik') });
  });
});

describe('belki skrajne', () => {
  const POWODY: [string, (p: Projekt) => void][] = [
    ['bez prętów', (p) => { p.zbrojenie.prety = []; }],
    ['bez strzemion', (p) => { p.zbrojenie.strzemiona = []; }],
    ['bez obciążeń', (p) => { p.obciazenia = []; p.ciezarWlasny = false; }],
    ['środnik 60 mm', (p) => { p.przekroj = { ksztalt: 'teowy', bw: 60, h: 400, bf: 600, hf: 60, polka: 'gora' }; }],
    ['otulina większa od połowy belki', (p) => { p.zbrojenie.otulina = 200; }],
    ['za duże obciążenie', (p) => { p.obciazenia = [rownomierne(500)]; }],
    ['sam moment skręcający', (p) => { p.obciazenia = [{ id: 't', nazwa: 't', dzialanie: 'G', rodzaj: 'skrecajacy', x: 3, T: 10 }]; }],
    ['jedna podpora', (p) => { p.belka.podpory = [utwierdzona({ ...p.belka.podpory[0]!, x: 2 })]; }],
    ['wsporniki po obu stronach', (p) => { p.belka.podpory[0]!.x = 1.5; p.belka.podpory[1]!.x = 4.5; }],
    ['beton C90', (p) => { p.materialy.beton = 'C90/105'; p.srodowisko.ekspozycja = 'XD3'; }],
  ];

  it.each(POWODY)('%s: wynik jest liczbą i zdaniem, bez NaN', (_, zmien) => {
    for (const strony of ['trzy', 'cztery'] as const) {
      const a = pozar(projekt(zmien), { wymagana: 60, strony });
      expect(a.czas).toBeGreaterThanOrEqual(0);
      expect(a.czas).toBeLessThanOrEqual(240);
      expect(a.zdanie).not.toMatch(/NaN|Infinity|undefined/);

      for (const s of a.sprawdzenia) {
        expect(s.opis, s.id).not.toMatch(/NaN|Infinity|undefined/);
        expect(Number.isNaN(s.wytezenie), s.id).toBe(false);
      }

      for (const w of Object.values(a.przebieg)) expect(w?.nosnosc.some(Number.isNaN) ?? false).toBe(false);
    }
  });
});

describe('rady', () => {
  it('otulina i liczba prętów z rady wystarczają', () => {
    const slaba = projekt((p) => {
      p.zbrojenie = { ...p.zbrojenie, otulina: 20, prety: [prety('d', 'dol', 3, 20), prety('g', 'gora', 2, 12)], strzemiona: [{ id: 's', odX: 0, doX: 6, srednica: 10, ramiona: 2, rozstaw: 80 }] };
      p.obciazenia = [rownomierne(16), rownomierne(10, 'E')];
    });

    const { status, opis } = sprawdzenie(pozar(slaba, { wymagana: 90 }), 'zginanie');
    expect(status).toBe('przekroczone');
    const otulina = Number(/otulinę z 20 do (\d+) mm/.exec(opis)![1]);
    const dodaj = Number(/około (\d+) prę/.exec(opis)![1]);

    const poprawiona = (zmien: (p: Projekt) => void) => {
      const p = structuredClone(slaba);
      zmien(p);

      return sprawdzenie(pozar(p, { wymagana: 90 }), 'zginanie').status;
    };

    expect(poprawiona((p) => { p.zbrojenie.otulina = otulina; })).not.toBe('przekroczone');
    expect(poprawiona((p) => { p.zbrojenie.otulina = otulina - 5; })).toBe('przekroczone');
    expect(poprawiona((p) => { p.zbrojenie.prety[0]!.liczba += dodaj; })).not.toBe('przekroczone');
  });

  it('rozstaw strzemion z rady wystarcza', () => {
    const { status, opis } = sprawdzenie(pozar(nowyProjekt(), { wymagana: 180 }), 'scinanie');
    expect(status).toBe('przekroczone');

    const gestsza = projekt((p) => {
      for (const grupa of opis.matchAll(/do (\d+) mm ((?:od [\d,]+ do [\d,]+ m(?: i )?)+)/g)) {
        for (const od of grupa[2]!.matchAll(/od ([\d,]+)/g)) p.zbrojenie.strzemiona.find((s) => s.odX === Number(od[1]!.replace(',', '.')))!.rozstaw = Number(grupa[1]);
      }
    });

    expect(gestsza.zbrojenie.strzemiona).not.toEqual(nowyProjekt().zbrojenie.strzemiona);
    expect(sprawdzenie(pozar(gestsza, { wymagana: 180 }), 'scinanie').status).not.toBe('przekroczone');
  });

  it.each([['scinanie', 0], ['skrecanie', 60]] as const)('rozstaw z rady wystarcza na losowych belkach: %s', (id, mimosrod) => {
    const r = losoweLiczby(21);
    let rad = 0;

    for (let k = 0; k < 60; k++) {
      const p = projekt((q) => {
        q.przekroj = { ksztalt: 'prostokat', b: r.z([250, 300, 350]), h: 500 };
        q.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: q.belka.dlugosc, srednica: r.z([8, 10]), ramiona: 2, rozstaw: r.z([150, 200, 250, 300]) }];

        for (const g of q.zbrojenie.prety) g.liczba = 6;
        q.obciazenia = [liniowe('g', 'G', r.miedzy(10, 45), 0, q.belka.dlugosc)].map((o) => ({ ...o, mimosrod }) as typeof o);
      });

      const wymagana = r.z([90, 120, 180] as const);
      const { status, opis } = sprawdzenie(pozar(p, { wymagana }), id);
      const co = /do (?:najwyżej )?(\d+) mm/.exec(opis)?.[1];

      if (status !== 'przekroczone' || !opis.includes('Zagęść je') || !co) continue;
      rad++;
      p.zbrojenie.strzemiona[0]!.rozstaw = Number(co);
      const po = pozar(p, { wymagana }).sprawdzenia.find((s) => s.id === `pozar-${id}`)!;

      if (id === 'skrecanie' && !po.opis.includes('trzemion')) continue;
      expect(po.status, `belka ${k}: ${opis} Potem: ${po.opis}`).not.toBe('przekroczone');
    }

    expect(rad).toBeGreaterThan(3);
  });

  it('otulina z rady tablicy wystarcza', () => {
    const { opis } = sprawdzenie(pozar(nowyProjekt(), { wymagana: 180 }), 'tablica');
    const otulina = Number(/z 25 do (\d+) mm/.exec(opis)![1]);
    const { tablica } = pozar(projekt((p) => { p.zbrojenie.otulina = otulina; }));
    expect(tablica.stosuje && tablica.klasa).toBeGreaterThanOrEqual(180);
  });
});

describe('odpryskiwanie i założenia', () => {
  const wKlasie = (ekspozycja: Projekt['srodowisko']['ekspozycja'], beton: Projekt['materialy']['beton'] = 'C30/37') =>
    pozar(projekt((p) => { p.srodowisko.ekspozycja = ekspozycja; p.materialy.beton = beton; }));

  it('w suchym wnętrzu nic, w wilgoci belka liczona także bez pręta narożnego', () => {
    expect(wKlasie('XC1').przebieg.odpryskiwanie).toBeNull();
    const mokra = wKlasie('XC3');
    expect(mokra.przebieg.odpryskiwanie!.czas).toBeLessThan(mokra.przebieg.zginanie.czas);
  });

  it('beton C70 i mocniejszy dostaje radę o włóknach', () => {
    const ostrzega = (a: AnalizaPozarowa) => a.uwagi.some((u) => u.tresc.includes('włókien'));
    expect(ostrzega(wKlasie('XC1', 'C70/85'))).toBe(true);
    expect(ostrzega(wKlasie('XC1', 'C60/75'))).toBe(false);
  });

  it('założenia z braku załącznika krajowego trafiają do uwag, żeby notka je wydrukowała', () => {
    const tresci = pozar(nowyProjekt()).uwagi.map((u) => u.tresc).join(' ');

    for (const slowo of ['dolnej krzywej', 'ψ1', 'WA', '3% masy', 'nie wyniku próby w piecu']) expect(tresci).toContain(slowo);
  });
});

describe('ślad obliczeń', () => {
  it('ostatnie kroki dają to samo wykorzystanie i ten sam czas co wykres', () => {
    for (const { id, projekt: p } of PIONOWE) {
      const { model, zimna } = naZimno(p);
      const ustawienia = { ...POZAR_PO_WLACZENIU, wymagana: 90 } as const;
      const { przebieg } = analizaPozarowa(model, zimna, ustawienia);

      for (const postac of ['zginanie', 'scinanie', 'skrecanie', 'odpryskiwanie'] as const) {
        const slad = sladPozaru(model, zimna, ustawienia, `pozar-${postac}`);
        const w = przebieg[postac];

        if (!w) {
          expect(slad).toEqual([]);
          continue;
        }

        expect.soft(slad.at(-1)!.wynik, `${id} ${postac}`).toBe(w.czas);
        expect.soft(slad.at(-2)!.wynik * w.mnoznik[18]!, `${id} ${postac}`).toBeCloseTo(1, 9);
      }

      for (const k of sladPozaru(model, zimna, ustawienia, 'pozar-tablica')) expect(Number.isFinite(k.wynik)).toBe(true);
    }
  });
});

describe('ustawienia', () => {
  it('domyślnie pożar jest wyłączony, a po włączeniu ustawienia są poprawne', () => {
    expect(zPozar.parse(undefined)).toBeUndefined();
    expect(zPozar.parse(POZAR_PO_WLACZENIU)).toEqual(POZAR_PO_WLACZENIU);
    expect(zPozar.safeParse({ ...POZAR_PO_WLACZENIU, wymagana: 45 }).success).toBe(false);
    expect(zPozar.safeParse({ ...POZAR_PO_WLACZENIU, wilgotnosc: 4 }).success).toBe(false);
  });
});

describe('wydajność', () => {
  mierz('po zmianie obciążenia nośność w czasie liczy się w 5 ms', { retry: 2 }, () => {
    const p = nowyProjekt();
    pozar(p);

    const czasy = Array.from({ length: 30 }, (_, i) => {
      p.obciazenia = [rownomierne(12 + i / 10), rownomierne(10, 'A')];
      const { model, zimna } = naZimno(p);
      const t0 = performance.now();
      analizaPozarowa(model, zimna, { ...POZAR_PO_WLACZENIU, wymagana: 60 });

      return performance.now() - t0;
    });

    expect(Math.min(...czasy)).toBeLessThan(limitCzasu(5));
  });
});
