/**
 * Zestawienia sił do wymiarowania rygli, słupów i stóp. Każda liczba ma własną kombinację, a kliknięta otwiera element właśnie z nią.
 * Program sprawdza w elemencie wszystkie kombinacje, więc tabela niczego za nikogo nie wybiera.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowRight, Layers2 } from 'lucide-react';
import type { StanKombinacji } from '@strzemie/silnik';
import {
  ramaWKombinacjach, skladKombinacji, slupStopy, zestawienieRygli, zestawienieSlupow, zestawienieStop, type KombinacjaRamy, type KomorkaZestawienia, type RamaWKombinacjach, type SkrajnaSlupa, type SkrajnaStopy, type Uklad,
  type ZestawienieRygla, type ZestawienieSlupa, type ZestawienieStopy,
} from '@strzemie/uklady';
import { liczba, zapis } from '../format.ts';
import { daSieOtworzycSlup } from '@strzemie/edycja/slup';
import { otworzStopeRamy } from '../stopa/otworz.ts';
import { useUklad } from '../stan/uklad.ts';
import { Dymek, KRESKA, Przycisk, Pusto, Segmenty } from '../ui/index.tsx';
import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { nazwaPreta, pret } from '@strzemie/edycja/uklad';
import { otworzRygielZKombinacja, otworzSlupZKombinacja } from './otworz.ts';
import { opisKombinacji } from './schematy.ts';
import { ustaw, useRysowanie } from './stan.ts';
import css from './obliczenia.module.css';

const STANY = [{ wartosc: 'sgn', etykieta: 'Obliczeniowe' }, { wartosc: 'charakterystyczna', etykieta: 'Charakterystyczne' }, { wartosc: 'quasiStala', etykieta: 'Prawie stałe' }] as const satisfies readonly { wartosc: StanKombinacji; etykieta: string }[];

interface Zestawienia {
  r: RamaWKombinacjach;
  rygle: ZestawienieRygla[];
  slupy: ZestawienieSlupa[];
  stopy: ZestawienieStopy[];
}
const pamiec = new WeakMap<Uklad, Map<StanKombinacji, Zestawienia | null>>();
function zestawienia(u: Uklad, stan: StanKombinacji): Zestawienia | null {
  let wedlug = pamiec.get(u);
  if (!wedlug) pamiec.set(u, (wedlug = new Map()));
  let z = wedlug.get(stan);
  if (z === undefined) {
    const r = ramaWKombinacjach(u);
    wedlug.set(stan, (z = r.ok ? { r, rygle: zestawienieRygli(r, stan), slupy: zestawienieSlupow(r, stan), stopy: zestawienieStop(r, stan) } : null));
  }
  return z;
}

export function ObliczeniaRamy() {
  const u = useUklad((s) => s.uklad)!;
  const stan = useRysowanie((s) => s.stanObwiedni);
  const z = useMemo(() => zestawienia(u, stan), [u, stan]);
  if (!z || u.prety.length === 0) return <Pusto>{u.prety.length === 0 ? 'Najpierw narysuj ramę.' : 'Rama się nie trzyma, więc nie ma w niej sił.'}</Pusto>;
  const opis = (k: KombinacjaRamy) => opisKombinacji(u, skladKombinacji(z.r, k), k.strona);
  return (
    <div className={css.strona}>
      <Segmenty nazwa="Które kombinacje" wartosc={stan} opcje={STANY} onZmiana={(stanObwiedni) => ustaw({ stanObwiedni, wskazane: null })} />
      {z.rygle.length > 0 ? <Rygle u={u} rygle={z.rygle} opis={opis} /> : null}
      {z.slupy.length > 0 ? <Slupy u={u} slupy={z.slupy} opis={opis} /> : null}
      {z.stopy.length > 0 ? <Stopy u={u} stopy={z.stopy} opis={opis} /> : null}
    </div>
  );
}

type Opis = (k: KombinacjaRamy) => string;

const Tabela = ({ nazwa, children, obok }: { nazwa: string; children: ReactNode; obok?: ReactNode }) => (
  <section aria-label={nazwa}>
    <div className={css.tytul}><h2>{nazwa}</h2>{obok}</div>
    <div className={css.przewin} tabIndex={0} role="region" aria-label={`Tabela: ${nazwa}`}><table>{children}</table></div>
  </section>
);

/** Komórka pod kursorem albo w fokusie zapala na liście schematy, z których jest. */
const zapal = (k: KombinacjaRamy) => { const [tak, nie] = [() => ustaw({ zTabeli: k }), () => ustaw({ zTabeli: null })]; return { onPointerEnter: tak, onPointerLeave: nie, onFocus: tak, onBlur: nie }; };

