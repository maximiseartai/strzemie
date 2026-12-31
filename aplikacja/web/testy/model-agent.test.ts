import type vm from 'node:vm';
import type { PolaJson } from '@strzemie/edycja/json';
import { CZEKAJ_NA_CZLOWIEKA_MS, NARZEDZIA, nowePropozycje, type Okno as OknoAgenta } from '@strzemie/narzedzia';
import { nowyProjekt } from '@strzemie/silnik';
import { beforeAll, describe, expect, it } from 'vitest';
import { z as zod } from 'zod';
import type { OknoProgramu } from '../../serwer/src/agent/okno-programu.ts';
import { Swiat, zbudujStrone, type Okno, type Siec } from './symulacja/swiat.ts';

const DOBRA_SIEC: Siec = { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0, najwolniej: 60 };

const OKNO_ZDAZYLO_WSTAC_MS = 3000;

const ZIARNA = [2, 3, 5, 9, 10, 12];

const PRZERWA_NA_KAWE_MS = 10 * 60_000;

const zWynik = zod.object({ wersja: zod.string() });

let skrypt: vm.Script;

beforeAll(async () => { skrypt = await zbudujStrone(); });

interface Rozmowa {
  tekst: string;
  wersja: string;
}

interface Scena {
  readonly s: Swiat;
  readonly okno: Okno;
  readonly siec: Siec;
  readonly wersja: string;
  readonly stary: string;
  readonly agent: OknoAgenta;
}

const naLiscie = (s: Swiat): string[] => s.projekty().map((p) => p.nazwa).toSorted();

const oknoAgenta = (s: Swiat): OknoAgenta => ({ wykonaj: (p) => s.zlec(p) });

function wolaj(agent: OknoAgenta, nazwa: string, argumenty: PolaJson): Rozmowa {
  const r: Rozmowa = { tekst: '', wersja: '' };
  const narzedzie = NARZEDZIA.find((n) => n.nazwa === nazwa);

  if (!narzedzie) throw new Error(`Nie ma narzędzia ${nazwa}.`);
  void narzedzie.wykonaj(argumenty, { okno: agent, propozycje: nowePropozycje(), kto: 'Agent', przerwij: new AbortController().signal }).then(({ wynik }) => { Object.assign(r, { tekst: 'zrobiono', wersja: zWynik.parse(wynik).wersja }); }).catch((e: Error) => { r.tekst = e.message; });

  return r;
}

async function scena(ziarno = 1, dajAgenta: (s: Swiat) => OknoAgenta = oknoAgenta): Promise<Scena> {
  const siec = { ...DOBRA_SIEC };
  const s = new Swiat(skrypt, ziarno, siec);
  const stary = s.magazyn.dodaj({ ...nowyProjekt(), nazwa: 'Stary' }).id;
  const okno = s.otworz();
  await s.biegnij(OKNO_ZDAZYLO_WSTAC_MS);
  okno.strona.zmienProjekt((p) => ({ ...p, nazwa: 'Moja' }));
  okno.strona.zakonczGest();
  await s.biegnij(OKNO_ZDAZYLO_WSTAC_MS);
  const agent = dajAgenta(s);
  const m = s.zlec({ co: 'migawka' });
  await s.biegnij(1000);
  const migawka = await m;

  if (migawka.stan !== 'migawka') throw new Error('Okno nie oddało dokumentu.');

  return { s, okno, siec, stary, agent, wersja: migawka.wersja };
}

