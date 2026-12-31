/** Założenia stopy: skąd liczy się wspornik, z czym porównuje się nacisk i jakie są współczynniki. */
import { OPCJE_STOPY, PARAMETRY_PL, WSPOLCZYNNIKI_GRUNTU_PL, type OpcjeStopy, type Parametry, type WspolczynnikiGruntu, zGranic } from '@strzemie/silnik';
import { ZPowrotem } from '../dane/pola.tsx';
import { zapis } from '../format.ts';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { PoleUkladu, PoleWyboruUkladu, ZaznacznikUkladu } from '../uklad/Pola.tsx';
import { parametryStopy, stopaZ, zmienElement, zmienParametry } from './model.ts';
import { NAZWY_WSPOLCZYNNIKOW, WSPOLCZYNNIKI } from './opis.ts';
import { SKAD_WSPOLCZYNNIKI } from './slowa.ts';
import css from '../powloka/norma.module.css';
import cssPaska from '../uklad/pasek.module.css';
import { klucze, wymagane } from '@strzemie/silnik/krotki';

const PARAMETRY = [['gammaGsup', 'Stałe, gdy szkodzą'], ['gammaGinf', 'Stałe, gdy pomagają'], ['gammaQ', 'Zmienne'], ['ksi', 'Redukcja ξ w 6.10b'], ['gammaC', 'Beton'], ['gammaS', 'Stal']] as const satisfies readonly (readonly [keyof Parametry, string])[];

const ODPREZENIE: readonly { wartosc: OpcjeStopy['odprezenie']; etykieta: string }[] = [
  { wartosc: 'sztywne', etykieta: 'Jak pod stopą' },
  { wartosc: 'wiotkie', etykieta: 'Jak pod wykopem' },
  { wartosc: 'pominiete', etykieta: 'Pominięte, budowa do roku' },
];

type Nadpisane<T> = { readonly [K in keyof T]?: T[K] | undefined };

function zNadpisanymi<T extends object>(domyslne: T, nadpisane: Nadpisane<T> | undefined): T {
  const wynik = { ...domyslne };

  for (const k of klucze(domyslne)) {
    const v = nadpisane?.[k];

    if (v !== undefined) wynik[k] = v;
  }

  return wynik;
}

