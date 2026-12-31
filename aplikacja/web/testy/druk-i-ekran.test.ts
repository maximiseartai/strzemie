import { createElement, Fragment, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { dwieDrogi, miejscaWymiarowania, pretyGorneWPrzesle, wymiarujPlyte, wymiarujZginanie, type Krok } from '@strzemie/silnik';
import type { Plyta } from '@strzemie/powierzchnie';
import { stropHali } from '@strzemie/strop';
import type { ElementUkladu, Uklad } from '@strzemie/uklady';
import { belkaStalowaNaStart, elementStaliPreta, wynikPretaStalowego, zeStala } from '@strzemie/edycja/belka-stalowa';
import { KLIMAT_NA_POCZATEK } from '@strzemie/edycja/klimat';
import { zmienZbrojenie } from '@strzemie/edycja/slup';
import { zeStopaRamy } from '@strzemie/edycja/stopa';
import { ustawProfil } from '@strzemie/edycja/uklad';
import { miejscaZbrojeniaRygla } from '@strzemie/edycja/wymiarowanie-rygla';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { licz, podpowiedz } from '@strzemie/edycja/powierzchnia-wynik';
import { plytaKwadratowa, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { ArkuszKlimatu } from '../src/klimat/Arkusz.tsx';
import { useKlimat } from '../src/klimat/stan.ts';
import { NAZWA_DROGI } from '../src/obliczenia/drogi.ts';
import ObliczeniaBelki from '../src/obliczenia/index.tsx';
import { zapiszWynik } from '../src/obliczenia/zapis.ts';
import type { DokumentOpisu } from '../src/opis/Dokument.tsx';
import { dokumentStropu } from '../src/opis/index.tsx';
import { dokumentRamy } from '../src/opis/rama/index.tsx';
import { dokumentPowierzchni } from '../src/opis/powierzchnia/index.tsx';
import { opisPowierzchni } from '../src/opis/powierzchnia/tresc.ts';
import { opisRamy } from '../src/opis/rama/tresc.ts';
import { opisStropu } from '../src/opis/tresc.ts';
import { ObliczeniaPowierzchni } from '../src/powierzchnia/Obliczenia.tsx';
import { useWynik } from '../src/powierzchnia/wynik.ts';
import ObliczeniaSlupa from '../src/slup/Obliczenia.tsx';
import { Obliczenia as ObliczeniaStali } from '../src/stal/Obliczenia.tsx';
import { analizaProjektu, jestPlyta } from '../src/stan/analiza.ts';
import { otworzPowierzchnie } from '../src/stan/powierzchnia.ts';
import { useProjekt } from '../src/stan/projekt.ts';
import { otworzTeczke } from '../src/stan/teczka.ts';
import { otworzUklad, pokazSlup, pokazStope, useUklad, zamknijElement, zamknijUklad } from '../src/stan/uklad.ts';
import { useWidok } from '../src/stan/widok.ts';
import { Obliczenia as ObliczeniaStopy } from '../src/stopa/Obliczenia.tsx';
import { otworzElement } from '../src/teczka/otworz.ts';
import { otwartyPret, otworzRygiel } from '../src/uklad/otwarty-pret.ts';

const KROK = /encoding="application\/x-tex">([^<]*?) =<\/annotation>.*?<(?:b|strong)\b[^>]*>(?:<span[^>]*>)?([^<]*)/gsu;

const liczby = (html: string): ReadonlySet<string> => new Set([...html.matchAll(KROK)].map(([, symbol, wynik]) => `${symbol} = ${wynik}`));

const DZIAL = /data-(?:sprawdzenie|rozdzial)="([^"]+)"/gu;

function narysuj(Ekran: ComponentType): string {
  const otwarty = (sprawdzenie: string | null): string => {
    useWidok.setState({ sprawdzenie });

    return renderToStaticMarkup(createElement(Ekran));
  };

  const obejrzane = new Map<string, string>();
  const doObejrzenia = [...otwarty(null).matchAll(DZIAL)].map(([, id]) => id!);

  for (const id of doObejrzenia) {
    if (obejrzane.has(id)) continue;
    const html = otwarty(id.replaceAll('&quot;', '"'));
    obejrzane.set(id, html);
    doObejrzenia.push(...[...html.matchAll(DZIAL)].map(([, nowy]) => nowy!));
  }

  return [...obejrzane.values()].join('');
}

const wydrukuj = ({ czesci }: DokumentOpisu): ReadonlyMap<string, string> => new Map(czesci.map(({ id, sekcje }) =>
  [id, [true, false].map((pelne) => renderToStaticMarkup(createElement(Fragment, null, sekcje({ pelne, zapisLiter: 'mi', wybrane: new Set([id]) }).map((s) => createElement(Fragment, { key: s.klucz }, s.tresc))))).join('')]));

