import { afterEach, describe, expect, it } from 'vitest';
import { ramaWKombinacjach, ruchWezla, ugieciePrzesla, zakresRuchuWezla, type PrzypadekUkladu, type Uklad } from '@strzemie/uklady';
import { losowe } from '../../../pakiety/silnik/testy/pomoc.ts';
import { EI, p, PRZEGUB, stoi, uklad, w, WALEK } from '../../../pakiety/uklady/testy/pomoc.ts';
import { losowyUklad } from '../../../pakiety/uklady/testy/losowy-uklad.ts';
import { KIERUNKI_KAMERY, PIERWSZA, rzut } from '../src/kamera/rzut.ts';
import { dodajSile, miedzy, zmienObciazenie } from '@strzemie/edycja/uklad';
import { dodajSchemat, powielSchemat, relacje, schematy, zObwiednia } from '@strzemie/edycja/schematy';
import { kadruj, rozmiesc, type Podpis } from '../src/uklad/rozmieszczenie.ts';
import { naKtorySchemat, odNowa, ustaw } from '../src/uklad/stan.ts';
import { dodajOsiadanie, jestSchematemOsiadan, trzymaneRuchy, type Dodane, type Osiadanie } from '@strzemie/edycja/osiadanie';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { slowemWartosc } from '../src/uklad/slowem.ts';
import { dodajTemperature, naTenSchemat, ogrzejWszystkie, poStronach, slowemTemperatura, type Temperatura } from '@strzemie/edycja/wymuszenia';
import { jestObliczona, naRysunku, wynikRamy } from '../src/uklad/wynik.ts';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';

afterEach(() => odNowa());

const zaczatki = Object.keys(ZACZATKI) as IdZaczatku[];

const ALFA = 1e-5;

const H_M = 0.5;

const CIEPLY = { alfaT: ALFA, h: 1000 * H_M };

const temperatury = (u: Uklad): Temperatura[] => u.obciazenia.filter((o) => o.rodzaj === 'temperatura');

const ustawiona = ({ u, id }: Dodane, zmiana: Partial<Temperatura>): Uklad => zmienObciazenie(u, id, (o) => (o.rodzaj === 'temperatura' ? { ...o, ...zmiana } : o));

describe('temperatura pręta: wzory zamknięte', () => {
  const [L, H, T] = [6, 4, 30];

  it('belka swobodnie podparta, góra cieplejsza o Δt: ugięcie αΔt·L²/8h w górę i żadnej siły', () => {
    const belka = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', L, 0, WALEK)], prety: [p('AB', 'A', 'B')], typy: [CIEPLY] });
    const u = ustawiona(dodajTemperature(belka, ['AB']), { rownomierna: 0, roznica: T });
    const { wynik, stan, skrajne } = stoi(u);
    const { mm, xM, kierunek } = ugieciePrzesla(wynik, stan, 'AB');

    expect(mm).toBeCloseTo((1000 * ALFA * T * L ** 2) / (8 * H_M), 6);
    expect(xM).toBeCloseTo(L / 2, 6);
    expect(kierunek[1]).toBeCloseTo(1, 9);
    expect(skrajne('AB', 'M').max.wartosc).toBeCloseTo(0, 9);
  });

  it('rama dwuprzegubowa z ogrzanym ryglem: rozpór 3EI·αt·L / (h²·(2h + 3L))', () => {
    const rama = uklad({
      wezly: [w('A', 0, 0, PRZEGUB), w('B', 0, H), w('C', L, H), w('D', L, 0, PRZEGUB)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('DC', 'D', 'C')], typy: [CIEPLY],
    });

    const u = ustawiona(dodajTemperature(rama, ['BC']), { rownomierna: T });
    const rozpor = (3 * EI * ALFA * T * L) / (H ** 2 * (2 * H + 3 * L));

    expect(stoi(u).reakcja('A', 'x')).toBeCloseTo(rozpor, 6);
    expect(stoi(u).od('BC', 'M')).toBeCloseTo(-rozpor * H, 6);
  });
});

