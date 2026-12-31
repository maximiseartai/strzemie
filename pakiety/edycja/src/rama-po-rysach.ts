import { mnoznikiOdniesienia, poleKola, przygotujPrzekrojePoRysach, zbudujModel, type Model, type PoprawkaPrzypadku, type Projekt, type Przekroj, type Przypadek, type PrzekrojePoRysach, type PrzygotowanePrzekroje, type StanPoRysach, type Tablica } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { ciagPreta, obrotWPlaszczyznie, osiePreta, ramaPoRysach, ramaWKombinacjach, wPlaszczyznie, zlozStany, type ElementBelka, type ElementSlup, type MomentyKoncow, type Policzony, type Pret, type PretPoRysach, type RamaPoRysach, type RamaWKombinacjach, type Stan, type Uklad } from '@strzemie/uklady';
import { belkaZPreta, daSieOtworzyc, elementPreta, silyNaModelu } from './rygiel.ts';
import { betonSlupa, daSieOtworzycSlup, przekrojSlupa, zSlupem } from './slup.ts';
import { dlugosc, jestZelbetowy, konce, pret } from './uklad.ts';

export interface PoprawkiPreta {
  readonly odObciazen: readonly PoprawkaPrzypadku['odObciazeniaKNm'][];
  readonly zCalejRamy: Required<PoprawkaPrzypadku>['zCalejRamy'];
}

type MomentyPretow = ReadonlyMap<number, MomentyKoncow>;

interface KawalekCzlonu {
  readonly nr: number;
  readonly odM: number;
  readonly doM: number;
}

interface Czlon {
  readonly id: string;
  readonly model: Model;
  readonly kawalki: readonly KawalekCzlonu[];
  readonly przekroje: PrzygotowanePrzekroje;
}

const STANY = ['poLatach', 'zarazPoObciazeniu'] as const satisfies readonly StanPoRysach[];

const NAJWIECEJ_PRZEJSC = 8;

const ZBIEGLO = 0.005;

const TA_SAMA_STACJA_M = 1e-9;

const PUNKTOW_NA_PRECIE = 40;

const PRZEGUB = { pion: 'zablokowany', wzdluz: 'zablokowany', obrot: 'wolny' } as const;

interface PrzekrojZastepczy {
  readonly przekroj: Przekroj;
  readonly otulina: number;
  readonly dol: { readonly liczba: number; readonly srednica: number };
  readonly gora: { readonly liczba: number; readonly srednica: number };
}

const zginaSieWPionie = (u: Uklad, id: string): boolean => obrotWPlaszczyznie(osiePreta(...konce(u, pret(u, id)), pret(u, id).obrot).osie) === 'obrot';

function prostokatSlupa(u: Uklad, id: string, { zbrojenie: { otulina, prety, strzemiona } }: ElementSlup): PrzekrojZastepczy | null {
  const p = przekrojSlupa(u, pret(u, id));

  if (!p) return null;

  if (p.ksztalt === 'prostokat') {
    if (prety.uklad !== 'boki') return null;

    if (zginaSieWPionie(u, id)) return { przekroj: p, otulina, dol: prety.dol, gora: prety.gora };

    const bokZNarozami = (miedzy: { readonly liczba: number; readonly srednica: number }) => {
      const pole = poleKola(prety.dol.srednica) + poleKola(prety.gora.srednica) + miedzy.liczba * poleKola(miedzy.srednica);
      const liczba = 2 + miedzy.liczba;

      return { liczba, srednica: Math.sqrt((4 * pole) / (Math.PI * liczba)) };
    };

    return { przekroj: { ksztalt: 'prostokat', b: p.h, h: p.b }, otulina, dol: bokZNarozami(prety.przod), gora: bokZNarozami(prety.tyl) };
  }

  if (prety.uklad !== 'okrag') return null;

  const h = (p.srednica * Math.sqrt(3)) / 2;
  const promienPretow = p.srednica / 2 - otulina - strzemiona.srednica - prety.srednica / 2;
  const polowa = { liczba: prety.liczba / 2, srednica: prety.srednica };

  return { przekroj: { ksztalt: 'prostokat', b: poleKola(p.srednica) / h, h }, otulina: h / 2 - promienPretow / Math.SQRT2 - strzemiona.srednica - prety.srednica / 2, dol: polowa, gora: polowa };
}