const plytaNaSlupach = (): Plyta => ({
  ...plytaKwadratowa(), grubosc: 220, podpory: ([[0.2, 0.2], [5.8, 0.2], [5.8, 5.8], [0.2, 5.8], [3, 3]] as const).map(([x, y], i) => ({ id: `P${i + 1}`, rodzaj: 'slup', x, y, a: 300, b: 300, ugiecie: 'zablokowany' })),
  otwory: [{ id: 'O1', ksztalt: 'kolo', x: 3.5, y: 3, r: 0.15 }],
  obciazenia: [...plytaKwadratowa().obciazenia, { id: 'F', rodzaj: 'sila', przypadek: 'z1', x: 1.5, y: 1.5, P: 60 }],
});

const plytaZeSciana = (): Plyta => ({ ...plytaKwadratowa(), podpory: [...plytaKwadratowa().podpory, { id: 'S', rodzaj: 'linia', a: { x: 3.7, y: 0 }, b: { x: 3.2, y: 6 }, ugiecie: 'zablokowany' }], obciazenia: [{ id: 'q1', rodzaj: 'powierzchniowe', przypadek: 'z1', q: 60 }] });

const ArkuszNaKomputerze = () => createElement(ArkuszKlimatu, { telefon: false });

beforeEach(() => {
  zamknijUklad();
  useWidok.setState({ sprawdzenie: null });
});

function zaprojektowana(): Uklad {
  const rama = zbudujZaczatek('projekt');
  const { poczatek, doUkladu } = otwartyPret(rama, 'DE');
  const zRyglem = doUkladu({ ...poczatek, zbrojenie: { ...poczatek.zbrojenie, prety: poczatek.zbrojenie.prety.map((g) => ({ ...g, liczba: g.liczba + 1 })) } });

  return zeStopaRamy(zmienZbrojenie(zRyglem, 'BE', (z) => ({ ...z, otulina: z.otulina + 5 })), 'B');
}

const zapisane = (kroki: readonly Krok[]): string[] => kroki.map((k) => `${k.symbol} = ${zapiszWynik(k.wynik, k.jednostka)}`);

interface DoWybrania {
  readonly nazwa: string;
  readonly kroki: readonly Krok[];
}

const poWybraniu = (ekran: string, wiersze: readonly DoWybrania[]): string[] => wiersze.flatMap(({ nazwa, kroki }) => (ekran.includes(`>${nazwa}</button>`) ? zapisane(kroki) : []));

function ekranBelki(id: string | null): ReadonlySet<string> {
  const ekran = narysuj(ObliczeniaBelki);
  const { projekt } = useProjekt.getState();
  const wynik = analizaProjektu(projekt);
  const { uklad } = useUklad.getState();

  if (!wynik.ok) return new Set();
  const { model, analiza } = wynik;
  const zRamy = uklad && id !== null ? miejscaZbrojeniaRygla(uklad, id, projekt.parametry) : null;
  const plyty = jestPlyta(wynik) ? wymiarujPlyte(wynik) : [];
  const gora = jestPlyta(wynik) ? pretyGorneWPrzesle(wynik) : [];

  const miejsca = (zRamy ?? miejscaWymiarowania(model)).flatMap((m): DoWybrania[] => {
    const w = plyty.find((q) => q.nazwa === m.nazwa) ?? wymiarujZginanie(model, analiza, m.strona, m, 'sily' in m ? m.sily : undefined);

    return w ? [{ nazwa: m.nazwa, kroki: w.kroki }] : [];
  });

  const drogi = dwieDrogi(wynik).flatMap((d): DoWybrania[] => (d.uproszczona ? [{ nazwa: `${NAZWA_DROGI[d.rodzaj]}, ${d.gdzie}`, kroki: d.uproszczona.kroki }] : []));

  return new Set([...liczby(ekran), ...poWybraniu(ekran, [...miejsca, ...gora, ...drogi])]);
}

function ekranElementu(u: Uklad, e: ElementUkladu): ReadonlySet<string> {
  switch (e.rodzaj) {
    case 'stopa':
      pokazStope(e.wezel);

      return liczby(narysuj(ObliczeniaStopy));
    case 'slup':
      pokazSlup(e.prety[0]!);

      return liczby(narysuj(ObliczeniaSlupa));
    case 'belka': {
      otworzRygiel(e.prety[0]!);
      const ekran = ekranBelki(e.prety[0]!);
      zamknijElement();

      return ekran;
    }

    case 'belkaStalowa': {
      const b = wynikPretaStalowego(u, e.id);

      return b.ok ? liczby(narysuj(() => createElement(ObliczeniaStali, { b }))) : new Set();
    }

    default:
      return e satisfies never;
  }
}

