import { zPolaJson } from '@strzemie/edycja/json';
import { wczytajSaf, wczytajStr } from '@strzemie/wymiana';
import { expect, it } from 'vitest';
import { oknoWPamieci, type OknoWPamieci, type Polecenie } from '../src/index.ts';
import { nowyDokument, type RodzajNowego } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

function zPlikiem(rodzaj: RodzajNowego) {
  const okno = oknoWPamieci(nowyDokument(rodzaj, {}, undefined), 'okno', false);
  const pobrane: Extract<Polecenie, { co: 'pobierz' }>[] = [];

  const zapisujace: OknoWPamieci = { ...okno, tresc: okno.tresc, wykonaj: async (p, kto) => {
    if (p.co !== 'pobierz') return okno.wykonaj(p, kto);
    pobrane.push(p);

    return { stan: 'zrobiono', wersja: p.wersja };
  } };

  return { ...rozmowa(undefined, zapisujace), bajty: () => new Uint8Array(Buffer.from(pobrane.at(-1)!.plik.base64, 'base64')) };
}

it('rama z temperaturą idzie do Robota i wraca z tymi samymi prętami, a uwagi mówią, co wpisać ręką', async () => {
  const { zmien, wolaj, bajty } = zPlikiem('rama');
  await zmien({ co: 'dodaj', rodzaj: 'obciazenie', dane: { prety: ['CD'], rownomierna: 25 } });
  const { plik, uwagi } = await wolaj('oddaj', { format: 'str' });
  expect(plik).toMatch(/\.str$/);
  expect(uwagi.filter((u) => u.startsWith('Do wpisania w Robocie ręką: temperatura'))).toHaveLength(1);
  expect(uwagi.some((u) => u.includes('nie ma śladu, co zmienił agent AI'))).toBe(true);
  const wrocila = wczytajStr(bajty());
  expect(wrocila.ok && wrocila.wartosc.uklad.prety.length).toBe(3);
});

it('SAF od agenta ma kombinację RAZEM, o której mówi jego uwaga', async () => {
  const { wolaj, bajty } = zPlikiem('rama_projektu');
  const { uwagi } = await wolaj('oddaj', { format: 'saf' });
  expect(uwagi.some((u) => u.includes('RAZEM'))).toBe(true);
  const wrocila = await wczytajSaf(bajty());
  expect(zPolaJson.parse(wrocila)).toMatchObject({ ok: true });
  expect(JSON.stringify(wrocila)).toContain('RAZEM');
});

it('strop do Robota nie idzie i mówi, co idzie', async () => {
  const { blad } = zPlikiem('strop');
  expect(await blad('oddaj', { format: 'str' })).toMatch(/idzie belka albo konstrukcja z prętów/);
});
