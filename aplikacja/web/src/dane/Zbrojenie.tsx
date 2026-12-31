import { memo, type ReactNode } from 'react';
import { DOMYSLNE, type GrupaPretow, type StrefaStrzemion, zGranic } from '@strzemie/silnik';
import { Plus } from 'lucide-react';
import { liczba, zJednostka } from '../format.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { Dodaj, Dymek, Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import { ZnakPretow } from '../ui/znaki.tsx';
import { LIMITY, MIN_ODCINEK_M, bez, dodaj, dodajPrety, dodajStrzemiona, edytuj, zmienPrety, zmienRaz, zmienStrzemiona, zmienZbrojenie } from './edycja.ts';
import { NAZWA_POLOZENIA, SREDNICE, poleGrupy } from './opisy.ts';
import { Element, Liczba, Pole, PoleWyboru, Wiecej, ZPowrotem, useZaznaczony } from './pola.tsx';
import { czytajPrety, czytajStrzemiona, ZNAKI } from './zapis-razem.ts';
import { ZapisRazem } from './ZapisRazem.tsx';
import css from './dane.module.css';

const POLOZENIA = (['dol', 'gora', 'bok'] as const).map((wartosc) => ({ wartosc, etykieta: NAZWA_POLOZENIA[wartosc] }));

export default function Zbrojenie() {
  const { otulina, odchylkaOtuliny, prety, strzemiona } = useProjekt((s) => s.projekt.zbrojenie);
  const L = useProjekt((s) => s.projekt.belka.dlugosc);
  const zaznaczonePrety = useZaznaczony('prety');
  const zaznaczonaStrefa = useZaznaczony('strzemiona');
  return (
    <>
      <ul className={css.lista} aria-label="Pręty podłużne">
        {prety.map((g, i) => <WierszPretow key={g.id} g={g} nr={i} L={L} zaznaczony={g.id === zaznaczonePrety} />)}
      </ul>
      <Przyciski>
        {prety.length < LIMITY.prety ? <Przycisk znak={Plus} onClick={() => dodaj('prety', dodajPrety)}><Dodaj />Pręty</Przycisk> : null}
        {prety.length > 0 ? <Przycisk znak={ZnakPretow} onClick={() => useWidok.setState({ strona: 'prety' })}>Rozrysuj</Przycisk> : null}
      </Przyciski>
      {prety.length < LIMITY.prety ? null : <p className={css.dopisek}>To już {LIMITY.prety} grupy prętów, więcej nie można dodać.</p>}

      <div className={css.podtytul}>
        <h3>Strzemiona{strzemiona.length > 0 ? ', m' : ''}</h3>
        {strzemiona.length > 0 ? <span className={css.kolumnaRozstawu}>co, mm</span> : null}
      </div>
      <ul className={css.lista} aria-label="Strefy strzemion">
        {strzemiona.map((s, i) => <WierszStrefy key={s.id} s={s} nr={i} L={L} zaznaczony={s.id === zaznaczonaStrefa} />)}
      </ul>
      {strzemiona.length < LIMITY.strzemiona ? (
        <Przycisk znak={Plus} onClick={() => dodaj('strzemiona', dodajStrzemiona)}><Dodaj />Strefa strzemion</Przycisk>
      ) : null}
      <Pole
        nazwa={<Dymek tresc="Warstwa betonu od krawędzi do strzemienia. Chroni stal przed korozją i ogniem."><span>Otulina</span></Dymek>} jednostka="mm" wartosc={otulina} miejsca={0} krok={5} {...zGranic('otulina')} uwagi="zbrojenie.otulina"
        onZmiana={(v) => edytuj('otulina', zmienZbrojenie({ otulina: v }))}
      />
      <Wiecej nazwa="Odchyłka otuliny" pola={['zbrojenie.odchylkaOtuliny']}>
        <ZPowrotem zmienione={odchylkaOtuliny !== undefined} domyslna={zJednostka(DOMYSLNE.odchylkaOtuliny, 'wymiar')} onPowrot={() => zmienRaz((p) => ({ ...p, zbrojenie: bez(p.zbrojenie, 'odchylkaOtuliny') }))}>
          <Pole
            nazwa={<Dymek tresc="O tyle otulina na budowie może wyjść mniejsza od podanej."><span>Odchyłka otuliny</span></Dymek>} jednostka="mm" uwagi="zbrojenie.odchylkaOtuliny"
            wartosc={odchylkaOtuliny ?? DOMYSLNE.odchylkaOtuliny} miejsca={0} krok={1} krokDuzy={5} {...zGranic('odchylka')}
            onZmiana={(v) => edytuj('odchylkaOtuliny', zmienZbrojenie({ odchylkaOtuliny: v }))}
          />
        </ZPowrotem>
      </Wiecej>
    </>
  );
}

