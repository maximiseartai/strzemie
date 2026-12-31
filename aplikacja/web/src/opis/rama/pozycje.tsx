import type { ReactNode } from 'react';
import { ramaWKombinacjach, zestawZKombinacji, type ElementSlup, type ElementStopa, type KombinacjaRamy, type KomorkaRygla, type SlupUkladu, type StopaUkladu, type Uklad } from '@strzemie/uklady';
import { odmiana } from '../../dane/opisy.ts';
import { liczba, wykorzystanie, zapis, zJednostka } from '../../format.ts';
import notka from '../../notka/notka.module.css';
import { Kawalki } from '../../notka/Strony.tsx';
import { TabelaNaKartki } from '../../notka/TabelaNaKartki.tsx';
import { slupNaWezle } from '../../stopa/slup-nad-stopa.ts';
import { dlugoscCiagu, pret } from '@strzemie/edycja/uklad';
import { najgorszeSlupy, najgorszeStopy, najwiekszyMomentRygla, SKRAJNE_SLUPA, ZESTAW_STOPY, zPlaszczyzny } from '../../uklad/zestawienia.ts';
import type { MiejsceZSilami, PozycjaKartki, WierszListy } from '../kartka.ts';
import { zdanieZPretamiWStopie } from '../tresc.ts';
import { ObciazeniaPreta } from './obciazenia.tsx';
import { geometriaSamegoSlupa, PodaneSilySlupa, PodaneSilyStopy } from './samodzielny.tsx';
import { kombinacjaSlowami } from './spis.ts';
import { modul, naKartki } from './Tabele.tsx';
import type { OpisRamy, PozycjaRamy } from './tresc.ts';

type Kombinacja = (k: KombinacjaRamy) => string;

interface SilaRygla {
  readonly nazwa: string;
  readonly wartosc: string;
  readonly k: KomorkaRygla;
}

const moment = (nazwa: string, k: KomorkaRygla | null): SilaRygla[] => (k ? [{ nazwa, wartosc: `${modul(k.wartosc, 'moment')}\u202fkNm`, k }] : []);

const poprzeczna = (nazwa: string, k: KomorkaRygla): SilaRygla => ({ nazwa, wartosc: `${modul(k.wartosc, 'sila')}\u202fkN`, k });

function silyRygla({ u, zestawienia: z }: OpisRamy, idPreta: string): ReactNode[] {
  const w = z?.rygle.find((q) => q.prety.includes(idPreta));

  if (!z || !w) return [];
  const naj = najwiekszyMomentRygla(w);

  const wiersze: SilaRygla[] = [
    ...moment('M nad lewym końcem, w osi słupa', w.ML), ...moment('M nad lewym końcem, w licu słupa', w.MLlico), ...moment('M w przęśle', w.Mmax), ...moment('M nad prawym końcem, w osi słupa', w.MP), ...moment('M nad prawym końcem, w licu słupa', w.MPlico),
    poprzeczna('V z lewej', w.VL), poprzeczna('V z prawej', w.VP), { nazwa: `N razem z największym momentem${Math.abs(naj.razem.N) < 0.05 ? '' : naj.razem.N > 0 ? ', rozciąga' : ', ściska'}`, wartosc: `${modul(naj.razem.N, 'sila')}\u202fkN`, k: naj },
  ];

  return naKartki({
    nazwa: 'Siły z poz. 1, obliczeniowe',
    naglowek: <tr><th scope="col">Siła</th><th scope="col">Wartość</th><th scope="col" className={notka.doLewej}>Kombinacja</th></tr>,
    wiersze: wiersze.map((q) => <tr key={q.nazwa}><th scope="row">{q.nazwa}</th><td>{q.wartosc}</td><td className={`${notka.doLewej} ${notka.lamany}`}>{kombinacjaSlowami(u, z.r, q.k.kombinacja)}</td></tr>),
  });
}

const nadPodpora = (wezel: string, k: KomorkaRygla, od: number, dokad: number): MiejsceZSilami => ({ nazwa: `Podpora ${wezel}`, rodzaj: 'podpora', strona: 'gora', od, do: dokad, sily: { MEd: -k.wartosc, NEd: k.razem.N } });

