import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { zapiszJako } from '../src/api/zapis.ts';
import { dokument, jestBelka, jestPowierzchnia, jestTeczka, jestUkladem } from '../src/stan/dokument.ts';
import { zastosuj } from '../src/prety/zastosuj.ts';
import { useUklad } from '../src/stan/uklad.ts';
import { bezSerweraIOkna, Ekran } from './ruchy-cofania.ts';

function coJest(): string {
  const { tresc } = dokument();

  if (jestTeczka(tresc)) {
    const wymiary = tresc.elementy.map((e) => {
      if (e.rodzaj === 'plyta') return `płyta ${e.plyta.grubosc}`;

      if (e.rodzaj === 'slup') return `słup ${e.slup.przekroj.ksztalt === 'prostokat' ? e.slup.przekroj.h : ''}`;

      return e.id === 'zebro' && e.rodzaj === 'belka' ? `żebro ${e.projekt.przekroj.h}` : '';
    });

    return [tresc.nazwa, ...wymiary.filter((w) => w !== '')].join(', ');
  }

  if (jestUkladem(tresc)) {
    const przekroj = tresc.przekroje.find((q) => q.id === tresc.prety.find((p) => p.id === 'DE')?.przekroj);

    return `${tresc.nazwa}, rygiel ${przekroj?.rodzaj === 'ksztalt' ? przekroj.ksztalt.h : ''}, ${tresc.obciazenia[0]?.nazwa ?? ''}`;
  }

  if (jestPowierzchnia(tresc)) return `${tresc.nazwa}, grubość ${tresc.grubosc}`;

  return jestBelka(tresc) ? `${tresc.nazwa}, wysokość ${tresc.przekroj.h}` : '';
}

const przyciski = (): string => [dokument().mozna.cofnij ? 'Cofnij świeci' : 'Cofnij zgasło', dokument().mozna.ponow ? 'Ponów świeci' : 'Ponów zgasło'].join(', ');

const otwarty = (): string | null => (useUklad.getState().pret ?? useUklad.getState().zeStropu)?.element.id ?? null;

beforeEach(bezSerweraIOkna);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function zebroIPotemNazwa(): Promise<Ekran> {
  const e = new Ekran('strop');
  await e.otworz();
  e.zmien(12);
  e.piszNazwe(1);

  return e;
}

describe('NazwaCofaSiePrzyElemencie', () => {
  it('w otwartym żebrze Cofnij zabiera najpierw nazwę stropu, potem wysokość, i element zostaje na ekranie', async () => {
    const e = await zebroIPotemNazwa();
    e.zatwierdzNazwe();
    e.cofnij();
    expect([coJest(), otwarty()]).toEqual(['Strop hali, płyta 160, żebro 620, słup 350', 'zebro']);
    e.cofnij();
    expect([coJest(), otwarty()]).toEqual(['Strop hali, płyta 160, żebro 500, słup 350', 'zebro']);
  });

  it('Esc w polu nazwy porzuca nazwę, a wysokość żebra zostaje', async () => {
    const e = await zebroIPotemNazwa();
    e.porzucNazwe();
    expect(coJest()).toBe('Strop hali, płyta 160, żebro 620, słup 350');
  });
});

it('NazwaRamyZostaje: nowa nazwa zostaje po następnej zmianie w otwartym ryglu i w kopii pod nową nazwą', async () => {
  const e = new Ekran('rama');
  await e.otworz();
  e.zmien(1);
  e.piszNazwe(1);
  e.zatwierdzNazwe();
  e.zmien(2);
  expect(dokument().tresc.nazwa).toBe('Nazwa 1');
  await zapiszJako('Kopia ramy');
  e.zmien(3);
  expect(dokument().tresc.nazwa).toBe('Kopia ramy');
  e.cofnij();
  e.cofnij();
  expect(dokument().tresc.nazwa).toBe('Kopia ramy');
});

describe('PrzerwanyGestZostawiaPonow', () => {
  it.each(['belka', 'rama', 'strop', 'plyta'] as const)('%s: po cofnięciu, zaczętym gescie i Esc Ponów oddaje cofniętą zmianę', (rodzaj) => {
    const e = new Ekran(rodzaj);
    e.zmien(1);
    const cofniete = coJest();
    e.cofnij();
    e.ciagnij(5);
    e.przerwij();
    e.ponow();
    expect(coJest()).toBe(cofniete);
  });

  it('liczba porzucona w polu belki i nazwa porzucona w polu nazwy nie wracają po Ponów', () => {
    const e = new Ekran('belka');
    e.zmien(1);
    const cofniete = coJest();
    e.cofnij();
    e.ciagnij(5);
    e.porzucWpis();
    e.piszNazwe(7);
    e.porzucNazwe();
    e.ponow();
    expect(coJest()).toBe(cofniete);
  });
});

describe('RuchTamIZPowrotemToNieKrok', () => {
  it.each(['belka', 'plyta', 'rama', 'strop'] as const)('%s: rzecz odłożona na miejsce nie zapala Cofnij, a Ponów zostaje', (rodzaj) => {
    const e = new Ekran(rodzaj);
    e.zmien(1);
    e.cofnij();
    const przed = coJest();
    e.ciagnij(3);
    e.ciagnij(0);
    e.pusc();
    expect([przyciski(), coJest()]).toEqual(['Cofnij zgasło, Ponów świeci', przed]);
  });

  it.each(['rama', 'strop'] as const)('%s: tak samo w otwartym elemencie, także przy pierwszym dotknięciu rygla', async (rodzaj) => {
    const e = new Ekran(rodzaj, { nietkniety: true });
    await e.otworz();
    e.ciagnij(3);
    e.ciagnij(0);
    e.pusc();
    expect(przyciski()).toBe('Cofnij zgasło, Ponów zgasło');
    e.zmien(0);
    expect(przyciski()).toBe('Cofnij zgasło, Ponów zgasło');
  });
});

