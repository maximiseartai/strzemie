import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dokument, jestBelka, jestPowierzchnia, jestTeczka, jestUkladem } from '../src/stan/dokument.ts';
import { zastosuj } from '../src/prety/zastosuj.ts';
import { bezSerweraIOkna, Ekran, widac } from './ruchy-cofania.ts';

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

const przyciski = (): string => [widac().cofnij ? 'Cofnij świeci' : 'Cofnij zgasło', widac().ponow ? 'Ponów świeci' : 'Ponów zgasło'].join(', ');

interface Naruszenie {
  readonly powinno: readonly string[];
  readonly dzis: readonly string[];
}

const NAPRAWIONE = 'Program robi już coś innego niż w dniu, w którym to spisano. Jeżeli robi to, co powinien, przenieś test do zwykłych i skasuj wpis w `znane` w .agents/skills/verify-cofanie/model/opis.json.';

function sprawdz(jest: readonly string[], { powinno, dzis }: Naruszenie): void {
  expect(dzis).not.toEqual(powinno);
  expect(jest, NAPRAWIONE).toEqual(dzis);
}

async function zebroIPotemNazwa(): Promise<Ekran> {
  const e = new Ekran('strop');
  await e.otworz();
  e.zmien(12);
  e.piszNazwe(1);

  return e;
}

const LIMIT_HISTORII = 200;

async function poZmianach(ile: number): Promise<Ekran> {
  const e = new Ekran('strop');
  await e.otworz();

  for (let i = 1; i <= ile; i++) e.zmien(i);
  await e.agentZmienia(3);

  return e;
}

beforeEach(bezSerweraIOkna);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('NazwaCofaSiePrzyElemencie', () => {
  it('otwierasz żebro, zmieniasz jego wysokość, zmieniasz nazwę stropu, cofasz: znika wysokość, a nazwa zostaje', async () => {
    const e = await zebroIPotemNazwa();
    e.zatwierdzNazwe();
    e.cofnij();
    sprawdz([coJest()], { powinno: ['Strop hali, płyta 160, żebro 620, słup 350'], dzis: ['Nazwa 1, płyta 160, żebro 500, słup 350'] });
    e.wroc();
    e.cofnij();
    sprawdz([coJest()], { powinno: ['Strop hali, płyta 160, żebro 500, słup 350'], dzis: ['Nazwa 1, płyta 160, żebro 620, słup 350'] });
  });

  it('otwierasz żebro, zmieniasz jego wysokość, piszesz nazwę i wciskasz Esc: znika wysokość, a nazwa zostaje', async () => {
    const e = await zebroIPotemNazwa();
    e.porzucNazwe();
    sprawdz([coJest()], { powinno: ['Strop hali, płyta 160, żebro 620, słup 350'], dzis: ['Nazwa 1, płyta 160, żebro 500, słup 350'] });
  });

  it('otwierasz żebro i zmieniasz nazwę stropu: Cofnij nie świeci', async () => {
    const e = new Ekran('strop');
    await e.otworz();
    e.piszNazwe(1);
    e.zatwierdzNazwe();
    sprawdz([przyciski()], { powinno: ['Cofnij świeci, Ponów zgasło'], dzis: ['Cofnij zgasło, Ponów zgasło'] });
  });
});

it('NazwaRamyZostaje: otwierasz rygiel, zmieniasz nazwę ramy, zmieniasz rygiel: wraca stara nazwa', async () => {
  const e = new Ekran('rama');
  await e.otworz();
  e.zmien(1);
  e.piszNazwe(1);
  e.zatwierdzNazwe();
  const [poNazwie] = coJest().split(',');
  e.zmien(2);
  sprawdz([poNazwie ?? '', coJest().split(',')[0] ?? ''], { powinno: ['Nazwa 1', 'Nazwa 1'], dzis: ['Nazwa 1', 'Rama piętrowa'] });
});

describe('PrzerwanyGestZostawiaPonow', () => {
  it.each(['rama', 'strop', 'plyta'] as const)('%s: cofasz zmianę, zaczynasz coś ciągnąć, wciskasz Esc i ponawiasz: nic nie wraca', (rodzaj) => {
    const e = new Ekran(rodzaj);
    e.zmien(1);
    const cofniete = coJest();
    e.cofnij();
    const przed = coJest();
    e.ciagnij(5);
    e.przerwij();
    e.ponow();
    sprawdz([coJest()], { powinno: [cofniete], dzis: [przed] });
  });

  it('w belce cofasz, wpisujesz liczbę, wciskasz Esc i ponawiasz: wraca porzucona liczba, a nie cofnięta zmiana', () => {
    const e = new Ekran('belka');
    e.zmien(1);
    e.cofnij();
    e.ciagnij(5);
    e.porzucWpis();
    e.ponow();
    sprawdz([coJest().split(', ')[1] ?? ''], { powinno: ['wysokość 510'], dzis: ['wysokość 550'] });
  });

  it('piszesz nazwę, wciskasz Esc i ponawiasz: wraca porzucona nazwa', () => {
    const e = new Ekran('strop');
    e.piszNazwe(7);
    e.porzucNazwe();
    e.ponow();
    sprawdz([dokument().tresc.nazwa], { powinno: ['Strop hali'], dzis: ['Nazwa 7'] });
  });
});

it.each(['belka', 'plyta', 'rama', 'strop'] as const)('RuchTamIZPowrotemToNieKrok, %s: ciągniesz coś i odkładasz na miejsce: Cofnij świeci, a po kliknięciu nic się nie zmienia', (rodzaj) => {
  const e = new Ekran(rodzaj);
  const przed = coJest();
  e.ciagnij(3);
  e.ciagnij(0);
  e.pusc();
  const swiatla = przyciski();
  e.cofnij();
  sprawdz([swiatla, coJest()], { powinno: ['Cofnij zgasło, Ponów zgasło', przed], dzis: ['Cofnij świeci, Ponów zgasło', przed] });
});

