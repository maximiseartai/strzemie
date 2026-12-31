/** Lewy pasek stropu: czy wytrzyma, z czego się składa i co niesie zaznaczona rzecz. */
import { useEffect, useRef, useState } from 'react';
import { Menu } from '@base-ui/react/menu';
import { Check, CircleAlert, Flame, Hourglass, Lightbulb, Plus, Trash2, Unlink } from 'lucide-react';
import { KLASY_TABLIC } from '@strzemie/silnik';
import { zastrzezenieStop } from '@strzemie/edycja/zastrzezenia';
import { bezPretow, ileSztuk, maPierwszeZbrojenie, nazwaElementu, silySztuki, zawyzenie, zdanieDrog, zdanieZawyzenia, type CoDobrac, type Element, type Sily, type SilySztuki, type Teczka } from '@strzemie/strop';
import { zJednostka, wykorzystanie } from '../format.ts';
import { naGranicySlowami, nieSpelniaSlowami, odpowiedz, oPrecie } from '../powloka/werdykt.ts';
import { useTeczka, zakonczGestTeczki, zmienTeczke } from '../stan/teczka.ts';
import { przekroczone as przekroczoneStopy, skutek as skutekStopy } from '../stopa/slowa.ts';
import { Dodaj, Dymek, KRESKA, NAKLADKA, PoleLiczbowe, Przycisk, Przyciski, Segmenty, Wybor } from '../ui/index.tsx';
import { ZnakSil, ZnakStrzemienia, type Znak } from '../ui/znaki.tsx';
import { przewinPoRozwinieciu } from '../ui/przewin.ts';
import { Wiersz } from '../uklad/Pola.tsx';
import { poPorazce } from '../stan/porazka.ts';
import { naGrunt } from './grunt.ts';
import { element, nazwaSztuki, silaSkladnikow, ZNAK_ELEMENTU } from './opisy.ts';
import { otworzElement } from './otworz.ts';
import { dodajElement, NAZWA_NOWEGO, odlacz, polacz, przyjmie, rozlaczPetle, usunElement, wezDobrane, type NowyElement } from '@strzemie/edycja/polaczenia';
import { dobierz, stanNaLiscie, useSprawdzanie, type StanNaLiscie } from './sprawdzanie.ts';
import { odznacz, ustaw, useSily, useStrop, zaznaczSztuke } from './stan.ts';
import css from './kolumna.module.css';
import cssOdpowiedzi from '../powloka/odpowiedz.module.css';
import cssPaska from '../uklad/pasek.module.css';

export function Elementy({ t }: { t: Teczka }) {
  return (
    <section className={cssPaska.pasek} aria-label="Elementy stropu">
      <NastepnyKrok t={t} />
      <Lista t={t} />
      <Zaznaczona t={t} />
      <Przekazywanie t={t} />
      <Odpornosc t={t} />
    </section>
  );
}

// ---------------------------------------------------------------- odpowiedź

const razem = (nazwy: readonly string[]): string => (nazwy.length < 2 ? nazwy.join('') : `${nazwy.slice(0, -1).join(', ')} i ${nazwy.at(-1)}`);
const zMalej = (t: string): string => t.charAt(0).toLocaleLowerCase('pl') + t.slice(1);

interface Werdykt {
  zdanie: string;
  pod: string;
  zle: boolean;
  /** Element, od którego zacząć. */
  element: string | null;
  nieudany?: true;
}

/** Tym samym zdaniem mówi o sobie element na własnym ekranie. */
function oZlym({ e, ocena, powod }: StanNaLiscie & { e: Element }): Pick<Werdykt, 'zdanie' | 'pod'> {
  const nazwa = nazwaElementu(e);
  const sprawdzenia = ocena?.sprawdzenia ?? [];
  if (sprawdzenia.length === 0) return { zdanie: `Nie da się policzyć: ${zMalej(nazwa)}`, pod: powod };
  const zdanie = e.rodzaj === 'stopa' ? skutekStopy(przekroczoneStopy(sprawdzenia)[0]!) : oPrecie(odpowiedz({ sprawdzenia, zapas: { mnoznik: 1 }, pominiete: undefined }).zdanie, nazwa);
  return { zdanie, pod: '' };
}

