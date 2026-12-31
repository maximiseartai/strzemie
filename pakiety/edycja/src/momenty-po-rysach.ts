import { ciagiPretow, obrotWPlaszczyznie, przedzialyPreta, skrajne, wartosc, wPlaszczyznie, zPoprawkaMomentow, type Policzony, type Stan, type Uklad } from '@strzemie/uklady';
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

function momentyRygla(wynik: Policzony, stan: Stan, numery: readonly number[]): MomentyRygla {
  const kawalki = numery.map((nr) => {
    const co = obrotWPlaszczyznie(wymagane(wynik.model.prety[nr], 'pręt').osie) === 'obrot' ? 'M' : 'Mbok';
    const odcinki = przedzialyPreta(wynik, stan, nr, co);
    const [pierwszy, ostatni] = [wymagane(odcinki[0], 'przedział'), wymagane(odcinki.at(-1), 'przedział')];

    return { poczatek: wartosc(pierwszy.a, 0), koniec: wartosc(ostatni.a, ostatni.do - ostatni.od), najwiekszy: skrajne(wynik, stan, nr, co).max.wartosc };
  });

  return { poczatek: wymagane(kawalki[0], 'rygiel').poczatek, wPrzesle: Math.max(...kawalki.map((k) => k.najwiekszy)), koniec: wymagane(kawalki.at(-1), 'rygiel').koniec };
}

function wierszeMomentow(u: Uklad, { wynik, przed, po }: Omit<MomentyPrzedIPo, 'wiersze'>): WierszMomentu[] {
  const rygle = [...new Set(ciagiPretow(u).values())].filter(([id]) => id !== undefined && daSieOtworzyc(u, pret(u, id)));

  const wiersze = rygle.flatMap((ciag): WierszMomentu[] => {
    const [pierwszy, ostatni] = [pret(u, wymagane(ciag[0], 'rygiel')), pret(u, wymagane(ciag.at(-1), 'rygiel'))];
    const numery = ciag.map((id) => wymagane(wynik.model.numerPreta.get(id), 'pręt'));
    const [stare, nowe] = [momentyRygla(wynik, przed, numery), momentyRygla(wynik, po, numery)];
    const nazwa = nazwaRygla(u, pierwszy);

    return ([['poczatek', `przy ${pierwszy.od}`], ['wPrzesle', 'w przęśle'], ['koniec', `przy ${ostatni.do}`]] as const).map(([co, miejsce]) => ({ klucz: `${pierwszy.id} ${co}`, idPreta: pierwszy.id, nazwa, miejsce, przedKNm: stare[co], poKNm: nowe[co] }));
  });

  const najwiekszy = Math.max(0, ...wiersze.map((w) => Math.abs(w.przedKNm)));

  return wiersze.filter((w) => Math.max(Math.abs(w.przedKNm), Math.abs(w.poKNm)) > WIDOCZNA_CZESC * najwiekszy);
}

export function momentyPrzedIPo(u: Uklad): MomentyPrzedIPo | null {
  const m = momentyPoLatach(u);

  if (!m) return null;

  const stany = { wynik: m.wynik, przed: m.sprezysty, po: zPoprawkaMomentow(m.wynik, m.sprezysty, m.zmiana) };

  return { ...stany, wiersze: wierszeMomentow(u, stany) };
}

const roznica = ({ przedKNm, poKNm }: WierszMomentu): number => Math.abs(poKNm - przedKNm);

export function zdanieZmianyMomentow(u: Uklad, { wiersze }: Pick<MomentyPrzedIPo, 'wiersze'>): string {
  const [najwieksza] = wiersze.toSorted((a, b) => roznica(b) - roznica(a));

  if (!najwieksza || roznica(najwieksza) < ZMIANA_WARTA_ZDANIA * Math.max(...wiersze.map((w) => Math.abs(w.przedKNm)))) return 'Rysy prawie nie zmieniają momentów';

  const { idPreta, miejsce, przedKNm, poKNm } = najwieksza;

  return `Moment ${wPrecie(u, pret(u, idPreta))} ${miejsce} ${Math.abs(poKNm) < Math.abs(przedKNm) ? 'maleje' : 'rośnie'} z ${zJednostka(Math.abs(przedKNm), 'moment')} do ${zJednostka(Math.abs(poKNm), 'moment')}`;
}

export const zalozeniaMomentowPoRysach = (u: Uklad): string[] => [
  'Od obciążeń prawie stałych, po latach, razem z pełzaniem i skurczem. Nośność program sprawdza na momentach z ramy bez rys.',
  ...(u.prety.some((p) => (daSieOtworzyc(u, p) ? maPrzykladoweZbrojenie(rygielRamy(u, p.id).poczatek) : daSieOtworzycSlup(u, p) && zSlupem(u, p.id).przyklad)) ? [`${PRETY_PRZYKLADOWE} Od nich zależy, gdzie i jak mocno rama się zarysuje.`] : []),
];