it('DymekAgentaCofa: agent zmienia strop, otwierasz żebro, klikasz Cofnij w dymku: nic się nie dzieje', async () => {
  const e = new Ekran('strop');
  await e.agentZmienia(3);
  await e.otworz();
  expect(e.dymek).toBe(true);
  e.kliknijDymek();
  sprawdz([coJest()], { powinno: ['Strop hali, płyta 160, żebro 500, słup 350'], dzis: ['Strop hali, płyta 190, żebro 500, słup 350'] });
});

it('DrugiElementMaSwojKrok: zmieniasz żebro, agent otwiera słup, zmieniasz słup, wracasz i cofasz: znika praca w obu', async () => {
  const e = new Ekran('strop');
  await e.otworz();
  e.zmien(12);
  await e.otworz('drugi');
  e.zmien(5);
  e.wroc();
  expect(coJest()).toBe('Strop hali, płyta 160, żebro 620, słup 400');
  e.cofnij();
  sprawdz([coJest()], { powinno: ['Strop hali, płyta 160, żebro 620, słup 350'], dzis: ['Strop hali, płyta 160, żebro 500, słup 350'] });
});

describe('InnyDokumentNieZmieniaCofania', () => {
  it('otwierasz rygiel, agent go zmienia, otwierasz przykład i wracasz: Cofnij zgasło', async () => {
    const e = new Ekran('rama');
    await e.otworz();
    await e.agentZmienia(3);
    const przed = przyciski();
    await e.otworzPrzykladIWroc();
    sprawdz([przed, przyciski()], { powinno: ['Cofnij świeci, Ponów zgasło', 'Cofnij świeci, Ponów zgasło'], dzis: ['Cofnij świeci, Ponów zgasło', 'Cofnij zgasło, Ponów zgasło'] });
  });

  it('zmieniasz płytę, otwierasz żebro, otwierasz przykład i wracasz: Cofnij w żebrze zabiera zmianę płyty', async () => {
    const e = new Ekran('strop');
    e.zmien(3);
    await e.otworz();
    const przed = przyciski();
    await e.otworzPrzykladIWroc();
    e.cofnij();
    sprawdz([przed, coJest()], { powinno: ['Cofnij zgasło, Ponów zgasło', 'Strop hali, płyta 190, żebro 500, słup 350'], dzis: ['Cofnij zgasło, Ponów zgasło', 'Strop hali, płyta 160, żebro 500, słup 350'] });
  });
});

it('PonowieniePoAgencie: cofasz zmianę płyty, otwierasz żebro, agent ją ponawia, cofasz: Ponów zgasło', async () => {
  const e = new Ekran('strop');
  e.zmien(3);
  e.cofnij();
  await e.otworz();
  await e.agent('ponow');
  e.cofnij();
  sprawdz([przyciski()], { powinno: ['Cofnij zgasło, Ponów świeci'], dzis: ['Cofnij zgasło, Ponów zgasło'] });
});

describe('DlugaPracaWElemencieSieDzieli', () => {
  it('robisz w żebrze 200 zmian, agent zmienia płytę: Cofnij zgasło', async () => {
    await poZmianach(LIMIT_HISTORII);
    sprawdz([przyciski()], { powinno: ['Cofnij świeci, Ponów zgasło'], dzis: ['Cofnij zgasło, Ponów zgasło'] });
  });

  it('robisz w żebrze 201 zmian, agent zmienia płytę, cofasz dwa razy: znika cała praca w żebrze', async () => {
    const e = await poZmianach(LIMIT_HISTORII + 1);
    e.cofnij();
    e.cofnij();
    sprawdz([coJest()], { powinno: ['Strop hali, płyta 160, żebro 2500, słup 350'], dzis: ['Strop hali, płyta 160, żebro 500, słup 350'] });
  });
});

it('PowrotNieSklejaZmian: otwierasz belkę ze stropu, zmieniasz ją trzy razy, wracasz i cofasz: znikają wszystkie trzy zmiany', async () => {
  const e = new Ekran('strop');
  await e.otworz();

  for (const v of [1, 2, 3]) e.zmien(v);
  e.wroc();
  e.cofnij();
  sprawdz([coJest()], { powinno: ['Strop hali, płyta 160, żebro 520, słup 350'], dzis: ['Strop hali, płyta 160, żebro 500, słup 350'] });
});

it('PowrotZostawiaPonow: zmieniasz belkę ze stropu, cofasz, wracasz: Ponów zgasło', async () => {
  const e = new Ekran('strop');
  await e.otworz();
  e.zmien(1);
  e.cofnij();
  e.wroc();
  sprawdz([przyciski()], { powinno: ['Cofnij zgasło, Ponów świeci'], dzis: ['Cofnij zgasło, Ponów zgasło'] });
});

it('poza modelem: w żebrze klikasz podpowiedź, wracasz na strop i klikasz Cofnij w jej dymku: nic się nie dzieje', async () => {
  const e = new Ekran('strop');
  await e.otworz();
  zastosuj((p) => ({ ...p, przekroj: { ...p.przekroj, h: 700 } }), 'Zmieniono wysokość');
  e.wroc();
  e.kliknijDymek();
  sprawdz([coJest()], { powinno: ['Strop hali, płyta 160, żebro 500, słup 350'], dzis: ['Strop hali, płyta 160, żebro 700, słup 350'] });
});
