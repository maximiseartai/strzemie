/** Droga ze stropu do elementu w jego własnym widoku i z powrotem. */
import type { RygielPrzySlupie } from '@strzemie/silnik';
import { bezPretow, silySztuki, type Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { oknoNa, type Okno } from '../stan/kroki.ts';
import { krokiTeczki, useTeczka } from '../stan/teczka.ts';
import { wstepneStropu } from '../opis/wstepne.ts';
import { rozdzialWstepny } from '../opis/z-pozycji.ts';
import type { RozdzialZPozycji } from '../stan/rozdzial.ts';
import { otworzPret, otworzZeStropu, useUklad, type Powrot, type SlupNadStopa, type ZeStropu } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { policzona } from '../stopa/model.ts';
import { slupWStropie } from '../stopa/slup-nad-stopa.ts';
import { poZmianachUkladu, ukladElementu, type SlupAlboStopa } from './ekrany.ts';
import { ktoraSztuka, najgorszaSztuka, oknoBelki, otwartyElement, zElementem } from './elementy.ts';
import { element, nazwaSztuki } from './opisy.ts';
import { rygielNadSlupem } from './sasiedzi.ts';
import { useSprawdzanie } from './sprawdzanie.ts';
import { silyStropu, zaznaczSztuke } from './stan.ts';

const NA_POCZATEK = { panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null } as const;

/** @param nr wskazana sztuka. Brak = ta, która dostaje najwięcej, bo to ona decyduje o elemencie. */
export function otworzElement(id: string, nr?: number): void {
  const { teczka: przed } = useTeczka.getState();
  const e = przed && element(przed, id);
  if (!e) return;
  const najgorsza = najgorszaSztuka(useSprawdzanie.getState().oceny.get(id)?.skrot);
  const sztuka = nr ?? najgorsza;
  const ktora = sztuka === najgorsza ? 'najgorsza' : 'wskazana';
  const powrot = useUklad.getState().powrot ?? powrotNaStrop(przed);

  if (e.rodzaj === 'slup' || e.rodzaj === 'stopa') {
    if (!otworzWlasnyEkran(e, { nr: sztuka, ktora, powrot })) return zaznaczSztuke({ element: id, nr: sztuka });
  } else {
    const opis = () => {
      const { teczka } = useTeczka.getState();

      return teczka && otwartyElement(teczka, id, sztuka, ktora);
    };

    if (!otworzPret({ okno: oknoBelki(id, sztuka), opis, powrot })) return;
  }

  useWidok.setState({ ...NA_POCZATEK, strona: 'belka', widok: '3d' });
}

/** Powrót prowadzi do widoku stropu, z którego ktoś wyszedł, a nie do tego, na którym skończył w elemencie. */
function powrotNaStrop(przed: Teczka): Powrot {
  const { widok } = useWidok.getState();

  return () => {
    useTeczka.setState((s) => ({ przed: s.teczka === przed ? null : przed }));
    useWidok.setState({ ...NA_POCZATEK, widok });
  };
}

function rygielNad(id: string, nr: number): RygielPrzySlupie | null {
  const { teczka } = useTeczka.getState();

  return teczka && rygielNadSlupem(teczka, id, nr);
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

const wlasnyElement = (t: Teczka, id: string): SlupAlboStopa | null => {
  const e = element(t, id);

  return e?.rodzaj === 'slup' || e?.rodzaj === 'stopa' ? e : null;
};

const oknoUkladu = (id: string, nr: number): Okno<Uklad> => oknoNa(krokiTeczki, {
  widok: (t) => {
    const [e, sily] = [wlasnyElement(t, id), silySztuki(silyStropu(t), id, nr)];

    return e && sily && ukladElementu(t, e, sily);
  },
  wpisz: (t, przed, po) => {
    const e = wlasnyElement(t, id);

    return e ? zElementem(t, poZmianachUkladu(e, przed, po)) : t;
  },
});

interface JakOtworzyc {
  readonly nr: number;
  readonly ktora: 'najgorsza' | 'wskazana';
  readonly powrot: Powrot;
}

/** Fałsz, gdy elementu nie da się policzyć, bo coś nad nim jest zepsute. Wtedy tylko się zaznacza. */
function otworzWlasnyEkran({ id }: SlupAlboStopa, { nr, ktora, powrot }: JakOtworzyc): boolean {
  const opis = (): ZeStropu | null => {
    const { teczka: t } = useTeczka.getState();
    const e = t && wlasnyElement(t, id);
    if (!t || !e) return null;
    const pod = t.polaczenia.find((p) => p.z.element === id && (p.z.nr ?? 0) === nr && element(t, p.do.element)?.rodzaj === 'stopa')?.do;

    return {
      element: { id, nr },
      rygielNadSlupem: () => rygielNad(id, nr), slupNaStopie: () => slupNaStopie(id, nr), rozdzialy: () => rozdzialyElementu(id, nr),
      nazwa: nazwaSztuki(t, id, nr), uwaga: ktoraSztuka(e, ktora),
      naStope: pod ? () => otworzElement(pod.element, pod.nr ?? 0) : null,
      // Słup sam wie, czy jego pręty są przykładowe. W stopie przyjmuje je każda zmiana, bo stoją w danych od początku.
      przyklad: () => e.rodzaj === 'stopa' && bezPretow(e),
    };
  };

  return otworzZeStropu({ okno: oknoUkladu(id, nr), opis, powrot });
}
