import { ustawPrzekroj } from '@strzemie/edycja/slup';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { stropHali } from '@strzemie/strop';
import { ID_SLUPA } from '@strzemie/uklady';
import { otworzTresc } from '../src/stan/dokument.ts';
import { useProjekt, zakonczGest, zmienProjekt } from '../src/stan/projekt.ts';
import { useUklad, zakonczGestUkladu, zmienUklad } from '../src/stan/uklad.ts';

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
  'rygiel ramy': { id: 'CD', tresc: () => otworzTresc(zbudujZaczatek('rama'), null), czlowiek: wysokosc, szerokosc: 'przekroj.b', naEkranie: wymiaryBelki },
  'żebro stropu': {
    id: 'zebro', tresc: () => otworzTresc(stropHali(), null), szerokosc: 'przekroj.bw', naEkranie: wymiaryBelki,
    czlowiek: (h) => {
      zmienProjekt((p) => ({ ...p, przekroj: { ...p.przekroj, h } }));
      zakonczGest();
    },
  },
  'słup stropu': {
    id: 'slup', tresc: () => otworzTresc(stropHali(), null), szerokosc: 'przekroj.b',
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
