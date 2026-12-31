/** Belki nie da się zgubić: losowe gesty na różnych belkach i oknach, sprawdzane rzutem prawdziwej kamery three.js. */
import { Matrix4, PerspectiveCamera, Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { analizuj, domyslnaPodloga, nowyProjekt, proba, PRZYKLADY, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, ruchZniszczenia, zbudujModel, type Model, type Projekt } from '@strzemie/silnik';
import { RuchKamery as Ruch } from '../src/kamera/prawo.ts';
import { katyWidoku, obiektZBelki, ustawKamere, wolneMiejsce, type Obiekt, type Okno } from '../src/scena/kadr.ts';
import { rozstawWyposazenie, wysokoscPodpor } from '../src/scena/obciazenia.ts';
import { polaRuchu, WYCHYLENIE } from '../src/scena/pola.ts';
import { odksztalc } from '../src/scena/wskazanie.ts';

const zmieniony = (f: (p: Projekt) => Projekt): Model => zbudujModel(f(nowyProjekt()));
const podpora = (id: string, x: number, rodzaj: keyof typeof RODZAJE_PODPOR = 'przegubowaNieprzesuwna') => ({ ...nowyProjekt().belka.podpory[0]!, id, x, wiezy: RODZAJE_PODPOR[rodzaj].wiezy });

const BELKI: Record<string, Model> = {
  krótka: zmieniony((p) => ({ ...p, belka: { ...p.belka, dlugosc: 1.2, podpory: [podpora('A', 0), podpora('B', 1.2)] }, obciazenia: p.obciazenia.map((o) => ('x2' in o ? { ...o, x1: 0, x2: 1.2 } : 'x' in o ? { ...o, x: 0.6 } : o)) })),
  'smukła 12 m': zmieniony((p) => ({ ...p, belka: { ...p.belka, dlugosc: 12, podpory: [podpora('A', 0), podpora('B', 12)] }, przekroj: { ...p.przekroj, h: 350 } as Projekt['przekroj'], obciazenia: p.obciazenia.map((o) => ('x2' in o ? { ...o, x1: 0, x2: 12 } : o)) })),
  wspornik: zmieniony((p) => ({ ...p, belka: { ...p.belka, dlugosc: 2.5, podpory: [podpora('A', 0, 'utwierdzenie')] }, obciazenia: p.obciazenia.map((o) => ('x2' in o ? { ...o, x1: 0, x2: 2.5 } : 'x' in o ? { ...o, x: 2.5 } : o)) })),
  'ciągła na czterech podporach': zmieniony((p) => ({ ...p, belka: { ...p.belka, dlugosc: 15, podpory: [podpora('A', 0), podpora('B', 5), podpora('C', 10), podpora('D', 15)] }, obciazenia: p.obciazenia.map((o) => ('x2' in o ? { ...o, x1: 0, x2: 15 } : o)) })),
  'z teleskopem, sprężyną i łyżwą': zmieniony((p) => ({ ...p, belka: { ...p.belka, dlugosc: 9, podpory: [podpora('A', 0, 'utwierdzeniePrzesuwneWzdluz'), podpora('B', 4, 'sprezysta'), podpora('C', 9, 'utwierdzeniePrzesuwneWPoprzek')] }, obciazenia: p.obciazenia.map((o) => ('x2' in o ? { ...o, x1: 0, x2: 9 } : o)) })),
  'Gerbera z każdym przegubem i spiralą': zmieniony((p) => ({
    ...p, belka: {
      ...p.belka, dlugosc: 16, podpory: [podpora('A', 0, 'utwierdzenieSprezyste'), podpora('B', 5, 'utwierdzeniePrzesuwneWzdluz'), podpora('C', 10, 'przegubowaPrzesuwna'), podpora('D', 16, 'utwierdzenieSprezyste')],
      przeguby: (['przegub', 'lyzwa', 'teleskop', 'przegubPrzesuwny'] as const).map((k, i) => ({ id: String(i + 1), x: 2 + 3.5 * i, zwalnia: RODZAJE_PRZEGUBOW[k].zwalnia })),
    }, obciazenia: p.obciazenia.map((o) => ('x2' in o ? { ...o, x1: 0, x2: 16 } : o)),
  })),
  'z obciążeniem obok belki': zbudujModel(PRZYKLADY.find((p) => p.id === 'B3')!.projekt),
};
const OKNA = [[1440, 900], [980, 1000], [390, 500]] as const;
const okno = (szer: number, wys: number, model: Model): Okno => ({ szer, wys, lewo: 0, prawo: 0, dol: 0, pasek: false, podpisy: model.projekt.obciazenia.some((o) => o.rodzaj === 'liniowe') });

type RuchKamery = Ruch<Okno> & { obiekt: Obiekt };

const ruchBelki = (obiekt: Obiekt, o: Okno): RuchKamery => new Ruch(obiekt, o) as RuchKamery;

/** Naroża wszystkiego, co stoi na obrazie, wzięte z brył, a nie z pudła, według którego kamera się ustawia. */
function naroza(model: Model): Vector3[] {
  const L = model.projekt.belka.dlugosc;
  const h = model.geometria.h / 1000;
  const b = Math.max(...model.geometria.pasma.map((p) => p.b)) / 2000;
  const { elementy, pudla, kliny, walce, sprezyny, spirale } = rozstawWyposazenie(model);
  const kostka = [-0.5, 0.5].flatMap((x) => [-0.5, 0.5].flatMap((y) => [-0.5, 0.5].map((z) => new Vector3(x, y, z))));
  /** Walec, sprężyna i spirala mają oś od 0 do 1 i promień 1. */
  const tulejka = [-1, 1].flatMap((x) => [0, 1].flatMap((y) => [-1, 1].map((z) => new Vector3(x, y, z))));
  const w = (ksztalt: readonly Vector3[], egzemplarze: readonly { macierz: Matrix4 }[]) => egzemplarze.flatMap(({ macierz }) => ksztalt.map((p) => p.clone().applyMatrix4(macierz)));
  return [
    ...[0, L].flatMap((x) => [0, h].flatMap((y) => [-b, b].map((z) => new Vector3(x, y, z)))),
    ...elementy.flatMap((e) => e.punkty), ...w(kostka, [...pudla, ...kliny]), ...w(tulejka, [...walce.filter((q) => elementy[q.element]!.zaznaczenie.rodzaj !== 'obciazenie'), ...sprezyny]), ...spirale.flatMap((q) => w(tulejka, [q])),
  ];
}

const kamera = new PerspectiveCamera();
/** Rzut tak, jak zrobi go karta graficzna, w pikselach obrazu. */
function naEkranie(r: RuchKamery) {
  ustawKamere(kamera, r.ujecie(), r.obiekt, r.okno);
  return (p: Vector3) => {
    const q = p.clone().project(kamera);
    return { x: ((q.x + 1) / 2) * r.okno.szer, y: ((1 - q.y) / 2) * r.okno.wys };
  };
}
/** O ile pikseli najdalej coś wystaje poza część obrazu, której nic nie zasłania. */
function wystaje(r: RuchKamery, punkty: readonly Vector3[]): number {
  const rzut = naEkranie(r);
  const { szer, wys, lewo, prawo, dol } = r.okno;
  return Math.max(...punkty.map(rzut).flatMap(({ x, y }) => [lewo - x, x - (szer - prawo), -y, y - (wys - dol)]));
}
/** Odległość środka wolnego miejsca od belki, px. */
function odBelki(r: RuchKamery, model: Model): number {
  const w = wolneMiejsce(r.okno, r.katy);
  const [cx, cy] = [w.lewa + w.szer / 2, w.gora + w.wys / 2];
  naEkranie(r);
  const kier = new Vector3((cx / r.okno.szer) * 2 - 1, 1 - (cy / r.okno.wys) * 2, 0.5).unproject(kamera).sub(kamera.position).normalize();
  const L = model.projekt.belka.dlugosc;
  const { h, szerokoscCalkowita: { od, do: do_ } } = model.geometria;
  const oko = kamera.position;
  const min = new Vector3(0, 0, od / 1000);
  const max = new Vector3(L, h / 1000, do_ / 1000);
  let [wej, wyj] = [-Infinity, Infinity];
  for (const os of ['x', 'y', 'z'] as const) {
    const [a, b] = [(min[os] - oko[os]) / kier[os], (max[os] - oko[os]) / kier[os]];
    wej = Math.max(wej, Math.min(a, b));
    wyj = Math.min(wyj, Math.max(a, b));
  }
  if (wej <= wyj) return 0;
  // Środek mija belkę, więc liczy się najbliższa z jej dwunastu krawędzi.
  const rzut = naEkranie(r);
  let naj = Infinity;
  const kraniec = [min, max];
  for (const [a, b, c] of [['x', 'y', 'z'], ['y', 'z', 'x'], ['z', 'x', 'y']] as const) for (const u of kraniec) for (const v of kraniec) {
    // Rzut odcinka jest odcinkiem.
    const [p, q] = [min, max].map((koniec) => {
      const w = new Vector3();
      [w[a], w[b], w[c]] = [koniec[a], u[b], v[c]];
      const e = rzut(w);
      return new Vector2(e.x - cx, e.y - cy);
    }) as [Vector2, Vector2];
    const pq = q.clone().sub(p);
    naj = Math.min(naj, p.addScaledVector(pq, Math.min(Math.max(-p.dot(pq) / Math.max(pq.lengthSq(), 1e-12), 0), 1)).length());
  }
  return naj;
}

/** Powtarzalne losowanie (mulberry32), żeby nieudany ciąg dało się odtworzyć z numeru. */
function losowe(ziarno: number): () => number {
  let a = ziarno;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KLATKA = 1 / 60;
function uspokoj(r: RuchKamery): void {
  let klatek = 0;
  while (r.krok(KLATKA)) if (++klatek > 600) throw new Error('Ruch nie ustaje.');
}

/** O tyle pikseli rozpięta guma rusza obrazem. */
const GUMA = 20.5;

describe.each(Object.entries(BELKI))('belka %s', (_, model) => {
  const punkty = naroza(model);
  it.each(OKNA)('w oknie %i × %i nie ginie po żadnym z losowych gestów', (szer, wys) => {
    for (let ziarno = 1; ziarno <= 25; ziarno++) {
      const los = losowe(ziarno * 1000 + szer);
      const miedzy = (a: number, b: number) => a + (b - a) * los();
      const r = ruchBelki(obiektZBelki(model), okno(szer, wys, model));
      r.pokaz(katyWidoku('start', model, r.okno, false, false), true);
      const slad: string[] = [];
      const sprawdz = (co: string, wSpoczynku: boolean) => {
        const opis = () => `ziarno ${ziarno}: ${slad.join(', ')} [${co}] ×${r.przyblizenie.toFixed(3)}`;
        if (r.przyblizenie <= 1) expect(wystaje(r, punkty), opis()).toBeLessThanOrEqual(0);
        else if (r.przyblizenie >= 2) expect(odBelki(r, model), opis()).toBeLessThanOrEqual(wSpoczynku ? 1 : GUMA);
        expect(kamera.position.y, opis()).toBeGreaterThan(-wysokoscPodpor(model));
      };
      const klatki = (co: string, n: number) => { for (let i = 0; i < n; i++) { r.krok(KLATKA); sprawdz(co, false); } };
      for (let krok = 0; krok < 14; krok++) {
        const co = Math.floor(los() * 7);
        if (co === 0) {
          const [dx, dy] = [miedzy(-60, 60), miedzy(-40, 40)];
          slad.push(`obrót ${dx.toFixed(0)},${dy.toFixed(0)}`);
          r.chwyc();
          for (let i = 0; i < 12; i++) { r.obroc(dx, dy); r.krok(KLATKA); sprawdz('w trakcie', false); }
          r.pusc({ x: dx * 60, y: dy * 60 });
        } else if (co === 1) {
          const [dx, dy] = [miedzy(-90, 90), miedzy(-90, 90)];
          slad.push(`przesunięcie ${dx.toFixed(0)},${dy.toFixed(0)}`);
          r.chwyc();
          for (let i = 0; i < 12; i++) { r.przesun(dx, dy); r.krok(KLATKA); sprawdz('w trakcie', false); }
          r.pusc(undefined, { x: dx * 60, y: dy * 60 });
        } else if (co === 2 || co === 3) {
          const [px, ile] = [{ x: miedzy(0, szer), y: miedzy(0, wys) }, miedzy(-0.5, 0.5)];
          slad.push(`kółko ${ile.toFixed(2)} w ${px.x.toFixed(0)},${px.y.toFixed(0)}`);
          for (let i = 0; i < 8; i++) { r.kolko(px, ile); klatki('w trakcie', 2); }
        } else if (co === 4) {
          const [px, ile] = [{ x: miedzy(0, szer), y: miedzy(0, wys) }, miedzy(-0.2, 0.2)];
          slad.push(`szczypanie ${ile.toFixed(2)}`);
          r.chwyc();
          for (let i = 0; i < 12; i++) { r.przesun(miedzy(-20, 20), miedzy(-20, 20)); r.przybliz(px, ile); r.krok(KLATKA); sprawdz('w trakcie', false); }
          r.pusc();
        } else if (co === 5) {
          // Krawędź paska ciągnięta ręką: wiele małych zmian, a po każdej belka ma być od razu cała w tym, co zostało.
          const [strona, ile] = [los() < 0.5 ? 'lewo' : 'prawo', miedzy(-1, 1) * 0.3 * szer] as const;
          slad.push(`krawędź ${strona} ${ile.toFixed(0)}`);
          for (let i = 0; i < 12; i++) {
            const nowa = Math.min(Math.max(r.okno[strona] + ile / 12, 0), 0.3 * szer);
            r.ustaw({ ...r.okno, [strona]: nowa }, r.obiekt, { krawedzWReku: true });
            expect(r.okno[strona]).toBe(nowa);
            sprawdz('w trakcie', false);
            r.krok(KLATKA);
          }
        } else {
          // Pasek schowany albo pokazany przyciskiem, a w połowie drogi czasem zawrócony.
          const strona = los() < 0.5 ? 'lewo' : 'prawo';
          slad.push(`przycisk ${strona}`);
          for (const klatek of [Math.floor(miedzy(2, 20)), 20]) {
            r.ustaw({ ...r.okno, [strona]: r.okno[strona] > 0.1 * szer ? 0 : 0.3 * szer }, r.obiekt);
            klatki('w trakcie', klatek);
          }
        }
        if (los() < 0.5) {
          klatki('po geście', 5);
          continue;
        }
        uspokoj(r);
        sprawdz('w spoczynku', true);
      }
      uspokoj(r);
      sprawdz('na końcu', true);
      // Oddalenie zawsze kończy się na całej belce, a jeden powrót wystarcza z każdego miejsca.
      for (let i = 0; i < 20; i++) r.kolko({ x: miedzy(0, szer), y: miedzy(0, wys) }, -0.5);
      uspokoj(r);
      expect(r.przyblizenie).toBe(1);
      sprawdz('po oddaleniu', true);
    }
  });
});

it('pasek chowany przyciskiem jedzie płynnie i w swoim czasie, a krawędź ciągnięta ręką od razu', () => {
  const model = BELKI['krótka']!;
  const r = ruchBelki(obiektZBelki(model), okno(1440, 900, model));
  const szerokosci: number[] = [];
  r.ustaw({ ...r.okno, lewo: 320 }, r.obiekt);
  while (r.krok(KLATKA)) szerokosci.push(r.okno.lewo);
  expect(szerokosci.length * KLATKA).toBeCloseTo(0.24, 1);
  szerokosci.slice(1).forEach((v, i) => expect(v - szerokosci[i]!).toBeLessThan(40));
  expect(r.okno.lewo).toBe(320);
  r.ustaw({ ...r.okno, lewo: 200 }, r.obiekt, { krawedzWReku: true });
  expect(r.okno.lewo).toBe(200);
});

it('zmiana okna i pasków nie zabiera przybliżenia, które ktoś sam ustawił', () => {
  const model = BELKI['smukła 12 m']!;
  const r = ruchBelki(obiektZBelki(model), okno(1440, 900, model));
  r.przybliz({ x: 700, y: 400 }, 1.5);
  const przed = r.przyblizenie;
  r.ustaw({ ...okno(980, 1000, model), prawo: 300 }, r.obiekt);
  uspokoj(r);
  expect(r.przyblizenie).toBeCloseTo(przed, 6);
  expect(odBelki(r, model)).toBeLessThan(1);
});

it('bez animacji każdy gest i powrót kończą się w tej samej klatce', () => {
  const model = BELKI.wspornik!;
  const r = ruchBelki(obiektZBelki(model), okno(1440, 900, model));
  r.bezRuchu = true;
  r.kolko({ x: 500, y: 400 }, 1);
  expect(r.krok(KLATKA)).toBe(false);
  expect(r.przyblizenie).toBeCloseTo(Math.E, 6);
  r.pokaz({ obrot: 1, wzniesienie: 0.5 });
  expect(r.krok(KLATKA)).toBe(false);
  expect([r.przyblizenie, r.katy.obrot, r.katy.wzniesienie]).toEqual([1, 1, 0.5]);
});

it.each([
  ['wiszący koniec', [podpora('A', 0), podpora('B', 5, 'przegubowaPrzesuwna')], [6]],
  ['załamanie w środku', [podpora('A', 0), podpora('B', 8)], [4]],
  ['same łyżwy', [podpora('A', 0, 'utwierdzeniePrzesuwneWPoprzek'), podpora('B', 8, 'utwierdzeniePrzesuwneWPoprzek')], []],
  ['huśtawka na jednej podporze', [podpora('A', 3)], []],
])('belka, która nie stoi, zostaje w kadrze także wychylona: %s', (_, podpory, przeguby) => {
  const p = nowyProjekt();
  const projekt: Projekt = {
    ...p, belka: { ...p.belka, dlugosc: 8, podpory, ...(przeguby.length > 0 && { przeguby: przeguby.map((x, i) => ({ id: String(i + 1), x, zwalnia: RODZAJE_PRZEGUBOW.przegub.zwalnia })) }) },
    obciazenia: p.obciazenia.map((o) => ('x2' in o ? { ...o, x1: 0, x2: 8 } : o)),
  };
  const w = analizuj(projekt);
  if (w.ok || !w.mechanizm) throw new Error('Belka z testu ma nie stać.');
  const model = zbudujModel(projekt);
  const obraz = { dane: polaRuchu(model, w.mechanizm, WYCHYLENIE * wysokoscPodpor(model)), skala: 1, skret: 1, rozpad: null };
  const h = model.geometria.h / 1000;
  const b = Math.max(...model.geometria.pasma.map((q) => q.b)) / 2000;
  const punkty = Array.from({ length: 33 }, (_, i) => i / 4).flatMap((x) => [0, h].flatMap((y) => [-b, b].map((z) => odksztalc({ model, obraz }, new Vector3(x, y, z)))));
  for (const [szer, wys] of OKNA) {
    const r = ruchBelki(obiektZBelki(model), okno(szer, wys, model));
    for (let obrot = 0; obrot < 360; obrot += 30) for (const wzniesienie of [0, 17, 60, 90]) {
      r.pokaz({ obrot: (obrot * Math.PI) / 180, wzniesienie: (wzniesienie * Math.PI) / 180 }, true);
      expect(wystaje(r, punkty), `${szer} × ${wys}, ${obrot}/${wzniesienie}`).toBeLessThanOrEqual(0);
    }
  }
});

/** Części pękniętej belki w każdej klatce filmu. Ciągła łamie się w dwóch przęsłach, wspornik spada na podłogę. */
it.each([
  ['ciągła na trzech podporach', (p: Projekt): Projekt => ({ ...p, belka: { ...p.belka, dlugosc: 9, podpory: [podpora('A', 0), podpora('B', 4.5), podpora('C', 9)] }, obciazenia: p.obciazenia.map((o) => ('x2' in o ? { ...o, x1: 0, x2: 9 } : o.rodzaj === 'sila' ? { ...o, x: 2.2, P: 500 } : o)) })],
  ['wspornik', (p: Projekt): Projekt => ({ ...p, belka: { ...p.belka, dlugosc: 2.5, podpory: [podpora('A', 0, 'utwierdzenie')] }, obciazenia: p.obciazenia.map((o) => ('x2' in o ? { ...o, x1: 0, x2: 2.5 } : o.rodzaj === 'sila' ? { ...o, x: 2.4, P: 300 } : o)) })],
])('pękająca belka %s jest cała w obrazie od początku do bezruchu', (_, zmiana) => {
  const projekt = zmiana(nowyProjekt());
  const model = zbudujModel(projekt);
  const wynik = proba(projekt, { materialy: 'srednie' });
  if (!wynik.ok) throw new Error('Próba ma się udać.');
  const podloga = Math.max(wysokoscPodpor(model), domyslnaPodloga(model, wynik.proba));
  const ruch = ruchZniszczenia(model, wynik.proba, { podloga });
  const h = model.geometria.h / 1000;
  const b = Math.max(...model.geometria.pasma.map((q) => q.b)) / 2000;
  const punkty = ruch.czesci.flatMap((c) => Array.from({ length: ruch.klatki }, (_, k) => [c.odX, c.doX].flatMap((x) => [0, h].flatMap((y) => [-b, b].map((z) => {
    const [dx, dy, kat] = [ruchCzesci(c.ruch, k, 0), ruchCzesci(c.ruch, k, 1), ruchCzesci(c.ruch, k, 2)];
    const [u, v] = [x - c.srodek.x, y - c.srodek.y];
    return new Vector3(c.srodek.x + dx + Math.cos(kat) * u - Math.sin(kat) * v, c.srodek.y + dy + Math.sin(kat) * u + Math.cos(kat) * v, z);
  })))).flat());
  expect(Math.min(...punkty.map((q) => q.y))).toBeLessThan(-0.1);
  const r = ruchBelki(obiektZBelki(model, podloga), { ...okno(1080, 852, model), pasek: true });
  for (let obrot = 0; obrot < 360; obrot += 15) for (const wzniesienie of [0, 17, 60, 90]) {
    r.pokaz({ obrot: (obrot * Math.PI) / 180, wzniesienie: (wzniesienie * Math.PI) / 180 }, true);
    expect(wystaje(r, punkty), `${obrot}/${wzniesienie}`).toBeLessThan(0);
  }
});
const ruchCzesci = (ruch: ArrayLike<number>, klatka: number, os: number): number => ruch[4 * klatka + os]!;
