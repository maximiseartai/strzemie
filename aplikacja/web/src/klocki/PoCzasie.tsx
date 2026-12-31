import { useState } from 'react';
import { Hourglass } from 'lucide-react';
import { stanPoCzasie, stanKoncowy, type CoStoi, type StanWCzasie } from '@strzemie/silnik';
import { zapisKrotko, zKropka } from '@strzemie/silnik/zapis';
import { zapis } from '../format.ts';
import { PoleLiczbowe, Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import { mpa } from './liczby.ts';
import { useKlocki } from './stan.ts';
import css from './klocki.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const OPCJE = [{ wartosc: 'naprezenie', etykieta: 'Stałe obciążenie' }, { wartosc: 'odksztalcenie', etykieta: 'Stała długość' }] as const;

const OPIS: Record<CoStoi, { nazwa: string; tresc: string }> = {
  naprezenie: { nazwa: 'Pełzanie', tresc: 'Naprężenie jest cały czas takie samo, a odkształcenie rośnie. Tak ugina się z latami strop, na którym nic nie przybyło.' },
  odksztalcenie: { nazwa: 'Relaksacja', tresc: 'Długość jest cały czas taka sama, a naprężenie maleje. Tak słabnie z latami naciąg cięgna w konstrukcji sprężonej.' },
};

const NA_POCZATEK_JAK_BETON = 2;

const STALYCH_NA_OSI = 4;

const PUNKTOW = 48;

const [SZER, WYS, LEWY, PRAWY, GORA, DOL] = [400, 170, 48, 14, 22, 24];

export function PoCzasie({ sigma, litera }: { sigma: number; litera: string }) {
  const { E, rodzaj } = useKlocki((s) => s.przekroj.material);
  const [otwarte, otworz] = useState(false);
  const [coStoi, wybierz] = useState<CoStoi>('naprezenie');
  const [pelzanieKoncowe, ustawPelzanie] = useState(NA_POCZATEK_JAK_BETON);
  const material = { EMPa: E * 1e3, pelzanieKoncowe };
  const koniec = stanKoncowy(material, sigma, coStoi);
  const { nazwa, tresc } = OPIS[coStoi];
  const poczatek = stanPoCzasie(material, sigma, coStoi, 0);
  const przebieg = Array.from({ length: PUNKTOW + 1 }, (_, i) => stanPoCzasie(material, sigma, coStoi, (STALYCH_NA_OSI * i) / PUNKTOW));

  return (
    <>
      <Przyciski><Przycisk znak={Hourglass} aria-expanded={otwarte} onClick={() => otworz(!otwarte)}>Co się stanie po latach</Przycisk></Przyciski>
      {otwarte ? (
        <section className={css.cienkie} aria-label="Pełzanie i relaksacja">
          <div className={css.grupa}>
            <Segmenty<CoStoi> nazwa="Co się nie zmienia" wartosc={coStoi} opcje={OPCJE} onZmiana={wybierz} />
            <PoleLiczbowe etykieta="Współczynnik pełzania φ" jednostka="" wartosc={pelzanieKoncowe} krok={0.1} min={0} max={10} miejsca={2} onZmiana={ustawPelzanie} />
          </div>
          <h3>{nazwa}</h3>
          <p>{tresc}</p>
          <div className={css.zBliska}>
            <Przebieg litera="σ" jednostka="MPa" wartosci={przebieg.map((s) => s.sigmaMPa)} opis={zdanie({ co: 'Naprężenie', od: mpa(sigma), dokad: mpa(koniec.sigmaMPa), jednostka: 'MPa' })} podpis={mpa} />
            <Przebieg litera="ε" jednostka="10⁻⁶" wartosci={przebieg.map((s) => mikro(s))} opis={zdanie({ co: 'Odkształcenie', od: zapis(mikro(poczatek), 1), dokad: zapis(mikro(koniec), 1), jednostka: 'milionowych' })} podpis={(v) => zapis(v, 1)} />
          </div>
          <p>{coStoi === 'naprezenie' ? `Odkształcenie w punkcie ${litera} wzrośnie ${zapisKrotko(1 + pelzanieKoncowe, 2)} razy, czyli 1 + φ razy.` : `Naprężenie w punkcie ${litera} spadnie ${zapisKrotko(1 + pelzanieKoncowe, 2)} razy, czyli 1 + φ razy.`} φ to około 2 dla betonu, 0,6 dla drewna i prawie zero dla zwykłej stali. Końce krzywych są policzone, a ich kształt jest umowny: materiał się tu nie starzeje.{rodzaj === 'stal' && pelzanieKoncowe > 0 ? ' Zwykła stal tak się nie zachowa, więc to obraz materiału, który pełza, na przykład betonu.' : ''}</p>
        </section>
      ) : null}
    </>
  );
}

const mikro = (s: StanWCzasie): number => s.eps * 1e6;

interface Zmiana {
  readonly co: string;
  readonly od: string;
  readonly dokad: string;
  readonly jednostka: string;
}

const zdanie = ({ co, od, dokad, jednostka }: Zmiana): string => (od === dokad ? `${co} zostaje ${od} ${jednostka}` : `${co} od ${od} do ${dokad} ${jednostka}`);

function Przebieg({ litera, jednostka, wartosci, opis, podpis }: { litera: string; jednostka: string; wartosci: readonly number[]; opis: string; podpis: (v: number) => string }) {
  const najwieksza = Math.max(...wartosci.map(Math.abs), 1e-9);
  const x = (i: number): number => LEWY + ((SZER - LEWY - PRAWY) * i) / (wartosci.length - 1);
  const y = (v: number): number => WYS - DOL - ((WYS - DOL - GORA) * Math.abs(v)) / najwieksza;
  const [pierwsza, ostatnia] = [wymagane(wartosci[0], 'przebieg w czasie'), wymagane(wartosci.at(-1), 'przebieg w czasie')];

  return (
    <svg className={css.krzywaWyboczenia} viewBox={`0 0 ${SZER} ${WYS}`} role="img" aria-label={opis}>
      <path className={css.osWykresu} d={`M${LEWY} ${GORA - 6}V${WYS - DOL}H${SZER - PRAWY}`} />
      <path className={css.pomocnicza} d={`M${LEWY} ${zKropka(y(pierwsza))}H${SZER - PRAWY}`} />
      <path className={css.krzywa} d={`M${LEWY} ${WYS - DOL}V${zKropka(y(pierwsza))}L${wartosci.map((v, i) => `${zKropka(x(i))} ${zKropka(y(v))}`).join('L')}`} />
      <text className={css.opisOsi} x={LEWY} y={9}>{litera}, {jednostka}</text>
      <text className={css.opisOsi} x={SZER - PRAWY} y={WYS - DOL + 15} textAnchor="end">czas</text>
      <text className={css.opisOsi} x={LEWY - 4} y={y(pierwsza) + 4} textAnchor="end">{podpis(pierwsza)}</text>
      {Math.abs(y(ostatnia) - y(pierwsza)) > 12 ? <text className={css.opisOsi} x={SZER - PRAWY} y={y(ostatnia) - 6} textAnchor="end">{podpis(ostatnia)}</text> : null}
    </svg>
  );
}
