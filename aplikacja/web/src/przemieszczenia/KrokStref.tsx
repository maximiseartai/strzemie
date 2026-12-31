import { useMemo } from 'react';
import { strefyPlastyczne, tex4, wPunkcie, type Rozklad, type StrefaPlastyczna, type ZadanieGraniczne } from '@strzemie/metody';
import { momentPrzekroju, przekrojKlockow, rdzenieOdPlastycznego, uplastycznienie, type BrakUplastycznienia, type PrzekrojKlockow, type PrzekrojZKlockow, type RdzenPrzyMomencie, type Uplastycznienie } from '@strzemie/silnik';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import type { KrokMetody } from './Krok.tsx';
import { W4 } from './liczby.ts';
import { lamana } from './rysunek/index.ts';
import { Tabela } from './Skladniki.tsx';
import tabele from '../przekroj/przekroj.module.css';
import css from './przemieszczenia.module.css';

export type PrzekrojBelki = Pick<PrzekrojZKlockow, 'klocki' | 'material'>;

export interface PoliczonyPrzekroj {
  p: PrzekrojKlockow;
  u: Uplastycznienie;
  M0: number;
  Mel: number;
}

const POWODY: Record<BrakUplastycznienia | 'pusty', string> = {
  pusty: 'jest pusty',
  zachodza: 'ma klocki, które na siebie zachodzą',
  ukosnie: 'nie ma osi symetrii, więc zgina się na ukos',
};

export type PrzekrojAlboPowod = { ok: true; policzony: PoliczonyPrzekroj } | { ok: false; powod: string };

export function policzPrzekroj({ klocki, material: { f } }: PrzekrojBelki): PrzekrojAlboPowod {
  const p = przekrojKlockow(klocki);

  if (!p) return { ok: false, powod: POWODY.pusty };
  const w = uplastycznienie(p);

  return w.ok ? { ok: true, policzony: { p, u: w.wynik, M0: momentPrzekroju(w.wynik.WplCm3, f), Mel: momentPrzekroju(w.wynik.WelCm3, f) } } : { ok: false, powod: POWODY[w.powod] };
}

const RDZENI = 40;

const PROBEK = 40;

const rowno = (od: number, dokad: number): number[] => Array.from({ length: PROBEK + 1 }, (_, i) => od + ((dokad - od) * i) / PROBEK);

const PRAWIE_CALY = 1 - 1e-6;

const [NA_POCZATEK, WYS_PASA, NAD_PASEM, POD_PASEM, BRZEG] = [700, 56, 4, 26, 2];

interface Granice {
  odMm: number;
  doMm: number;
}

function rdzenPrzy(rdzenie: readonly RdzenPrzyMomencie[], { dolMm, goraMm }: Uplastycznienie, udzial: number): Granice {
  const i = rdzenie.findIndex((r) => r.udzialM0 <= udzial);
  const [a, b] = [rdzenie[i - 1], rdzenie[i]];

  if (!b) return { odMm: dolMm, doMm: goraMm };

  if (!a) return b;
  const t = (a.udzialM0 - udzial) / (a.udzialM0 - b.udzialM0);

  return { odMm: a.odMm + t * (b.odMm - a.odMm), doMm: a.doMm + t * (b.doMm - a.doMm) };
}

interface PropsStref {
  z: ZadanieGraniczne;
  rozklad: Rozklad;
  przekroj: PoliczonyPrzekroj;
}

