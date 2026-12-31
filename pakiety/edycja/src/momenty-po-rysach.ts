import { ciagiPretow, obrotWPlaszczyznie, przedzialyPreta, skrajne, wartosc, wPlaszczyznie, zPoprawkaMomentow, type MomentyKoncow, type Policzony, type Stan, type Uklad } from '@strzemie/uklady';
import { wymagane } from '@strzemie/silnik/wspolne';
import { zJednostka } from './format.ts';
import { policzonyRaz } from './policzony-raz.ts';
import { momentyPoLatach } from './rama-po-rysach.ts';
import { daSieOtworzyc, maPrzykladoweZbrojenie, rygielRamy } from './rygiel.ts';
import { daSieOtworzycSlup, zSlupem } from './slup.ts';
import { nazwaRygla, pret, wPrecie } from './uklad.ts';
import { PRETY_PRZYKLADOWE } from './zastrzezenia.ts';

export interface WierszMomentu {
  readonly klucz: string;
  readonly idPreta: string;
  readonly nazwa: string;
  readonly miejsce: string;
  readonly przedKNm: number;
  readonly poKNm: number;
  readonly odSkurczuKNm: number;
}

export interface MomentyPrzedIPo {
  readonly wynik: Policzony;
  readonly przed: Stan;
  readonly po: Stan;
  readonly wiersze: readonly WierszMomentu[];
}

const WIDOCZNA_CZESC = 0.02;

const ZMIANA_WARTA_ZDANIA = 0.02;

export function zarysowujeSie(u: Uklad): boolean {
  if (!u.prety.some((p) => daSieOtworzyc(u, p) || daSieOtworzycSlup(u, p))) return false;

  const wynik = policzonyRaz(u);

  return wynik.ok && wPlaszczyznie(wynik.model);
}

interface MomentyRygla {
  readonly poczatek: number;
  readonly wPrzesle: number;
  readonly koniec: number;
}

function skurczWRyglu({ wynik, po, odSkurczu }: Pick<MomentyPrzedIPo, 'wynik' | 'po'> & { readonly odSkurczu: ReadonlyMap<number, MomentyKoncow> }, numery: readonly number[]): MomentyRygla {
  const kawalki = numery.map((nr) => {
    const { L, osie } = wymagane(wynik.model.prety[nr], 'pręt');
    const { max } = skrajne(wynik, po, nr, obrotWPlaszczyznie(osie) === 'obrot' ? 'M' : 'Mbok');
    const { poczatekKNm, koniecKNm } = wymagane(odSkurczu.get(nr), 'skurcz pręta');

    return { poczatekKNm, koniecKNm, moment: max.wartosc, wSzczycieKNm: poczatekKNm + ((koniecKNm - poczatekKNm) * max.x) / L };
  });

  return { poczatek: wymagane(kawalki[0], 'rygiel').poczatekKNm, wPrzesle: kawalki.reduce((a, b) => (b.moment > a.moment ? b : a)).wSzczycieKNm, koniec: wymagane(kawalki.at(-1), 'rygiel').koniecKNm };
}

function momentyRygla(wynik: Policzony, stan: Stan, numery: readonly number[]): MomentyRygla {
  const kawalki = numery.map((nr) => {
    const co = obrotWPlaszczyznie(wymagane(wynik.model.prety[nr], 'pręt').osie) === 'obrot' ? 'M' : 'Mbok';
    const odcinki = przedzialyPreta(wynik, stan, nr, co);
    const [pierwszy, ostatni] = [wymagane(odcinki[0], 'przedział'), wymagane(odcinki.at(-1), 'przedział')];

    return { poczatek: wartosc(pierwszy.a, 0), koniec: wartosc(ostatni.a, ostatni.do - ostatni.od), najwiekszy: skrajne(wynik, stan, nr, co).max.wartosc };
  });

  return { poczatek: wymagane(kawalki[0], 'rygiel').poczatek, wPrzesle: Math.max(...kawalki.map((k) => k.najwiekszy)), koniec: wymagane(kawalki.at(-1), 'rygiel').koniec };
}

