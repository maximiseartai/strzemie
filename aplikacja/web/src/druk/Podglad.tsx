import { useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { FileDown, Printer } from 'lucide-react';
import { zapiszPdf } from '../api/pulpit.ts';
import { Przycisk } from '../ui/index.tsx';
import css from './podglad.module.css';
import { drukuj, usePodglad, useWToku } from './zlecenia.ts';

export interface RozmiarKartki {
  readonly szerokosc: number;
  readonly wysokosc: number;
}

export const A4_PION: RozmiarKartki = { szerokosc: 210, wysokosc: 297 };

export const A4_POZIOM: RozmiarKartki = { szerokosc: 297, wysokosc: 210 };

interface PropsPodgladu {
  readonly ref: Ref<HTMLDivElement>;
  readonly nazwa: string;
  readonly kartka: RozmiarKartki;
  readonly skala: number;
  readonly wersja: object;
  readonly gotowy: boolean;
  readonly klasaStolu: string | undefined;
  readonly klasaKartek: string | undefined;
  readonly children: ReactNode;
}

interface StylKartek extends CSSProperties {
  readonly '--skala': number;
  readonly '--szer': string;
  readonly '--wys': string;
}

export function PodgladDruku({ ref, nazwa, kartka, skala, wersja, gotowy, klasaStolu, klasaKartek, children }: PropsPodgladu) {
  const kartki = useRef<HTMLDivElement>(null);
  usePodglad({ wersja, gotowy, kartki });
  const styl: StylKartek = { '--skala': skala, '--szer': `${kartka.szerokosc}mm`, '--wys': `${kartka.wysokosc}mm` };

  return (
    <div ref={ref} className={klasaStolu} tabIndex={0} role="region" aria-label={nazwa} aria-busy={!gotowy}>
      <div ref={kartki} className={`${klasaKartek} ${css.zmniejszone}`} data-rysunek="" style={styl}>{children}</div>
    </div>
  );
}

export function PrzyciskDruku({ nazwa, children = 'Drukuj' }: { nazwa?: string; children?: ReactNode }) {
  const [drukuje, zapisuje] = [useWToku('druk'), useWToku('pdf')];

  return (
    <>
      {nazwa !== undefined && zapiszPdf ? <Przycisk znak={FileDown} aria-busy={zapisuje} onClick={() => zapiszPdf?.(nazwa)}>{zapisuje ? 'Zapisuję PDF' : 'Zapisz PDF'}</Przycisk> : null}
      <Przycisk znak={Printer} wariant="glowny" aria-busy={drukuje} onClick={drukuj}>{drukuje ? 'Układam kartki' : children}</Przycisk>
    </>
  );
}