function Strefy({ z, rozklad, przekroj: { p, u, M0, Mel } }: PropsStref) {
  const strefy = useMemo(() => strefyPlastyczne(z, rozklad, Mel / M0), [z, rozklad, Mel, M0]);
  const rdzenie = useMemo(() => rdzenieOdPlastycznego(p, u, RDZENI), [p, u]);
  const prety = z.wynik.model.prety.flatMap(({ nr, L, dane: { id } }) => (strefy.some((s) => s.pret === nr) ? [{ id, nr, L }] : []));
  const najdluzszy = Math.max(...prety.map((q) => q.L));
  const nazwa = new Map(prety.map(({ nr, id }) => [nr, id]));
  const w = (nr: number, x: number): Granice => rdzenPrzy(rdzenie, u, Math.abs(wPunkcie(rozklad.rachunek, nr, 'M', x)) / M0);

  const zostajeCm = ({ szczyt: { MkNm } }: StrefaPlastyczna): number => {
    const g = rdzenPrzy(rdzenie, u, MkNm > M0 * PRAWIE_CALY ? 1 : MkNm / M0);

    return (g.doMm - g.odMm) / 10;
  };

  return (
    <>
      <p>Tam, gdzie moment przekracza M<sub>el</sub>, część wysokości już płynie. Reszta belki jest sprężysta w całym przekroju.</p>
      <Wzor tex={`M_{el} = \\frac{M_0}{k} = \\frac{${tex4(M0)}}{${tex4(M0 / Mel)}} = ${tex4(Mel)}\\;\\text{kNm}`} />
      <Tabela nazwa="Strefy plastyczne wzdłuż prętów">
        <thead><tr><th scope="col">Pręt</th><th scope="col">Od, m</th><th scope="col">Do, m</th><th scope="col">Długość, m</th><th scope="col">Najmniej sprężystego, cm</th></tr></thead>
        <tbody>{strefy.map((s) => <tr key={`${s.pret} ${s.od}`}><th scope="row">{nazwa.get(s.pret)}</th><td>{W4(s.od)}</td><td>{W4(s.do)}</td><td><b>{W4(s.do - s.od)}</b></td><td>{W4(zostajeCm(s))}</td></tr>)}</tbody>
      </Tabela>
      {prety.map(({ id, nr, L }) => <PasPreta key={id} id={id} strefy={strefy.filter((s) => s.pret === nr)} L={L} najdluzszy={najdluzszy} u={u} granice={(x) => w(nr, x)} />)}
      <p>Kolor to materiał, który płynie: ściskany albo rozciągany. Wysokość przekroju jest na rysunku powiększona.</p>
    </>
  );
}

interface PropsPasa {
  id: string;
  strefy: readonly StrefaPlastyczna[];
  L: number;
  najdluzszy: number;
  u: Uplastycznienie;
  granice: (x: number) => Granice;
}

function PasPreta({ id, strefy, L, najdluzszy, u: { dolMm, goraMm }, granice }: PropsPasa) {
  const [ramka, calosc] = useSzerokosc(NA_POCZATEK);
  const szer = ((calosc - 2 * BRZEG) * L) / najdluzszy;
  const px = (x: number): number => BRZEG + (szer * x) / L;
  const py = (mm: number): number => NAD_PASEM + (WYS_PASA * (goraMm - mm)) / (goraMm - dolMm);

  return (
    <figure ref={ramka} className={css.pasStref}>
      <figcaption>Pręt {id} z boku, {W4(L)} m</figcaption>
      <svg width={calosc} height={NAD_PASEM + WYS_PASA + POD_PASEM} role="img" aria-label={`Strefy plastyczne: ${strefy.map((s) => `od ${W4(s.od)} do ${W4(s.do)} m`).join(', ')}`}>
        {strefy.map((s) => {
          const xs = [...rowno(s.od, s.szczyt.x), ...rowno(s.szczyt.x, s.do)];
          const [gora, dol] = [xs.map((x) => [px(x), py(granice(x).doMm)] as const), xs.map((x) => [px(x), py(granice(x).odMm)] as const)];
          const [klasaGory, klasaDolu] = s.rozciaga === 'dol' ? [tabele.strefaSciskana, tabele.strefaRozciagana] : [tabele.strefaRozciagana, tabele.strefaSciskana];

          return (
            <g key={s.od}>
              <path className={klasaGory} d={`${lamana([[px(s.od), py(goraMm)], ...gora, [px(s.do), py(goraMm)]])}Z`} />
              <path className={klasaDolu} d={`${lamana([[px(s.od), py(dolMm)], ...dol, [px(s.do), py(dolMm)]])}Z`} />
              <text className={css.kat} x={px((s.od + s.do) / 2)} y={NAD_PASEM + WYS_PASA + 18} textAnchor={s.od < 1e-6 ? 'start' : s.do > L - 1e-6 ? 'end' : 'middle'}>{W4(s.do - s.od)} m</text>
            </g>
          );
        })}
        <rect className={tabele.obrys} x={BRZEG} y={NAD_PASEM} width={szer} height={WYS_PASA} />
      </svg>
    </figure>
  );
}

export function krokStref(z: ZadanieGraniczne, rozklad: Rozklad | null, zamkniete: boolean, przekroj: PoliczonyPrzekroj | null): KrokMetody {
  const gotowe = rozklad && zamkniete && przekroj;

  return {
    id: 'strefySprezyste', tytul: 'Zasięg strefy sprężystej', czeka: gotowe ? undefined : przekroj ? 'najpierw najmniejszy mechanizm' : 'najpierw M₀ z „Dowolnego przekroju”',
    wynik: gotowe ? `M_{el} = ${tex4(przekroj.Mel)}\\;\\text{kNm}` : undefined, pytanie: gotowe ? { co: 'M_{el}', wartosc: przekroj.Mel, jednostka: 'kNm' } : undefined,
    tresc: gotowe ? <Strefy z={z} rozklad={rozklad} przekroj={przekroj} /> : null,
  };
}
