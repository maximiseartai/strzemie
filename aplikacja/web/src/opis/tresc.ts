import { decydujacy, DOCISK_SLUPA, POLACZENIE_ZE_SLUPEM, TABELA_ODDZIALYWAN, ZAKOTWIENIE_W_STOPIE, ZAKRES_ELEMENTU, zakresSlupa, zapasSlupa, type IdOddzialywania, type NieObejmuje, type Plyta, type Projekt, type Sprawdzenie, type Uwaga, type WynikAnalizy } from '@strzemie/silnik';
import {
  ileSztuk, naGranicyElementu, nazwaElementu, PODSTAWA, policzSily, pozycjeStropu, silySztuki, sprawdzElement, stanElementu, zbierzObciazenia,
  type Element, type PozycjaStropu, type Sily, type SilySztuki, type StanElementu, type Teczka, type WynikElementu, type ZebraneObciazenia, type ZPozycji,
} from '@strzemie/strop';
import type { StopaUkladu, WynikBelkiStalowej, WynikSlupaUkladu } from '@strzemie/uklady';
import { odpowiedzStali } from '../stal/slowa.ts';
import { wykorzystanie } from '../format.ts';
import { wniosek } from '../notka/tresc.ts';
import { naGranicySlowami, odpowiedz, oPrecie } from '../powloka/werdykt.ts';
import { zapasSilSlowami } from '../slup/slowa.ts';
import { dokladnyZapas } from '../stan/analiza.ts';
import { odpowiedz as odpowiedzStopy } from '../stopa/slowa.ts';
import { pasmoPlyty } from '../teczka/elementy.ts';
import { autor, czytelnik, type Luka } from './koniec.tsx';

export type Rachunek =
  | { rodzaj: 'plyta'; plyta: Plyta; projekt: Projekt; wynik: WynikAnalizy }
  | { rodzaj: 'belka'; projekt: Projekt; wynik: WynikAnalizy }
  | { rodzaj: 'slup'; wynik: WynikSlupaUkladu | null }
  | { rodzaj: 'stopa'; wynik: StopaUkladu | null }
  | { rodzaj: 'belkaStalowa'; wynik: WynikBelkiStalowej };

export interface PozycjaOpisu extends PozycjaStropu {
  nazwa: string;
  sztuka: number;
  rownoObciazone: number[];
  sily: SilySztuki;
  zebrane: ZebraneObciazenia;
  rachunek: Rachunek;
  sprawdzenia: readonly Sprawdzenie[];
  stan: StanElementu;
  wytezenie: number | null;
  naGranicy: Sprawdzenie | null;
  zdanie: string;
  zle: boolean;
}

export interface OpisStropu {
  t: Teczka;
  sily: Sily;
  pozycje: PozycjaOpisu[];
  nieliczone: { nazwa: string; powod: string }[];
}

const pamiec = new WeakMap<Teczka, OpisStropu>();

export function opisStropu(t: Teczka): OpisStropu {
  let o = pamiec.get(t);

  if (!o) pamiec.set(t, (o = zloz(t)));

  return o;
}

function zloz(t: Teczka): OpisStropu {
  const sily = policzSily(t);

  const wyniki = new Map(t.elementy.flatMap((e) => { const w = sprawdzElement(t, sily, e.id);

 return w ? [[e.id, w] as const] : []; }));

  const pozycje = pozycjeStropu(t, sily).flatMap((p) => {
    const w = wyniki.get(p.element.id);

    return w ? [pozycja(t, sily, p, w, stanElementu(t, sily, wyniki, p.element.id).stan)] : [];
  });

  const nieliczone = !sily.ok ? sily.uwagi.map((u) => ({ nazwa: 'Strop', powod: u.tresc })) : [...sily.nieliczone].map(([id, q]) => ({ nazwa: nazwaElementu(t.elementy.find((e) => e.id === id)!), powod: q.powod }));

  return { t, sily, pozycje, nieliczone };
}

function pozycja(t: Teczka, sily: Sily, p: PozycjaStropu, w: WynikElementu, stan: StanElementu): PozycjaOpisu {
  const { nry, wytezenie, decyduje } = w.wersje[w.miarodajny]!;
  const sztuka = nry[0]!;
  const rachunek = rachunekSztuki(p.element, w);
  const nazwa = nazwaElementu(p.element);

  return {
    ...p, nazwa, sztuka, rownoObciazone: nry, sily: silySztuki(sily, p.element.id, sztuka)!, zebrane: zbierzObciazenia(t, sily, p.element.id, sztuka)!, rachunek, stan,
    sprawdzenia: sprawdzeniaRachunku(rachunek), wytezenie: decyduje ? wytezenie : null, naGranicy: naGranicyElementu(w.wersje), ...zdaniePozycji(nazwa, rachunek),
  };
}

