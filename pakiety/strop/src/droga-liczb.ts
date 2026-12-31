import {
  ciezarWarstwy, coZmienia, droga, ID_CIEZARU_WLASNEGO, Liczba, liczbyW, PASMO, projektPlyty, przypadkiPodstawowe, zbudujModel,
  type Dokument, type Droga, type IdOddzialywania, type MiejsceWDokumencie, type Plyta, type Projekt, type SkadDana, type ZrodloLiczby,
} from '@strzemie/silnik';
import { pl } from '@strzemie/silnik/zapis';
import { CIEZAR_BEZ_PLYTY, osobnePrzesla, podPlyta } from './odpowiedz.ts';
import { opisaneWarstwy } from './podloga.ts';
import { ileSztuk, nazwaElementu, type Droga as DrogaReakcji, type Polaczenie, type Teczka } from './schemat.ts';
import { silySztuki, skrajneStyku, type Sily, type SilySztuki } from './sily.ts';
import { czyZeStyku, idZeStyku, projektZSilami, unoszace } from './sprawdz.ts';

export interface SztukaStropu {
  readonly element: string;
  readonly nr: number;
}

type Ugieta = Projekt | Plyta;

type Obciazenie = Projekt['obciazenia'][number];

type ObciazenieZeStyku = SilySztuki['dostaje'][number];

interface KtoraCzesc {
  readonly dzialanie: IdOddzialywania;
  readonly unosi: boolean;
}

interface Reakcja {
  readonly doc: Ugieta;
  readonly droga: DrogaReakcji;
  readonly podpora: number;
  readonly czesc: KtoraCzesc;
}

const DOKLADNIE = 1e-9;

const tyleSamo = (a: number, b: number): boolean => Math.abs(a - b) <= DOKLADNIE * Math.max(1, Math.abs(a), Math.abs(b));

const jakBelka = (doc: Ugieta): Projekt => ('rodzaj' in doc ? projektPlyty(doc) : doc);

function udzialy({ doc, droga: jak, podpora, czesc }: Reakcja): ReadonlyMap<string, number> | null {
  const projekt = jak === 'pasmo' ? osobnePrzesla(jakBelka(doc)) : jakBelka(doc);
  const statyka = przypadkiPodstawowe(zbudujModel(projekt));

  if (!statyka.ok) return null;
  const suma = new Map<string, number>();

  for (const { dzialanie, idObciazenia, reakcje } of statyka.wartosc) {
    if (dzialanie !== czesc.dzialanie) continue;
    const R = reakcje[podpora]!.R;
    suma.set(idObciazenia, (suma.get(idObciazenia) ?? 0) + (dzialanie === 'G' ? R : czesc.unosi ? Math.min(0, R) : Math.max(0, R)));
  }

  return suma;
}

const nazwaUdzialu = (doc: Ugieta, id: string): string => {
  if (id === ID_CIEZARU_WLASNEGO) return 'rodzaj' in doc ? '„Ciężar płyty”' : '„Ciężar własny”';
  const o = doc.obciazenia.find((q) => q.id === id)!;

  return 'x' in o ? `„${o.nazwa}” w x = ${pl(o.x, 2)} m` : `„${o.nazwa}”`;
};

function kandydaciUdzialu(doc: Ugieta, id: string): readonly Liczba[] {
  const nr = doc.obciazenia.findIndex((o) => o.id === id);

  if ('rodzaj' in doc) {
    const dane = Liczba.dane(doc);

    return [...liczbyW(dane.belka), ...(nr >= 0 ? liczbyW(dane.obciazenia[nr]!) : [dane.grubosc, dane.materialy.ciezar])];
  }

  const dane = Liczba.dane(doc);

  return [...liczbyW(dane.belka), ...(nr >= 0 ? liczbyW(dane.obciazenia[nr]!) : [...liczbyW(dane.przekroj), dane.materialy.ciezar])];
}

function wlasnyBezPlyty(projekt: Projekt): number {
  const o = podPlyta(projekt).obciazenia.find((v) => v.id === CIEZAR_BEZ_PLYTY);

  return o?.rodzaj === 'liniowe' ? o.q1 : Number.NaN;
}

export class DrogaStropu {
  readonly #t: Teczka;
  readonly #sily: Sily;
  readonly #dokumenty = new Map<Dokument, SztukaStropu>();
  readonly #reakcje = new Map<string, Liczba>();
  readonly #podlogi = new Map<Obciazenie, Liczba>();
  readonly #ciezary = new Map<Projekt, Liczba>();

  constructor(t: Teczka, sily: Sily) {
    this.#t = t;
    this.#sily = sily;
  }