describe('temperatura na ekranie ramy', () => {
  it.each(zaczatki)('%s: ogrzana na każdym pręcie dalej stoi, a obciążenie ma swój schemat', (id) => {
    const u = zbudujZaczatek(id);

    for (const { id: pret } of u.prety) {
      const { u: ogrzany, id: nowe } = dodajTemperature(u, [pret]);
      const [t] = temperatury(ogrzany);

      expect(wynikRamy(ogrzany).stan, pret).toBe('gotowe');
      expect(t).toMatchObject({ id: nowe, prety: [pret] });
      expect(ogrzany.przypadki.find((q) => q.id === t!.przypadek)).toMatchObject({ dzialanie: 'temperatura' });
      expect(ogrzany.ruchy).toEqual(u.ruchy);
    }
  });

  it('ruszt z cieplejszą górą się ugina, choć w swojej płaszczyźnie nic go nie trzyma', () => {
    const u = zbudujZaczatek('ruszt');
    const bezSil = { ...u, obciazenia: [], przypadki: u.przypadki.filter((q) => !q.ciezarWlasny) };
    const wynik = wynikRamy(ogrzejWszystkie(bezSil, '').u);

    expect(jestObliczona(wynik) && wynik.ruch).toBeGreaterThan(0.01);
  });

  it('pręt ma w schemacie jedną temperaturę, po dowolnej kolejności dodawania i poprawiania', () => {
    for (let ziarno = 1; ziarno <= 40; ziarno++) {
      const r = losowe(ziarno);
      let u = zbudujZaczatek('pietra');
      const oczekiwane = new Map<string, number>();

      for (let krok = 0; krok < 8; krok++) {
        const [pierwszy, ...dalsze] = u.prety.map((q) => q.id).filter(() => r.miedzy(0, 1) < 0.4);

        if (pierwszy === undefined) continue;
        const stopni = Math.round(r.miedzy(-30, 30));
        u = ustawiona(dodajTemperature(u, [pierwszy, ...dalsze]), { rownomierna: stopni });

        for (const id of [pierwszy, ...dalsze]) oczekiwane.set(id, stopni);
      }

      const jest = temperatury(u).flatMap((o) => o.prety.map((id) => [id, o.rownomierna] as const));

      expect(jest.length, `ziarno ${ziarno}`).toBe(oczekiwane.size);
      expect(new Map(jest)).toEqual(oczekiwane);
      expect(new Set(temperatury(u).map((o) => o.przypadek)).size).toBeLessThanOrEqual(1);
    }
  });

  it('jeden pręt wyjęty z ogrzanej całości zaczyna od jej temperatury', () => {
    const calosc = ustawiona(ogrzejWszystkie(zbudujZaczatek('rama'), ''), { rownomierna: -15, roznica: 10 });
    const { u, id } = dodajTemperature(calosc, ['CD']);

    expect(temperatury(u).map((o) => [o.prety, o.rownomierna, o.roznica])).toEqual([[u.prety.map((q) => q.id).filter((q) => q !== 'CD'), -15, 10], [['CD'], -15, 10]]);
    expect(dodajTemperature(u, ['CD'])).toEqual({ u, id });
  });
});