const brakuje = (druk: string | undefined, ekran: ReadonlySet<string>): string[] => [...liczby(druk ?? '')].filter((liczba) => !ekran.has(liczba));

describe('każda liczba z druku stoi też na ekranie', () => {
  it('rama z klimatem, zaprojektowany rygiel, słup i stopa', () => {
    const u = { ...zaprojektowana(), klimat: KLIMAT_NA_POCZATEK };
    otworzUklad(u);
    const druk = wydrukuj(dokumentRamy(opisRamy(u)));
    const elementy = u.elementy ?? [];

    const ekrany = new Map(elementy.map((e) => [e.id, ekranElementu(u, e)]));

    expect(elementy.map((e) => e.rodzaj).toSorted()).toEqual(['belka', 'slup', 'stopa']);

    for (const { id, rodzaj } of elementy) {
      expect(liczby(druk.get(id)!).size, rodzaj).toBeGreaterThan(80);
      expect(brakuje(druk.get(id), ekrany.get(id)!), rodzaj).toEqual([]);
    }

    const uklady = [...new Set(druk.get('rama')!.match(/\b(?:SN|WIATR)\d+\b/gu))];

    const klimat = uklady.map((wybrany) => {
      useKlimat.setState({ wybrany });

      return narysuj(ArkuszNaKomputerze);
    }).join('');

    expect(uklady.length).toBeGreaterThan(5);
    expect(brakuje(druk.get('rama'), new Set([...liczby(klimat), ...[...ekrany.values()].flatMap((e) => [...e])]))).toEqual([]);
  });

  it('belka stalowa', () => {
    const u = belkaStalowaNaStart();
    otworzUklad(u);
    const druk = [...wydrukuj(dokumentRamy(opisRamy(u))).values()].join('');
    const [e] = u.elementy ?? [];

    expect(e?.rodzaj).toBe('belkaStalowa');
    expect(liczby(druk).size).toBeGreaterThan(20);
    expect(brakuje(druk, ekranElementu(u, e!))).toEqual([]);
  });

  it.each([['rama', ustawProfil(zbudujZaczatek('rama'), new Set(zbudujZaczatek('rama').prety.map((p) => p.id)), 'HEB 240')], ['kratownica', zbudujZaczatek('kratownica')]] as const)('pręty stalowe, %s', (_, rama) => {
    for (const p of rama.prety.slice(0, 3)) {
      const element = elementStaliPreta(rama, p.id) ?? expect.fail(`pręt ${p.id} nie jest ze stali`);
      const { u, e } = zeStala(rama, element);
      const druk = wydrukuj(dokumentRamy(opisRamy(u))).get(e.id);

      expect(liczby(druk ?? '').size, p.id).toBeGreaterThan(12);
      expect(brakuje(druk, ekranElementu(u, e)), p.id).toEqual([]);
    }
  });

  it('strop hali: płyta, żebro, podciąg, słup i stopa', () => {
    const t = stropHali();
    otworzTeczke(t);
    const druk = wydrukuj(dokumentStropu(opisStropu(t)));

    for (const { id, rodzaj } of t.elementy) {
      otworzElement(id);
      const ekran = rodzaj === 'stopa' ? liczby(narysuj(ObliczeniaStopy)) : rodzaj === 'slup' ? liczby(narysuj(ObliczeniaSlupa)) : ekranBelki(null);
      zamknijElement();
      expect(liczby(druk.get(id)!).size, id).toBeGreaterThan(50);
      expect.soft(brakuje(druk.get(id), ekran), id).toEqual([]);
    }
  });

  it.each([['płyta', plytaKwadratowa], ['płyta na słupach, z otworem i siłą', plytaNaSlupach], ['płyta ze ścianą w środku', plytaZeSciana], ['ściana z oknem', scianaZOknem]] as const)('%s', (_, wzor) => {
    const p = wzor();
    const wynik = licz({ powierzchnia: p, wReku: false, gestosc: 1, kratownica: true, kombinacje: null });
    otworzPowierzchnie(p);
    useWynik.setState({ wynik, podpowiedz: p.praca === 'tarcza' ? { z: p, wynik: podpowiedz(p) } : null });
    const druk = [...wydrukuj(dokumentPowierzchni(opisPowierzchni(p, wynik))).values()].join('');

    expect(liczby(druk).size).toBeGreaterThan(2);
    expect(brakuje(druk, liczby(narysuj(ObliczeniaPowierzchni)))).toEqual([]);
  });
});
