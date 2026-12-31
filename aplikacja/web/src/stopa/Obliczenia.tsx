/** Obliczenia stopy krok po kroku, w kolejności z zajęć. Wygląd i „Krok po kroku” są te same co przy belce. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronDown, GraduationCap } from 'lucide-react';
import { krokiStopy, podlozeStopy, type DaneStopy, type Grunt, type RozdzialStopy, type Sprawdzenie, type WarstwaPodloza, type WynikStopy } from '@strzemie/silnik';
import { wykorzystanie } from '../format.ts';
import { Tok } from '../obliczenia/Slad.tsx';
import { RozdzialyZPozycji } from '../obliczenia/ZPozycji.tsx';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { relacja, zapiszPare } from '../obliczenia/zapis.ts';
import { nazwaOceny } from '../powloka/werdykt.ts';
import { useUklad } from '../stan/uklad.ts';
import { pokazPanel, useWidok } from '../stan/widok.ts';
import { Przycisk, Przyciski, Pusto } from '../ui/index.tsx';
import { ZnakGruntu, ZnakStopy } from '../ui/znaki.tsx';
import { policzona } from './model.ts';
import { rozdzialWarunku } from '@strzemie/edycja/kroki-warunku';
import { PretySlupaWStopie } from './PretySlupa.tsx';
import { SKAD_WSPOLCZYNNIKI } from './slowa.ts';
import { ustaw, type Pokaz } from './stan.ts';
import { TabelaOsiadania } from './TabelaOsiadania.tsx';
import { TabelaParametrow } from './TabelaParametrow.tsx';
import { TabelaWarstw } from './TabelaWarstw.tsx';
import { ListaZwijanych } from '../ui/Zwijane.tsx';
import { przewinPoRozwinieciu } from '../ui/przewin.ts';
import css from '../obliczenia/obliczenia.module.css';
import cssStopy from './obliczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

/** Co pokazać na bryle, gdy ktoś pyta o ten rozdział. */
const NA_BRYLE: Partial<Record<RozdzialStopy['id'], Pokaz>> = { naprezenia: 'nacisk', grunt: 'nacisk', zginanie: 'zginanie', zakotwienie: 'zginanie', przebicie: 'przebicie', polaczenie: 'przebicie' };
const NORMY = 'PN-EN 1997-1 i PN-EN 1992-1-1 z polskimi załącznikami.';

export function Obliczenia() {
  const u = wymagane(useUklad((s) => s.uklad), 'otwarta rama');
  const r = policzona(u);
  const [nauka, ustawNauke] = useState(false);
  const lista = useRef<HTMLDivElement>(null);
  const wskazane = useWidok((s) => s.sprawdzenie);
  const [otwarte, ustawOtwarte] = useState<string[]>(() => (wskazane === null ? [] : [rozdzialWarunku(wskazane)]));
  const rozdzialy = useMemo(() => (r.ok ? krokiStopy(r.dane, r.wynik) : []), [r]);
  const zeStropu = useUklad((s) => s.zeStropu);
  const zStropu = useMemo(() => zeStropu?.rozdzialy?.() ?? [], [zeStropu, r]);
  useEffect(() => {
    if (wskazane === null) return;
    const id = rozdzialWarunku(wskazane);
    ustawOtwarte((o) => (o.includes(id) ? o : [...o, id]));
    void przewinPoRozwinieciu(() => lista.current?.querySelector(`[data-rozdzial="${id}"]`), { block: 'start' });
  }, [wskazane]);
  if (!r.ok) return <Pusto>{r.uwagi[0]?.tresc ?? 'Najpierw popraw stopę.'}</Pusto>;
  return (
    <div className={css.arkusz} ref={lista}>
      <h2 className="tylko-czytnik">Obliczenia</h2>
      <ListaZwijanych.Calosc multiple value={otwarte} onValueChange={ustawOtwarte}>
        {rozdzialy.map((q) => <Rozdzial key={q.id} r={q} sprawdzenia={r.wynik.sprawdzenia.filter((s) => s.status !== 'nieDotyczy' && rozdzialWarunku(s.id) === q.id)} nauka={nauka} onNauka={ustawNauke} zProfilem={r.dane.grunt.rodzaj !== 'opor'} wynik={r.wynik} dane={r.dane} grunt={r.dane.grunt} warstwy={podlozeStopy(r.dane)?.warstwy ?? []} />)}
      </ListaZwijanych.Calosc>
      <RozdzialyZPozycji rozdzialy={zStropu} nauka={nauka} onNauka={ustawNauke} />
      <div className={css.norma}>
        <p>{NORMY}</p>
        <Przycisk znak={BookOpen} onClick={() => pokazPanel('norma')}>Założenia</Przycisk>
      </div>
    </div>
  );
}

