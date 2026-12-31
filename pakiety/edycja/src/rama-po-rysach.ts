import { mnoznikiOdniesienia, poleKola, przygotujPrzekrojePoRysach, zbudujModel, type Model, type PoprawkaPrzypadku, type Projekt, type Przekroj, type Przypadek, type PrzekrojePoRysach, type PrzygotowanePrzekroje, type StanPoRysach, type Tablica } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { ciagPreta, ramaPoRysach, ramaWKombinacjach, wPlaszczyznie, zlozStany, type ElementBelka, type ElementSlup, type MomentyKoncow, type Policzony, type Pret, type PretPoRysach, type RamaPoRysach, type RamaWKombinacjach, type Stan, type Uklad } from '@strzemie/uklady';
import { razNaDokument } from './policzony-raz.ts';
import { belkaZPreta, daSieOtworzyc, elementPreta, silyNaModelu } from './rygiel.ts';
import { betonSlupa, daSieOtworzycSlup, przekrojSlupa, zSlupem } from './slup.ts';
import { dlugosc, pret } from './uklad.ts';

export interface PoprawkiPreta {
  readonly odObciazen: readonly PoprawkaPrzypadku['odObciazeniaKNm'][];
  readonly zCalejRamy: Required<PoprawkaPrzypadku>['zCalejRamy'];
}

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
  readonly dodanePrzypadki: number;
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

function prostokatSlupa(u: Uklad, id: string, { zbrojenie: { otulina, prety, strzemiona } }: ElementSlup): PrzekrojZastepczy | null {
  const p = przekrojSlupa(u, pret(u, id));

  if (!p) return null;

  if (p.ksztalt === 'prostokat') return prety.uklad === 'boki' ? { przekroj: p, otulina, dol: prety.dol, gora: prety.gora } : null;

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

function czlon(u: Uklad, { id }: Pret, { opis, wersje }: RamaWKombinacjach): Czlon | null {
  const rygiel = daSieOtworzyc(u, pret(u, id));
  const zrodlo = rygiel ? { belka: belkaZPreta(u, id), e: elementPreta(u, id) } : belkaZeSlupa(u, id);

  if (!zrodlo) return null;

  const model = zbudujModel(zrodlo.belka, undefined, { N: true });
  const sily = silyNaModelu({ u, e: zrodlo.e, model });

  if (!sily.ok) return null;

  const przypadki = sily.przypadki.map((p): Przypadek => ({ ...p, sily: { ...p.sily, bok: null } }));

  return { id, model, kawalki: kawalkiCzlonu(u, rygiel ? ciagPreta(u, id) : [id]), przekroje: przygotujPrzekrojePoRysach({ model, przypadki }), dodanePrzypadki: przypadki.length - opis.length * wersje.length };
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
}

interface Uzgodniona {
  readonly odniesienie: MomentyWStanie;
  readonly odObciazen: readonly ReadonlyMap<number, MomentyKoncow>[];
  readonly odSkurczu: ReadonlyMap<number, MomentyKoncow>;
}

type MomentyPretow = ReadonlyMap<number, MomentyKoncow>;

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

function uzgodnij({ rama: { stany }, rama: policzona, opis, przypadki }: RamaWKombinacjach, czlony: readonly Czlon[], stan: StanPoRysach): Uzgodniona | null {
  const mnozniki = mnoznikiOdniesienia(przypadki, stan);
  const odniesienie = zlozStany(stany, mnozniki);
  let poprawka: MomentyPretow | null = null;
  let rama: RamaPoRysach | null = null;

  for (let przejscie = 0; przejscie < NAJWIECEJ_PRZEJSC; przejscie++) {
    const dotad: MomentyPretow | null = poprawka;

    rama = ramaPoRysach(policzona, new Map(czlony.flatMap((c) => pretyPoRysach(c, c.przekroje.licz(stan, dotad ? naStacjach(c, dotad)(c.model.x) : undefined)))));

    if (!rama) return null;

    poprawka = stan === 'poLatach' ? razem(rama.odObciazenia(odniesienie), rama.odSkurczu()) : rama.odObciazenia(odniesienie);

    if (dotad && roznica(dotad, poprawka) < ZBIEGLO) break;
  }

  const gotowa = wymagane(rama, 'rama po zarysowaniu');

  return { odniesienie: { wynik: policzona, sprezysty: odniesienie, zmiana: wymagane(poprawka, 'zmiana momentów') }, odSkurczu: gotowa.odSkurczu(), odObciazen: opis.map(({ zwrot }, k) => razyZwrot(gotowa.odObciazenia(wymagane(stany[k], 'stan przypadku')), zwrot ?? 1)) };
}

interface PoprawkiRamy {
  readonly naPretach: ReadonlyMap<string, (xM: Tablica) => PoprawkiPreta>;
  readonly poLatach: MomentyWStanie | null;
}

function policz(u: Uklad): PoprawkiRamy {
  const r = ramaWKombinacjach(u);
  const poprawki = new Map<string, (xM: Tablica) => PoprawkiPreta>();
  const bezPoprawek = { naPretach: poprawki, poLatach: null };

  if (!r.ok || !wPlaszczyznie(r.rama.model)) return bezPoprawek;

  const pierwsze = u.prety.filter((p) => (daSieOtworzyc(u, p) ? ciagPreta(u, p.id)[0] === p.id : daSieOtworzycSlup(u, p)));
  const czlony = pierwsze.flatMap((p) => czlon(u, p, r) ?? []);
  const [poLatach, zaraz] = STANY.map((stan) => uzgodnij(r, czlony, stan));

  if (!poLatach || !zaraz) return bezPoprawek;

  for (const c of czlony) {
    const wPrecie = (xM: Tablica): PoprawkiPreta => ({
      odObciazen: r.wersje.flatMap(() => r.opis.map((_, k) => ({ poLatach: naStacjach(c, wymagane(poLatach.odObciazen[k], 'przypadek'))(xM), zarazPoObciazeniu: naStacjach(c, wymagane(zaraz.odObciazen[k], 'przypadek'))(xM) }))),
      zCalejRamy: { odSkurczuKNm: naStacjach(c, poLatach.odSkurczu)(xM), rysowanie: miedzyStacjami(c.model.x, c.przekroje.rysowanie)(xM) },
    });

    for (const { nr } of c.kawalki) poprawki.set(wymagane(u.prety[nr], 'pręt').id, wPrecie);
  }

  return { naPretach: poprawki, poLatach: poLatach.odniesienie };
}

const policzone = razNaDokument(policz);

export const poprawkiRamy = (u: Uklad): PoprawkiRamy['naPretach'] => policzone(u).naPretach;

export const momentyPoLatach = (u: Uklad): MomentyWStanie | null => policzone(u).poLatach;
