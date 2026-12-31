/** Naprężenia w przekroju z klocków: strefy, wykresy σ i τ, a w kilku punktach naraz naprężenie zredukowane z najgorszym zaznaczonym. */
import { useId, useMemo, useState, type Ref } from 'react';
import { Calculator, GraduationCap, Plus, RotateCcw, Search, X } from 'lucide-react';
import { krokiPunktuKlockow, obrysObszaru, odksztalcenia, poleKlockow, ramkaCalosci, sigmaKlockow, skrajneSigma, skrecanieKlockow, tauPoWysokosci, wMaterial, type OsZerowa, type PrzekrojKlockow, type SilyKlockow, type XY } from '@strzemie/silnik';
import { wykorzystanie, zapis } from '../format.ts';
import { Tok } from '../obliczenia/Slad.tsx';
import { Pojecie, type UchwytDymkow } from '../przekroj/Dymki.tsx';
import { Kolo, Liczby } from '../przekroj/Punkt.tsx';
import { stanKostki } from '../przekroj/punkt.ts';
import { Strefy } from '../przekroj/Rdzen.tsx';
import { Uchwyt } from '../przekroj/Uchwyt.tsx';
import { grot, luk } from '../schemat/ksztalty.ts';
import { PoleLiczbowe, Przycisk, Przyciski, Segmenty, Wybor } from '../ui/index.tsx';
import { Odnosnik } from '../ui/przejscia.tsx';
import { mpa } from './liczby.ts';
import { dobierz, doWyboru, kluczSzukanej, najgorszy, ocena, punkty, type PunktZNaprezeniem } from './naprezenia.ts';
import { rzut, sciezka, type Rzut } from './rzut.ts';
import { MATERIALY, useKlocki, zakonczGest, zapamietaj, zmien, zmienMaterial, type Hipoteza, type Material } from './stan.ts';
import { CienkieScianki } from './CienkieScianki.tsx';
import { KatSkreceniaPreta } from './KatSkreceniaPreta.tsx';
import type { useSkrecanie } from './Wyniki.tsx';
import { PoCzasie } from './PoCzasie.tsx';
import { ZPreta } from './ZPreta.tsx';
import tabele from '../przekroj/przekroj.module.css';
import rdzen from '../przekroj/rdzen.module.css';
import css from './klocki.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import type { Klocek } from '@strzemie/silnik';
import { przyDokumencie } from '../stan/przy-dokumencie.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export function usePunkty(p: PrzekrojKlockow | null): PunktZNaprezeniem[] {
  const sily = useKlocki((s) => s.przekroj.sily);
  const wybrane = useKlocki((s) => s.przekroj.punkty);
  return useMemo(() => (p ? punkty(p, sily, wybrane) : []), [p, sily, wybrane]);
}

// ---------------------------------------------------------------- lewy pasek

const NAZWY_MATERIALOW = [{ wartosc: 'stal', etykieta: 'Stal' }, { wartosc: 'drewno', etykieta: 'Drewno' }, { wartosc: 'wlasny', etykieta: 'Własny' }] as const;
const HIPOTEZY = [{ wartosc: 'huber', etykieta: 'Huber' }, { wartosc: 'treska', etykieta: 'Treska' }] as const;