describe('dwa schematy temperatury', () => {
  const PSI = { uzytkowe: 0.7, temperatura: 0.6 };
  const rama = zObwiednia(zbudujZaczatek('rama', { ...ZACZATKI.rama.start, snieg: 0, wiatr: 0 }));
  const upal = ustawiona(ogrzejWszystkie(rama, ''), { rownomierna: 30 });
  const idUpalu = temperatury(upal)[0]!.przypadek;
  const powielone = powielSchemat(upal, idUpalu);
  const drugie = temperatury(powielone.u).find((o) => o.przypadek === powielone.id)!;
  const obie = zmienObciazenie(powielone.u, drugie.id, (o) => ({ ...o, rownomierna: 20 }) as Temperatura);
  const zSila = dodajSile(obie, { pret: 'CD', t: 0.3 }, 40, 'dol').u;

  it('mają osobne schematy, które się wykluczają', () => {
    expect(schematy(zSila).filter((s) => s.p.dzialanie === 'temperatura').map((s) => [s.symbol, s.p.grupa])).toEqual([['TEMP1', 'temperatura'], ['TEMP2', 'temperatura']]);
    expect(schematy(dodajSchemat(rama, 'temperatura').u).at(-1)!.p.grupa).toBe('temperatura');
  });

  it('przesuw węzła z kombinacji jest taki jak z kombinacji wypisanych ręką, a obie temperatury nigdy nie działają naraz', () => {
    const r = ramaWKombinacjach(zSila);
    const w0 = wynikRamy(zSila);

    if (!r.ok || !jestObliczona(w0)) throw new Error('Rama się nie policzyła.');

    const nr = w0.policzony.model.numerWezla.get('D')!;
    const ruch = (jaki: (q: PrzypadekUkladu) => boolean) => zSila.przypadki.reduce((s, q, i) => s + (jaki(q) ? ruchWezla(w0.policzony.stany[i]!, nr).przesuniecie[0] : 0), 0);
    const [stale, uzytkowe] = [ruch((q) => q.dzialanie === 'G'), ruch((q) => q.dzialanie === 'A')];

    const kombinacje = [0, ruch((q) => q.id === idUpalu), ruch((q) => q.id === powielone.id)].flatMap((t) => [stale + t, stale + t + PSI.uzytkowe * uzytkowe, stale + uzytkowe + PSI.temperatura * t]);
    const { min, max } = zakresRuchuWezla(r, 'charakterystyczna', 'D', 'x');

    expect(max).toBeCloseTo(Math.max(...kombinacje), 6);
    expect(min).toBeCloseTo(Math.min(...kombinacje), 6);
    expect(max - min).toBeGreaterThan(0.5);
  });

  it('siła dodana przy oglądanej temperaturze nie trafia na jej schemat', () => {
    ustaw({ pokaz: { schemat: idUpalu } });
    const cel = naKtorySchemat(obie);
    const { u, id } = dodajSile(obie, { pret: 'CD', t: 0.5 }, 10, 'dol', cel);
    const sila = u.obciazenia.find((o) => o.id === id)!;

    expect(u.przypadki.find((q) => q.id === sila.przypadek)!.dzialanie).not.toBe('temperatura');

    for (const o of u.obciazenia) for (const q of u.przypadki) if (naTenSchemat(u, o, q)) expect(q.dzialanie === 'temperatura').toBe(o.rodzaj === 'temperatura');
  });
});

const [POLE_PALCA, WYSOKOSC_LITER] = [6, 10];

const litery = ({ pole, y, tekst }: Podpis) => ({ tekst, x0: pole.x0 + POLE_PALCA, x1: pole.x1 - POLE_PALCA, y0: y - WYSOKOSC_LITER, y1: y });

