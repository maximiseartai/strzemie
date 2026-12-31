import { przesunWezel, wezel } from '@strzemie/edycja/uklad';
import { ID_ZACZATKOW, nietknietyZaczatek, ZACZATKI, zbudujZaczatek, zmienZaczatek } from '@strzemie/edycja/zaczatki';
import { odczytajJson } from '@strzemie/silnik/granica';
import { zUklad, type Uklad } from '@strzemie/uklady';
import { expect, it } from 'vitest';

function zPliku(u: Uklad): Uklad {
  const w = odczytajJson(zUklad, JSON.stringify(u));

  if (!w.ok) throw new Error(w.powod);

  return w.dane;
}

const wymiaryZPliku = (u: Uklad) => nietknietyZaczatek(zPliku(u))?.wartosci;

const KONCE = ID_ZACZATKOW.flatMap((id) => ZACZATKI[id].parametry.flatMap((p) => ('min' in p ? [p.min, p.max] : p.opcje.map((o) => o.wartosc)).map((wartosc) => ({ id, klucz: p.klucz, wartosc }))));

it.each(ID_ZACZATKOW)('%s: konstrukcja wczytana z pliku pamięta, z jakich wymiarów powstała', (id) => {
  const pola = ZACZATKI[id].parametry.map(({ klucz }) => [klucz, ZACZATKI[id].start[klucz]]);

  expect(wymiaryZPliku(zbudujZaczatek(id))).toEqual(Object.fromEntries(pola));
});

it.each(KONCE)('$id, $klucz = $wartosc: po zmianie pola konstrukcja nadal jest wzorem i ma nowy wymiar', ({ id, klucz, wartosc }) => {
  expect(wymiaryZPliku(zmienZaczatek(zbudujZaczatek(id), klucz, wartosc))).toMatchObject({ [klucz]: wartosc });
});

it('zmiana wymiaru zostawia nazwę i ślad agenta', () => {
  const agent = [{ kto: 'Próba', kiedy: '2026-12-31T12:00:00.000Z', co: 'nazwa' }];

  expect(zmienZaczatek({ ...zbudujZaczatek('rama'), nazwa: 'Hala', agent }, 'rozpietosc', 8)).toMatchObject({ nazwa: 'Hala', agent, zaczatek: { wartosci: { rozpietosc: 8 } } });
});

it('kto przesunął węzeł, ten ma już własną konstrukcję, a zmiana wymiaru jej nie nadpisze', () => {
  const u = zbudujZaczatek('rama');
  const moja = przesunWezel(u, 'A', { ...wezel(u, 'A'), x: -0.5 });

  expect(nietknietyZaczatek(moja)).toBeNull();
  expect(zmienZaczatek(moja, 'rozpietosc', 8)).toBe(moja);
});

it.each([
  ['nieznany wzór', { id: 'wieza', wartosci: { wysokosc: 4 } }],
  ['wymiar bez sensu', { id: 'pietra', wartosci: { ...ZACZATKI.pietra.start, pietra: 1e6 } }],
  ['brak wymiaru', { id: 'rama', wartosci: { rozpietosc: 6 } }],
  ['słowo zamiast liczby', { id: 'rama', wartosci: { ...ZACZATKI.rama.start, rozpietosc: 'dużo' } }],
])('plik z innego programu, %s: konstrukcja się otwiera, tylko bez pól', (_, zaczatek) => {
  expect(nietknietyZaczatek(zPliku({ ...zbudujZaczatek('rama'), zaczatek }))).toBeNull();
});

it('rama z pliku szersza, niż pozwala pole, otwiera się bez pól', () => {
  const [wZakresie, zaSzeroka] = [30, 31].map((rozpietosc) => ({ ...ZACZATKI.rama.start, rozpietosc }));

  expect(wymiaryZPliku(zbudujZaczatek('rama', wZakresie))).toMatchObject({ rozpietosc: 30 });
  expect(nietknietyZaczatek(zPliku({ ...zbudujZaczatek('rama', zaSzeroka), zaczatek: { id: 'rama', wartosci: { ...ZACZATKI.rama.start, rozpietosc: 31 } } }))).toBeNull();
});