const podpora = (koniec: string, x: number, wzdluz: 'zablokowany' | 'wolny'): Projekt['belka']['podpory'][number] => ({ id: koniec, x, wiezy: { ...PRZEGUB, wzdluz }, blokujeSkrecanie: true, szerokosc: 300, osiadanie: 0 });

function belkaZeSlupa(u: Uklad, id: string): { belka: Projekt; e: ElementBelka } | null {
  const { e: slup } = zSlupem(u, id);
  const zastepczy = prostokatSlupa(u, id, slup);

  if (!zastepczy) return null;

  const L = dlugosc(u, pret(u, id));
  const { id: _, rodzaj: __, wiek = 28, ...beton } = betonSlupa(u, id);
  const { stalPodluzna, stalStrzemion, srodowisko, parametry, zbrojenie: { strzemiona: { srednica, rozstaw } } } = slup;

  const zbrojenie: Projekt['zbrojenie'] = {
    otulina: zastepczy.otulina, polki: null, strzemiona: [{ id: 's', odX: 0, doX: L, srednica, ramiona: 2, rozstaw }],
    prety: (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, ...zastepczy[polozenie], odX: 0, doX: L })),
  };

  return {
    belka: {
      wersja: 1, nazwa: id, belka: { dlugosc: L, podpory: [podpora(pret(u, id).od, 0, 'zablokowany'), podpora(pret(u, id).do, L, 'wolny')] }, przekroj: zastepczy.przekroj, ciezarWlasny: false, obciazenia: [],
      materialy: { ...beton, stalPodluzna, stalStrzemion }, srodowisko: { ...srodowisko, wiekObciazenia: wiek }, zbrojenie, parametry,
    },
    e: { id: slup.id, rodzaj: 'belka', prety: [id], stalPodluzna, stalStrzemion, srodowisko, zbrojenie, parametry },
  };
}

function kawalkiCzlonu(u: Uklad, prety: readonly string[]): KawalekCzlonu[] {
  let odM = 0;

  return prety.map((id) => {
    const kawalek = { nr: u.prety.findIndex((p) => p.id === id), odM, doM: odM + dlugosc(u, pret(u, id)) };

    odM = kawalek.doM;

    return kawalek;
  });
}

function bezPrzechylu(u: Uklad): Uklad {
  if (!u.obwiednia?.przechyl) return u;

  const { przechyl: _, ...obwiednia } = u.obwiednia;

  return { ...u, obwiednia };
}

function czlon(u: Uklad, { id }: Pret): Czlon | null {
  const rygiel = daSieOtworzyc(u, pret(u, id));

  if (rygiel && !zginaSieWPionie(u, id)) return null;

  const zrodlo = rygiel ? { belka: belkaZPreta(u, id), e: elementPreta(u, id) } : belkaZeSlupa(u, id);

  if (!zrodlo) return null;

  const model = zbudujModel(zrodlo.belka, undefined, { N: true });
  const sily = silyNaModelu({ u, e: zrodlo.e, model });

  if (!sily.ok) return null;

  const wPionie = zginaSieWPionie(u, id);
  const przypadki = sily.przypadki.map((p): Przypadek => ({ ...p, sily: { ...p.sily, M: wPionie ? p.sily.M : (p.sily.bok?.M ?? new Float64Array(p.sily.M.length)), bok: null } }));

  return { id, model, kawalki: kawalkiCzlonu(u, rygiel ? ciagPreta(u, id) : [id]), przekroje: przygotujPrzekrojePoRysach({ model, przypadki }) };
}

const srednia = (t: Tablica, i: number): number => (wymagane(t[i], 'stacja') + wymagane(t[i + 1], 'stacja')) / 2;

