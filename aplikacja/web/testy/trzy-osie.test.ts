import { describe, expect, it } from 'vitest';
import {
  analizuj, nowyProjekt, projektStartowy, przekrojW, PRZEKROJE_DOMYSLNE, zProjekt, type Obciazenie, type Projekt, type WynikAnalizy,
} from '@strzemie/silnik';
import { bezPodpisu } from '../src/dane/edycja.ts';
import { wartoscObciazenia } from '../src/dane/opisy.ts';
import { zJednostka } from '../src/format.ts';
import { csvBelki } from '@strzemie/edycja/csv-belki';
import { naKrzywej } from '../src/przekroj/Ukosnie.tsx';
import { silyWMiejscu, wierszePretow } from '../src/przekroj/odczyt.ts';
import { PRZYKLADY_TRZY_OSIE } from '../src/przyklady/trzy-osie.ts';
import { doKrawedzi } from '../src/scena/bryly.ts';
import { rozstawWyposazenie } from '../src/scena/obciazenia.ts';
import { naprezenieBetonu, naprezeniePreta } from '../src/scena/opis.ts';
import { KOLUMNY, probka, utworzPola, W_BOK } from '../src/scena/pola.ts';
import { katPodWskaznikiem, przyciagnijKat, zawin } from '../src/scena/UchwytKata.tsx';
import { podpisyWykresu, pelnaSkala, wykresPol } from '../src/scena/wykres.ts';
import { odksztalc, przechyl } from '../src/scena/wskazanie.ts';
import { Vector3 } from 'three';
import { maBok, maSilePodluzna, opisKierunku, rzutBelki, ugiecieWypadkowe, zKatem, zKierunkiem } from '@strzemie/edycja/kierunki';
import { reakcjePodpor } from '../src/wykresy/reakcje.ts';
import { daneWykresu, ekstremum, wielkosciWykresow } from '../src/wykresy/serie.ts';

type Sila = Extract<Obciazenie, { rodzaj: 'sila' }>;
type Liniowe = Extract<Obciazenie, { rodzaj: 'liniowe' }>;
const sila = (z: Partial<Sila>): Sila => ({ id: 's', nazwa: 'Siła', dzialanie: 'G', rodzaj: 'sila', x: 3, P: 30, mimosrod: 0, ...z });
const liniowe = (z: Partial<Liniowe>): Liniowe => ({ id: 'q', nazwa: 'Wiatr', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: 6, q1: 2, q2: 2, mimosrod: 0, ...z });
/** Belka 6 m bez ciężaru, więc siły wychodzą ze wzorów na jedno obciążenie. */
const belka = (obciazenia: Obciazenie[], z: Partial<Projekt> = {}): Projekt => ({ ...nowyProjekt(), ciezarWlasny: false, obciazenia, ...z });
function policz(p: Projekt): Extract<WynikAnalizy, { ok: true }> {
  const w = analizuj(zProjekt.parse(p));
  if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join());
  return w;
}
const szczyt = (p: Projekt, wielkosc: 'M' | 'V' | 'N', rzut: 'boku' | 'gory') => {
  const { analiza } = policz(p);
  const d = daneWykresu(wielkosc, analiza, 'teraz', rzut);
  return ekstremum(d.x, d.max, 1)?.wartosc ?? 0;
};

