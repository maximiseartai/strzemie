/** Lewy pasek stropu: czy wytrzyma, z czego się składa i co niesie zaznaczona rzecz. */
import { useEffect, useRef, useState } from 'react';
import { Menu } from '@base-ui/react/menu';
import { ArrowDownToLine, Check, CircleAlert, Hourglass, Plus, Trash2, Unlink } from 'lucide-react';
import { ileSztuk, maPierwszeZbrojenie, nazwaElementu, silySztuki, zawyzenie, zdanieZawyzenia, zestawySil, type Element, type Sily, type SilySztuki, type StanElementu, type Teczka } from '@strzemie/strop';
import { zJednostka, wykorzystanie } from '../format.ts';
import { odpowiedz, oPrecie } from '../powloka/werdykt.ts';
import { useTeczka, zakonczGestTeczki, zmienTeczke } from '../stan/teczka.ts';
import { Dodaj, KRESKA, NAKLADKA, PoleLiczbowe, Przycisk, Przyciski, Segmenty, Wybor } from '../ui/index.tsx';
import { ZnakSil, ZnakStrzemienia } from '../ui/znaki.tsx';
import { Wiersz } from '../uklad/Pola.tsx';
import { EKRANY } from './ekrany.ts';
import { element, nazwaSztuki, oIle, silaSkladnikow, ZNAK_ELEMENTU } from './opisy.ts';
import { otworzElement } from './otworz.ts';
import { dodajElement, NAZWA_NOWEGO, odlacz, polacz, przyjmie, rozlaczPetle, usunElement, wezZbrojenie, type NowyElement } from './polaczenia.ts';
import { dobierzZbrojenie, stanNaLiscie, useSprawdzanie, type Ocena } from './sprawdzanie.ts';
import { odznacz, silyStropu, ustaw, useSily, useStrop, zaznaczSztuke } from './stan.ts';
import css from './kolumna.module.css';
import cssOdpowiedzi from '../powloka/odpowiedz.module.css';
import cssPaska from '../uklad/pasek.module.css';

export function Kolumna({ telefon, zestawienie }: { telefon: boolean; zestawienie: boolean }) {
  const t = useTeczka((s) => s.teczka)!;
  // Na telefonie pod rysunkiem jest jedno miejsce, więc zaznaczona rzecz staje przed listą, a zestawienie sił dostaje cały ekran.
  if (telefon && zestawienie) return <Odpowiedz t={t} />;
  return (
    <>
      <Odpowiedz t={t} />
      <section className={cssPaska.pasek} aria-label="Elementy stropu">
        {telefon ? <Zaznaczona t={t} /> : null}
        <NastepnyKrok t={t} />
        <Lista t={t} />
        {telefon ? null : <Zaznaczona t={t} />}
        <Przekazywanie t={t} />
      </section>
    </>
  );
}

// ---------------------------------------------------------------- odpowiedź

const razem = (nazwy: readonly string[]): string => (nazwy.length < 2 ? nazwy.join('') : `${nazwy.slice(0, -1).join(', ')} i ${nazwy.at(-1)}`);
const zMalej = (t: string): string => t.charAt(0).toLocaleLowerCase('pl') + t.slice(1);

interface Werdykt {
  zdanie: string;
  zle: boolean;
  /** Element, od którego zacząć. */
  element: string | null;
}