export default function NormaStopy() {
  const uklad = wymagane(useUklad((s) => s.uklad), 'otwarta rama');
  const e = stopaZ(uklad);
  const parametry = parametryStopy(uklad);
  const opcje: OpcjeStopy = zNadpisanymi<OpcjeStopy>(OPCJE_STOPY, e.opcje);
  const wspolczynniki: WspolczynnikiGruntu = zNadpisanymi<WspolczynnikiGruntu>(WSPOLCZYNNIKI_GRUNTU_PL, e.wspolczynniki);
  const zmienOpcje = (zmiana: Partial<OpcjeStopy>) => zmienUklad((u) => zmienElement(u, { opcje: { ...stopaZ(u).opcje, ...zmiana } }));
  const bez = (k: keyof WspolczynnikiGruntu) => zmienUklad((u) => { const { [k]: _, ...reszta } = stopaZ(u).wspolczynniki ?? {}; return zmienElement(u, { wspolczynniki: reszta }); });
  return (
    <div className={css.norma}>
      <h3>Zginanie</h3>
      <PoleWyboruUkladu nazwa="Wspornik zaczyna się" wartosc={opcje.przekroj} opcje={[{ wartosc: 'wGlebi', etykieta: '0,15 za licem' }, { wartosc: 'lico', etykieta: 'W licu słupa' }]} onZmiana={(przekroj) => zmienOpcje({ przekroj })} />
      <PoleWyboruUkladu nazwa="Kształt wspornika" wartosc={opcje.wsporniki} opcje={[{ wartosc: 'prostokatne', etykieta: 'Prostokąt' }, { wartosc: 'trapezowe', etykieta: 'Trapez' }]} onZmiana={(wsporniki) => zmienOpcje({ wsporniki })} />
      <PoleUkladu nazwa="Ramię sił z / d" jednostka="" krok={0.05} miejsca={2} {...zGranic('ramie')} wartosc={opcje.ramie} zmien={(u, ramie) => zmienElement(u, { opcje: { ...stopaZ(u).opcje, ramie } })} />
      <h3>Grunt</h3>
      {e.grunt.rodzaj === 'opor' ? <PoleWyboruUkladu nazwa="Nacisk do porównania" wartosc={opcje.rozklad} opcje={[{ wartosc: 'liniowy', etykieta: 'Największy' }, { wartosc: 'efektywny', etykieta: 'Średni' }]} onZmiana={(rozklad) => zmienOpcje({ rozklad })} /> : null}
      <ZaznacznikUkladu nazwa="Stałe w rdzeniu, jak na zajęciach" wartosc={opcje.rdzenOdStalych} onZmiana={(rdzenOdStalych) => zmienOpcje({ rdzenOdStalych })} />
      <ZaznacznikUkladu nazwa="Stałe i zmienne w rdzeniu, jak na zajęciach" wartosc={opcje.rdzenZeZmiennymi} onZmiana={(rdzenZeZmiennymi) => zmienOpcje({ rdzenZeZmiennymi })} />
      {e.grunt.rodzaj === 'profil' ? (
        <>
          <PoleWyboruUkladu nazwa="Odprężenie od wykopu" wartosc={opcje.odprezenie} opcje={ODPREZENIE} onZmiana={(odprezenie) => zmienOpcje({ odprezenie })} />
          <PoleUkladu nazwa="Największe osiadanie" jednostka="mm" krok={5} miejsca={0} {...zGranic('najwiekszeOsiadanie')} wartosc={opcje.najwiekszeOsiadanie} zmien={(u, najwiekszeOsiadanie) => zmienElement(u, { opcje: { ...stopaZ(u).opcje, najwiekszeOsiadanie } })} />
        </>
      ) : null}
      {WSPOLCZYNNIKI.map((k) => (
        <ZPowrotem key={k} zmienione={wspolczynniki[k] !== WSPOLCZYNNIKI_GRUNTU_PL[k]} domyslna={zapis(WSPOLCZYNNIKI_GRUNTU_PL[k], 2)} onPowrot={() => bez(k)}>
          <PoleUkladu nazwa={NAZWY_WSPOLCZYNNIKOW[k]} jednostka="" krok={0.05} miejsca={2} {...zGranic('wspolczynnikGruntu')} wartosc={wspolczynniki[k]} zmien={(u, v) => zmienElement(u, { wspolczynniki: { ...stopaZ(u).wspolczynniki, [k]: v } })} />
        </ZPowrotem>
      ))}
      <p className={cssPaska.dopisek}>{SKAD_WSPOLCZYNNIKI}</p>
      <h3>Obciążenia i materiały</h3>
      <PoleWyboruUkladu nazwa="Kombinacja" wartosc={parametry.kombinacja} opcje={[{ wartosc: '6.10ab', etykieta: '6.10a i 6.10b' }, { wartosc: '6.10', etykieta: '6.10' }]} onZmiana={(kombinacja) => zmienUklad((u) => zmienParametry(u, { kombinacja }))} />
      {PARAMETRY.map(([k, nazwa]) => (
        <ZPowrotem key={k} zmienione={parametry[k] !== PARAMETRY_PL[k]} domyslna={zapis(PARAMETRY_PL[k], 2)} onPowrot={() => zmienUklad((u) => zmienParametry(u, { [k]: PARAMETRY_PL[k] }))}>
          <PoleUkladu nazwa={nazwa} jednostka="" krok={0.05} miejsca={2} {...zGranic(k)} wartosc={parametry[k]} zmien={(u, v) => zmienParametry(u, { [k]: v })} />
        </ZPowrotem>
      ))}
    </div>
  );
}
