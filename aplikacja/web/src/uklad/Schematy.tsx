/** Lista schematów. Jest też kluczem kombinacji: przy wskazanym miejscu obwiedni każdy wiersz mówi, z jakim mnożnikiem działa. */
import { Menu } from '@base-ui/react/menu';
import { Fragment, useState } from 'react';
import { Calculator, ChevronRight, CloudSnow, CopyPlus, Plus, RotateCcw, Trash2, TriangleAlert } from 'lucide-react';
import type { IdOddzialywania } from '@strzemie/silnik';
import { jestZKlimatu, type SkladnikKombinacji, type Uklad } from '@strzemie/uklady';
import { OPCJE_POCHODZENIA } from '../dane/opisy.ts';
import { ZNAK_OBCIAZENIA } from '../dane/ikony.tsx';
import { NazwaUkladu } from '../klimat/NazwaUkladu.tsx';
import { otworzKlimat } from '../klimat/stan.ts';
import { zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { Dodaj, NAKLADKA, Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakWykresow } from '../ui/znaki.tsx';
import { polozObciazenie } from './gesty.ts';
import { PoleWyboruUkladu } from './Pola.tsx';
import {
  czynne, dodajSchemat, grupaPochodzenia, jestPoprawiony, mnoznikSlownie, nazwijSchemat, powodNieaktualnegoKlimatu, powielSchemat, schematy, usunSchemat, wrocDoPoliczonego, zmienPochodzenie, zObwiednia, type Schemat,
} from '@strzemie/edycja/schematy';
import { rysowanie, ustaw, Z_OBWIEDNIA, type Pokaz } from './stan.ts';
import { useSklad, useWidziany } from './useWidziany.ts';
import { podjedzGdyTrzeba } from './widok.ts';
import { ogrzejWszystkie } from '@strzemie/edycja/wymuszenia';
import css from './schematy.module.css';
import cssDanych from '../dane/dane.module.css';
import cssPaska from './pasek.module.css';

/** Wybór z listy pokazuje się na rysunku albo na wykresach, a w tabelach nie ma go gdzie pokazać. */
export function pokaz(co: Pokaz): void {
  ustaw({ pokaz: co, wykres: rysowanie().wykres ?? 'M', zaznaczone: null, wskazane: null, narzedzie: null, od: null });
  useWidok.setState((s) => (s.widok === 'obliczenia' ? { widok: '3d' } : {}));
  podjedzGdyTrzeba();
}

export function policzObwiednie(): void {
  zmienUklad(zObwiednia);
  pokaz('obwiednia');
  ustaw(Z_OBWIEDNIA);
}

export function Schematy({ u }: { u: Uklad }) {
  const { co, wynik } = useWidziany(u);
  const sklad = useSklad(u, wynik);
  const lista = schematy(u);
  const dzialaja = sklad && new Map(czynne(u, sklad).map((s) => [s.przypadek, s]));
  const [otwarte, ustawOtwarte] = useState<ReadonlySet<string>>(new Set());

  const przelacz = (symbol: string) => ustawOtwarte((s) => {
    const t = new Set(s);

    if (!t.delete(symbol)) t.add(symbol);

    return t;
  });

  const nieaktualny = powodNieaktualnegoKlimatu(u);
  const wybrany = typeof co === 'object' ? lista.find((s) => s.p.id === co.schemat) : undefined;
  const wiersz = (s: Schemat) => <WierszSchematu key={s.p.id} u={u} s={s} d={dzialaja?.get(s.p.id)} jestKombinacja={dzialaja !== null} wybrany={wybrany === s} />;

  return (
    <section className={css.schematy} aria-label="Schematy">
      <ul>
        <li><button type="button" className={css.wiersz} aria-pressed={co === 'obwiednia'} onClick={() => pokaz('obwiednia')}><ZnakWykresow className={css.znak} strokeWidth={1.75} aria-hidden /><span className={css.nazwa}>Obwiednia</span></button></li>
        {zwiniete(lista).map(({ glowny, reszta }) => {
          if (reszta.length === 0) return wiersz(glowny);
          const wszystkie = [glowny, ...reszta];
          const rozwiniete = otwarte.has(glowny.symbol);
          const widoczne = rozwiniete ? wszystkie : wszystkie.filter((s) => s === wybrany || dzialaja?.has(s.p.id));

          return (
            <Fragment key={glowny.p.id}>
              {widoczne.map(wiersz)}
              <li><button type="button" className={css.wiersz} aria-expanded={rozwiniete} onClick={() => przelacz(glowny.symbol)}><ChevronRight className={css.strzalka} size={16} aria-hidden /><span className={css.nazwa}>{rozwiniete ? `Zwiń ${zakres(wszystkie)}` : widoczne.length > 0 ? `Pozostałe z ${zakres(wszystkie)}` : zakres(wszystkie)}</span></button></li>
            </Fragment>
          );
        })}
      </ul>
      {nieaktualny ? <p className={css.uwaga}><TriangleAlert size={16} aria-hidden /><span>Śnieg i wiatr są sprzed zmiany ramy. {nieaktualny}</span></p> : null}
      {wybrany ? <PolaSchematu u={u} s={wybrany} /> : null}
      <div className={css.dodaj}><Przyciski><NowySchemat /><Przycisk znak={CloudSnow} onClick={() => otworzKlimat()}>Śnieg i wiatr</Przycisk></Przyciski></div>
    </section>
  );
}

const NAJWIECEJ_WIERSZY = 4;

function zwiniete(lista: readonly Schemat[]): { glowny: Schemat; reszta: Schemat[] }[] {
  const rodziny = Map.groupBy(lista, (s) => (s.p.grupa === undefined ? s.p.id : `${grupaPochodzenia(s.p.dzialanie)} ${s.p.grupa}`));

  return [...rodziny.values()].flatMap((s) => (s.length > NAJWIECEJ_WIERSZY ? [{ glowny: s[0]!, reszta: s.slice(1) }] : s.map((glowny) => ({ glowny, reszta: [] }))));
}

const zakres = (s: readonly Schemat[]): string => `${s[0]!.symbol} do ${s.at(-1)!.symbol}`;

function WierszSchematu({ u, s, d, jestKombinacja, wybrany }: { u: Uklad; s: Schemat; d: SkladnikKombinacji | undefined; jestKombinacja: boolean; wybrany: boolean }) {
  return (
    <li>
      <button type="button" className={css.wiersz} aria-pressed={wybrany} data-dziala={jestKombinacja ? (d ? 'tak' : 'nie') : undefined} onClick={() => pokaz({ schemat: s.p.id })}>
        <span className={css.symbol}>{s.symbol}</span>
        <span className={css.nazwa}><NazwaUkladu>{s.nazwa}</NazwaUkladu></span>
        {jestPoprawiony(u, s.p) ? <span className={css.wlasny}>własny</span> : null}
        {d ? <span className={css.mnoznik}><span className="tylko-czytnik">mnożnik </span>{mnoznikSlownie(d.mnoznik)}{d.prety ? <small> część</small> : null}</span> : null}
        <ChevronRight className={css.dalej} size={16} aria-hidden />
      </button>
    </li>
  );
}

const NOWE: readonly { dzialanie: IdOddzialywania; nazwa: string }[] = [{ dzialanie: 'G', nazwa: 'Stałe' }, { dzialanie: 'B', nazwa: 'Użytkowe' }, { dzialanie: 'snieg', nazwa: 'Śnieg' }, { dzialanie: 'wiatr', nazwa: 'Wiatr' }, { dzialanie: 'temperatura', nazwa: 'Temperatura' }, { dzialanie: 'wyjatkowe', nazwa: 'Wyjątkowe, na przykład uderzenie' }];

function NowySchemat() {
  const dodaj = (dzialanie: IdOddzialywania) => {
    let id = '';
    zmienUklad((u) => {
      const w = dodajSchemat(u, dzialanie);
      ({ id } = w);

      return w.u;
    });
    pokaz({ schemat: id });
  };

  return (
    <Menu.Root>
      <Menu.Trigger render={<Przycisk znak={Plus} rozwija><Dodaj />Schemat</Przycisk>} />
      <Menu.Portal>
        <Menu.Positioner className={NAKLADKA.warstwa} positionMethod="fixed" sideOffset={4} align="start">
          <Menu.Popup className={NAKLADKA.menu}>{NOWE.map((n) => <Menu.Item key={n.dzialanie} className={NAKLADKA.pozycja} onClick={() => dodaj(n.dzialanie)}>{n.nazwa}</Menu.Item>)}</Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function PolaSchematu({ u, s: { p, symbol, nazwa } }: { u: Uklad; s: Schemat }) {
  if (p.ciezarWlasny) return null;
  const puste = !u.obciazenia.some((o) => o.przypadek === p.id);
  const policzony = jestZKlimatu(p);

  return (
    <section className={cssPaska.zaznaczone} aria-label={`Schemat ${symbol}`}>
      {policzony ? null : (
        <>
          <div className={cssDanych.poleWyboru}>
            <label className={cssDanych.etykieta} htmlFor="nazwa-schematu">Nazwa</label>
            <input id="nazwa-schematu" key={p.id} className={cssDanych.tekst} value={p.nazwa} placeholder={nazwa} maxLength={80} onChange={(e) => zmienUklad((q) => nazwijSchemat(q, p.id, e.target.value), `schemat:${p.id}`)} onBlur={zakonczGestUkladu} />
          </div>
          <PoleWyboruUkladu<IdOddzialywania> nazwa="Pochodzenie" wartosc={p.dzialanie} opcje={OPCJE_POCHODZENIA} onZmiana={(d) => zmienUklad((q) => zmienPochodzenie(q, p.id, d))} />
        </>
      )}
      <Przyciski>
        {policzony ? <Przycisk znak={Calculator} onClick={() => otworzKlimat(p.id)}>Skąd te liczby</Przycisk> : null}
        {jestPoprawiony(u, p) ? <Przycisk znak={RotateCcw} onClick={() => zmienUklad((q) => wrocDoPoliczonego(q, p.id))}>Wróć do policzonego</Przycisk> : null}
        {puste && p.dzialanie === 'temperatura' ? <Przycisk znak={ZNAK_OBCIAZENIA.temperatura} wariant="glowny" onClick={() => polozObciazenie(ogrzejWszystkie(u, p.id))}>Ogrzej wszystkie pręty</Przycisk>
          : puste ? <Przycisk znak={ZNAK_OBCIAZENIA.liniowe} wariant="glowny" onClick={() => ustaw({ narzedzie: 'rozlozone', zaznaczone: null })}>Połóż obciążenie</Przycisk>
          : <Przycisk znak={CopyPlus} onClick={() => { let id = ''; zmienUklad((q) => {
            const w = powielSchemat(q, p.id);
            ({ id } = w);

            return w.u;
          }); pokaz({ schemat: id }); }}>Powiel</Przycisk>}
        <Przycisk znak={Trash2} onClick={() => { zmienUklad((q) => usunSchemat(q, p.id)); pokaz('obwiednia'); }}>Usuń schemat</Przycisk>
      </Przyciski>
    </section>
  );
}