describe('wykresy w dwóch płaszczyznach', () => {
  it('siła 30 kN pod kątem 30° daje PL/4 z każdej składowej', () => {
    const p = belka([sila({ kat: 30 })]);
    // Pion 30·cos 30° = 25,98 kN, bok 30·sin 30° = 15 kN. M = P·6/4.
    expect(zJednostka(szczyt(p, 'M', 'boku'), 'moment')).toBe('39,0\u202fkNm');
    expect(zJednostka(szczyt(p, 'M', 'gory'), 'moment')).toBe('22,5\u202fkNm');
    expect(szczyt(p, 'V', 'gory')).toBeCloseTo(7.5, 6);
  });
  it('wiatr i obciążenie trójkątne w bok: qL²/8 i qL²/(9√3)', () => {
    expect(szczyt(belka([liniowe({ kat: 90 })]), 'M', 'gory')).toBeCloseTo((2 * 36) / 8, 6);
    expect(szczyt(belka([liniowe({ kat: 90, q1: 0, q2: 9 })]), 'M', 'gory')).toBeCloseTo((9 * 36) / (9 * Math.sqrt(3)), 1);
  });
  it('siła wzdłuż belki ma własny wykres, a drugiego widoku nie ma', () => {
    const p = belka([liniowe({ q1: 10, q2: 10 }), sila({ x: 6, P: 80, pochylenie: 90 })]);
    const { analiza } = policz(p);
    expect([maBok(analiza), maSilePodluzna(analiza)]).toEqual([false, true]);
    expect(szczyt(p, 'N', 'boku')).toBeCloseTo(80, 6);
    expect(wielkosciWykresow(analiza, 'teraz')).toEqual(['M', 'V', 'N', 'ugiecie']);
  });
  it('zwykła belka nie dostaje niczego nowego', () => {
    const { analiza } = policz(projektStartowy());
    expect([maBok(analiza), maSilePodluzna(analiza), wielkosciWykresow(analiza, 'teraz')]).toEqual([false, false, ['M', 'V', 'ugiecie']]);
    expect(rzutBelki(projektStartowy(), 'boku')).toEqual(projektStartowy());
    expect(ugiecieWypadkowe(analiza.stany.teraz)).toBe(analiza.stany.teraz.ugiecie);
  });
  it('reakcja w bok to połowa siły, a w dół zostaje reakcja pionowa', () => {
    const p = belka([sila({ kat: 90, P: 20 }), liniowe({ q1: 10, q2: 10 })]);
    const { analiza } = policz(p);
    const [A] = reakcjePodpor(p, analiza, 'charakterystyczna', 'gory');
    expect(A!.zakres.Rmax).toBeCloseTo(10, 6);
    expect(reakcjePodpor(p, analiza, 'charakterystyczna')[0]!.zakres.Rmax).toBeCloseTo(30, 6);
  });
  it('CSV ma te same liczby co silnik', () => {
    const p = belka([sila({ kat: 30 })]);
    const { analiza } = policz(p);
    const [naglowki, ...wiersze] = csvBelki(p, analiza, 'teraz', 'excel').trimEnd().split('\r\n').map((w) => w.split(';'));
    const k = naglowki!.indexOf('M w bok jak położone [kNm]');
    expect(Math.max(...wiersze.map((w) => Number(w[k]!.replace(',', '.'))))).toBeCloseTo(22.5, 5);
  });
});

describe('rzuty na schemat', () => {
  it('każdy widok pokazuje swoją składową, a siłę wzdłuż belki oba', () => {
    const p = belka([sila({ id: 'a', kat: 30 }), sila({ id: 'b', P: 50, pochylenie: 90 }), liniowe({ kat: 90 })]);
    const wartosci = (rzut: 'boku' | 'gory') => rzutBelki(p, rzut).obciazenia.map((o) => [o.id, Number(('P' in o ? o.P : 'q1' in o ? o.q1 : 0).toFixed(2))]);
    expect(wartosci('boku')).toEqual([['a', 25.98], ['b', 50]]);
    expect(wartosci('gory')).toEqual([['a', 15], ['b', 50], ['q', 2]]);
  });
  it('podpora, która nie trzyma w bok, znika z widoku z góry', () => {
    const p = belka([sila({ kat: 90 })]);
    p.belka = { ...p.belka, podpory: p.belka.podpory.map((s, i) => ({ ...s, wBok: i === 0 ? ({ przesuw: 'zablokowany', obrot: 'zablokowany' } as const) : ({ przesuw: 'wolny', obrot: 'wolny' } as const) })) };
    expect(rzutBelki(p, 'gory').belka.podpory.map((s) => [s.id, s.wiezy.pion, s.wiezy.obrot])).toEqual([['A', 'zablokowany', 'zablokowany']]);
  });
  it('strop trapezowy ma jeden podpis na każdą swoją część', () => {
    const zeStropu = (czesc: 'stale' | 'zmienne') => ({ czesc, strop: { id: 'st' } }) as unknown as NonNullable<Liniowe['zeStropu']>;
    const czesci = (['stale', 'zmienne'] as const).flatMap((c) => [
      liniowe({ id: `${c}1`, x1: 0, x2: 2, q1: 0, q2: 9, zeStropu: zeStropu(c) }), liniowe({ id: `${c}2`, x1: 2, x2: 4, q1: 9, q2: 9, zeStropu: zeStropu(c) }),
      liniowe({ id: `${c}3`, x1: 4, x2: 6, q1: 9, q2: 0, zeStropu: zeStropu(c) }),
    ]);
    expect([...bezPodpisu([...czesci, liniowe({})])].sort()).toEqual(['stale1', 'stale3', 'zmienne1', 'zmienne3']);
  });
});