/** null = sprawdzenia jeszcze trwają, więc na ekranie zostaje poprzednie zdanie. */
function werdykt(t: Teczka, sily: Sily, sprawdzanie: Parameters<typeof stanNaLiscie>[1]): Werdykt | null {
  const dobrze = (zdanie: string, pod = ''): Werdykt => ({ zdanie, pod, zle: false, element: null });
  if (t.elementy.length === 0) return dobrze('Dodaj pierwszy element');
  if (!sily.ok) return { zdanie: 'Elementy obciążają się w kółko', pod: sily.uwagi.find((u) => u.poziom === 'blad')?.tresc ?? '', zle: true, element: null };
  const [zrodlo, brak] = [...sily.nieliczone].find(([, q]) => q.zrodlo) ?? [];
  if (zrodlo) return { zdanie: `Nie da się policzyć: ${zMalej(nazwaElementu(element(t, zrodlo)!))}`, pod: brak!.powod, zle: true, element: zrodlo };
  const stany = t.elementy.map((e) => ({ e, ...stanNaLiscie(t, sprawdzanie, e.id) }));
  if (stany.some((s) => s.stan === 'nieaktualny')) return null;
  const zly = stany.find((s) => s.stan === 'przekroczony');
  if (zly) return { ...oZlym(zly), zle: true, element: zly.e.id };
  const nieudany = stany.find((s) => s.stan === 'nieudany');

  if (nieudany) return { zdanie: `Nie udało się sprawdzić: ${zMalej(nazwaElementu(nieudany.e))}`, pod: poPorazce(nieudany.porazka ?? 'awaria', 'Każda zmiana tego elementu sprawdza go od nowa.', 'Zmniejsz liczbę przęseł albo obciążeń tego elementu.'), zle: true, element: nieudany.e.id, nieudany: true };
  const nazwy = (lista: readonly { e: Element }[]) => razem(lista.map(({ e }, i) => (i === 0 ? nazwaElementu(e) : zMalej(nazwaElementu(e)))));
  const bez = stany.filter((s) => s.stan === 'bezPretow');
  if (bez.length > 0) return dobrze(`${nazwy(bez)} nie ${bez.length > 1 ? 'mają' : 'ma'} jeszcze prętów`, 'Bez nich program podaje tylko siły.');
  const sprawdzone = stany.filter((s) => s.wytezenie !== null);
  if (sprawdzone.length === 0) return dobrze('Nic nie obciąża tego stropu');
  const pytanie = stany.flatMap((s) => (s.ocena?.pytania ?? []).map((q) => ({ e: s.e, q })))[0];
  if (pytanie) return dobrze(`Bez pożaru strop spełnia warunki`, `${nazwaElementu(pytanie.e)}: ${zMalej(pytanie.q.opis)}`);
  const oStopach = zastrzezenieStop(sprawdzone.map((s) => s.e));
  if (oStopach) return dobrze(sprawdzone.length === stany.length ? 'Cały strop spełnia warunki' : `${nazwy(sprawdzone)} spełniają warunki`, oStopach);
  return dobrze(`${nazwy(sprawdzone)} ${sprawdzone.length > 1 ? 'wytrzymają' : 'wytrzyma'}`);
}

export function Odpowiedz({ t }: { t: Teczka }) {
  const sily = useSily();
  const sprawdzanie = useSprawdzanie();
  const teraz = werdykt(t, sily, sprawdzanie);
  const [ostatni, zapamietaj] = useState(teraz);
  if (teraz && (teraz.zdanie !== ostatni?.zdanie || teraz.pod !== ostatni.pod)) zapamietaj(teraz);
  const poprzedni = ostatni?.nieudany && !teraz ? null : ostatni;
  const w = teraz ?? poprzedni ?? { zdanie: 'Sprawdzam strop', pod: '', zle: false };
  const pod = w.zle ? w.pod : (sily.uwagi[0]?.tresc ?? w.pod);
  return (
    <section className={cssOdpowiedzi.odpowiedz} aria-label="Odpowiedź">
      <div className={cssPaska.zdania}>
        <h1 className={cssOdpowiedzi.zdanie} data-zle={w.zle || undefined}>{w.zdanie}</h1>
        {pod ? <p className={cssPaska.podZdaniem}>{pod}</p> : null}
      </div>
      <p role="status" className="tylko-czytnik">{poprzedni?.zdanie}</p>
    </section>
  );
}

