import type { CSSProperties, ReactNode, Ref } from 'react';
import { FileDown, Printer } from 'lucide-react';
import { zapiszPdf } from '../api/pulpit.ts';
import { Przycisk } from '../ui/index.tsx';
import { drukuj, useCzekaNaKartki, useGotowosc } from './gotowosc.ts';
import css from './podglad.module.css';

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
  readonly gotowy: boolean;
  readonly klasaStolu: string | undefined;
  readonly klasaKartek: string | undefined;
  readonly children: ReactNode;
}

export function PodgladDruku({ ref, nazwa, kartka, skala, gotowy, klasaStolu, klasaKartek, children }: PropsPodgladu) {
  useGotowosc(gotowy);
  const styl = { '--skala': skala, '--szer': `${kartka.szerokosc}mm`, '--wys': `${kartka.wysokosc}mm` } as CSSProperties;

  return (
    <div ref={ref} className={klasaStolu} tabIndex={0} role="region" aria-label={nazwa} aria-busy={!gotowy}>
      <div className={`${klasaKartek} ${css.zmniejszone}`} data-rysunek="" style={styl}>{children}</div>
    </div>
  );
}

export function PrzyciskDruku({ nazwa, children = 'Drukuj' }: { nazwa?: string; children?: ReactNode }) {
  const czeka = useCzekaNaKartki();

  return (
    <>
      {nazwa !== undefined && zapiszPdf ? <Przycisk znak={FileDown} onClick={() => zapiszPdf?.(nazwa)}>Zapisz PDF</Przycisk> : null}
      <Przycisk znak={Printer} wariant="glowny" aria-busy={czeka} onClick={drukuj}>{czeka ? 'Układam kartki' : children}</Przycisk>
    </>
  );
}
