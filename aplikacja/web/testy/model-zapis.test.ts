import type vm from 'node:vm';
import { beforeAll, expect, it } from 'vitest';
import { Swiat, zbudujStrone, type Okno } from './symulacja/swiat.ts';

const DOBRA_SIEC = { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0, najwolniej: 60 };

const PRZYCISK_WROC_ZNIKA_PO_MS = 20_000;

let skrypt: vm.Script;

beforeAll(async () => { skrypt = await zbudujStrone(); });

const nazwij = ({ strona }: Okno, nazwa: string): void => {
  strona.zmienProjekt((p) => ({ ...p, nazwa }));
  strona.zakonczGest();
};

it('zmiana zrobiona bez serwera zostaje, gdy ktoś zacznie nową belkę i nie wróci do poprzedniej', async () => {
  const s = new Swiat(skrypt, 1, DOBRA_SIEC);
  const okno = s.otworz();
  await s.biegnij(3000);
  s.zatrzymajSerwer('zabity');
  nazwij(okno, 'Garaż');
  await s.biegnij(3000);
  void okno.strona.nowaBelka();
  await s.biegnij(PRZYCISK_WROC_ZNIKA_PO_MS + 5000);
  s.uruchomSerwer();

  for (let i = 0; i < 3; i++) {
    for (const f of okno.sluchacze.get('focus') ?? []) f();
    await s.biegnij(10_000);
  }

  expect(s.projekty().map((p) => p.nazwa)).toContain('Garaż');
});

it('gdy serwer wróci, zmiana trafia na listę sama, bez klikania w okno', async () => {
  const s = new Swiat(skrypt, 1, DOBRA_SIEC);
  const okno = s.otworz();
  await s.biegnij(3000);
  s.zatrzymajSerwer('zabity');
  nazwij(okno, 'Garaż');
  await s.biegnij(3000);
  s.uruchomSerwer();
  await s.biegnij(60_000);
  expect([s.projekty().map((p) => p.nazwa), okno.strona.useZapis.getState().brak]).toEqual([['Garaż'], null]);
});

async function pytanieOWersje(): Promise<{ s: Swiat; pyta: Okno; moja: string; nowsza: string }> {
  const s = new Swiat(skrypt, 1, DOBRA_SIEC);
  const pierwsza = s.otworz();
  await s.biegnij(3000);
  nazwij(pierwsza, 'Garaż');
  await s.biegnij(3000);
  const druga = s.otworz();
  await s.biegnij(3000);
  nazwij(pierwsza, 'Garaż z pierwszego');
  nazwij(druga, 'Garaż z drugiego');
  await s.biegnij(5000);
  const pyta = [pierwsza, druga].find((o) => o.strona.useZapis.getState().konflikt !== null);

  if (!pyta) throw new Error('Żadne okno nie pyta o wersję.');

  return { s, pyta, moja: pyta.strona.dokument().tresc.nazwa, nowsza: pyta === pierwsza ? 'Garaż z drugiego' : 'Garaż z pierwszego' };
}

it.each([
  ['nowsza', (_: string, nowsza: string) => [nowsza]],
  ['moja', (moja: string) => [moja]],
  ['obie', (moja: string, nowsza: string) => [`${moja} (kopia)`, nowsza]],
] as const)('po wyborze „%s” na liście jest to, co ktoś wybrał, i nic więcej', async (wybor, naLiscie) => {
  const { s, pyta, moja, nowsza } = await pytanieOWersje();
  void pyta.strona.rozwiazKonflikt(wybor);
  await s.biegnij(60_000);
  expect(s.projekty().map((p) => p.nazwa).toSorted()).toEqual(naLiscie(moja, nowsza).toSorted());
});

it('kto wrócił do belki zostawionej bez serwera, nie ma jej na liście dwa razy', async () => {
  const s = new Swiat(skrypt, 1, DOBRA_SIEC);
  const okno = s.otworz();
  await s.biegnij(3000);
  s.zatrzymajSerwer('zabity');
  nazwij(okno, 'Garaż');
  await s.biegnij(3000);
  const wroc = okno.strona.migawka();
  void okno.strona.nowaBelka();
  await s.biegnij(5000);
  wroc();
  nazwij(okno, 'Garaż z tarasem');
  s.uruchomSerwer();
  await s.biegnij(60_000);
  expect(s.projekty().map((p) => p.nazwa)).toEqual(['Garaż z tarasem']);
});