function zbrojenieRygla({ u, zestawienia: z }: OpisRamy, idPreta: string): Pick<PozycjaKartki, 'doZbrojenia'> {
  const w = z?.rygle.find((q) => q.prety.includes(idPreta));

  if (!w) return {};
  const L = dlugoscCiagu(u, w.prety);
  const [lewy, prawy] = [pret(u, w.prety[0]!).od, pret(u, w.prety.at(-1)!).do];
  const [zLewej, zPrawej] = [w.MLlico ?? w.ML, w.MPlico ?? w.MP];

  return { doZbrojenia: [nadPodpora(lewy, zLewej, 0, L / 2), { nazwa: 'Przęsło', rodzaj: 'przeslo', strona: 'dol', od: 0, do: L, sily: { MEd: w.Mmax.wartosc, NEd: w.Mmax.razem.N } }, nadPodpora(prawy, zPrawej, L / 2, L)] };
}

function wKombinacjach(u: Uklad, e: ElementSlup | ElementStopa): Kombinacja {
  const r = ramaWKombinacjach(u, e.parametry);

  return (k) => (r.ok ? kombinacjaSlowami(u, r, k) : '');
}

function numeryWSkrocie({ zestawienia: z }: OpisRamy, e: ElementSlup, s: SlupUkladu): Set<number> {
  const swoj = z && najgorszeSlupy(z.slupy).find((q) => q.pret === e.prety[0]);
  const skrajne = swoj ? SKRAJNE_SLUPA.flatMap(({ co }) => (swoj[co] ? [zestawZKombinacji(s, swoj[co].kombinacja)] : [])) : s.dane.zestawy.map((_, i) => i);

  return new Set([...skrajne.filter((nr) => nr !== null), s.wynik.miarodajny]);
}

function zestawySlupa(o: OpisRamy, e: ElementSlup, s: SlupUkladu, pelne: boolean): ReactNode[] {
  const { u, samodzielny } = o;
  const { dane, wynik, mnozniki, strony } = s;
  const kombinacja: Kombinacja = samodzielny ? () => '' : wKombinacjach(u, e);
  const zeZnakiem = (M: number): string => liczba(samodzielny ? -M : M, 'moment');
  const [dol, gora] = samodzielny ? ['na dole', 'u góry'] : [`przy ${pret(u, e.prety[0]!).od}`, `przy ${pret(u, e.prety.at(-1)!).do}`];
  const wBok = dane.zestawy.some(({ bok }) => Math.max(Math.abs(bok.poczatek), Math.abs(bok.koniec)) > 0.05);
  const widoczne = pelne ? null : numeryWSkrocie(o, e, s);

  return naKartki({
    nazwa: samodzielny ? 'Siły w słupie w każdym zestawie, obliczeniowe' : 'Zestawy sił z poz. 1, obliczeniowe',
    dopisek: widoczne && widoczne.size < dane.zestawy.length ? `Słup sprawdza ${dane.zestawy.length} zestawów. Tu są skrajne i ten, który decyduje, a w pełnych krokach wszystkie.` : `Słup sprawdza wszystkie te zestawy, razem ${dane.zestawy.length}.`,
    naglowek: <tr><th scope="col">Zestaw</th><th scope="col">N, kN</th><th scope="col">M {dol}, kNm</th><th scope="col">M {gora}, kNm</th>{wBok ? <><th scope="col">M<sub>z</sub> {dol}</th><th scope="col">M<sub>z</sub> {gora}</th></> : null}<th scope="col">V, kN</th><th scope="col">Wykorzystanie</th></tr>,
    wiersze: dane.zestawy.flatMap((z, i) => (widoczne && !widoczne.has(i) ? [] : [
      <tr key={z.id}>
        <th scope="row">{i === wynik.miarodajny ? <b>{z.nazwa}, decyduje</b> : z.nazwa}<small>{kombinacja({ mnozniki: mnozniki[i]!, strona: strony[i]! })}</small></th>
        <td>{liczba(z.N, 'sila')}</td><td>{zeZnakiem(z.pion.poczatek)}</td><td>{zeZnakiem(z.pion.koniec)}</td>
        {wBok ? <><td>{zeZnakiem(z.bok.poczatek)}</td><td>{zeZnakiem(z.bok.koniec)}</td></> : null}
        <td>{liczba(z.V?.pion ?? NaN, 'sila')}</td><td><b>{wykorzystanie(wynik.zestawy[i]!.wytezenie)}</b></td>
      </tr>,
    ])),
  });
}

