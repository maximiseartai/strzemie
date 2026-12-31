import { jestPolami, type Json, type PolaJson } from '@strzemie/edycja/json';
import { krokiStopy, sladPlyty, zPlyta, zProjekt, type Projekt } from '@strzemie/silnik';
import { klucze } from '@strzemie/silnik/krotki';
import { krokiWarunkuSlupa, rozdzialWarunku } from '@strzemie/edycja/kroki-warunku';
import { ustawHale, ustawLiczbe, wymiarHali } from '@strzemie/edycja/linie';
import { PRETY_PRZYKLADOWE, zastrzezenieElementu } from '@strzemie/edycja/zastrzezenia';
import { dodajElement, NAZWA_NOWEGO, odlacz, polacz, usunElement } from '@strzemie/edycja/polaczenia';
import {
  bezPretow, bilans, ciezarPodlogi, ileSztuk, jednaLiczba, kluczSztuki, maPierwszeZbrojenie, nazwaElementu, policzSily, projektZSilami, przelicz, rzutTeczki, silySztuki, sztukiPoNazwie, type WskazanaSztuka, sprawdzElement, ukladSlupa, ustawGrubosc, zalozeniaTeczki, zeStropu, zPodloga, zRzutem, zSlup, zStopa, type Element, type Sily, type Teczka, type WynikElementu,
} from '@strzemie/strop';
import { ID_SLUPA, type Uklad } from '@strzemie/uklady';
import { z } from 'zod';
import { jestSurowe, przyjmij, ustawPole, type Surowe } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';
import { opisPretow, przykladoweZbrojenie } from '@strzemie/edycja/slup';
import { informacja, liczba, nieLiczy, zaokraglij, wTekscie, zdania, type Liczba, type Rachunek } from '../wspolne.ts';
import { czesciBelki, daneBelki, polaBelki, dodajDoBelki, pretyBelki, rachunekBelki, usunZBelki, ustawWBelce } from './belka.ts';
import { zWarstwyPodlogi } from './schematy.ts';
import { silySamegoSlupa, statecznoscPreta } from './slup.ts';
import { dodana, jakoLiczba, jakoNapis, jakoTekst, nieDodaje, type Czesc, type Edytor } from './typ.ts';
import { cudze, idy, nic, zdanie } from '../zdanie.ts';

const NAJWEZSZE_POLE = 0.6;

const POLA_PODLOGI: ReadonlySet<string> = new Set(['obciazenieStale', 'obciazenieZmienne', 'warstwyPodlogi']);

const zPodlogaStropu = z.object({ warstwyPodlogi: zWarstwyPodlogi });

const NOWE = klucze(NAZWA_NOWEGO);

const osie = z.array(z.number().positive()).max(20).refine((o) => o.every((v, i) => i === 0 || v - o[i - 1]! >= NAJWEZSZE_POLE), 'Osie idą od najmniejszej, co najmniej 0,6 m od siebie.');

const zRzut = z.object({ dlugosc: z.number().min(3).max(60), szerokosc: z.number().min(3).max(60), brzeg: z.enum(['sciany', 'slupy']), podciagi: z.enum(['dlugosc', 'szerokosc']), osiePodciagow: osie, osieSlupow: osie, osieZeber: osie })
  .refine((r) => {
    const [wzdluz, wPoprzek] = r.podciagi === 'dlugosc' ? [r.dlugosc, r.szerokosc] : [r.szerokosc, r.dlugosc];

    return [...r.osieSlupow, ...r.osieZeber].every((v) => v < wzdluz) && r.osiePodciagow.every((v) => v < wPoprzek);
  }, 'Każda oś musi leżeć wewnątrz hali.');

const gotowa = (p: Projekt | Surowe): Projekt => (jestSurowe(p) ? przyjmij(p, zProjekt) : p);

const LINIE = ['slupy', 'podciagi', 'zebra'] as const;

const BRAK_PRETOW = 'Nikt nie dobrał jeszcze prętów, więc nośności nie sprawdzono. Propozycję daje dobierz.';

