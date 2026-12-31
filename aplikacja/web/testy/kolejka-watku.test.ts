import { afterEach, describe, expect, it, vi } from 'vitest';

import { kolejkaKawalkow, kolejkaPuli, kolejkaWatku, type Odpowiedz } from '../src/stan/kolejka-watku.ts';
import { odpowiadaj, odpowiadajKawalkami, type LiczyDalej } from '../src/stan/pracownik.ts';
import { NAJDLUZSZA_CISZA_MS } from '../src/stan/wykonawcy.ts';
import { pracownikWTescie, reczneWatki } from './reczny-watek.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

interface Umowa {
  readonly pytanie: string;
  readonly odpowiedz: string;
}

const wynik = (pytanie: string): string => `wynik ${pytanie}`;

const skrot = ({ stan, wynik: w }: Odpowiedz<string>): string => `${stan} ${w}`;

function nowaKolejka() {
  const watki = reczneWatki<string, string>();

  return { watki, kolejka: kolejkaWatku<Umowa>(() => new Worker('')) };
}

interface Pytajacy {
  readonly nr: number;
  readonly id: symbol;
  readonly odpowiedzi: Odpowiedz<string>[];
  ostatnie: string;
}

const nowyPytajacy = (nr: number): Pytajacy => ({ nr, id: Symbol(nr), ostatnie: '', odpowiedzi: [] });

function losy(ziarno: number): (ponizej: number) => number {
  let stan = ziarno;

  return (ponizej) => {
    stan = (stan * 48_271) % 2_147_483_647;

    return stan % ponizej;
  };
}