it('DymekAgentaCofa: Cofnij w dymku zabiera zmianę agenta także po otwarciu żebra', async () => {
  const e = new Ekran('strop');
  await e.agentZmienia(3);
  await e.otworz();
  e.kliknijDymek();
  expect(coJest()).toBe('Strop hali, płyta 160, żebro 500, słup 350');
});

it.each(['pisze nazwę', 'ciągnie wymiar'] as const)('agent czeka, aż człowiek skończy, gdy ten przy otwartym żebrze %s, i oba kroki cofają się osobno', async (co) => {
  const e = new Ekran('strop');
  await e.otworz();
  const naPoczatku = coJest();

  if (co === 'pisze nazwę') e.piszNazwe(1);
  else e.ciagnij(2);
  const wTrakcie = coJest();
  const zmianaAgenta = e.agentZmienia(3);
  await new Promise((gotowe) => { setTimeout(gotowe, 0); });
  expect(coJest()).toBe(wTrakcie);

  if (co === 'pisze nazwę') e.zatwierdzNazwe();
  else e.pusc();
  await zmianaAgenta;
  expect(coJest()).not.toBe(wTrakcie);
  e.cofnij();
  expect(coJest()).toBe(wTrakcie);
  e.cofnij();
  expect(coJest()).toBe(naPoczatku);
});

it('DrugiElementMaSwojKrok: gdy agent otworzy słup przy otwartym żebrze, każda zmiana cofa się osobno', async () => {
  const e = new Ekran('strop');
  await e.otworz();
  e.zmien(12);
  await e.otworz('drugi');
  e.zmien(5);
  e.wroc();
  e.cofnij();
  expect(coJest()).toBe('Strop hali, płyta 160, żebro 620, słup 350');
  e.cofnij();
  expect(coJest()).toBe('Strop hali, płyta 160, żebro 500, słup 350');
});

it.each(['rama', 'strop'] as const)('InnyDokumentNieZmieniaCofania, %s: po otwarciu przykładu i powrocie do otwartego elementu przyciski i kroki są te same', async (rodzaj) => {
  const e = new Ekran(rodzaj);
  await e.otworz();
  e.zmien(2);
  const poZmianie = coJest();
  await e.agentZmienia(3);
  e.zmien(4);
  e.cofnij();
  const przed = [przyciski(), otwarty()];
  await e.otworzPrzykladIWroc();
  expect([przyciski(), otwarty()]).toEqual(przed);
  e.cofnij();
  expect(coJest()).toBe(poZmianie);
});

it('PonowieniePoAgencie: co agent ponowił, a człowiek cofnął w żebrze, to człowiek może ponowić', async () => {
  const e = new Ekran('strop');
  e.zmien(3);
  e.cofnij();
  await e.otworz();
  await e.agent('ponow');
  e.cofnij();
  e.ponow();
  expect(coJest()).toBe('Strop hali, płyta 190, żebro 500, słup 350');
});

it.each([200, 201])('DlugaPracaWElemencieSieDzieli: po %i zmianach w żebrze i zmianie agenta Cofnij dalej zabiera po jednej', async (ile) => {
  const e = new Ekran('strop');
  await e.otworz();

  for (let i = 1; i <= ile; i++) e.zmien(i);
  await e.agentZmienia(3);
  e.cofnij();
  e.cofnij();
  expect(coJest()).toBe(`Strop hali, płyta 160, żebro ${500 + 10 * (ile - 1)}, słup 350`);
});

it('PowrotNieSklejaZmian, PowrotZostawiaPonow: po powrocie na strop cofa się zmiana po zmianie, a cofnięte da się ponowić', async () => {
  const e = new Ekran('strop');
  await e.otworz();

  for (const v of [1, 2, 3]) e.zmien(v);
  e.cofnij();
  e.wroc();
  e.ponow();
  const widziane = [coJest()];

  for (let i = 0; i < 3; i++) {
    e.cofnij();
    widziane.push(coJest());
  }

  expect(widziane).toEqual([530, 520, 510, 500].map((h) => `Strop hali, płyta 160, żebro ${h}, słup 350`));
});

it('Cofnij w dymku podpowiedzi działa także po powrocie z żebra na strop', async () => {
  const e = new Ekran('strop');
  await e.otworz();
  zastosuj((p) => ({ ...p, przekroj: { ...p.przekroj, h: 700 } }), 'Zmieniono wysokość');
  e.wroc();
  e.kliknijDymek();
  expect(coJest()).toBe('Strop hali, płyta 160, żebro 500, słup 350');
});

describe('krok, którego nie widać w otwartym elemencie', () => {
  it('Cofnij i Ponów wracają na strop, żeby było widać, co się zmieniło', async () => {
    const e = new Ekran('strop');
    await e.otworz('drugi');
    e.zmien(3);
    e.wroc();
    await e.otworz();
    e.cofnij();
    expect([coJest(), otwarty()]).toEqual(['Strop hali, płyta 160, żebro 500, słup 350', null]);
  });

  it('gdy nie ma czego cofnąć, element zostaje otwarty', async () => {
    const e = new Ekran('strop');
    await e.otworz();
    e.cofnij();
    expect(otwarty()).toBe('zebro');
  });
});