export function SilyIMaterial({ p, lista }: { p: PrzekrojKlockow; lista: readonly PunktZNaprezeniem[] }) {
  const { sily, material } = useKlocki((s) => s.przekroj);
  const hipoteza = useKlocki((s) => s.hipoteza);
  const zPreta = useKlocki((s) => s.pret);
  const bezWytrzymalosci = zPreta?.nieznanaWytrzymalosc ?? false;
  const [wBok, pokazWBok] = useState(sily.N !== 0 || sily.Mbok !== 0 || sily.Vbok !== 0 || (sily.Ms ?? 0) !== 0);
  const { wykorzystanie: w, litera, naprezenie } = ocena(p, sily, lista, hipoteza, material);
  const skrecany = (sily.Ms ?? 0) !== 0;
  const sila = (klucz: keyof SilyKlockow, nazwa: string, jednostka: string, krok: number) => (
    <PoleLiczbowe etykieta={nazwa} jednostka={jednostka} wartosc={sily[klucz] ?? 0} krok={krok} miejsca={3} onKoniec={zakonczGest} onZmiana={(v) => zmien((q) => ({ ...q, sily: { ...q.sily, [klucz]: v } }), `sila:${klucz}`)} />
  );
  const zMaterialem = (zmiana: Partial<Material>, gest: string | null) => zmienMaterial((m) => ({ ...m, rodzaj: 'wlasny', ...zmiana }), gest);
  const liczba = (klucz: 'f' | 'E' | 'nu', nazwa: string, jednostka: string, krok: number, max: number) => (
    <PoleLiczbowe etykieta={nazwa} jednostka={jednostka} wartosc={material[klucz]} krok={krok} min={klucz === 'nu' ? 0 : 0.1} max={max} miejsca={2} onKoniec={zakonczGest} onZmiana={(v) => zMaterialem({ [klucz]: v }, `material:${klucz}`)} />
  );
  return (
    <div className={css.panel}>
      <div role="status">
        <h1 className={css.odpowiedz} data-zle={(w > 1 && !bezWytrzymalosci) || undefined}>{w === 0 ? 'Bez sił nie ma naprężeń' : w > 1 && !bezWytrzymalosci ? 'Nie wytrzyma' : zPreta ? `Naprężenie do ${mpa(naprezenie)} MPa` : 'Wytrzyma'}</h1>
        {w === 0 ? null : bezWytrzymalosci ? <p>Największe jest {litera ? `w punkcie ${litera}` : 'na brzegu'}. Wpisz wytrzymałość f, a program powie, czy wystarczy.</p>
          : <p>{litera ? `W punkcie ${litera}` : 'Na brzegu'} jest {mpa(naprezenie)} MPa, czyli {wykorzystanie(w)} wytrzymałości.</p>}
      </div>
      <ZPreta />
      <fieldset className={css.grupa}>
        <legend>Siły</legend>
        {sila('M', 'Moment w pionie', 'kNm', 1)}
        {sila('V', 'Siła poprzeczna', 'kN', 1)}
        {wBok ? <>{sila('N', 'Siła rozciągająca', 'kN', 10)}{sila('Mbok', 'Moment w bok', 'kNm', 1)}{sila('Vbok', 'Poprzeczna w bok', 'kN', 1)}{sila('Ms', 'Moment skręcający', 'kNm', 0.1)}{skrecany && !skrecanieKlockow(p) ? <p>Tego przekroju nie da się policzyć na skręcanie, bo klocki się nie stykają albo zachodzą na siebie.</p> : null}</> : <Przyciski><Przycisk znak={Plus} onClick={() => pokazWBok(true)}>Wzdłuż, w bok i skręcanie</Przycisk></Przyciski>}
      </fieldset>
      <fieldset className={css.grupa}>
        <legend>Materiał</legend>
        <Segmenty<Material['rodzaj']> nazwa="Materiał" wartosc={material.rodzaj} opcje={NAZWY_MATERIALOW} onZmiana={(r) => zmienMaterial((m) => (r === 'wlasny' ? { ...m, rodzaj: r } : MATERIALY[r]))} />
        {liczba('f', 'Wytrzymałość f', 'MPa', 5, 100_000)}
        {liczba('E', 'Sprężystość E', 'GPa', 5, 10_000)}
        {liczba('nu', 'Poissona ν', '', 0.05, 0.5)}
      </fieldset>
      <fieldset className={css.grupa}>
        <legend>Hipoteza</legend>
        <Segmenty<Hipoteza> nazwa="Hipoteza wytężenia" wartosc={hipoteza} opcje={HIPOTEZY} onZmiana={(h) => useKlocki.setState({ hipoteza: h })} />
      </fieldset>
      <DoborWymiaru />
    </div>
  );
}

