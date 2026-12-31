import { KOMUNIKATY, niepewna, odmowa, type Ekran, type Niepewna, type Odmowa, type ZmianaEkranu } from '@strzemie/narzedzia/okno';
import { cudze, nic, nieWiadomo, zdanie } from '@strzemie/narzedzia/zdanie';
import { idStopy, pretyPoNazwie, stopaPoNazwie } from '@strzemie/edycja/nazwy';
import { elementStaliPreta } from '@strzemie/edycja/belka-stalowa';
import { oceniaProgram } from '@strzemie/edycja/ocena-pretow';
import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { nazwaPoRoli, nazwaPreta, nazwaStopy, pret as znajdzPret } from '@strzemie/edycja/uklad';
import { sztukiPoNazwie } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { daSieOtworzycSlup } from '@strzemie/edycja/slup';
import { dokument, jestBelka, jestPowierzchnia, jestTeczka, naEkranieUklad, type Tresc } from '../stan/dokument.ts';
import { narysujOdNowa } from '../scena/plotna.ts';
import { zatwierdzPole } from '../stan/niezatwierdzone.ts';
import { jestSamaBelkaStalowa, jestSamymSlupem, stopaNaEkranie, useUklad } from '../stan/uklad.ts';
import { otworzElement as zaznaczICzesc, useWidok, type Zaznaczenie } from '../stan/widok.ts';

const ZRZUT_PX = 1000;

const ODSTEP_MS = 150;

const CZEKAJ_NA_BRYLE = 40;

function nazwaSlupa(uklad: Uklad | null, id: string): string {
  const [slup] = uklad && !jestSamymSlupem(uklad) ? pretyPoNazwie(uklad, id) : [];

  return uklad && slup ? nazwaPreta(uklad, slup) : 'Słup';
}

export function ekranTeraz(): Ekran {
  const { strona, widok, zaznaczenie } = useWidok.getState();
  const { uklad, pret, zeStropu, slup, stopa, stal } = useUklad.getState();
  const otwarty = pret ?? zeStropu;
  const wRamie = slup !== null ? { id: slup, nr: 0, nazwa: nazwaSlupa(uklad, slup) } : stopa !== null ? { id: idStopy(stopa), nr: 0, nazwa: nazwaStopy(stopa) } : stal !== null && uklad ? { id: stal, nr: 0, nazwa: nazwaPoRoli(uklad, znajdzPret(uklad, stal)) } : null;

  return {
    strona: strona === 'belka' ? 'dokument' : strona, widok, zaznaczone: zaznaczenie?.id ?? null, widoczne: document.visibilityState === 'visible',
    otwartyElement: otwarty ? { ...otwarty.element, nazwa: otwarty.nazwa } : naEkranieUklad() ? wRamie : null,
  };
}

export async function otworzNaEkranie(nazwa: string): Promise<boolean> {
  const { tresc } = dokument();

  if (jestTeczka(tresc)) {
    const [sztuka, ...inne] = sztukiPoNazwie(tresc, nazwa);

    if (!sztuka || inne.length > 0) return false;
    (await import('../teczka/otworz.ts')).otworzElement(sztuka.element.id, sztuka.nr);

    return true;
  }

  const { uklad } = useUklad.getState();
  const pod = uklad ? stopaPoNazwie(uklad, nazwa) : undefined;

  if (pod) {
    if (stopaNaEkranie(useUklad.getState()) === pod.id) useWidok.setState({ strona: 'belka' });
    else (await import('../stopa/otworz.ts')).otworzStopeRamy(pod.wezel);

    return true;
  }

  const [pret, ...dalsze] = uklad ? pretyPoNazwie(uklad, nazwa) : [];

  if (!uklad || !pret) return false;

  if (daSieOtworzyc(uklad, pret)) (await import('../uklad/otworz.ts')).otworzRygielRamy(pret.id);
  else if (dalsze.length === 0 && daSieOtworzycSlup(uklad, pret)) (await import('../slup/otworz.ts')).otworzSlupRamy(pret.id);
  else if (oceniaProgram(uklad, pret) && dalsze.every((p) => elementStaliPreta(uklad, pret.id)?.prety.includes(p.id))) (await import('../stal/otworz.ts')).otworzStalRamy(pret.id);
  else return false;

  return true;
}

function czescBelki(id: string): Zaznaczenie | null {
  const { tresc } = dokument();

  if (!jestBelka(tresc)) return null;
  const { belka, zbrojenie, obciazenia } = tresc;
  const czesci = { podpora: belka.podpory, przegub: belka.przeguby ?? [], prety: zbrojenie.prety, strzemiona: zbrojenie.strzemiona, obciazenie: obciazenia };
  const rodzaj = (Object.keys(czesci) as (keyof typeof czesci)[]).find((k) => czesci[k].some((c) => c.id === id));

  return rodzaj ? { rodzaj, id } : null;
}