/** Wymiary, które widać na rysunku. Po doborze mówimy, które się zmieniły, bo o nie nikt nie prosił wprost. */
const wymiary = (e: Element): string => JSON.stringify(e.rodzaj === 'plyta' ? e.plyta.grubosc : e.rodzaj === 'belka' ? [e.projekt.przekroj.h, 'bw' in e.projekt.przekroj ? e.projekt.przekroj.bw : 0] : e.rodzaj === 'slup' ? e.slup.przekroj : [e.stopa.B, e.stopa.L, e.stopa.wysokosc]);
const zmieniloWymiary = (przed: Teczka, po: Teczka): string[] => po.elementy.filter((e) => { const q = element(przed, e.id); return q && wymiary(q) !== wymiary(e); }).map((e) => zMalej(nazwaElementu(e)));

/** Jeden następny krok: dobrać to, od czego strop dopiero zaczyna, albo otworzyć element, który nie wytrzymuje. */
function NastepnyKrok({ t }: { t: Teczka }) {
  const sily = useSily();
  const sprawdzanie = useSprawdzanie();
  const { dobiera, nieDobrano } = sprawdzanie;
  const [dobrane, ustawDobrane] = useState<{ po: Teczka; zmienione: string[] } | null>(null);
  const w = werdykt(t, sily, sprawdzanie);
  const naStart = t.elementy.some((e) => bezPretow(e) || (e.rodzaj === 'belka' && maPierwszeZbrojenie(e.projekt)));
  const [zly, ustaw_] = useState(w?.element ?? null);
  if (w && w.element !== zly) ustaw_(w.element);
  const e = zly === null ? undefined : element(t, zly);
  if (!sily.ok) {
    const { petla } = sily;
    const [pierwszy, ostatni] = [petla[0]!, petla.at(-1)!].map((id) => zMalej(nazwaElementu(element(t, id)!)));
    return <div className={cssPaska.krok} data-krok=""><Przycisk znak={Unlink} wariant="glowny" onClick={() => { zmienTeczke((q) => rozlaczPetle(q, petla)); zakonczGestTeczki(); }}>Rozłącz: {ostatni} i {pierwszy}</Przycisk></div>;
  }
  const zmienione = dobrane?.po === t ? dobrane.zmienione : [];
  const dopisek = nieDobrano?.teczka === t ? `Nie udało się dobrać prętów. ${poPorazce(nieDobrano.powod, 'Spróbuj jeszcze raz.', 'Podziel strop na mniejsze albo dobierz pręty w każdym elemencie osobno.')}` : zmienione.length > 0 ? `Nowe wymiary: ${razem(zmienione)}.` : '';

  if (!dobiera && !e && !naStart && dopisek === '') return null;
  const szukaj = (co: CoDobrac) => dobierz(co, (przed, po) => {
    zmienTeczke((q) => wezDobrane(q, przed, po));
    zakonczGestTeczki();
    const teraz = useTeczka.getState().teczka;
    if (teraz) ustawDobrane({ po: teraz, zmienione: zmieniloWymiary(przed, teraz) });
  });
  return (
    <div className={cssPaska.krok} data-krok="">
      {dobiera || e || naStart ? (
        <Przyciski>
          {/* Kto ma jeszcze pręty na początek, zaczyna od ich dobrania, a kto je wybrał sam, od elementu, który nie wytrzymuje. */}
          {e && !naStart && !dobiera ? <Przycisk znak={ZNAK_ELEMENTU[e.rodzaj]} wariant="glowny" onClick={() => otworzElement(e.id)}>Otwórz: {zMalej(nazwaElementu(e))}</Przycisk> : null}
          <Dymek tresc="Od płyty po stopę. Wymiary zmieniają się tylko tam, gdzie pręty nie wystarczą.">
            <Przycisk znak={Lightbulb} wariant={naStart || dobiera ? 'glowny' : 'zwykly'} disabled={dobiera} onClick={() => szukaj('wymiaryIPrety')}>{dobiera ? 'Dobieram' : 'Dobierz'}</Przycisk>
          </Dymek>
          {dobiera ? null : <Dymek tresc="Wszystkie wymiary zostają takie, jakie są."><Przycisk znak={ZnakStrzemienia} onClick={() => szukaj('prety')}>Same pręty</Przycisk></Dymek>}
        </Przyciski>
      ) : null}
      <p role="status" className={dopisek ? cssPaska.dopisek : 'tylko-czytnik'}>{dopisek}</p>
    </div>
  );
}

// ---------------------------------------------------------------- lista elementów

const STAN: Record<StanNaLiscie['stan'], { nazwa: string; Znak: Znak }> = {
  nieudany: { nazwa: 'nie udało się sprawdzić', Znak: CircleAlert }, policzony: { nazwa: 'policzony', Znak: Check }, przekroczony: { nazwa: 'przekroczony', Znak: CircleAlert }, nieaktualny: { nazwa: 'nieaktualny', Znak: Hourglass }, bezPretow: { nazwa: 'bez prętów', Znak: ZnakStrzemienia },
};