  zna(sztuka: SztukaStropu, ...dokumenty: readonly Dokument[]): this {
    for (const dokument of dokumenty) this.#dokumenty.set(dokument, sztuka);

    return this;
  }

  droga(liczba: Liczba): Droga {
    return droga(liczba, this.skad);
  }

  readonly skad: SkadDana = (miejsce) => {
    if (miejsce.dokument === this.#t) return null;
    const sztuka = this.#dokumenty.get(miejsce.dokument);

    return sztuka ? this.#wyzej(miejsce, sztuka) : [];
  };

  dostaje({ element, nr }: SztukaStropu): readonly Liczba[] {
    return (silySztuki(this.#sily, element, nr)?.dostaje ?? []).flatMap((styk) => {
      const { zmienne } = skrajneStyku(styk.sila[this.#t.ustawienia.skladanie]);

      return [this.#reakcja(styk, { dzialanie: 'G', unosi: false }), ...zmienne.flatMap(({ dzialanie, max }) => (max > 0 ? [this.#reakcja(styk, { dzialanie, unosi: false })] : []))];
    });
  }

  #jestPlyta({ element }: SztukaStropu): boolean { return this.#t.elementy[this.#nrElementu(element)]!.rodzaj === 'plyta'; }

  #nrElementu(id: string): number { return this.#t.elementy.findIndex((e) => e.id === id); }

  #zTeczki(sciezka: readonly string[]): readonly ZrodloLiczby[] {
    const zrodlo = Liczba.zMiejsca({ dokument: this.#t, sciezka });

    return zrodlo ? [zrodlo] : [];
  }

  #wElemencie({ element }: SztukaStropu, sciezka: readonly string[]): readonly ZrodloLiczby[] {
    const nr = this.#nrElementu(element);

    return this.#zTeczki(['elementy', String(nr), this.#jestPlyta({ element, nr: 0 }) ? 'plyta' : 'projekt', ...sciezka]);
  }

  #wyzej({ dokument, sciezka }: MiejsceWDokumencie, sztuka: SztukaStropu): readonly ZrodloLiczby[] {
    const [grupa, nr, pole] = sciezka;

    if (grupa === 'przekroj' && nr !== undefined && this.#jestPlyta(sztuka)) return nr === 'h' ? this.#wElemencie(sztuka, ['grubosc']) : [Liczba.przyjeta('Pasmo płyty, które liczymy jak belkę', PASMO, 'mm')];

    if (grupa !== 'obciazenia' || nr === undefined || pole === undefined) return this.#wElemencie(sztuka, sciezka);
    const o = (dokument as Ugieta).obciazenia[Number(nr)]!;

    if (czyZeStyku(o)) return this.#zeStyku(sztuka, o, pole);
    const element = this.#t.elementy[this.#nrElementu(sztuka.element)]!;

    if (o.id === CIEZAR_BEZ_PLYTY && element.rodzaj === 'belka') return pole.startsWith('x') ? this.#wElemencie(sztuka, ['belka', 'dlugosc']) : [this.#ciezarBezPlyty(element.projekt, sztuka)];
    const swoje = element.rodzaj === 'plyta' ? element.plyta.obciazenia : element.rodzaj === 'belka' ? element.projekt.obciazenia : [];
    const swojNr = swoje.findIndex((q) => q.id === o.id);

    return this.#podloga(swoje[swojNr], pole, sztuka, swojNr) ?? this.#wElemencie(sztuka, ['obciazenia', String(swojNr), ...sciezka.slice(2)]);
  }

  #podloga(o: Obciazenie | undefined, pole: string, sztuka: SztukaStropu, nr: number): readonly ZrodloLiczby[] | null {
    if (o?.rodzaj !== 'liniowe' || !pole.startsWith('q')) return null;
    const warstwy = opisaneWarstwy(o);

    if (!warstwy) return null;

    const skladniki = warstwy.map((w, i) => {
      const wWarstwie = (co: string): readonly ZrodloLiczby[] => this.#wElemencie(sztuka, ['obciazenia', String(nr), 'zeStropu', 'strop', 'warstwy', String(i), co]);

      return Liczba.zRachunku(`Warstwa podłogi „${w.nazwa}”`, ciezarWarstwy(w), 'kN/m²', () => ('g' in w ? wWarstwie('g') : [...wWarstwie('grubosc'), ...wWarstwie('ciezar')]));
    });

    const razem = this.#podlogi.get(o) ?? Liczba.zRachunku('Warstwy podłogi', o.q1, 'kN/m²', skladniki);
    this.#podlogi.set(o, razem);

    return [razem];
  }

  #ciezarBezPlyty(projekt: Projekt, sztuka: SztukaStropu): Liczba {
    const gotowy = this.#ciezary.get(projekt);

    if (gotowy) return gotowy;
    const dane = Liczba.dane(projekt);

    const ciezar = Liczba.zRachunku('Ciężar belki bez płyty', wlasnyBezPlyty(projekt), 'kN/m', () => coZmienia(projekt, [...liczbyW(dane.przekroj), dane.materialy.ciezar], (p) => [wlasnyBezPlyty(p)]).flat()
      .flatMap((l) => (l.pochodzenie.rodzaj === 'dane' ? this.#wElemencie(sztuka, l.pochodzenie.sciezka) : [])));

    this.#ciezary.set(projekt, ciezar);

    return ciezar;
  }

  #zeStyku(sztuka: SztukaStropu, o: Obciazenie, pole: string): readonly ZrodloLiczby[] {
    const { dzialanie } = o;
    const styk = silySztuki(this.#sily, sztuka.element, sztuka.nr)?.dostaje.find(({ polaczenie }) => [dzialanie, unoszace(dzialanie)].some((co) => idZeStyku(polaczenie, co) === o.id));

    if (!styk) return [];
    const { polaczenie } = styk;

    if (pole === 'x') return this.#zTeczki(['polaczenia', String(this.#t.polaczenia.indexOf(polaczenie)), 'do', 'x']);

    if (pole.startsWith('x')) return this.#wElemencie(sztuka, ['belka', 'dlugosc']);

    if (pole !== 'P' && !pole.startsWith('q')) return [];

    return [this.#reakcja(styk, { dzialanie, unosi: idZeStyku(polaczenie, unoszace(dzialanie)) === o.id })];
  }

  #reakcja({ polaczenie, sila }: ObciazenieZeStyku, czesc: KtoraCzesc): Liczba {
    const { dzialanie, unosi } = czesc;
    const klucz = `${polaczenie.id}|${dzialanie}|${unosi}`;
    const gotowa = this.#reakcje.get(klucz);

    if (gotowa) return gotowa;
    const { stale, zmienne } = skrajneStyku(sila[this.#t.ustawienia.skladanie]);
    const skrajne = zmienne.find((z) => z.dzialanie === dzialanie);
    const R = dzialanie === 'G' ? stale : skrajne?.[unosi ? 'min' : 'max'] ?? Number.NaN;
    const wyzej = this.#t.elementy[this.#nrElementu(polaczenie.z.element)]!;
    const nr = polaczenie.z.nr ?? 0;
    const kto = `${nazwaElementu(wyzej)}${ileSztuk(wyzej) > 1 ? ` ${nr + 1}` : ''}`;
    const jednostka = polaczenie.do.x === undefined ? 'kN/m' : 'kN';
    const liczba = Liczba.zRachunku(`${kto} oddaje ${dzialanie === 'G' ? 'stałe' : unosi ? 'zmienne, które unoszą' : 'zmienne'}`, R, jednostka, () => this.#zUdzialow(polaczenie, { element: wyzej.id, nr }, czesc, R, jednostka));
    this.#reakcje.set(klucz, liczba);

    return liczba;
  }

  #zUdzialow(p: Polaczenie, sztuka: SztukaStropu, czesc: KtoraCzesc, R: number, jednostka: string): readonly ZrodloLiczby[] {
    const sily = silySztuki(this.#sily, sztuka.element, sztuka.nr);
    const element = sily?.sztuka.element;
    const doc = !sily || !element ? null : element.rodzaj === 'plyta' ? element.plyta : projektZSilami(this.#t, sily);

    if (!doc) return [];
    this.#dokumenty.set(doc, sztuka);
    const reakcja: Reakcja = { doc, droga: p.droga ?? this.#t.ustawienia.droga, podpora: doc.belka.podpory.findIndex((q) => q.id === p.z.podpora), czesc };
    const swoje = udzialy(reakcja);

    if (!swoje) return [];
    const razem = [...swoje.values()].reduce((suma, v) => suma + v, 0);

    if (!tyleSamo(razem, R)) return [];

    return [...swoje].flatMap(([id, v]) => (Math.abs(v) <= DOKLADNIE ? [] : [Liczba.zRachunku(`Z tego od obciążenia ${nazwaUdzialu(doc, id)}`, v, jednostka, () =>
      coZmienia<Ugieta>(doc, kandydaciUdzialu(doc, id), (d) => [udzialy({ ...reakcja, doc: d })?.get(id) ?? Number.NaN]).flat())]));
  }
}
