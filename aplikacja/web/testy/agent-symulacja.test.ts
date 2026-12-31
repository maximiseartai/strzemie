import type vm from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';
import { CZEKAJ_NA_OKNO_MS, type Odpowiedz } from '@strzemie/narzedzia';
import type { Projekt } from '@strzemie/silnik';
import { Swiat, zbudujStrone, type Okno, type Siec } from './symulacja/swiat.ts';

const ZIAREN = Number(process.env.STRZEMIE_ZIAREN ?? 12);

const OD_ZIARNA = Number(process.env.STRZEMIE_OD_ZIARNA ?? 1);

const CZAS_PRACY_MS = 90_000;

const CISZA_MS = 60_000;

const SIECI = {
  'dobra sieć': { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0, najwolniej: 60 },
  'wolna sieć': { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0, najwolniej: 4000 },
  'gubiona sieć': { zgubioneZapytania: 0.08, zgubioneOdpowiedzi: 0.12, najwolniej: 800 },
} satisfies { readonly [nazwa: string]: Siec };

const znaki = (p: Projekt): string[] => p.obciazenia.map((o) => o.id).filter((id) => /^[ac]-\d+$/.test(id)).toSorted();

const tresci = (p: Projekt): string[] => p.obciazenia.flatMap((o) => (o.rodzaj === 'sila' && /^[ac]-\d+$/.test(o.id) ? [`${o.id} w ${o.x}`] : [])).toSorted();

const zeZnakiem = (p: Projekt, id: string, x = 1): Projekt => ({ ...p, obciazenia: [...p.obciazenia.filter((o) => o.id !== id), { id, nazwa: id, dzialanie: 'A', rodzaj: 'sila', x, P: 1, mimosrod: 0 }] });

interface Zlecona {
  widziane: string[];
  wyslano: number;
  odpowiedz: Odpowiedz | null;
  wykonano: number[];
}

let skrypt: vm.Script;

beforeAll(async () => { skrypt = await zbudujStrone(); });

const wpisz = (okno: Okno, x: number, id: string, gest: string | null): void => { okno.strona.zmienProjekt((p) => (p.obciazenia.length > 36 ? p : zeZnakiem(p, id, x)), gest); };