const kameraDla = async (t: Tresc): Promise<((k: 'start' | 'bok' | 'przod' | 'gora') => void)> => {
  if (jestBelka(t) || useUklad.getState().pret) return (patrz) => useWidok.setState({ patrz });

  if (jestPowierzchnia(t)) return (await import('../powierzchnia/widok.ts')).patrz;

  if (jestTeczka(t) && !useUklad.getState().zeStropu) return (await import('../teczka/widok.ts')).patrz;
  const { uklad, slup } = useUklad.getState();

  if (uklad && (jestSamymSlupem(uklad) || slup !== null)) {
    const { ustawStan } = await import('../slup/stan.ts');

    return (widok) => ustawStan({ widok });
  }

  if (uklad && jestSamaBelkaStalowa(uklad)) return (await import('../stal/kadr.ts')).patrz;

  return stopaNaEkranie(useUklad.getState()) !== null ? (await import('../stopa/kadr.ts')).patrz : (await import('../uklad/widok.ts')).patrz;
};

export async function ustawEkran({ strona, widok, otworz, zaznacz, kolory, stanObciazen, x, kamera }: ZmianaEkranu, otwartoZadanie: () => boolean): Promise<Odmowa | Niepewna | null> {
  if (otworz !== undefined || widok !== undefined) zatwierdzPole();

  if (otworz !== undefined && !(await otworzNaEkranie(otworz))) return odmowa(nic`Elementu ${cudze(otworz)} nie da się otworzyć. Otwiera się rygiel albo słup żelbetowej ramy, pręt stalowy i element stropu, po id z narzędzia stan.`);

  if (otwartoZadanie()) return niepewna(KOMUNIKATY.zadanieWTrakcie);
  const czesc = zaznacz === undefined ? null : czescBelki(zaznacz);

  if (zaznacz !== undefined && !czesc) {
    return otworz === undefined ? odmowa(nic`Na belce nie ma części ${cudze(zaznacz)}. Id podaje stan.`) : niepewna(nieWiadomo(zdanie`Element ${cudze(otworz)} jest otwarty, ale nie ma na nim części ${cudze(zaznacz)}.`));
  }

  useWidok.setState({
    ...(strona !== undefined && { strona: strona === 'dokument' ? 'belka' : strona }), ...(widok !== undefined && { strona: 'belka', widok }), ...(kolory !== undefined && { mapa: kolory }),
    ...(stanObciazen !== undefined && { stan: stanObciazen }), ...(x !== undefined && { xPrzypiety: x, x: null, panel: 'przekroj' }),
  });

  if (czesc) zaznaczICzesc(czesc);

  if (kamera !== undefined) (await kameraDla(dokument().tresc))(kamera);

  return null;
}

const odczekaj = (ms: number): Promise<void> => new Promise((ok) => { setTimeout(ok, ms); });

const najwiekszePlotno = (): HTMLCanvasElement | undefined => [...document.querySelectorAll('canvas')].toSorted((a, b) => b.width * b.height - a.width * a.height)[0];

async function gotowePlotno(): Promise<HTMLCanvasElement | null> {
  const { strona, widok } = useWidok.getState();
  const naBryle = strona === 'belka' && (widok === '3d' || widok === 'rzut');

  for (let i = 0; i < CZEKAJ_NA_BRYLE; i++) {
    const plotno = najwiekszePlotno();

    if (plotno && narysujOdNowa(plotno)) return plotno;

    if (!naBryle) return null;
    await odczekaj(ODSTEP_MS);
  }

  return null;
}

export async function zrobZrzut(): Promise<{ typ: string; base64: string } | null> {
  await gotowePlotno();
  await odczekaj(ODSTEP_MS);
  const plotno = await gotowePlotno();

  if (!plotno) return null;
  const skala = Math.min(1, ZRZUT_PX / Math.max(plotno.width, plotno.height));
  const kopia = document.createElement('canvas');
  [kopia.width, kopia.height] = [Math.round(plotno.width * skala), Math.round(plotno.height * skala)];
  const rysuj = kopia.getContext('2d');

  if (!rysuj) return null;
  rysuj.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--tlo');
  rysuj.fillRect(0, 0, kopia.width, kopia.height);
  narysujOdNowa(plotno);
  rysuj.drawImage(plotno, 0, 0, kopia.width, kopia.height);

  return { typ: 'image/png', base64: kopia.toDataURL('image/png').slice('data:image/png;base64,'.length) };
}