/** null = sprawdzenia jeszcze trwają, więc na ekranie zostaje poprzednie zdanie. */
function werdykt(t: Teczka, sily: Sily, oceny: ReadonlyMap<string, Ocena>): Werdykt | null {
  if (t.elementy.length === 0) return { zdanie: 'Dodaj pierwszy element', zle: false, element: null };
  if (!sily.ok) return { zdanie: 'Elementy obciążają się w kółko', zle: true, element: null };
  const [zrodlo] = [...sily.nieliczone].find(([, q]) => q.zrodlo) ?? [];
  if (zrodlo) return { zdanie: `Nie da się policzyć: ${zMalej(nazwaElementu(element(t, zrodlo)!))}`, zle: true, element: zrodlo };
  const stany = t.elementy.map((e) => ({ e, ...stanNaLiscie(t, oceny, e.id) }));
  if (stany.some((s) => s.stan === 'nieaktualny')) return null;
  const zly = stany.find((s) => s.stan === 'przekroczony');
  if (zly) {
    const { zdanie } = odpowiedz({ sprawdzenia: zly.ocena?.sprawdzenia ?? [], zapas: { mnoznik: 1 } });
    return { zdanie: zly.ocena?.sprawdzenia.length ? oPrecie(zdanie, nazwaElementu(zly.e)) : `Nie da się policzyć: ${zMalej(nazwaElementu(zly.e))}`, zle: true, element: zly.e.id };
  }
  const sprawdzone = stany.filter((s) => s.wytezenie !== null).map((s) => nazwaElementu(s.e));
  if (sprawdzone.length === 0) return { zdanie: 'Program podaje tu same siły', zle: false, element: null };
  return { zdanie: `${razem(sprawdzone.map((q, i) => (i === 0 ? q : zMalej(q))))} ${sprawdzone.length > 1 ? 'wytrzymają' : 'wytrzyma'}`, zle: false, element: null };
}

function Odpowiedz({ t }: { t: Teczka }) {
  const sily = useSily();
  const oceny = useSprawdzanie((s) => s.oceny);
  const teraz = werdykt(t, sily, oceny);
  const [ostatni, zapamietaj] = useState(teraz);
  if (teraz && teraz.zdanie !== ostatni?.zdanie) zapamietaj(teraz);
  const w = teraz ?? ostatni ?? { zdanie: 'Sprawdzam strop', zle: false };
  const bezNosnosci = [t.elementy.some((e) => e.rodzaj === 'slup') && 'słupie', t.elementy.some((e) => e.rodzaj === 'stopa') && 'stopie'].filter((q): q is string => q !== false);
  const pod = !sily.ok ? (sily.uwagi.find((u) => u.poziom === 'blad')?.tresc ?? '') : [...sily.nieliczone.values()].find((q) => q.zrodlo)?.powod ?? sily.uwagi[0]?.tresc
    ?? (bezNosnosci.length > 0 ? `Przy ${razem(bezNosnosci)} program podaje same siły, a nośności jeszcze nie sprawdza.` : '');
  return (
    <section className={cssOdpowiedzi.odpowiedz} aria-label="Odpowiedź">
      <div className={cssPaska.zdania}>
        <h1 className={cssOdpowiedzi.zdanie} data-zle={w.zle || undefined}>{w.zdanie}</h1>
        {pod ? <p className={cssPaska.podZdaniem}>{pod}</p> : null}
      </div>
      <p role="status" className="tylko-czytnik">{ostatni?.zdanie}</p>
    </section>
  );
}

