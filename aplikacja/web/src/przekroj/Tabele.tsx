/** Siły obok nośności i naprężenia w zbrojeniu, w tym samym miejscu co rysunek. */
import type { KeyboardEvent } from 'react';
import { CircleAlert, CircleX } from 'lucide-react';
import { poleKola, type IdStanu, type StanPreta, type StrefaSciskana, type StrefaStrzemion } from '@strzemie/silnik';
import { liczba, zapis, zJednostka, NAZWA_STANU, stanWykorzystania, wykorzystanie, type Wielkosc } from '../format.ts';
import { Pojecie, type UchwytDymkow } from './Dymki.tsx';
import type { Wytrzymalosci } from '../stan/wytrzymalosci.ts';
import type { KluczSily, SilaZNosnoscia, Wiersz } from './odczyt.ts';
import css from './przekroj.module.css';
import { Odnosnik } from '../ui/przejscia.tsx';

/** Nagłówek kolumny z wartościami oglądanego stanu. W stanie obliczeniowym kolumny nie ma, bo powtarzałaby E_d. */
const KOLUMNA_STANU: Record<IdStanu, string | null> = {
  teraz: 'położone', sgn: null, charakterystyczna: 'charakt.', quasiStala: 'quasi-st.',
};

const SILY = [
  { klucz: 'M', nazwa: 'Zginanie', jednostka: 'kNm', wielkosc: 'moment' },
  { klucz: 'Mbok', nazwa: 'Zginanie w bok', jednostka: 'kNm', wielkosc: 'moment' },
  { klucz: 'V', nazwa: 'Ścinanie', jednostka: 'kN', wielkosc: 'sila' },
  { klucz: 'Vbok', nazwa: 'Ścinanie w bok', jednostka: 'kN', wielkosc: 'sila' },
  { klucz: 'N', nazwa: 'Siła podłużna', jednostka: 'kN', wielkosc: 'sila' },
  { klucz: 'T', nazwa: 'Skręcanie', jednostka: 'kNm', wielkosc: 'moment' },
] as const satisfies readonly { klucz: KluczSily; nazwa: string; jednostka: string; wielkosc: Wielkosc }[];