function silyStopy({ u, zestawienia: z }: OpisRamy, e: ElementStopa): ReactNode[] {
  const swoje = z ? najgorszeStopy(z.stopy).find((s) => s.wezel === e.wezel) : undefined;

  if (!z || !swoje) return [];

  return naKartki({
    nazwa: 'Siły z poz. 1, obliczeniowe, na wierzchu stopy',
    naglowek: <tr><th scope="col">Zestaw</th><th scope="col">N, kN</th><th scope="col">M, kNm</th><th scope="col">H, kN</th></tr>,
    wiersze: swoje.zestawy.map((q) => (
      <tr key={q.co}><th scope="row">{ZESTAW_STOPY[q.co]}<small>{kombinacjaSlowami(u, z.r, q.kombinacja)}</small></th><td>{liczba(q.sily.V, 'sila')}</td><td>{liczba(q.sily.M[zPlaszczyzny(q)], 'moment')}</td><td>{liczba(q.sily.H[zPlaszczyzny(q)], 'sila')}</td></tr>
    )),
  });
}

const Z_RAMY = 'kombinacja z ramy';

type PoliczonaStopa = Extract<StopaUkladu, { ok: true }>;

function zebranieStopy({ element, dane, wynik: { kombinacje, ciezar } }: PoliczonaStopa): ReactNode {
  const naj = kombinacje.reduce((a, b) => (b.obliczeniowe.efektywne.V > a.obliczeniowe.efektywne.V ? b : a));
  const g = naj.gammaCiezaru;
  const wlasne = [{ nazwa: 'Ciężar stopy', sila: ciezar.beton }, { nazwa: 'Słup między stopą a posadzką', sila: ciezar.slup }, { nazwa: 'Grunt nad stopą', sila: ciezar.zasypka }, { nazwa: 'Naziom', sila: ciezar.naziom }].filter((q) => q.sila > 0);

  return (
    <TabelaNaKartki
      key="zebranie"
      nazwa="W spodzie stopy, przy największej sile"
      naglowek={<tr><th scope="col">Obciążenie</th><th scope="col">Charakterystyczne, kN</th><th scope="col">γ</th><th scope="col">Obliczeniowe, kN</th></tr>}
      wiersze={[
        <tr key="slup"><th scope="row">Siła ze słupa<small>{element.sily[naj.zestaw]!.nazwa}</small></th><td>–</td><td>–</td><td>{liczba(naj.obliczeniowe.slup.V, 'sila')}</td></tr>,
        ...wlasne.map((q) => <tr key={q.nazwa}><th scope="row">{q.nazwa}</th><td>{liczba(q.sila, 'sila')}</td><td>{zapis(g, 2)}</td><td>{liczba(q.sila * g, 'sila')}</td></tr>),
        ...(ciezar.wypor > 0 ? [<tr key="wypor"><th scope="row">Wypór wody</th><td>{liczba(-ciezar.wypor, 'sila')}</td><td>–</td><td>{liczba(naj.obliczeniowe.efektywne.V - naj.obliczeniowe.calkowite.V, 'sila')}</td></tr>] : []),
        <tr key="razem"><th scope="row"><b>Razem</b></th><td /><td /><td><b>{liczba(naj.obliczeniowe.efektywne.V, 'sila')}</b></td></tr>,
      ]}
      dopisek={`Stopa ma ${zJednostka(dane.stopa.glebokosc, 'polozenie')} do spodu, licząc od terenu. Sprawdza ${kombinacje.length} ${odmiana(kombinacje.length, 'układ', 'układy', 'układów')} sił${kombinacje.length > 1 ? ', a nie tylko ten' : ''}.`}
    />
  );
}

function wszystkieUklady({ element, wynik }: PoliczonaStopa): ReactNode[] {
  const rozne = new Map<string, string>();

  for (const k of wynik.kombinacje) {
    const { V, M } = k.obliczeniowe.efektywne;
    const liczby = [liczba(V, 'sila'), liczba(M.L, 'moment'), liczba(M.B, 'moment')].join(';');

    if (!rozne.has(liczby)) rozne.set(liczby, k.nazwa === Z_RAMY ? element.sily[k.zestaw]!.nazwa : `${element.sily[k.zestaw]!.nazwa}, ${k.nazwa}`);
  }

  return naKartki({
    nazwa: 'Wszystkie układy w spodzie stopy, obliczeniowe',
    naglowek: <tr><th scope="col">Zestaw</th><th scope="col">N, kN</th><th scope="col">M wzdłuż L, kNm</th><th scope="col">M wzdłuż B, kNm</th></tr>,
    wiersze: [...rozne].map(([liczby, nazwa]) => <tr key={liczby}><th scope="row">{nazwa}</th>{liczby.split(';').map((v, i) => <td key={i}>{v}</td>)}</tr>),
  });
}

