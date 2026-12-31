import type { ReactNode } from 'react';
import type { KombinacjaRamy, KomorkaRygla, Uklad, ZestawienieRygla } from '@strzemie/uklady';
import { liczba } from '../../format.ts';
import notka from '../../notka/notka.module.css';
import { TabelaNaKartki, type TrescTabeli } from '../../notka/TabelaNaKartki.tsx';
import { nazwaPreta, nazwaRygla, pret } from '@strzemie/edycja/uklad';
import { najgorszeSlupy, najgorszeStopy, najwiekszyMomentRygla, SKRAJNE_SLUPA, ZESTAW_STOPY, zPlaszczyzny, type NajgorszySlup, type Zestawienia, type ZestawStopy } from '../../uklad/zestawienia.ts';
import css from './rama.module.css';
import type { SpisKombinacji } from './spis.ts';

export const modul = (v: number, w: 'moment' | 'sila'): string => liczba(Math.abs(v), w);

const sila = (N: number): string => (Math.abs(N) < 0.05 ? '' : N > 0 ? 'rozciąga' : 'ściska');

export const naKartki = (t: TrescTabeli): ReactNode[] => [<TabelaNaKartki key={t.nazwa} {...t} />];

function Komorka({ tekst, pod, k, spis }: { tekst: string; pod?: string; k: KombinacjaRamy; spis: SpisKombinacji }) {
  return <td>{tekst}<small>{pod ? `${pod}, ${spis.symbol(k)}` : spis.symbol(k)}</small></td>;
}

function Moment({ k, lico, spis }: { k: KomorkaRygla; lico: KomorkaRygla | null; spis: SpisKombinacji }) {
  return <Komorka tekst={modul(k.wartosc, 'moment')} {...(lico ? { pod: `w licu ${modul(Math.min(lico.wartosc, 0), 'moment')}` } : undefined)} k={k.kombinacja} spis={spis} />;
}

function WierszRygla({ u, w, spis }: { u: Uklad; w: ZestawienieRygla; spis: SpisKombinacji }) {
  const naj = najwiekszyMomentRygla(w);

  return (
    <tr>
      <th scope="row">{nazwaRygla(u, pret(u, w.pret))}</th>
      <Moment k={w.ML} lico={w.MLlico} spis={spis} /><Moment k={w.Mmax} lico={null} spis={spis} /><Moment k={w.MP} lico={w.MPlico} spis={spis} />
      <Komorka tekst={modul(w.VL.wartosc, 'sila')} k={w.VL.kombinacja} spis={spis} /><Komorka tekst={modul(w.VP.wartosc, 'sila')} k={w.VP.kombinacja} spis={spis} />
      <Komorka tekst={modul(naj.razem.N, 'sila')} pod={sila(naj.razem.N)} k={naj.kombinacja} spis={spis} />
    </tr>
  );
}

function WierszSlupa({ u, w, spis }: { u: Uklad; w: NajgorszySlup; spis: SpisKombinacji }) {
  return (
    <tr>
      <th scope="row">{nazwaPreta(u, pret(u, w.pret))}</th>
      {SKRAJNE_SLUPA.map(({ co, glowna }) => {
        const k = w[co];

        if (!k) return <td key={co}>0</td>;
        const [N, M] = [liczba(-k.razem.N, 'sila'), liczba(k.razem.M, 'moment')];

        return <Komorka key={co} tekst={glowna === 'M' ? M : N} pod={glowna === 'M' ? `N ${N}` : `M ${M}`} k={k.kombinacja} spis={spis} />;
      })}
    </tr>
  );
}

function WierszStopy({ wezel, z, spis }: { wezel: string | null; z: ZestawStopy; spis: SpisKombinacji }) {
  const os = zPlaszczyzny(z);

  return (
    <tr>
      <th scope="row">{wezel === null ? '' : `Pod słupem ${wezel}`}</th><td className={notka.doLewej}>{ZESTAW_STOPY[z.co]}</td>
      <td>{liczba(z.sily.V, 'sila')}</td><td>{liczba(z.sily.M[os], 'moment')}</td><td>{liczba(z.sily.H[os], 'sila')}</td><td>{spis.symbol(z.kombinacja)}</td>
    </tr>
  );
}

export function kombinacjeZestawien({ rygle, slupy, stopy }: Omit<Zestawienia, 'r'>): KombinacjaRamy[] {
  return [
    ...rygle.flatMap((w) => [w.ML, w.Mmax, w.MP, w.VL, w.VP].map((k) => k.kombinacja)),
    ...najgorszeSlupy(slupy).flatMap((w) => SKRAJNE_SLUPA.flatMap(({ co }) => w[co]?.kombinacja ?? [])),
    ...najgorszeStopy(stopy).flatMap((s) => s.zestawy.map((z) => z.kombinacja)),
  ];
}

export function tabeleZestawien(u: Uklad, { rygle, slupy, stopy }: Omit<Zestawienia, 'r'>, spis: SpisKombinacji, stan: string): ReactNode[] {
  return [
    ...naKartki({
      nazwa: `Rygle, siły ${stan}`,
      naglowek: <tr><th scope="col">Rygiel</th><th scope="col">M lewy, kNm</th><th scope="col">M w przęśle, kNm</th><th scope="col">M prawy, kNm</th><th scope="col">V lewa, kN</th><th scope="col">V prawa, kN</th><th scope="col">N, kN</th></tr>,
      wiersze: rygle.map((w) => <WierszRygla key={w.pret} u={u} w={w} spis={spis} />),
    }),
    ...naKartki({
      nazwa: `Słupy, siły ${stan}`,
      naglowek: <tr><th scope="col">Słup</th>{SKRAJNE_SLUPA.map((s) => <th key={s.co} scope="col">{s.nazwa}</th>)}</tr>,
      wiersze: najgorszeSlupy(slupy).map((w) => <WierszSlupa key={w.pret} u={u} w={w} spis={spis} />),
    }),
    ...naKartki({
      nazwa: `Siły na stopy ${stan}`,
      naglowek: <tr><th scope="col">Stopa</th><th scope="col" className={notka.doLewej}>Zestaw</th><th scope="col">N, kN</th><th scope="col">M, kNm</th><th scope="col">H, kN</th><th scope="col">Kombinacja</th></tr>,
      wiersze: najgorszeStopy(stopy).flatMap(({ wezel, zestawy }) => zestawy.map((z, i) => <WierszStopy key={`${wezel} ${z.co}`} wezel={i === 0 ? wezel : null} z={z} spis={spis} />)),
    }),
  ];
}

export const listaKombinacji = ({ wpisy }: SpisKombinacji): ReactNode[] => naKartki({
  nazwa: 'Kombinacje z tabel', klasa: css.kombinacje, naglowek: null,
  wiersze: wpisy.map(({ symbol, opis }) => <tr key={symbol}><th scope="row">{symbol}</th><td>{opis}</td></tr>),
});