export function sztukaStropu(t: Teczka, nazwa: string): WskazanaSztuka {
  const [wskazana, ...inne] = sztukiPoNazwie(t, nazwa);

  if (!wskazana) throw new BladNarzedzia(zdanie`Nie ma elementu ${cudze(nazwa)}. Są: ${idy(t.elementy.map((q) => q.id))}.`);

  if (inne.length > 0) throw new BladNarzedzia(zdanie`${cudze(nazwa)} to nazwa kilku elementów. Podaj id jednego z nich: ${idy([wskazana, ...inne].map(({ element }) => element.id))}.`);

  return wskazana;
}

export const elementStropu = (t: Teczka, nazwa: string): Element => sztukaStropu(t, nazwa).element;

export function rachunekWyniku(e: Element, w: WynikElementu | null, zPozarem: boolean): Rachunek {
  if (!w) return nieLiczy(['Tego elementu nie da się policzyć, bo coś nad nim jest niepołączone albo zepsute.']);

  const nieObejmuje = [zastrzezenieElementu(e, zPozarem)];

  if (bezPretow(e)) return { sprawdzenia: [], bledy: [], niesprawdzone: [BRAK_PRETOW], nieObejmuje, uwagi: [informacja(PRETY_PRZYKLADOWE)], kroki: () => [] };
  const przyklad = e.rodzaj === 'belka' && maPierwszeZbrojenie(e.projekt) ? [informacja(PRETY_PRZYKLADOWE)] : [];
  const sztuki = ileSztuk(e) > 1 ? [informacja(`Liczby dotyczą sztuki, która dostaje najwięcej, z ${ileSztuk(e)} takich samych.`)] : [];
  const zUwagami = (r: Omit<Rachunek, 'niesprawdzone' | 'nieObejmuje'>): Rachunek => ({ ...r, niesprawdzone: [], nieObejmuje, uwagi: [...przyklad, ...r.uwagi, ...sztuki] });

  if (w.rodzaj === 'belka') return zUwagami(rachunekBelki(w.wersje[w.miarodajny]!.wynik));

  if (w.rodzaj === 'plyta') {
    const { wynik } = w.wersje[w.miarodajny]!;

    return wynik.ok ? zUwagami({ sprawdzenia: wynik.analiza.sprawdzenia, bledy: [], uwagi: wynik.analiza.uwagi, kroki: (id) => sladPlyty(wynik, id) }) : nieLiczy(zdania(wynik.uwagi));
  }

  if (w.rodzaj === 'slup') {
    const { wynik } = w.wersje[w.miarodajny]!;

    if (!wynik) return nieLiczy(['Na tym słupie nic nie stoi.']);

    return wynik.ok ? zUwagami({ sprawdzenia: wynik.wynik.sprawdzenia, bledy: [], uwagi: wynik.wynik.uwagi, kroki: (id) => krokiWarunkuSlupa(wynik, id)?.kroki ?? [] }) : nieLiczy(zdania(wynik.uwagi));
  }

  const { wynik } = w.wersje[w.miarodajny]!;

  if (!wynik) return nieLiczy(['Na tej stopie nic nie stoi.']);

  return wynik.ok ? zUwagami({
    sprawdzenia: wynik.wynik.sprawdzenia, bledy: [], uwagi: wynik.wynik.uwagi, kroki: (id) => krokiStopy(wynik.dane, wynik.wynik).filter((r) => r.id === rozdzialWarunku(id)).flatMap((r) => r.czesci.flatMap((c) => c.kroki)),
  }) : nieLiczy(zdania(wynik.uwagi));
}

const zNazwa = (e: Element, tresc: string): string => `${nazwaElementu(e)}: ${tresc}`;

