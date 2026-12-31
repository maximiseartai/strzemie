import { ustawPrzekroj } from '@strzemie/edycja/slup';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import type { Projekt } from '@strzemie/silnik';
import { stropHali } from '@strzemie/strop';
import { ID_SLUPA } from '@strzemie/uklady';
import { useProjekt, zakonczGest, zmienProjekt } from '../src/stan/projekt.ts';
import { otworzTeczke } from '../src/stan/teczka.ts';
import { otworzUklad, useUklad, zakonczGestUkladu, zmienUklad } from '../src/stan/uklad.ts';

export const wysokosc = (h: number): void => {
  zmienProjekt((p) => ({ ...p, przekroj: { ksztalt: 'prostokat', b: 300, h } }));
  zakonczGest();
};

export interface Otwarty {
  id: string;
  tresc: () => void;
  czlowiek: (h: number) => void;
  szerokosc: string;
  naEkranie: () => { b: number; h: number };
}

const wymiaryBelki = () => {
  const { przekroj: q } = useProjekt.getState().projekt;

  return { b: 'b' in q ? q.b : 'bw' in q ? q.bw : 0, h: q.h };
};

export const ELEMENTY = {
  'rygiel ramy': { id: 'CD', tresc: () => otworzUklad(zbudujZaczatek('rama')), czlowiek: wysokosc, szerokosc: 'przekroj.b', naEkranie: wymiaryBelki },
  'żebro stropu': {
    id: 'zebro', tresc: () => otworzTeczke(stropHali()), szerokosc: 'przekroj.bw', naEkranie: wymiaryBelki,
    czlowiek: (h) => {
      zmienProjekt((p) => ({ ...p, przekroj: { ...p.przekroj, h } as Projekt['przekroj'] }));
      zakonczGest();
    },
  },
  'słup stropu': {
    id: 'slup', tresc: () => otworzTeczke(stropHali()), szerokosc: 'przekroj.b',
    czlowiek: (h) => {
      zmienUklad((u) => ustawPrzekroj(u, ID_SLUPA, { ksztalt: 'prostokat', b: 400, h }));
      zakonczGestUkladu();
    },
    naEkranie: () => {
      const [przekroj] = useUklad.getState().uklad!.przekroje;

      return przekroj?.rodzaj === 'ksztalt' && przekroj.ksztalt.ksztalt === 'prostokat' ? { b: przekroj.ksztalt.b, h: przekroj.ksztalt.h } : { b: 0, h: 0 };
    },
  },
} satisfies { readonly [nazwa: string]: Otwarty };
