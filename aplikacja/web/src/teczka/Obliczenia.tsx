/** Zestawienie sił stropu: co każdy element oddaje następnemu, siły w słupie i w stopie i suma na gruncie. To tabela, którą przepisuje się do projektu. */
import { bilans, ileSztuk, nazwaElementu, silySztuki, zawyzenie, zdanieZawyzenia, zestawySil, type Element, type Oddana, type Sily, type SilySztuki, type Teczka } from '@strzemie/strop';
import { liczba, zapis } from '../format.ts';
import { useTeczka } from '../stan/teczka.ts';
import { Pusto } from '../ui/index.tsx';
import { naGrunt } from './grunt.ts';
import { nazwaSztuki, silaSkladnikow } from './opisy.ts';
import { useSily } from './stan.ts';
import css from './obliczenia.module.css';
import cssSkladanej from '../ui/skladana.module.css';

interface Styk {
  klucz: string;
  skad: string;
  dokad: string;
  o: Oddana;
  jednostka: 'kN' | 'kN/m';
  stale: number;
  zmienne: number;
}

/** Naprawdę większa, a nie o zaokrąglenie. Z równych sztuk zostaje pierwsza, ta sama co na liście. */
const wieksza = (a: number, b: number): boolean => a > b * (1 + 1e-6);

/** Na każdej parze elementów największa siła. Tę bierze się do obliczeń, gdy wszystkie sztuki mają być takie same. */
function styki(t: Teczka, sily: Extract<Sily, { ok: true }>): Styk[] {
  const naj = new Map<string, Styk>();
  for (const s of sily.sztuki.values()) {
    const e = s.sztuka.element;
    const jednostka = e.rodzaj === 'plyta' ? 'kN/m' : 'kN';
    for (const o of s.oddaje) {
      const cel = o.polaczenie && t.elementy.find((q) => q.id === o.polaczenie!.do.element)!;
      const klucz = `${e.id}>${cel?.id ?? ''}`;
      const { stale, zmienne } = silaSkladnikow(o.sila[t.ustawienia.skladanie], jednostka);
      const byla = naj.get(klucz);
      if (byla && !wieksza(stale + zmienne, byla.stale + byla.zmienne)) continue;
      naj.set(klucz, { klucz, skad: nazwaSztuki(t, e.id, s.sztuka.nr) + (e.rodzaj === 'plyta' || e.rodzaj === 'belka' ? `, podpora ${o.podpora}` : ''), dokad: cel ? nazwaElementu(cel) : e.rodzaj === 'stopa' || e.rodzaj === 'slup' ? 'Grunt' : 'Ściana', o, jednostka, stale, zmienne });
    }
  }
  return [...naj.values()];
}