const { dopisz, useDopisane } = przyDokumencie<readonly Klocek[], string>();

/** Jedna liczba do znalezienia z warunku σ ≤ f. Reszta przekroju zostaje, a przyklejone klocki jadą za krawędzią. */
function DoborWymiaru() {
  const { klocki, sily, material } = useKlocki((s) => s.przekroj);
  const opcje = doWyboru(klocki);
  const [wybrana, wybierz] = useState<string | null>(null);
  const zdanie = useDopisane(klocki);
  const szukana = opcje.find((o) => kluczSzukanej(o.szukana) === wybrana) ?? opcje[0];
  if (!szukana) return null;
  const znajdz = () => {
    const d = dobierz(klocki, szukana.szukana, sily, material.f);
    if (d) zmien((q) => ({ ...q, klocki: d.klocki, punkty: null }));
    dopisz(d?.klocki ?? klocki, d?.zdanie ?? 'Tą jedną liczbą nie da się spełnić σ ≤ f. Wybierz inną.');
  };
  return (
    <fieldset className={css.grupa}>
      <legend>Najmniejszy wymiar, przy którym σ ≤ f</legend>
      <Wybor nazwa="Szukany wymiar" wartosc={kluczSzukanej(szukana.szukana)} opcje={opcje.map((o) => ({ wartosc: kluczSzukanej(o.szukana), etykieta: o.nazwa }))} onZmiana={wybierz} />
      <Przyciski><Przycisk znak={Search} disabled={sily.M === 0 && sily.Mbok === 0 && sily.N === 0} onClick={znajdz}>Znajdź</Przycisk></Przyciski>
      <p role="status">{zdanie}</p>
    </fieldset>
  );
}

// ---------------------------------------------------------------- rysunek

interface PropsPlanszy {
  ref: Ref<SVGSVGElement>;
  p: PrzekrojKlockow;
  szerokosc: number;
  wysokosc: number;
  uchwyt: UchwytDymkow;
  lista: readonly PunktZNaprezeniem[];
  wybrany: number;
  onWybierz: (i: number) => void;
  skrecanie: ReturnType<typeof useSkrecanie>;
}

const [NAD, POD, OBOK] = [40, 28, 40];
/** Tyle pikseli od osi punkt przeskakuje na nią. */
const PRZYCIAGANIE = 5;

/** Oś obojętna i strefy z płaszczyzny σ. */
function strefyZeSil(p: PrzekrojKlockow, sily: SilyKlockow) {
  const s = sigmaKlockow(p, sily);
  const c = s({ x: p.x, y: p.y });
  const [kx, ky] = [s({ x: p.x + 1, y: p.y }) - c, s({ x: p.x, y: p.y + 1 }) - c];
  const k2 = kx * kx + ky * ky;
  const naroza = p.sprezysty.otoczka.map((q) => ({ ...q, sigma: s({ x: -q.z, y: q.y }) }));
  // Dodatnie z leży po lewej, więc oś, która wznosi się w lewo, ma kąt dodatni.
  const os: OsZerowa | null = k2 > 1e-24 ? { punkt: { y: p.y - (c * ky) / k2, z: -(p.x - (c * kx) / k2) }, kat: ky === 0 ? 90 : (Math.atan(kx / ky) * 180) / Math.PI } : null;
  return { os, naroza, min: Math.min(...naroza.map((q) => q.sigma)), max: Math.max(...naroza.map((q) => q.sigma)), ukosna: Math.abs(kx) > 1e-9 * Math.max(Math.abs(ky), 1e-12) && Math.abs(kx) > 1e-12 };
}

