/** Słup, na którym leży belka: siły z jej podpory, a przekrój z szerokości oparcia. Wczytuje się dopiero po kliknięciu, bo sama belka go nie potrzebuje. */
import type { Podpora, Projekt, ZakresReakcji } from '@strzemie/silnik';
import { slupNaPodporach, type Uklad } from '@strzemie/uklady';
import { useProjekt } from '../stan/projekt.ts';
import { useUklad, zamknijElement } from '../stan/uklad.ts';
import { jestPionowy, konce, wWezle, wezel } from '@strzemie/edycja/uklad';
import { przykladoweZbrojenie } from '@strzemie/edycja/slup';
import { otworzSlupPodBelka, otworzSlupRamy } from './otworz.ts';

/** Belka nie wie, jak wysoki jest jej słup, więc zaczyna się od zwykłej kondygnacji, m. */
const WYSOKOSC = 3;
/** Cieńszego słupa norma nie nazywa słupem, a bardzo krótkie oparcie mówi o ścianie, mm. */
const NAJMNIEJ = 250;
const co50 = (v: number): number => Math.max(NAJMNIEJ, Math.ceil(v / 50 - 1e-9) * 50);

/** Zestawy z obwiedni reakcji. Największa siła i największy moment nie muszą działać naraz, więc razem są po bezpiecznej stronie. */
function sily({ Rmin, Rmax, Mmin, Mmax }: ZakresReakcji): { nazwa: string; N: number; M?: number }[] {
  const z = (v: number) => Math.round(v * 10) / 10 + 0;
  const wieksze = Math.abs(Mmin) > Math.abs(Mmax) ? Mmin : Mmax;
  // Reakcja działa na belkę, a na słup to samo w przeciwną stronę, stąd minus przy momentach.
  const lista = [{ nazwa: 'N max', N: z(Math.max(Rmax, 0)), M: z(-wieksze) }, { nazwa: 'N min', N: z(Math.max(Rmin, 0)), M: z(-wieksze) }, { nazwa: 'M min', N: z(Math.max(Rmax, 0)), M: z(-(wieksze === Mmax ? Mmin : Mmax)) }];
  return lista.filter((a, i) => lista.findIndex((b) => b.N === a.N && b.M === a.M) === i);
}

export function slupPodBelka({ materialy, parametry, srodowisko, przekroj, nazwa }: Projekt, podpora: Podpora, reakcje: ZakresReakcji): Uklad {
  const b = 'b' in przekroj ? przekroj.b : 'bw' in przekroj ? przekroj.bw : podpora.szerokosc;
  const ksztalt = { ksztalt: 'prostokat', h: co50(podpora.szerokosc), b: co50(b) } as const;
  const { wiekObciazenia: _, ...otoczenie } = srodowisko;
  return slupNaPodporach({
    nazwa: `Słup pod: ${nazwa}`.slice(0, 120), wysokosc: WYSOKOSC, przekroj: ksztalt, beton: materialy.beton, stal: materialy.stalPodluzna, parametry, zbrojenie: przykladoweZbrojenie(ksztalt), dol: 'utwierdzony', gora: 'przegub', sily: sily(reakcje),
    element: { srodowisko: otoczenie },
  });
}

/** Rygiel z ramy ma prawdziwy słup, więc otwiera się ten. Zwykła belka dostaje nowy, a powrót prowadzi do niej. */
export async function otworzSlupPodpory(podpora: Podpora, reakcje: ZakresReakcji): Promise<void> {
  const { uklad, pret } = useUklad.getState();
  if (!uklad || !pret) {
    const { projekt } = useProjekt.getState();
    return otworzSlupPodBelka(slupPodBelka(projekt, podpora, reakcje), projekt.nazwa);
  }
  const { y } = wezel(uklad, podpora.id);
  const slupy = wWezle(uklad, podpora.id).filter((p) => jestPionowy(...konce(uklad, p)));
  const pod = slupy.find((p) => konce(uklad, p).some((w) => w.y < y - 1e-6)) ?? slupy[0];
  if (!pod) return;
  zamknijElement();
  otworzSlupRamy(pod.id);
}
