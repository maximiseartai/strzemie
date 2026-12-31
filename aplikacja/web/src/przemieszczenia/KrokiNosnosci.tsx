/** Nośność graniczna w kolejności z zajęć: moment plastyczny, liczba przegubów, schematy, równanie pracy, rozkład momentów i Próba. */
import { memo, useMemo } from 'react';
import { probaBezCiezaru, tex4, type Mechanizm, type Rozklad, type ZadanieGraniczne } from '@strzemie/metody';
import type { Projekt } from '@strzemie/silnik';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { krokStref, type PoliczonyPrzekroj } from './KrokStref.tsx';
import { W4 } from './liczby.ts';
import { Plotno } from './Plotno.tsx';
import { lamana, Podpory, pretNaEkranie, punktPreta, Schemat, type Punkt, type Rzut } from './rysunek/index.ts';
import { nazwaMiejsca, ustawMechanizm } from './RysunekNosnosci.tsx';
import css from './przemieszczenia.module.css';
import { doCyfr } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props {
  z: ZadanieGraniczne;
  m: Mechanizm;
  /** Schematy od najmniejszego. */
  lista: readonly Mechanizm[];
  rozklad: Rozklad | null;
  statyczna: number;
  /** Zapis obciążenia przy tym mnożniku. */
  obciazenie: (mnoznik: number) => { krotko: string; wartosci: string[] };
  /** Belka z programu, z której wziął się M_pl. */
  projekt: Projekt | null;
  przekroj: PoliczonyPrzekroj | null;
}

const mnoznikZ = ({ mnoznik }: Mechanizm): number => wymagane(mnoznik, 'mnożnik mechanizmu');

