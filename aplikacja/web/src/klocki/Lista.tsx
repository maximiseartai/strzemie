/** Lewy pasek przy układaniu: z czego dołożyć klocek i co już jest. Otwarty jest najwyżej jeden klocek, ten zaznaczony na planszy. */
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { NumberField } from '@base-ui/react/number-field';
import { ChevronRight, Copy, Eraser, FlipHorizontal2, LayoutGrid, RotateCw, Trash2, X } from 'lucide-react';
import {
  jestDwuteownikiem, konturyKlocka, PROFILE, profileSerii, ramkaCalosci, SERIE, wymiaryKlocka,
  type IdSerii, type Klocek, type KsztaltKlocka,
} from '@strzemie/silnik';
import { useProjekt } from '../stan/projekt.ts';
import { TELEFON } from '../stan/widok.ts';
import { POLE, PoleLiczbowe, Przycisk, Przyciski, Segmenty, Wybor } from '../ui/index.tsx';
import { ZnakPrzekroju } from '../ui/znaki.tsx';
import { przewinPoRozwinieciu } from '../ui/przewin.ts';
import { usun, useKlocki, zakonczGest, zaznacz, zmien, zmienKlocki } from './stan.ts';
import { rzut, sciezka } from './rzut.ts';
import { doloz, GOTOWE, lustrzany, nazwaKlocka, nazwaProfilu, obrocony, wymiar, wymiaryDoZmiany, zmienKsztalt, zWymiarem } from './uklad.ts';
import { noweId, zBelki } from '@strzemie/edycja/klocki-przekroju';
import { bezWierzcholka, odleglosci, wierzcholki, zWierzcholkiem } from './wymiary.ts';
import kafelki from '../przekroj/wymiary.module.css';
import css from './klocki.module.css';

const IKONA = { szer: 44, wys: 32 } as const;

/** Klocek, który widać na kafelku i który trafia na planszę. @param s największy wymiar przekroju, mm */
const NOWE: readonly { nazwa: string; ksztalt: (s: number) => KsztaltKlocka }[] = [
  { nazwa: 'Prostokąt', ksztalt: (s) => ({ rodzaj: 'prostokat', b: okragle(0.6 * s), h: okragle(0.25 * s) }) },
  { nazwa: 'Trójkąt', ksztalt: (s) => ({ rodzaj: 'trojkat', b: okragle(0.6 * s), h: okragle(0.4 * s), wierzcholek: okragle(0.6 * s) / 2 }) },
  { nazwa: 'Koło', ksztalt: (s) => ({ rodzaj: 'kolo', d: okragle(0.4 * s) }) },
  { nazwa: 'Półkole', ksztalt: (s) => ({ rodzaj: 'polkole', r: okragle(0.3 * s) }) },
  { nazwa: 'Ćwierćkole', ksztalt: (s) => ({ rodzaj: 'cwiercKole', r: okragle(0.4 * s) }) },
  { nazwa: 'Wielokąt', ksztalt: (s) => trapez(okragle(0.7 * s), okragle(0.4 * s)) },
  { nazwa: 'Dwuteownik', ksztalt: () => ({ rodzaj: 'profil', nazwa: 'I 200', polowa: false }) },
  { nazwa: 'Ceownik', ksztalt: () => ({ rodzaj: 'profil', nazwa: 'C 200', polowa: false }) },
  { nazwa: 'Kątownik', ksztalt: () => ({ rodzaj: 'profil', nazwa: 'L 90x60x8', polowa: false }) },
  { nazwa: 'Rura', ksztalt: () => ({ rodzaj: 'profil', nazwa: profileSerii('RP').find((p) => p.nazwa.startsWith('RP 100x60'))?.nazwa ?? profileSerii('RP')[0]!.nazwa, polowa: false }) },
];
const okragle = (v: number): number => Math.max(5, Math.round(v / 5) * 5);
const trapez = (b: number, h: number): KsztaltKlocka => ({ rodzaj: 'wielokat', punkty: [{ x: 0, y: 0 }, { x: b, y: 0 }, { x: b - h / 2, y: h }, { x: 0, y: h }] });

