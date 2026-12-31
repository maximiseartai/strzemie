import type vm from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';
import { CZEKAJ_NA_OKNO_MS, oknoPolecenia, oknoWersji, type Migawka, type Odpowiedz, type Polecenie } from '@strzemie/narzedzia';
import { zProjekt, type Projekt } from '@strzemie/silnik';
import type { Json } from '@strzemie/edycja/json';
import { jestBelka } from '../../src/stan/dokument.ts';
import { Swiat, zbudujStrone, type Okno, type Siec } from './swiat.ts';

const ZIAREN = Number(process.env.STRZEMIE_ZIAREN ?? 12);

const OD_ZIARNA = Number(process.env.STRZEMIE_OD_ZIARNA ?? 1);

const CZAS_PRACY_MS = 90_000;

const CISZA_MS = 60_000;

const NAJDLUZSZY_SLAD = 60;

const SIECI = {
  'dobra sieć': { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0, najwolniej: 60 },
  'wolna sieć': { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0, najwolniej: 4000 },
  'gubiona sieć': { zgubioneZapytania: 0.08, zgubioneOdpowiedzi: 0.12, najwolniej: 800 },
} satisfies { readonly [nazwa: string]: Siec };

type NazwaSieci = keyof typeof SIECI;

function jakoBelka(tresc: Parameters<typeof jestBelka>[0]): Projekt {
  if (!jestBelka(tresc)) throw new Error('Symulacja pracuje tylko na belce.');

  return tresc;
}

const jestProjektem = (tresc: Json): tresc is Json & Projekt => zProjekt.safeParse(tresc).success;

const znaki = (p: Projekt): string[] => p.obciazenia.map((o) => o.id).filter((id) => /^[ac]-\d+$/.test(id)).toSorted();

const tresci = (p: Projekt): string[] => p.obciazenia.flatMap((o) => (o.rodzaj === 'sila' && /^[ac]-\d+$/.test(o.id) ? [`${o.id} w ${o.x}`] : [])).toSorted();

const zeZnakiem = (p: Projekt, id: string, x = 1): Projekt => ({ ...p, obciazenia: [...p.obciazenia.filter((o) => o.id !== id), { id, nazwa: id, dzialanie: 'A', rodzaj: 'sila', x, P: 1, mimosrod: 0 }] });

interface Zlecona {
  widziane: string[];
  wyslano: number;
  odpowiedz: Odpowiedz | null;
  wykonano: number[];
  wPamieci: boolean;
  otwiera: boolean;
}

type Zlec = (p: Polecenie) => Promise<Odpowiedz>;

let skrypt: vm.Script;

const wpisz = (okno: Okno, x: number, id: string, gest: string | null): void => { okno.strona.zmienProjekt((p) => (p.obciazenia.length > 36 ? p : zeZnakiem(p, id, x)), gest); };

