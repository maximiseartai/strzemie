import type { OtoczenieSlupa, RygielPrzySlupie, RysunekZbrojenia, SlupNaStopie, Sprawdzenie } from '@strzemie/silnik';
import { rysunekPlytyStropu, rysunekSlupa, rysunekStopy } from '@strzemie/silnik';
import { rysunekPlytyZSiatki } from '@strzemie/powierzchnie';
import { osiePreta, wiersz, type Uklad } from '@strzemie/uklady';
import { jestPlyta, useAnaliza } from '../stan/analiza.ts';
import { usePowierzchnia } from '../stan/powierzchnia.ts';
import { useUklad, jestSamymSlupem } from '../stan/uklad.ts';
import { rysunekNaEkranie } from '../stan/rysunek.ts';
import { useWynik } from '../powierzchnia/wynik.ts';
import { przekrojSlupa } from '@strzemie/edycja/slup';
import { wynikSlupa, type PoliczonySlup } from '../slup/wynik.ts';
import { nazwaStopy } from '../opis/rama/tresc.ts';
import { policzona } from '../stopa/model.ts';
import { gabaryt, konce, nazwaPreta, pret, rola, wWezle } from '@strzemie/edycja/uklad';
import { useOpcjeSlupa, type OpcjeSlupa } from './opcje.ts';

export type Zrodlo = { readonly rysunek: RysunekZbrojenia; readonly opcje: 'pretyIRygiel' | 'prety' | null } | { readonly powod: string };

const POZIOMO = 0.5;

interface WezelSlupa {
  readonly rygiel: RygielPrzySlupie | null;
  readonly dalej: boolean;
}

function wWezleSlupa({ u, e }: PoliczonySlup, wezel: string): WezelSlupa {
  const swoje = new Set(e.prety);
  const pierwszy = pret(u, e.prety[0]!);
  const wPrawo = wiersz(osiePreta(...konce(u, pierwszy), pierwszy.obrot).osie, 1).map((v) => -v);

  const obce = wWezle(u, wezel).filter((p) => !swoje.has(p.id)).map((p) => {
    const [a, b] = konce(u, p);
    const [od, dokad] = a.id === wezel ? [a, b] : [b, a];
    const d = Math.hypot(dokad.x - od.x, dokad.y - od.y, dokad.z - od.z);

    return { p, pion: (dokad.y - od.y) / d, bok: ((dokad.x - od.x) * wPrawo[0]! + (dokad.y - od.y) * wPrawo[1]! + (dokad.z - od.z) * wPrawo[2]!) / d };
  });

  const rygle = obce.filter((q) => Math.abs(q.pion) < POZIOMO);
  const h = Math.max(0, ...rygle.map(({ p }) => gabaryt(u.przekroje.find((s) => s.id === p.przekroj)!).h));

  return { rygiel: h > 0 ? { h, lewy: rygle.some((q) => q.bok < -POZIOMO), prawy: rygle.some((q) => q.bok > POZIOMO) } : null, dalej: obce.some((q) => Math.abs(q.pion) >= POZIOMO && rola(u, q.p) === 'slup') };
}

function otoczenieWRamie(w: PoliczonySlup, nazwa: string): OtoczenieSlupa {
  const wezly = w.e.prety.flatMap((id) => konce(w.u, pret(w.u, id)));
  const [dol, gora] = [wezly.reduce((a, b) => (b.y < a.y ? b : a)), wezly.reduce((a, b) => (b.y > a.y ? b : a))];
  const naGorze = wWezleSlupa(w, gora.id);

  return { nazwa, dol: dol.podpora ? null : wWezleSlupa(w, dol.id).rygiel, gora: naGorze.rygiel, wyzej: naGorze.dalej };
}

const PRZYKLADOWE = 'Zbrojenie przykładowe, nikt go jeszcze nie dobrał.';

const PRZEKROCZONE = 'Co najmniej jeden warunek jest przekroczony. Najpierw popraw ten element, a potem drukuj rysunek.';

