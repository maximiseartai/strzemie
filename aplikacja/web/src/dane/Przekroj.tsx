import { useState, type ReactNode } from 'react';
import { geometriaPrzekroju, idKsztaltu, zPrzekrojem, type IdKsztaltu, type Projekt, type Przekroj as TPrzekroj, zGranic } from '@strzemie/silnik';
import { FlipHorizontal2, GitCompare } from 'lucide-react';
import { otworzPorownanie } from '../porownanie/index.tsx';
import {
  bledyWymiarow, granice, nowyKsztalt, pochodzenie, przeciagnietyWymiar, przelaczWymiary, wymiar, zWymiarem, type KluczWymiaru,
} from '../przekroj/ksztalt.ts';
import WyborKsztaltu from '../przekroj/WyborKsztaltu.tsx';
import WymiaryPrzekroju from '../przekroj/WymiaryPrzekroju.tsx';
import { liczba } from '../format.ts';
import { useProjekt, zakonczGest } from '../stan/projekt.ts';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { Dymek, Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import { edytuj, zmienRaz } from './edycja.ts';
import { SREDNICE } from './opisy.ts';
import { Pole, PoleWyboru, Uwagi, Wiecej, Zaznacznik } from './pola.tsx';
import { czytajWymiary, ZNAKI } from './zapis-razem.ts';
import { ZapisRazem } from './ZapisRazem.tsx';
import css from './dane.module.css';

const WYMIARY = [{ wartosc: 'beton', etykieta: 'Tyle samo betonu' }, { wartosc: 'typowe', etykieta: 'Typowe wymiary' }] as const;
const POLKI = [{ wartosc: 'gora', etykieta: 'Półka górą' }, { wartosc: 'dol', etykieta: 'Półka dołem' }] as const;

type Wiersz = readonly [KluczWymiaru, ReactNode];
const w = (klucz: KluczWymiaru, nazwa: string, litera: string, indeks = ''): Wiersz => [klucz, <>{nazwa} <i>{litera}</i>{indeks ? <sub>{indeks}</sub> : null}</>];

const [B, H, BW] = [w('b', 'Szerokość', 'b'), w('h', 'Wysokość', 'h'), w('bw', 'Środnik', 'b', 'w')];
const HF = w('hf', 'Grubość', 'h', 'f');
const POLKA = w('bf', 'Półka', 'b', 'f');
const POLA: Record<IdKsztaltu, readonly Wiersz[]> = {
  prostokat: [B, H],
  teowy: [BW, H, w('bf', 'Półka', 'b', 'eff'), HF],
  teowyOdwrocony: [BW, H, POLKA, HF],
  katowy: [BW, H, POLKA, HF],
  dwuteowy: [BW, H, w('bg', 'Półka górna', 'b', 'g'), w('hg', 'Grubość', 'h', 'g'), w('bd', 'Półka dolna', 'b', 'd'), w('hd', 'Grubość', 'h', 'd')],
  skrzynkowy: [B, H, w('tw', 'Ścianka', 't', 'w'), w('tg', 'Płyta górna', 't', 'g'), w('td', 'Płyta dolna', 't', 'd')],
  trapezowy: [w('bg', 'Góra', 'b', 'g'), w('bd', 'Dół', 'b', 'd'), H],
};
const RZADSZE: Partial<Record<TPrzekroj['ksztalt'], readonly (readonly [KluczWymiaru, string])[]>> = {
  dwuteowy: [['skosG', 'Skos półki górnej'], ['skosD', 'Skos półki dolnej']],
  skrzynkowy: [['wspornik', 'Wysięg płyty górnej']],
};

const CO_RZADSZE: Partial<Record<TPrzekroj['ksztalt'], string>> = {
  dwuteowy: 'Skosy i pręty w półkach', skrzynkowy: 'Wysięg i pręty w półkach', katowy: 'Strona i pręty w półce',
};

const zPrzekroju = (zmiana: (s: TPrzekroj) => TPrzekroj) => (p: Projekt): Projekt => ({ ...p, przekroj: zmiana(p.przekroj) });

/** Wpisane wymiary, które razem nie dają poprawnej belki. Belka czeka z ostatnimi dobrymi, a pole pokazuje, co jest nie tak. */
interface Szkic {
  zamiast: TPrzekroj;
  przekroj: TPrzekroj;
}

export default function Przekroj() {
  const s = useProjekt((st) => st.projekt.przekroj);
  const [szkic, ustawSzkic] = useState<Szkic | null>(null);
  // Cofnięcie i zmiana kształtu wymieniają przekrój, więc szkic do starego przestaje obowiązywać.
  const biezacy = szkic?.zamiast === s ? szkic.przekroj : s;
  const bledy = biezacy === s ? null : bledyWymiarow(biezacy);
  const skad = pochodzenie(s);
  const bezPolek = s.ksztalt === 'prostokat' || s.ksztalt === 'trapezowy';
  const [glowna, drugi, ...reszta] = POLA[idKsztaltu(s)];
  const porownaj = <Przycisk znak={GitCompare} onClick={() => otworzPorownanie('ksztalt')}>Porównaj kształty</Przycisk>;
  const informacje = <Uwagi miejsce="grupa:przekroj" tylko="informacja" />;

  const wpisz = (klucz: KluczWymiaru, wartosc: number) => edytuj(`przekroj:${klucz}`, (p) => {
    const przekroj = zWymiarem(biezacy === s ? p.przekroj : biezacy, klucz, wartosc);
    const poprawny = bledyWymiarow(przekroj).size === 0;
    ustawSzkic(poprawny ? null : { zamiast: p.przekroj, przekroj });
    return poprawny ? { ...p, przekroj } : p;
  });
  const pole = (klucz: KluczWymiaru, nazwa: ReactNode) => {
    const [min, max] = granice(biezacy, klucz);
    return (
      <Pole
        key={klucz} nazwa={nazwa} jednostka="mm" wartosc={wymiar(biezacy, klucz)} miejsca={0} krok={10} min={min} max={max}
        blad={bledy?.get(klucz)} uwagi={`przekroj.${klucz}`} onZmiana={(v) => wpisz(klucz, v)}
      />
    );
  };

  return (
    <>
      <div className={css.calaSzerokosc}><WyborKsztaltu wartosc={idKsztaltu(s)} onZmiana={(id) => zmienRaz((p) => zPrzekrojem(p, nowyKsztalt(p.przekroj, id)))} onDowolny={() => useWidok.setState({ strona: 'klocki' })} /></div>
      {skad ? (
        <>
          <Segmenty nazwa="Wymiary nowego kształtu" wartosc={skad.wymiary ?? ''} opcje={WYMIARY} onZmiana={(v) => zmienRaz((p) => zPrzekrojem(p, przelaczWymiary(p.przekroj, v === 'typowe' ? v : 'beton')))} />
          {skad.komunikat ? <p className={css.dopisek}>{skad.komunikat}</p> : null}
        </>
      ) : null}
      <WymiaryPrzekroju
        przekroj={s} onKoniec={zakonczGest}
        onZmiana={(klucz, v, krok) => edytuj(`przekroj:${klucz}`, zPrzekroju((p) => zWymiarem(p, klucz, przeciagnietyWymiar(p, klucz, v, krok))))}
      />
      {glowna && drugi?.[0] === 'h' ? (
        <ZapisRazem
          nazwa="Szerokość i wysokość" znaki={ZNAKI.wymiary} czytaj={(tekst) => czytajWymiary(tekst, { b: granice(s, glowna[0]), h: granice(s, 'h') })}
          zmiana={({ b, h }) => zPrzekroju((p) => zWymiarem(zWymiarem(p, glowna[0], b), 'h', h))}
        >
          {pole(glowna[0], <Dymek tresc="Oba wymiary naraz: 25x45"><span>{glowna[1]}</span></Dymek>)}
          {pole(...drugi)}
        </ZapisRazem>
      ) : null}
      {(drugi?.[0] === 'h' ? reszta : POLA[idKsztaltu(s)]).map(([klucz, nazwa]) => pole(klucz, nazwa))}
      {s.ksztalt === 'katowy' ? (
        <>
          <Segmenty nazwa="Położenie półki" wartosc={s.polka} opcje={POLKI} onZmiana={(polka) => zmienRaz((p) => zPrzekrojem(p, { ...s, polka }))} />
          <Zaznacznik nazwa="Usztywniony stropem" wartosc={s.usztywniony} uwagi="przekroj.usztywniony" onZmiana={(usztywniony) => zmienRaz(zPrzekroju(() => ({ ...s, usztywniony })))} />
        </>
      ) : null}
      {bezPolek ? <Przyciski>{porownaj}</Przyciski> : (
        <Wiecej key={s.ksztalt} nazwa={CO_RZADSZE[s.ksztalt] ?? 'Pręty w półkach'} obok={porownaj} pola={['zbrojenie.polki', ...(RZADSZE[s.ksztalt] ?? []).map(([klucz]) => `przekroj.${klucz}`)]}>
          {(RZADSZE[s.ksztalt] ?? []).map(([klucz, nazwa]) => pole(klucz, nazwa))}
          {s.ksztalt === 'katowy' ? <Przycisk znak={FlipHorizontal2} onClick={() => zmienRaz(zPrzekroju(() => ({ ...s, strona: s.strona === 'prawa' ? 'lewa' : 'prawa' })))}>Przełóż półkę na drugą stronę</Przycisk> : null}
          <PretyWPolkach />
          {informacje}
        </Wiecej>
      )}
      {bezPolek ? informacje : null}
    </>
  );
}

const NAZWA_STRONY = { dol: 'Pręty dolne', gora: 'Pręty górne' } as const;
const OPCJE_SREDNIC = SREDNICE.map((d) => ({ wartosc: String(d), etykieta: `⌀${d}` }));

/** Gdzie leżą pręty i co trzyma półki. Pytamy tylko o te strony, po których jest półka i są pręty. */
function PretyWPolkach() {
  const zPlyty = useUklad((q) => q.pret?.zPretamiPlyty === true);
  const { przekroj, zbrojenie } = useProjekt((s) => s.projekt);
  const zmien = (z: Partial<Projekt['zbrojenie']>) => (p: Projekt): Projekt => ({ ...p, zbrojenie: { ...p.zbrojenie, ...z } });
  const { polki } = zbrojenie;
  const skrzynka = przekroj.ksztalt === 'skrzynkowy';
  const wPrzekroju = geometriaPrzekroju(przekroj).polki;
  const strony = wPrzekroju.map((p) => p.strona).filter((strona) => zbrojenie.prety.some((g) => g.polozenie === strona));
  const zmienPolki = (z: Partial<NonNullable<typeof polki>>) => zmien({ polki: { srednica: 8, rozstaw: 150, zamkniete: true, ...polki, ...z } });
  return (
    <>
      {strony.map((strona) => {
        const wPolce = zbrojenie.prety.filter((g) => g.polozenie === strona).map((g) => g.zasieg === 'polka');
        const mieszane = wPolce.includes(true) && wPolce.includes(false);
        return (
          <PoleWyboru
            key={strona} nazwa={NAZWA_STRONY[strona]} wartosc={mieszane ? 'rozne' : wPolce[0] ? 'polka' : 'srodnik'}
            opcje={[
              { wartosc: 'srodnik', etykieta: skrzynka ? 'W ściankach' : 'W środniku' }, { wartosc: 'polka', etykieta: skrzynka ? 'W całej płycie' : 'W całej półce' },
              ...(mieszane ? [{ wartosc: 'rozne', etykieta: 'Różnie' }] : []),
            ]}
            onZmiana={(zasieg) => {
              if (zasieg !== 'rozne') zmienRaz(zmien({ prety: zbrojenie.prety.map((g) => (g.polozenie === strona ? { ...g, zasieg: zasieg === 'polka' ? 'polka' : 'srodnik' } : g)) }));
            }}
          />
        );
      })}
      <Zaznacznik nazwa={skrzynka ? 'Zbrojenie płyt w poprzek' : 'Zbrojenie półek w poprzek'} wartosc={polki !== null} uwagi="zbrojenie.polki" onZmiana={(tak) => zmienRaz(tak ? zmienPolki({}) : zmien({ polki: null }))} />
      {polki ? (
        <>
          <PoleWyboru nazwa="Średnica" wartosc={String(polki.srednica)} opcje={OPCJE_SREDNIC} onZmiana={(d) => zmienRaz(zmienPolki({ srednica: Number(d) }))} />
          <Pole nazwa="Rozstaw" jednostka="mm" wartosc={polki.rozstaw} miejsca={0} krok={10} krokDuzy={50} {...zGranic('rozstaw')} onZmiana={(rozstaw) => edytuj('polki:rozstaw', zmienPolki({ rozstaw }))} />
          <Zaznacznik nazwa="Zamknięte strzemiona" wartosc={polki.zamkniete} onZmiana={(zamkniete) => zmienRaz(zmienPolki({ zamkniete }))} />
          {zPlyty ? <p className={css.dopisek}>Płyta potrzebuje tu {liczba(polki.zginaniePlyty ?? 0, 'pole')} cm²/m prętów na własne zginanie. Są doliczone.</p> : <Zaznacznik
            nazwa="Dolicz zginanie płyty" wartosc={polki.zginaniePlyty !== undefined}
            onZmiana={(tak) => {
              const { zginaniePlyty: _, ...bez } = polki;
              // Zaczynamy od najmniejszego zbrojenia płyty, 0,13% z 9.2.1.1(1).
              zmienRaz(zmien({ polki: tak ? { ...bez, zginaniePlyty: Math.ceil(0.13 * Math.max(...wPrzekroju.map((p) => p.grubosc))) / 10 } : bez }));
            }}
          />}
          {zPlyty || polki.zginaniePlyty === undefined ? null : (
            <Pole
              nazwa={<Dymek tresc="Tyle prętów w poprzek belki potrzebuje sama płyta, w jednej warstwie. Te same pręty trzymają półkę przy środniku."><span>Pręty na zginanie płyty</span></Dymek>}
              jednostka="cm²/m" wartosc={polki.zginaniePlyty} miejsca={2} krok={0.1} krokDuzy={1} {...zGranic('zginaniePlyty')} onZmiana={(zginaniePlyty) => edytuj('polki:zginaniePlyty', zmienPolki({ zginaniePlyty }))}
            />
          )}
        </>
      ) : null}
    </>
  );
}