export function rachunekStropu(t: Teczka): Rachunek {
  const { sily, sprawdzone } = przelicz(t);

  if (!sily.ok) return nieLiczy(['Elementy stropu obciążają się w kółko. Usuń jedno z połączeń.']);
  const wyniki = t.elementy.map((e) => ({ e, r: rachunekWyniku(e, sprawdzone.get(e.id) ?? null, t.ustawienia.odpornosc !== undefined) }));
  const wazne = wyniki.flatMap(({ e, r }) => r.uwagi.flatMap((u) => (u.poziom === 'informacja' && u.tresc !== PRETY_PRZYKLADOWE ? [] : [{ ...u, tresc: zNazwa(e, u.tresc) }])));

  return {
    sprawdzenia: wyniki.flatMap(({ e, r }) => r.sprawdzenia.map((s) => ({ ...s, id: `${e.id}/${s.id}`, nazwa: zNazwa(e, s.nazwa) }))), bledy: wyniki.flatMap(({ e, r }) => r.bledy.map((b) => zNazwa(e, b))),
    niesprawdzone: wyniki.flatMap(({ e, r }) => r.niesprawdzone.map((n) => zNazwa(e, n))), nieObejmuje: wyniki.flatMap(({ e, r }) => r.nieObejmuje.map((n) => zNazwa(e, n))), uwagi: [...sily.uwagi, ...wazne],
    kroki: (id) => {
      const [e, ...reszta] = id.split('/');

      const wskazane = new Set(sztukiPoNazwie(t, e ?? '').map(({ element }) => element));

      return wyniki.find((q) => wskazane.has(q.e))?.r.kroki(reszta.join('/')) ?? [];
    },
  };
}

const BEZ_PRETOW = 'prętów nikt nie wybrał';

const wymiary = (e: Element): string => {
  switch (e.rodzaj) {
    case 'plyta': return `grubość ${e.plyta.grubosc} mm, ${e.plyta.belka.dlugosc} m, ${e.plyta.zbrojenie.prety.map((p) => `${p.polozenie} ⌀${p.srednica} co ${p.rozstaw}`).join(', ')}`;
    case 'belka': return `${JSON.stringify(e.projekt.przekroj)}, ${e.projekt.belka.dlugosc} m, ${pretyBelki(e.projekt)}`;
    case 'slup': return `${JSON.stringify(e.slup.przekroj)}, wysokość ${e.slup.wysokosc} m, ${e.slup.zbrojenie ? `${opisPretow(e.slup.zbrojenie.prety)}, strzemiona ⌀${e.slup.zbrojenie.strzemiona.srednica} co ${e.slup.zbrojenie.strzemiona.rozstaw}` : BEZ_PRETOW}`;
    case 'stopa': return `${e.stopa.B} × ${e.stopa.L} m, wysokość ${e.stopa.wysokosc} m, ${e.stopa.zbrojenie ? `wzdłuż L ${e.stopa.zbrojenie.L.liczba}⌀${e.stopa.zbrojenie.L.srednica}, wzdłuż B ${e.stopa.zbrojenie.B.liczba}⌀${e.stopa.zbrojenie.B.srednica}` : BEZ_PRETOW}`;
    default: return e satisfies never;
  }
};

export function daneStropu(t: Teczka): PolaJson {
  const rzut = rzutTeczki(t);

  return {
    nazwa: t.nazwa, ustawienia: t.ustawienia, elementy: t.elementy.map((e) => `${e.id}: ${nazwaElementu(e)}, sztuk ${ileSztuk(e)}, ${wymiary(e)}`),
    ...(rzut ? { rzut: { ...rzut.rzut }, obciazenieStale: ciezarPodlogi(rzut.zalozenia.warstwy), warstwyPodlogi: [...rzut.zalozenia.warstwy], obciazenieZmienne: rzut.zalozenia.q, dzialanie: rzut.zalozenia.dzialanie, oporGruntu: rzut.zalozenia.oporGruntu } : { rzut: 'brak: strop złożono ręcznie' }),
  };
}

const Z_BILANSU = 'bilans stropu, wartości charakterystyczne';

function bilansStropu(t: Teczka): Liczba[] {
  const b = bilans(policzSily(t));

  return b ? [
    liczba('położono na stropie, stałe', b.polozono.stale, 'kN', Z_BILANSU), liczba('położono na stropie, zmienne', b.polozono.zmienne, 'kN', Z_BILANSU),
    liczba('doszło do gruntu, stałe', b.naGruncie.stale, 'kN', Z_BILANSU), liczba('doszło do gruntu, zmienne', b.naGruncie.zmienne, 'kN', Z_BILANSU), liczba('poszło na ściany i inne podpory', b.pozaTeczka, 'kN', Z_BILANSU),
  ] : [];
}