const zPlyty = (plyta: Plyta, wynik: WynikAnalizy): Rachunek => ({ rodzaj: 'plyta', plyta, projekt: pasmoPlyty(plyta), wynik });

function rachunekSztuki(e: Element, w: WynikElementu): Rachunek {
  switch (w.rodzaj) {
    case 'plyta': return zPlyty((e as Extract<Element, { rodzaj: 'plyta' }>).plyta, w.wersje[w.miarodajny]!.wynik);
    case 'belka': { const { projekt, wynik } = w.wersje[w.miarodajny]!;

 return { rodzaj: 'belka', projekt, wynik }; }

    case 'slup': return { rodzaj: 'slup', wynik: w.wersje[w.miarodajny]!.wynik };
    case 'stopa': return { rodzaj: 'stopa', wynik: w.wersje[w.miarodajny]!.wynik };
    default: return w satisfies never;
  }
}

export function sprawdzeniaRachunku({ wynik }: Rachunek): readonly Sprawdzenie[] {
  if (!wynik?.ok) return [];

  return 'analiza' in wynik ? wynik.analiza.sprawdzenia : 'sprawdzenia' in wynik ? wynik.sprawdzenia : wynik.wynik.sprawdzenia;
}

export function nieObejmuje(r: Rachunek): readonly NieObejmuje[] {
  switch (r.rodzaj) {
    case 'plyta':
    case 'belka':
    case 'belkaStalowa': return ZAKRES_ELEMENTU[r.rodzaj];
    case 'slup': return zakresSlupa(r.wynik?.ok === true && r.wynik.dane.odpornosc !== undefined);
    case 'stopa': return r.wynik?.ok ? r.wynik.wynik.nieObejmuje : ZAKRES_ELEMENTU.stopa;
    default: return r satisfies never;
  }
}

function bezPolaczenia(r: Rachunek): readonly NieObejmuje[] {
  return nieObejmuje(r).flatMap((q) => (q.id === ZAKOTWIENIE_W_STOPIE.id ? [] : [q.id === POLACZENIE_ZE_SLUPEM.id ? DOCISK_SLUPA : q]));
}

export const zdanieZPretamiWStopie = (zdanie: string): string => zdanie.replace(POLACZENIE_ZE_SLUPEM.dopelniacz, DOCISK_SLUPA.dopelniacz);

const zPunktem = ({ dopelniacz, punkt }: NieObejmuje): string => (punkt ? `${dopelniacz} (${punkt})` : dopelniacz);

export function lukiZakresu(r: Rachunek, zPretamiWStopie = false): Luka[] {
  const zakres = zPretamiWStopie ? bezPolaczenia(r) : nieObejmuje(r);

  return [...(zakres.length > 0 ? [czytelnik(`Nie sprawdzono: ${zakres.map(zPunktem).join('; ')}.`)] : []), ...zakres.map(({ tresc, punkt }) => autor(punkt ? `${tresc} ${punkt}.` : tresc))];
}

export function uwagiRachunku(r: Rachunek): readonly Uwaga[] {
  const { wynik } = r;

  if (!wynik?.ok || 'sprawdzenia' in wynik) return [];
  const naKoncu = new Set(nieObejmuje(r).map(({ tresc }) => tresc));

  return ('analiza' in wynik ? wynik.analiza.uwagi : wynik.wynik.uwagi).filter(({ tresc }) => !naKoncu.has(tresc));
}

interface ZdaniePozycji {
  zdanie: string;
  zle: boolean;
}