/** Połowa wiersza z polem. Dymek ma tylko pierwszy wiersz, bo następne wpisuje się tak samo. */
function Podpowiedz({ tresc, children }: { tresc: string | null; children: ReactNode }) {
  const pole = <div className={css.polowa}>{children}</div>;
  return tresc === null ? pole : <Dymek tresc={tresc}>{pole}</Dymek>;
}

/** Średnica z handlu. Belka z pliku może mieć inną, więc dopisujemy ją do listy. */
function Srednica({ nazwa, wartosc, onZmiana }: { nazwa: string; wartosc: number; onZmiana: (v: number) => void }) {
  const lista = SREDNICE.some((d) => d === wartosc) ? SREDNICE : [...SREDNICE, wartosc].sort((a, b) => a - b);
  return (
    <div className={css.polowa} data-tylko-tab="">
      <Wybor nazwa={nazwa} wartosc={String(wartosc)} opcje={lista.map((d) => ({ wartosc: String(d), etykieta: `⌀${liczba(d, 'wymiar')}` }))} onZmiana={(v) => onZmiana(Number(v))} />
    </div>
  );
}

const WierszPretow = memo(function WierszPretow({ g, nr, L, zaznaczony }: { g: GrupaPretow; nr: number; L: number; zaznaczony: boolean }) {
  const zmien = (pole: string, z: Partial<GrupaPretow>) => edytuj(`prety:${g.id}:${pole}`, zmienPrety(g.id, z));
  const warstwa = g.polozenie === 'bok' || g.warstwa === 1 ? '' : `, warstwa ${g.warstwa}`;
  const gdzie = `${NAZWA_POLOZENIA[g.polozenie]}${warstwa}`;
  return (
    <Element
      zaznaczenie={{ rodzaj: 'prety', id: g.id }}
      zaznaczony={zaznaczony}
      miejsce={`zbrojenie.prety.${nr}`}
      nazwa={g.warstwa > 1 && g.polozenie !== 'bok' ? `${NAZWA_POLOZENIA[g.polozenie]} ${g.warstwa}` : NAZWA_POLOZENIA[g.polozenie]}
      opis={`${gdzie}: ${g.liczba}⌀${g.srednica}, od ${zJednostka(g.odX, 'polozenie')} do ${zJednostka(g.doX, 'polozenie')}`}
      pola={(
        <ZapisRazem
          nazwa={`${gdzie}, liczba i średnica`} znaki={ZNAKI.prety} czytaj={czytajPrety}
          zmiana={({ liczba: ile, srednica }) => zmienPrety(g.id, { liczba: g.polozenie === 'bok' ? Math.ceil(ile / 2) * 2 : ile, srednica })}
        >
          <Podpowiedz tresc={nr === 0 ? 'Liczba i średnica naraz: 3fi16' : null}>
            <Liczba nazwa={`${gdzie}, liczba prętów`} jednostka="" wartosc={g.liczba} miejsca={0} krok={g.polozenie === 'bok' ? 2 : 1} krokDuzy={g.polozenie === 'bok' ? 2 : 1} min={g.polozenie === 'bok' ? 2 : 1} max={20} onZmiana={(liczbaPretow) => zmien('liczba', { liczba: g.polozenie === 'bok' ? Math.ceil(liczbaPretow / 2) * 2 : liczbaPretow })} />
          </Podpowiedz>
          <Srednica nazwa={`${gdzie}, średnica w mm`} wartosc={g.srednica} onZmiana={(srednica) => zmienRaz(zmienPrety(g.id, { srednica }))} />
        </ZapisRazem>
      )}
      usunNazwa="Usuń pręty"
    >
      <PoleWyboru
        nazwa="Położenie" wartosc={g.polozenie} opcje={POLOZENIA}
        onZmiana={(polozenie) => zmienRaz(zmienPrety(g.id, { polozenie, liczba: polozenie === 'bok' ? Math.min(Math.ceil(g.liczba / 2) * 2, 20) : g.liczba }))}
      />
      {g.polozenie === 'bok' ? null : (
        <Pole nazwa="Warstwa od krawędzi" jednostka="" wartosc={g.warstwa} miejsca={0} krok={1} krokDuzy={1} {...zGranic('warstwaPretow')} onZmiana={(warstwaNowa) => zmien('warstwa', { warstwa: warstwaNowa })} />
      )}
      <div className={css.wartosc}><span className={css.etykieta}>Pole</span><span className={css.wynik}>{zJednostka(poleGrupy(g), 'pole')}</span></div>
      <Pole nazwa="Początek" jednostka="m" wartosc={g.odX} miejsca={2} krok={0.05} krokDuzy={0.5} min={0} max={g.doX - MIN_ODCINEK_M} onZmiana={(odX) => zmien('odX', { odX })} />
      <Pole nazwa="Koniec" jednostka="m" wartosc={g.doX} miejsca={2} krok={0.05} krokDuzy={0.5} min={g.odX + MIN_ODCINEK_M} max={L} onZmiana={(doX) => zmien('doX', { doX })} />
    </Element>
  );
});