function czesciStropu(t: Teczka): Czesc[] {
  return t.polaczenia.length > 24 ? [{ id: '', co: `${t.polaczenia.length} połączeń. Połączenia jednego elementu podaje stan z polem element.` }] : t.polaczenia.map((p) => ({ id: p.id, co: `połączenie ${p.z.element}${p.z.nr ? ` nr ${p.z.nr}` : ''}, podpora ${p.z.podpora} na ${p.do.element}${p.do.nr ? ` nr ${p.do.nr}` : ''}${p.do.x === undefined ? '' : `, x = ${wTekscie(p.do.x)} m`}` }));
}

const zRzutu = (t: Teczka) => {
  const r = rzutTeczki(t);

  if (!r) throw new BladNarzedzia(zdanie`Ten strop złożono ręcznie, więc nie ma rzutu z liniami. Zmieniaj elementy i połączenia.`);

  return r;
};

function zmianaPodlogi(t: Teczka, kroki: readonly string[], wartosc: Json, gdzie: string): Parameters<typeof zPodloga>[1] {
  switch (kroki[0]) {
    case 'obciazenieZmienne': return { q: jakoLiczba(wartosc, gdzie) };
    case 'obciazenieStale': return { warstwy: jednaLiczba(jakoLiczba(wartosc, gdzie)) };
    case undefined:
    default: return { warstwy: przyjmij(ustawPole({ warstwyPodlogi: [...zalozeniaTeczki(t).warstwy] }, kroki, wartosc), zPodlogaStropu).warstwyPodlogi };
  }
}

function ustawPodloge(t: Teczka, kroki: readonly string[], wartosc: Json, gdzie: string): Teczka {
  const nowa = zPodloga(t, zmianaPodlogi(t, kroki, wartosc, gdzie));

  if (!nowa) throw new BladNarzedzia(nic`Nic nie zmieniono. Płyta nie ma jednego takiego obciążenia na całej długości, więc nie wiadomo, które zmienić. Zmień je w obciążeniach płyty.`);

  return nowa;
}

function ustawRzut(t: Teczka, pole: string, wartosc: Json, gdzie: string): Teczka {
  const { rzut } = zRzutu(t);

  if (pole === 'dlugosc' || pole === 'szerokosc') {
    const os = (pole === 'dlugosc') === (rzut.podciagi === 'dlugosc') ? 'x' : 'z';
    const v = jakoLiczba(wartosc, gdzie);
    const po = ustawHale(rzut, os, v);
    const jest = wymiarHali(po, os);

    if (Math.abs(jest - v) > 1e-3) throw new BladNarzedzia(zdanie`${cudze(gdzie)} nie może mieć ${v} m, najbliżej ${zaokraglij(jest)} m. Długość to zawsze dłuższy bok, a hala ma od 3 do 60 m.`);

    return zRzutem(t, po);
  }

  const linie = jakoTekst(pole, gdzie, LINIE);
  const ile = jakoLiczba(wartosc, gdzie);

  if (!Number.isInteger(ile) || ile < 0 || ile > 20) throw new BladNarzedzia(zdanie`${cudze(gdzie)} to liczba linii od 0 do 20.`);

  return zRzutem(t, ustawLiczbe(rzut, linie, ile));
}

const numerSztuki = (v: Json, { nr = 0 }: WskazanaSztuka): number => (v === undefined ? nr : jakoLiczba(v, 'nr'));