async function przebieg(ziarno: number, siec: Siec): Promise<number> {
  const s = new Swiat(skrypt, ziarno, siec);
  const zlecone = new Map<string, Zlecona>();
  const wpisane = new Set<string>();
  const cofniete = new Set<string>();
  const problemy: string[] = [];
  const zle = (co: string) => problemy.push(`${((s.teraz - start) / 1000).toFixed(1)} s: ${co}`);
  const start = s.teraz;
  const zPamieci: string[] = [];
  let numer = 0;
  const praca = { koniec: false };
  const trwa = (): boolean => !praca.koniec;
  const los = (od: number, dokad: number): number => od + Math.floor(s.los() * (dokad - od));
  const czekaj = (ms: number): Promise<void> => new Promise((ok) => { s.zaplanuj(ms, ok); });

  const slad = (co: string) => { if (process.env.STRZEMIE_SLAD) console.log(((s.teraz - start) / 1000).toFixed(2), co); };

  const pilnuj = (okno: Okno): Okno => {
    slad(`okno ${okno.nr} otwarte: ${znaki(jakoBelka(okno.strona.dokument().tresc)).join(' ')} zrodlo ${JSON.stringify(okno.strona.dokument().zrodlo)}`);
    okno.strona.useZapis.subscribe((po, przed) => { if (po.konflikt !== przed.konflikt) slad(`okno ${okno.nr} konflikt ${po.konflikt ? `${po.konflikt.id} ${znaki(jakoBelka(po.konflikt.projekt)).join(' ')}` : 'rozwiązany'}`); });
    okno.strona.useProjekt.subscribe((po, przed) => {
      if (po.projekt !== przed.projekt || po.zrodlo !== przed.zrodlo) slad(`okno ${okno.nr} ${po.sesja === przed.sesja ? '' : 'INNY '}${po.projekt.nazwa}: ${znaki(po.projekt).join(' ')} zrodlo ${JSON.stringify(po.zrodlo)}`);

      if (po.projekt === przed.projekt) return;

      if (po.sesja !== przed.sesja) {
        const id = (po.projekt.agent ?? []).at(-1)?.co ?? '';
        const otwarte = zlecone.get(id);

        if (!otwarte?.otwiera || otwarte.wykonano.length > 0) return;
        otwarte.wykonano.push(s.teraz);

        if (JSON.stringify(otwarte.widziane) !== JSON.stringify(tresci(przed.projekt))) zle(`${id} zastąpiło dokument, którego agent nie widział`);

        return;
      }

      const [bylo, jest] = [znaki(przed.projekt), znaki(po.projekt)];

      for (const id of jest) if (id.startsWith('c-') && !bylo.includes(id)) wpisane.add(id);

      if (przed.przeszlosc.at(-1) === po.projekt) {
        for (const id of bylo) if (!jest.includes(id)) cofniete.add(id);

        return;
      }

      const zgubione = bylo.filter((id) => !jest.includes(id));

      if (zgubione.length > 0) zle(`zmiana w oknie ${okno.nr} usunęła ${zgubione.join(', ')}`);
      const wpis = (po.projekt.agent ?? []).at(-1);

      if (!wpis || wpis.co === przed.projekt.agent?.at(-1)?.co) return;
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

  const zmieniaj = async (wyslij: Zlec, m: Pick<Migawka, 'wersja' | 'bezOkna'>, p: Projekt): Promise<void> => {
    if (p.obciazenia.length > 34) return;
    const id = `a-${++numer}`;
    const nowy = s.los() < 0.12;
    const tresc = nowy ? { ...zeZnakiem({ ...p, obciazenia: [] }, id), nazwa: 'Nowa od agenta' } : zeZnakiem(p, id);
    const z: Zlecona = { widziane: tresci(p), wyslano: s.teraz, odpowiedz: null, wykonano: [], wPamieci: m.bezOkna !== undefined, otwiera: nowy };
    zlecone.set(id, z);
    z.odpowiedz = await wyslij({ co: nowy ? 'otworz' : 'zapisz', wersja: m.wersja, tresc, opis: id });

    if (z.odpowiedz.stan !== 'zrobiono' || s.los() < 0.6) return;
    await czekaj(los(0, 400));
    await zmieniaj(wyslij, { ...m, wersja: z.odpowiedz.wersja }, tresc);
  };

  const agent = async (wyslij: Zlec): Promise<void> => {
    let widzialOkno = false;
    let znane: string | undefined;

    while (trwa()) {
      await czekaj(los(50, 2500));
      const pytanie = { co: 'migawka', ...(znane !== undefined && s.los() < 0.5 && { okno: znane }) } as const;
      const m = await wyslij(pytanie);

      if (m.stan !== 'migawka') continue;
      znane = oknoWersji(m.wersja);

      if (oknoPolecenia(pytanie) !== undefined && znane !== pytanie.okno) zle(`agent pytał o okno ${pytanie.okno}, a dostał dokument z ${znane}`);

      if (m.bezOkna && widzialOkno) zle('agent dostał belkę z pamięci, choć pracował już w oknie');
      widzialOkno ||= !m.bezOkna;
      await czekaj(s.los() < 0.5 ? los(0, 15) : los(0, 1500));

      if (s.los() < 0.15 && !m.bezOkna) await wyslij({ co: 'cofnij', wersja: m.wersja });
      else if (jestProjektem(m.tresc)) await zmieniaj(wyslij, m, m.tresc);
      else zle('agent dostał migawkę, która nie jest belką');
    }
  };

  const program = async (): Promise<void> => {
    while (trwa()) {
      await czekaj(los(15_000, 60_000));

      if (!trwa()) return;
      s.zatrzymajSerwer(s.los() < 0.5 ? 'zamknięty' : 'zabity');
      slad('program stoi');
      await czekaj(los(200, 12_000));

      if (!s.dziala) s.uruchomSerwer();
      slad('program działa');
    }
  };

  const zywe = (): Okno[] => s.okna.filter((o) => o.zyje);

  const czlowiek = async (): Promise<void> => {
    while (trwa()) {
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
      else if (co < 0.88) {
        slad(`zamknięcie okna ${okno.nr}`);
        s.zamknij(okno);
      }
      else if (co < 0.93 && zywe().length < 4) pilnuj(s.otworz());
      else if (co < 0.96) for (const z of s.zerwania.filter((q) => q.okno === okno)) z.zerwij();
      else void okno.strona.polacz();
    }
  };

  const odpowiedzNaPytania = async (): Promise<void> => {
    for (let i = 0; i < 6 && zywe().some((o) => o.strona.useZapis.getState().konflikt); i++) {
      for (const o of zywe()) if (o.strona.useZapis.getState().konflikt) void o.strona.rozwiazKonflikt('obie');
      await s.biegnij(CISZA_MS);
    }
  };

  const stdio = s.agentStdio();
  const naPoczatku = s.los();

  if (naPoczatku < 0.25) s.zatrzymajSerwer('zamknięty');

  if (naPoczatku < 0.5) s.zaplanuj(los(3000, 20_000), () => {
    if (!s.dziala) s.uruchomSerwer();
    pilnuj(s.otworz());
  });
  else pilnuj(s.otworz());
  void agent(zlec);
  void agent((p) => stdio.wykonaj(p, { kto: 'Agent', przerwij: new AbortController().signal }));
  s.zaplanuj(naPoczatku < 0.5 ? 20_000 : 0, () => {
    void czlowiek();
    void program();
  });
  await s.biegnij(CZAS_PRACY_MS);
  praca.koniec = true;

  if (!s.dziala) s.uruchomSerwer();
  Object.assign(siec, { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0 });

  if (zywe().length === 0) pilnuj(s.otworz());

  for (const okno of zywe()) {
    okno.zamrozoneDo = 0;

    for (const kiedy of [1000, 20_000]) s.zaplanuj(kiedy, () => { for (const f of okno.sluchacze.get('focus') ?? []) f(); }, okno);
  }

  await s.biegnij(CISZA_MS);

  await odpowiedzNaPytania();

  if (zywe().length === 0) pilnuj(s.otworz());
  await s.biegnij(CISZA_MS);
  await odpowiedzNaPytania();

  for (const [id, z] of zlecone) {
    if (z.wPamieci) {
      if (z.odpowiedz?.stan === 'zrobiono') zPamieci.push(id);
      continue;
    }

    if (z.odpowiedz === null) zle(`${id} zostało bez odpowiedzi`);

    if (z.wykonano.length > 1) zle(`${id} wykonano ${z.wykonano.length} razy`);

    if (z.odpowiedz?.stan === 'zrobiono' && z.wykonano.length !== 1) zle(`${id} ma odpowiedź „zrobiono”, a nie weszło`);

    if (z.odpowiedz && ['konflikt', 'zajete', 'nic'].includes(z.odpowiedz.stan) && z.wykonano.length > 0) zle(`${id} ma odpowiedź „${z.odpowiedz.stan}”, a weszło`);

    if (z.odpowiedz?.stan === 'odmowa' && !/Nie wiadomo, czy/.test(z.odpowiedz.powod) && z.wykonano.length > 0) zle(`${id} odmówiono („${z.odpowiedz.powod}”), a weszło`);
  }

  const wszystkie = [...s.projekty(), ...zywe().map((o) => jakoBelka(o.strona.dokument().tresc)), ...stdio.wPamieci().map(jakoBelka)];
  const gdziekolwiek = new Set(wszystkie.flatMap(znaki));

  for (const p of wszystkie.filter((q) => (q.agent?.length ?? 0) < NAJDLUZSZY_SLAD)) {
    const wSladzie = new Set((p.agent ?? []).map((z) => z.co));
    const bezSladu = znaki(p).filter((id) => id.startsWith('a-') && !wSladzie.has(id));

    if (bezSladu.length > 0) zle(`„${p.nazwa}” ma zmiany agenta bez śladu: ${bezSladu.join(', ')}`);
  }

  const zaginione = [...wpisane].filter((id) => !cofniete.has(id) && !gdziekolwiek.has(id));

  if (zaginione.length > 0) zle(`zginęła praca człowieka: ${zaginione.join(', ')}`);
  const zgubionePamieci = zPamieci.filter((id) => !gdziekolwiek.has(id));

  if (zgubionePamieci.length > 0) zle(`zginęła praca agenta bez okna: ${zgubionePamieci.join(', ')}`);

  for (const o of zywe()) if (!o.strona.jestZapisany(o.strona.dokument()) && znaki(jakoBelka(o.strona.dokument().tresc)).length > 0) zle(`okno ${o.nr} zostało z niezapisaną pracą`);
  expect(problemy, `ziarno ${ziarno}`).toEqual([]);
  expect(s.bledy, `ziarno ${ziarno}`).toEqual([]);

  return zlecone.size;
}

export function agentILudzie(nazwa: NazwaSieci): void {
  describe(`most i zapis, ${nazwa}`, () => {
    let zlecen = 0;

    beforeAll(async () => { skrypt = await zbudujStrone(); });

    it.each(Array.from({ length: ZIAREN }, (_, i) => OD_ZIARNA + i))('ziarno %i: nic nie ginie i nic nie dzieje się dwa razy', async (ziarno) => { zlecen += await przebieg(ziarno, { ...SIECI[nazwa] }); });
    it('agent naprawdę pracował', () => expect(zlecen / ZIAREN).toBeGreaterThan(5));
  });
}
