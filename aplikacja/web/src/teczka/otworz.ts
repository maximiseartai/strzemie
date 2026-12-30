/** Droga ze stropu do elementu w jego własnym widoku i z powrotem. */
import { zestawySil, type Element, type Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { migawka } from '../stan/dokument.ts';
import { useTeczka, zmienTeczke } from '../stan/teczka.ts';
import { otworzPret } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { EKRANY } from './ekrany.ts';
import { najgorszaSztuka, otwartyElement } from './elementy.ts';
import { nazwaSztuki } from './opisy.ts';
import { useSprawdzanie } from './sprawdzanie.ts';
import { silyStropu, zaznaczSztuke } from './stan.ts';

/** Przekrój i wysokość z ekranu słupa wracają do teczki. */
function zUkladu(e: Element, u: Uklad): Element {
  if (e.rodzaj !== 'slup') return e;
  const p = u.prety[0];
  const s = u.przekroje.find((q) => q.id === p?.przekroj);
  const [a, b] = [u.wezly.find((w) => w.id === p?.od), u.wezly.find((w) => w.id === p?.do)];
  const przekroj = s?.rodzaj === 'kolo' ? { ksztalt: 'kolo' as const, srednica: s.srednica } : s?.rodzaj === 'ksztalt' && s.ksztalt.ksztalt === 'prostokat' ? { ksztalt: 'prostokat' as const, b: s.ksztalt.b, h: s.ksztalt.h } : e.slup.przekroj;
  return { ...e, slup: { ...e.slup, przekroj, ...(a && b && { wysokosc: Math.abs(a.y - b.y) }) } };
}

/** @param nr wskazana sztuka. Brak = ta, która dostaje najwięcej, bo to ona decyduje o elemencie. */
export function otworzElement(id: string, nr?: number): void {
  const { teczka } = useTeczka.getState();
  const e = teczka?.elementy.find((q) => q.id === id);
  if (!teczka || !e) return;
  const sztuka = nr ?? najgorszaSztuka(useSprawdzanie.getState().oceny.get(id)?.skrot);
  if (e.rodzaj === 'slup' || e.rodzaj === 'stopa') return otworzSily(teczka, e, sztuka);
  const otwarty = otwartyElement(teczka, id, sztuka, nr === undefined || nr === najgorszaSztuka(useSprawdzanie.getState().oceny.get(id)?.skrot) ? 'najgorsza' : 'wskazana');
  if (!otwarty) return;
  const NA_POCZATEK = { panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null } as const;
  const { widok } = useWidok.getState();
  // Powrót prowadzi do widoku stropu, z którego ktoś wyszedł, a nie do tego, na którym skończył w belce.
  otworzPret({ ...otwarty, zamknij: () => { otwarty.zamknij(); useWidok.setState({ ...NA_POCZATEK, widok }); } });
  useWidok.setState({ ...NA_POCZATEK, widok: '3d' });
}

function otworzSily(t: Teczka, e: Extract<Element, { rodzaj: 'slup' | 'stopa' }>, nr: number): void {
  const ekran = EKRANY[e.rodzaj];
  const sily = silyStropu(t);
  const s = sily.ok ? sily.sztuki.get(`${e.id}#${nr}`) : undefined;
  if (!ekran || !s?.przekroje) return zaznaczSztuke({ element: e.id, nr });
  const dokument = e.rodzaj === 'slup' ? e.slup : e.stopa;
  const wroc = migawka();
  ekran({
    teczka: t, nazwa: nazwaSztuki(t, e.id, nr), dokument, sily: s, zestawy: zestawySil(s.przekroje, t.ustawienia.skladanie, dokument.parametry),
    powrot: { nazwa: t.nazwa, wroc: (uklad) => { wroc(); zmienTeczke((q) => ({ ...q, elementy: q.elementy.map((w) => (w.id === e.id ? zUkladu(w, uklad) : w)) })); } },
  });
}