describe('usuwanie na zbudowanej stronie, z prawdziwą bazą i siecią', () => {
  it('pytanie znika razem z odliczaniem, także gdy okno jest w tle, a agent słyszy prawdę', async () => {
    const { s, okno, wersja, stary, agent } = await scena();
    const r = wolaj(agent, 'dokument', { wersja, zrob: { co: 'usun', id: stary } });
    await s.biegnij(CZEKAJ_NA_CZLOWIEKA_MS + 1000);
    expect([r.tekst, okno.strona.kliknij('Usuń')]).toEqual([expect.stringMatching(/nie potwierdził.*Nic nie zrobiono/), false]);
    await s.biegnij(PRZERWA_NA_KAWE_MS);
    expect(naLiscie(s)).toEqual(['Moja', 'Stary']);
  });

  it('gdy uśpione okno budzi się po czasie, klik niczego nie usuwa, a agent wcześniej usłyszał, że nie wiadomo', async () => {
    const { s, okno, wersja, stary, agent } = await scena();
    const r = wolaj(agent, 'dokument', { wersja, zrob: { co: 'usun', id: stary } });
    await s.biegnij(2000);
    okno.zamrozoneDo = s.teraz + PRZERWA_NA_KAWE_MS;
    await s.biegnij(PRZERWA_NA_KAWE_MS - 1);
    expect(r.tekst).toMatch(/Nie wiadomo, czy zmiana doszła.*Wywołaj stan i sprawdź/);
    expect(okno.strona.kliknij('Usuń')).toBe(true);
    await s.biegnij(20_000);
    expect(naLiscie(s)).toEqual(['Moja', 'Stary']);
  });

  it.each([
    ['polecenie', 'zgubioneZapytania', ['Moja', 'Stary']],
    ['odpowiedź', 'zgubioneOdpowiedzi', ['Moja']],
  ] as const)('gdy zginie %s, agent słyszy, że nie wiadomo', async (_, co, lista) => {
    const { s, okno, siec, wersja, stary, agent } = await scena();
    const r = wolaj(agent, 'dokument', { wersja, zrob: { co: 'usun', id: stary } });
    await s.biegnij(2000);
    siec[co] = 1;
    okno.strona.kliknij('Usuń');
    await s.biegnij(1);
    siec[co] = 0;
    await s.biegnij(20_000);
    expect([r.tekst, naLiscie(s)]).toEqual([expect.stringMatching(/nie potwierdził usunięcia. Nie wiadomo.*Wywołaj stan i sprawdź/), lista]);
  });

  it('po kliknięciu na czas projekt znika, a agent to wie', async () => {
    const { s, okno, wersja, stary, agent } = await scena();
    const r = wolaj(agent, 'dokument', { wersja, zrob: { co: 'usun', id: stary } });
    await s.biegnij(30_000);
    okno.strona.kliknij('Usuń');
    await s.biegnij(5000);
    expect([r.tekst, naLiscie(s)]).toEqual(['zrobiono', ['Moja']]);
  });
});

describe('praca bez okna przechodzi do okna raz, z prawdziwą siecią', () => {
  async function bezOkna(): Promise<{ s: Swiat; stdio: OknoProgramu; okno: Okno }> {
    const s = new Swiat(skrypt, 3, { ...DOBRA_SIEC });
    s.zatrzymajSerwer('zamknięty');
    const stdio = s.agentStdio();
    const stan = wolaj(stdio, 'stan', {});
    await s.biegnij(1000);

    for (const nazwa of ['Pierwsza', 'Druga']) {
      const r = wolaj(stdio, 'dokument', { wersja: nazwa === 'Pierwsza' ? stan.wersja : ostatnia.wersja, zrob: { co: 'nowy', rodzaj: 'belka', nazwa } });
      await s.biegnij(1000);
      Object.assign(ostatnia, r);
    }

    s.uruchomSerwer();
    const okno = s.otworz();
    await s.biegnij(OKNO_ZDAZYLO_WSTAC_MS);

    return { s, stdio, okno };
  }

  const ostatnia: Rozmowa = { tekst: '', wersja: '' };

  it('okno zasypia w trakcie, agent pyta jeszcze raz, a na liście każda praca jest raz', async () => {
    const { s, stdio, okno } = await bezOkna();
    const pierwszy = wolaj(stdio, 'stan', {});

    for (let i = 0; i < 2000 && okno.strona.dokument().tresc.nazwa !== 'Pierwsza'; i++) await s.biegnij(1);
    okno.zamrozoneDo = s.teraz + 30_000;
    await s.biegnij(40_000);
    expect(pierwszy.tekst).toMatch(/Nie wiadomo|jest już otwarta/);
    const drugi = wolaj(stdio, 'stan', {});
    await s.biegnij(20_000);
    expect([drugi.tekst, naLiscie(s), stdio.wPamieci()]).toEqual(['zrobiono', ['Druga', 'Pierwsza'], []]);
  });

  it('program pada tuż po otwarciu pracy, agent poprawia ją bez okna, a na liście stoi tylko poprawiona', async () => {
    const { s, stdio, okno } = await bezOkna();
    wolaj(stdio, 'stan', {});

    for (let i = 0; i < 4000 && okno.strona.dokument().tresc.nazwa !== 'Druga'; i++) await s.biegnij(1);
    s.zatrzymajSerwer('zabity');
    await s.biegnij(5000);
    const bez = wolaj(stdio, 'stan', {});
    await s.biegnij(1000);
    const poprawka = wolaj(stdio, 'zmien', { wersja: bez.wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: 777 }] });
    await s.biegnij(1000);
    expect(poprawka.tekst).toBe('zrobiono');
    s.uruchomSerwer();
    await s.biegnij(60_000);
    const potem = wolaj(stdio, 'stan', {});
    await s.biegnij(20_000);
    expect([potem.tekst, naLiscie(s), s.projekty().find((q) => q.nazwa === 'Druga')?.przekroj.h, stdio.wPamieci()]).toEqual(['zrobiono', ['Druga', 'Pierwsza'], 777, []]);
  });

  it('dwa narzędzia wołane naraz przenoszą obie prace, każdą raz', async () => {
    const { s, stdio } = await bezOkna();
    const razem = [wolaj(stdio, 'stan', {}), wolaj(stdio, 'stan', {})];
    await s.biegnij(20_000);
    expect([razem.map((r) => r.tekst), naLiscie(s), stdio.wPamieci()]).toEqual([['zrobiono', 'zrobiono'], ['Druga', 'Pierwsza'], []]);
  });
});

