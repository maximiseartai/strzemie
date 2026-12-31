import { czyPozar } from '@strzemie/silnik';
import { expect, it } from 'vitest';
import { dobierzStrop, policzSily, przelicz, projektZSilami, silySztuki, stanElementu, stropHali, zTeczka, type Teczka, type WynikElementu } from '../src/index.ts';
import { zmienElement } from './pomoc.ts';

const zKlasa = (odpornosc: NonNullable<Teczka['ustawienia']['odpornosc']>, t = stropHali()): Teczka => ({ ...t, ustawienia: { ...t.ustawienia, odpornosc } });
const pozary = (w: WynikElementu) => w.wersje.flatMap(({ wynik }) => (!wynik?.ok ? [] : 'analiza' in wynik ? wynik.analiza.sprawdzenia : wynik.wynik.sprawdzenia)).filter((s) => czyPozar(s.id));

it('jedna klasa dla stropu dochodzi do płyty, belek i słupa, a stopy nie dotyczy', () => {
  const { sprawdzone } = przelicz(zKlasa(60));
  const czego = (id: string) => [...new Set(pozary(sprawdzone.get(id)!).map((s) => s.id))];
  expect(czego('plyta')).toEqual(['pozar-plyta']);
  expect(czego('zebro')).toContain('pozar-tablica');
  expect(czego('slup')).toEqual(['pozar-slup']);
  expect(czego('stopa')).toEqual([]);
  expect([...przelicz(stropHali()).sprawdzone.values()].flatMap(pozary)).toEqual([]);
});

it('strop hali ma REI 60, a przy REI 120 płyta jest za cienka', () => {
  const stan = (t: Teczka, id: string) => { const p = przelicz(t); return stanElementu(t, p.sily, p.sprawdzone, id).stan; };
  for (const id of ['plyta', 'zebro', 'podciag', 'slup']) expect(stan(zKlasa(60), id), id).toBe('policzony');
  expect(stan(zKlasa(120), 'plyta')).toBe('przekroczony');
});

it('zmiana klasy unieważnia sprawdzenia, a nie siły', () => {
  const przed = przelicz(stropHali());
  const t = zKlasa(60, przed.teczka);
  expect(stanElementu(t, policzSily(t), przed.sprawdzone, 'plyta')).toEqual({ stan: 'nieaktualny', powod: 'Zmieniła się odporność ogniowa.' });
});

it('klasa wpisana w samej belce jest ważniejsza niż ta ze stropu', () => {
  const t = zKlasa(60, zmienElement(stropHali(), 'zebro', (e) => (e.rodzaj === 'belka' ? { ...e, projekt: { ...e.projekt, pozar: { wymagana: 120, strony: 'trzy', kruszywo: 'wapienne', stalNaZimno: null, wilgotnosc: 1.5, oslona: 0 } } } : e)));
  const zebro = projektZSilami(t, silySztuki(policzSily(t), 'zebro')!)!;
  const podciag = projektZSilami(t, silySztuki(policzSily(t), 'podciag')!)!;
  expect([zebro.pozar?.wymagana, zebro.pozar?.kruszywo, podciag.pozar?.wymagana]).toEqual([120, 'wapienne', 60]);
});

it('dobór nie gubi klasy, a stary zapis bez niej czyta się bez zmian', () => {
  expect(dobierzStrop(zKlasa(60), 'prety').ustawienia.odpornosc).toBe(60);
  expect(zTeczka.parse(JSON.parse(JSON.stringify(stropHali()))).ustawienia).toEqual({ droga: 'reakcja', skladanie: 'zajecia' });
  expect(zTeczka.safeParse({ ...stropHali(), ustawienia: { droga: 'reakcja', skladanie: 'zajecia', odpornosc: 45 } }).success).toBe(false);
});