describe('jedna kolejka do wątku', () => {
  it.each(Array.from({ length: 60 }, (_, i) => i + 1))('przy losowej kolejności %i, z awariami i odejściami, każdy kończy z odpowiedzią na swoje ostatnie pytanie', (ziarno) => {
    const { kolejka, watki } = nowaKolejka();
    const los = losy(ziarno);
    const pytajacy = Array.from({ length: 2 + los(3) }, (_, nr) => nowyPytajacy(nr));

    for (let krok = 0; krok < 60; krok++) {
      const kto = pytajacy[los(pytajacy.length)] ?? expect.fail('nie ma kogo zapytać');
      const co = los(8);

      if (co < 4) {
        const pytanie = `${los(2) === 0 ? 'wspólne' : kto.nr}/${los(4)}`;
        kto.ostatnie = pytanie;
        kto.odpowiedzi.length = 0;
        kolejka.zapytaj(kto.id, pytanie, (o) => {
          kto.odpowiedzi.push(o);

          if (o.stan === 'nieudane') expect(kto.ostatnie, 'zdanie o porażce przy cudzym pytaniu').toBe(pytanie);
        });
      } else if (co === 4) {
        kto.ostatnie = '';
        kto.odpowiedzi.length = 0;
        kolejka.odwolaj(kto.id);
      } else if (watki.czekaja().length > 0) {
        if (co === 5) watki.liczacy().wywrocSie();
        else watki.liczacy().oddaj(wynik);
      }
    }

    while (watki.czekaja().length > 0) watki.liczacy().oddaj(wynik);

    for (const { ostatnie, odpowiedzi } of pytajacy) {
      const ostatnia = odpowiedzi.at(-1);

      expect(ostatnia?.stan === 'nieudane' ? 'nieudane' : ostatnia?.wynik).toBe(ostatnie === '' ? undefined : ostatnia?.stan === 'nieudane' ? 'nieudane' : wynik(ostatnie));
    }

    expect(watki.zywe().length).toBeLessThanOrEqual(1);
  });

  it('w trakcie ruchu ręki liczy pierwsze i ostatnie pytanie, a te po drodze przepadają', () => {
    const { kolejka, watki } = nowaKolejka();
    const odpowiedzi: string[] = [];
    const reka = Symbol('ręka');

    for (const pytanie of ['a', 'b', 'c', 'd']) kolejka.zapytaj(reka, pytanie, (o) => void odpowiedzi.push(skrot(o)));

    while (watki.czekaja().length > 0) watki.liczacy().oddaj(wynik);

    expect(odpowiedzi).toEqual(['gotowe wynik a', 'gotowe wynik d']);
  });

  it('po pierwszej awarii sama próbuje jeszcze raz na nowym wątku, a po drugiej mówi, że się nie udało', () => {
    const { kolejka, watki } = nowaKolejka();
    const odpowiedzi: string[] = [];
    kolejka.zapytaj(Symbol('a'), 'a', (o) => void odpowiedzi.push(skrot(o)));
    watki.liczacy().wywrocSie();

    expect([odpowiedzi, watki.czekaja(), watki.zywe().length]).toEqual([[], ['a'], 1]);
    watki.liczacy().wywrocSie();

    expect([odpowiedzi, watki.czekaja(), watki.zywe().length]).toEqual([['nieudane null'], [], 0]);
    kolejka.zapytaj(Symbol('b'), 'a', (o) => void odpowiedzi.push(skrot(o)));
    watki.liczacy().oddaj(wynik);

    expect(odpowiedzi.at(-1)).toBe('gotowe wynik a');
  });

  it('awaria starego pytania nie zatrzymuje nowego i nikomu o sobie nie mówi', () => {
    const { kolejka, watki } = nowaKolejka();
    const odpowiedzi: string[] = [];
    const reka = Symbol('ręka');
    kolejka.zapytaj(reka, 'a', (o) => void odpowiedzi.push(skrot(o)));
    kolejka.zapytaj(reka, 'b', (o) => void odpowiedzi.push(skrot(o)));
    watki.liczacy().wywrocSie();

    expect(watki.czekaja()).toEqual(['b']);
    watki.liczacy().oddaj(wynik);

    expect(odpowiedzi).toEqual(['gotowe wynik b']);
  });

  it('kto zdążył zapytać o coś innego, nie słyszy o porażce wspólnego pytania', () => {
    const { kolejka, watki } = nowaKolejka();
    const odpowiedzi: string[] = [];
    const [zdanie, wykres] = [Symbol('zdanie'), Symbol('wykres')];
    kolejka.zapytaj(zdanie, 'a', (o) => void odpowiedzi.push(`zdanie: ${skrot(o)}`));
    kolejka.zapytaj(wykres, 'a', (o) => void odpowiedzi.push(`wykres: ${skrot(o)}`));
    kolejka.zapytaj(zdanie, 'b', (o) => void odpowiedzi.push(`zdanie: ${skrot(o)}`));
    watki.liczacy().wywrocSie();
    watki.liczacy().wywrocSie();
    watki.liczacy().oddaj(wynik);

    expect(odpowiedzi).toEqual(['wykres: nieudane null', 'zdanie: gotowe wynik b']);
  });

  it('dwie części ekranu, które pytają o to samo, dostają jedno liczenie', () => {
    const { kolejka, watki } = nowaKolejka();
    const odpowiedzi: string[] = [];

    for (const kto of ['zdanie', 'wykres', 'lista']) kolejka.zapytaj(Symbol(kto), 'a', (o) => void odpowiedzi.push(`${kto}: ${o.wynik}`));
    watki.liczacy().oddaj(wynik);

    expect([odpowiedzi, watki.czekaja()]).toEqual([['zdanie: wynik a', 'wykres: wynik a', 'lista: wynik a'], []]);
  });

  it('kto pyta, dostaje odpowiedź, także gdy zasada porównywania nie poznaje jego pytania', () => {
    const watki = reczneWatki<string, string>();
    const odpowiedzi: string[] = [];
    kolejkaWatku<Umowa>(() => new Worker(''), { toSamo: () => false }).zapytaj(Symbol('a'), 'a', (o) => void odpowiedzi.push(skrot(o)));
    watki.liczacy().oddaj(wynik);

    expect(odpowiedzi).toEqual(['gotowe wynik a']);
  });

  it('kto zniknął z ekranu, nie dostaje już niczego i nie zatrzymuje innych', () => {
    const { kolejka, watki } = nowaKolejka();
    const odpowiedzi: string[] = [];
    const zamkniety = Symbol('zamknięty');
    kolejka.zapytaj(zamkniety, 'a', () => void odpowiedzi.push('cudze'));
    kolejka.zapytaj(Symbol('b'), 'b', (o) => void odpowiedzi.push(skrot(o)));
    kolejka.odwolaj(zamkniety);

    while (watki.czekaja().length > 0) watki.liczacy().oddaj(wynik);

    expect(odpowiedzi).toEqual(['gotowe wynik b']);
  });
});

