/** Co, gdzie i na jakiej belce. Pytanie widać całe, bo od niego zależy liczba obok. */
import { NumberField } from '@base-ui/react/number-field';
import type { Pochodzenie, Projekt } from '@strzemie/silnik';
import { BatteryCharging } from 'lucide-react';
import { Pole, Zaznacznik } from '../dane/pola.tsx';
import { POLE, Przycisk, Segmenty } from '../ui/index.tsx';
import Istniejaca from './Istniejaca.tsx';
import { balkon, miejsce, polozenie, szerokosc, type Miejsce } from './pytanie.ts';
import { useUniesie } from './stan.ts';
import css from './uniesie.module.css';

const CO: readonly { wartosc: Pochodzenie['rodzaj']; etykieta: string }[] = [
  { wartosc: 'uzytkowe', etykieta: 'Ludzie' }, { wartosc: 'sprzet', etykieta: 'Sprzęt' }, { wartosc: 'stale', etykieta: 'Na stałe' },
];

/** Tekst rozporządzenia. Źródło: research/16d, D61 i D62. */
const PRZEPIS = 'https://www.ppoz.opole.pl/inne/war_tech.html';

const zmien = useUniesie.setState;

export default function Pytanie({ projekt }: { projekt: Projekt }) {
  const stan = useUniesie();
  const gdzie = miejsce(stan, projekt);
  const maBalkon = balkon(projekt) !== null;
  const panele = maBalkon && stan.co === 'sprzet' && gdzie === 'strop';
  const miejsca: readonly { wartosc: Miejsce; etykieta: string }[] = [
    { wartosc: 'belka', etykieta: 'Na belce' }, { wartosc: 'strop', etykieta: maBalkon ? 'Na balkonie' : 'Na stropie' }, { wartosc: 'punkt', etykieta: 'W punkcie' },
  ];
  return (
    <section className={css.pytanie} aria-label="Co chcesz dołożyć">
      <Segmenty nazwa="Co dokładasz" wartosc={stan.co} opcje={CO} onZmiana={(co) => zmien({ co })} />
      <Segmenty nazwa="Gdzie" wartosc={gdzie} opcje={miejsca} onZmiana={(nowe) => zmien({ miejsce: nowe, odcinek: null })} />
      {gdzie === 'strop' ? <SzerokoscPasa wartosc={szerokosc(stan, projekt)} balkonu={maBalkon} /> : null}
      {gdzie === 'punkt' ? (
        <Pole nazwa="Miejsce na belce" jednostka="m" wartosc={polozenie(stan, projekt)} miejsca={2} krok={0.05} krokDuzy={0.5} min={0} max={projekt.belka.dlugosc} onZmiana={(x) => zmien({ x })} />
      ) : null}
      {panele ? (
        <p>Panele razem z wiatrem ani magazyn energii nie mogą przekroczyć nośności balkonu: <a className={css.odnosnik} href={PRZEPIS} target="_blank" rel="noreferrer">{'§\u00a0309 i\u00a0318 warunków technicznych'}</a>.</p>
      ) : maBalkon ? <Przycisk znak={BatteryCharging} onClick={() => zmien({ co: 'sprzet', miejsce: 'strop', odcinek: null })}>Panele i magazyn energii na balkonie</Przycisk> : null}
      <Zaznacznik nazwa="Belka już stoi" wartosc={stan.stoi} onZmiana={(stoi) => zmien({ stoi })} />
      {stan.stoi ? <Istniejaca projekt={projekt} niewiadome={stan.niewiadome} /> : null}
      <p>{'To oszacowanie. Nie zastępuje oceny osoby z\u00a0uprawnieniami.'}</p>
    </section>
  );
}

/** Tej szerokości program nie zgadnie, a od niej zależy wynik, więc pole może być puste i wtedy pyta o nią odpowiedź. */
function SzerokoscPasa({ wartosc, balkonu }: { wartosc: number | null; balkonu: boolean }) {
  const nazwa = `Szerokość pasa ${balkonu ? 'balkonu' : 'stropu'}`;
  return (
    <NumberField.Root
      className={css.pole} value={wartosc} onValueChange={(v) => zmien({ szerokosc: v !== null && v > 0 ? v : null })}
      min={0.1} max={30} step={0.1} smallStep={0.01} largeStep={1} locale="pl-PL" format={{ maximumFractionDigits: 2 }}
    >
      <span className={css.etykieta}>{nazwa}</span>
      <NumberField.Group className={POLE.ramka}>
        <NumberField.Input className={POLE.wejscie} aria-label={`${nazwa}, m`} autoFocus={wartosc === null} onFocus={(e) => e.currentTarget.select()} />
        <span className={POLE.jednostka} aria-hidden>m</span>
      </NumberField.Group>
    </NumberField.Root>
  );
}