function pretyPoRysach({ kawalki }: Czlon, { xM, podatnosc1M_KNm, krzywiznaBezMomentu1M, podatnoscWzdluz1KN, skrocenieOdSkurczu }: PrzekrojePoRysach): [number, PretPoRysach][] {
  return kawalki.map(({ nr, odM, doM }) => {
    const punkty = Array.from({ length: PUNKTOW_NA_PRECIE }, () => ({ xM: 0, wagaM: 0, podatnosc1M_KNm: 0, krzywiznaBezMomentu1M: 0 }));

    for (const [i, od] of xM.subarray(0, -1).entries()) {
      const wagaM = wymagane(xM[i + 1], 'stacja') - od;
      const srodekM = od + wagaM / 2;

      if (wagaM < TA_SAMA_STACJA_M || srodekM < odM || srodekM > doM) continue;

      const punkt = wymagane(punkty[Math.min(PUNKTOW_NA_PRECIE - 1, Math.floor((PUNKTOW_NA_PRECIE * (srodekM - odM)) / (doM - odM)))], 'punkt');

      punkt.xM += wagaM * (srodekM - odM);
      punkt.wagaM += wagaM;
      punkt.podatnosc1M_KNm += wagaM * srednia(podatnosc1M_KNm, i);
      punkt.krzywiznaBezMomentu1M += wagaM * srednia(krzywiznaBezMomentu1M, i);
    }

    return [nr, {
      podatnoscWzdluz1KN, skrocenieOdSkurczu,
      punkty: punkty.filter((p) => p.wagaM > 0).map((p) => ({ xM: p.xM / p.wagaM, wagaM: p.wagaM, podatnosc1M_KNm: p.podatnosc1M_KNm / p.wagaM, krzywiznaBezMomentu1M: p.krzywiznaBezMomentu1M / p.wagaM })),
    }];
  });
}

const naStacjach = ({ kawalki }: Pick<Czlon, 'kawalki'>, momenty: ReadonlyMap<number, MomentyKoncow>) => (xM: Tablica): Tablica => Float64Array.from(xM, (x, i) => {
  const drugaStrona = i > 0 && Math.abs(x - wymagane(xM[i - 1], 'stacja')) < TA_SAMA_STACJA_M;
  const kawalek = wymagane(kawalki.find((k) => x < k.doM + (drugaStrona ? -TA_SAMA_STACJA_M : TA_SAMA_STACJA_M)) ?? kawalki.at(-1), 'pręt pod stacją');
  const { poczatekKNm, koniecKNm } = wymagane(momenty.get(kawalek.nr), 'poprawka pręta');

  return poczatekKNm + ((koniecKNm - poczatekKNm) * (x - kawalek.odM)) / (kawalek.doM - kawalek.odM);
});

export interface MomentyWStanie {
  readonly wynik: Policzony;
  readonly sprezysty: Stan;
  readonly zmiana: ReadonlyMap<number, MomentyKoncow>;
  readonly odSkurczu: ReadonlyMap<number, MomentyKoncow>;
}

interface Uzgodniona {
  readonly zmiana: MomentyPretow;
  readonly odObciazen: readonly MomentyPretow[];
  readonly odSkurczu: MomentyPretow;
}

const razem = (a: MomentyPretow, b: MomentyPretow): Map<number, MomentyKoncow> => new Map([...a].map(([nr, m]) => {
  const drugie = wymagane(b.get(nr), 'moment pręta');

  return [nr, { poczatekKNm: m.poczatekKNm + drugie.poczatekKNm, koniecKNm: m.koniecKNm + drugie.koniecKNm }];
}));

const razyZwrot = (momenty: MomentyPretow, zwrot: number): Map<number, MomentyKoncow> => new Map([...momenty].map(([nr, m]) => [nr, { poczatekKNm: zwrot * m.poczatekKNm, koniecKNm: zwrot * m.koniecKNm }]));

const liczby = (momenty: MomentyPretow): number[] => [...momenty.values()].flatMap(({ poczatekKNm, koniecKNm }) => [poczatekKNm, koniecKNm]);

