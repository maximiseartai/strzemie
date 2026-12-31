import { jestPolami, jestTekstem, type Json, type PolaJson } from '@strzemie/edycja/json';
import { analizuj, ODDZIALYWANIA, RODZAJE_PODPOR, type IdOddzialywania, type IdRodzajuPodpory, zPrzekroj } from '@strzemie/silnik';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { rygielRamy, daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { zeStopaRamy } from '@strzemie/edycja/stopa';
import { daSieOtworzycSlup, podstawa } from '@strzemie/edycja/slup';
import {
  dlugosc, dodajMoment, dodajPret, dodajRozlozone, dodajSchemat, dodajSile, jestKratownica, KIERUNKI, nazwaPreta, osadzWezel, pret, przelaczPrzegub, przelaczPrzegubWezla, przesunWezel, rola, uporzadkuj, usun, ustawDlugosc, ustawKratownice, ustawKsztalt,
  ustawPochodzenie, zCiezarem, zObwiednia, type IdKierunku, type Miejsce, type Punkt, type UkladZId,
} from '@strzemie/edycja/uklad';
import { krokiUkladu, ostrzezenia, policzUklad, reakcjaWezla, skrajne, stanTeraz, zmienUklad, type Policzony, type Pret, type Uklad } from '@strzemie/uklady';
import { przyjmijUklad } from '../czytnik.ts';
import { przyjmij, ustawPole } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';
import { liczba, zaokraglij, zaokraglijWszystko, zdania, type Liczba, type Rachunek } from '../wspolne.ts';
import { rachunekBelki } from './belka.ts';
import { rachunekSlupa } from './slup.ts';
import { idStopy } from '../okno.ts';
import { rachunekStopy } from './stopa.ts';
import { jakoLiczba, jakoTekst, nieDodaje, type Czesc, type Edytor } from './typ.ts';

const PODPORY = Object.keys(RODZAJE_PODPOR) as IdRodzajuPodpory[];

const KIERUNKI_ID = Object.keys(KIERUNKI) as IdKierunku[];

const DO_DODANIA = ['pret', 'podpora', 'przegub', 'obciazenie', 'stopa'] as const;

const opisPrzekroju = (u: Uklad, p: Pret): string => {
  const s = u.przekroje.find((q) => q.id === p.przekroj);

  if (s?.rodzaj === 'ksztalt') return JSON.stringify(s.ksztalt);

  return s?.rodzaj === 'kolo' ? `koło ⌀${s.srednica}` : (s && 'nazwa' in s && s.nazwa) || p.przekroj;
};

export function rachunekPreta(u: Uklad, id: string): Rachunek {
  const p = pret(u, id);

  if (daSieOtworzycSlup(u, p)) return rachunekSlupa(u, id);
  const rygiel = rygielRamy(u, id);

  return rachunekBelki(rygiel.popraw(analizuj(rygiel.poczatek, undefined, rygiel.sily(rygiel.poczatek) ?? undefined)));
}

export const zZelbetu = (u: Uklad): Pret[] => u.prety.filter((p) => daSieOtworzyc(u, p) || daSieOtworzycSlup(u, p));

export interface PoliczonyUklad {
  readonly w: Policzony;
  readonly ostrzezenia: string[];
}

export function policzonyUklad(u: Uklad): PoliczonyUklad {
  const w = policzUklad(u);

  if (!w.ok) throw new BladNarzedzia(zdania(w.uwagi).join(' '));

  return { w, ostrzezenia: zdania(ostrzezenia(w)) };
}

function rachunekUkladu(u: Uklad): Rachunek {
  const w = policzUklad(u);

  if (!w.ok) {
    const poprawki = w.mechanizm?.poprawki.map((q, i) => `${i} = ${JSON.stringify(q)}`) ?? [];

    return { sprawdzenia: [], bledy: [...zdania(w.uwagi), ...(poprawki.length > 0 ? [`Pomoże jedna z poprawek, w zmien {co: popraw, nr}: ${poprawki.join('; ')}`] : [])], uwagi: [], kroki: () => [] };
  }

  const uzbrojone = new Set((u.elementy ?? []).flatMap((e) => ('prety' in e ? e.prety : [])));
  const elementy = zZelbetu(u).filter((p) => uzbrojone.has(p.id));
  const bez = zZelbetu(u).filter((p) => !uzbrojone.has(p.id)).map((p) => p.id);

  const wyniki = [
    ...elementy.map((p) => ({ id: p.id, nazwa: nazwaPreta(u, p), r: rachunekPreta(u, p.id) })),
    ...(u.elementy ?? []).flatMap((e) => (e.rodzaj === 'stopa' ? [{ id: idStopy(e.wezel), nazwa: `Stopa ${e.wezel}`, r: rachunekStopy(u, e.wezel) }] : [])),
  ];

  return {
    sprawdzenia: wyniki.flatMap(({ id, nazwa, r }) => r.sprawdzenia.map((s) => ({ ...s, id: `${id}/${s.id}`, nazwa: `${nazwa}: ${s.nazwa}` }))), bledy: wyniki.flatMap(({ nazwa, r }) => r.bledy.map((b) => `${nazwa}: ${b}`)),
    uwagi: [...new Set([...zdania(ostrzezenia(w)), ...zdania(w.uwagi)]), ...(bez.length > 0 ? [`Pręty ${bez.join(', ')} nie mają jeszcze wybranego zbrojenia, więc ich nośności nie sprawdzono. Słupom daje je dobierz z polem element, ryglowi zmien z polem element.`] : [])],
    kroki: (id) => {
      const [p, ...reszta] = id.split('/');

      return reszta.length > 0 ? wyniki.find((q) => q.id === p)?.r.kroki(reszta.join('/')) ?? [] : krokiUkladu(w).flatMap((r) => r.czesci.flatMap((c) => c.kroki));
    },
  };
}

export function najwiekszeSily(u: Uklad, w: Policzony, id: string): Liczba[] {
  const nr = u.prety.findIndex((p) => p.id === id);
  const teraz = stanTeraz(w);

  return ([['M', 'kNm'], ['V', 'kN'], ['N', 'kN']] as const).flatMap(([co, j]) => {
    const { min, max } = skrajne(w, teraz, nr, co);

    return [liczba(`${co} najmniejsze w ${id}, x = ${zaokraglij(min.x)} m`, min.wartosc, j, 'obciążenia bez współczynników'), liczba(`${co} największe w ${id}, x = ${zaokraglij(max.x)} m`, max.wartosc, j, 'obciążenia bez współczynników')];
  });
}

export function reakcjeUkladu(u: Uklad, w: Policzony): Liczba[] {
  const teraz = stanTeraz(w);

  return u.wezly.flatMap((q, nr) => {
    if (!q.podpora) return [];
    const { sila, moment } = reakcjaWezla(teraz, nr);

    return [liczba(`reakcja w ${q.id}, poziomo`, sila[0], 'kN', 'obciążenia bez współczynników'), liczba(`reakcja w ${q.id}, w pionie`, sila[1], 'kN', 'obciążenia bez współczynników'), liczba(`moment w ${q.id}`, moment[2], 'kNm', 'obciążenia bez współczynników')];
  });
}

const daneUkladu = (u: Uklad): PolaJson => ({
  nazwa: u.nazwa, kratownica: jestKratownica(u), ciezarWlasny: u.przypadki.some((p) => p.ciezarWlasny),
  wezly: u.wezly.map((q) => `${q.id} (${q.x}, ${q.y}${q.z === 0 ? '' : `, ${q.z}`})${q.podpora ? ' podparty' : ''}`),
  prety: u.prety.map((p) => `${p.id}: ${rola(u, p)}, ${zaokraglij(dlugosc(u, p))} m, ${opisPrzekroju(u, p)}`), ...(u.obwiednia && { schematy: u.przypadki.map(opisSchematu) }),
});

const NAJWIECEJ_PRETOW_W_STANIE = 12;

function najwiekszeWPretach(u: Uklad): Liczba[] {
  const w = policzUklad(u);

  if (!w.ok) return [];
  const co = jestKratownica(u) ? 'N' : 'M';

  return u.prety.map((p) => najwiekszeSily(u, w, p.id).filter((l) => l.co.startsWith(`${co} `)).reduce((a, b) => (Math.abs(b.wartosc) > Math.abs(a.wartosc) ? b : a)))
    .toSorted((a, b) => Math.abs(b.wartosc) - Math.abs(a.wartosc)).slice(0, NAJWIECEJ_PRETOW_W_STANIE);
}

function czesciUkladu(u: Uklad): Czesc[] {
  return u.obciazenia.map((o) => {
    const { id, przypadek, ...pola } = o;

    return { id, co: `obciążenie ${JSON.stringify(zaokraglijWszystko({ dzialanie: u.przypadki.find((p) => p.id === przypadek)?.dzialanie, ...(u.obwiednia && { schemat: przypadek }), ...pola }))}` };
  });
}

function punkt(u: Uklad, v: Json, gdzie: string): Punkt {
  if (jestTekstem(v)) {
    const w = u.wezly.find((q) => q.id === v);

    if (!w) throw new BladNarzedzia(`Nie ma węzła „${v}”. Są: ${u.wezly.map((q) => q.id).join(', ')}.`);

    return w;
  }

  if (!jestPolami(v)) throw new BladNarzedzia(`„${gdzie}” to id węzła albo {x, y} w metrach.`);

  return { x: jakoLiczba(v.x, `${gdzie}.x`), y: jakoLiczba(v.y, `${gdzie}.y`), z: v.z === undefined ? 0 : jakoLiczba(v.z, `${gdzie}.z`) };
}

const pretZ = (u: Uklad, id: Json): Pret => {
  const p = u.prety.find((q) => q.id === id);

  if (!p) throw new BladNarzedzia(`Nie ma pręta „${String(id)}”. Są: ${u.prety.map((q) => q.id).join(', ')}.`);

  return p;
};

function miejsce(u: Uklad, { wezel, pret: idPreta, x }: PolaJson): Miejsce {
  if (wezel !== undefined) {
    punkt(u, wezel, 'wezel');

    return { wezel: wezel as string };
  }

  const p = pretZ(u, idPreta);
  const L = dlugosc(u, p);
  const w = x === undefined ? L / 2 : jakoLiczba(x, 'x');

  if (w < 0 || w > L) throw new BladNarzedzia(`Pręt ${p.id} ma ${zaokraglij(L)} m, więc x = ${w} m leży poza nim.`);

  return { pret: p.id, t: w / L };
}

const NOWY_SCHEMAT = 'nowy';

interface WybranySchemat {
  readonly u: Uklad;
  readonly id?: string;
}

function schematObciazenia(u: Uklad, dzialanie: IdOddzialywania | undefined, schemat: Json): WybranySchemat {
  if (schemat === NOWY_SCHEMAT) return dodajSchemat(u, dzialanie ?? 'A');

  if (schemat !== undefined) {
    const wskazany = u.przypadki.find((p) => p.id === schemat);

    if (!wskazany) throw new BladNarzedzia(`Nie ma schematu „${String(schemat)}”. Są: ${u.przypadki.map((p) => p.id).join(', ')}, a „${NOWY_SCHEMAT}” dodaje kolejny.`);

    return { u, id: wskazany.id };
  }

  if (!u.obwiednia) return { u };
  const tegoPochodzenia = u.przypadki.find((p) => p.dzialanie === (dzialanie ?? 'A') && !p.ciezarWlasny);

  return tegoPochodzenia ? { u, id: tegoPochodzenia.id } : dodajSchemat(u, dzialanie ?? 'A');
}

function dodajObciazenie(u0: Uklad, dane: PolaJson): UkladZId {
  const kierunek = dane.kierunek === undefined ? 'dol' : jakoTekst(dane.kierunek, 'kierunek', KIERUNKI_ID);
  const dzialanie = dane.dzialanie === undefined ? undefined : jakoTekst(dane.dzialanie, 'dzialanie', ODDZIALYWANIA);
  const { u, id: schemat } = schematObciazenia(u0, dzialanie, dane.schemat);
  const zPochodzeniem = (s: UkladZId): UkladZId => (schemat !== undefined || dzialanie === undefined ? s : { ...s, u: ustawPochodzenie(s.u, s.id, dzialanie) });

  if (dane.q !== undefined) {
    const s = dodajRozlozone(u, pretZ(u, dane.pret).id, jakoLiczba(dane.q, 'q'), kierunek, schemat);
    const pola = Object.fromEntries((['x1', 'x2', 'q1', 'q2', 'nazwa'] as const).flatMap((k) => (dane[k] === undefined ? [] : [[k, dane[k]]])));

    return zPochodzeniem({ ...s, u: { ...s.u, obciazenia: s.u.obciazenia.map((o) => (o.id === s.id ? { ...o, ...pola } as typeof o : o)) } });
  }

  if (dane.P !== undefined) return zPochodzeniem(dodajSile(u, miejsce(u, dane), jakoLiczba(dane.P, 'P'), kierunek, schemat));

  if (dane.M !== undefined) return zPochodzeniem(dodajMoment(u, miejsce(u, dane), jakoLiczba(dane.M, 'M'), schemat));
  throw new BladNarzedzia('Obciążenie konstrukcji to {pret, q} albo {wezel lub pret i x, P} albo {wezel lub pret i x, M}. Pola podaje opis.');
}

const opisSchematu = ({ id, nazwa, dzialanie, grupa }: Uklad['przypadki'][number]): string => `${id}: ${[nazwa, dzialanie, grupa === undefined ? '' : `naraz działa jeden z grupy ${grupa}`].filter(Boolean).join(', ')}`;

export const edytorUkladu: Edytor<Uklad> = {
  co: 'konstrukcja z prętów',
  dane: daneUkladu,
  pola: (u) => ({ ...u, prety: u.prety.map((p) => ({ ...p, dlugosc: zaokraglij(dlugosc(u, p)) })) }),
  czesci: czesciUkladu,
  rachunek: rachunekUkladu,
  liczby: najwiekszeWPretach,
  ustaw: (u, kroki, wartosc, gdzie) => {
    const [a, b, c] = kroki;

    if (a === 'kratownica') return ustawKratownice(u, wartosc === true);

    if (a === 'ciezarWlasny') return zCiezarem(u, wartosc === true);

    if (a === 'wezly' && b !== undefined && kroki.length === 3) {
      const w = punkt(u, b, 'wezel');

      if (c === 'podpora') return ustawPodpore(u, new Set([b]), wartosc === null ? null : { rodzaj: jakoTekst(wartosc, gdzie, PODPORY), kat: 0, wBok: false });

      if (c === 'x' || c === 'y' || c === 'z') return osadzWezel(przesunWezel(u, b, { ...w, [c]: jakoLiczba(wartosc, gdzie) }), b);
    }

    if (a === 'prety' && b !== undefined && kroki.length >= 3) {
      const p = pretZ(u, b);

      if (c === 'dlugosc') return ustawDlugosc(u, b, jakoLiczba(wartosc, gdzie));

      if (c === 'przekroj') {
        const s = u.przekroje.find((q) => q.id === p.przekroj);

        if (kroki.length > 3 && s?.rodzaj !== 'ksztalt') throw new BladNarzedzia(`Pręt ${b} nie ma kształtu z betonu. Podaj cały przekrój jako obiekt.`);

        return ustawKsztalt(u, new Set([b]), przyjmij(ustawPole(s?.rodzaj === 'ksztalt' ? s.ksztalt : {}, kroki.slice(3), wartosc), zPrzekroj));
      }
    }

    return uporzadkuj(przyjmijUklad(ustawPole(u, kroki, wartosc)));
  },
  dodaj: (u, rodzaj, dane) => {
    switch (rodzaj) {
      case 'pret': {
        const s = dodajPret(u, punkt(u, dane.od, 'od'), punkt(u, dane.do, 'do'), dane.kratownica === undefined ? undefined : dane.kratownica === true);

        if (s.pret === null) throw new BladNarzedzia('Taki pręt już jest albo nie ma długości.');

        return { d: s.u, id: s.pret };
      }

      case 'podpora': {
        const w = punkt(u, dane.wezel, 'wezel') as Punkt & { id: string };

        return { d: ustawPodpore(u, new Set([w.id]), { rodzaj: dane.rodzaj === undefined ? 'przegubowaNieprzesuwna' : jakoTekst(dane.rodzaj, 'rodzaj', PODPORY), kat: dane.kat === undefined ? 0 : jakoLiczba(dane.kat, 'kat'), wBok: false }), id: w.id };
      }

      case 'przegub': {
        if (dane.wezel !== undefined) {
          const w = punkt(u, dane.wezel, 'wezel') as Punkt & { id: string };

          return { d: przelaczPrzegubWezla(u, w.id), id: w.id };
        }

        const p = pretZ(u, dane.pret);

        return { d: przelaczPrzegub(u, p.id, jakoTekst(dane.koniec, 'koniec', ['od', 'do'])), id: p.id };
      }

      case 'obciazenie': {
        const s = dodajObciazenie(u, dane);

        return { d: s.u, id: s.id };
      }

      case 'stopa': {
        const { id } = punkt(u, dane.wezel, 'wezel') as Punkt & { id: string };
        const doly = u.prety.flatMap((p) => (daSieOtworzycSlup(u, p) ? podstawa(u, [p.id]) ?? [] : []));

        if (!doly.includes(id)) throw new BladNarzedzia(`Stopa staje pod żelbetowym słupem, w węźle z podporą. Takie są: ${doly.join(', ') || 'żadne'}.`);
        const rama = zObwiednia(u);
        const po = zeStopaRamy(rama, id);

        if (po === rama) throw new BladNarzedzia(`Pod węzłem ${id} stopa już jest: ${idStopy(id)}.`);

        return { d: po, id: idStopy(id) };
      }

      default: return nieDodaje('Konstrukcja', DO_DODANIA)(rodzaj);
    }
  },
  usun: (u, id) => {
    if (u.elementy?.some((e) => e.rodzaj === 'stopa' && idStopy(e.wezel) === id)) return { ...u, elementy: u.elementy.filter((e) => e.rodzaj !== 'stopa' || idStopy(e.wezel) !== id) };

    if (![...u.prety, ...u.wezly, ...u.obciazenia].some((q) => q.id === id)) throw new BladNarzedzia(`Nie ma „${id}”. Pręty: ${u.prety.map((p) => p.id).join(', ')}. Obciążenia: ${u.obciazenia.map((o) => o.id).join(', ')}.`);
    const po = usun(u, new Set([id]));

    if (po.prety.length === 0) throw new BladNarzedzia('To był ostatni pręt. Zamiast usuwać wszystko, otwórz nowy dokument.');

    return po;
  },
  popraw: (u, nr) => {
    const w = policzUklad(u);
    const poprawka = w.ok ? undefined : w.mechanizm?.poprawki[nr];

    if (!poprawka) throw new BladNarzedzia(w.ok ? 'Ta konstrukcja stoi, więc nie ma czego poprawiać.' : `Nie ma poprawki ${nr}.`);

    return uporzadkuj(zmienUklad(u, poprawka));
  },
};