export function PlanszaNaprezen({ ref, p, szerokosc, wysokosc, uchwyt, lista, wybrany, onWybierz, skrecanie }: PropsPlanszy) {
  const id = useId();
  const sily = useKlocki((s) => s.przekroj.sily);
  const hipoteza = useKlocki((s) => s.hipoteza);
  const strefy = useMemo(() => strefyZeSil(p, sily), [p, sily]);
  const obrys = useMemo(() => obrysObszaru(p.obszar), [p]);
  const ramka = ramkaCalosci(p.klocki);
  const zTau = sily.V !== 0 && sily.Vbok === 0;
  const kolumny = (strefy.ukosna ? 0 : 1) + (zTau ? 1 : 0);
  const waski = szerokosc < 480;
  const naPrzekroj = szerokosc * (kolumny === 0 ? 1 : kolumny === 1 ? 0.62 : waski ? 0.4 : 0.52);
  const skala = Math.min((naPrzekroj - (waski ? 1 : 2) * OBOK) / (ramka.x1 - ramka.x0), (wysokosc - NAD - POD) / (ramka.y1 - ramka.y0));
  const dol = (wysokosc - NAD - POD + (ramka.y1 - ramka.y0) * skala) / 2 + NAD;
  const r = rzut({ skala, x0: naPrzekroj / 2 - ((ramka.x0 + ramka.x1) / 2) * skala, y0: dol + ramka.y0 * skala, szer: szerokosc, wys: wysokosc });
  const d = sciezka(obrys, r);
  const naKolumne = kolumny > 0 ? (szerokosc - naPrzekroj) / kolumny : 0;
  const zly = najgorszy(lista, hipoteza);
  const przesun = (i: number, { x, y }: XY, dokladnie: boolean) => {
    const mm = (v: number, os: number) => (!dokladnie && Math.abs(v - os) * skala <= PRZYCIAGANIE ? os : Math.round(v));
    const nowy = wMaterial(p, { x: mm((x - r.x(0)) / skala, p.x), y: mm((r.y(0) - y) / skala, p.y) });
    zmien((q) => ({ ...q, punkty: lista.map((s, j): XY => (j === i ? nowy : { x: s.x, y: s.y })) }), `punkt:${i}`);
  };
  return (
    <div>
      <svg ref={ref} className={tabele.rysunek} width={szerokosc} height={wysokosc} role="group" aria-label={`Naprężenia w przekroju, od ${mpa(strefy.min)} do ${mpa(strefy.max)} MPa`}>
        <defs><clipPath id={id}><path d={d} /></clipPath></defs>
        <Strefy stan={strefy} pole={{ skala, y: r.y, z: (mm) => r.x(-mm), szerokosc, wysokosc }} obrys={d} wycinek={id} />
        <path d={d} className={tabele.obrys} />
        <SrodekCiezkosci p={p} r={r} />
        {sily.Ms ? <ZnakSkrecania p={p} r={r} Ms={sily.Ms} V={sily.V} /> : null}
        {skrecanie && (sily.V !== 0 || sily.Vbok !== 0) ? <SrodekScinania r={r} s={skrecanie.srodek} szerokosc={naPrzekroj} uchwyt={uchwyt} /> : null}
        {strefy.ukosna ? <SkrajneLiczby p={p} sily={sily} r={r} /> : <WykresSigma p={p} sily={sily} r={r} od={naPrzekroj} do={naPrzekroj + naKolumne} ramka={ramka} uchwyt={uchwyt} />}
        {zTau ? <WykresTau p={p} sily={sily} r={r} od={szerokosc - naKolumne} do={szerokosc} uchwyt={uchwyt} /> : null}
        {lista.map((q, i) => (
          <g key={q.litera} onPointerDown={() => onWybierz(i)} data-najgorszy={q === zly || undefined}>
            {q === zly ? <circle cx={r.x(q.x)} cy={r.y(q.y)} r="13" className={css.najgorszy} /> : null}
            <Uchwyt x={r.x(q.x)} y={r.y(q.y)} co="punkt" zapamietaj={zapamietaj} onPrzesun={(x, y, dokladnie) => przesun(i, { x, y }, dokladnie)}><text y="4.5" textAnchor="middle" className={css.litera} data-wybrany={i === wybrany || undefined}>{q.litera}</text></Uchwyt>
          </g>
        ))}
      </svg>
    </div>
  );
}