/** Mały rysunek układu, dopasowany do kafelka. */
function Ikona({ klocki }: { klocki: readonly Klocek[] }) {
  const { x0, y0, x1, y1 } = ramkaCalosci(klocki);
  const skala = Math.min((IKONA.szer - 2) / (x1 - x0), (IKONA.wys - 2) / (y1 - y0));
  const r = rzut({ skala, x0: IKONA.szer / 2 - ((x0 + x1) / 2) * skala, y0: IKONA.wys / 2 + ((y0 + y1) / 2) * skala, szer: IKONA.szer, wys: IKONA.wys });
  return (
    <svg width={IKONA.szer} height={IKONA.wys} aria-hidden>
      {[...klocki.filter((k) => !k.odjety), ...klocki.filter((k) => k.odjety)].map((k) => <path key={k.id} d={sciezka(konturyKlocka(k), r)} fillRule="evenodd" data-odjety={k.odjety || undefined} />)}
    </svg>
  );
}

const przykladowy = (ksztalt: KsztaltKlocka, odjety: boolean): Klocek => ({ id: '', ksztalt, x: 0, y: 0, obrot: 0, odbity: false, odjety });

export function Lista() {
  const klocki = useKlocki((s) => s.przekroj.klocki);
  const [odejmij, ustawOdejmij] = useState(false);
  const [gotowe, pokazGotowe] = useState(false);
  /** Dopiero dołożony klocek dostaje kursor w pierwszym polu, więc wymiary wpisuje się od razu. */
  const [swiezy, ustawSwiezy] = useState<string | null>(null);
  const dodaj = (ksztalt: KsztaltKlocka) => {
    const { klocki: teraz } = useKlocki.getState().przekroj;
    const nowy = doloz(teraz, ksztalt, odejmij && teraz.length > 0, useKlocki.getState().zaznaczony);
    zmienKlocki((k) => [...k, nowy]);
    zaznacz(nowy.id);
    ustawSwiezy(nowy.id);
  };
  const wstaw = (uklad: Klocek[]) => {
    zmien((p) => ({ ...p, klocki: uklad, punkty: null, proba: null }));
    zaznacz(null);
    pokazGotowe(false);
  };
  const pusto = klocki.length === 0;
  return (
    <div className={css.panel}>
      <Segmenty nazwa="Co robi nowy klocek" wartosc={odejmij && !pusto ? 'odejmij' : 'dodaj'} opcje={[{ wartosc: 'dodaj', etykieta: 'Dodaj' }, { wartosc: 'odejmij', etykieta: 'Odejmij' }]} onZmiana={(v) => ustawOdejmij(v === 'odejmij')} />
      <div className={kafelki.wybor} role="group" aria-label={odejmij && !pusto ? 'Wytnij' : 'Dołóż'}>
        {NOWE.map(({ nazwa, ksztalt }) => (
          <button key={nazwa} type="button" className={`${kafelki.ksztalt} ${css.kafelek}`} onClick={() => dodaj(ksztalt(najwiekszy(klocki)))}>
            <Ikona klocki={[przykladowy(ksztalt(100), odejmij && !pusto)]} /><span>{nazwa}</span>
          </button>
        ))}
      </div>
      <Przyciski>
        <Przycisk znak={LayoutGrid} rozwija aria-expanded={gotowe || pusto} onClick={() => pokazGotowe(!gotowe)}>Gotowe układy</Przycisk>
        {pusto ? null : <Przycisk znak={Eraser} onClick={() => wstaw([])}>Wyczyść</Przycisk>}
      </Przyciski>
      {gotowe || pusto ? <Gotowe onWybor={wstaw} /> : null}
      {pusto ? null : (
        <ol className={css.lista} aria-label="Klocki">
          {klocki.map((k, i) => <Element key={k.id} k={k} nr={i + 1} klocki={klocki} swiezy={k.id === swiezy} />)}
        </ol>
      )}
    </div>
  );
}

const najwiekszy = (klocki: readonly Klocek[]): number => {
  if (klocki.length === 0) return 100;
  const { x0, y0, x1, y1 } = ramkaCalosci(klocki);
  return Math.max(x1 - x0, y1 - y0);
};

