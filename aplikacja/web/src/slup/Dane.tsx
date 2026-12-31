/** Dane słupa w pięciu wierszach, w tej samej kolejności i pod tymi samymi literami co w belce. W ramie podparcie i siły należą do rysunku. */
import { useState, type ReactNode } from 'react';
import { ArrowDownToLine, ChevronRight, Plus, RulerDimensionLine, Trash2 } from 'lucide-react';
import type { PretySlupa } from '@strzemie/silnik';
import { ZNAK_GRUPY } from '../dane/ikony.tsx';
import { OPCJE_BETONU, OPCJE_CEMENTU, OPCJE_EKSPOZYCJI, OPCJE_STALI } from '../dane/opisy.ts';
import { Wiecej } from '../dane/pola.tsx';
import { WyborZRysunku } from '../dane/WyborZRysunku.tsx';
import { liczba, wykorzystanie, zJednostka } from '../format.ts';
import { migawka } from '../stan/dokument.ts';
import { naStope } from '../stan/na-stope.ts';
import { jestSamymSlupem, useZeStropu, zmienUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { PoleUkladu, PoleWyboruUkladu, Wiersz, ZaznacznikUkladu } from '../uklad/Pola.tsx';
import { Dodaj, Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import {
  betonSlupa, dodajZestaw, liczbaPretow, mozliwe, odczytajSily, opisPretow, podparcie, PODPARCIA, SREDNICE, STRZEMIONA, ustawPodparcie, ustawPrzekroj, ustawWysokosc, usunZestaw, wysokoscSlupa, zmienBeton, zmienElement, zmienSily,
  zmienZbrojenie, zPretami, type IdPodparcia, type SilyZestawu, podstawa,
} from '@strzemie/edycja/slup';
import { silyNaStope, silyWPodstawie } from './na-stope.ts';
import { useKierunek } from './Nosnosc.tsx';
import { nazwaSlupa } from './Odpowiedz.tsx';
import { RysunekPrzekroju } from './Przekroj.tsx';
import { SchematPodparcia } from './Schemat.tsx';
import { useRozmiar } from './rozmiar.ts';
import { otworzGrupe, ustawStan, useStanSlupa, type GrupaSlupa } from './stan.ts';
import { skrotZestawu } from './slowa.ts';
import type { PoliczonySlup, WynikEkranu } from './wynik.ts';
import css from '../uklad/pasek.module.css';
import cssDanych from '../dane/dane.module.css';
import cssSlupa from './dane.module.css';

interface Props {
  w: PoliczonySlup;
  idPreta: string;
  nr: number;
  telefon: boolean;
}

export function Dane({ w, ...reszta }: Omit<Props, 'w'> & { w: WynikEkranu }) {
  const otwarte = useStanSlupa((s) => s.otwarte);
  if (!w.ok) return null;
  const p = { w, ...reszta };
  const { u, e } = w;
  const s = w.s.dane.przekroj;
  const wiersz = (id: Exclude<GrupaSlupa, 'warunki'>, znak: typeof ZNAK_GRUPY.belka, nazwa: string, klawisz: string, streszczenie: string, tresc: () => ReactNode) => (p.telefon && otwarte !== null && otwarte !== id ? null
    : <Wiersz key={id} znak={znak} nazwa={nazwa} klawisz={klawisz} streszczenie={streszczenie} otwarty={otwarte === id} onZmiana={(o) => otworzGrupe(o ? id : null)}>{otwarte === id ? tresc() : null}</Wiersz>);
  if (p.telefon && otwarte === 'warunki') return null;
  return (
    <section className={css.pasek} aria-label="Dane słupa">
      <div className={css.dane}>
        {wiersz('wysokosc', ZNAK_GRUPY.belka, 'Wysokość i podpory', 'D', zJednostka(wysokoscSlupa(u, e), 'polozenie'), () => <Wysokosc {...p} />)}
        {wiersz('ksztalt', ZNAK_GRUPY.przekroj, 'Kształt', 'K', s.ksztalt === 'kolo' ? `średnica ${zJednostka(s.srednica, 'wymiar')}` : `${liczba(s.b, 'wymiar')} × ${zJednostka(s.h, 'wymiar')}`, () => <Ksztalt {...p} />)}
        {wiersz('materialy', ZNAK_GRUPY.materialy, 'Materiały', 'M', `${betonSlupa(u, p.idPreta).beton}, ${e.stalPodluzna}`, () => <Materialy {...p} />)}
        {wiersz('zbrojenie', ZNAK_GRUPY.zbrojenie, 'Zbrojenie', 'Z', opisPretow(e.zbrojenie.prety), () => <Zbrojenie {...p} />)}
        {wiersz('sily', ZNAK_GRUPY.obciazenia, 'Siły', 'O', `${zJednostka(w.s.dane.zestawy[p.nr]!.N, 'sila')}`, () => <Sily {...p} />)}
      </div>
      {p.telefon && otwarte !== null ? null : <NaStope {...p} />}
    </section>
  );
}

function NaStope({ w, idPreta }: Props) {
  const { otworz, otworzWRamie } = naStope;
  const zeStropu = useZeStropu();
  const wezel = podstawa(w.u, w.e.prety);
  if (zeStropu ? !zeStropu.naStope : !otworz || !otworzWRamie || wezel === null) return null;
  // Strop i rama z obwiednią mają stopy u siebie, więc nie powstaje osobny dokument z przepisanymi siłami.
  const naNowa = () => { const sily = silyNaStope(w, nazwaSlupa(w.u, idPreta), migawka()); if (sily) otworz?.(sily); };

  return <div className={css.pod}><Przycisk znak={ArrowDownToLine} onClick={zeStropu?.naStope ?? (w.u.obwiednia ? () => otworzWRamie?.(wezel!) : naNowa)}>Policz stopę</Przycisk></div>;
}

// ---------------------------------------------------------------- wysokość i długość wyboczeniowa

const DROGI = { tablica: 'Rysunek 5.7', wezly: 'Z podatności węzłów', silaKrytyczna: 'Z siły krytycznej', podana: 'Podana' } as const;
type Droga = keyof typeof DROGI;
export function ustawDroge(idPreta: string, q: 'pion' | 'bok', droga: Droga, l0: number, stezony: boolean): void {
  zmienUklad((u) => zmienElement(u, idPreta, (e) => ({ ...e, wyboczenie: { ...e.wyboczenie, [q]: droga === 'podana' ? { l0: Math.round(l0 * 1000) / 1000, stezony } : { droga } } })));
}

function Wysokosc({ w, idPreta }: Props) {
  const { u, e, s } = w;
  const zeStropu = useZeStropu() !== null;
  const sam = jestSamymSlupem(u);
  // Górę słupa trzyma strop, więc wybiera się tylko to, co robi z jego dołem stopa.
  const podparcia = (Object.keys(PODPARCIA) as IdPodparcia[]).filter((id) => !zeStropu || id === 'a' || id === 'c');
  const uwagi = [...new Set((['pion', 'bok'] as const).flatMap((q) => s.dlugosci[q].uwagi))];
  return (
    <>
      {sam ? <PoleUkladu nazwa="Wysokość" jednostka="m" krok={0.1} miejsca={2} min={0.5} max={30} wartosc={wysokoscSlupa(u, e)} zmien={ustawWysokosc} /> : <p>Wysokość i podparcie są z ramy.</p>}
      {sam ? (
        <div className={cssDanych.calaSzerokosc}><WyborZRysunku
          nazwa="Podparcie" wartosc={podparcie(u)} odRazu={3} reszta="Inne podparcie" znakReszty={ZNAK_GRUPY.belka} onZmiana={(id: IdPodparcia) => zmienUklad((q) => ustawPodparcie(q, id))}
          opcje={podparcia.map((id) => ({ wartosc: id, nazwa: PODPARCIA[id].nazwa, podpis: PODPARCIA[id].podpis, rysunek: <SchematPodparcia id={id} /> }))}
        /></div>
      ) : null}
      <h3>Długość wyboczeniowa</h3>
      {(['pion', 'bok'] as const).map((q) => {
        const d = s.dlugosci[q];
        const droga: Droga = d.droga === 'przyjeta' ? 'podana' : d.droga;
        const mozna = (['tablica', 'wezly', 'silaKrytyczna', 'podana'] as const).filter((k) => k === 'podana' || k === droga || (k === 'tablica' ? d.tablica.l0 !== null : d[k] !== null));
        return (
          <div key={q} className={cssSlupa.dlugosc}>
            <PoleWyboruUkladu nazwa={q === 'pion' ? 'Oś y' : 'Oś z'} wartosc={droga} opcje={mozna.map((k) => ({ wartosc: k, etykieta: DROGI[k] }))} onZmiana={(k) => ustawDroge(idPreta, q, k, d.l0, d.stezony)} />
            {droga === 'podana' ? <PoleUkladu nazwa="l₀" jednostka="m" krok={0.1} miejsca={2} min={0.1} max={60} wartosc={d.l0} zmien={(v, l0) => zmienElement(v, idPreta, (x) => ({ ...x, wyboczenie: { ...x.wyboczenie, [q]: { l0, stezony: d.stezony } } }))} />
              : <p className={cssSlupa.wartosc}><span>l₀</span><span>{zJednostka(d.l0, 'polozenie')}</span></p>}
          </div>
        );
      })}
      <Przyciski><Przycisk znak={RulerDimensionLine} onClick={() => useWidok.setState({ widok: 'wykresy' })}>Porównaj trzy drogi</Przycisk></Przyciski>
      {uwagi.map((t) => <p key={t} className={cssDanych.dopisek}>{t}</p>)}
    </>
  );
}

// ---------------------------------------------------------------- kształt i materiały

function Ksztalt({ w, idPreta }: Props) {
  const s = w.s.dane.przekroj;
  const pole = (nazwa: string, wartosc: number, na: (v: number) => typeof s) => <PoleUkladu key={nazwa} nazwa={nazwa} jednostka="mm" krok={50} miejsca={0} min={150} max={2000} wartosc={wartosc} zmien={(u, v) => ustawPrzekroj(u, idPreta, na(v))} />;
  return (
    <>
      <Segmenty
        nazwa="Kształt słupa" wartosc={s.ksztalt} opcje={[{ wartosc: 'prostokat', etykieta: 'Prostokąt' }, { wartosc: 'kolo', etykieta: 'Koło' }]}
        onZmiana={(k) => zmienUklad((u) => ustawPrzekroj(u, idPreta, k === 'kolo' ? { ksztalt: 'kolo', srednica: s.ksztalt === 'kolo' ? s.srednica : Math.max(s.b, s.h) } : { ksztalt: 'prostokat', b: s.ksztalt === 'kolo' ? s.srednica : s.b, h: s.ksztalt === 'kolo' ? s.srednica : s.h }))}
      />
      {s.ksztalt === 'kolo' ? pole('Średnica D', s.srednica, (srednica) => ({ ksztalt: 'kolo', srednica })) : [pole('Szerokość b', s.b, (b) => ({ ...s, b })), pole('Wysokość h', s.h, (h) => ({ ...s, h }))]}
    </>
  );
}

function Materialy({ w: { u, e }, idPreta }: Props) {
  const m = betonSlupa(u, idPreta);
  const element = (z: Partial<typeof e>) => zmienUklad((q) => zmienElement(q, idPreta, (x) => ({ ...x, ...z })));
  return (
    <>
      <PoleWyboruUkladu nazwa="Beton" wartosc={m.beton} opcje={OPCJE_BETONU} onZmiana={(beton) => zmienUklad((q) => zmienBeton(q, idPreta, { beton }))} />
      <PoleWyboruUkladu nazwa="Stal prętów" wartosc={e.stalPodluzna} opcje={OPCJE_STALI} onZmiana={(stalPodluzna) => element({ stalPodluzna })} />
      <PoleWyboruUkladu nazwa="Stal strzemion" wartosc={e.stalStrzemion} opcje={OPCJE_STALI} onZmiana={(stalStrzemion) => element({ stalStrzemion })} />
      <PoleWyboruUkladu nazwa="Ekspozycja" wartosc={e.srodowisko.ekspozycja} opcje={OPCJE_EKSPOZYCJI} onZmiana={(ekspozycja) => element({ srodowisko: { ...e.srodowisko, ekspozycja } })} />
      <Wiecej nazwa="Wilgotność i skład betonu" pola={[]}>
        <PoleUkladu nazwa="Wilgotność" jednostka="%" krok={5} miejsca={0} min={20} max={100} wartosc={e.srodowisko.wilgotnosc} zmien={(q, wilgotnosc) => zmienElement(q, idPreta, (x) => ({ ...x, srodowisko: { ...x.srodowisko, wilgotnosc } }))} />
        <PoleUkladu nazwa="Wiek przy obciążeniu" jednostka="dni" krok={1} miejsca={0} min={1} max={36500} wartosc={m.wiek ?? 28} zmien={(q, wiek) => zmienBeton(q, idPreta, { wiek })} />
        <PoleWyboruUkladu nazwa="Cement" wartosc={m.cement ?? 'N'} opcje={OPCJE_CEMENTU} onZmiana={(cement) => zmienUklad((q) => zmienBeton(q, idPreta, { cement }))} />
        <PoleUkladu nazwa="Kruszywo do" jednostka="mm" krok={1} miejsca={0} min={4} max={63} wartosc={m.kruszywo} zmien={(q, kruszywo) => zmienBeton(q, idPreta, { kruszywo })} />
      </Wiecej>
    </>
  );
}

// ---------------------------------------------------------------- zbrojenie

const fi = (lista: readonly number[], teraz: number) => [...new Set([...lista, teraz])].sort((a, b) => a - b).map((d) => ({ wartosc: String(d), etykieta: `⌀${d}` }));

function Zbrojenie({ w, idPreta, nr, telefon }: Props) {
  const { prety, strzemiona: s, otulina } = w.e.zbrojenie;
  const { przekroj } = w.s.dane;
  const [ref, { szer }] = useRozmiar<HTMLDivElement>();
  const kierunek = useKierunek(w, nr);
  const zPret = (u: Parameters<typeof zmienZbrojenie>[0], nowe: PretySlupa) => zmienZbrojenie(u, idPreta, (z) => zPretami(przekroj, z, nowe));
  const strzemiona = (z: Partial<typeof s>) => (u: Parameters<typeof zmienZbrojenie>[0]) => zmienZbrojenie(u, idPreta, (q) => ({ ...q, strzemiona: { ...q.strzemiona, ...z } }));
  const liczbaWRzedzie = (nazwa: string, wartosc: number, min: number, na: (v: number) => PretySlupa) => <PoleUkladu key={nazwa} nazwa={nazwa} jednostka="szt." krok={1} miejsca={0} min={min} max={min === 2 ? 20 : 60} wartosc={wartosc} zmien={(u, v) => zPret(u, na(Math.round(v)))} />;
  return (
    <>
      {/* Na telefonie obok krzywej nie ma miejsca na przekrój, a tu widać jedno i drugie. */}
      {telefon ? <div ref={ref} className={cssSlupa.przekroj}>{szer > 0 ? <RysunekPrzekroju w={w} idPreta={idPreta} nr={nr} kierunek={kierunek} szer={szer} wys={170} /> : null}</div> : null}
      {prety.uklad === 'okrag' ? (
        <>
          {liczbaWRzedzie('Pręty na okręgu', prety.liczba, 4, (liczba_) => ({ ...prety, liczba: liczba_ }))}
          <PoleWyboruUkladu nazwa="Średnica" wartosc={String(prety.srednica)} opcje={fi(SREDNICE, prety.srednica)} onZmiana={(d) => zmienUklad((u) => zPret(u, { ...prety, srednica: Number(d) }))} />
        </>
      ) : <Boki prety={prety} rzad={liczbaWRzedzie} onZmiana={(nowe) => zmienUklad((u) => zPret(u, nowe))} />}
      <h3>Strzemiona</h3>
      <PoleWyboruUkladu nazwa="Średnica strzemion" wartosc={String(s.srednica)} opcje={fi(STRZEMIONA, s.srednica)} onZmiana={(d) => zmienUklad(strzemiona({ srednica: Number(d) }))} />
      <PoleUkladu nazwa="Rozstaw" jednostka="mm" krok={10} miejsca={0} min={40} max={600} wartosc={s.rozstaw} zmien={(u, rozstaw) => strzemiona({ rozstaw })(u)} />
      <PoleUkladu nazwa="Przy końcach" jednostka="mm" krok={10} miejsca={0} min={40} max={600} wartosc={s.rozstawPrzyKoncach} zmien={(u, rozstawPrzyKoncach) => strzemiona({ rozstawPrzyKoncach })(u)} />
      {prety.uklad === 'boki' && liczbaPretow(prety) > 4 ? <ZaznacznikUkladu nazwa="Spinki przy prętach pośrednich" wartosc={s.spinki} onZmiana={(spinki) => zmienUklad(strzemiona({ spinki }))} /> : null}
      <PoleUkladu nazwa="Otulina strzemion" jednostka="mm" krok={5} miejsca={1} min={10} max={100} wartosc={otulina} zmien={(u, v) => zmienZbrojenie(u, idPreta, (z) => ({ ...z, otulina: v }))} />
    </>
  );
}

type Boki_ = Extract<PretySlupa, { uklad: 'boki' }>;
/** Pręty na bokach. Zwykle są takie same po obu stronach, a cztery osobne pola pojawiają się dopiero na życzenie. */
function Boki({ prety: p, rzad, onZmiana }: { prety: Boki_; rzad: (nazwa: string, wartosc: number, min: number, na: (v: number) => PretySlupa) => ReactNode; onZmiana: (p: PretySlupa) => void }) {
  const jednakowe = p.dol.liczba === p.gora.liczba && p.przod.liczba === p.tyl.liczba && new Set([p.dol, p.gora, p.przod, p.tyl].filter((q) => q.liczba > 0).map((q) => q.srednica)).size === 1;
  const [chce, ustaw] = useState(false);
  const osobno = chce || !jednakowe;
  const srednica = p.dol.srednica;
  const wszystkie = (d: number): Boki_ => ({ uklad: 'boki', dol: { ...p.dol, srednica: d }, gora: { ...p.gora, srednica: d }, przod: { ...p.przod, srednica: d }, tyl: { ...p.tyl, srednica: d } });
  const BOKI = [['dol', 'Z prawej', 0], ['gora', 'Z lewej', 0], ['przod', 'Z przodu', 2], ['tyl', 'Z tyłu', 2]] as const;
  return (
    <>
      {osobno ? BOKI.map(([bok, nazwa, naroza]) => (
        <div key={bok} className={cssSlupa.bok}>
          {rzad(nazwa, p[bok].liczba + naroza, 2, (v) => ({ ...p, [bok]: { ...p[bok], liczba: v - naroza } }))}
          {naroza === 0 || p[bok].liczba > 0 ? <PoleWyboruUkladu nazwa={`Średnica ${nazwa.toLowerCase()}`} wartosc={String(p[bok].srednica)} opcje={fi(SREDNICE, p[bok].srednica)} onZmiana={(d) => onZmiana({ ...p, [bok]: { ...p[bok], srednica: Number(d) } })} /> : null}
        </div>
      )) : (
        <>
          {rzad('Wzdłuż boku b', p.dol.liczba, 2, (v) => ({ ...p, dol: { ...p.dol, liczba: v }, gora: { ...p.gora, liczba: v } }))}
          {rzad('Wzdłuż boku h', p.przod.liczba + 2, 2, (v) => ({ ...p, przod: { srednica, liczba: v - 2 }, tyl: { srednica, liczba: v - 2 } }))}
          <PoleWyboruUkladu nazwa="Średnica" wartosc={String(srednica)} opcje={fi(SREDNICE, srednica)} onZmiana={(d) => onZmiana(wszystkie(Number(d)))} />
        </>
      )}
      <ZaznacznikUkladu nazwa="Każdy bok osobno" wartosc={osobno} onZmiana={(tak) => { ustaw(tak); if (!tak && !jednakowe) onZmiana({ ...wszystkie(srednica), gora: { liczba: p.dol.liczba, srednica }, tyl: { liczba: p.przod.liczba, srednica } }); }} />
    </>
  );
}

// ---------------------------------------------------------------- siły

function Sily(p: Props) {
  const { w, nr } = p;
  const [wszystkie, ustaw] = useState(false);
  const { zestawy } = w.s.dane;
  const { zestawy: wyniki, miarodajny } = w.s.wynik;
  const sam = jestSamymSlupem(w.u);
  const zeStropu = useZeStropu() !== null;
  const posrednie = zestawy.filter((z) => skrotZestawu(z.nazwa) === null).length;
  const widoczne = zestawy.flatMap((z, i) => (wszystkie || i === nr || i === miarodajny || skrotZestawu(z.nazwa) !== null ? [{ z, i }] : []));
  return (
    <>
      <ul className={cssSlupa.zestawy}>
        {widoczne.map(({ z, i }) => (
          <li key={z.id}>
            <button type="button" aria-pressed={i === nr} title={z.nazwa} onClick={() => ustawStan({ zestaw: i })}>
              <span>{skrotZestawu(z.nazwa) ?? 'Pośredni'}{i === miarodajny && zestawy.length > 1 ? <small> decyduje</small> : null}</span>
              <span>{liczba(z.N, 'sila')} kN</span>
              <b data-zle={wyniki[i]!.wytezenie > 1 || undefined}>{wykorzystanie(wyniki[i]!.wytezenie)}</b>
            <ChevronRight size={16} aria-hidden /></button>
          </li>
        ))}
      </ul>
      {!sam && posrednie > 0 ? <Przyciski><Przycisk znak={ZNAK_GRUPY.obciazenia} rozwija aria-expanded={wszystkie} onClick={() => ustaw(!wszystkie)}>Zestawy pośrednie</Przycisk></Przyciski> : null}
      {sam && !zeStropu ? <Wpisane {...p} /> : <Podane {...p} skad={zeStropu ? 'Siły są ze stropu, obliczeniowe i z ciężarem słupa.' : 'Siły są z ramy liczonej sprężyście, z współczynnikami normy.'} />}
      <NaPodstawie {...p} />
    </>
  );
}

function Wpisane({ w: { u, s }, nr }: Props) {
  const v = odczytajSily(u, nr);
  const m = mozliwe(u);
  const z = s.dane.zestawy[nr]!;
  const pole = (nazwa: string, klucz: keyof SilyZestawu, jednostka = 'kNm', krok = 5) => <PoleUkladu key={klucz} nazwa={nazwa} jednostka={jednostka} krok={krok} miejsca={1} wartosc={v[klucz]} zmien={(q, x) => zmienSily(q, nr, { [klucz]: x })} />;
  const wBok = v.goraBok !== 0 || v.dolBok !== 0 || v.Hbok !== 0;
  return (
    <>
      {pole('Siła N', 'N', 'kN', 50)}
      {m.gora ? pole('Moment na górze', 'gora') : <Wynik nazwa="Moment na górze" M={-z.pion.koniec} />}
      {m.dol ? pole('Moment na dole', 'dol') : <Wynik nazwa="Moment na dole" M={-z.pion.poczatek} />}
      {m.H ? pole('Siła pozioma H', 'H', 'kN') : null}
      {m.gora || m.dol || m.H ? <Wiecej nazwa="W drugim kierunku" pola={[]} zmienione={wBok}>
        {m.gora ? pole('Moment na górze, oś z', 'goraBok') : null}{m.dol ? pole('Moment na dole, oś z', 'dolBok') : null}{m.H ? pole('Siła pozioma, oś z', 'Hbok', 'kN') : null}
      </Wiecej> : null}
      <Przyciski>
        <Przycisk znak={Plus} onClick={() => { zmienUklad((q) => dodajZestaw(q, nr)); ustawStan({ zestaw: u.przypadki.length }); }}><Dodaj />Zestaw</Przycisk>
        {u.przypadki.length > 1 ? <Przycisk znak={Trash2} onClick={() => { zmienUklad((q) => usunZestaw(q, nr)); ustawStan({ zestaw: null }); }}>Usuń</Przycisk> : null}
      </Przyciski>
    </>
  );
}
const Wynik = ({ nazwa, M }: { nazwa: string; M: number }) => <p className={cssSlupa.wartosc}><span>{nazwa}</span><span>{zJednostka(M + 0, 'moment')}</span></p>;

/** Siły, które należą do rysunku ramy albo do stropu, więc tutaj się ich nie zmienia. */
function Podane({ w: { s }, nr, skad }: Props & { skad: string }) {
  const z = s.dane.zestawy[nr]!;
  return (
    <>
      <Wynik nazwa="Moment na górze" M={-z.pion.koniec} /><Wynik nazwa="Moment na dole" M={-z.pion.poczatek} />
      {Math.abs(z.bok.koniec) + Math.abs(z.bok.poczatek) > 0.05 ? <><Wynik nazwa="Na górze, oś z" M={-z.bok.koniec} /><Wynik nazwa="Na dole, oś z" M={-z.bok.poczatek} /></> : null}
      <p className={cssDanych.dopisek}>{skad}</p>
    </>
  );
}

/** Te same siły, które dostanie stopa. */
function NaPodstawie({ w, nr }: Props) {
  const wezel = podstawa(w.u, w.e.prety);
  if (wezel === null) return null;
  const { V, H, M } = silyWPodstawie(w.s, wezel)[nr]!;
  const para = (a: number, b: number, co: 'sila' | 'moment') => (Math.abs(b) > 0.05 ? `${liczba(a, co)} i ${zJednostka(b, co)}` : zJednostka(a, co));
  return (
    <>
      <h3>Na stopę</h3>
      <p className={cssSlupa.wartosc}><span>Siła pionowa V</span><span>{zJednostka(V, 'sila')}</span></p>
      <p className={cssSlupa.wartosc}><span>Siła pozioma H</span><span>{para(H.L, H.B, 'sila')}</span></p>
      <p className={cssSlupa.wartosc}><span>Moment M</span><span>{para(M.L, M.B, 'moment')}</span></p>
    </>
  );
}