function wierszeMomentow(u: Uklad, m: Omit<MomentyPrzedIPo, 'wiersze'> & { readonly odSkurczu: ReadonlyMap<number, MomentyKoncow> }): WierszMomentu[] {
  const { wynik, przed, po } = m;
  const rygle = [...new Set(ciagiPretow(u).values())].filter(([id]) => id !== undefined && daSieOtworzyc(u, pret(u, id)));

  const wiersze = rygle.flatMap((ciag): WierszMomentu[] => {
    const [pierwszy, ostatni] = [pret(u, wymagane(ciag[0], 'rygiel')), pret(u, wymagane(ciag.at(-1), 'rygiel'))];
    const numery = ciag.map((id) => wymagane(wynik.model.numerPreta.get(id), 'pręt'));
    const [stare, nowe] = [momentyRygla(wynik, przed, numery), momentyRygla(wynik, po, numery)];
    const skurcz = skurczWRyglu(m, numery);
    const nazwa = nazwaRygla(u, pierwszy);

    return ([['poczatek', `przy ${pierwszy.od}`], ['wPrzesle', 'w przęśle'], ['koniec', `przy ${ostatni.do}`]] as const).map(([co, miejsce]) => ({ klucz: `${pierwszy.id} ${co}`, idPreta: pierwszy.id, nazwa, miejsce, przedKNm: stare[co], poKNm: nowe[co], odSkurczuKNm: skurcz[co] }));
  });

  const najwiekszy = Math.max(0, ...wiersze.map((w) => Math.abs(w.przedKNm)));

  return wiersze.filter((w) => Math.max(Math.abs(w.przedKNm), Math.abs(w.poKNm)) > WIDOCZNA_CZESC * najwiekszy);
}

export function momentyPrzedIPo(u: Uklad): MomentyPrzedIPo | null {
  const m = momentyPoLatach(u);

  if (!m) return null;

  const stany = { wynik: m.wynik, przed: m.sprezysty, po: zPoprawkaMomentow(m.wynik, m.sprezysty, m.zmiana) };

  return { ...stany, wiersze: wierszeMomentow(u, { ...stany, odSkurczu: m.odSkurczu }) };
}

const roznica = ({ przedKNm, poKNm }: WierszMomentu): number => Math.abs(poKNm - przedKNm);

function najwiekszaZmiana({ wiersze }: Pick<MomentyPrzedIPo, 'wiersze'>): WierszMomentu | null {
  const [najwieksza] = wiersze.toSorted((a, b) => roznica(b) - roznica(a));

  return najwieksza && roznica(najwieksza) >= ZMIANA_WARTA_ZDANIA * Math.max(...wiersze.map((w) => Math.abs(w.przedKNm))) ? najwieksza : null;
}

const zeZnakiem = (v: number): string => `${v < 0 ? '\u2212' : '+'}${zJednostka(Math.abs(v), 'moment')}`;

export function skadZmianaMomentow(m: Pick<MomentyPrzedIPo, 'wiersze'>): string {
  const zmiana = najwiekszaZmiana(m);
  const dlaczego = 'Zarysowany odcinek łatwiej się wygina, więc oddaje część momentu sztywniejszym, a kurczący się rygiel ciągnie słupy do siebie.';

  return zmiana ? `Skurcz zmienia ten moment o ${zeZnakiem(zmiana.odSkurczuKNm)}, a rysy i pełzanie o ${zeZnakiem(zmiana.poKNm - zmiana.przedKNm - zmiana.odSkurczuKNm)}. ${dlaczego}` : dlaczego;
}

export function zdanieZmianyMomentow(u: Uklad, m: Pick<MomentyPrzedIPo, 'wiersze'>): string {
  const najwieksza = najwiekszaZmiana(m);

  if (!najwieksza) return 'Rysy prawie nie zmieniają momentów';

  const { idPreta, miejsce, przedKNm, poKNm } = najwieksza;

  const gdzie = `Moment ${wPrecie(u, pret(u, idPreta))} ${miejsce}`;

  if (przedKNm * poKNm < 0) return `${gdzie} zmienia znak, z ${zJednostka(przedKNm, 'moment')} na ${zJednostka(poKNm, 'moment')}`;

  return `${gdzie} ${Math.abs(poKNm) < Math.abs(przedKNm) ? 'maleje' : 'rośnie'} z ${zJednostka(Math.abs(przedKNm), 'moment')} do ${zJednostka(Math.abs(poKNm), 'moment')}`;
}

export const zalozeniaMomentowPoRysach = (u: Uklad): string[] => [
  'Od obciążeń prawie stałych, po latach, razem z pełzaniem i skurczem. Nośność program sprawdza na momentach z ramy bez rys.',
  ...(u.prety.some((p) => (daSieOtworzyc(u, p) ? maPrzykladoweZbrojenie(rygielRamy(u, p.id).poczatek) : daSieOtworzycSlup(u, p) && zSlupem(u, p.id).przyklad)) ? [`${PRETY_PRZYKLADOWE} Od nich zależy, gdzie i jak mocno rama się zarysuje.`] : []),
];