function Gotowe({ onWybor }: { onWybor: (k: Klocek[]) => void }) {
  const zProjektu = useProjekt((s) => s.projekt.przekroj);
  const belka = useMemo(() => zBelki(zProjektu), [zProjektu]);
  return (
    <div className={kafelki.wybor} role="group" aria-label="Gotowe układy">
      {GOTOWE.map((g) => (
        <button key={g.id} type="button" className={`${kafelki.ksztalt} ${css.kafelek}`} onClick={() => onWybor(g.klocki())}><Ikona klocki={g.klocki()} /><span>{g.nazwa}</span></button>
      ))}
      <button type="button" className={`${kafelki.ksztalt} ${css.kafelek} ${css.zBelki}`} onClick={() => onWybor(belka)}><Ikona klocki={belka} /><span><ZnakPrzekroju size={16} aria-hidden /> Przekrój tej belki</span></button>
    </div>
  );
}

/** Enter prowadzi do następnego pola klocka, a z ostatniego wychodzi. */
function klawiszPola(e: KeyboardEvent<HTMLElement>): void {
  if (!(e.target instanceof HTMLInputElement) || (e.key !== 'Enter' && e.key !== 'Escape')) return;
  e.preventDefault();
  if (e.key === 'Escape') e.stopPropagation();
  const pola = [...e.currentTarget.querySelectorAll<HTMLInputElement>('input:not([aria-hidden])')];
  const nastepne = e.key === 'Enter' ? pola[pola.indexOf(e.target) + 1] : undefined;
  if (nastepne) nastepne.focus();
  else e.target.blur();
}

function Element({ k, nr, klocki, swiezy }: { k: Klocek; nr: number; klocki: readonly Klocek[]; swiezy: boolean }) {
  const wybrany = useKlocki((s) => s.zaznaczony === k.id);
  const ref = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    if (!wybrany) return;
    // Na telefonie plansza i pola przewijają się razem, więc przewinięcie zabrałoby klocek spod palca.
    if (!window.matchMedia(TELEFON).matches) void przewinPoRozwinieciu(() => ref.current, { block: 'nearest' });
    if (swiezy && window.matchMedia('(pointer: fine)').matches) ref.current!.querySelector<HTMLElement>('input, [role="combobox"]')?.focus();
  }, [wybrany, swiezy]);
  return (
    <li ref={ref} className={css.element} data-zaznaczony={wybrany || undefined}>
      <button type="button" className={css.wiersz} aria-expanded={wybrany} onClick={() => zaznacz(wybrany ? null : k.id)}>
        <span className={css.nr}>{nr}</span>
        <span className={css.nazwa}>{k.odjety ? 'Bez: ' : ''}{nazwaKlocka(k.ksztalt)}</span>
        <ChevronRight className={css.strzalka} size={16} aria-hidden />
      </button>
      {wybrany ? <Pola k={k} klocki={klocki} /> : null}
    </li>
  );
}