export const edytorStropu: Edytor<Teczka> = {
  co: 'strop',
  dane: daneStropu,
  czesci: czesciStropu,
  rachunek: rachunekStropu,
  liczby: bilansStropu,
  ustaw: (t, kroki, wartosc, gdzie) => {
    const [a, b, c, d] = kroki;

    if (a === 'rzut' && b !== undefined) {
      if (kroki.length === 2 && ['dlugosc', 'szerokosc', ...LINIE].includes(b)) return ustawRzut(t, b, wartosc, gdzie);

      return zRzutem(t, przyjmij(ustawPole({ ...zRzutu(t).rzut }, kroki.slice(1), wartosc), zRzut));
    }

    if (a !== undefined && POLA_PODLOGI.has(a)) return ustawPodloge(t, kroki, wartosc, gdzie);

    if (a === 'elementy' && b !== undefined && c === 'plyta' && d === 'grubosc') {
      return ustawGrubosc(t, elementStropu(t, b).id, jakoLiczba(wartosc, gdzie));
    }

    return ustawPole(t, kroki, wartosc);
  },
  dodaj: (t, rodzaj, dane) => {
    if (rodzaj === 'element') {
      const s = dodajElement(t, jakoTekst(dane.rodzaj, 'dane.rodzaj', NOWE));

      return dodana(s.t, s.id);
    }

    if (rodzaj !== 'polaczenie') return nieDodaje('Strop', ['element', 'polaczenie'])(rodzaj);
    const [skad, cel] = [dane.z, dane.do];

    if (!jestPolami(skad) || !jestPolami(cel)) throw new BladNarzedzia(zdanie`Połączenie to {z: {element, nr, podpora}, do: {element, nr, x}}. Pola podaje opis.`);

    const [gora, dol] = [sztukaStropu(t, jakoNapis(skad.element, 'z.element')), sztukaStropu(t, jakoNapis(cel.element, 'do.element'))];
    const po = polacz(t, { element: gora.element.id, nr: numerSztuki(skad.nr, gora), podpora: jakoNapis(skad.podpora, 'z.podpora') }, { element: dol.element.id, nr: numerSztuki(cel.nr, dol), ...(cel.x !== undefined && { x: jakoLiczba(cel.x, 'do.x') }) });

    if (!po) throw new BladNarzedzia(zdanie`Tak połączone elementy obciążałyby się w kółko.`);

    return dodana(po, po.polaczenia.at(-1)!.id);
  },
  usun: (t, id) => {
    if (t.polaczenia.some((p) => p.id === id)) return odlacz(t, id);

    return usunElement(t, elementStropu(t, id).id);
  },
};

function najgorszaSztuka(t: Teczka, sily: Sily, e: Element): number {
  const w = sprawdzElement(t, sily, e.id);

  return w?.wersje[w.miarodajny]?.nry[0] ?? 0;
}

function belkaZSilami(t: Teczka, e: Extract<Element, { rodzaj: 'belka' }>): Projekt {
  const sily = policzSily(t);
  const s = silySztuki(sily, e.id, najgorszaSztuka(t, sily, e));

  return (s && projektZSilami(t, s)) ?? e.projekt;
}

function najgorszySlup(t: Teczka, e: Extract<Element, { rodzaj: 'slup' }>): Uklad {
  const sily = policzSily(t);
  const s = silySztuki(sily, e.id, najgorszaSztuka(t, sily, e));

  if (!s) throw new BladNarzedzia(zdanie`Na tym słupie nic nie stoi.`);

  return ukladSlupa(t, s, przykladoweZbrojenie(e.slup.przekroj));
}

