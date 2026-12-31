import { describe, expect, it } from 'vitest';
import { GATUNKI_STALI, KLASY_BETONU, Liczba, modelPlyty, type Dokument, type Warstwa } from '@strzemie/silnik';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { miejsceZginania, sladZginania, type SladZginania } from '../../silnik/testy/slad-zginania.ts';
import { sprawdzDroge, type InneWybory, type Obraz } from '../../silnik/testy/sprawdz-droge.ts';
import { DrogaStropu, policzSily, projektZSilami, silySztuki, stropHali, teczkaZRzutu, zalozeniaDomyslne, zPodloga, zWarstwami, type Rzut, type SilySztuki, type SztukaStropu, type Teczka } from '../src/index.ts';

const PODCIAG: SztukaStropu = { element: 'podciag', nr: 0 };

const POSADZKA: readonly Warstwa[] = [{ nazwa: 'Płytki', grubosc: 10, ciezar: 21 }, { nazwa: 'Jastrych', grubosc: 50, ciezar: 21 }, { nazwa: 'Sufit', g: 0.3 }];

function losowyStrop(ziarno: number): Teczka {
  const { miedzy, z } = losowe(ziarno * 15_485_863);
  const [podciag, zebro] = [z([2, 3]), z([2, 3])];
  const rozstaw = miedzy(1.8, 2.6);
  const [szerokosc, dlugosc] = [zebro * miedzy(5, 6.5), podciag * 3 * rozstaw];
  const osieSlupow = Array.from({ length: podciag - 1 }, (_, i) => 3 * (i + 1) * rozstaw);
  const osieZeber = Array.from({ length: 3 * podciag - 1 }, (_, i) => (i + 1) * rozstaw + ((i + 1) % 3 === 0 ? 0 : miedzy(-0.2, 0.2)));
  const rzut: Rzut = { dlugosc: Math.max(dlugosc, szerokosc), szerokosc: Math.min(dlugosc, szerokosc), brzeg: 'sciany', podciagi: dlugosc >= szerokosc ? 'dlugosc' : 'szerokosc', osiePodciagow: Array.from({ length: zebro - 1 }, (_, i) => (szerokosc * (i + 1)) / zebro + miedzy(-0.3, 0.3)), osieSlupow, osieZeber };
  const t = teczkaZRzutu(rzut, { ...zalozeniaDomyslne(), warstwy: z([POSADZKA, [{ nazwa: 'Warstwy podłogi', g: miedzy(0.5, 3) }]]), q: miedzy(2, 7), dzialanie: z(['B', 'E'] as const) });

  return { ...t, ustawienia: { ...t.ustawienia, droga: z(['reakcja', 'pasmo'] as const), skladanie: z(['zajecia', 'uklad'] as const) } };
}

const zPrzeliczonaPodloga = (t: Teczka): Teczka => ({
  ...t, elementy: t.elementy.map((e) => (e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, obciazenia: e.plyta.obciazenia.map((o) => (o.rodzaj === 'liniowe' && o.zeStropu ? zWarstwami(o, o.zeStropu.strop.warstwy) : o)) as typeof e.plyta.obciazenia } } : e)),
});

const nadSztuka = (t: Teczka, { element, nr }: SztukaStropu): readonly SztukaStropu[] => t.polaczenia.filter((p) => p.do.element === element && (p.do.nr ?? 0) === nr).map((p) => ({ element: p.z.element, nr: p.z.nr ?? 0 }));

function sladSztuki(t: Teczka, swoje: SilySztuki): { slad: SladZginania; dokumenty: readonly Dokument[] } | null {
  const { element } = swoje.sztuka;

  if (element.rodzaj === 'plyta') {
    const model = modelPlyty(element.plyta);
    const slad = element.plyta.belka.podpory.every((p) => p.x <= element.plyta.belka.dlugosc) ? sladZginania(model.projekt, model) : null;

    return slad && { slad, dokumenty: [element.plyta, model.projekt] };
  }

  const projekt = projektZSilami(t, swoje);
  const slad = projekt && sladZginania(projekt);

  return slad && { slad, dokumenty: [projekt] };
}

const obraz = (sztuka: SztukaStropu) => (surowy: Teczka): Obraz | null => {
  const t = zPrzeliczonaPodloga(surowy);
  const sily = policzSily(t);
  const swoje = silySztuki(sily, sztuka.element, sztuka.nr);
  const gotowe = swoje && sladSztuki(t, swoje);
  const miejsce = gotowe && miejsceZginania(gotowe.slad);

  if (!miejsce) return null;
  const strop = new DrogaStropu(t, sily);
  const oddane = [sztuka, ...nadSztuka(t, sztuka)].flatMap((q, i) => strop.dostaje(q).map((l, j) => [`${i}.${j} ${'nazwa' in l.pochodzenie ? l.pochodzenie.nazwa : ''}`, l] as const));

  return { liczby: new Map([...gotowe.slad.kroki.map((k) => [k.symbol, Liczba.zKroku(k)] as const), ...oddane]), miejsce, droga: (l) => strop.droga(l, sztuka, ...gotowe.dokumenty) };
};

const WYBORY: readonly InneWybory[] = [
  { sciezka: ['elementy', '2', 'projekt', 'materialy', 'beton'], inne: KLASY_BETONU },
  { sciezka: ['elementy', '2', 'projekt', 'materialy', 'stalPodluzna'], inne: GATUNKI_STALI },
  { sciezka: ['elementy', '1', 'projekt', 'materialy', 'beton'], inne: KLASY_BETONU },
];

const NAD_PODPORA_BEZ_ZRODEL = /^M_\{\\text\{(?:oś|lico|podp)\}\}$/u;

const SZTUKI: readonly SztukaStropu[] = [PODCIAG, { element: 'zebro', nr: 1 }, { element: 'plyta', nr: 0 }];

describe('droga nośności przez cały strop', () => {
  it.each(SZTUKI.flatMap((sztuka) => [1, 2].map((ziarno) => [sztuka.element, ziarno, sztuka] as const)))('%s w stropie %i: zmienia się dokładnie to, co świeci, aż do warstw podłogi', (_, ziarno, sztuka) => {
    const { par, urwane, zapomniane, naDarmo } = sprawdzDroge(losowyStrop(ziarno), obraz(sztuka), WYBORY);

    expect({ zapomniane, naDarmo }).toEqual({ zapomniane: [], naDarmo: [] });
    expect(urwane.filter((n) => !NAD_PODPORA_BEZ_ZRODEL.test(n))).toEqual([]);
    expect(par).toBeGreaterThan(500);
  });

  it('wykorzystanie podciągu w stropie hali prowadzi do grubości jastrychu', () => {
    const { liczby, droga } = obraz(PODCIAG)(zPodloga(stropHali(), { warstwy: POSADZKA })!)!;
    const { dane, urwana } = droga!(liczby.get(String.raw`\frac{M_{Ed}}{M_{Rd}}`)!);

    expect(urwana).toEqual([]);
    expect(dane.map((d) => d.sciezka.join('.'))).toEqual(expect.arrayContaining(['elementy.0.plyta.obciazenia.0.zeStropu.strop.warstwy.1.grubosc', 'elementy.0.plyta.grubosc', 'elementy.1.projekt.przekroj.h', 'polaczenia.5.do.x']));
  });
});