function roznica(a: MomentyPretow, b: MomentyPretow): number {
  const [przed, po] = [liczby(a), liczby(b)];

  return Math.max(...po.map((v, i) => Math.abs(v - wymagane(przed[i], 'moment')))) / Math.max(...po.map(Math.abs), Number.MIN_VALUE);
}

function miedzyStacjami(stacjeM: Tablica, wartosci: Tablica): (xM: Tablica) => Tablica {
  return (xM) => xM.map((x) => {
    const za = Math.max(1, stacjeM.findIndex((s) => s >= x));
    const [od, dokad] = [wymagane(stacjeM[za - 1], 'stacja'), wymagane(stacjeM[za], 'stacja')];
    const udzial = dokad > od ? Math.min(1, Math.max(0, (x - od) / (dokad - od))) : 0;

    return (1 - udzial) * wymagane(wartosci[za - 1], 'wartość') + udzial * wymagane(wartosci[za], 'wartość');
  });
}

interface Uzgadniane {
  readonly czlony: readonly Czlon[];
  readonly stan: StanPoRysach;
  readonly poKroku: () => void;
}

function uzgodnij({ rama: { stany }, rama: policzona, opis, przypadki }: RamaWKombinacjach, { czlony, stan, poKroku }: Uzgadniane): Uzgodniona | null {
  const mnozniki = mnoznikiOdniesienia(przypadki, stan);
  const odniesienie = zlozStany(stany, mnozniki);
  let poprawka: MomentyPretow | null = null;
  let rama: RamaPoRysach | null = null;

  for (let przejscie = 0; przejscie < NAJWIECEJ_PRZEJSC; przejscie++) {
    const dotad: MomentyPretow | null = poprawka;

    rama = ramaPoRysach(policzona, new Map(czlony.flatMap((c) => pretyPoRysach(c, c.przekroje.licz(stan, dotad ? naStacjach(c, dotad)(c.model.x) : undefined)))));

    if (!rama) return null;

    poprawka = stan === 'poLatach' ? razem(rama.odObciazenia(odniesienie), rama.odSkurczu()) : rama.odObciazenia(odniesienie);
    poKroku();

    if (dotad && roznica(dotad, poprawka) < ZBIEGLO) break;
  }

  const gotowa = wymagane(rama, 'rama po zarysowaniu');

  return { zmiana: wymagane(poprawka, 'zmiana momentów'), odSkurczu: gotowa.odSkurczu(), odObciazen: opis.map(({ zwrot }, k) => {
    poKroku();

    return razyZwrot(gotowa.odObciazenia(wymagane(stany[k], 'stan przypadku')), zwrot ?? 1);
  }) };
}

interface PoprawkiCzlonu {
  readonly kawalki: readonly KawalekCzlonu[];
  readonly stacjeM: Tablica;
  readonly rysowanie: Tablica;
  readonly odObciazen: readonly Readonly<Record<StanPoRysach, MomentyPretow>>[];
  readonly odSkurczu: MomentyPretow;
}

export interface PoprawkiRamy {
  readonly naPretach: ReadonlyMap<string, PoprawkiCzlonu>;
  readonly zmianaPoLatach: MomentyPretow | null;
  readonly skurczPoLatach: MomentyPretow | null;
}

export const BEZ_POPRAWEK: PoprawkiRamy = { naPretach: new Map(), zmianaPoLatach: null, skurczPoLatach: null };

const tylkoSwoje = (momenty: MomentyPretow, kawalki: readonly KawalekCzlonu[]): MomentyPretow => new Map(kawalki.map(({ nr }) => [nr, wymagane(momenty.get(nr), 'moment pręta')]));

const bezZnaku = (): void => undefined;