export function TabelaSil({ sily, stan, uchwyt }: { sily: Partial<Record<KluczSily, SilaZNosnoscia>>; stan: IdStanu; uchwyt: UchwytDymkow }) {
  const kolumnaStanu = KOLUMNA_STANU[stan];
  return (
    <table className={css.tabela}>
      <caption className="tylko-czytnik">Siły w tym miejscu</caption>
      <thead>
        <tr>
          <th scope="col"><span className="tylko-czytnik">Siła</span></th>
          {kolumnaStanu ? <th scope="col">{kolumnaStanu}</th> : null}
          <th scope="col">
            <Pojecie wTekscie uchwyt={uchwyt} tytul="Siła obliczeniowa" tresc="Największa siła w tym miejscu po doliczeniu współczynników bezpieczeństwa. To ją porównujemy z nośnością.">E<sub>d</sub></Pojecie>
          </th>
          <th scope="col">
            <Pojecie wTekscie uchwyt={uchwyt} tytul="Nośność" tresc="Tyle przekrój przeniesie w tym miejscu, z zapasem na słabszy beton i słabszą stal.">R<sub>d</sub></Pojecie>
          </th>
          <th scope="col"><span className="tylko-czytnik">Wykorzystanie</span></th>
        </tr>
      </thead>
      <tbody>
        {SILY.map((s) => {
          const wiersz = sily[s.klucz];
          if (!wiersz) return null;
          const { teraz, Ed, Rd, wytezenie } = wiersz;
          const ocena = stanWykorzystania(wytezenie);
          return (
            <tr key={s.klucz}>
              <th scope="row">
                {s.nazwa} <span className={css.cichy}>{s.jednostka}</span>
              </th>
              {kolumnaStanu ? <td>{liczba(teraz, s.wielkosc)}</td> : null}
              <td>{liczba(Ed, s.wielkosc)}</td>
              <td>{Number.isNaN(Rd) ? null : liczba(Rd, s.wielkosc)}</td>
              <td className={css.wykorzystanie} data-stan={ocena}>
                {Number.isNaN(wytezenie) ? null : wykorzystanie(wytezenie)}
                {ocena === 'ok' ? null : <span className="tylko-czytnik">, {NAZWA_STANU[ocena]}</span>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** To, co w projekcie belki sprawdza się literami: strefa ściskana, ramię sił i ilość stali w chwili wyczerpania nośności. */
export function TabelaStrefy({ strefa: { xiEff, xiEffLim, zetaEff, ro }, uchwyt }: { strefa: StrefaSciskana; uchwyt: UchwytDymkow }) {
  const zaDuza = xiEff > xiEffLim;
  return (
    <table className={css.tabela}>
      <caption className="tylko-czytnik">Strefa ściskana przy pełnym wykorzystaniu</caption>
      <thead>
        <tr>
          <th scope="col">
            <Pojecie wTekscie uchwyt={uchwyt} tytul="Ksi: względna wysokość strefy ściskanej" tresc="Jaka część wysokości użytecznej d jest ściskana, gdy belka niesie tyle, ile może. Mała wartość znaczy, że stal pracuje w pełni.">ξ<sub>eff</sub></Pojecie>
          </th>
          <th scope="col">
            <Pojecie wTekscie uchwyt={uchwyt} tytul="Graniczne ksi" tresc="Do tej wartości stal zaczyna płynąć, zanim beton się zmiażdży, więc belka ostrzega ugięciem. Powyżej niej pęka nagle.">ξ<sub>eff,lim</sub></Pojecie>
          </th>
          <th scope="col">
            <Pojecie wTekscie uchwyt={uchwyt} tytul="Dzeta: względne ramię sił" tresc="Odległość między siłą w betonie a siłą w prętach, podzielona przez wysokość użyteczną d. Bliżej jedynki stal pracuje na dłuższym ramieniu.">ζ<sub>eff</sub></Pojecie>
          </th>
          <th scope="col">
            <Pojecie wTekscie uchwyt={uchwyt} tytul="Ro: stopień zbrojenia" tresc="Pole prętów rozciąganych podzielone przez szerokość środnika razy wysokość użyteczną. W belkach ma zwykle od 0,5% do 1,5%.">ρ<sub>l</sub></Pojecie>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td className={css.wykorzystanie} data-stan={zaDuza ? 'zle' : 'ok'}>{zapis(xiEff, 3)}{zaDuza ? <span className="tylko-czytnik">, {NAZWA_STANU.zle}</span> : null}</td>
          <td>{zapis(xiEffLim, 3)}</td>
          <td>{zapis(zetaEff, 3)}</td>
          <td>{zapis(ro * 100, 2)}%</td>
        </tr>
      </tbody>
    </table>
  );
}

type Stan = StanPreta['stan'] | 'bezSily';

const SLOWA: Record<Stan, string> = {
  rozciagany: 'rozciągany', sciskany: 'ściskany', uplastyczniony: 'uplastyczniony', zerwany: 'zerwany', bezSily: 'bez siły',
};
/** Znak liczby mówi, czy pręt jest ściskany. Ikonę dostaje tylko to, czego z liczby nie widać na pierwszy rzut oka. */
const IKONA_STANU = { uplastyczniony: CircleAlert, zerwany: CircleX } as const;

/** Poniżej tej wartości pręt praktycznie nie pracuje, a znak naprężenia to szum. */
const BEZ_SILY = 0.5;

interface PropsPretow {
  wiersze: readonly Wiersz[];
  strefa: StrefaStrzemion | null;
  sigmaStrzemion: number;
  wytrzymalosci: Wytrzymalosci;
  stan: IdStanu;
  uchwyt: UchwytDymkow;
  wskazany: string | null;
  zaznaczonaGrupa: string | null;
  zaznaczonaStrefa: string | null;
  onWskaz: (klucz: string | null) => void;
  onZaznacz: (idGrupy: string) => void;
  onZaznaczStrefe: (idStrefy: string) => void;
}

export function TabelaPretow({
  wiersze, strefa, sigmaStrzemion, wytrzymalosci, stan, uchwyt, wskazany, zaznaczonaGrupa, zaznaczonaStrefa, onWskaz, onZaznacz, onZaznaczStrefe,
}: PropsPretow) {
  return (
    <table className={css.tabela} onKeyDown={przejdzStrzalka}>
      <caption className="tylko-czytnik">Zbrojenie w tym miejscu</caption>
      <thead>
        <tr>
          <th scope="col"><span className="tylko-czytnik">Pręty</span></th>
          <th scope="col">σ, MPa</th>
          <th scope="col">
            <Pojecie
              wTekscie
              uchwyt={uchwyt}
              tytul="Granica plastyczności"
              tresc={`Naprężenie, przy którym stal zaczyna się trwale wydłużać: ${zJednostka(wytrzymalosci.fy, 'sigmaStali')}${stan === 'sgn' ? ', już ze współczynnikiem bezpieczeństwa' : ''}. Kolumna mówi, jaką jej część wykorzystuje pręt. Od 100% pręt wydłuża się, ale nie przejmuje już więcej siły.`}
            >
              % f<sub>{stan === 'sgn' ? 'yd' : 'yk'}</sub>
            </Pojecie>
          </th>
          <th scope="col">siła, kN</th>
        </tr>
      </thead>
      <tbody>
        {wiersze.map((w) => (
          <WierszZbrojenia
            key={w.klucz}
            nazwa={w.nazwa}
            oznaczenie={`${w.prety.length}⌀${liczba(w.srednica, 'wymiar')}`}
            sigma={w.sigma}
            fy={wytrzymalosci.fy}
            sila={w.sila}
            stan={w.stan !== null && Math.abs(w.sigma) < BEZ_SILY ? 'bezSily' : w.stan}
            wskazany={w.klucz === wskazany}
            zaznaczony={w.idGrupy === zaznaczonaGrupa}
            onWskaz={(tak) => onWskaz(tak ? w.klucz : null)}
            onZaznacz={() => onZaznacz(w.idGrupy)}
          />
        ))}
        {strefa ? (
          <WierszZbrojenia
            nazwa="Strzemię"
            oznaczenie={`⌀${liczba(strefa.srednica, 'wymiar')}/${liczba(strefa.rozstaw, 'wymiar')}`}
            sigma={sigmaStrzemion}
            fy={wytrzymalosci.fyw}
            sila={(sigmaStrzemion * strefa.ramiona * poleKola(strefa.srednica)) / 1000}
            stan={!Number.isFinite(sigmaStrzemion) ? null : Math.abs(sigmaStrzemion) < BEZ_SILY ? 'bezSily' : sigmaStrzemion >= wytrzymalosci.fyw ? 'uplastyczniony' : 'rozciagany'}
            wskazany={false}
            zaznaczony={strefa.id === zaznaczonaStrefa}
            onZaznacz={() => onZaznaczStrefe(strefa.id)}
          />
        ) : (
          <tr><td colSpan={4} className={css.brak}>Tu nie ma strzemion.</td></tr>
        )}
      </tbody>
    </table>
  );
}

function WierszZbrojenia({ nazwa, oznaczenie, sigma, fy, sila, stan, wskazany, zaznaczony, onWskaz, onZaznacz }: {
  nazwa: string; oznaczenie: string; sigma: number; fy: number; sila: number; stan: Stan | null;
  wskazany: boolean; zaznaczony: boolean; onWskaz?: (tak: boolean) => void; onZaznacz: () => void;
}) {
  const udzial = Math.abs(sigma) / fy;
  const Ikona = stan === 'uplastyczniony' || stan === 'zerwany' ? IKONA_STANU[stan] : null;
  return (
    <tr
      className={css.wiersz}
      data-wskazany={wskazany || undefined}
      data-zaznaczony={zaznaczony || undefined}
      onPointerEnter={() => onWskaz?.(true)}
      onPointerLeave={() => onWskaz?.(false)}
      onClick={onZaznacz}
    >
      <th scope="row">
        <Odnosnik aria-pressed={zaznaczony} onFocus={() => onWskaz?.(true)} onBlur={() => onWskaz?.(false)}>
          {nazwa} <span className={css.cichy}>{oznaczenie}</span>
        </Odnosnik>
      </th>
      <td>{liczba(sigma, 'sigmaStali')}</td>
      <td className={css.udzial}>
        {Ikona ? <Ikona size={14} aria-hidden /> : null}
        {liczba(udzial * 100, 'procent')}
        {stan === null ? null : <span className="tylko-czytnik">, {SLOWA[stan]}</span>}
      </td>
      <td>{liczba(sila, 'sila')}</td>
    </tr>
  );
}

function przejdzStrzalka(e: KeyboardEvent<HTMLTableElement>): void {
  const krok = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
  if (krok === 0) return;
  const przyciski = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('tbody button')];
  const nastepny = przyciski[przyciski.indexOf(document.activeElement as HTMLButtonElement) + krok];
  if (!nastepny) return;
  e.preventDefault();
  nastepny.focus();
}