export const KrokiNosnosci = memo(function KrokiNosnosci({ z, m, lista, rozklad, statyczna, obciazenie, projekt, przekroj }: Props) {
  const L = (pret: number) => wymagane(z.wynik.model.prety[pret], 'pręt').L;
  const gdzie = (q: Mechanizm['przeguby'][number]) => nazwaMiejsca(z.uklad, q, L(q.pret));
  const jest = m.mnoznik !== null;
  const zamkniete = rozklad !== null && rozklad.wykorzystanie < 1 + 1e-4;
  const n = z.stopien;
  const kroki: KrokMetody[] = [
    {
      id: 'mpl', tytul: 'Moment plastyczny przekroju',
      tresc: (
        <>
          {projekt ? <p>W żelbecie rolę <Wzor tex="W_{pl} f_y" /> gra moment, przy którym kończy się krzywa moment-krzywizna przekroju, z wytrzymałościami obliczeniowymi. Dołem i górą jest inny, bo inne są pręty.</p>
            : <><Wzor tex="M_{pl} = W_{pl}\,f_y" /><p>Cały przekrój płynie, połowa rozciągana i połowa ściskana. Wartość wpisuje się z lewej, w „Nośność przekroju”.</p></>}
          <table className={css.skladniki}>
            <thead><tr><th scope="col">Pręt</th><th scope="col">Rozciągany dół, kNm</th><th scope="col">Rozciągana góra, kNm</th></tr></thead>
            <tbody>
              {z.uklad.prety.flatMap((p, nr) => [0, ...wymagane(z.nosnosci[nr], 'nośność pręta').zmiany.filter((x) => x > 1e-6 && x < L(nr) - 1e-6)].map((x) => {
                const v = wymagane(z.nosnosci[nr], 'nośność pręta').w(x + 1e-6);
                return <tr key={`${p.id}-${x}`}><th scope="row">{p.id}{x > 0 ? <small> od {W4(x)} m</small> : null}</th><td>{W4(v.dol)}</td><td>{W4(v.gora)}</td></tr>;
              }))}
            </tbody>
          </table>
        </>
      ),
    },
    {
      id: 'ile', tytul: 'Ile przegubów trzeba', wynik: `n + 1 = ${n + 1}`, pytanie: { co: 'n + 1', wartosc: n + 1, jednostka: '' },
      tresc: <p>Układ jest statycznie niewyznaczalny {n} {n === 1 ? 'raz' : 'razy'}. Każdy przegub zabiera jedną niewiadomą, a jeszcze jeden robi z całości mechanizm. Gdy łamie się tylko część, na przykład jedno przęsło, wystarczy mniej.</p>,
    },
    {
      id: 'mechanizmy', tytul: 'Schematy zniszczenia', wynik: lista[0] ? `\\text{najmniej: ${obciazenie(mnoznikZ(lista[0])).krotko}}` : undefined,
      pytanie: lista[0] ? { co: '\\text{najmniejszy mnożnik}', wartosc: mnoznikZ(lista[0]), jednostka: '' } : undefined,
      tresc: (
        <>
          <p>Każdy schemat daje obciążenie nie mniejsze od prawdziwego, więc liczy się najmniejsze.</p>
          <div className={css.wybory} role="group" aria-label="Schematy zniszczenia">
            {lista.map((k, i) => {
              const ten = k.przeguby.length === m.przeguby.length && k.przeguby.every((q) => m.przeguby.some((p) => p.pret === q.pret && Math.abs(p.x - q.x) < 5e-3));
              return (
                <button key={i} type="button" aria-pressed={ten} onClick={() => ustawMechanizm(k)}>
                  <Plotno uklad={z.uklad} margines={{ gora: 34, prawo: 22, dol: 34, lewo: 22 }} najwyzej={118} opis="" poczatkowa={200} svg={{ 'aria-hidden': true }}>{(rzut) => <Miniatura z={z} m={k} rzut={rzut} />}</Plotno>
                  <span className="tylko-czytnik">Przeguby {k.przeguby.map(gdzie).join(' i ')}: </span><span className={i === 0 ? css.najmniejszy : undefined}>{obciazenie(mnoznikZ(k)).krotko}</span>
                </button>
              );
            })}
          </div>
        </>
      ),
    },
    {
      id: 'praca', tytul: 'Równanie pracy', czeka: jest ? undefined : 'najpierw mechanizm', wynik: jest ? `\\mu = ${tex4(mnoznikZ(m))}` : undefined,
      tresc: jest ? (
        <>
          <Wzor tex="L_w = \Sigma M_{pl}\,|\theta| = \mu\,\Sigma P\,\Delta = \mu L_z" />
          <table className={css.skladniki}>
            <thead><tr><th scope="col">Przegub</th><th scope="col">Załamanie</th><th scope="col">M<sub>pl</sub>, kNm</th><th scope="col">Praca</th></tr></thead>
            <tbody>
              {m.przeguby.map((q, i) => { const v = wymagane(z.nosnosci[q.pret], 'nośność pręta').w(q.x); const t = wymagane(m.zalamania[i], 'załamanie'); const M = t > 0 ? v.dol : v.gora; return <tr key={i}><th scope="row">{gdzie(q)}</th><td>{W4(Math.abs(t))}</td><td>{W4(M)}</td><td><b>{W4(M * Math.abs(t))}</b></td></tr>; })}
              <tr><th scope="row"><Wzor tex="L_w" /></th><td /><td /><td><b>{W4(m.Lw)}</b></td></tr>
            </tbody>
          </table>
          <table className={css.skladniki}>
            <thead><tr><th scope="col">Obciążenie</th><th scope="col">Wartość</th><th scope="col">Przesunięcie</th><th scope="col">Praca</th></tr></thead>
            <tbody>
              {m.prace.map((p, i) => <tr key={i}><th scope="row">{p.rodzaj === 'ciagle' ? `wypadkowa na ${p.gdzie}` : p.gdzie}</th><td>{W4(p.sila)} {p.rodzaj === 'moment' ? 'kNm' : 'kN'}</td><td>{W4(p.przesuniecie)}</td><td><b>{W4(p.praca)}</b></td></tr>)}
              <tr><th scope="row"><Wzor tex="L_z" /></th><td /><td /><td><b>{W4(m.Lz)}</b></td></tr>
            </tbody>
          </table>
          <Wzor tex={`\\mu = \\frac{L_w}{L_z} = \\frac{${tex4(m.Lw)}}{${tex4(m.Lz)}} = ${tex4(mnoznikZ(m))} \\quad\\Rightarrow\\quad \\text{${obciazenie(mnoznikZ(m)).wartosci.join(', ')}}`} />
          <p>Największe przesunięcie przyjęto równe 1. Przy innym obie prace zmieniłyby się tyle samo razy.</p>
        </>
      ) : null,
    },
    {
      id: 'statyka', tytul: 'Oszacowanie statyczne', czeka: jest ? undefined : 'najpierw mechanizm', wynik: rozklad ? `${tex4(mnoznikZ(m) / rozklad.wykorzystanie)} \\le \\mu \\le ${tex4(mnoznikZ(m))}` : undefined,
      tresc: rozklad ? (
        <>
          <p>W przegubach stoi M<sub>pl</sub>, a resztę momentów daje równowaga. {zamkniete ? 'Nigdzie nie wychodzi więcej.' : `Najwięcej jest ${gdzie(rozklad.najgorzej)}, ${W4(rozklad.wykorzystanie)} razy tyle.`}</p>
          <Wzor tex={zamkniete ? `\\max\\frac{|M|}{M_{pl}} = 1 \\quad\\Rightarrow\\quad \\mu_{gr} = ${tex4(mnoznikZ(m))}` : `\\mu_s = \\frac{\\mu}{\\max |M| / M_{pl}} = \\frac{${tex4(mnoznikZ(m))}}{${tex4(rozklad.wykorzystanie)}} = ${tex4(mnoznikZ(m) / rozklad.wykorzystanie)}`} />
          <p>{zamkniete ? 'Rozkład w równowadze, który nigdzie nie przekracza nośności, to oszacowanie od dołu. Równa się oszacowaniu od góry, więc to jest nośność graniczna.' : `Prawdziwa nośność leży między tymi liczbami. Przegub powstanie wcześniej ${gdzie(rozklad.najgorzej)}, więc tam trzeba go postawić.`}</p>
        </>
      ) : null,
    },
    ...(projekt ? [] : [krokStref(z, rozklad, zamkniete, przekroj)]),
    ...(projekt ? [{ id: 'proba', tytul: 'Zgodność z Próbą', tresc: <ZProba projekt={projekt} statyczna={statyczna} obciazenie={obciazenie} /> } satisfies KrokMetody] : []),
  ];
  return <Kroki kroki={kroki} />;
});