/** Jeden następny krok: dobrać pręty, od których strop dopiero zaczyna, albo otworzyć element, który nie wytrzymuje. */
function NastepnyKrok({ t }: { t: Teczka }) {
  const sily = useSily();
  const oceny = useSprawdzanie((s) => s.oceny);
  const zbroi = useSprawdzanie((s) => s.zbroi);
  const w = werdykt(t, sily, oceny);
  const pierwsze = t.elementy.some((e) => e.rodzaj === 'belka' && maPierwszeZbrojenie(e.projekt));
  const [zly, ustaw_] = useState(w?.element ?? null);
  if (w && w.element !== zly) ustaw_(w.element);
  const e = zly === null ? undefined : element(t, zly);
  if (!sily.ok) {
    const { petla } = sily;
    const [pierwszy, ostatni] = [petla[0]!, petla.at(-1)!].map((id) => zMalej(nazwaElementu(element(t, id)!)));
    return <div className={cssPaska.krok} data-krok=""><Przycisk znak={Unlink} wariant="glowny" onClick={() => { zmienTeczke((q) => rozlaczPetle(q, petla)); zakonczGestTeczki(); }}>Rozłącz: {ostatni} i {pierwszy}</Przycisk></div>;
  }
  if (!zbroi && !e && !pierwsze) return null;
  const dobierz = () => dobierzZbrojenie((z) => { zmienTeczke((q) => wezZbrojenie(q, z)); zakonczGestTeczki(); });
  return (
    <div className={cssPaska.krok} data-krok="">
      <Przyciski>
        {/* Kto ma jeszcze pręty na początek, zaczyna od ich dobrania, a kto je wybrał sam, od elementu, który nie wytrzymuje. */}
        {e && !pierwsze && !zbroi ? <Przycisk znak={ZNAK_ELEMENTU[e.rodzaj]} wariant="glowny" onClick={() => otworzElement(e.id)}>Otwórz: {zMalej(nazwaElementu(e))}</Przycisk> : null}
        <Przycisk znak={ZnakStrzemienia} wariant={pierwsze || zbroi ? 'glowny' : 'zwykly'} disabled={zbroi} onClick={dobierz}>{zbroi ? 'Dobieram zbrojenie' : 'Dobierz zbrojenie'}</Przycisk>
      </Przyciski>
    </div>
  );
}

// ---------------------------------------------------------------- lista elementów

const STAN: Record<StanElementu, { nazwa: string; Znak: typeof Check }> = { policzony: { nazwa: 'policzony', Znak: Check }, przekroczony: { nazwa: 'przekroczony', Znak: CircleAlert }, nieaktualny: { nazwa: 'nieaktualny', Znak: Hourglass } };

const SAME_SILY = { nazwa: 'same siły', Znak: ArrowDownToLine } as const;

/** Siła w dół z tego elementu, z najbardziej obciążonej sztuki, stałe i zmienne razem, kN. */
function naDol(sily: Sily, e: Element, skladanie: Teczka['ustawienia']['skladanie']): number {
  if (!sily.ok) return 0;
  return Math.max(0, ...Array.from({ length: ileSztuk(e) }, (_, nr) => {
    const o = silySztuki(sily, e.id, nr)?.oddaje.at(0);
    if (!o) return 0;
    const { stale, zmienne } = silaSkladnikow(o.sila[skladanie], 'kN');
    return stale + zmienne;
  }));
}

