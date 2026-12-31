/** Zakładka „Norma” ramy: relacje między schematami, przechył i współczynniki. Wszystko ma wartości domyślne, więc zagląda tu tylko ten, kto chce coś zmienić. */
import { PARAMETRY_PL, TABELA_ODDZIALYWAN, ZDANIE_O_DACHU, type Parametry, type StanKombinacji, zGranic } from '@strzemie/silnik';
import { dachOsobno, parametryWRamie, PRZECHYL, przechylRamy, zbudujModel, type Uklad, type UstawieniaObwiedni } from '@strzemie/uklady';
import { ZPowrotem } from '../dane/pola.tsx';
import { zapis } from '../format.ts';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { zParametrami } from '@strzemie/edycja/uklad';
import { PoleUkladu, PoleWyboruUkladu, ZaznacznikUkladu } from './Pola.tsx';
import { relacje, ustawRelacje } from '@strzemie/edycja/schematy';
import { ustaw, useRysowanie } from './stan.ts';
import css from '../powloka/norma.module.css';
import cssPaska from './pasek.module.css';
import cssDanych from '../dane/dane.module.css';

const STANY: readonly { wartosc: StanKombinacji; etykieta: string; opis: string }[] = [
  { wartosc: 'sgn', etykieta: 'Obliczeniowe', opis: 'do nośności' }, { wartosc: 'charakterystyczna', etykieta: 'Charakterystyczne', opis: 'do ugięcia i gruntu' }, { wartosc: 'quasiStala', etykieta: 'Prawie stałe', opis: 'do rys i pełzania' },
];
type Liczbowy = 'gammaGsup' | 'gammaGinf' | 'gammaQ' | 'ksi';
const WSPOLCZYNNIKI: readonly { klucz: Liczbowy; nazwa: string; min: number; max: number }[] = [
  { klucz: 'gammaGsup', nazwa: 'Stałe γG,sup', ...zGranic('gammaGsup') }, { klucz: 'gammaGinf', nazwa: 'Stałe odciążające γG,inf', ...zGranic('gammaGinf') }, { klucz: 'gammaQ', nazwa: 'Zmienne γQ', ...zGranic('gammaQ') }, { klucz: 'ksi', nazwa: 'Redukcja ξ w 6.10b', ...zGranic('ksi') },
];
const krotko = (symbole: readonly string[]): string => (symbole.length > 2 ? `${symbole[0]} do ${symbole.at(-1)}` : symbole.join(', '));

const STALE = { zawsze: { nazwa: 'Stałe', jak: 'Działają razem' }, gdySzkodzi: { nazwa: 'Osiadanie', jak: 'Tylko gdy szkodzi' } } as const;

export default function NormaRamy() {
  const u = useUklad((s) => s.uklad)!;
  const stan = useRysowanie((s) => s.stanObwiedni);
  if (!u.obwiednia) return null;
  const parametry = parametryWRamie(u);
  const zmien = (zmiana: Partial<Parametry>) => (q: Uklad): Uklad => { const przed = parametryWRamie(q); return zParametrami(q, przed, { ...przed, ...zmiana }); };
  const przechyl = przechylRamy(zbudujModel(u));
  const ustawPrzechyl = (jak: NonNullable<UstawieniaObwiedni['przechyl']> | 'bez') => zmienUklad((q) => { const { przechyl: _, ...reszta } = q.obwiednia!; return { ...q, obwiednia: { ...reszta, ...(jak !== 'bez' && { przechyl: jak }) } }; });
  return (
    <div className={css.norma}>
      <PoleWyboruUkladu nazwa="Obwiednia z kombinacji" wartosc={stan} opcje={STANY} onZmiana={(stanObwiedni) => ustaw({ stanObwiedni, wskazane: null })} />
      <h3>Relacje</h3>
      {relacje(u).map((r) => (r.jak === 'zawsze' || r.jak === 'gdySzkodzi'
        ? <div key={r.jak} className={cssDanych.poleWyboru}><span className={cssDanych.etykieta}>{STALE[r.jak].nazwa}, {krotko(r.symbole)}</span><span>{STALE[r.jak].jak}</span></div>
        : <PoleWyboruUkladu key={r.dzialanie} nazwa={`${TABELA_ODDZIALYWAN[r.dzialanie].nazwa.split(/[:,]/)[0]!}, ${krotko(r.symbole)}`} wartosc={r.jak === 'jedenNaraz' ? 'jeden' : 'dowolnie'} opcje={[{ wartosc: 'jeden', etykieta: 'Jeden naraz', opis: 'albo' }, { wartosc: 'dowolnie', etykieta: 'Dowolnie', opis: 'lub' }]} onZmiana={(v) => zmienUklad((q) => ustawRelacje(q, r.dzialanie, v === 'jeden'))} />))}
      {dachOsobno(u) ? <p className={cssPaska.dopisek}>{ZDANIE_O_DACHU}</p> : null}
      <ZaznacznikUkladu nazwa="Dowolne na wybranych prętach" wartosc={parametry.szachownica} onZmiana={(szachownica) => zmienUklad(zmien({ szachownica }))} />
      {przechyl ? (
        <>
          <h3>Przechył ramy</h3>
          <PoleWyboruUkladu
            nazwa="Odchyłka od pionu" wartosc={u.obwiednia.przechyl ?? 'bez'} onZmiana={ustawPrzechyl}
            opcje={[{ wartosc: 'norma', etykieta: `1/${Math.round(1 / przechyl.theta)}`, opis: przechyl.wgMaterialu ? `z normy, ${PRZECHYL[przechyl.wgMaterialu].punkt.split(' ')[0]}` : 'z wysokości ramy i liczby słupów' }, { wartosc: 'zajecia', etykieta: '1/200', opis: 'jak na zajęciach' }, { wartosc: 'bez', etykieta: 'Bez przechyłu' }]}
          />
          {u.obwiednia.przechyl ? <p className={cssPaska.dopisek}>To samo, co przesunięcie węzłów o y/{u.obwiednia.przechyl === 'zajecia' ? 200 : Math.round(1 / przechyl.theta)}, w prawo i w lewo.</p> : null}
        </>
      ) : null}
      <h3>Współczynniki</h3>
      <PoleWyboruUkladu nazwa="Kombinacja" wartosc={parametry.kombinacja} opcje={[{ wartosc: '6.10ab', etykieta: '6.10a i 6.10b' }, { wartosc: '6.10', etykieta: '6.10' }]} onZmiana={(kombinacja) => zmienUklad(zmien({ kombinacja }))} />
      {WSPOLCZYNNIKI.filter((q) => q.klucz !== 'ksi' || parametry.kombinacja === '6.10ab').map(({ klucz, nazwa, min, max }) => (
        <ZPowrotem key={klucz} zmienione={parametry[klucz] !== PARAMETRY_PL[klucz]} domyslna={zapis(PARAMETRY_PL[klucz], 2)} onPowrot={() => zmienUklad(zmien({ [klucz]: PARAMETRY_PL[klucz] }))}>
          <PoleUkladu nazwa={nazwa} jednostka="" krok={0.05} miejsca={2} min={min} max={max} wartosc={parametry[klucz]} zmien={(q, v) => zmien({ [klucz]: v })(q)} />
        </ZPowrotem>
      ))}
    </div>
  );
}