export const edytorElementu = (id: string): Edytor<Teczka> => {
  const podmien = (t: Teczka, e: Element): Teczka => ({ ...t, elementy: t.elementy.map((q) => (q.id === id ? e : q)) });

  const elementBelka = (t: Teczka) => {
    const e = elementStropu(t, id);

    if (e.rodzaj !== 'belka') throw new BladNarzedzia(zdanie`${cudze(nazwaElementu(e))} nie jest belką: ustaw jej pola.`);

    return e;
  };

  const zBelka = (t: Teczka, zmiana: (p: Projekt) => Projekt): Teczka => {
    const e = elementBelka(t);

    return podmien(t, { ...e, projekt: zmiana(e.projekt) });
  };

  return {
    co: 'element stropu',
    dane: (t) => {
      const e = elementStropu(t, id);
      const sily = policzSily(t);
      const dostaje = sily.ok ? silySztuki(sily, id, najgorszaSztuka(t, sily, e))?.dostaje.length ?? 0 : 0;
      const wspolne = { element: id, sztuk: ileSztuk(e), ...(dostaje > 0 && { obciazeniaZGory: dostaje }) };

      switch (e.rodzaj) {
        case 'belka': return { ...wspolne, ...daneBelki(e.projekt) };
        case 'plyta': {
          const { parametry: _, ...plyta } = e.plyta;

          return { ...wspolne, ...plyta };
        }

        case 'slup': {
          const { parametry: _, ...slup } = e.slup;

          return { ...wspolne, ...slup };
        }

        case 'stopa': {
          const { parametry: _, ...stopa } = e.stopa;

          return { ...wspolne, ...stopa };
        }

        default: return e satisfies never;
      }
    },
    pola: (t) => {
      const e = elementStropu(t, id);

      return e.rodzaj === 'belka' ? polaBelki(e.projekt) : edytorElementu(id).dane(t);
    },
    czesci: (t) => {
      const e = elementStropu(t, id);
      const swoje = e.rodzaj === 'belka' ? czesciBelki(belkaZSilami(t, e)).map((c) => (zeStropu(c) ? { ...c, co: `${c.co}, z góry stropu, nie zmienia się tutaj` } : c)) : [];
      const polaczenia = t.polaczenia.filter((p) => p.z.element === id || p.do.element === id).slice(0, 12).map((p) => ({ id: p.id, co: `połączenie ${kluczSztuki(p.z.element, p.z.nr)} podpora ${p.z.podpora} na ${kluczSztuki(p.do.element, p.do.nr)}` }));

      return [...swoje, ...polaczenia];
    },
    rachunek: (t) => rachunekWyniku(elementStropu(t, id), sprawdzElement(t, policzSily(t), id), t.ustawienia.odpornosc !== undefined),
    ustaw: (t, kroki, wartosc, gdzie) => {
      const e = elementStropu(t, id);

      if (kroki[0] === 'ile') throw new BladNarzedzia(zdanie`Liczba sztuk wynika z linii rzutu.`);

      switch (e.rodzaj) {
        case 'belka': return podmien(t, { ...e, projekt: gotowa(ustawWBelce(e.projekt, kroki, wartosc, gdzie)) });
        case 'plyta': return kroki[0] === 'grubosc' ? ustawGrubosc(t, id, jakoLiczba(wartosc, gdzie)) : podmien(t, { ...e, plyta: przyjmij(ustawPole(e.plyta, kroki, wartosc), zPlyta) });
        case 'slup': return podmien(t, { ...e, slup: przyjmij(ustawPole(e.slup, kroki, wartosc), zSlup) });
        case 'stopa': return podmien(t, { ...e, stopa: przyjmij(ustawPole(e.stopa, kroki, wartosc), zStopa) });
        default: return e satisfies never;
      }
    },
    dodaj: (t, rodzaj, dane) => {
      const s = dodajDoBelki(elementBelka(t).projekt, rodzaj, dane);

      return dodana(zBelka(t, () => s.d), s.id);
    },
    usun: (t, idCzesci) => zBelka(t, (p) => usunZBelki(p, idCzesci)),
    sily: (t, x) => {
      const e = elementStropu(t, id);

      return e.rodzaj === 'slup' ? silySamegoSlupa(najgorszySlup(t, e), x) : null;
    },
    statecznosc: (t) => {
      const e = elementStropu(t, id);

      if (e.rodzaj !== 'slup') throw new BladNarzedzia(zdanie`Stateczność liczy się dla słupa. Wybierz element, który jest słupem.`);

      return statecznoscPreta(najgorszySlup(t, e), ID_SLUPA);
    },
    belka: (t) => {
      const e = elementStropu(t, id);
      const w = sprawdzElement(t, policzSily(t), id);

      if (e.rodzaj !== 'belka' || w?.rodzaj !== 'belka') throw new BladNarzedzia(zdanie`To pytanie dotyczy belki, żebra, podciągu albo rygla. Wybierz taki element.`);
      const { projekt, wynik } = w.wersje[w.miarodajny]!;

      return { projekt, wynik };
    },
  };
};
