/** Zestawienie sił stropu: co każdy element oddaje następnemu, siły w słupie i w stopie i suma na gruncie. To tabela, którą przepisuje się do projektu. */
import { bilans, ileSztuk, nazwaElementu, silySztuki, zawyzenie, zdanieZawyzenia, zestawySil, type Element, type Oddana, type Sily, type SilySztuki, type Teczka } from '@strzemie/strop';
import { liczba, zapis } from '../format.ts';
import { useTeczka } from '../stan/teczka.ts';
import { Pusto } from '../ui/index.tsx';
import { nazwaSztuki, silaSkladnikow } from './opisy.ts';
import { useSily } from './stan.ts';
import css from './obliczenia.module.css';

interface Styk {
  klucz: string;
  skad: string;
  dokad: string;
  o: Oddana;
  jednostka: 'kN' | 'kN/m';
  stale: number;
  zmienne: number;
}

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
      if (byla && byla.stale + byla.zmienne >= stale + zmienne) continue;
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
        <div className={css.przewin} tabIndex={0} role="region" aria-label="Siły na stykach">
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

function Zestawy({ t, e, sily }: { t: Teczka; e: Extract<Element, { rodzaj: 'slup' | 'stopa' }>; sily: Sily }) {
  const { parametry } = e.rodzaj === 'slup' ? e.slup : e.stopa;
  const wszystkie = Array.from({ length: ileSztuk(e) }, (_, nr) => silySztuki(sily, e.id, nr)).filter((s): s is SilySztuki => s?.przekroje != null)
    .map((s) => ({ nr: s.sztuka.nr, zestawy: zestawySil(s.przekroje!, t.ustawienia.skladanie, parametry), z: zawyzenie(s.przekroje!, parametry) }));
  if (wszystkie.length === 0) return null;
  const naj = wszystkie.reduce((a, s) => (s.zestawy[0]!.Ndol > a.zestawy[0]!.Ndol ? s : a));
  return (
    <section>
      <h2>{nazwaSztuki(t, e.id, naj.nr)}</h2>
      <p className={css.dopisek}>Obliczeniowe, {e.rodzaj === 'slup' ? 'w głowicy i w podstawie, z ciężarem słupa' : 'na wierzchu i w spodzie, z ciężarem stopy'}. Nośności program tu nie sprawdza.</p>
      <div className={css.przewin} tabIndex={0} role="region" aria-label={`Siły: ${nazwaElementu(e)}`}>
        <table>
          <thead><tr><th scope="col">Zestaw</th><th scope="col">N góra, kN</th><th scope="col">M góra, kNm</th><th scope="col">N dół, kN</th><th scope="col">M dół, kNm</th><th scope="col">H, kN</th></tr></thead>
          <tbody>{naj.zestawy.map((z) => <tr key={z.id}><th scope="row">{ZESTAW[z.id]}</th><td>{liczba(z.N, 'sila')}</td><td>{liczba(z.M, 'moment')}</td><td>{liczba(z.Ndol, 'sila')}</td><td>{liczba(z.Mdol, 'moment')}</td><td>{liczba(z.H, 'sila')}</td></tr>)}</tbody>
        </table>
      </div>
      {e.rodzaj === 'slup' ? <p>{zdanieZawyzenia(naj.z)}</p> : null}
    </section>
  );
}
