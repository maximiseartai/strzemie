/** Kroki, które dochodzą, gdy pręty mają profile: przyjęte przekroje ze stosunkiem sztywności i naprężenia w każdej grupie. */
import { bezResztek } from '@strzemie/uklady';
import type { Rachunek } from '@strzemie/uklady';
import { grupaPreta, naprezeniaGrup, tex4, type GrupaPretow, type NaprezenieGrupy, type ProfilePretow } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import type { KrokMetody } from './Krok.tsx';
import { W4 } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const prety = ({ zadanie: { uklad } }: Podstawa, p: ProfilePretow, i: number): string => uklad.prety.filter((q) => grupaPreta(p, q.id) === i).map((q) => q.id).join(', ');
/** Liczba grup, w których naprawdę są pręty, i ich numery. */
const zPretami = (podstawa: Podstawa, p: ProfilePretow): number[] => p.grupy.flatMap((_, i) => (prety(podstawa, p, i) ? [i] : []));

/** Przyjęte profile i to, ile razy jedne pręty są sztywniejsze od drugich. Od tego zależą siły w układzie niewyznaczalnym. */
export function krokProfili(podstawa: Podstawa): KrokMetody[] {
  const p = podstawa.zadanie.profile;
  if (!p) return [];
  const numery = zPretami(podstawa, p);
  const { kratownica, EI, litery } = podstawa;
  const sztywnosc = (g: GrupaPretow) => (kratownica ? 100 * p.E * g.profil.A : (p.E * g.profil.I) / 100);
  return [{
    id: 'profile', tytul: 'Przyjęte profile', wynik: numery.length > 1 ? numery.map((i) => { const k = sztywnosc(wymagane(p.grupy[i], 'grupa')) / EI; return `${litery}_{${i + 1}} = ${Math.abs(k - 1) < 1e-6 ? '' : `${tex4(k)}\\,`}${litery}`; }).join(',\\; ') : `${litery} = ${tex4(EI)}\\;\\text{${kratownica ? 'kN' : 'kNm²'}}`,
    tresc: (
      <div className={css.przewijana} tabIndex={0} role="region" aria-label="Przyjęte profile">
        <table className={css.tabela}>
          <thead><tr><th scope="col">Pręty</th><th scope="col">Profil</th><th scope="col">A, cm²</th><th scope="col">I, cm⁴</th><th scope="col">W, cm³</th><th scope="col">{litery}, {kratownica ? 'kN' : 'kNm²'}</th></tr></thead>
          <tbody>{numery.map((i) => { const g = wymagane(p.grupy[i], 'grupa'); return <tr key={i}><th scope="row">{prety(podstawa, p, i)}</th><td>{g.profil.nazwa}</td><td>{W4(g.profil.A)}</td><td>{W4(g.profil.I)}</td><td>{W4(g.profil.W)}</td><td><b>{W4(sztywnosc(g))}</b></td></tr>; })}</tbody>
        </table>
      </div>
    ),
  }];
}

export function krokNaprezen(podstawa: Podstawa, rachunek: Rachunek): KrokMetody[] {
  const p = podstawa.zadanie.profile;
  if (!p) return [];
  const naprezenia = naprezeniaGrup(rachunek, p).filter((n) => n.pret >= 0);
  const naj = Math.max(...naprezenia.map((n) => n.sigma));
  const dobrze = naj <= p.sigmaDop;
  return [{
    id: 'naprezenia', tytul: 'Naprężenia', wynik: `\\sigma = ${tex4(naj)}\\;\\text{MPa} ${dobrze ? '\\le' : '>'} ${tex4(p.sigmaDop)}\\;\\text{MPa}`, pytanie: { co: '\\sigma_{max}', wartosc: naj, jednostka: 'MPa' },
    tresc: (
      <>
        {naprezenia.map((n) => (
          <div key={n.grupa} className={css.naprezenieGrupy}>
            <h4>{wymagane(p.grupy[n.grupa], 'grupa').profil.nazwa}, pręt {wymagane(podstawa.zadanie.uklad.prety[n.pret], 'pręt').id}</h4>
            <Wzor tex={wzorNaprezenia(n, wymagane(p.grupy[n.grupa], 'grupa'), podstawa.kratownica)} />
          </div>
        ))}
        <p>Siły w kN, moment razy 100, żeby był w kNcm. 1 kN/cm² to 10 MPa.</p>
        <p data-dobrze={dobrze || undefined}>{dobrze ? 'Każda grupa mieści się w naprężeniu dopuszczalnym.' : 'Profil jest za słaby. Większy zmieni stosunek sztywności, więc rachunek trzeba powtórzyć.'}</p>
      </>
    ),
  }];
}

export function wzorNaprezenia({ N, M, sigma }: NaprezenieGrupy, { profil: { A, W } }: GrupaPretow, kratownica: boolean): string {
  const wynik = `${tex4(sigma / 10)}\\;\\tfrac{\\text{kN}}{\\text{cm}^2} = ${tex4(sigma)}\\;\\text{MPa}`;
  if (kratownica) return `\\sigma = \\frac{|N|}{A} = \\frac{${tex4(Math.abs(N))}}{${tex4(A)}} = ${wynik}`;
  return `\\sigma = \\frac{|N|}{A} + \\frac{|M|}{W} = \\frac{${tex4(Math.abs(bezResztek(N, Math.max(Math.abs(N), Math.abs(M)))))}}{${tex4(A)}} + \\frac{${tex4(Math.abs(M))} \\cdot 100}{${tex4(W)}} = ${wynik}`;
}