const WierszStrefy = memo(function WierszStrefy({ s, nr, L, zaznaczony }: { s: StrefaStrzemion; nr: number; L: number; zaznaczony: boolean }) {
  const zmien = (pole: string, z: Partial<StrefaStrzemion>) => edytuj(`strzemiona:${s.id}:${pole}`, zmienStrzemiona(s.id, z));
  const zasieg = `${liczba(s.odX, 'polozenie')}–${zJednostka(s.doX, 'polozenie')}`;
  return (
    <Element
      zaznaczenie={{ rodzaj: 'strzemiona', id: s.id }}
      zaznaczony={zaznaczony}
      miejsce={`zbrojenie.strzemiona.${nr}`}
      nazwa={<span className="liczby">{liczba(s.odX, 'polozenie')}–{liczba(s.doX, 'polozenie')}</span>}
      opis={`Strzemiona ${zasieg}: ⌀${s.srednica} co ${s.rozstaw} mm`}
      pola={(
        <ZapisRazem nazwa={`Strzemiona ${zasieg}, średnica i rozstaw`} znaki={ZNAKI.strzemiona} czytaj={czytajStrzemiona} zmiana={(z) => zmienStrzemiona(s.id, z)}>
          <Srednica nazwa={`Strzemiona ${zasieg}, średnica w mm`} wartosc={s.srednica} onZmiana={(srednica) => zmienRaz(zmienStrzemiona(s.id, { srednica }))} />
          <Podpowiedz tresc={nr === 0 ? 'Średnica i rozstaw naraz: 6co200' : null}>
            <Liczba nazwa={`Strzemiona ${zasieg}, rozstaw`} jednostka="mm" bezJednostki wartosc={s.rozstaw} miejsca={0} krok={10} krokDuzy={50} {...zGranic('rozstaw')} onZmiana={(rozstaw) => zmien('rozstaw', { rozstaw })} />
          </Podpowiedz>
        </ZapisRazem>
      )}
      usunNazwa="Usuń strefę"
    >
      <Pole nazwa="Liczba ramion" jednostka="" wartosc={s.ramiona} miejsca={0} krok={1} krokDuzy={1} {...zGranic('ramiona')} onZmiana={(ramiona) => zmien('ramiona', { ramiona })} />
      <Pole nazwa="Początek" jednostka="m" wartosc={s.odX} miejsca={2} krok={0.05} krokDuzy={0.5} min={0} max={s.doX - MIN_ODCINEK_M} onZmiana={(odX) => zmien('odX', { odX })} />
      <Pole nazwa="Koniec" jednostka="m" wartosc={s.doX} miejsca={2} krok={0.05} krokDuzy={0.5} min={s.odX + MIN_ODCINEK_M} max={L} onZmiana={(doX) => zmien('doX', { doX })} />
    </Element>
  );
});