const SrodekCiezkosci = ({ p, r }: { p: PrzekrojKlockow; r: Rzut }) => <path d={`M${r.x(p.x) - 5} ${r.y(p.y)}h10M${r.x(p.x)} ${r.y(p.y) - 5}v10`} className={tabele.wymiar} />;

function SrodekScinania({ r, s, szerokosc, uchwyt }: { r: Rzut; s: XY; szerokosc: number; uchwyt: UchwytDymkow }) {
  const [x, y] = [r.x(s.x), r.y(s.y)];
  if (x < 6 || x > szerokosc - 6) return null;
  return (
    <Pojecie uchwyt={uchwyt} nazwa="środek ścinania" tytul="Środek ścinania" tresc="Siła, która przechodzi przez ten punkt, zgina pręt, ale go nie skręca. Liczby na rysunku zakładają, że tak właśnie jest, a skręcanie wpisuje się osobno.">
      <circle cx={x} cy={y} r="12" className={tabele.pole} data-pomocnicze="" />
      <path d={`M${x - 4} ${y - 4}l8 8m0 -8l-8 8`} className={css.scinania} />
      <text x={x + 14} y={y + 5} className={tabele.objasniony}>S</text>
    </Pojecie>
  );
}

/** W którą stronę kręci moment i dokąd idzie siła poprzeczna: od tego zależy, z której strony τ się dodają. */
function ZnakSkrecania({ p, r, Ms, V }: { p: PrzekrojKlockow; r: Rzut; Ms: number; V: number }) {
  const [x, y] = [r.x(p.x), r.y(p.y)];
  // Dodatni moment kręci przeciwnie do zegara, a na ekranie kąty rosną zgodnie z nim.
  const l = Ms > 0 ? luk(x, y, 26, 26, 40, -220, 9) : luk(x, y, 26, 26, 140, 400, 9);
  const tau = V === 0 ? 0 : poleKlockow(p, { N: 0, M: 0, Mbok: 0, V, Vbok: 0 })(wMaterial(p, p))?.tau.y ?? 0;
  const s = -Math.sign(tau);
  return (
    <g pointerEvents="none" className={css.dzialanie}>
      <path d={l.linia} /><path d={l.grot} /><text x={x + 30} y={y - 20}>M<tspan dy="3">s</tspan></text>
      {s === 0 ? null : <><path d={`M${x - 40} ${y - s * 14}V${y + s * 8}`} /><path d={grot(x - 40, y + s * 17, 0, s, 10)} /><text x={x - 46} y={y - s * 14 + 4} textAnchor="end">V</text></>}
    </g>
  );
}

const zPlusem = (v: number): string => (v >= 0.005 ? `+${mpa(v)}` : mpa(v));

/** Gdy oś obojętna jest pochylona, jeden wykres po wysokości by kłamał, więc stoją dwie liczby w najdalszych narożach. */
function SkrajneLiczby({ p, sily, r }: { p: PrzekrojKlockow; sily: SilyKlockow; r: Rzut }) {
  const { max, min } = skrajneSigma(p, sily);
  return [max, min].map((q, i) => {
    const lewa = q.x < p.x;
    return <text key={i} x={r.x(q.x) + (lewa ? -16 : 16)} y={r.y(q.y) + (q.y > p.y ? -6 : 16)} className={tabele.wartosc} textAnchor={lewa ? 'end' : 'start'}>{zPlusem(q.sigma)}</text>;
  });
}

interface PropsWykresu {
  p: PrzekrojKlockow;
  sily: SilyKlockow;
  r: Rzut;
  od: number;
  do: number;
  uchwyt: UchwytDymkow;
}

interface RzednaSigma {
  readonly y: number;
  readonly sigma: number;
}

