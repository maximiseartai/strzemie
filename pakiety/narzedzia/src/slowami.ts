import { teSame } from '@strzemie/edycja/slad';
import { jestLiczba, jestLista, jestPolami, jestTekstem, type Json } from '@strzemie/edycja/json';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import type { Cel } from './cel.ts';
import { pole } from './pola.ts';
import { krokiSciezki, nazwaElementuListy } from './sciezka.ts';

const KROTKO = 40;

const MIEJSCA_W_SLADZIE = 4;

const JEDEN_Z = new Map([['podpory', 'podpora'], ['przeguby', 'przegub'], ['wezly', 'węzeł'], ['prety', 'pręt'], ['obciazenia', 'obciążenie'], ['otwory', 'otwór'], ['obrys', 'naroże'], ['zestawy', 'zestaw'], ['materialy', 'materiał'], ['elementy', 'element'], ['warstwy', 'warstwa'], ['stropy', 'strop']]);

const KOGO_CO = new Map([['podpora', 'podporę'], ['stopa', 'stopę'], ['warstwa', 'warstwę gruntu']]);

const uciete = (t: string): string => (t.length > KROTKO ? `${t.slice(0, KROTKO)}…` : t);

export function krotko(v: Json): string {
  if (jestLiczba(v)) return zapisKrotko(v, MIEJSCA_W_SLADZIE);

  if (v === true || v === false) return v ? 'tak' : 'nie';

  if (v === undefined) return 'brak';

  return uciete(jestTekstem(v) ? v : JSON.stringify(v));
}

const zlozona = (v: Json): boolean => v === null || jestLista(v) || jestPolami(v);

const kolejneLiczby = (v: Json): string | null => (jestLista(v) && v.length > 0 && v.every(jestLiczba) ? uciete(v.map(krotko).join('; ')) : null);

function podpis(v: Json, i: number): string {
  if (jestPolami(v) && jestTekstem(v.nazwa) && v.nazwa !== '') return `„${v.nazwa}”`;

  return jestPolami(v) && jestTekstem(v.id) ? v.id : String(i + 1);
}

interface Miejsce {
  w: Json;
  rodzic: string;
  przed: string[];
}

function idz({ w, rodzic, przed }: Miejsce, krok: string): Miejsce {
  if (jestLista(w)) {
    const i = w.findIndex((v, nr) => nazwaElementuListy(v, nr) === krok);

    return { w: w[i], rodzic, przed: [...przed, `${JEDEN_Z.get(rodzic) ?? ''} ${i < 0 ? krok : podpis(w[i], i)}`.trim()] };
  }

  return { w: jestPolami(w) ? w[krok] : undefined, rodzic: krok, przed };
}

const miejsce = (c: Cel, kroki: readonly string[]): Miejsce => kroki.reduce(idz, { w: c.pola(), rodzic: '', przed: [] });

export const wartoscPola = (c: Cel, gdzie: string): Json => miejsce(c, krokiSciezki(gdzie)).w;

const wElemencie = (c: Cel, element: string | undefined, zdanie: string): string => {
  if (element === undefined) return zdanie;
  const { nazwa } = c.pola();

  return `${jestTekstem(nazwa) && nazwa !== '' ? nazwa : element}: ${zdanie}`;
};

export function ustawiono(przed: Cel, po: Cel, element: string | undefined, gdzie: string): string | null {
  const [bylo, jest] = [wartoscPola(przed, gdzie), wartoscPola(po, gdzie)];
  const kroki = krokiSciezki(gdzie);
  const ostatni = kroki.at(-1)!;
  const { rodzic, przed: poDrodze } = miejsce(przed, kroki.slice(0, -1));
  const p = pole(rodzic, ostatni);
  const co = [...poDrodze, p?.nazwa ?? ostatni].join(', ');

  if (bylo === undefined && jest === undefined) return teSame(przed.tresc, po.tresc) ? null : wElemencie(po, element, `${co}: zmieniono`);

  if (teSame(bylo, jest)) return null;

  if (jest === undefined) return wElemencie(po, element, `${co}: usunięto`);

  const liczby = kolejneLiczby(jest);

  if (liczby !== null) return wElemencie(po, element, `${co} ${liczby}${p?.jednostka ? ` ${p.jednostka}` : ''}`);

  if (zlozona(jest)) return wElemencie(po, element, `${co}: zmieniono`);

  return wElemencie(po, element, `${co} ${bylo === undefined || zlozona(bylo) ? '' : `${krotko(bylo)} → `}${krotko(jest)}${p?.jednostka ? ` ${p.jednostka}` : ''}`);
}

function poId(v: Json, id: string): Json {
  if (jestLista(v)) return v.map((w, i) => (nazwaElementuListy(w, i) === id && jestPolami(w) ? w : poId(w, id))).find((w) => w !== undefined);

  return jestPolami(v) ? Object.values(v).map((w) => poId(w, id)).find((w) => w !== undefined) : undefined;
}

export const maCzesc = (c: Cel, id: string): boolean => c.czesci().some((q) => q.id === id) || c.elementy.includes(id) || poId(c.pola(), id) !== undefined || c.pola()[id] !== undefined;

export function dodano(po: Cel, element: string | undefined, rodzaj: string, id: string): string | null {
  if (!maCzesc(po, id)) return null;
  const jest = poId(po.pola(), id);
  const czesc = po.czesci().find((q) => q.id === id);
  const ktora = jest !== undefined ? podpis(jest, 0) : czesc && id !== rodzaj ? `(${uciete(czesc.co)})` : id === rodzaj ? '' : id;

  return wElemencie(po, element, `dodano ${KOGO_CO.get(rodzaj) ?? pole('', rodzaj)?.nazwa ?? rodzaj} ${ktora}`.trim());
}

export function usunieto(przed: Cel, po: Cel, element: string | undefined, id: string): string | null {
  if (teSame(przed.tresc, po.tresc)) return null;
  const czesc = przed.czesci().find((v) => v.id === id);

  return wElemencie(po, element, `usunięto: ${czesc ? uciete(czesc.co) : id}`);
}