describe('kopia i otwieranie na zbudowanej stronie, z prawdziwą bazą i siecią', () => {
  it.each([
    ['odpowiedź', 'zgubioneOdpowiedzi', ['Kopia', 'Moja', 'Stary']],
    ['polecenie', 'zgubioneZapytania', ['Moja', 'Stary']],
  ] as const)('gdy przy kopii zginie %s, agent słyszy, że nie wiadomo', async (_, co, lista) => {
    const { s, siec, wersja, agent } = await scena();
    const r = wolaj(agent, 'dokument', { wersja, zrob: { co: 'kopia', nazwa: 'Kopia' } });
    siec[co] = 1;
    await s.biegnij(400);
    siec[co] = 0;
    await s.biegnij(12_000);
    expect([r.tekst, naLiscie(s)]).toEqual([expect.stringMatching(/nie potwierdził zapisu kopii. Nie wiadomo.*Wywołaj stan i sprawdź/), lista]);
  });

  it.each(ZIARNA)('ziarno %i: otwierasz inną belkę, gdy agent robi kopię, i jego następna zmiana nie wchodzi w nią', async (ziarno) => {
    const { s, okno, wersja, stary, agent } = await scena(ziarno);
    const r = wolaj(agent, 'dokument', { wersja, zrob: { co: 'kopia', nazwa: 'Kopia' } });
    void okno.strona.otworzZapisany(stary);
    await s.biegnij(5000);

    if (r.tekst === 'zrobiono') wolaj(agent, 'zmien', { wersja: r.wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: 777 }] });
    await s.biegnij(5000);
    expect(s.projekty().find((p) => p.nazwa === 'Stary')?.przekroj.h).not.toBe(777);
  });

  it.each(ZIARNA)('ziarno %i: zamykasz okno tuż po tym, jak agent otworzył w nim belkę, i nie słyszy on, że nic nie zrobiono', async (ziarno) => {
    const { s, okno, wersja, agent } = await scena(ziarno, (swiat) => {
      const stdio = swiat.agentStdio();

      return { wykonaj: (p, z) => stdio.wykonaj(p, z) };
    });

    s.otworz();
    await s.biegnij(OKNO_ZDAZYLO_WSTAC_MS);
    const r = wolaj(agent, 'dokument', { wersja, zrob: { co: 'nowy', rodzaj: 'belka', nazwa: 'Od agenta' } });

    for (let i = 0; i < 2000 && okno.strona.dokument().tresc.nazwa !== 'Od agenta'; i++) await s.biegnij(1);
    await s.biegnij(20 + ziarno * 4);
    s.zamknij(okno);
    await s.biegnij(20_000);
    expect(naLiscie(s)).toContain('Od agenta');
    expect(r.tekst).toMatch(/^zrobiono$|jest wykonane.*nie powtarzaj|Nie wiadomo, czy zmiana doszła/);
  });
});
