import { Zap } from 'lucide-react';
import { naRadianyNaSekunde, RAD_NA_S, type Drgania, type GdzieSila, type Masa, type Punkt, type Wymuszenie } from '@strzemie/metody';
import { PoleLiczbowe, Segmenty, Wybor } from '../ui/index.tsx';
import type { Policzona } from './Arkusz.tsx';
import { KROK_CZESTOSCI, MIEJSCA_PO_PRZECINKU, wZaokragleniu, zapisCzestosci } from './czestosc.ts';
import { WierszDanych } from '../dane/WierszDanych.tsx';
import { W4 } from './liczby.ts';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import { klucze, wymagane } from '@strzemie/silnik/krotki';

const JEDNOSTKI = klucze(RAD_NA_S).map((j) => ({ wartosc: j, etykieta: j }));

const KIERUNKI = { x: 'w poziomie', y: 'w pionie' };

const wPoprzekSily = ({ L, osie }: Policzona['model']['prety'][number], kierunek: 'x' | 'y'): number => L * Math.abs(wymagane(osie[kierunek === 'x' ? 1 : 0], 'oś pręta'));

export function miejsceObokMas({ model }: Policzona, masy: readonly Masa[], kierunek: 'x' | 'y'): Punkt {
  const pret = model.prety.reduce((a, b) => (wPoprzekSily(b, kierunek) > wPoprzekSily(a, kierunek) + 1e-9 ? b : a));
  const zajeta = masy.some((m) => 'pret' in m.punkt && m.punkt.pret === pret.dane.id);

  return { pret: pret.dane.id, x: Math.round(20 * pret.L * (zajeta ? 0.25 : 0.5)) / 20 };
}

function zmienSile(zmiana: Partial<ReturnType<typeof usePrzemieszczenia.getState>['wymuszenie']>): void {
  ustaw((s) => ({ wymuszenie: { ...s.wymuszenie, ...zmiana } }));
}

const klucz = (masa: GdzieSila, kierunek: 'x' | 'y'): string => `${masa} ${kierunek}`;

function ustawGdzie(wybor: string): void {
  const [masa, kierunek] = wybor.split(' ');

  zmienSile({ masa: masa === 'obok' ? 'obok' : Number(masa), kierunek: kierunek === 'x' ? 'x' : 'y', punkt: null });
}

export function DaneSily({ d, w }: { d: Drgania | null; w: Wymuszenie }) {
  const { jednostka, wartosc } = usePrzemieszczenia((s) => s.wymuszenie.czestosc);

  const gdzie = [
    ...(d?.stopnie ?? []).map((s) => ({ wartosc: klucz(s.masa, s.kierunek), etykieta: `Masa ${s.masa + 1}, ${KIERUNKI[s.kierunek]}` })),
    ...(['x', 'y'] as const).map((k) => ({ wartosc: klucz('obok', k), etykieta: `Obok masy, ${KIERUNKI[k]}` })),
  ];

  return (
    <WierszDanych znak={Zap} nazwa="Siła wymuszająca" streszczenie={`${W4(w.P)} kN, ${zapisCzestosci(w.p, jednostka)}`}>
      {d ? <Wybor nazwa="Gdzie działa siła" wartosc={klucz(w.masa, w.kierunek)} opcje={gdzie} onZmiana={ustawGdzie} /> : null}
      <PoleLiczbowe etykieta="Amplituda" jednostka="kN" wartosc={w.P} krok={0.5} min={0.01} miejsca={3} onZmiana={(P) => zmienSile({ P })} />
      <Segmenty nazwa="Jednostka częstości" wartosc={jednostka} opcje={JEDNOSTKI} onZmiana={(nowa) => zmienSile({ czestosc: wZaokragleniu(naRadianyNaSekunde({ wartosc, jednostka }), nowa) })} />
      <PoleLiczbowe
        etykieta={jednostka === 'obr/min' ? 'Obroty maszyny' : 'Częstość siły'}
        jednostka={jednostka}
        wartosc={wartosc}
        krok={KROK_CZESTOSCI[jednostka]}
        min={10 ** -MIEJSCA_PO_PRZECINKU[jednostka]}
        miejsca={MIEJSCA_PO_PRZECINKU[jednostka]}
        onZmiana={(nowa) => {
          zmienSile({ czestosc: { wartosc: nowa, jednostka } });
          ustaw({ postac: null });
        }}
      />
    </WierszDanych>
  );
}