describe('odpowiedź w kawałkach', () => {
  interface UmowaKawalkow {
    readonly pytanie: string;
    readonly kawalek: string;
    readonly odpowiedz: string[];
  }

  const NAJDLUZEJ_MS = 5000;

  function kawalkami(gdyNiktNieCzeka: 'przerwijPoKawalku' | 'zatrzymajWatek') {
    vi.useFakeTimers();
    const watki = reczneWatki<string, string>();
    const odpowiedzi: string[] = [];
    const kolejka = kolejkaKawalkow<UmowaKawalkow>(() => new Worker(''), (dotad, k) => [...(dotad ?? []), k], { gdyNiktNieCzeka: () => gdyNiktNieCzeka, najdluzejPoKawalkuMs: NAJDLUZEJ_MS });
    const reka = Symbol('ręka');

    return { watki, odpowiedzi, zapytaj: (pytanie: string) => kolejka.zapytaj(reka, pytanie, ({ stan, wynik: w }) => void odpowiedzi.push(`${stan} ${w?.join('+') ?? '-'}`)) };
  }

  it('składa kawałki po kolei, a po awarii zaczyna od nowa i nie dokłada do starych', () => {
    const { watki, odpowiedzi, zapytaj } = kawalkami('przerwijPoKawalku');
    zapytaj('a');
    watki.liczacy().oddajKawalek(() => '1');
    watki.liczacy().wywrocSie();
    watki.liczacy().oddajKawalek(() => '1');
    watki.liczacy().oddaj(() => '2');

    expect(odpowiedzi).toEqual(['liczy 1', 'liczy 1', 'gotowe 1+2']);
  });

  it('gdy druga próba padnie w środku, oddaje to, co już wiadomo, i mówi, że reszty nie będzie', () => {
    const { watki, odpowiedzi, zapytaj } = kawalkami('przerwijPoKawalku');
    zapytaj('a');
    watki.liczacy().wywrocSie();
    watki.liczacy().oddajKawalek(() => '1');
    watki.liczacy().wywrocSie();

    expect(odpowiedzi).toEqual(['liczy 1', 'nieudane 1']);
  });

  it('nowsze pytanie prosi wątek o przerwę po kawałku albo zatrzymuje go od razu', () => {
    const cierpliwa = kawalkami('przerwijPoKawalku');
    cierpliwa.zapytaj('a');
    cierpliwa.zapytaj('b');

    expect([cierpliwa.watki.czekaja(), cierpliwa.watki.liczacy().przerywany]).toEqual([['a'], true]);
    cierpliwa.watki.liczacy().skonczPoKawalku();

    expect(cierpliwa.watki.czekaja()).toEqual(['b']);
    const szybka = kawalkami('zatrzymajWatek');
    szybka.zapytaj('a');
    szybka.zapytaj('b');

    expect([szybka.watki.czekaja(), szybka.watki.wszystkie.map((w) => w.dziala)]).toEqual([['b'], [false, true]]);
  });

  it('reszta, która trwa za długo, jest przerywana, a wątek bez pierwszego kawałka ma czas na start', () => {
    const { watki, odpowiedzi, zapytaj } = kawalkami('przerwijPoKawalku');
    zapytaj('a');
    vi.advanceTimersByTime(5 * NAJDLUZEJ_MS);
    watki.liczacy().oddajKawalek(() => '1');
    vi.advanceTimersByTime(NAJDLUZEJ_MS);

    expect([odpowiedzi, watki.zywe(), watki.wszystkie.length]).toEqual([['liczy 1', 'zaDlugo 1'], [], 1]);
  });
});

function cicha() {
  vi.useFakeTimers();
  const watki = reczneWatki<string, string>();
  const odpowiedzi: string[] = [];
  const kolejka = kolejkaKawalkow<Umowa & { readonly kawalek: string }>(() => new Worker(''), (_, k) => k);
  const reka = Symbol('ręka');

  return { watki, odpowiedzi, kolejka, zapytaj: (pytanie: string) => kolejka.zapytaj(reka, pytanie, (o) => void odpowiedzi.push(`${o.stan} ${o.wynik ?? '-'}${o.stan === 'nieudane' ? ` ${o.powod}` : ''}`)) };
}

