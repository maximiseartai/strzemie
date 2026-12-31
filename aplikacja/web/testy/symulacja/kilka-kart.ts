import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type vm from 'node:vm';
import type { Projekt } from '@strzemie/silnik';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { otworzMagazyn } from '../../../serwer/src/baza.ts';
import { jestBelka } from '../../src/stan/dokument.ts';
import { Pochodzenie } from './pochodzenie.ts';
import { Swiat, zbudujStrone, type Okno, type Siec } from './swiat.ts';

const ZIAREN = Number(process.env.STRZEMIE_ZIAREN ?? 30);

const OD_ZIARNA = Number(process.env.STRZEMIE_OD_ZIARNA ?? 1);

const RUCHOW = 40;

const CISZA_MS = 40_000;

const WYSOKOSCI = [500, 550, 600] as const;

const NAZWY = ['Garaż', 'Taras'] as const;

const SIECI = {
  'dobra sieć': { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0, najwolniej: 60 },
  'wolna sieć': { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0, najwolniej: 4000 },
  'gubiona sieć': { zgubioneZapytania: 0.08, zgubioneOdpowiedzi: 0.12, najwolniej: 800 },
} satisfies { readonly [nazwa: string]: Siec };

export type NazwaSieci = keyof typeof SIECI;

const zmien = ({ strona }: Okno, f: (q: Projekt) => Projekt): void => {
  strona.zmienProjekt(f);
  strona.zakonczGest();
};

interface Przebieg {
  readonly problemy: readonly string[];
  readonly slad: readonly string[];
  readonly pytania: number;
  readonly falszywe: number;
}

async function przebieg(skrypt: vm.Script, ziarno: number, siec: Siec, noszona: BazaNoszona | null = null): Promise<Przebieg> {
  const s = new Swiat(skrypt, ziarno, siec, noszona?.tu);
  const p = new Pochodzenie(s);
  const zywe = (): Okno[] => s.okna.filter((o) => o.zyje);
  const jeden = <T>(z: readonly T[]): T => z[Math.floor(s.los() * z.length)]!;

  const naWysokosc = (okno: Okno): void => {
    const h = jeden(WYSOKOSCI);
    zmien(okno, (q) => (q.przekroj.h === h ? q : { ...q, przekroj: { ...q.przekroj, h } }));
  };

  const naNazwe = (okno: Okno): void => {
    const nazwa = jeden(NAZWY);
    zmien(okno, (q) => (q.nazwa === nazwa ? q : { ...q, nazwa }));
  };

  const odswiez = (okno: Okno): void => {
    p.zamknij(okno);
    p.otworz(okno.sesja);
  };

  const RUCHY: readonly (readonly [waga: number, ruch: (okno: Okno) => void | Promise<void>])[] = [
    [9, naWysokosc], [3, naNazwe], [2, (o) => o.strona.cofnijNaEkranie()], [1, odswiez], [1, (o) => p.zamknij(o)], [3, () => { if (zywe().length < 3) p.otworz(); }], [1, (o) => { for (const f of o.sluchacze.get('focus') ?? []) f(); }],
  ];

  const ruchy = [...RUCHY, ...(noszona ? [[1, () => skopiujBaze(s, p, noszona)], [1, () => podmienBaze(s, p, noszona, jeden(WYSOKOSCI))]] as const : [])].flatMap(([waga, ruch]) => Array.from({ length: waga }, () => ruch));
  p.otworz();
  await s.biegnij(2000);

  for (let i = 0; i < RUCHOW; i++) {
    const okna = zywe();
    const okno = jeden(okna);

    if (okna.length === 0) p.otworz();
    else if (okno.strona.useZapis.getState().konflikt) p.odpowiedz(okno, jeden(['moja', 'nowsza', 'obie'] as const));
    else await jeden(ruchy)(okno);
    await s.biegnij(Math.floor(s.los() ** 2 * 4000));
  }

  Object.assign(siec, { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0 });

  if (zywe().length === 0) p.otworz();

  for (let i = 0; i < 6; i++) {
    for (const okno of zywe()) {
      p.odpowiedz(okno, 'obie');

      for (const f of okno.sluchacze.get('focus') ?? []) f();
    }

    await s.biegnij(CISZA_MS);
  }

  p.podsumuj();
  s.magazyn.zamknij();

  return { problemy: [...p.problemy, ...s.bledy.map(String)], slad: p.slad, pytania: p.pytania, falszywe: p.falszywePytania };
}

interface BazaNoszona {
  readonly tu: string;
  readonly tam: string;
}

async function skopiujBaze(s: Swiat, p: Pochodzenie, { tu, tam }: BazaNoszona): Promise<void> {
  await s.przyZamknietejBazie(tu, () => copyFileSync(tu, tam));
  p.skopiowanoBaze();
}

async function podmienBaze(s: Swiat, p: Pochodzenie, { tu, tam }: BazaNoszona, h: number): Promise<void> {
  if (!existsSync(tam)) return;
  const obca = otworzMagazyn(tam);

  const zmienione = obca.lista().flatMap(({ id }) => {
    const w = obca.odczytaj(id);

    if (!w || !jestBelka(w.projekt)) return [];
    const projekt = { ...w.projekt, przekroj: { ...w.projekt.przekroj, h } };
    const { stan } = obca.zapisz(id, w.rewizja, projekt, { odmiana: `inny-komputer-${Math.floor(s.los() * 1e9)}`, przodkowie: w.odmiana === undefined ? [] : [w.odmiana] });

    return stan === 'zapisano' ? [{ id, rewizja: w.rewizja + Number(w.projekt.przekroj.h !== h), projekt }] : [];
  });

  obca.zamknij();
  await s.przyZamknietejBazie(tu, () => copyFileSync(tam, tu));
  p.podmienionoBaze(zmienione);
}

export function kilkaKartZNoszonaBaza(): void {
  describe('kilka kart, a plik z bazą wędruje między komputerami', () => {
    let skrypt: vm.Script;
    let katalog: string;

    beforeAll(async () => {
      skrypt = await zbudujStrone();
      katalog = mkdtempSync(join(tmpdir(), 'strzemie-noszona-'));
    });
    afterAll(() => rmSync(katalog, { recursive: true, force: true }));

    it.each(Array.from({ length: ZIAREN }, (_, i) => OD_ZIARNA + i))('ziarno %i: zmiana z innego komputera nie znika bez pytania', async (ziarno) => {
      const { problemy, slad } = await przebieg(skrypt, ziarno, { ...SIECI['dobra sieć'] }, { tu: join(katalog, `${ziarno}.db`), tam: join(katalog, `${ziarno}-tam.db`) });
      expect(problemy, slad.join('\n')).toEqual([]);
    });
  });
}

export function kilkaKart(siec: NazwaSieci): void {
  describe(`kilka kart, w których te same wartości wracają, ${siec}`, () => {
    let skrypt: vm.Script;

    beforeAll(async () => { skrypt = await zbudujStrone(); });

    it.each(Array.from({ length: ZIAREN }, (_, i) => OD_ZIARNA + i))('ziarno %i: niczyja zmiana nie znika bez pytania i nie ma podwójnych wpisów', async (ziarno) => {
      const { problemy, slad } = await przebieg(skrypt, ziarno, { ...SIECI[siec] });
      expect(problemy, slad.join('\n')).toEqual([]);
    });
  });
}