function Rozdzial({ r, sprawdzenia, nauka, onNauka, zProfilem, wynik, dane, grunt, warstwy }: { wynik: WynikStopy; dane: DaneStopy; grunt: Grunt; warstwy: readonly WarstwaPodloza[]; r: RozdzialStopy; sprawdzenia: readonly Sprawdzenie[]; nauka: boolean; onNauka: (tak: boolean) => void; zProfilem: boolean }) {
  const naj = sprawdzenia.length > 0 ? sprawdzenia.reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a)) : null;
  const zle = sprawdzenia.filter((s) => s.status === 'przekroczone');
  const para = naj && zapiszPare(naj.wartosc, naj.granica, naj.jednostka);
  const { osiadanie } = wynik;
  const wGruncie = r.id === 'osiadanie' ? 'osiadanie' : 'nosnosc';
  const naProfilu = zProfilem && (r.id === 'grunt' || r.id === 'warstwy' || r.id === 'osiadanie');
  const pokaz = naProfilu ? undefined : NA_BRYLE[r.id];
  return (
    <ListaZwijanych.Pozycja value={r.id} className={css.pozycja} data-status={naj?.status} data-rozdzial={r.id}>
      <ListaZwijanych.Tytul render={<h3 />}>
        <ListaZwijanych.Naglowek className={css.naglowek}>
          <span className={css.nazwa}>{r.tytul}</span>
          {zle.length > 0 ? <span className={css.opis}><Tekst>{wymagane(zle[0], 'przekroczone sprawdzenie').opis}</Tekst></span> : null}
          {naj && para ? (
            <>
              <span className={css.porownanie}>{para.wartosc} <i>{relacja(naj.wartosc, naj.granica, naj.warunek)}</i> {para.granica}</span>
              <span className={css.wykorzystanie}>
                <span className="tylko-czytnik">{nazwaOceny(naj)}, </span>{wykorzystanie(naj.wytezenie)}
                <span className={css.miernik}><span style={{ transform: `scaleX(${Number.isFinite(naj.wytezenie) ? Math.min(Math.max(naj.wytezenie, 0), 1) : 1})` }} /></span>
              </span>
            </>
          ) : null}
          <ChevronDown size={16} className={css.strzalka} aria-hidden />
        </ListaZwijanych.Naglowek>
      </ListaZwijanych.Tytul>
      <ListaZwijanych.Tresc className={css.rozwiniecie}>
        <div className={css.tresc}>
          {r.uwaga ? <p className={css.podstawa}>{r.uwaga}</p> : null}
          {r.id === 'grunt' ? <p className={css.podstawa}>{SKAD_WSPOLCZYNNIKI}</p> : null}
          {sprawdzenia.length > 1 && r.id !== 'warstwy' ? (
            <ul className={cssStopy.warunki}>
              {sprawdzenia.map((s) => { const p = zapiszPare(s.wartosc, s.granica, s.jednostka); return <li key={s.id} data-zle={s.status === 'przekroczone' || undefined}><span>{s.nazwa}</span><span>{p.wartosc} {relacja(s.wartosc, s.granica, s.warunek)} {p.granica}</span><span>{s.punkt}</span></li>; })}
            </ul>
          ) : null}
          {r.czesci.length > 0 ? (
            <Przyciski>
              {pokaz ? <Przycisk znak={ZnakStopy} onClick={() => { ustaw({ pokaz, ...(sprawdzenia.some((s) => s.id === 'zginanieStopy-B' && s === naj) ? { kierunek: 'B' as const } : {}) }); useWidok.setState({ widok: '3d' }); }}>Pokaż na stopie</Przycisk> : null}
              {naProfilu ? <Przycisk znak={ZnakGruntu} onClick={() => { ustaw({ wGruncie }); useWidok.setState({ widok: 'wykresy' }); }}>Pokaż w gruncie</Przycisk> : null}
              <Przycisk znak={GraduationCap} aria-pressed={nauka} onClick={() => onNauka(!nauka)}>Krok po kroku</Przycisk>
            </Przyciski>
          ) : null}
          {r.id === 'dane' && grunt.rodzaj === 'profil' ? <TabelaParametrow profil={grunt} /> : null}
          {r.id === 'warstwy' ? <TabelaWarstw wynik={wynik} /> : null}
          {r.id === 'osiadanie' && osiadanie ? <TabelaOsiadania wynik={osiadanie} warstwy={warstwy} /> : null}
          {r.id === 'polaczenie' ? <PretySlupaWStopie dane={dane} wynik={wynik} nauka={nauka} /> : null}
          {r.czesci.map((c) => <section key={c.nazwa} className={cssStopy.czesc}><h4>{c.nazwa}</h4><Tok kroki={c.kroki} nauka={nauka} /></section>)}
        </div>
      </ListaZwijanych.Tresc>
    </ListaZwijanych.Pozycja>
  );
}