describe('wątek, który zamilkł', () => {
  it('jest zatrzymywany, program próbuje raz jeszcze, a potem mówi, że trwało to za długo', () => {
    const { watki, odpowiedzi, zapytaj } = cicha();
    zapytaj('a');
    vi.advanceTimersByTime(NAJDLUZSZA_CISZA_MS - 1);

    expect([watki.wszystkie.map((w) => w.dziala), odpowiedzi]).toEqual([[true], []]);
    vi.advanceTimersByTime(1);

    expect([watki.wszystkie.map((w) => w.dziala), watki.czekaja(), odpowiedzi]).toEqual([[false, true], ['a'], []]);
    vi.advanceTimersByTime(NAJDLUZSZA_CISZA_MS);

    expect([watki.zywe(), odpowiedzi]).toEqual([[], ['nieudane - zaDlugo']]);
    zapytaj('b');
    watki.liczacy().oddaj(wynik);

    expect(odpowiedzi.at(-1)).toBe(`gotowe ${wynik('b')}`);
  });

  it('każdy znak i każdy kawałek zaczyna ciszę od nowa, więc długie, ale żywe liczenie dochodzi do końca', () => {
    const { watki, odpowiedzi, zapytaj } = cicha();
    zapytaj('a');

    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(NAJDLUZSZA_CISZA_MS - 1);

      if (i % 2 === 0) watki.liczacy().dajZnak();
      else watki.liczacy().oddajKawalek(() => 'część');
    }

    vi.advanceTimersByTime(NAJDLUZSZA_CISZA_MS - 1);
    watki.liczacy().oddaj(wynik);

    expect([watki.wszystkie.length, odpowiedzi.at(-1)]).toEqual([1, `gotowe ${wynik('a')}`]);
  });

  it('bez pytania może milczeć, ile chce', () => {
    const { watki, kolejka, zapytaj } = cicha();
    kolejka.rozgrzej();
    vi.advanceTimersByTime(10 * NAJDLUZSZA_CISZA_MS);
    zapytaj('a');
    watki.liczacy().oddaj(wynik);
    vi.advanceTimersByTime(10 * NAJDLUZSZA_CISZA_MS);
    zapytaj('b');
    watki.liczacy().oddaj(wynik);

    expect(watki.wszystkie.map((w) => w.dostarczone)).toEqual([['a', 'b']]);
  });

  it('awaria i cisza mówią o sobie co innego', () => {
    const { watki, odpowiedzi, zapytaj } = cicha();
    zapytaj('a');
    vi.advanceTimersByTime(NAJDLUZSZA_CISZA_MS);
    watki.liczacy().wywrocSie();

    expect(odpowiedzi).toEqual(['nieudane - awaria']);
  });

  it('zdąży jeszcze ustąpić nowszemu pytaniu, które ma potem własny, pełny czas', () => {
    const { watki, odpowiedzi, zapytaj } = cicha();
    zapytaj('a');
    vi.advanceTimersByTime(NAJDLUZSZA_CISZA_MS - 1);
    zapytaj('b');
    vi.advanceTimersByTime(1);

    expect([watki.czekaja(), odpowiedzi]).toEqual([['b'], []]);
    vi.advanceTimersByTime(NAJDLUZSZA_CISZA_MS - 1);
    watki.liczacy().oddaj(wynik);

    expect(odpowiedzi).toEqual([`gotowe ${wynik('b')}`]);
  });
});

it('błąd w odbiorcy jednego wyniku nie zatrzymuje następnych pytań', () => {
  vi.useFakeTimers();
  const watki = reczneWatki<string, string>();
  const kolejka = kolejkaKawalkow<Umowa & { readonly kawalek: string }>(() => new Worker(''), (_, k) => k, { najdluzejPoKawalkuMs: 1000 });

  kolejka.zapytaj(Symbol('a'), 'a', ({ stan }) => {
    if (stan === 'zaDlugo') throw new Error('ekran się wywrócił');
  });

  kolejka.zapytaj(Symbol('b'), 'b', () => undefined);
  watki.liczacy().oddajKawalek(wynik);

  expect(() => vi.advanceTimersByTime(1000)).toThrow('ekran się wywrócił');
  expect(watki.czekaja()).toEqual(['b']);
});