function Lista({ t }: { t: Teczka }) {
  const sily = useSily();
  const oceny = useSprawdzanie((s) => s.oceny);
  const przed = useTeczka((s) => s.przed);
  const zaznaczona = useStrop((s) => s.zaznaczona);
  return (
    <div className={css.elementy}>
      <ul>
        {t.elementy.map((e) => {
          const s = stanNaLiscie(t, oceny, e.id);
          const bezNosnosci = e.rodzaj === 'slup' || e.rodzaj === 'stopa';
          // Ptaszek przy słupie znaczyłby, że słup wytrzyma, a tego nikt tu nie sprawdził.
          const { nazwa, Znak: ZnakStanu } = bezNosnosci && s.stan === 'policzony' ? SAME_SILY : STAN[s.stan];
          const N = bezNosnosci ? naDol(sily, e, t.ustawienia.skladanie) : 0;
          const stary = przed?.elementy.find((q) => q.id === e.id);
          const zmiana = bezNosnosci && przed && stary ? oIle(N, naDol(silyStropu(przed), stary, przed.ustawienia.skladanie)) : '';
          const liczony = sily.ok && !sily.nieliczone.has(e.id);
          const wartosc = !liczony ? '' : bezNosnosci ? zJednostka(N, 'sila') : s.wytezenie === null || s.stan === 'nieaktualny' ? '' : wykorzystanie(s.wytezenie);
          const Z = ZNAK_ELEMENTU[e.rodzaj];
          return (
            <li key={e.id}>
              <button
                type="button" className={css.element} data-stan={s.stan} data-zaznaczony={zaznaczona?.element === e.id || undefined} title={s.powod}
                onPointerEnter={(k) => { if (k.pointerType === 'mouse') ustaw({ wskazana: { element: e.id, nr: 0 } }); }} onPointerLeave={() => ustaw({ wskazana: null })} onClick={() => otworzElement(e.id)}
              >
                <Z className={css.znak} strokeWidth={KRESKA} aria-hidden />
                <span className={css.nazwa}>{nazwaElementu(e)}{ileSztuk(e) > 1 ? <span className={css.ile}> × {ileSztuk(e)}</span> : null}</span>
                <span className={css.wartosc}>{zmiana ? <span className={css.zmiana}>{zmiana} </span> : null}{wartosc}</span>
                <ZnakStanu className={css.stan} size={16} aria-label={nazwa} />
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
  useEffect(() => { if (zaznaczona) ref.current?.scrollIntoView({ block: 'nearest' }); }, [zaznaczona]);
  const e = zaznaczona && element(t, zaznaczona.element);
  if (!zaznaczona || !e) return null;
  const s = silySztuki(sily, e.id, zaznaczona.nr);
  const nazwa = nazwaSztuki(t, e.id, zaznaczona.nr);
  const bezEkranu = (e.rodzaj === 'slup' || e.rodzaj === 'stopa') && EKRANY[e.rodzaj] === null;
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
        </dl>
      ) : null}
      {bezEkranu && s?.przekroje ? <Zestawy t={t} e={e as Extract<Element, { rodzaj: 'slup' | 'stopa' }>} s={s} /> : null}
      {s && e.rodzaj !== 'stopa' ? <Podparcie t={t} e={e} s={s} jednostka={jednostka} /> : null}
      <Przyciski>
        {bezEkranu ? null : <Przycisk znak={ZNAK_ELEMENTU[e.rodzaj]} wariant="glowny" onClick={() => otworzElement(e.id, zaznaczona.nr)}>Otwórz</Przycisk>}
        <Przycisk znak={Trash2} onClick={() => { zmienTeczke((q) => usunElement(q, e.id)); zakonczGestTeczki(); odznacz(); }}>Usuń</Przycisk>
      </Przyciski>
    </section>
  );
}

/** Siły obliczeniowe słupa i stopy, w trzech zestawach, tak jak przepisuje się je na zajęciach. */
function Zestawy({ t, e, s }: { t: Teczka; e: Extract<Element, { rodzaj: 'slup' | 'stopa' }>; s: SilySztuki }) {
  const { parametry } = e.rodzaj === 'slup' ? e.slup : e.stopa;
  const zestawy = zestawySil(s.przekroje!, t.ustawienia.skladanie, parametry);
  const zMomentem = zestawy.some((z) => Math.abs(z.M) > 0.05 || Math.abs(z.Mdol) > 0.05);
  const NAZWA = { Nmax: 'Największa siła', Mmax: 'Największy moment', Mmin: 'Najmniejszy moment' } as const;
  return (
    <>
      <table className={css.zestawy}>
        <caption>Siły obliczeniowe {e.rodzaj === 'slup' ? 'w podstawie słupa' : 'w spodzie stopy'}</caption>
        <thead className={zMomentem ? undefined : 'tylko-czytnik'}><tr><th scope="col"><span className="tylko-czytnik">Zestaw</span></th><th scope="col">N, kN</th>{zMomentem ? <th scope="col">M, kNm</th> : null}</tr></thead>
        <tbody>{zestawy.map((z) => <tr key={z.id}><th scope="row">{NAZWA[z.id]}</th><td>{zMomentem ? zJednostka(z.Ndol, 'sila').replace(/\D+$/, '') : zJednostka(z.Ndol, 'sila')}</td>{zMomentem ? <td>{zJednostka(z.Mdol, 'moment').replace(/\D+$/, '')}</td> : null}</tr>)}</tbody>
      </table>
      <p className={cssPaska.dopisek}>Nośności {e.rodzaj === 'slup' ? 'słupa' : 'stopy'} program tu jeszcze nie sprawdza.</p>
    </>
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
      </Wiersz>
    </div>
  );
}