export function Obliczenia() {
  const t = useTeczka((s) => s.teczka)!;
  const sily = useSily();
  if (!sily.ok || t.elementy.length === 0) return <Pusto>{sily.ok ? 'Strop nie ma jeszcze żadnego elementu.' : 'Dopóki elementy obciążają się w kółko, nie ma czego zestawić.'}</Pusto>;
  const b = bilans(sily);
  const slupy = t.elementy.filter((e): e is Extract<Element, { rodzaj: 'slup' | 'stopa' }> => e.rodzaj === 'slup' || e.rodzaj === 'stopa');
  return (
    <div className={css.strona}>
      <section>
        <h2>Siły na stykach</h2>
        <p className={css.dopisek}>Charakterystyczne, największe na każdym styku. {t.ustawienia.droga === 'pasmo' ? 'Z pasma, po połowie przęsła z każdej strony.' : 'Reakcje belki ciągłej.'}</p>
        <div className={`${css.przewin} ${css.styki}`} tabIndex={0} role="region" aria-label="Siły na stykach">
          <table>
            <thead><tr><th scope="col">Skąd</th><th scope="col">Dokąd</th><th scope="col">Stałe</th><th scope="col">Zmienne</th><th scope="col"><span className="tylko-czytnik">Jednostka</span></th></tr></thead>
            <tbody>
              {styki(t, sily).map((s) => <tr key={s.klucz}><th scope="row">{s.skad}</th><td>{s.dokad}</td><td>{zapis(s.stale, 2)}</td><td>{zapis(s.zmienne, 2)}</td><td className={css.jednostka}>{s.jednostka}</td></tr>)}
            </tbody>
          </table>
        </div>
      </section>
      {slupy.map((e) => <Zestawy key={e.id} t={t} e={e} sily={sily} />)}
      {b && b.powielone.length === 0 ? (
        <section>
          <h2>Suma na gruncie</h2>
          <div className={css.przewin} tabIndex={0} role="region" aria-label="Suma na gruncie">
            <table>
              <thead><tr><th scope="col"><span className="tylko-czytnik">Co</span></th><th scope="col">Stałe, kN</th><th scope="col">Zmienne, kN</th></tr></thead>
              <tbody>
                <tr><th scope="row">Położono na stropie</th><td>{liczba(b.polozono.stale, 'sila')}</td><td>{liczba(b.polozono.zmienne, 'sila')}</td></tr>
                <tr><th scope="row">Doszło do gruntu i ścian</th><td>{liczba(b.naGruncie.stale, 'sila')}</td><td>{liczba(b.naGruncie.zmienne, 'sila')}</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}

const ZESTAW = { Nmax: 'Największa siła', Mmax: 'Największy moment', Mmin: 'Najmniejszy moment' } as const;

const SILY_ZESTAWU = [
  { kolumna: 'N góra, kN', co: 'N', format: 'sila' }, { kolumna: 'M góra, kNm', co: 'M', format: 'moment' }, { kolumna: 'N dół, kN', co: 'Ndol', format: 'sila' }, { kolumna: 'M dół, kNm', co: 'Mdol', format: 'moment' }, { kolumna: 'H, kN', co: 'H', format: 'sila' },
] as const;

function Zestawy({ t, e, sily }: { t: Teczka; e: Extract<Element, { rodzaj: 'slup' | 'stopa' }>; sily: Sily }) {
  const { parametry } = e.rodzaj === 'slup' ? e.slup : e.stopa;
  const wszystkie = Array.from({ length: ileSztuk(e) }, (_, nr) => silySztuki(sily, e.id, nr)).filter((s): s is SilySztuki => s?.przekroje != null)
    .map((s) => ({ s, nr: s.sztuka.nr, zestawy: zestawySil(s.przekroje!, t.ustawienia.skladanie, parametry), z: zawyzenie(s.przekroje!, parametry) }));
  if (wszystkie.length === 0) return null;
  const naj = wszystkie.reduce((a, s) => (wieksza(s.zestawy[0]!.Ndol, a.zestawy[0]!.Ndol) ? s : a));
  const grunt = e.rodzaj === 'stopa' ? naGrunt(t, e, naj.s) : null;
  return (
    <section>
      <h2>{nazwaSztuki(t, e.id, naj.nr)}</h2>
      <p className={css.dopisek}>Obliczeniowe, {e.rodzaj === 'slup' ? 'w głowicy i w podstawie, z ciężarem słupa' : 'na wierzchu i w spodzie, z ciężarem stopy, zasypką i posadzką'}.</p>
      <div className={`${css.przewin} ${cssSkladanej.poTrzy}`} tabIndex={0} role="region" aria-label={`Siły: ${nazwaElementu(e)}`}>
        <table>
          <thead><tr><th scope="col">Zestaw</th>{SILY_ZESTAWU.map(({ kolumna }) => <th key={kolumna} scope="col">{kolumna}</th>)}</tr></thead>
          <tbody>
            {naj.zestawy.map((z) => (
              <tr key={z.id}><th scope="row">{ZESTAW[z.id]}</th>{SILY_ZESTAWU.map(({ kolumna, co, format }) => <td key={kolumna}>{liczba(z[co], format)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {e.rodzaj === 'slup' ? <p>{zdanieZawyzenia(naj.z)}</p> : grunt ? <p>{grunt.nazwa}: {grunt.wartosc}.</p> : null}
    </section>
  );
}