function Pola({ k, klocki }: { k: Klocek; klocki: readonly Klocek[] }) {
  const podmien = (nowy: (q: Klocek) => Klocek, gest: string | null = null) => zmienKlocki((w) => w.map((q) => (q.id === k.id ? nowy(q) : q)), gest);
  const kopiuj = (kopia: Klocek) => {
    zmienKlocki((w) => [...w, kopia]);
    zaznacz(kopia.id);
  };
  const ksztalt = (nowy: KsztaltKlocka, gest: string | null = null) => zmienKlocki((w) => zmienKsztalt(w, k.id, nowy), gest);
  return (
    <div className={css.pola} onKeyDown={klawiszPola}>
      {k.ksztalt.rodzaj === 'profil' ? <WyborProfilu ksztalt={k.ksztalt} onZmiana={ksztalt} /> : null}
      {wymiaryDoZmiany(k.ksztalt).map(({ klucz, nazwa }) => (
        <PoleLiczbowe
          key={klucz} etykieta={nazwa} jednostka="mm" wartosc={wymiar(k.ksztalt, klucz)} miejsca={1} krok={10} krokMaly={1} krokDuzy={50}
          {...(klucz === 'wierzcholek' ? {} : { min: 0.1 })} max={10_000} onKoniec={zakonczGest} onZmiana={(v) => ksztalt(zWymiarem(k.ksztalt, klucz, v), `pole:${k.id}:${klucz}`)}
        />
      ))}
      {k.ksztalt.rodzaj === 'wielokat' ? <Punkty k={k} klocki={klocki} podmien={podmien} /> : null}
      <PoleLiczbowe etykieta="Obrót" jednostka="°" wartosc={k.obrot} miejsca={1} krok={90} krokMaly={1} krokDuzy={90} min={-360} max={360} onKoniec={zakonczGest} onZmiana={(obrot) => podmien((q) => ({ ...q, obrot }), `obrot:${k.id}`)} />
      <Polozenie k={k} klocki={klocki} podmien={podmien} />
      <Segmenty nazwa="Klocek jest" wartosc={k.odjety ? 'odjety' : 'dodany'} opcje={[{ wartosc: 'dodany', etykieta: 'Dodany' }, { wartosc: 'odjety', etykieta: 'Odjęty' }]} onZmiana={(v) => podmien((q) => ({ ...q, odjety: v === 'odjety' }))} />
      <Przyciski>
        <Przycisk znak={RotateCw} onClick={() => podmien((q) => obrocony(q, -90))}>Obróć</Przycisk>
        <Przycisk znak={FlipHorizontal2} onClick={() => podmien((q) => ({ ...q, odbity: !q.odbity, obrot: -q.obrot || 0 }))}>Odbij</Przycisk>
        <Przycisk znak={Copy} onClick={() => kopiuj({ ...k, id: noweId(klocki), x: k.x + wymiaryKlocka(k.ksztalt).b / 4 })}>Powiel</Przycisk>
        <Przycisk znak={FlipHorizontal2} onClick={() => kopiuj(lustrzany(klocki, k))}>Powiel po drugiej stronie</Przycisk>
        <Przycisk znak={Trash2} onClick={() => usun(k.id)}>Usuń</Przycisk>
      </Przyciski>
    </div>
  );
}

/**
 * Odległości od lewego dolnego rogu przekroju. W trakcie wpisywania róg stoi tam, gdzie stał, bo klocek skrajny z lewej przesuwałby go razem
 * ze sobą i pole pokazywałoby zawsze zero.
 */
function Polozenie({ k, klocki, podmien }: { k: Klocek; klocki: readonly Klocek[]; podmien: (nowy: (q: Klocek) => Klocek, gest: string) => void }) {
  const [rog, ustawRog] = useState<{ x0: number; y0: number } | null>(null);
  const { odLewej, odDolu } = odleglosci(k, rog ?? ramkaCalosci(klocki));
  return (
    <div className={css.pola} onFocus={() => ustawRog((r) => r ?? ramkaCalosci(klocki))} onBlur={() => ustawRog(null)}>
      <PoleLiczbowe etykieta="Od lewej" jednostka="mm" wartosc={odLewej} miejsca={1} krok={10} krokMaly={1} krokDuzy={50} onKoniec={zakonczGest} onZmiana={(v) => podmien((q) => ({ ...q, x: q.x + v - odLewej }), `lewa:${k.id}`)} />
      <PoleLiczbowe etykieta="Od dołu" jednostka="mm" wartosc={odDolu} miejsca={1} krok={10} krokMaly={1} krokDuzy={50} onKoniec={zakonczGest} onZmiana={(v) => podmien((q) => ({ ...q, y: q.y + v - odDolu }), `dol:${k.id}`)} />
    </div>
  );
}

const SERIE_OPCJE = (Object.keys(SERIE) as IdSerii[]).map((id) => ({ wartosc: id, etykieta: SERIE[id].nazwa }));