function Miniatura({ z, m, rzut }: { z: ZadanieGraniczne; m: Mechanizm; rzut: Rzut }) {
  const naj = Math.max(...m.kawalki.flatMap((k) => [Math.hypot(...k.uOd), Math.hypot(...k.uDo)]), 1e-9);
  const c = 18 / naj;
  const punkt = (k: Mechanizm['kawalki'][number], koniec: 'od' | 'do'): Punkt => { const [x, y] = punktPreta(pretNaEkranie(z.uklad, k.pret, rzut), k[koniec]); const u = koniec === 'od' ? k.uOd : k.uDo; return [x + c * u[0], y + c * u[1]]; };
  return (
    <>
      <Schemat uklad={z.uklad} rzut={rzut} cien /><Podpory uklad={z.uklad} rzut={rzut} />
      <path className={css.mechanizmMaly} d={m.kawalki.map((k) => lamana([punkt(k, 'od'), punkt(k, 'do')])).join('')} />
      {m.przeguby.map((q, i) => { const k = wymagane(m.kawalki.find((s) => s.pret === q.pret && q.x > s.od - 1e-6 && q.x < s.do + 1e-6), 'odcinek pręta'); const [x, y] = punkt(k, Math.abs(q.x - k.od) < 1e-6 ? 'od' : 'do'); return <circle key={i} className={css.przegubMaly} cx={x} cy={y} r={3.5} />; })}
    </>
  );
}

/** Ta sama belka zniszczona przyrostowo, z rysami i redystrybucją. Próba nic nie wie o mechanizmach, więc zgodność coś znaczy. */
function ZProba({ projekt, statyczna, obciazenie }: { projekt: Projekt; statyczna: number; obciazenie: Props['obciazenie'] }) {
  const proba = useMemo(() => probaBezCiezaru(projekt), [projekt]);
  if (!proba.ok) return <p>{proba.powod}</p>;
  const roznica = 100 * Math.abs(proba.mnoznik / statyczna - 1);
  const ile = roznica < 0.1 ? 'jest mniejsza od 0,1%' : `to ${W4(doCyfr(roznica, 2))}%`;
  return (
    <>
      <table className={css.skladniki}>
        <thead><tr><th scope="col">Skąd</th><th scope="col">Obciążenie graniczne</th></tr></thead>
        <tbody><tr><th scope="row">Mechanizm</th><td><b>{obciazenie(statyczna).krotko}</b></td></tr><tr><th scope="row">Próba, z zapasem normy, bez ciężaru własnego</th><td><b>{obciazenie(proba.mnoznik).krotko}</b></td></tr></tbody>
      </table>
      <p>{!proba.zgina ? 'W Próbie belka niszczy się wcześniej od ścinania albo skręcania, a mechanizm zna tylko zginanie. Dlatego Próba daje mniej.'
        : roznica < 3 ? `Różnica ${ile}. Próba dokłada obciążenie krok po kroku i sama znajduje przeguby.` : `Różnica ${ile}. W Próbie beton miażdży się, zanim przeguby zdążą się obrócić o tyle, ile trzeba do mechanizmu.`}</p>
    </>
  );
}