function Lista({ t }: { t: Teczka }) {
  const sily = useSily();
  const sprawdzanie = useSprawdzanie();
  const zaznaczona = useStrop((s) => s.zaznaczona);
  return (
    <div className={css.elementy}>
      <ul>
        {t.elementy.map((e) => {
          const s = stanNaLiscie(t, sprawdzanie, e.id);
          const { nazwa, Znak: ZnakStanu } = STAN[s.stan];
          const liczony = sily.ok && !sily.nieliczone.has(e.id);
          const wartosc = !liczony ? '' : s.stan === 'bezPretow' ? 'dobierz pręty' : s.wytezenie === null || s.stan === 'nieaktualny' || s.stan === 'nieudany' ? '' : wykorzystanie(s.wytezenie);
          const Z = ZNAK_ELEMENTU[e.rodzaj];
          return (
            <li key={e.id}>
              <button
                type="button" className={css.element} data-stan={s.stan} data-zaznaczony={zaznaczona?.element === e.id || undefined} title={s.powod}
                onPointerEnter={(k) => { if (k.pointerType === 'mouse') ustaw({ wskazana: { element: e.id, nr: 0 } }); }} onPointerLeave={() => ustaw({ wskazana: null })} onClick={() => otworzElement(e.id)}
              >
                <Z className={css.znak} strokeWidth={KRESKA} aria-hidden />
                <span className={css.nazwa}>{nazwaElementu(e)}{ileSztuk(e) > 1 ? <span className={css.ile}> × {ileSztuk(e)}</span> : null}{(wartosc === '' ? [] : s.stan === 'przekroczony' ? nieSpelniaSlowami(s.decyduje) : naGranicySlowami(s.naGranicy)).map((q) => <small key={q} className={css.dopisek}>{q}</small>)}</span>
                <span className={css.wartosc}>{wartosc}</span>
                <ZnakStanu className={css.stan} size={16} aria-label={nazwa} role="img" />
              </button>
            </li>
          );
        })}
      </ul>
      <DodajElement />
    </div>
  );
}