const geometriaSlupa = (u: Uklad, e: ElementSlup): WierszListy[] => [
  ['Wysokość', zJednostka(dlugoscCiagu(u, e.prety), 'polozenie')], ['Między węzłami', `${pret(u, e.prety[0]!).od} i ${pret(u, e.prety.at(-1)!).do}`],
];

function geometriaStopy({ stopa: { stopnie, rodzaj } }: ElementStopa, samodzielny: boolean): WierszListy[] {
  const { L, B } = stopnie[0]!;
  const podstawa: WierszListy = rodzaj === 'lawa' ? ['Szerokość', `${zapis(B, 2)}\u202fm, liczona na metr długości`] : ['Podstawa', `${zapis(B, 2)} × ${zapis(L, 2)}\u202fm, B × L${samodzielny ? '' : ', L leży wzdłuż ramy'}`];

  return [podstawa, ['Wysokość', zJednostka(stopnie.reduce((h, s) => h + s.h, 0), 'polozenie')]];
}

const NIC = <Kawalki><p>Bez wyniku.</p></Kawalki>;

type TrescElementu = Pick<PozycjaKartki, 'geometria' | 'obciazenia' | 'silyPrzedWykresami' | 'doZbrojenia' | 'slupNaStopie'>;

function tresc(o: OpisRamy, { element: e, rachunek: r }: PozycjaRamy, pelne: boolean): TrescElementu {
  const { u, bezSchematow: w, samodzielny } = o;

  if (e.rodzaj === 'stopa') {
    const s = r.rodzaj === 'stopa' && r.wynik?.ok ? r.wynik : null;

    return {
      geometria: geometriaStopy(e, samodzielny),
      obciazenia: s ? <Kawalki>{[...(samodzielny ? [<PodaneSilyStopy key="podane" s={s} />] : []), zebranieStopy(s)]}</Kawalki> : NIC,
      silyPrzedWykresami: [...silyStopy(o, e), ...(s && (pelne || samodzielny) ? wszystkieUklady(s) : [])],
      slupNaStopie: samodzielny ? null : slupNaWezle(u, e.wezel),
    };
  }

  const obciazenia = w ? <ObciazeniaPreta u={u} w={w} idPreta={e.prety[0]!} /> : NIC;

  if (e.rodzaj === 'belkaStalowa') return { geometria: [], obciazenia, silyPrzedWykresami: [] };

  if (e.rodzaj === 'belka') return { geometria: [['Między węzłami', `${pret(u, e.prety[0]!).od} i ${pret(u, e.prety.at(-1)!).do}`]], obciazenia, silyPrzedWykresami: silyRygla(o, e.prety[0]!), ...zbrojenieRygla(o, e.prety[0]!) };

  return { geometria: samodzielny ? geometriaSamegoSlupa(u, e) : geometriaSlupa(u, e), obciazenia: samodzielny ? <Kawalki><PodaneSilySlupa u={u} /></Kawalki> : obciazenia, silyPrzedWykresami: r.rodzaj === 'slup' && r.wynik?.ok ? zestawySlupa(o, e, r.wynik, pelne) : [] };
}

export function kartkaRamy(o: OpisRamy, p: PozycjaRamy, pelne: boolean): PozycjaKartki {
  const zTresci = tresc(o, p, pelne);

  return {
    id: p.element.id, nr: p.nr, nazwa: p.nazwa, zdanie: zTresci.slupNaStopie ? zdanieZPretamiWStopie(p.zdanie) : p.zdanie, zle: p.zle, dopisek: p.przyklad ? 'Zbrojenie przykładowe, nikt go jeszcze nie dobrał.' : '', rachunek: p.rachunek, sprawdzenia: p.sprawdzenia,
    odpornosc: p.element.rodzaj === 'slup' ? p.element.odpornosc : p.element.rodzaj === 'belka' ? (p.element.pozar?.wymagana ?? undefined) : undefined, wymiary: p.wymiary, silyPoWykresach: [], szerokoscPlytyM: undefined, silySaWTabeli: !o.samodzielny, ...zTresci,
  };
}