export function policzPoprawki(u: Uklad, poKroku: () => void = bezZnaku): PoprawkiRamy {
  const r = ramaWKombinacjach(u);

  if (!r.ok || !wPlaszczyznie(r.rama.model)) return BEZ_POPRAWEK;

  const pierwsze = u.prety.filter((p) => (daSieOtworzyc(u, p) ? ciagPreta(u, p.id)[0] === p.id : daSieOtworzycSlup(u, p)));
  const prosta = bezPrzechylu(u);

  const czlony = pierwsze.flatMap((p) => {
    poKroku();

    return czlon(prosta, p) ?? [];
  });

  const [poLatach, zaraz] = STANY.map((stan) => uzgodnij(r, { czlony, stan, poKroku }));

  if (!poLatach || !zaraz) return BEZ_POPRAWEK;

  const naPretach = new Map(czlony.flatMap(({ kawalki, model, przekroje }) => {
    const poprawki: PoprawkiCzlonu = {
      kawalki, stacjeM: model.x, rysowanie: przekroje.rysowanie, odSkurczu: tylkoSwoje(poLatach.odSkurczu, kawalki),
      odObciazen: r.wersje.flatMap(() => r.opis.map((_, k) => ({ poLatach: tylkoSwoje(wymagane(poLatach.odObciazen[k], 'przypadek'), kawalki), zarazPoObciazeniu: tylkoSwoje(wymagane(zaraz.odObciazen[k], 'przypadek'), kawalki) }))),
    };

    return kawalki.map(({ nr }) => [wymagane(u.prety[nr], 'pręt').id, poprawki] as const);
  }));

  return { naPretach, zmianaPoLatach: poLatach.zmiana, skurczPoLatach: poLatach.odSkurczu };
}

export const poprawkiNaStacjach = (c: PoprawkiCzlonu, xM: Tablica): PoprawkiPreta => ({
  odObciazen: c.odObciazen.map(({ poLatach, zarazPoObciazeniu }) => ({ poLatach: naStacjach(c, poLatach)(xM), zarazPoObciazeniu: naStacjach(c, zarazPoObciazeniu)(xM) })),
  zCalejRamy: { odSkurczuKNm: naStacjach(c, c.odSkurczu)(xM), rysowanie: miedzyStacjami(c.stacjeM, c.rysowanie)(xM) },
});


export interface DostepnePoprawki {
  readonly poprawki: PoprawkiRamy;
  readonly stan: 'aktualne' | 'nieudane' | 'poprzednie' | 'brak';
}

const gotowe = new WeakMap<Uklad, DostepnePoprawki>();

export const zapamietajPoprawki = (u: Uklad, poprawki: PoprawkiRamy): void => void gotowe.set(u, { poprawki, stan: 'aktualne' });

export const zapamietajPorazke = (u: Uklad): void => void gotowe.set(u, { poprawki: BEZ_POPRAWEK, stan: 'nieudane' });

export type ZrodloPoprawek = (u: Uklad) => DostepnePoprawki;

export const odRazu: ZrodloPoprawek = (u) => {
  if (!gotowe.has(u)) zapamietajPoprawki(u, policzPoprawki(u));

  return wymagane(gotowe.get(u), 'poprawki ramy');
};

const ZELBETOWYCH_NA_EKRANIE = 15;

const PRZY_PRZEJEZDZIE = 3;

export const jedziePojazd = (u: Uklad): boolean => u.obciazenia.some((o) => o.rodzaj === 'pojazd' && o.przejazd);

export const liczySieWTle = (u: Uklad): boolean => !gotowe.has(u) && u.prety.filter((p) => jestZelbetowy(u, p)).length > (jedziePojazd(u) ? PRZY_PRZEJEZDZIE : ZELBETOWYCH_NA_EKRANIE);

export function momentyPoLatach(u: Uklad): MomentyWStanie | null {
  const { zmianaPoLatach: zmiana, skurczPoLatach: odSkurczu } = odRazu(u).poprawki;
  const r = ramaWKombinacjach(u);

  return zmiana && odSkurczu && r.ok ? { wynik: r.rama, sprezysty: zlozStany(r.rama.stany, mnoznikiOdniesienia(r.przypadki, 'poLatach')), zmiana, odSkurczu } : null;
}