function zOstrzezeniem(rysunek: RysunekZbrojenia, przykladowe: boolean, sprawdzenia: readonly Sprawdzenie[]): RysunekZbrojenia {
  const zle = sprawdzenia.some((s) => s.status === 'przekroczone');

  return { ...rysunek, uwagi: [...(zle ? [PRZEKROCZONE] : []), ...(przykladowe ? [PRZYKLADOWE] : []), ...rysunek.uwagi] };
}

const samRygiel = (h: number | null): RygielPrzySlupie | null => (h === null ? null : { h, lewy: true, prawy: true });

function zeSlupa(uklad: Uklad, idPreta: string, opcje: OpcjeSlupa): Zrodlo {
  const w = wynikSlupa(uklad, idPreta);

  if (!w.ok) return { powod: 'Najpierw popraw słup.' };
  const { zeStropu } = useUklad.getState();
  const sam = jestSamymSlupem(uklad);
  const zWpisanym = { nazwa: uklad.nazwa, dol: null, gora: samRygiel(opcje.rygiel), wyzej: opcje.wyzej };
  const rygielStropu = zeStropu?.rygielNadSlupem?.() ?? null;
  const otoczenie = !sam ? otoczenieWRamie(w, nazwaPreta(uklad, pret(uklad, idPreta))) : zeStropu ? { ...zWpisanym, gora: rygielStropu } : zWpisanym;

  return { rysunek: zOstrzezeniem(rysunekSlupa(w.s.dane, otoczenie), !sam && w.przyklad, w.s.wynik.sprawdzenia), opcje: !sam ? null : zeStropu ? 'prety' : 'pretyIRygiel' };
}

function slupNaWezle(uklad: Uklad, wezel: string): SlupNaStopie | null {
  const p = wWezle(uklad, wezel).find((q) => rola(uklad, q) === 'slup' && przekrojSlupa(uklad, q) !== null);
  const w = p && wynikSlupa(uklad, p.id);

  return p && w?.ok ? { dane: w.s.dane, wzdluzL: Math.round((p.obrot ?? 0) / 90) % 2 === 0 ? 'h' : 'b' } : null;
}

function zeStopy(uklad: Uklad): Zrodlo {
  const s = policzona(uklad);

  if (!s.ok) return { powod: 'Najpierw popraw stopę.' };
  const { zeStropu, stopa } = useUklad.getState();
  const slup = zeStropu?.slupNaStopie?.() ?? (stopa === null ? null : slupNaWezle(uklad, stopa));

  const nazwa = stopa === null ? (s.element.nazwa ?? uklad.nazwa) : nazwaStopy(stopa);

  return { rysunek: zOstrzezeniem(rysunekStopy(s.dane, slup, nazwa), zeStropu?.przyklad(uklad) ?? false, s.wynik.sprawdzenia), opcje: null };
}

export function useZrodlo(): Zrodlo {
  const co = rysunekNaEkranie();
  const { uklad, pret: otwarty } = useUklad();
  const analiza = useAnaliza();
  const opcje = useOpcjeSlupa();
  const powierzchnia = usePowierzchnia((s) => s.powierzchnia);
  const wynik = useWynik((s) => s.wynik);

  if (co?.rodzaj === 'slup' && uklad) return zeSlupa(uklad, co.pret, opcje);

  if (co?.rodzaj === 'stopa' && uklad) return zeStopy(uklad);

  if (co?.rodzaj === 'pasmo' && analiza.ok && jestPlyta(analiza)) return { rysunek: zOstrzezeniem(rysunekPlytyStropu(analiza, otwarty?.szerokoscPlyty?.() ?? 1), false, analiza.analiza.sprawdzenia), opcje: null };

  if (co?.rodzaj === 'plyta' && powierzchnia?.praca === 'plyta' && wynik && 'praca' in wynik && wynik.praca === 'plyta' && wynik.zbrojenie) return { rysunek: rysunekPlytyZSiatki(powierzchnia, wynik.zbrojenie.prety), opcje: null };

  return { powod: 'Najpierw popraw ten element.' };
}