describe('kierunek w danych', () => {
  it('„w dół” oddaje dokładnie to samo obciążenie, które było przed zmianą', () => {
    const o = sila({});
    expect(zKierunkiem(zKierunkiem(o, 'kat'), 'dol')).toEqual(o);
    expect(zKatem(zKatem(o, 45), 0)).toEqual(o);
  });
  it('wiatr w bok od razu działa w obie strony, a inne obciążenie nie', () => {
    expect(zKierunkiem(liniowe({ dzialanie: 'wiatr' }), 'bok')).toMatchObject({ kat: 90, obustronne: true });
    expect(zKierunkiem(liniowe({}), 'bok')).not.toHaveProperty('obustronne');
  });
  it('opis mówi, w którą stronę', () => {
    expect([sila({}), sila({ kat: 90 }), sila({ kat: 30 }), sila({ pochylenie: 90 })].map(opisKierunku)).toEqual(['', 'w bok', '30°', 'wzdłuż']);
    expect(wartoscObciazenia(sila({ kat: 30 }))).toBe('30,0\u202fkN, 30°');
  });
  it('kąt przyciąga się do 0, 45 i 90, dalej idzie co 5, a z Altem co 1', () => {
    expect([3, 42, 48, 87, 33, 94, -88].map((k) => przyciagnijKat(k, false))).toEqual([0, 45, 45, 90, 35, 90, -90]);
    expect([3, 42.4].map((k) => przyciagnijKat(k, true))).toEqual([3, 42]);
    expect([185, -190, 360].map(zawin)).toEqual([-175, 170, 0]);
  });
  it('uchwyt nie przeskakuje na drugą stronę belki, gdy łuk widać z boku', () => {
    // Patrząc prosto z boku, kąty 40 i −40 są w tym samym miejscu ekranu.
    const zBoku = (k: number) => ({ x: 0, y: -100 * Math.cos((k * Math.PI) / 180) });
    const cel = zBoku(40);
    expect(katPodWskaznikiem(zBoku, cel, 30)).toBeCloseTo(39, -1);
    expect(katPodWskaznikiem(zBoku, cel, -30)).toBeCloseTo(-39, -1);
  });
});

describe('bryła', () => {
  const w = policz(belka([sila({ kat: 30 }), liniowe({ q1: 20, q2: 20 })]));
  const pola = w.analiza.stany.teraz;
  const dane = utworzPola(w.model, pola, null, wykresPol(pola, 'M', 200, 1));
  const L = 6;

  it('wygina się w bok o tyle, ile podaje silnik', () => {
    const naj = pola.bok!.ugiecie.reduce((m, v) => Math.max(m, v), 0);
    expect(Math.max(...Array.from({ length: KOLUMNY }, (_, i) => probka(dane, L, W_BOK, 0, (L * i) / (KOLUMNY - 1)))) * 1000).toBeCloseTo(naj, 2);
    const obraz = { dane, skala: 10, skret: 1, rozpad: null };
    const srodek = odksztalc({ model: w.model, obraz }, new Vector3(3, w.model.geometria.yc / 1000, 0));
    expect(srodek.z * 100).toBeCloseTo(naj, 1);
  });
  it('na ścianach i na przecięciu ma te same naprężenia co silnik w narożach', () => {
    const stan = przekrojW(w, 'teraz', 3);
    const min = stan.naroza!.reduce((a, b) => (b.sigma < a.sigma ? b : a));
    expect(min).toMatchObject({ y: 500, z: -150 });
    expect(naprezenieBetonu(dane, { L, h: 500, x: 3, y: min.y, z: min.z })).toBeCloseTo(min.sigma, 0);
  });
  it('każdy pręt ma własne naprężenie, takie jak w tabeli przekroju', () => {
    const stan = przekrojW(w, 'teraz', 3);
    const dolne = stan.prety.filter((p) => p.idGrupy === 'dol-1');
    for (const p of dolne) expect(naprezeniePreta(w.model, pola, { grupa: 0, nr: p.nr, x: 3, fy: 500 })).toBeCloseTo(p.sigma, 0);
    expect(Math.max(...dolne.map((p) => p.sigma)) - Math.min(...dolne.map((p) => p.sigma))).toBeGreaterThan(20);
    expect(wierszePretow(w.model.projekt, stan, 3).filter((r) => r.idGrupy === 'dol-1')).toHaveLength(4);
  });
  it('wykres na belce ma podpisane największe momenty z obu płaszczyzn', () => {
    const cel = { model: w.model, obraz: { dane, skala: 1, skret: 1, rozpad: null } };
    // qL²/8 + 25,98·6/4 = 90 + 38,97 w pionie i 22,5 w bok.
    expect(podpisyWykresu(cel, pola, 'M', wykresPol(pola, 'M', 200, 1)).map((p) => p.tekst)).toEqual(['129,0\u202fkNm', '22,5\u202fkNm']);
    expect([129, 200, 201, 0].map(pelnaSkala)).toEqual([150, 200, 250, 1]);
  });
  it('strzałka idzie w prawdziwym kierunku i kończy się na powierzchni betonu', () => {
    const { elementy } = rozstawWyposazenie(policz(belka([sila({ kat: 90 })])).model);
    const [grot, ogon] = elementy.find((e) => e.zaznaczenie.id === 's')!.punkty as [Vector3, Vector3];
    // Dodatnia siła w bok pcha ku patrzącemu, więc strzałka stoi za belką, w połowie jej wysokości.
    expect([grot.y, grot.z, ogon.y]).toEqual([expect.closeTo(0.25, 6), expect.closeTo(-0.15, 6), expect.closeTo(0.25, 6)]);
    expect(ogon.z).toBeLessThan(-0.3);
    expect(doKrawedzi(w.model.geometria, 0.25, 0, Math.SQRT1_2, -Math.SQRT1_2)).toBeCloseTo(0.15 * Math.SQRT2, 6);
  });
  it('blachy po bokach ma tylko podpora, która trzyma belkę w bok, i tylko w belce, która się w bok wygina', () => {
    // Belka ma 300 mm szerokości, więc blacha stoi dalej niż 0,15 m od jej osi. W macierzy `z` środka ma numer 14.
    const blachy = (p: Projekt) => rozstawWyposazenie(policz(p).model).pudla.filter((q) => !q.neutralny && Math.abs(q.macierz.elements[14]) > 0.15).map((q) => q.kx);
    const wBok = belka([sila({ kat: 90 })]);
    expect(blachy(belka([sila({})]))).toEqual([]);
    expect(blachy(wBok)).toEqual([0, 0, 6, 6]);
    wBok.belka = { ...wBok.belka, podpory: wBok.belka.podpory.map((s, i) => ({ ...s, wBok: i === 0 ? ({ przesuw: 'zablokowany', obrot: 'zablokowany' } as const) : ({ przesuw: 'wolny', obrot: 'wolny' } as const) })) };
    expect(blachy(wBok)).toEqual([0, 0]);
  });
  it('belka na spadku ma podniesioną stronę bliższą patrzącemu, a droga w tamtą i z powrotem wraca do punktu', () => {
    const { model } = policz(belka([liniowe({})], { belka: { ...nowyProjekt().belka, obrot: 20 } }));
    const p = przechyl(model, new Vector3(1, 0, 1));
    expect(p.y).toBeCloseTo(Math.sin((20 * Math.PI) / 180), 9);
    expect(przechyl(model, p, true).toArray()).toEqual([1, expect.closeTo(0, 9), expect.closeTo(1, 9)]);
  });
});

