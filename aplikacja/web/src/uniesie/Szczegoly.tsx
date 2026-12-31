/** Co byłoby następne, co trzeba sprawdzić i co program przyjął. Na końcu rzadziej zmieniane części pytania. */
import type { Projekt } from '@strzemie/silnik';
import { OPCJE_POCHODZENIA } from '../dane/opisy.ts';
import { Pole, PoleWyboru, Zaznacznik } from '../dane/pola.tsx';
import { liczba, zJednostka } from '../format.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import type { WynikUniesie, ZadanieUniesie } from './licz.ts';
import { balkon, miejsce, odcinek, type Kategoria } from './pytanie.ts';
import { useUniesie } from './stan.ts';
import css from './uniesie.module.css';
import { MASA_OSOBY, zdanieNastepnego } from './zdania.ts';

const UZYTKOWE = ['A', 'B', 'C', 'D', 'E', 'F', 'Gp', 'H'] as const satisfies readonly Kategoria[];

const KATEGORIE = UZYTKOWE.flatMap((wartosc) => OPCJE_POCHODZENIA.flatMap((o) => (o.wartosc === wartosc ? [{ wartosc, etykieta: o.etykieta }] : [])));

const NAJKROTSZY = 0.05;

const zmien = useUniesie.setState;

export function Szczegoly({ projekt, zadanie: { pytanie }, wynik: { glowna, zalozenia } }: { projekt: Projekt; zadanie: ZadanieUniesie; wynik: WynikUniesie }) {
  const stan = useUniesie();
  const { od, do: dokad } = odcinek(stan, projekt);
  const L = projekt.belka.dlugosc;
  const nastepne = glowna.rodzaj === 'uniesie' ? zdanieNastepnego(glowna, projekt) : null;
  const zastrzezenia = glowna.rodzaj === 'nieDaSiePoliczyc' ? [] : glowna.zastrzezenia;
  const polozenieKonca = (nazwa: string, wartosc: number, min: number, max: number, zmiana: (v: number) => { od: number; do: number }) => (
    <Pole nazwa={nazwa} jednostka="m" wartosc={wartosc} miejsca={2} krok={0.05} krokDuzy={0.5} min={min} max={max} onZmiana={(v) => zmien({ odcinek: zmiana(v) })} />
  );
  return (
    <div className={css.szczegoly}>
      {nastepne ? <p><Tekst>{nastepne}</Tekst></p> : null}
      <Lista tytul="Sprawdź na belce" zdania={zastrzezenia.map((s) => s.opis)} />
      <Lista tytul={zalozenia.length > 0 ? 'W ostrożnym wyniku przyjęto' : 'Program przyjął'} zdania={[...zalozenia, ...przyjete(projekt, pytanie)]} />
      <div className={css.pola}>
        <Zaznacznik nazwa="Licz także ugięcie i rysy" wartosc={stan.zUgieciem} onZmiana={(zUgieciem) => zmien({ zUgieciem })} />
        {pytanie.pochodzenie.rodzaj === 'uzytkowe' ? (
          <PoleWyboru nazwa="Rodzaj miejsca" wartosc={stan.kategoria ?? kategoriaProjektu(projekt)} opcje={KATEGORIE} onZmiana={(kategoria) => zmien({ kategoria })} />
        ) : null}
        {miejsce(stan, projekt) === 'punkt' ? null : (
          <>
            {polozenieKonca('Od', od, 0, dokad - NAJKROTSZY, (v) => ({ od: v, do: dokad }))}
            {polozenieKonca('Do', dokad, od + NAJKROTSZY, L, (v) => ({ od, do: v }))}
          </>
        )}
        <Pole nazwa="Obok osi belki" jednostka="mm" wartosc={stan.mimosrod} miejsca={0} krok={10} min={-5000} max={5000} onZmiana={(mimosrod) => zmien({ mimosrod })} />
      </div>
    </div>
  );
}

function Lista({ tytul, zdania }: { tytul: string; zdania: readonly string[] }) {
  if (zdania.length === 0) return null;
  return (
    <section>
      <h2>{tytul}</h2>
      <ul className={css.lista}>{zdania.map((z) => <li key={z}><Tekst>{z}</Tekst></li>)}</ul>
    </section>
  );
}

/** Tak samo wybiera silnik, gdy pytanie nie podaje rodzaju. */
const kategoriaProjektu = ({ obciazenia }: Projekt): Kategoria => obciazenia.flatMap((o) => KATEGORIE.find((k) => k.wartosc === o.dzialanie)?.wartosc ?? [])[0] ?? 'A';

function przyjete(p: Projekt, { obciazenie, pochodzenie }: ZadanieUniesie['pytanie']): string[] {
  const { gammaQ, gammaGsup } = p.parametry;
  return [
    `Współczynnik bezpieczeństwa obciążenia ${liczba(pochodzenie.rodzaj === 'stale' ? gammaGsup : gammaQ, 'bezwymiarowa')}.`,
    ...(pochodzenie.rodzaj === 'uzytkowe' && obciazenie.rodzaj === 'powierzchniowe' ? [`Człowiek waży ${MASA_OSOBY} kg.`] : []),
    ...(pochodzenie.rodzaj === 'sprzet' && balkon(p) ? ['Wiatru, który napiera na panele, program nie liczy.'] : []),
    ...(obciazenie.rodzaj === 'powierzchniowe' ? [`Belka zbiera obciążenie z pasa ${zJednostka(obciazenie.szerokosc, 'polozenie')}.`] : []),
  ];
}