describe('temperatura na rysunku', () => {
  const kierunki = { 'w prawo': [6, 0], 'w lewo': [-6, 0], 'w górę': [0, 6], 'w dół': [0, -6], 'na ukos': [5, 3], 'na ukos w lewo': [-5, 3] } as const;

  it.each(Object.entries(kierunki))('pręt narysowany %s wygina się w stronę cieplejszej liczby', (_, [x, y]) => {
    const pusty = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', x, y, PRZEGUB)], prety: [p('AB', 'A', 'B')], typy: [CIEPLY] });
    const u = ustawiona(dodajTemperature(pusty, ['AB']), { rownomierna: 0, roznica: 40 });
    const { wynik, stan } = stoi(u);
    const { kierunek } = ugieciePrzesla(wynik, stan, 'AB');
    const { podpisy } = rozmiesc(u, PIERWSZA, false);
    const [cieply, zimny] = ['+20\u202f°C', '\u221220\u202f°C'].map((t) => podpisy.find((q) => q.tekst === t)!);
    const srodek = ({ pole }: NonNullable<typeof cieply>) => [(pole.x0 + pole.x1) / 2, (pole.y0 + pole.y1) / 2] as const;
    const [cx, cy] = srodek(cieply!);
    const [zx, zy] = srodek(zimny!);

    expect((cx - zx) * kierunek[0] - (cy - zy) * kierunek[1]).toBeGreaterThan(10);

    const [sx, sy] = rzut(PIERWSZA)(miedzy({ x: 0, y: 0, z: 0 }, { x, y, z: 0 }, 0.25));

    expect(Math.hypot((cx + zx) / 2 - sx, (cy + zy) / 2 - sy)).toBeLessThan(30);
  });

  it.each(zaczatki.filter((id) => !ZACZATKI[id].zUkosa))('%s na wąskim rysunku: liczba temperatury nie leży na żadnej innej liczbie', (id) => {
    const calosc = ustawiona(ogrzejWszystkie(zbudujZaczatek(id), ''), { roznica: 30, rownomierna: 10 });
    const u = calosc.obwiednia ? naRysunku(calosc, { schemat: temperatury(calosc)[0]!.przypadek }) : calosc;
    const { podpisy } = rozmiesc(u, kadruj(u, { szer: 390, wys: 330 }, KIERUNKI_KAMERY.bok, { waski: true, nalozone: 0, zWymiarami: true }), true);
    const widoczne = podpisy.filter((q) => !q.ukryty).map(litery);
    const cieple = widoczne.filter((q) => q.tekst.endsWith('°C'));
    const nachodza = cieple.flatMap((q) => widoczne.filter((r) => r !== q && q.x0 < r.x1 && r.x0 < q.x1 && q.y0 < r.y1 && r.y0 < q.y1).map((r) => `${q.tekst} na ${r.tekst}`));

    expect(cieple.length).toBeGreaterThan(0);
    expect(nachodza).toEqual([]);

    for (const q of u.prety) expect(new Set(podpisy.filter((r) => r.klucz.includes(`:${q.id}:`)).map((r) => r.ukryty)).size, q.id).toBe(1);
  });

  it('równe ogrzanie to jedna liczba, a nierówne dwie, po jednej na stronę', () => {
    const { u, id } = dodajTemperature(zbudujZaczatek('rama'), ['CD']);
    const t = temperatury(u)[0]!;

    expect(slowemTemperatura(t)).toBe('+20\u202f°C');
    expect(slowemTemperatura({ ...t, roznica: 15 })).toBe('+27,5\u202f°C i +12,5\u202f°C');
    expect(poStronach({ ...t, rownomierna: -10, roznica: 40 })).toEqual({ gora: 10, dol: -30 });
    expect(rozmiesc(u, PIERWSZA, false).podpisy.filter((q) => q.cel.co === 'wartosc' && q.cel.id === id)).toHaveLength(1);
  });
});

const osiadania = (u: Uklad): Osiadanie[] => u.obciazenia.filter((o) => o.rodzaj === 'osiadanie');

