import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Copy } from 'lucide-react';
import notka from '../notka/notka.module.css';
import { Przycisk } from '../ui/index.tsx';
import { pelnaNazwa, znajdzRysunki, type Znaleziony } from './rysunki.ts';
import { Wydanie } from './wydanie.ts';
import { oddajRysunek, pobierzWszystkie, rysunkiZWydania, type Format, type Sposob } from './zapis.ts';
import css from './rysunki.module.css';

export type Skad = { readonly zrodlo: () => Element | null; readonly tresc?: never } | { readonly tresc: () => ReactNode; readonly zrodlo?: never };

type Rysunek = Znaleziony<SVGSVGElement>;

const FORMATY = [{ format: 'png', napis: 'PNG' }, { format: 'svg', napis: 'SVG' }] as const satisfies readonly { format: Format; napis: string }[];

const wPozycjach = (rysunki: readonly Rysunek[]): Map<string, Rysunek[]> => Map.groupBy(rysunki, (r) => r.pozycja);

function Formaty({ nazwa, onZapisz }: { nazwa: string; onZapisz: (format: Format) => void }) {
  return FORMATY.map(({ format, napis }) => <Przycisk key={format} znak={null} aria-label={`${napis}: ${nazwa}`} onClick={() => onZapisz(format)}>{napis}</Przycisk>);
}

const zbierz = (korzen: Element, nazwa: string): readonly Rysunek[] => znajdzRysunki<SVGSVGElement>(korzen, nazwa);

interface PropsListy {
  readonly korzen: () => Element | null;
  readonly rysunki: readonly Rysunek[];
  readonly dokument: string;
}

function Lista({ korzen, rysunki, dokument }: PropsListy) {
  const [pakuje, ustaw] = useState(false);
  const pozycje = [...wPozycjach(rysunki)];

  const zTejChwili = async (zrob: (wydanie: Wydanie) => Promise<void>): Promise<void> => {
    const zrodlo = korzen();

    if (zrodlo) await Wydanie.zrob(zrodlo, zrob);
  };

  const jeden = (r: Rysunek, sposob: Sposob): Promise<void> => zTejChwili((wydanie) => oddajRysunek(rysunkiZWydania(wydanie, dokument).find((q) => q.plik === pelnaNazwa(r)) ?? null, sposob));

  const wszystkie = async (format: Format): Promise<void> => {
    ustaw(true);
    await zTejChwili((wydanie) => pobierzWszystkie(wydanie, format, dokument));
    ustaw(false);
  };

  if (rysunki.length === 0) return <p className={css.pusto}>Na tych stronach nie ma rysunków.</p>;

  return (
    <>
      {rysunki.length > 1 ? <div className={css.wiersz} aria-busy={pakuje}><b>{pakuje ? 'Pakuję rysunki' : `Wszystkie, ${rysunki.length}`}</b><Formaty nazwa="wszystkie rysunki" onZapisz={(format) => void wszystkie(format)} /></div> : null}
      {pozycje.map(([pozycja, jej]) => (
        <section key={pozycja} aria-label={pozycja}>
          {pozycje.length > 1 ? <h3 className={css.pozycja}>{pozycja}</h3> : null}
          <ul className={css.lista}>
            {jej.map((r) => (
              <li key={r.nazwa} className={css.wiersz}>
                <span>{r.nazwa}</span>
                <Przycisk znak={Copy} aria-label={`Kopiuj: ${pelnaNazwa(r)}`} onClick={() => void jeden(r, 'kopiuj')} />
                <Formaty nazwa={pelnaNazwa(r)} onZapisz={(format) => void jeden(r, format)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function ZTresci({ children, nazwa }: { children: ReactNode; nazwa: string }) {
  const ukryte = useRef<HTMLDivElement>(null);
  const [rysunki, ustaw] = useState<readonly Rysunek[]>([]);
  useLayoutEffect(() => { if (ukryte.current) ustaw(zbierz(ukryte.current, nazwa)); }, [nazwa]);

  return (
    <>
      <div ref={ukryte} className={css.ukryte} aria-hidden inert><div className={notka.miara} data-rysunek="">{children}</div></div>
      <Lista korzen={() => ukryte.current} rysunki={rysunki} dokument={nazwa} />
    </>
  );
}

function ZEkranu({ zrodlo, nazwa }: { zrodlo: () => Element | null; nazwa: string }) {
  const [rysunki] = useState(() => {
    const korzen = zrodlo();

    return korzen ? zbierz(korzen, nazwa) : [];
  });

  return <Lista korzen={zrodlo} rysunki={rysunki} dokument={nazwa} />;
}

export default function ListaRysunkow({ nazwa, zrodlo, tresc }: Skad & { readonly nazwa: string }) {
  return tresc ? <ZTresci nazwa={nazwa}>{tresc()}</ZTresci> : <ZEkranu zrodlo={zrodlo} nazwa={nazwa} />;
}
