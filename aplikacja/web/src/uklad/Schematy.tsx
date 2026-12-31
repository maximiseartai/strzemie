/** Lista schematów. Jest też kluczem kombinacji: przy wskazanym miejscu obwiedni każdy wiersz mówi, z jakim mnożnikiem działa. */
import { Menu } from '@base-ui/react/menu';
import { CopyPlus, Plus, Trash2 } from 'lucide-react';
import type { IdOddzialywania } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { OPCJE_POCHODZENIA } from '../dane/opisy.ts';
import { ZNAK_OBCIAZENIA } from '../dane/ikony.tsx';
import { zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { Dodaj, NAKLADKA, Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakWykresow } from '../ui/znaki.tsx';
import { PoleWyboruUkladu } from './Pola.tsx';
import { czynne, dodajSchemat, mnoznikSlownie, nazwijSchemat, powielSchemat, schematy, usunSchemat, zmienPochodzenie, zObwiednia, type Schemat } from './schematy.ts';
import { rysowanie, ustaw, Z_OBWIEDNIA, type Pokaz } from './stan.ts';
import { useSklad, useWidziany } from './useWidziany.ts';
import { podjedzGdyTrzeba } from './widok.ts';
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
  const wybrany = typeof co === 'object' ? lista.find((s) => s.p.id === co.schemat) : undefined;

  return (
    <section className={css.schematy} aria-label="Schematy">
      <ul>
        <li><button type="button" className={css.wiersz} aria-pressed={co === 'obwiednia'} onClick={() => pokaz('obwiednia')}><ZnakWykresow className={css.znak} strokeWidth={1.75} aria-hidden /><span className={css.nazwa}>Obwiednia</span></button></li>
        {lista.map((s) => {
          const d = dzialaja?.get(s.p.id);

          return (
            <li key={s.p.id}>
              <button type="button" className={css.wiersz} aria-pressed={wybrany === s} data-dziala={dzialaja ? (d ? 'tak' : 'nie') : undefined} onClick={() => pokaz({ schemat: s.p.id })}>
                <span className={css.symbol}>{s.symbol}</span>
                <span className={css.nazwa}>{s.nazwa}</span>
                {d ? <span className={css.mnoznik}><span className="tylko-czytnik">mnożnik </span>{mnoznikSlownie(d.mnoznik)}{d.prety ? <small> część</small> : null}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
      {wybrany ? <PolaSchematu u={u} s={wybrany} /> : null}
      <div className={css.dodaj}><NowySchemat /></div>
    </section>
  );
}

const NOWE: readonly { dzialanie: IdOddzialywania; nazwa: string }[] = [{ dzialanie: 'G', nazwa: 'Stałe' }, { dzialanie: 'B', nazwa: 'Użytkowe' }, { dzialanie: 'snieg', nazwa: 'Śnieg' }, { dzialanie: 'wiatr', nazwa: 'Wiatr' }];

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

  return (
    <section className={cssPaska.zaznaczone} aria-label={`Schemat ${symbol}`}>
      <div className={cssDanych.poleWyboru}>
        <label className={cssDanych.etykieta} htmlFor="nazwa-schematu">Nazwa</label>
        <input id="nazwa-schematu" key={p.id} className={cssDanych.tekst} value={p.nazwa} placeholder={nazwa} maxLength={80} onChange={(e) => zmienUklad((q) => nazwijSchemat(q, p.id, e.target.value), `schemat:${p.id}`)} onBlur={zakonczGestUkladu} />
      </div>
      <PoleWyboruUkladu<IdOddzialywania> nazwa="Pochodzenie" wartosc={p.dzialanie} opcje={OPCJE_POCHODZENIA} onZmiana={(d) => zmienUklad((q) => zmienPochodzenie(q, p.id, d))} />
      <Przyciski>
        {puste ? <Przycisk znak={ZNAK_OBCIAZENIA.liniowe} wariant="glowny" onClick={() => ustaw({ narzedzie: 'rozlozone', zaznaczone: null })}>Połóż obciążenie</Przycisk>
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