describe('przekrój', () => {
  it('nośność na krzywej w kierunku obciążenia to moment podzielony przez wytężenie', () => {
    const w = policz(belka([sila({ kat: 30, P: 60 })]));
    const { analiza, model } = w;
    const i = analiza.x.findIndex((x) => x >= 3);
    const { M, bok } = analiza.stany.sgn.sily;
    const krzywa = analiza.krzywe!.find((k) => k.sekcja === model.sekcjaStacji[i])!;
    const [My, Mz] = naKrzywej(krzywa.punkty, M[i]!, bok!.M[i]!)!;
    expect(Math.hypot(M[i]!, bok!.M[i]!) / Math.hypot(My, Mz)).toBeCloseTo(analiza.wytezenia.zginanie[i]!, 2);
  });
  it('tabela sił ma drugi kierunek tylko wtedy, gdy belka go ma', () => {
    const klucze = (p: Projekt) => Object.keys(silyWMiejscu(policz(p).analiza, 'teraz', 3));
    expect(klucze(projektStartowy())).toEqual(['M', 'V', 'T']);
    expect(klucze(belka([sila({ kat: 30 }), sila({ id: 'n', x: 6, pochylenie: 90 })]))).toEqual(['M', 'V', 'T', 'Mbok', 'Vbok', 'N']);
  });
});

describe('gotowe przykłady', () => {
  it('są poprawne, zginają się w bok i spełniają warunki', () => {
    for (const { projekt } of PRZYKLADY_TRZY_OSIE) {
      const { analiza } = policz(projekt);
      expect(maBok(analiza), projekt.nazwa).toBe(true);
      expect(analiza.sprawdzenia.filter((s) => s.status === 'przekroczone').map((s) => s.id), projekt.nazwa).toEqual([]);
    }
  });
  it('kątownik bez podparcia ma drugi kierunek z samego ugięcia', () => {
    const p = { ...projektStartowy(), przekroj: { ...PRZEKROJE_DOMYSLNE.katowy, polka: 'gora' as const, usztywniony: false } };
    const { analiza } = policz(p);
    expect(maBok(analiza)).toBe(true);
    expect(wielkosciWykresow(analiza, 'teraz', 'gory')).toEqual(['ugiecie']);
  });
});
