/** Droga ze stropu do elementu w jego własnym widoku i z powrotem. */
import { geometriaPrzekroju, type RygielPrzySlupie } from '@strzemie/silnik';
import { bezPretow, silySztuki, zSilamiStropu, type Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { useTeczka, zakonczPraceWElemencie } from '../stan/teczka.ts';
import { wstepneStropu } from '../opis/wstepne.ts';
import { rozdzialWstepny } from '../opis/z-pozycji.ts';
import type { RozdzialZPozycji } from '../stan/rozdzial.ts';
import { otworzPret, otworzZeStropu, useUklad, wrocDoStropu, type SlupNadStopa } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { policzona } from '../stopa/model.ts';
import { slupWStropie } from '../stopa/slup-nad-stopa.ts';
import { poZmianachUkladu, ukladElementu, type SlupAlboStopa } from './ekrany.ts';
import { ktoraSztuka, najgorszaSztuka, otwartyElement, wpisz } from './elementy.ts';
import { element, nazwaSztuki } from './opisy.ts';
import { useSprawdzanie } from './sprawdzanie.ts';
import { silyStropu, zaznaczSztuke } from './stan.ts';

const NA_POCZATEK = { panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null } as const;

/** @param nr wskazana sztuka. Brak = ta, która dostaje najwięcej, bo to ona decyduje o elemencie. */
export function otworzElement(id: string, nr?: number): void {
  const { teczka } = useTeczka.getState();
  const e = teczka && element(teczka, id);
  if (!teczka || !e) return;
  const najgorsza = najgorszaSztuka(useSprawdzanie.getState().oceny.get(id)?.skrot);
  const sztuka = nr ?? najgorsza;
  const ktora = sztuka === najgorsza ? 'najgorsza' : 'wskazana';
  // Powrót prowadzi do widoku stropu, z którego ktoś wyszedł, a nie do tego, na którym skończył w elemencie.
  const { widok } = useWidok.getState();
  const naStrop = () => useWidok.setState({ ...NA_POCZATEK, widok });
  if (e.rodzaj === 'slup' || e.rodzaj === 'stopa') {
    if (!otworzWlasnyEkran(teczka, e, sztuka, ktora, naStrop)) return;
  } else {
    const otwarty = otwartyElement(teczka, id, sztuka, ktora);
    if (!otwarty) return;
    otworzPret({ ...otwarty, zamknij: () => { otwarty.zamknij(); naStrop(); }, otworzPonownie: () => otworzElement(id, sztuka) });
  }
  useWidok.setState({ ...NA_POCZATEK, strona: 'belka', widok: '3d' });
}

const NA_KONCU_M = 0.5;

function rygielNadSlupem(id: string, nr: number): RygielPrzySlupie | null {
  const { teczka } = useTeczka.getState();
  const nad = teczka?.polaczenia.filter((p) => p.do.element === id && (p.do.nr ?? 0) === nr) ?? [];

  return nad.reduce<RygielPrzySlupie | null>((r, { z }) => {
    const e = teczka && element(teczka, z.element);
    const podpora = e?.rodzaj === 'belka' ? e.projekt.belka.podpory.find((p) => p.id === z.podpora) : undefined;

    if (e?.rodzaj !== 'belka' || !podpora) return r;
    const h = geometriaPrzekroju(e.projekt.przekroj).h;

    return { h: Math.max(h, r?.h ?? 0), lewy: r?.lewy === true || podpora.x > NA_KONCU_M, prawy: r?.prawy === true || podpora.x < e.projekt.belka.dlugosc - NA_KONCU_M };
  }, null);
}

function slupNaStopie(id: string, nr: number): SlupNadStopa | null {
  const { teczka } = useTeczka.getState();

  return teczka && slupWStropie(teczka, silyStropu(teczka), id, nr);
}

function rozdzialyElementu(id: string, nr: number): readonly RozdzialZPozycji[] {
  const { teczka: t } = useTeczka.getState();
  const e = t && element(t, id);
  const sily = t && silySztuki(silyStropu(t), id, nr);
  const { uklad } = useUklad.getState();

  if (!t || !e || !sily || !uklad || (e.rodzaj !== 'slup' && e.rodzaj !== 'stopa')) return [];

  return rozdzialWstepny(wstepneStropu({ t }, { element: e, sily, rachunek: e.rodzaj === 'slup' ? { rodzaj: 'slup', wynik: null } : { rodzaj: 'stopa', wynik: policzona(uklad) } }));
}

/** Fałsz, gdy elementu nie da się policzyć, bo coś nad nim jest zepsute. Wtedy tylko się zaznacza. */
function otworzWlasnyEkran(t0: Teczka, e0: SlupAlboStopa, nr: number, ktora: 'najgorsza' | 'wskazana', naStrop: () => void): boolean {
  const uklad = (t: Teczka, e: SlupAlboStopa): Uklad | null => { const s = silySztuki(silyStropu(t), e.id, nr); return s && ukladElementu(t, e, s); };
  const poczatek = uklad(t0, e0);
  if (!poczatek) {
    zaznaczSztuke({ element: e0.id, nr });
    return false;
  }
  const pod = t0.polaczenia.find((p) => p.z.element === e0.id && (p.z.nr ?? 0) === nr && element(t0, p.do.element)?.rodzaj === 'stopa')?.do;
  otworzZeStropu(poczatek, {
    element: { id: e0.id, nr },
    rygielNadSlupem: () => rygielNadSlupem(e0.id, nr), slupNaStopie: () => slupNaStopie(e0.id, nr), rozdzialy: () => rozdzialyElementu(e0.id, nr),
    nazwa: nazwaSztuki(t0, e0.id, nr), uwaga: ktoraSztuka(e0, ktora),
    naStope: pod ? () => { wrocDoStropu(); otworzElement(pod.element, pod.nr ?? 0); } : null,
    // Słup sam wie, czy jego pręty są przykładowe. W stopie przyjmuje je każda zmiana, bo stoją w danych od początku.
    przyklad: (u) => e0.rodzaj === 'stopa' && bezPretow(e0) && u === poczatek,
    przyjmij: (u) => {
      const e = poZmianachUkladu(e0, poczatek, u);
      return zSilamiStropu(u, uklad(wpisz(t0, e), e)!);
    },
    zamknij: () => { zakonczPraceWElemencie(); naStrop(); },
    otworzPonownie: () => otworzElement(e0.id, nr),
  });
  return true;
}