function liczSekunde(liczyDalej: LiczyDalej): void {
  for (let i = 0; i < 100; i++) {
    vi.advanceTimersByTime(10);
    liczyDalej();
  }
}

describe('znak, że wątek liczy dalej', () => {
  it('idzie najwyżej co sekundę, choć rachunek melduje się po każdym kroku', () => {
    vi.useFakeTimers();
    const { zlec, wyslane } = pracownikWTescie<string, string>();

    odpowiadaj<Umowa>((pytanie, liczyDalej) => {
      for (let i = 0; i < 3; i++) liczSekunde(liczyDalej);

      return wynik(pytanie);
    });

    zlec({ co: 'policz', pytanie: 'a' });

    expect(wyslane).toEqual([...Array.from({ length: 3 }, () => ({ co: 'liczyDalej' })), { co: 'calosc', wynik: wynik('a') }]);
  });

  it('idzie też z liczenia na raty', async () => {
    vi.useFakeTimers();
    const { zlec, wyslane } = pracownikWTescie<string, string>();

    odpowiadajKawalkami<Umowa & { readonly kawalek: string }>(function* (_, liczyDalej) {
      liczSekunde(liczyDalej);
      yield 'część';
      liczSekunde(liczyDalej);

      return 'całość';
    });

    zlec({ co: 'policz', pytanie: 'a' });
    await vi.advanceTimersByTimeAsync(1);

    expect(wyslane.map(({ co }) => co)).toEqual(['liczyDalej', 'kawalek', 'liczyDalej', 'calosc']);
  });
});

describe('pula wątków', () => {
  interface UmowaPorcji {
    readonly pytanie: number;
    readonly odpowiedz: string;
  }

  function pula() {
    const watki = reczneWatki<number, string>();
    const odpowiedzi: string[] = [];
    const kolejka = kolejkaPuli<number, UmowaPorcji>(() => new Worker(''), { ile: () => 2, podziel: (ile) => Array.from({ length: ile }, (_, i) => i) });
    kolejka.zapytaj(Symbol('przegląd'), 5, ({ stan, wynik: w }) => void odpowiedzi.push(`${stan} ${w?.join('') ?? '-'}`));

    return { watki, odpowiedzi };
  }

  it('składa porcje w kolejności, choć wątki kończą w innej', () => {
    const { watki, odpowiedzi } = pula();

    while (watki.czekaja().length > 0) watki.wszystkie.findLast((w) => w.skrzynka.length > 0)?.oddaj(String);

    expect(odpowiedzi).toEqual(['gotowe 01234']);
  });

  it('jeden milczący wątek nie zatrzymuje przeglądu: po granicy ciszy rusza on od nowa', () => {
    vi.useFakeTimers();
    const { watki, odpowiedzi } = pula();
    const [milczacy, zywy] = watki.wszystkie;

    while ((zywy?.skrzynka.length ?? 0) > 0) zywy?.oddaj(String);

    expect([milczacy?.dziala, odpowiedzi]).toEqual([true, []]);
    vi.advanceTimersByTime(NAJDLUZSZA_CISZA_MS);

    expect([watki.zywe().length, watki.czekaja()]).toEqual([2, [0, 1]]);

    while (watki.czekaja().length > 0) watki.liczacy().oddaj(String);

    expect(odpowiedzi).toEqual(['gotowe 01234']);
  });

  it('po awarii jednej porcji zaczyna cały przegląd od nowa na nowych wątkach, zamiast oddać niepełny', () => {
    const { watki, odpowiedzi } = pula();
    watki.liczacy().oddaj(String);
    watki.liczacy().wywrocSie();

    expect([watki.zywe().length, watki.czekaja()]).toEqual([2, [0, 1]]);

    while (watki.czekaja().length > 0) watki.liczacy().oddaj(String);

    expect(odpowiedzi).toEqual(['gotowe 01234']);
  });
});