function WyborProfilu({ ksztalt, onZmiana }: { ksztalt: Extract<KsztaltKlocka, { rodzaj: 'profil' }>; onZmiana: (k: KsztaltKlocka) => void }) {
  const profil = PROFILE.get(ksztalt.nazwa)!;
  const rozmiary = useMemo(() => profileSerii(profil.seria).map((p) => ({ wartosc: p.nazwa, etykieta: nazwaProfilu(p.nazwa) })), [profil.seria]);
  /** W nowej serii zostaje ta sama wysokość, jeżeli jest. */
  const zSerii = (seria: IdSerii) => {
    const lista = profileSerii(seria);
    const wysokosc = profil.wymiary[0]!;
    return lista.reduce((a, b) => (Math.abs(b.wymiary[0]! - wysokosc) < Math.abs(a.wymiary[0]! - wysokosc) ? b : a)).nazwa;
  };
  return (
    <>
      <Wybor nazwa="Rozmiar" wartosc={ksztalt.nazwa} opcje={rozmiary} onZmiana={(nazwa) => onZmiana({ ...ksztalt, nazwa })} />
      <Wybor nazwa="Rodzaj profilu" wartosc={profil.seria} opcje={SERIE_OPCJE} onZmiana={(seria) => onZmiana({ ...ksztalt, nazwa: zSerii(seria), polowa: ksztalt.polowa && jestDwuteownikiem({ ...profil, seria }) })} />
      {jestDwuteownikiem(profil) ? (
        <Segmenty nazwa="Część dwuteownika" wartosc={ksztalt.polowa ? 'polowa' : 'caly'} opcje={[{ wartosc: 'caly', etykieta: 'Cały' }, { wartosc: 'polowa', etykieta: 'Przecięty w połowie' }]} onZmiana={(v) => onZmiana({ ...ksztalt, polowa: v === 'polowa' })} />
      ) : null}
    </>
  );
}

/** Wierzchołki wielokąta od rogu przekroju, po dwa pola w wierszu. */
function Punkty({ k, klocki, podmien }: { k: Klocek; klocki: readonly Klocek[]; podmien: (nowy: (q: Klocek) => Klocek, gest?: string | null) => void }) {
  const [rog, ustawRog] = useState<{ x0: number; y0: number } | null>(null);
  const { x0, y0 } = rog ?? ramkaCalosci(klocki);
  const punkty = wierzcholki(k);
  return (
    <ol className={css.punkty} aria-label="Wierzchołki" onFocus={() => ustawRog((r) => r ?? ramkaCalosci(klocki))} onBlur={() => ustawRog(null)}>
      {punkty.map((p, i) => (
        <li key={i}>
          <span className={css.nr}>{i + 1}</span>
          <Wspolrzedna nazwa={`Wierzchołek ${i + 1}, od lewej`} litera="y" wartosc={p.x - x0} onZmiana={(v) => podmien((q) => zWierzcholkiem(q, i, { x: v + x0, y: p.y }), `w:${k.id}:${i}`)} />
          <Wspolrzedna nazwa={`Wierzchołek ${i + 1}, od dołu`} litera="z" wartosc={p.y - y0} onZmiana={(v) => podmien((q) => zWierzcholkiem(q, i, { x: p.x, y: v + y0 }), `w:${k.id}:${i}`)} />
          {punkty.length > 3 ? <Przycisk wariant="cichy" znak={X} ikona={`Usuń wierzchołek ${i + 1}`} onClick={() => podmien((q) => bezWierzcholka(q, i))} /> : null}
        </li>
      ))}
    </ol>
  );
}

const Wspolrzedna = ({ nazwa, litera, wartosc, onZmiana }: { nazwa: string; litera: ReactNode; wartosc: number; onZmiana: (v: number) => void }) => (
  <NumberField.Root value={wartosc} onValueChange={(v) => v !== null && onZmiana(v)} onValueCommitted={zakonczGest} step={10} smallStep={1} largeStep={50} locale="pl-PL" format={{ maximumFractionDigits: 1 }}>
    <NumberField.Group className={POLE.ramka}>
      <span className={POLE.jednostka}>{litera}</span>
      <NumberField.Input className={POLE.wejscie} aria-label={`${nazwa}, mm`} onFocus={(e) => e.currentTarget.select()} />
    </NumberField.Group>
  </NumberField.Root>
);

