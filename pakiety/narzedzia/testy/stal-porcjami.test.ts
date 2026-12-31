import { policzonyPretStalowy, stalowe, ustawStalPreta, wynikPretaStalowego } from '@strzemie/edycja/belka-stalowa';
import { nazwaPoRoli, pret, ustawProfil } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { wymagane } from '@strzemie/silnik/wspolne';
import type { Uklad } from '@strzemie/uklady';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { policzStalowe } from '../src/rodzaje/stal-porcjami.ts';
import { rozmowa } from './pomoc.ts';

const OD_RAZU = -1;

const KROK_ZEGARA_MS = 3_000;

function ramaStalowa(q: number): Uklad {
  const u = zbudujZaczatek('pietra');
  const stalowa = ustawProfil(u, new Set(u.prety.map((p) => p.id)), 'HEB 240');

  return { ...stalowa, obciazenia: stalowa.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, q1: q, q2: q } : o)) };
}

const policzone = (u: Uklad): readonly string[] => stalowe(u).flatMap((e) => (policzonyPretStalowy(u, e.id) ? [e.id] : []));

function zegarPrzyspiesza(): void {
  let teraz = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => (teraz += KROK_ZEGARA_MS));
}

afterEach(() => { vi.restoreAllMocks(); });

describe('duża rama stalowa u agenta', () => {
  it('odpowiedź po czasie mówi, ilu prętów brakuje, a reszta liczy się między pytaniami', async () => {
    const u = ramaStalowa(11);
    const wszystkich = stalowe(u).length;

    expect(policzStalowe(u, OD_RAZU)).toMatchObject({ gotowe: [], brakuje: wszystkich });
    await vi.waitFor(() => { expect(policzone(u)).toHaveLength(wszystkich); }, 15_000);
    expect(policzStalowe(u, OD_RAZU)).toMatchObject({ brakuje: 0 });
  });

  it('dopóki brakuje choć jednego pręta, werdykt nie mówi, że rama jest dobra, a po doliczeniu jest taki jak liczony naraz', async () => {
    const u = ramaStalowa(1);
    const { wolaj } = rozmowa(u);
    zegarPrzyspiesza();
    const { werdykt: niepelny } = await wolaj('stan');
    vi.restoreAllMocks();

    expect(niepelny.spelnione).not.toBe(true);
    expect(niepelny.niePoliczono.join(' ')).toMatch(/^Policzono \d+ z \d+ prętów stalowych\. .*zapytaj jeszcze raz/u);

    const { werdykt: pelny } = await wolaj('stan');

    const najgorszy = Math.max(...stalowe(u).flatMap((e) => {
      const w = wynikPretaStalowego(u, e.id);

      return w.ok ? w.sprawdzenia.filter((s) => s.grupa === 'nosnosc').map((s) => s.wytezenie) : [];
    }));

    expect(pelny.niePoliczono).toEqual([]);
    expect(pelny.spelnione).toBe(true);
    expect(pelny.decyduje?.wytezenie).toBeGreaterThanOrEqual(Number(najgorszy.toPrecision(3)));
  });

  it('kroki pręta, do którego kolej jeszcze nie doszła, są od razu', async () => {
    const u = ramaStalowa(13);
    const ostatni = wymagane(stalowe(u).at(-1)?.prety[0], 'ostatni pręt stalowy');
    zegarPrzyspiesza();
    const { kroki = [] } = await rozmowa(u).wolaj('policz', { pytanie: { o: 'kroki', zrodlo: `${ostatni}/stal-ugiecie` } });

    expect(kroki.map((k) => k.symbol)).toEqual(['w', 'w_{max}']);
  });

  it('pręt nazwany tak jak na ekranie ma od razu te same kroki co po id', async () => {
    const u = ramaStalowa(14);
    const element = wymagane(stalowe(u).at(-1), 'ostatni pręt stalowy');
    const pierwszy = pret(u, wymagane(element.prety[0], 'pierwszy pręt elementu'));
    zegarPrzyspiesza();
    const { wolaj } = rozmowa(u);
    const [poNazwie, poId] = [await wolaj('policz', { pytanie: { o: 'kroki', zrodlo: `${nazwaPoRoli(u, pierwszy)}/stal-ugiecie` } }), await wolaj('policz', { pytanie: { o: 'kroki', zrodlo: `${pierwszy.id}/stal-ugiecie` } })];

    expect(poNazwie.kroki?.map((k) => k.symbol)).toEqual(['w', 'w_{max}']);
    expect(poNazwie.kroki).toEqual(poId.kroki);
  });

  it('po zmianie gatunku jednego pręta liczy się tylko on, a zmiana obciążenia liczy wszystko od nowa', () => {
    const u = ramaStalowa(17);
    policzStalowe(u);
    const [pierwszy, ...reszta] = stalowe(u);
    const jeden = wymagane(pierwszy?.prety[0], 'pierwszy pręt stalowy');

    expect(policzone(ustawStalPreta(u, [jeden], { gatunek: 'S355' })).toSorted()).toEqual(reszta.map((e) => e.id).toSorted());
    expect(policzone(ramaStalowa(18))).toEqual([]);
  });

  it('to samo zdanie o wielu prętach jest w odpowiedzi raz', async () => {
    const { werdykt } = await rozmowa(ramaStalowa(5)).wolaj('stan');
    const tresci = werdykt.nieObejmuje.map((n) => n.slice(n.indexOf(': ')));

    expect(new Set(tresci).size).toBe(tresci.length);
    expect(werdykt.nieObejmuje.join(' ')).toMatch(/ i \d+ innych: /u);
  });
});