const NOWE = Object.keys(NAZWA_NOWEGO) as NowyElement[];
const RODZAJ_NOWEGO: Record<NowyElement, Element['rodzaj']> = { plyta: 'plyta', zebro: 'belka', podciag: 'belka', slup: 'slup', stopa: 'stopa' };
function DodajElement() {
  const dodaj = (co: NowyElement) => {
    let id = '';
    zmienTeczke((t) => { const n = dodajElement(t, co); id = n.id; return n.t; });
    zakonczGestTeczki();
    zaznaczSztuke({ element: id, nr: 0 });
  };
  return (
    <Menu.Root>
      <Menu.Trigger render={<Przycisk znak={Plus} rozwija><Dodaj />Element</Przycisk>} />
      <Menu.Portal>
        <Menu.Positioner positionMethod="fixed" className={NAKLADKA.warstwa} sideOffset={4} align="start">
          <Menu.Popup className={NAKLADKA.menu}>
            {NOWE.map((co) => { const Z = ZNAK_ELEMENTU[RODZAJ_NOWEGO[co]]; return <Menu.Item key={co} className={NAKLADKA.pozycja} onClick={() => dodaj(co)}><Z strokeWidth={KRESKA} />{NAZWA_NOWEGO[co]}</Menu.Item>; })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

// ---------------------------------------------------------------- zaznaczona sztuka

function Zaznaczona({ t }: { t: Teczka }) {
  const zaznaczona = useStrop((s) => s.zaznaczona);
  const sily = useSily();
  const ref = useRef<HTMLElement>(null);
  // Zaznaczona na rysunku rzecz bywa poza widoczną częścią paska.
  useEffect(() => { if (zaznaczona) void przewinPoRozwinieciu(() => ref.current, { block: 'nearest' }); }, [zaznaczona]);
  const e = zaznaczona && element(t, zaznaczona.element);
  if (!zaznaczona || !e) return null;
  const s = silySztuki(sily, e.id, zaznaczona.nr);
  const nazwa = nazwaSztuki(t, e.id, zaznaczona.nr);
  const grunt = e.rodzaj === 'stopa' && s ? naGrunt(t, e, s) : null;
  const { skladanie } = t.ustawienia;
  const jednostka = e.rodzaj === 'plyta' ? 'kN/m' : 'kN';
  return (
    <section ref={ref} className={cssPaska.zaznaczone} aria-label={nazwa}>
      <h2>{nazwa}</h2>
      {s && s.dostaje.length > 0 ? (
        <dl className={cssPaska.sily}>
          {s.dostaje.slice(0, 6).map(({ polaczenie: p, sila }) => (
            <div key={p.id}><dt>{nazwaSztuki(t, p.z.element, p.z.nr)}{p.do.x === undefined ? '' : `, ${zJednostka(p.do.x, 'polozenie')}`}</dt><dd>{silaSkladnikow(sila[skladanie], element(t, p.z.element)?.rodzaj === 'plyta' ? 'kN/m' : 'kN').tekst}</dd></div>
          ))}
          {grunt ? <div><dt>{grunt.nazwa}</dt><dd>{grunt.wartosc}</dd></div> : null}
        </dl>
      ) : null}
      {s && e.rodzaj !== 'stopa' ? <Podparcie t={t} e={e} s={s} jednostka={jednostka} /> : null}
      <Przyciski>
        <Przycisk znak={ZNAK_ELEMENTU[e.rodzaj]} wariant="glowny" onClick={() => otworzElement(e.id, zaznaczona.nr)}>Otwórz</Przycisk>
        <Przycisk znak={Trash2} onClick={() => { zmienTeczke((q) => usunElement(q, e.id)); zakonczGestTeczki(); odznacz(); }}>Usuń</Przycisk>
      </Przyciski>
    </section>
  );
}

const BRAK = 'brak';
/** Na czym stoi każda podpora. To samo robi strzałka reakcji przeciągnięta na element, tu bez myszy. */
function Podparcie({ t, e, s, jednostka }: { t: Teczka; e: Element; s: SilySztuki; jednostka: 'kN' | 'kN/m' }) {
  const { skladanie } = t.ustawienia;
  const nr = s.sztuka.nr;
  const cele = t.elementy.filter((q) => q.id !== e.id && przyjmie(e, q)).flatMap((q) => Array.from({ length: ileSztuk(q) }, (_, i) => ({ wartosc: `${q.id}#${i}`, etykieta: nazwaSztuki(t, q.id, i), q, nr: i })));
  const poza = e.rodzaj === 'slup' ? 'Grunt' : 'Ściana';
  return (
    <ul className={css.podpory} aria-label="Na czym się opiera">
      {s.oddaje.map((o, i) => {
        const p = o.polaczenie;
        const naBelce = p && p.do.x !== undefined ? element(t, p.do.element) : undefined;
        const z = { element: e.id, nr, podpora: o.podpora };
        const wybierz = (v: string) => {
          if (v === BRAK) { if (p) zmienTeczke((q) => odlacz(q, p.id)); } else {
            const cel = cele.find((c) => c.wartosc === v)!;
            const x = e.rodzaj !== 'plyta' && cel.q.rodzaj === 'belka' ? { x: p?.do.x ?? cel.q.projekt.belka.dlugosc / 2 } : {};
            zmienTeczke((q) => polacz(q, z, { element: cel.q.id, nr: cel.nr, ...x }) ?? q);
          }
          zakonczGestTeczki();
        };
        return (
          <li key={`${o.podpora}-${i}`}>
            <span>{e.rodzaj === 'slup' ? 'Podstawa' : `Podpora ${o.podpora}`}</span><span className={css.wartosc}>{silaSkladnikow(o.sila[skladanie], jednostka).tekst}</span>
            <Wybor nazwa={`${o.podpora}, opiera się na`} wartosc={p ? `${p.do.element}#${p.do.nr ?? 0}` : BRAK} opcje={[{ wartosc: BRAK, etykieta: poza }, ...cele]} onZmiana={wybierz} />
            {naBelce?.rodzaj === 'belka' ? (
              <PoleLiczbowe etykieta="w miejscu" jednostka="m" wartosc={p!.do.x!} krok={0.05} miejsca={2} min={0} max={naBelce.projekt.belka.dlugosc} onKoniec={zakonczGestTeczki}
                onZmiana={(x) => zmienTeczke((q) => ({ ...q, polaczenia: q.polaczenia.map((w) => (w.id === p!.id ? { ...w, do: { ...w.do, x } } : w)) }), `x:${p!.id}`)} />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------- jak przekazujemy siły

function Przekazywanie({ t }: { t: Teczka }) {
  const otwarte = useStrop((s) => s.otwarte === 'sily');
  const sily = useSily();
  const { droga, skladanie } = t.ustawienia;
  if (t.polaczenia.length === 0) return null;
  const ustawienia = (z: Partial<Teczka['ustawienia']>) => { zmienTeczke((q) => ({ ...q, ustawienia: { ...q.ustawienia, ...z } })); zakonczGestTeczki(); };
  const slup = t.elementy.find((e) => e.rodzaj === 'slup');
  const najwiekszy = slup && sily.ok ? Array.from({ length: ileSztuk(slup) }, (_, nr) => silySztuki(sily, slup.id, nr)).flatMap((s) => (s?.przekroje ? [zawyzenie(s.przekroje, slup.slup.parametry)] : [])).reduce<ReturnType<typeof zawyzenie> | null>((a, z) => (!a || z.zajecia > a.zajecia ? z : a), null) : null;
  return (
    <div className={css.przekazywanie}>
      <Wiersz znak={ZnakSil} nazwa="Przekazywanie sił" streszczenie={`${droga === 'pasmo' ? 'z pasma' : 'reakcja'}, ${skladanie === 'uklad' ? 'jeden układ' : 'jak na zajęciach'}`} klawisz="P" otwarty={otwarte} onZmiana={(o) => ustaw({ otwarte: o ? 'sily' : null })}>
        <Segmenty nazwa="Skąd siła na podporze" wartosc={droga} onZmiana={(v) => ustawienia({ droga: v })} opcje={[
          { wartosc: 'reakcja', etykieta: 'Reakcja', dymek: 'Reakcja belki ciągłej. Druga podpora dostaje więcej niż pozostałe.' }, { wartosc: 'pasmo', etykieta: 'Pasmo', dymek: 'Po połowie przęsła z każdej strony, jak przy belkach swobodnie podpartych.' },
        ]} />
        <Segmenty nazwa="Jak składać obciążenia zmienne" wartosc={skladanie} onZmiana={(v) => ustawienia({ skladanie: v })} opcje={[
          { wartosc: 'zajecia', etykieta: 'Jak na zajęciach', dymek: 'Każdy element dostaje największą reakcję z tego, co na nim leży.' }, { wartosc: 'uklad', etykieta: 'Jeden układ', dymek: 'Wszystkie siły w słupie pochodzą z jednego ustawienia obciążeń na podłodze.' },
        ]} />
        {najwiekszy ? <p>{zdanieZawyzenia(najwiekszy)}</p> : null}
        <Drogi t={t} />
      </Wiersz>
    </div>
  );
}
const NIE_SPRAWDZAJ = 'nie';
function Odpornosc({ t }: { t: Teczka }) {
  const otwarte = useStrop((s) => s.otwarte === 'ogien');
  const { odpornosc } = t.ustawienia;
  if (t.elementy.length === 0) return null;
  const wybierz = (v: string) => {
    zmienTeczke((q) => {
      const { odpornosc: _, ...reszta } = q.ustawienia;
      const klasa = KLASY_TABLIC.find((k) => String(k) === v);
      return { ...q, ustawienia: klasa === undefined ? reszta : { ...reszta, odpornosc: klasa } };
    });
    zakonczGestTeczki();
  };
  return (
    <div className={css.przekazywanie}>
      <Wiersz znak={Flame} nazwa="Odporność ogniowa" streszczenie={odpornosc === undefined ? 'nie sprawdzana' : `REI ${odpornosc}`} klawisz="O" otwarty={otwarte} onZmiana={(o) => ustaw({ otwarte: o ? 'ogien' : null })}>
        <Wybor nazwa="Wymagana klasa odporności ogniowej" wartosc={odpornosc === undefined ? NIE_SPRAWDZAJ : String(odpornosc)} opcje={[{ wartosc: NIE_SPRAWDZAJ, etykieta: 'Nie sprawdzaj' }, ...KLASY_TABLIC.map((k) => ({ wartosc: String(k), etykieta: `REI ${k}` }))]} onZmiana={wybierz} />
        <p>Dotyczy płyty, belek i słupów. Stopa jest w gruncie, więc ogień jej nie sięga.</p>
      </Wiersz>
    </div>
  );
}

/** Osobno, bo porównanie liczy siły całego stropu dwa razy, a potrzebne jest dopiero po otwarciu wiersza. */
function Drogi({ t }: { t: Teczka }) {
  const zdanie = zdanieDrog(t);
  return zdanie ? <p>{zdanie}</p> : null;
}