/** Liczba, którą można otworzyć. Kombinacja stoi w dymku i słyszy ją czytnik. */
function Komorka({ wartosc, pod, k, opis, nazwa, onOtworz }: { wartosc: string; pod?: string | undefined; k: KombinacjaRamy; opis: Opis; nazwa: string; onOtworz: (() => void) | null }) {
  const kombinacja = opis(k);
  return (
    <td>
      <Dymek tresc={kombinacja}>
        <button type="button" className={css.komorka} {...zapal(k)} disabled={!onOtworz} onClick={() => { ustaw({ zTabeli: null }); onOtworz?.(); }}>
          <span className="tylko-czytnik">{nazwa}: </span><span>{wartosc}</span>{pod ? <small>{pod}</small> : null}<span className="tylko-czytnik">. {kombinacja}</span>
        </button>
      </Dymek>
    </td>
  );
}

// ---------------------------------------------------------------- rygle

const modul = (v: number, w: 'moment' | 'sila') => liczba(Math.abs(v), w);

function Rygle({ u, rygle, opis }: { u: Uklad; rygle: readonly ZestawienieRygla[]; opis: Opis }) {
  return (
    <Tabela nazwa="Rygle">
      <thead><tr><th scope="col">Rygiel</th><th scope="col">M lewy, kNm</th><th scope="col">M w przęśle, kNm</th><th scope="col">M prawy, kNm</th><th scope="col">V lewa, kN</th><th scope="col">V prawa, kN</th><th scope="col">N, kN</th></tr></thead>
      <tbody>
        {rygle.map((w) => {
          const p = pret(u, w.pret);
          const nazwa = nazwaPreta(u, p);
          const otworz = daSieOtworzyc(u, p) ? (k: KomorkaZestawienia) => () => otworzRygielZKombinacja(u, w.pret, k, opis(k.kombinacja)) : () => null;
          const M = (co: string, k: KomorkaZestawienia, lico: KomorkaZestawienia | null = null) => <Komorka nazwa={`${nazwa}, ${co}`} wartosc={modul(k.wartosc, 'moment')} pod={lico ? `w licu ${modul(Math.min(lico.wartosc, 0), 'moment')}` : undefined} k={k.kombinacja} opis={opis} onOtworz={otworz(k)} />;
          const V = (co: string, k: KomorkaZestawienia) => <Komorka nazwa={`${nazwa}, ${co}`} wartosc={modul(k.wartosc, 'sila')} k={k.kombinacja} opis={opis} onOtworz={otworz(k)} />;
          // Do wymiarowania na zginanie bierze się siłę podłużną z tej samej kombinacji co moment, a nie największą.
          const naj = [w.ML, w.MP, w.Mmax].reduce((a, b) => (Math.abs(b.wartosc) > Math.abs(a.wartosc) ? b : a));
          return (
            <tr key={w.pret}>
              <th scope="row">{nazwa}</th>{M('moment nad lewym słupem', w.ML, w.MLlico)}{M('moment w przęśle', w.Mmax)}{M('moment nad prawym słupem', w.MP, w.MPlico)}{V('siła poprzeczna z lewej', w.VL)}{V('siła poprzeczna z prawej', w.VP)}
              <Komorka nazwa={`${nazwa}, siła podłużna razem z największym momentem`} wartosc={modul(naj.razem.N, 'sila')} pod={Math.abs(naj.razem.N) < 0.05 ? undefined : naj.razem.N > 0 ? 'rozciąga' : 'ściska'} k={naj.kombinacja} opis={opis} onOtworz={otworz(naj)} />
            </tr>
          );
        })}
      </tbody>
    </Tabela>
  );
}

// ---------------------------------------------------------------- słupy

const SKRAJNE: readonly { co: SkrajnaSlupa; nazwa: string; glowna: 'M' | 'N' }[] = [{ co: 'Mmax', nazwa: 'M max, kNm', glowna: 'M' }, { co: 'Mmin', nazwa: 'M min, kNm', glowna: 'M' }, { co: 'Nmax', nazwa: 'N max, kN', glowna: 'N' }, { co: 'Nmin', nazwa: 'N min, kN', glowna: 'N' }];
const RAMA: Record<KombinacjaRamy['strona'], string> = { prosta: 'prosta', prawo: 'w prawo', lewo: 'w lewo', przod: 'do przodu', tyl: 'do tyłu' };
/** Największa ze wszystkich ram: dla sił najmniejszych najmniejsza. W układzie ściskanie jest ujemne. */
const ZNAK: Record<SkrajnaSlupa, 1 | -1> = { Mmax: 1, Mmin: -1, Nmax: -1, Nmin: 1 };