function WykresSigma({ p, sily, r, od, do: dokad, ramka, uchwyt }: PropsWykresu & { ramka: { y0: number; y1: number } }) {
  const s = sigmaKlockow(p, sily);
  const [dol, gora] = [s({ x: p.x, y: ramka.y0 }), s({ x: p.x, y: ramka.y1 })];
  const [min, max] = [Math.min(dol, gora, 0), Math.max(dol, gora, 0)];
  const margines = dokad - od < 140 ? 20 : 36;
  const px = max - min > 0 ? (dokad - od - 2 * margines) / (max - min) : 0;
  const zero = od + margines - min * px;
  const yZera = dol * gora < 0 ? ramka.y0 + ((ramka.y1 - ramka.y0) * dol) / (dol - gora) : null;
  const pole = (a: RzednaSigma, b: RzednaSigma) => `M${zero} ${r.y(a.y)}L${zero + a.sigma * px} ${r.y(a.y)}L${zero + b.sigma * px} ${r.y(b.y)}L${zero} ${r.y(b.y)}Z`;
  const [naDole, naGorze] = [{ y: ramka.y0, sigma: dol }, { y: ramka.y1, sigma: gora }];
  const klasa = (v: number) => (v < 0 ? tabele.poleSciskania : tabele.poleRozciagania);
  const liczba = (y: number, v: number, pod: boolean) => <text x={zero + v * px} y={r.y(y) + (pod ? 16 : -6)} className={tabele.wartosc} textAnchor="middle">{zPlusem(v)}</text>;
  return (
    <g>
      {yZera === null ? <path d={pole(naDole, naGorze)} className={klasa(dol + gora)} />
        : <><path d={pole(naDole, { y: yZera, sigma: 0 })} className={klasa(dol)} /><path d={pole({ y: yZera, sigma: 0 }, naGorze)} className={klasa(gora)} /></>}
      <line x1={zero} x2={zero} y1={r.y(ramka.y0)} y2={r.y(ramka.y1)} className={tabele.zero} />
      {liczba(ramka.y1, gora, false)}{liczba(ramka.y0, dol, true)}
      <Pojecie uchwyt={uchwyt} tytul="Naprężenie normalne σ" tresc="Rozciąga albo ściska wzdłuż pręta. Plus to rozciąganie, minus to ściskanie.">
        <text x={(od + dokad) / 2} y="12" className={tabele.objasniony} textAnchor="middle">σ, MPa</text>
      </Pojecie>
    </g>
  );
}

function WykresTau({ p, sily, r, od, do: dokad, uchwyt }: PropsWykresu) {
  const rozklad = useMemo(() => tauPoWysokosci(p, sily), [p, sily]);
  const [gora, dol] = [wymagane(rozklad[0], 'rozkład τ'), wymagane(rozklad.at(-1), 'rozkład τ')];
  const najwieksze = rozklad.reduce((a, b) => (Math.abs(b.tau) > Math.abs(a.tau) ? b : a));
  const zero = od + 12;
  const px = najwieksze.tau === 0 ? 0 : (dokad - zero - 48) / Math.abs(najwieksze.tau);
  const linia = rozklad.map((q) => `${zKropka(zero + Math.abs(q.tau) * px)} ${zKropka(r.y(q.y))}`).join('L');
  return (
    <g>
      <path d={`M${zero} ${r.y(gora.y)}L${linia}L${zero} ${r.y(dol.y)}Z`} className={tabele.poleStycznych} />
      <text x={zero + Math.abs(najwieksze.tau) * px + 6} y={r.y(najwieksze.y) + 4} className={tabele.wartosc}>{mpa(Math.abs(najwieksze.tau))}</text>
      <Pojecie uchwyt={uchwyt} tytul="Naprężenie styczne τ" tresc="Od siły poprzecznej, ze wzoru V·S/(I·b), gdzie b to cała szerokość materiału na tej wysokości.">
        <text x={(od + dokad) / 2} y="12" className={tabele.objasniony} textAnchor="middle">{(sily.Ms ?? 0) === 0 ? 'τ, MPa' : 'τ od V, MPa'}</text>
      </Pojecie>
    </g>
  );
}

// ---------------------------------------------------------------- punkty

interface OpisHipotezy {
  readonly indeks: string;
  readonly nazwa: string;
  readonly wzor: string;
}

