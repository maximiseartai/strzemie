import { decydujacy, naGranicyBezZapasu } from '@strzemie/silnik';
import { ciagiPretow, maBeton, parametryWRamie, type Uklad } from '@strzemie/uklady';
import { OPCJE_EKSPOZYCJI } from '../../dane/opisy.ts';
import { wykorzystanie } from '../../format.ts';
import notka from '../../notka/notka.module.css';
import { Kawalki } from '../../notka/Strony.tsx';
import { TekstNaKartce } from '../../notka/TekstNaKartce.tsx';
import type { WierszListy } from '../kartka.ts';
import { MODELE_MATERIALOW, opisBetonu, opisStali } from '../materialy.ts';
import { Lista } from '../pozycja.tsx';
import { coDecyduje } from '../tresc.ts';
import { jestWlasny, opisMaterialu } from '@strzemie/edycja/material';
import { RysunekRamy } from './Rysunek.tsx';
import { materialyStopy } from './samodzielny.tsx';
import { NR_RAMY, type OpisRamy, type PozycjaRamy } from './tresc.ts';

const RYSUNEK_NAJWYZEJ_PX = 380;

function nazwyPretow({ u, pozycje }: OpisRamy): Map<string, string> {
  const nrPreta = new Map(pozycje.flatMap(({ nr, element }) => (element.rodzaj === 'stopa' ? [] : element.prety.map((id) => [id, nr] as const))));

  return new Map([...new Set(ciagiPretow(u).values())].map((ciag) => {
    const srodkowy = ciag[Math.floor(ciag.length / 2)]!;
    const nr = nrPreta.get(srodkowy);

    return [srodkowy, nr === undefined ? ciag.join(' ') : `${ciag.join(' ')}, poz. ${nr}`];
  }));
}

const wytezenie = ({ sprawdzenia }: PozycjaRamy): string => {
  const s = decydujacy(sprawdzenia);

  return s ? wykorzystanie(s.wytezenie) : '–';
};

function TabelaPozycji({ nazwa, pozycje, samodzielny }: OpisRamy) {
  return (
    <table className={notka.tabela}>
      <thead><tr><th scope="col">Poz.</th><th scope="col" className={notka.doLewej}>Element</th><th scope="col">Wymiary</th><th scope="col">Wykorzystanie</th><th scope="col" className={notka.doLewej}>Decyduje</th></tr></thead>
      <tbody>
        {samodzielny ? null : <tr><td>{NR_RAMY}</td><th scope="row" className={notka.doLewej}>{nazwa}</th><td>–</td><td>–</td><td className={notka.doLewej}>daje siły pozostałym</td></tr>}
        {pozycje.map((p) => (
          <tr key={p.nr} data-status={p.zle ? 'przekroczone' : undefined}>
            <td>{p.nr}</td><th scope="row" className={notka.doLewej}>{p.nazwa}</th><td>{p.wymiary}</td><td><b>{wytezenie(p)}</b></td><td className={`${notka.doLewej} ${notka.lamany}`}>{coDecyduje(p.sprawdzenia, naGranicyBezZapasu(p.sprawdzenia))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const ZAOKRAGLENIA: WierszListy = ['Zaokrąglenia', 'dopiero w zapisie, więc iloczyn liczb z kartki może się różnić na ostatnim miejscu'];

const jedyne = (co: readonly string[]): string => [...new Set(co)].join(', ');

function pretyZMaterialu(u: Uklad, id: string): string {
  const prety = u.prety.filter((p) => p.material === id).map((p) => p.id);

  return prety.length === u.prety.length ? 'wszystkie pręty' : `${prety.length === 1 ? 'pręt' : 'pręty'} ${prety.join(', ')}`;
}

function materialy({ u, pozycje, samodzielny }: OpisRamy): WierszListy[] {
  const [pierwszy] = pozycje;

  if (samodzielny && pierwszy?.element.rodzaj === 'stopa') return [...materialyStopy(pierwszy.element), ZAOKRAGLENIA];
  const parametry = parametryWRamie(u);

  const elementy = pozycje.flatMap(({ element }) => (element.rodzaj === 'belka' || element.rodzaj === 'slup' ? [element] : []));
  const stale = [...new Set(elementy.map((e) => e.stalPodluzna))];
  const konstrukcyjna = [...new Set(pozycje.flatMap(({ element }) => (element.rodzaj === 'belkaStalowa' ? [element.gatunek] : [])))];
  const ekspozycje = jedyne(elementy.map((e) => `${e.srodowisko.ekspozycja}, ${OPCJE_EKSPOZYCJI.find((q) => q.wartosc === e.srodowisko.ekspozycja)!.opis}`));

  const wlasne = u.materialy.filter(jestWlasny).map((m): WierszListy => ['Własny materiał', <TekstNaKartce key={m.id}>{`${opisMaterialu(m)}, ${pretyZMaterialu(u, m.id)}`}</TekstNaKartce>]);
  const zwykle = u.materialy.filter((m) => !jestWlasny(m)).map((m): string => (m.rodzaj === 'beton' ? opisBetonu(m.beton, parametry) : opisMaterialu(m)));

  return [
    ...(zwykle.length > 0 ? [['Materiał', <TekstNaKartce key="m">{jedyne(zwykle)}</TekstNaKartce>] as const] : []),
    ...wlasne,
    ...stale.map((s): WierszListy => ['Stal', <TekstNaKartce key="s">{opisStali(s, parametry)}</TekstNaKartce>]),
    ...konstrukcyjna.map((s): WierszListy => ['Stal konstrukcyjna', <TekstNaKartce key={s}>{s}</TekstNaKartce>]),
    ...(maBeton(u) ? [MODELE_MATERIALOW] : []),
    ...(ekspozycje ? [['Środowisko', ekspozycje] as const] : []),
    ...(samodzielny ? [] : [['Statyka', `sprężysta, pierwszego rzędu, w osiach prętów${maBeton(u) ? ', bez rys w betonie' : ''}`] as const]),
    ZAOKRAGLENIA,
  ];
}

export function ZalozeniaRamy({ o, szerokosc }: { o: OpisRamy; szerokosc: number }) {
  return (
    <Kawalki>
      {o.u.prety.length > 0 && !o.samodzielny ? <RysunekRamy u={o.u} warstwa={{ co: 'plan', nazwyPretow: nazwyPretow(o) }} szer={szerokosc} najwyzej={RYSUNEK_NAJWYZEJ_PX} opis={`Schemat ramy: ${o.u.nazwa}`} /> : null}
      {o.pozycje.length > 0 ? <TabelaPozycji {...o} /> : null}
      <Lista wiersze={materialy(o)} />
    </Kawalki>
  );
}