function Slupy({ u, slupy, opis }: { u: Uklad; slupy: readonly ZestawienieSlupa[]; opis: Opis }) {
  const [osobno, ustawOsobno] = useState(false);
  const wersje = new Set(slupy.map((s) => s.strona));
  const wiersze = osobno ? slupy : [...new Set(slupy.map((s) => s.pret))].map((id): Omit<ZestawienieSlupa, 'strona'> => {
    const swoje = slupy.filter((s) => s.pret === id);
    const naj = (co: SkrajnaSlupa) => swoje.map((s) => s[co]).reduce((a, b) => (b && (!a || ZNAK[co] * (b.wartosc - a.wartosc) > 1e-9) ? b : a));
    return { pret: id, Mmax: naj('Mmax'), Mmin: naj('Mmin'), Nmax: naj('Nmax'), Nmin: naj('Nmin') };
  });
  return (
    <Tabela nazwa="Słupy" obok={wersje.size > 1 ? <Przycisk znak={Layers2} aria-pressed={osobno} onClick={() => ustawOsobno(!osobno)}>Każda rama osobno</Przycisk> : null}>
      <thead><tr><th scope="col">Słup</th>{osobno ? <th scope="col" className={css.lewa}>Rama</th> : null}{SKRAJNE.map((s) => <th key={s.co} scope="col">{s.nazwa}</th>)}</tr></thead>
      <tbody>
        {wiersze.map((w) => {
          const nazwa = nazwaPreta(u, pret(u, w.pret));
          const strona = 'strona' in w ? (w.strona as KombinacjaRamy['strona']) : null;
          const otworz = daSieOtworzycSlup(u, pret(u, w.pret));
          return (
            <tr key={`${w.pret}${strona ?? ''}`}>
              <th scope="row">{nazwa}</th>{strona ? <td className={css.rama}>{RAMA[strona]}</td> : null}
              {SKRAJNE.map(({ co, nazwa: naglowek, glowna }) => {
                const k = w[co];
                if (!k) return <td key={co}><span className={css.brak}>0</span></td>;
                const [N, M] = [-k.razem.N, k.razem.M];
                // Mimośród, po którym na zajęciach wybiera się zestaw. Tutaj tylko informuje, bo słup sprawdza wszystkie.
                const e = Math.abs(N) > 0.05 ? `, e ${zapis(Math.abs(M / N), 2)} m` : '';
                return <Komorka key={co} nazwa={`${nazwa}, ${naglowek}`} wartosc={glowna === 'M' ? liczba(M, 'moment') : liczba(N, 'sila')} pod={`${glowna === 'M' ? `N ${liczba(N, 'sila')}` : `M ${liczba(M, 'moment')}`}${e}`} k={k.kombinacja} opis={opis} onOtworz={otworz ? () => otworzSlupZKombinacja(u, w.pret, k.kombinacja) : null} />;
              })}
            </tr>
          );
        })}
      </tbody>
    </Tabela>
  );
}

// ---------------------------------------------------------------- stopy

const ZESTAW: Record<SkrajnaStopy, string> = { Nmax: 'N max', Nmin: 'N min', Mmax: 'M max', Mmin: 'M min', MBmax: 'M max z płaszczyzny', MBmin: 'M min z płaszczyzny' };
const MIARA: Record<SkrajnaStopy, (s: ZestawienieStopy['zestawy'][number]['sily']) => number> = { Nmax: (s) => s.V, Nmin: (s) => -s.V, Mmax: (s) => s.M.L, Mmin: (s) => -s.M.L, MBmax: (s) => s.M.B, MBmin: (s) => -s.M.B };

function Stopy({ u, stopy, opis }: { u: Uklad; stopy: readonly ZestawienieStopy[]; opis: Opis }) {
  const wezly = [...new Set(stopy.map((s) => s.wezel))];
  return (
    <Tabela nazwa="Stopy">
      <thead><tr><th scope="col">Stopa</th><th scope="col" className={css.lewa}>Zestaw</th><th scope="col">N, kN</th><th scope="col">M, kNm</th><th scope="col">H, kN</th><th scope="col"><span className="tylko-czytnik">Otwórz</span></th></tr></thead>
      <tbody>
        {wezly.flatMap((wezel) => {
          const wszystkie = stopy.filter((s) => s.wezel === wezel).flatMap((s) => s.zestawy);
          const zestawy = (Object.keys(ZESTAW) as SkrajnaStopy[]).flatMap((co) => { const swoje = wszystkie.filter((z) => z.co === co); return swoje.length === 0 ? [] : [swoje.reduce((a, b) => (MIARA[co](b.sily) > MIARA[co](a.sily) + 1e-9 ? b : a))]; });
          const mozna = slupStopy(u, { wezel }) !== null;
          return zestawy.map(({ co, sily, kombinacja }, i) => (
            <tr key={`${wezel}${co}`}>
              {i === 0 ? <th scope="rowgroup" rowSpan={zestawy.length}>Pod słupem {wezel}</th> : null}
              <td className={css.lewa}>{ZESTAW[co]}</td><td>{liczba(sily.V, 'sila')}</td><td>{liczba(co.startsWith('MB') ? sily.M.B : sily.M.L, 'moment')}</td><td>{liczba(co.startsWith('MB') ? sily.H.B : sily.H.L, 'sila')}</td>
              <td><Dymek tresc={opis(kombinacja)}><button type="button" className={css.otworz} {...zapal(kombinacja)} disabled={!mozna} aria-label={`Otwórz stopę pod słupem ${wezel}, ${ZESTAW[co]}. ${opis(kombinacja)}`} onClick={() => { ustaw({ zTabeli: null }); otworzStopeRamy(wezel, sily); }}><ArrowRight size={16} strokeWidth={KRESKA} aria-hidden /></button></Dymek></td>
            </tr>
          ));
        })}
      </tbody>
    </Tabela>
  );
}