export function TabelaPunktow({ p, lista, wybrany, onWybierz, uchwyt }: { p: PrzekrojKlockow; lista: readonly PunktZNaprezeniem[]; wybrany: number; onWybierz: (i: number) => void; uchwyt: UchwytDymkow }) {
  const hipoteza = useKlocki((s) => s.hipoteza);
  const { material: { f }, punkty: reczne, sily: { Ms = 0 } } = useKlocki((s) => s.przekroj);
  const zly = najgorszy(lista, hipoteza);
  const miejsca = (): XY[] => lista.map(({ x, y }) => ({ x, y }));
  const ustaw = (nowe: XY[] | null) => zmien((q) => ({ ...q, punkty: nowe }));
  const naglowek = (h: Hipoteza, { indeks, nazwa, wzor }: OpisHipotezy) => (
    <th scope="col"><Pojecie wTekscie uchwyt={uchwyt} tytul={`Naprężenie zredukowane, ${nazwa}`} tresc={`Jedno rozciąganie, tak samo groźne jak σ i τ razem: ${wzor}. Porównuje się je z wytrzymałością f.`}>{h === hipoteza ? <b>σ<sub>{indeks}</sub></b> : <>σ<sub>{indeks}</sub></>}</Pojecie></th>
  );
  return (
    <div className={css.obok}>
      <table className={tabele.tabela}>
        <caption className="tylko-czytnik">Naprężenia w punktach, MPa</caption>
        <thead><tr><th scope="col" className={css.lewa}>Punkt</th><th scope="col">σ</th>{Ms === 0 ? <th scope="col">τ</th> : <><th scope="col"><Pojecie wTekscie uchwyt={uchwyt} tytul="Od siły poprzecznej" tresc="Dodaje się do części od skręcania ze znakiem, więc z jednej strony przekroju jest większe, a z drugiej mniejsze.">τ<sub>V</sub></Pojecie></th><th scope="col"><Pojecie wTekscie uchwyt={uchwyt} tytul="Od skręcania" tresc="Idzie wzdłuż brzegu. W środku dłuższego boku jest największe, a w narożu jest zerem.">τ<sub>s</sub></Pojecie></th></>}{naglowek('huber', { indeks: 'H', nazwa: 'hipoteza Hubera', wzor: '√(σ² + 3τ²)' })}{naglowek('treska', { indeks: 'T', nazwa: 'hipoteza Treski', wzor: '√(σ² + 4τ²)' })}</tr></thead>
        <tbody>
          {lista.map((q, i) => (
            <tr key={q.litera} className={tabele.wiersz} data-wskazany={i === wybrany || undefined} onClick={() => onWybierz(i)}>
              <th scope="row"><Odnosnik aria-pressed={i === wybrany}>{q === zly ? <b>{q.litera}, najgorszy</b> : q.litera}</Odnosnik></th>
              <td>{mpa(q.sigma)}</td>{Ms === 0 ? <td>{mpa(q.tau)}</td> : <><td>{mpa(q.tauV)}</td><td>{mpa(q.tauS)}</td></>}
              {(['huber', 'treska'] as const).map((h) => <td key={h} className={tabele.wykorzystanie} data-stan={q[h] > f ? 'zle' : undefined} data-zwykle={h !== hipoteza || undefined}>{mpa(q[h])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <Przyciski>
        {lista.length < 8 ? <Przycisk znak={Plus} onClick={() => { ustaw([...miejsca(), wMaterial(p, { x: p.x, y: p.y })]); onWybierz(lista.length); }}>Punkt</Przycisk> : null}
        {lista.length > 1 ? <Przycisk znak={X} onClick={() => { ustaw(miejsca().filter((_, i) => i !== wybrany)); onWybierz(0); }}>Usuń {lista[wybrany]?.litera}</Przycisk> : null}
        {reczne ? <Przycisk znak={RotateCcw} onClick={() => ustaw(null)}>Punkty z programu</Przycisk> : null}
      </Przyciski>
      <CienkieScianki />
      <KatSkreceniaPreta p={p} />
    </div>
  );
}

const mikro = (v: number): string => zapis(v * 1e6, 1);

/** Jeden punkt z bliska: naprężenia główne, koło Mohra i odkształcenia z E i ν. */
export function PunktZBliska({ p, q, uchwyt, szerokosc }: { p: PrzekrojKlockow; q: PunktZNaprezeniem; uchwyt: UchwytDymkow; szerokosc: number }) {
  const { E, nu } = useKlocki((s) => s.przekroj.material);
  const kostka = stanKostki({ sigma: q.sigma, tau: { y: q.tauY ?? 0, z: -(q.tauX ?? 0) } });
  const { epsX, epsY, gamma } = odksztalcenia(q.sigma, q.tau, E * 1e3, nu);
  const w = Math.min(szerokosc, 340);
  const wiersze = [
    { litera: 'ε', indeks: 'x', opis: 'Wydłużenie wzdłuż pręta: σ / E.', v: epsX }, { litera: 'ε', indeks: 'y', opis: 'Zwężenie w poprzek: -ν·σ / E.', v: epsY },
    { litera: 'γ', indeks: '', opis: 'Zmiana kąta prostego: 2(1 + ν)·τ / E.', v: gamma },
  ];
  return (
    <section className={css.wklad}>
      <h2>Punkt {q.litera} z bliska</h2>
      {q.nieznana ? <p>Przekrój jest zamknięty i nie ma osi symetrii, więc poziomej części τ nie da się tu policzyć z samej równowagi. Liczby jej nie zawierają.</p> : null}
      <div className={css.zBliska}>
        <svg className={tabele.rysunek} width={w} height={150} role="group" aria-label={`Naprężenia główne w punkcie ${q.litera}: ${mpa(kostka.s1)} i ${mpa(kostka.s2)} MPa`}>
          <Liczby kostka={kostka} skrecany={false} x={4} y={34} uchwyt={uchwyt} />
          <Kolo kostka={kostka} fct={Infinity} kolumna={{ od: 130, do: w - 4 }} cy={74} uchwyt={uchwyt} />
        </svg>
        <table className={`${tabele.tabela} ${rdzen.tabela} ${css.waska}`}>
          <caption className="tylko-czytnik">Odkształcenia</caption>
          <tbody>
            {wiersze.map(({ litera, indeks, opis, v }) => (
              <tr key={litera + indeks}><th scope="row"><Pojecie wTekscie uchwyt={uchwyt} tytul="Odkształcenie" tresc={opis}>{litera}{indeks ? <sub>{indeks}</sub> : null}</Pojecie>, <span className={tabele.cichy}>10⁻⁶</span></th><td>{mikro(v)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <PoCzasie sigma={q.sigma} litera={q.litera} />
      <DrogaPunktu p={p} q={q} />
    </section>
  );
}

/** Wzory dla tego jednego punktu: σ, oba τ i naprężenie zredukowane. */
function DrogaPunktu({ p, q }: { p: PrzekrojKlockow; q: PunktZNaprezeniem }) {
  const sily = useKlocki((s) => s.przekroj.sily);
  const [otwarta, otworz] = useState(false);
  const [nauka, uczSie] = useState(false);
  const { x, y } = q;
  const kroki = useMemo(() => (otwarta ? krokiPunktuKlockow(p, sily, { x, y }) : null), [otwarta, p, sily, x, y]);
  return (
    <>
      <Przyciski>
        <Przycisk znak={Calculator} aria-expanded={otwarta} onClick={() => otworz(!otwarta)}>Wzory i podstawienia</Przycisk>
        {otwarta ? <Przycisk znak={GraduationCap} aria-pressed={nauka} onClick={() => uczSie(!nauka)}>Krok po kroku</Przycisk> : null}
      </Przyciski>
      {kroki ? <Tok kroki={kroki} nauka={nauka} /> : null}
    </>
  );
}