function zdanieZWyniku(nazwa: string, r: Rachunek, pominiete: readonly Uwaga[]): ZdaniePozycji {
  if (r.wynik === null) return { zdanie: 'Bez prętów. Poniżej są tylko siły, a o nośności program nic nie mówi.', zle: false };

  if (!r.wynik.ok) return { zdanie: `Nie da się policzyć. ${r.wynik.uwagi.map((u) => u.tresc).join(' ')}`, zle: true };

  if (r.rodzaj === 'belkaStalowa') {
    const { zdanie, przekroczony } = odpowiedzStali(r.wynik);

    return { zdanie: przekroczony ? `${zdanie}. ${przekroczony.opis}` : pominiete.length > 0 ? `${zdanie}.` : `${zdanie}. Spełnia wszystkie sprawdzane warunki.`, zle: przekroczony !== null };
  }

  if (r.rodzaj === 'stopa') { const o = odpowiedzStopy(r.wynik);

 return { zdanie: `${o.zdanie}. ${o.pod}`, zle: o.zle !== null }; }

  if (r.rodzaj === 'slup') {
    const { mnoznik } = zapasSlupa(r.wynik.dane);
    const { zdanie, przekroczony } = odpowiedz({ sprawdzenia: r.wynik.wynik.sprawdzenia, zapas: { mnoznik }, pominiete });

    if (przekroczony) return { zdanie: `${oPrecie(zdanie, nazwa)}. ${przekroczony.opis}`, zle: true };

    if (pominiete.length > 0) return { zdanie: `${oPrecie(zdanie, nazwa)}.`, zle: false };

    return { zdanie: [`${nazwa} spełnia wszystkie sprawdzane warunki.`, zapasSilSlowami(mnoznik)].filter(Boolean).join(' '), zle: false };
  }

  const { sprawdzenia } = r.wynik.analiza;
  const oBelce = wniosek(sprawdzenia, dokladnyZapas(r.wynik), r.projekt, pominiete);

  return { zdanie: oPrecie(r.rodzaj === 'plyta' ? oBelce.replace('z ciężarem belki', 'z ciężarem płyty') : oBelce, nazwa), zle: sprawdzenia.some((s) => s.status === 'przekroczone') };
}

export function pominieteWRachunku({ wynik }: Rachunek): readonly Uwaga[] {
  if (!wynik?.ok) return [];

  if ('sily' in wynik) return wynik.sily.pominiete;

  return ('pominiete' in wynik && wynik.pominiete) || [];
}

export function zdaniePozycji(nazwa: string, r: Rachunek): ZdaniePozycji {
  const pominiete = pominieteWRachunku(r);
  const { zdanie, zle } = zdanieZWyniku(nazwa, r, pominiete);

  return { zdanie: [zdanie, ...pominiete.map((q) => q.tresc)].join(' '), zle };
}

export const numerPozycji = ({ pozycje }: OpisStropu, id: string): string => {
  const p = pozycje.find((q) => q.element.id === id);

  return p ? `Poz. ${p.nr}` : '';
};

export const wymien = (co: readonly (string | number)[]): string => (co.length < 2 ? co.join('') : `${co.slice(0, -1).join(', ')} i ${co.at(-1)}`);

export const kategoria = (d: IdOddzialywania): string => { const { nazwa } = TABELA_ODDZIALYWAN[d];

 return nazwa.charAt(0).toLowerCase() + nazwa.slice(1); };

export const nazwaZrodla = ({ t }: OpisStropu, { element, nry }: ZPozycji): string => {
  const e = t.elementy.find((q) => q.id === element)!;

  return ileSztuk(e) > 1 ? `${nazwaElementu(e)} ${wymien(nry.map((n) => n + 1))}` : nazwaElementu(e);
};

export const skadSila = (o: OpisStropu, { element, podpora }: ZPozycji): string =>
  `z ${numerPozycji(o, element).toLowerCase()}, ${podpora === PODSTAWA ? 'podstawa' : `podpora ${podpora}`}`;

export const ktoreSztuki = ({ element, rownoObciazone }: PozycjaOpisu): string => {
  const ile = ileSztuk(element);

  if (ile < 2) return '';

  if (rownoObciazone.length === ile) return `Wszystkie sztuki, ${ile}, są obciążone tak samo.`;

  return `Najbardziej obciążona z ${ile} sztuk: ${wymien(rownoObciazone.map((n) => n + 1))}. Pozostałe mają ten sam przekrój i pręty.`;
};

export function coDecyduje(sprawdzenia: readonly Sprawdzenie[], naGranicy: Sprawdzenie | null): string {
  const s = decydujacy(sprawdzenia);

  return [...(s ? [s.nazwa] : []), ...naGranicySlowami(naGranicy)].join(', ');
}

export const wykorzystaniePozycji = (p: PozycjaOpisu): string => (p.stan === 'bezPretow' ? 'bez prętów' : p.wytezenie === null ? '–' : wykorzystanie(p.wytezenie));