async function przebieg(ziarno: number, siec: Siec): Promise<number> {
  const s = new Swiat(skrypt, ziarno, siec);
  const zlecone = new Map<string, Zlecona>();
  const wpisane = new Set<string>();
  const cofniete = new Set<string>();
  const problemy: string[] = [];
  const zle = (co: string) => problemy.push(`${((s.teraz - start) / 1000).toFixed(1)} s: ${co}`);
  const start = s.teraz;
  let numer = 0;
  const praca = { koniec: false };
  const los = (od: number, dokad: number): number => od + Math.floor(s.los() * (dokad - od));
  const czekaj = (ms: number): Promise<void> => new Promise((ok) => { s.zaplanuj(ms, ok); });

  const slad = (co: string) => { if (process.env.STRZEMIE_SLAD) console.log(((s.teraz - start) / 1000).toFixed(2), co); };

  const pilnuj = (okno: Okno): Okno => {
    slad(`okno ${okno.nr} otwarte: ${znaki(okno.strona.dokument().tresc as Projekt).join(' ')} zrodlo ${JSON.stringify(okno.strona.dokument().zrodlo)}`);
    okno.strona.useZapis.subscribe((po, przed) => { if (po.konflikt !== przed.konflikt) slad(`okno ${okno.nr} konflikt ${po.konflikt ? `${po.konflikt.id} ${znaki(po.konflikt.projekt as Projekt).join(' ')}` : 'rozwiązany'}`); });
    okno.strona.useProjekt.subscribe((po, przed) => {
      if (po.projekt !== przed.projekt || po.zrodlo !== przed.zrodlo) slad(`okno ${okno.nr} ${po.sesja === przed.sesja ? '' : 'INNY '}${po.projekt.nazwa}: ${znaki(po.projekt).join(' ')} zrodlo ${JSON.stringify(po.zrodlo)}`);

      if (po.projekt === przed.projekt || po.sesja !== przed.sesja) return;
      const [bylo, jest] = [znaki(przed.projekt), znaki(po.projekt)];

      for (const id of jest) if (id.startsWith('c-') && !bylo.includes(id)) wpisane.add(id);

      if (przed.przeszlosc.at(-1) === po.projekt) {
        for (const id of bylo) if (!jest.includes(id)) cofniete.add(id);

        return;
      }

      const zgubione = bylo.filter((id) => !jest.includes(id));

      if (zgubione.length > 0) zle(`zmiana w oknie ${okno.nr} usunęła ${zgubione.join(', ')}`);
      const wpis = (po.projekt.agent ?? []).at(-1);

      if (!wpis || po.projekt.agent?.length === przed.projekt.agent?.length) return;
      const z = zlecone.get(wpis.co);

      if (!z) return zle(`nieznany wpis ${wpis.co}`);
      z.wykonano.push(s.teraz);

      if (okno.gest) zle(`${wpis.co} weszło w trakcie gestu`);

      if (JSON.stringify(z.widziane) !== JSON.stringify(tresci(przed.projekt))) zle(`${wpis.co} zmieniło dokument, którego agent nie widział`);

      if (po.przeszlosc.length !== przed.przeszlosc.length + 1 || po.przeszlosc.at(-1) !== przed.projekt) zle(`${wpis.co} to nie jest jeden krok cofania`);

      if (s.teraz > z.wyslano + CZEKAJ_NA_OKNO_MS) zle(`${wpis.co} wykonane po terminie`);
    });

    return okno;
  };

  const zlec = async (p: Parameters<Swiat['zlec']>[0]): Promise<Odpowiedz> => {
    const od = s.teraz;
    const o = await s.zlec(p);

    if (s.teraz - od > CZEKAJ_NA_OKNO_MS + 50) zle(`${p.co} czekało ${s.teraz - od} ms`);

    return o;
  };

  const agent = async (): Promise<void> => {
    while (!praca.koniec) {
      await czekaj(los(50, 2500));
      const m = await zlec({ co: 'migawka' });

      if (m.stan !== 'migawka') continue;
      await czekaj(s.los() < 0.5 ? los(0, 15) : los(0, 1500));
      const p = m.tresc as Projekt;

      if (p.obciazenia.length > 34) continue;

      if (s.los() < 0.15) {
        await zlec({ co: 'cofnij', wersja: m.wersja });
        continue;
      }

      const id = `a-${++numer}`;
      const z: Zlecona = { widziane: tresci(p), wyslano: s.teraz, odpowiedz: null, wykonano: [] };
      zlecone.set(id, z);
      z.odpowiedz = await zlec({ co: 'zapisz', wersja: m.wersja, tresc: zeZnakiem(p, id), opis: id });
    }
  };

  const zywe = (): Okno[] => s.okna.filter((o) => o.zyje);

  const czlowiek = async (): Promise<void> => {
    while (!praca.koniec) {
      await czekaj(los(200, 4000));
      const okno = zywe()[Math.floor(s.los() * zywe().length)];

      if (!okno) {
        pilnuj(s.otworz());
        continue;
      }

      const co = s.los();

      if (okno.gest || okno.zamrozoneDo > s.teraz) continue;

      if (okno.strona.useZapis.getState().konflikt) {
        void okno.strona.rozwiazKonflikt('obie');
        continue;
      }

      if (co < 0.35) wpisz(okno, 1, `c-${++numer}`, null);
      else if (co < 0.6) {
        const id = `c-${++numer}`;
        okno.gest = true;

        for (let i = 0; i < los(2, 9) && okno.zyje; i++) {
          wpisz(okno, 1 + i / 10, id, `przesun:${id}`);
          await czekaj(los(30, 600));
        }

        okno.gest = false;
        okno.strona.zakonczGest();
      } else if (co < 0.7) okno.strona.cofnijNaEkranie();
      else if (co < 0.78) {
        slad(`odświeżenie okna ${okno.nr}`);
        pilnuj(s.odswiez(okno));
      }
      else if (co < 0.84) okno.zamrozoneDo = s.teraz + los(3000, 40_000);
      else if (co < 0.88 && zywe().length > 1 && okno.strona.jestZapisany(okno.strona.dokument())) {
        slad(`zamknięcie okna ${okno.nr}`);
        s.zamknij(okno);
      }
      else if (co < 0.93 && zywe().length < 4) pilnuj(s.otworz());
      else if (co < 0.96) for (const z of s.zerwania.filter((q) => q.okno === okno)) z.zerwij();
      else void okno.strona.polacz();
    }
  };

  pilnuj(s.otworz());
  void agent();
  void agent();
  void czlowiek();
  await s.biegnij(CZAS_PRACY_MS);
  praca.koniec = true;
  Object.assign(siec, { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0 });

  for (const okno of zywe()) {
    okno.zamrozoneDo = 0;

    for (const kiedy of [1000, 20_000]) s.zaplanuj(kiedy, () => { for (const f of okno.sluchacze.get('focus') ?? []) f(); }, okno);
  }

  await s.biegnij(CISZA_MS);

  for (let i = 0; i < 6 && zywe().some((o) => o.strona.useZapis.getState().konflikt); i++) {
    for (const o of zywe()) if (o.strona.useZapis.getState().konflikt) void o.strona.rozwiazKonflikt('obie');
    await s.biegnij(CISZA_MS);
  }

  for (const [id, z] of zlecone) {
    if (z.odpowiedz === null) zle(`${id} zostało bez odpowiedzi`);

    if (z.wykonano.length > 1) zle(`${id} wykonano ${z.wykonano.length} razy`);

    if (z.odpowiedz?.stan === 'zrobiono' && z.wykonano.length !== 1) zle(`${id} ma odpowiedź „zrobiono”, a nie weszło`);

    if (z.odpowiedz && ['konflikt', 'zajete', 'nic'].includes(z.odpowiedz.stan) && z.wykonano.length > 0) zle(`${id} ma odpowiedź „${z.odpowiedz.stan}”, a weszło`);

    if (z.odpowiedz?.stan === 'odmowa' && !/Nie wiadomo, czy/.test(z.odpowiedz.powod) && z.wykonano.length > 0) zle(`${id} odmówiono („${z.odpowiedz.powod}”), a weszło`);
  }

  const gdziekolwiek = new Set([...s.projekty(), ...zywe().map((o) => o.strona.dokument().tresc as Projekt)].flatMap(znaki));
  const zaginione = [...wpisane].filter((id) => !cofniete.has(id) && !gdziekolwiek.has(id));

  if (zaginione.length > 0) zle(`zginęła praca człowieka: ${zaginione.join(', ')}`);

  for (const o of zywe()) if (!o.strona.jestZapisany(o.strona.dokument()) && znaki(o.strona.dokument().tresc as Projekt).length > 0) zle(`okno ${o.nr} zostało z niezapisaną pracą`);
  expect(problemy, `ziarno ${ziarno}`).toEqual([]);
  expect(s.bledy, `ziarno ${ziarno}`).toEqual([]);

  return zlecone.size;
}

describe.each(Object.entries(SIECI))('most i zapis, %s', (_, siec) => {
  let zlecen = 0;
  it.each(Array.from({ length: ZIAREN }, (__, i) => OD_ZIARNA + i))('ziarno %i: nic nie ginie i nic nie dzieje się dwa razy', async (ziarno) => { zlecen += await przebieg(ziarno, { ...siec }); });
  it('agent naprawdę pracował', () => expect(zlecen / ZIAREN).toBeGreaterThan(5));
});