describe('osiadanie podpory na ekranie ramy', () => {
  it.each(zaczatki)('%s: każda podpora osiada w kierunku, w którym trzyma, i układ dalej stoi', (id) => {
    const u = zbudujZaczatek(id);

    for (const { id: wezel, podpora } of u.wezly) {
      if (!podpora) continue;
      const { u: osiadly, id: nowe } = dodajOsiadanie(u, wezel);
      const [o] = osiadania(osiadly);
      const wynik = wynikRamy(osiadly);

      expect(wynik.stan, wezel).toBe('gotowe');
      expect(jestObliczona(wynik) && wynik.uwagi.filter((q) => q.pole?.startsWith('obciazenia')), wezel).toEqual([]);
      expect(o).toMatchObject({ id: nowe, wezel });
      expect(jestSchematemOsiadan(osiadly, osiadly.przypadki.find((q) => q.id === o!.przypadek)!)).toBe(true);
      expect(osiadly.ruchy).toEqual(u.ruchy);
      expect(dodajOsiadanie(osiadly, wezel)).toEqual({ u: osiadly, id: nowe });
    }
  });

  it('osiadania dwóch podpór leżą w jednym schemacie, a siła dodana przy nim idzie gdzie indziej', () => {
    const rama = zObwiednia(zbudujZaczatek('rama'));
    const [a, b] = rama.wezly.filter((q) => q.podpora).map((q) => q.id) as [string, string];
    const { u } = dodajOsiadanie(dodajOsiadanie(rama, a).u, b);
    const [schemat, ...inne] = [...new Set(osiadania(u).map((o) => o.przypadek))] as [string, ...string[]];

    expect(inne).toEqual([]);
    ustaw({ pokaz: { schemat } });
    expect(naKtorySchemat(u)).not.toBe(schemat);
    expect(relacje(u).find((r) => r.jak === 'gdySzkodzi')?.symbole).toEqual([schematy(u).find((q) => q.p.id === schemat)!.symbol]);
    expect(relacje(u).flatMap((r) => r.symbole).toSorted()).toEqual(schematy(u).map((q) => q.symbol).toSorted());
  });

  it('podpora, która przestaje trzymać, zabiera swój ruch, a usunięta całe osiadanie', () => {
    const { u: zUtwierdzeniem, id } = dodajOsiadanie(zbudujZaczatek('rama', { ...ZACZATKI.rama.start, podstawa: 'utwierdzona' }), 'A');
    const u = zmienObciazenie(zUtwierdzeniem, id, (o) => ({ ...o, ruch: { y: -10, wokolZ: 2 } }) as Osiadanie);
    const naPrzegubie = ustawPodpore(u, new Set(['A']), { rodzaj: 'przegubowaNieprzesuwna', kat: 0, wBok: false });

    expect(osiadania(u)[0]!.ruch).toEqual({ y: -10, wokolZ: 2 });
    expect(osiadania(naPrzegubie)[0]!.ruch).toEqual({ y: -10 });
    expect(osiadania(ustawPodpore(u, new Set(['A']), null))).toEqual([]);
  });

  it.each([0, 45, 90, -90])('podpora obrócona o %d°: strzałka na rysunku pokazuje tam, dokąd węzeł naprawdę idzie', (kat) => {
    const rama = ustawPodpore(zbudujZaczatek('rama', { ...ZACZATKI.rama.start, snieg: 0, wiatr: 0 }), new Set(['A']), { rodzaj: 'przegubowaNieprzesuwna', kat, wBok: false });
    const { u } = dodajOsiadanie({ ...rama, przypadki: rama.przypadki.filter((q) => !q.ciezarWlasny) }, 'A');
    const wynik = wynikRamy(u);

    if (!jestObliczona(wynik)) throw new Error('Rama się nie policzyła.');

    const [dx, dy] = ruchWezla(wynik.teraz, wynik.policzony.model.numerWezla.get('A')!).przesuniecie;
    const [x1, y1, x2, y2] = rozmiesc(u, PIERWSZA, false).obciazenia.find((o) => o.id === osiadania(u)[0]!.id)!.cienkie[0]!;
    const dlugosc = Math.hypot(x2 - x1, y2 - y1);

    expect(Math.hypot(dx, dy)).toBeCloseTo(10, 6);
    expect([(x2 - x1) / dlugosc, -(y2 - y1) / dlugosc].map((v) => Math.round(v * 100) / 100 + 0)).toEqual([dx / 10, dy / 10].map((v) => Math.round(v * 100) / 100 + 0));
  });

  it('pola to tylko ruchy, które podpora trzyma w tej konstrukcji', () => {
    const plaska = zbudujZaczatek('rama', { ...ZACZATKI.rama.start, podstawa: 'utwierdzona' });
    const przestrzenna = zbudujZaczatek('rama3d');

    expect(trzymaneRuchy(plaska, plaska.wezly[0]!.podpora)).toEqual(['y', 'x', 'wokolZ']);
    expect(trzymaneRuchy(przestrzenna, przestrzenna.wezly.find((q) => q.podpora)!.podpora)).toHaveLength(6);
    expect(slowemWartosc({ id: 'o', przypadek: 'p', rodzaj: 'osiadanie', wezel: 'A', ruch: { y: -20, wokolZ: 2 } })).toBe('20\u202fmm w dół, 2\u202fmrad przeciw zegarowi');
  });
});

describe('wartość obciążenia słowem', () => {
  const [liczba, jednostka] = [/\d/, /kN|°C|mm/];

  it('każdy rodzaj obciążenia z losowych konstrukcji ma liczbę i jednostkę, więc lista i wydruk nie mają pustych miejsc', () => {
    const rodzaje = new Set<string>();

    for (let ziarno = 1; ziarno <= 60; ziarno++) {
      for (const o of losowyUklad(ziarno, { przestrzen: true }).obciazenia) {
        rodzaje.add(o.rodzaj);
        expect(slowemWartosc(o), o.rodzaj).toMatch(liczba);
        expect(slowemWartosc(o), o.rodzaj).toMatch(jednostka);
      }
    }

    expect(rodzaje.size).toBe(9);
  });
});
