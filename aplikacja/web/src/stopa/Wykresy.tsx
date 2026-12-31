/** Trzy płaskie rysunki stopy, takie jak na kartce: rzut z naciskiem i siłą, przekrój z ciężarami i przebicie na każdym obwodzie. */
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { KierunekStopy } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { Segmenty } from '../ui/index.tsx';
import { zmienElement, stopaZ } from './model.ts';
import { obwodNaRysunku } from './obwod.ts';
import { opisMimosrodu } from './opis.ts';
import { WykresPrzebicia } from './Przebicie.tsx';
import { Przekroj } from './Przekroj.tsx';
import { Profil } from './Profil.tsx';
import { obraz } from './przestrzen.ts';
import { Rzut } from './Rzut.tsx';
import { ustaw, useStopa } from './stan.ts';
import css from './wykresy.module.css';

export function WykresyStopy() {
  const u = useUklad((s) => s.uklad)!;
  const { kombinacja, obwod, kierunek: wybrany, otwarte, wGruncie } = useStopa();
  const o = useMemo(() => obraz(u, kombinacja), [u, kombinacja]);
  const przebicie = useMemo(() => obwodNaRysunku(o, obwod), [o, obwod]);
  const lawa = o.stopa.rodzaj === 'lawa';
  const kierunek: KierunekStopy = lawa ? 'B' : wybrany;
  const wspornik = o.policzone?.wynik.zginanie[kierunek];
  const osiadanie = o.policzone?.wynik.osiadanie ?? null;
  const zProfilem = o.policzone !== null && o.policzone.dane.grunt.rodzaj !== 'opor';
  const nazwa = o.policzone && (o.policzone.dane.zestawy.length > 1 ? `${o.policzone.dane.zestawy[o.policzone.k.zestaw]!.nazwa}, ${o.policzone.k.nazwa}` : o.policzone.k.nazwa);
  return (
    <div className={css.wykresy} data-lawa={lawa || undefined} data-grunt={zProfilem || undefined} data-przy-gruncie={otwarte === 'grunt' || undefined}>
      <Rysunek tytul="Rzut" opis={[nazwa, o.sila && `V = ${zJednostka(o.sila.V, 'sila')}`, o.sila && opisMimosrodu(o.sila.e, lawa)].filter(Boolean).join(', ')}>{(szer, wys) => <Rzut u={u} o={o} przebicie={przebicie} szer={szer} wys={wys} />}</Rysunek>
      <Rysunek
        tytul="Przekrój"
        obok={(
          <>
            {lawa ? null : <Segmenty nazwa="Kierunek przekroju" wartosc={kierunek} opcje={[{ wartosc: 'L', etykieta: 'Wzdłuż L' }, { wartosc: 'B', etykieta: 'Wzdłuż B' }]} onZmiana={(k) => ustaw({ kierunek: k })} />}
            {/* Obie liczby stoją w przełączniku, więc widać, ile zmienia wybór, zanim ktoś go zmieni. */}
            {wspornik ? (
              <Segmenty
                nazwa="Gdzie zaczyna się wspornik" wartosc={stopaZ(u).opcje?.przekroj ?? 'wGlebi'}
                opcje={[{ wartosc: 'lico', etykieta: `W licu ${zJednostka(wspornik.inaczej.lico, 'moment')}` }, { wartosc: 'wGlebi', etykieta: `0,15 za licem ${zJednostka(wspornik.inaczej.wGlebi, 'moment')}` }]}
                onZmiana={(przekroj) => zmienUklad((q) => zmienElement(q, { opcje: { ...stopaZ(q).opcje, przekroj } }))}
              />
            ) : null}
          </>
        )}
      >{(szer, wys) => <Przekroj u={u} o={o} kierunek={kierunek} szer={szer} wys={wys} />}</Rysunek>
      {zProfilem ? (
        <Rysunek tytul="Grunt" obok={osiadanie ? <Segmenty nazwa="Co pokazać w gruncie" wartosc={wGruncie} opcje={[{ wartosc: 'nosnosc', etykieta: 'Nośność' }, { wartosc: 'osiadanie', etykieta: `Osiadanie ${zJednostka(osiadanie.s, 'ugiecie')}` }]} onZmiana={(co) => ustaw({ wGruncie: co })} /> : null}>
          {(szer, wys) => <Profil u={u} wynik={o.policzone!.wynik} kierunek={kierunek} szer={szer} wys={wys} />}
        </Rysunek>
      ) : null}
      {przebicie ? <Rysunek tytul="Przebicie">{(szer, wys) => <WykresPrzebicia o={o} przebicie={przebicie} szer={szer} wys={wys} />}</Rysunek> : null}
    </div>
  );
}

function Rysunek({ tytul, opis, obok, children }: { tytul: string; opis?: string | undefined; obok?: ReactNode; children: (szer: number, wys: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [{ szer, wys }, ustawRozmiar] = useState({ szer: 0, wys: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const zmierz = () => ustawRozmiar((r) => (r.szer === el.clientWidth && r.wys === el.clientHeight ? r : { szer: el.clientWidth, wys: el.clientHeight }));
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    return () => obserwator.disconnect();
  }, []);
  return (
    <section className={css.wykres} aria-label={tytul}>
      <header><h2>{tytul}</h2>{opis ? <span className={css.opis}>{opis}</span> : null}{obok}</header>
      <div ref={ref} className={css.pole}>{szer > 0 && wys > 0 ? children(szer, wys) : null}</div>
    </section>
  );
}
