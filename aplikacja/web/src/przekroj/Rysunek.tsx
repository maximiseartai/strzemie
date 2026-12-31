/** Przekrój w skali, a obok na tej samej wysokości odkształcenia, naprężenia i siły wypadkowe. */
import { useId, useMemo, type ReactNode, type Ref } from 'react';
import { geometriaPrzekroju, type Projekt, type StanPrzekroju, type StrefaStrzemion } from '@strzemie/silnik';
import { liczba, zapis, zJednostka } from '../format.ts';
import { Pojecie, type UchwytDymkow } from './Dymki.tsx';
import { gladkiRozklad, maMoment, silaRozciagania, skokTau, wysokoscUzyteczna, zginanyUkosnie, type SkokTau, type Wiersz } from './odczyt.ts';
import {
  obrysBetonu, poleWykresu, ramionaWewnetrzne, sciezkaStrzemienia, skalaWykresu, utworzUklad, zbrojeniePolek, type Kolumna, type Uklad,
} from './uklad.ts';
import { szerokoscCalkowita } from './nazwa.ts';
import type { Wytrzymalosci } from '../stan/wytrzymalosci.ts';
import { Naroza, osNaRysunku, OsUkosna } from './Ukosnie.tsx';
import css from './przekroj.module.css';

type Zakres =
  /** Domyślnie sam przekrój z naprężeniami. `szczegoly` dodaje odkształcenia, siły i wysokość użyteczną. */
  /** `styczne`: część największej siły poprzecznej w belce, od 0 do 1. null = naprężeń stycznych nie pokazujemy, a miejsce na nie zostaje puste. */
  | { samPrzekroj?: undefined; szczegoly: boolean; styczne: number | null }
  /** Sam przekrój z wymiarami, bez kolumn z odkształceniami i naprężeniami. Wartość to strona rozciągana, od niej zależy d. */
  | { samPrzekroj: 'dol' | 'gora' };

type Props = Zakres & {
  ref: Ref<SVGSVGElement>;
  szerokosc: number;
  opis: string;
  projekt: Projekt;
  przekroj: StanPrzekroju | null;
  wiersze: readonly Wiersz[];
  strefa: StrefaStrzemion | null;
  /** null = nie ma naprężeń, do których trzeba by ją odnieść. */
  wytrzymalosci: Wytrzymalosci | null;
  /** Największa krzywizna w belce, 1/m. Dzięki niej wykres odkształceń rośnie i maleje przy ruchu wzdłuż belki. */
  krzywiznaMax: number;
  uchwyt: UchwytDymkow;
  wskazany: string | null;
  zaznaczonaGrupa: string | null;
  onWskaz: (klucz: string | null) => void;
  onZaznacz: (idGrupy: string) => void;
};

export default function Rysunek({
  ref, szerokosc, opis, projekt, przekroj, wiersze, strefa, wytrzymalosci, krzywiznaMax, uchwyt, wskazany, zaznaczonaGrupa, onWskaz, onZaznacz, ...zakres
}: Props) {
  const { samPrzekroj, szczegoly, styczne } = zakres.samPrzekroj === undefined ? zakres : { samPrzekroj: zakres.samPrzekroj, szczegoly: false, styczne: null };
  const id = useId();
  const { przekroj: ksztalt, zbrojenie } = projekt;
  const { otulina } = zbrojenie;
  const geometria = useMemo(() => geometriaPrzekroju(ksztalt), [ksztalt]);
  const ukosnie = samPrzekroj === undefined && zginanyUkosnie(przekroj);
  const u = utworzUklad(ksztalt, szerokosc, samPrzekroj ? 'sam' : ukosnie ? 'ukosny' : szczegoly ? 'pelny' : 'naprezenia');
  const obrys = obrysBetonu(ksztalt, u);
  const rozciaganaGora = samPrzekroj ? samPrzekroj === 'gora' : (przekroj?.M ?? 0) < 0;
  // Sam przekrój nie ma nagłówków kolumn, a rysunek na ekranie nie ma otuliny, więc obcinamy miejsce, które na nie czeka.
  const [nad, pod] = ksztalt.ksztalt !== 'teowy' ? [6, 34] : ksztalt.polka === 'gora' ? [20, 34] : [34, 20];
  const widok = samPrzekroj ? [0, u.gora - nad, u.przekroj.do, u.dol - u.gora + nad + pod] as const : [0, 0, u.szerokosc, u.wysokosc - 18] as const;
  const d = wysokoscUzyteczna(projekt, wiersze, rozciaganaGora);
  const zginany = przekroj !== null && maMoment(przekroj);
  const os = zginany && !ukosnie ? przekroj.yOsi : null;
  const pochylona = ukosnie && przekroj ? osNaRysunku(przekroj, u) : null;
  const yOsi = os === null ? null : u.y(os);
  const zarysowany = przekroj?.zarysowany ?? false;
  const [powyzej, ponizej] = [{ y: u.gora, height: Math.max((yOsi ?? u.gora) - u.gora, 0) }, { y: yOsi ?? u.dol, height: Math.max(u.dol - (yOsi ?? u.dol), 0) }];
  return (
    <svg ref={ref} className={css.rysunek} width={widok[2]} height={widok[3]} viewBox={widok.join(' ')} role="group" aria-label={opis}>
      <defs>
        <clipPath id={`${id}-obrys`}><path d={obrys} /></clipPath>
        <pattern id={`${id}-kreski`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line y2="5" className={css.kreska} />
        </pattern>
      </defs>

      <path d={obrys} className={css.beton} />
      {yOsi === null ? null : (
        <g clipPath={`url(#${id}-obrys)`}>
          <rect className={css.strefaSciskana} x="0" width={u.przekroj.do} {...(rozciaganaGora ? ponizej : powyzej)} />
          <rect className={zarysowany ? css.betonPekniety : css.strefaRozciagana} x="0" width={u.przekroj.do} {...(rozciaganaGora ? powyzej : ponizej)} />
          {zarysowany ? <rect fill={`url(#${id}-kreski)`} x="0" width={u.przekroj.do} {...(rozciaganaGora ? powyzej : ponizej)} /> : null}
        </g>
      )}
      {pochylona ? (
        <g clipPath={`url(#${id}-obrys)`}>
          <path className={css.strefaSciskana} d={pochylona.sciskana} />
          <path className={zarysowany ? css.betonPekniety : css.strefaRozciagana} d={pochylona.rozciagana} />
          {zarysowany ? <path fill={`url(#${id}-kreski)`} d={pochylona.rozciagana} /> : null}
        </g>
      ) : null}
      <path d={obrys} className={css.obrys} />

      {strefa ? (
        <g className={css.strzemie} strokeWidth={Math.max(strefa.srednica * u.skala, 1.5)}>
          <path d={sciezkaStrzemienia(ksztalt, u, otulina, strefa.srednica)} />
          {ramionaWewnetrzne(ksztalt, { otulina, srednica: strefa.srednica, ramiona: strefa.ramiona }).map((z) => (
            <line key={z} x1={u.z(z)} x2={u.z(z)} y1={u.y(ksztalt.h - otulina - strefa.srednica / 2)} y2={u.y(otulina + strefa.srednica / 2)} />
          ))}
        </g>
      ) : null}
      {zbrojenie.polki && geometria.polki.length > 0 ? (
        <path d={zbrojeniePolek(geometria, u, zbrojenie)} className={css.strzemie} strokeWidth={Math.max(zbrojenie.polki.srednica * u.skala, 1.5)} clipPath={`url(#${id}-obrys)`} />
      ) : null}

      <Wymiary u={u} projekt={projekt} d={(szczegoly && !ukosnie) || samPrzekroj ? d : null} rozciaganaGora={rozciaganaGora} uchwyt={uchwyt} zOtulina={samPrzekroj !== undefined} />

      {wiersze.map((w) => (
        <g
          key={w.klucz}
          className={css.prety}
          onPointerEnter={() => onWskaz(w.klucz)}
          onPointerLeave={() => onWskaz(null)}
          onClick={() => onZaznacz(w.idGrupy)}
        >
          {w.prety.filter((p) => !u.urwana || Math.abs(p.z * u.skala) + (w.srednica * u.skala) / 2 < u.polPolki).map((p) => (
            <Pret
              key={p.z}
              x={u.z(p.z)}
              y={u.y(p.y)}
              r={(w.srednica * u.skala) / 2}
              wiersz={w}
              fy={wytrzymalosci?.fy ?? Number.NaN}
              wskazany={w.klucz === wskazany}
              zaznaczony={w.idGrupy === zaznaczonaGrupa}
            />
          ))}
        </g>
      ))}

      {przekroj && wytrzymalosci ? (
        <>
          {szczegoly && !ukosnie ? <Odksztalcenia u={u} beton={przekroj.beton} h={ksztalt.h} krzywiznaMax={krzywiznaMax} uchwyt={uchwyt} /> : null}
          {ukosnie ? null : <Naprezenia u={u} beton={przekroj.beton} wiersze={wiersze} wytrzymalosci={wytrzymalosci} rozciaganaGora={rozciaganaGora} uchwyt={uchwyt} />}
          {styczne === null ? null : <Styczne u={u} tau={przekroj.tau} skok={skokTau(przekroj.tau, geometria.polki)} udzial={styczne} uchwyt={uchwyt} />}
          {szczegoly && !ukosnie ? <Sily u={u} przekroj={przekroj} wiersze={wiersze} uchwyt={uchwyt} /> : null}
          {pochylona && przekroj.os ? <OsUkosna os={pochylona} kat={przekroj.os.kat} uchwyt={uchwyt} /> : null}
          {ukosnie && przekroj.naroza ? <Naroza u={u} naroza={przekroj.naroza} uchwyt={uchwyt} /> : null}
          {os !== null && yOsi !== null ? (
            <OsObojetna
              u={u}
              y={yOsi}
              odSciskanej={rozciaganaGora ? os : ksztalt.h - os}
              rozciaganaGora={rozciaganaGora}
              zarysowany={zarysowany}
              uchwyt={uchwyt}
            />
          ) : null}
        </>
      ) : null}
    </svg>
  );
}

/** Krycie koloru naprężenia. Zero jest przezroczyste, wytrzymałość materiału daje pełny kolor. */
const moc = (sigma: number, wytrzymalosc: number): number =>
  Number.isFinite(sigma) ? Math.min(Math.abs(sigma) / wytrzymalosc, 1) * 0.9 : 0;

function Pret({ x, y, r, wiersz: { sigma, stan }, fy, wskazany, zaznaczony }: {
  x: number; y: number; r: number; wiersz: Wiersz; fy: number; wskazany: boolean; zaznaczony: boolean;
}) {
  const klasa = sigma < 0 ? css.sciskany : css.rozciagany;
  return (
    <>
      <circle cx={x} cy={y} r={Math.max(r + 4, 11)} className={css.pole} data-pomocnicze="" />
      <circle cx={x} cy={y} r={r} className={css.pretTlo} />
      {Number.isFinite(sigma) ? <circle cx={x} cy={y} r={r} className={klasa} fillOpacity={moc(sigma, fy)} /> : null}
      {stan === 'uplastyczniony' || stan === 'zerwany' ? <circle cx={x} cy={y} r={r + 1.5} className={css.uplastyczniony} /> : null}
      {stan === 'zerwany' ? <path d={`M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`} className={css.zerwany} /> : null}
      {wskazany || zaznaczony ? <circle cx={x} cy={y} r={r + 3} className={zaznaczony ? css.zaznaczony : css.wskazany} data-pomocnicze="" /> : null}
    </>
  );
}

/** Otulinę podajemy tylko w druku. Na ekranie stoi obok, w danych. */
function Wymiary({ u, projekt, d, rozciaganaGora, uchwyt, zOtulina }: {
  u: Uklad; projekt: Projekt; d: number | null; rozciaganaGora: boolean; uchwyt: UchwytDymkow; zOtulina: boolean;
}) {
  const { przekroj: p, zbrojenie: { otulina } } = projekt;
  // Kątowy nie jest symetryczny względem osi z, więc środek rysunku liczymy z kolumny.
  const srodek = (u.przekroj.od + u.przekroj.do) / 2;
  const lewa = srodek - u.polSrodnika;
  // Otulina i szerokość środnika stoją po tej stronie, po której nie ma półki.
  const odwrocony = p.ksztalt === 'teowy' && p.polka === 'dol';
  const krawedz = odwrocony ? u.gora : u.dol;
  const strona = odwrocony ? -1 : 1;
  const yOtuliny = krawedz + strona * 9;
  const ySzerokosci = krawedz + strona * (zOtulina ? 25 : 12);
  return (
    <>
      <WymiarPionowy x={u.przekroj.od + 7} a={u.gora} b={u.dol}>h {liczba(p.h, 'wymiar')}</WymiarPionowy>
      {d === null ? null : (
        <Pojecie
          uchwyt={uchwyt}
          tytul="Wysokość użyteczna d"
          tresc="Odległość od krawędzi ściskanej do środka prętów rozciąganych. To ona, a nie całe h, decyduje o nośności na zginanie."
        >
          <WymiarPionowy x={u.przekroj.do - 7} a={rozciaganaGora ? u.y(d) : u.gora} b={rozciaganaGora ? u.dol : u.y(p.h - d)} objasniony>
            d {liczba(d, 'wymiar')}
          </WymiarPionowy>
        </Pojecie>
      )}
      {zOtulina ? (
        <>
          <path d={linia(lewa, yOtuliny, lewa + otulina * u.skala, yOtuliny)} className={css.wymiar} />
          <text x={lewa + otulina * u.skala + 5} y={yOtuliny + 4} className={css.podpis}>otulina {liczba(otulina, 'wymiar')}</text>
        </>
      ) : null}
      <path d={linia(lewa, ySzerokosci, lewa + 2 * u.polSrodnika, ySzerokosci)} className={css.wymiar} />
      <text x={srodek} y={ySzerokosci + 4} className={css.podpis} textAnchor="middle">
        {p.ksztalt === 'teowy' ? <>b<tspan dy="2.5" className="indeks">w</tspan><tspan dy="-2.5"> </tspan></> : 'b'} {liczba(p.ksztalt === 'teowy' ? p.bw : szerokoscCalkowita(p), 'wymiar')}
      </text>
      {p.ksztalt === 'teowy' ? (
        <text x={u.z(0)} y={odwrocony ? u.dol + 14 : u.gora - 7} className={css.podpis} textAnchor="middle">
          półka {liczba(p.bf, 'wymiar')} × {liczba(p.hf, 'wymiar')}
        </text>
      ) : null}
    </>
  );
}

/** Linia wymiarowa z ukośnymi kreskami na końcach, jak na rysunku budowlanym. */
const linia = (x1: number, y1: number, x2: number, y2: number): string =>
  `M${x1} ${y1}L${x2} ${y2}M${x1 - 2.5} ${y1 + 2.5}l5 -5M${x2 - 2.5} ${y2 + 2.5}l5 -5`;

function WymiarPionowy({ x, a, b, objasniony = false, children }: { x: number; a: number; b: number; objasniony?: boolean; children: ReactNode }) {
  const srodek = (a + b) / 2;
  return (
    <>
      <path d={linia(x, a, x, b)} className={css.wymiar} />
      <text transform={`translate(${x + 4} ${srodek}) rotate(-90)`} className={objasniony ? css.objasniony : css.podpis} textAnchor="middle">{children}</text>
    </>
  );
}

function Naglowek({ k, uchwyt, tytul, tresc, children }: { k: Kolumna; uchwyt: UchwytDymkow; tytul: string; tresc: string; children: string }) {
  return (
    <Pojecie uchwyt={uchwyt} tytul={tytul} tresc={tresc}>
      <rect x={k.od} width={k.do - k.od} y="0" height="18" className={css.pole} data-pomocnicze="" />
      <text x={(k.od + k.do) / 2} y="12" className={css.objasniony} textAnchor="middle">{children}</text>
    </Pojecie>
  );
}

function Odksztalcenia({ u, beton, h, krzywiznaMax, uchwyt }: {
  u: Uklad; beton: StanPrzekroju['beton']; h: number; krzywiznaMax: number; uchwyt: UchwytDymkow;
}) {
  const punkty = beton.map((p) => ({ y: p.y, v: p.epsilon }));
  const wartosci = punkty.map((p) => p.v);
  const k = u.epsilon;
  const { zero, px } = skalaWykresu(k, { ulamekZera: 0.38, sciskanie: -Math.min(...wartosci), rozciaganie: Math.max(...wartosci) });
  // Krzywizna w 1/m razy wysokość w mm daje promile.
  const skala = Math.min(px, (k.do - k.od) / Math.max(krzywiznaMax * h, Number.MIN_VALUE));
  return (
    <>
      <Naglowek k={k} uchwyt={uchwyt} tytul="Odkształcenie ε" tresc="O ile materiał się skraca lub wydłuża, w promilach. Minus i niebieski to ściskanie, plus i pomarańczowy to rozciąganie. Przekrój po zgięciu pozostaje płaski, dlatego ten wykres jest linią prostą.">ε, ‰</Naglowek>
      <PolaWykresu u={u} punkty={punkty} zero={zero} skala={skala} />
      <WartosciSkrajne u={u} k={k} dol={liczba(wartosci[0] ?? Number.NaN, 'promile')} gora={liczba(wartosci.at(-1) ?? Number.NaN, 'promile')} />
    </>
  );
}

function PolaWykresu({ u, punkty, zero, skala }: { u: Uklad; punkty: { y: number; v: number }[]; zero: number; skala: number }) {
  return (
    <>
      <path d={poleWykresu(punkty, u, zero, skala, -1)} className={css.poleSciskania} />
      <path d={poleWykresu(punkty, u, zero, skala, 1)} className={css.poleRozciagania} />
      <line x1={zero} x2={zero} y1={u.gora} y2={u.dol} className={css.zero} />
    </>
  );
}

function WartosciSkrajne({ u, k, gora, dol }: { u: Uklad; k: Kolumna; gora: string; dol: string }) {
  const x = (k.od + k.do) / 2;
  return (
    <>
      <text x={x} y={u.gora - 6} className={css.wartosc} textAnchor="middle">{gora}</text>
      <text x={x} y={u.dol + 14} className={css.wartosc} textAnchor="middle">{dol}</text>
    </>
  );
}

function Naprezenia({ u, beton, wiersze, wytrzymalosci, rozciaganaGora, uchwyt }: {
  u: Uklad; beton: StanPrzekroju['beton']; wiersze: readonly Wiersz[]; wytrzymalosci: Wytrzymalosci; rozciaganaGora: boolean; uchwyt: UchwytDymkow;
}) {
  const punkty = beton.map((p) => ({ y: p.y, v: p.sigma }));
  const k = u.sigma;
  const najwieksze = (v: readonly number[], granica: number) => v.reduce((m, s) => (Number.isFinite(s) ? Math.max(m, Math.abs(s)) : m), granica);
  const bMax = najwieksze(punkty.map((p) => p.v), wytrzymalosci.fc);
  const sMax = najwieksze(wiersze.map((w) => w.sigma), wytrzymalosci.fy);
  const { zero, px } = skalaWykresu(k, { ulamekZera: 0.5, sciskanie: bMax, rozciaganie: bMax });
  const pxStali = skalaWykresu(k, { ulamekZera: 0.5, sciskanie: sMax, rozciaganie: sMax }).px;
  const skrajny = wiersze.reduce<Wiersz | null>((m, w) => (w.sigma > (m?.sigma ?? 0) ? w : m), null);
  // Podpis pręta odsuwamy w głąb przekroju, aż minie sąsiednie warstwy zbrojenia.
  let yPodpisu = skrajny ? u.y(skrajny.y) + (rozciaganaGora ? 15 : -6) : 0;
  const warstwy = wiersze.filter((w) => w.sigma > 0).map((w) => u.y(w.y)).sort((a, b) => (rozciaganaGora ? a - b : b - a));
  for (const y of warstwy) if (y > yPodpisu - 12 && y < yPodpisu + 3) yPodpisu = y + (rozciaganaGora ? 15 : -6);
  const naKrawedzi = (sigma: number | undefined) => (sigma === undefined || Math.abs(sigma) < 0.05 ? '' : liczba(sigma, 'sigmaBetonu'));
  return (
    <>
      <Naglowek
        k={k}
        uchwyt={uchwyt}
        tytul="Naprężenie σ"
        tresc={`Siła na jednostkę pola. Pole pokazuje beton, a poziome linie pręty. Każdy materiał ma własną skalę: do krawędzi wykresu sięga jego wytrzymałość, ${zJednostka(wytrzymalosci.fc, 'sigmaBetonu')} dla betonu i ${zJednostka(wytrzymalosci.fy, 'sigmaStali')} dla stali.`}
      >
        σ, MPa
      </Naglowek>
      <PolaWykresu u={u} punkty={punkty} zero={zero} skala={px} />
      {wiersze.filter((w) => Math.abs(w.sigma) > 0).map((w) => (
        <line key={w.klucz} x1={zero} x2={zero + w.sigma * pxStali} y1={u.y(w.y)} y2={u.y(w.y)} className={w.sigma < 0 ? css.stalSciskana : css.stalRozciagana} />
      ))}
      <WartosciSkrajne u={u} k={k} dol={naKrawedzi(beton[0]?.sigma)} gora={naKrawedzi(beton.at(-1)?.sigma)} />
      {skrajny ? (
        <text x={k.do} y={yPodpisu} className={css.wartosc} textAnchor="end">{liczba(skrajny.sigma, 'sigmaStali')}</text>
      ) : null}
    </>
  );
}

const OPIS_TAU = 'Jak mocno sąsiednie warstwy betonu próbują się po sobie przesunąć. W półce to średnia z całej jej szerokości.';
const OPIS_SKOKU = ' Przez półkę i środnik przechodzi ta sama siła, a środnik jest węższy, dlatego na ich styku wykres skacze.';

/** Wykres stoi na tej samej wysokości co przekrój. Liczby są przy skoku i w miejscu największego naprężenia. */
function Styczne({ u, tau, skok, udzial, uchwyt }: { u: Uklad; tau: StanPrzekroju['tau']; skok: SkokTau | null; udzial: number; uchwyt: UchwytDymkow }) {
  const k = u.tau;
  const { najwieksze } = tau;
  const px = najwieksze.tau > 0 ? ((k.do - k.od) * udzial) / najwieksze.tau : 0;
  const yNajwieksze = Math.min(Math.max(u.y(najwieksze.y) + 4, u.gora + 10), u.dol - 2);
  // Liczba przy styku stoi po tej stronie, której dotyczy: w górę od niego jest półka górna, w dół dolna.
  const wGlab = skok?.strona === 'dol' ? -1 : 1;
  const yStyku = skok ? u.y(skok.y) : 0;
  // W wąskiej kolumnie trzy liczby by się zlały. Zostaje skok, bo to on wymaga wyjaśnienia.
  const osobno = !skok || (k.do - k.od > 48 && najwieksze.tau > 1.03 * skok.wSrodniku && Math.abs(yNajwieksze - 4 - yStyku) > 26);
  return (
    <>
      <Naglowek k={k} uchwyt={uchwyt} tytul="Naprężenie styczne τ" tresc={OPIS_TAU + (skok ? OPIS_SKOKU : '')}>τ, MPa</Naglowek>
      <path d={poleWykresu(gladkiRozklad(tau.rozklad).map((p) => ({ y: p.y, v: p.tau })), u, k.od, px, 1)} className={css.poleStycznych} />
      <line x1={k.od} x2={k.od} y1={u.gora} y2={u.dol} className={css.zero} />
      {skok ? (
        <>
          <text x={Math.min(k.od + skok.wPolce * px + 4, k.do - 24)} y={yStyku - wGlab * 5 + (wGlab < 0 ? 9 : 0)} className={css.wartosc}>{zapis(skok.wPolce, 2)}</text>
          <text x={Math.max(k.od + skok.wSrodniku * px - 4, k.od + 28)} y={yStyku + wGlab * 5 + (wGlab > 0 ? 9 : 0)} className={css.wartosc} textAnchor="end">{zapis(skok.wSrodniku, 2)}</text>
        </>
      ) : null}
      {osobno && najwieksze.tau >= 0.005 ? (
        <text x={Math.max(k.od + najwieksze.tau * px - 4, k.od + 28)} y={yNajwieksze} className={css.wartosc} textAnchor="end">{zapis(najwieksze.tau, 2)}</text>
      ) : null}
    </>
  );
}

function Sily({ u, przekroj, wiersze, uchwyt }: { u: Uklad; przekroj: StanPrzekroju; wiersze: readonly Wiersz[]; uchwyt: UchwytDymkow }) {
  const k = u.sily;
  const stal = silaRozciagania(wiersze);
  const beton = Math.abs(przekroj.silaBetonu);
  const saSily = beton >= 0.05 && Number.isFinite(przekroj.yBetonu);
  const yBetonu = u.y(przekroj.yBetonu);
  const yStali = stal ? u.y(stal.y) : null;
  // Podpisy sił stoją na zewnątrz pary, ramię w środku.
  const nadStala = yStali !== null && yStali < yBetonu;
  const x = (k.od + k.do) / 2;
  return (
    <>
      <Naglowek k={k} uchwyt={uchwyt} tytul="Siły wewnętrzne" tresc="Beton ściska z jednej strony osi, pręty ciągną z drugiej. Ta para sił równoważy moment od obciążenia. Ściskane pręty pomagają betonowi, ich siła jest w tabeli.">siły, kN</Naglowek>
      {saSily ? (
        <>
          <path d={strzalka(k.do, k.od, yBetonu)} className={css.silaBetonu} />
          <text x={x} y={yBetonu + (nadStala ? 16 : -7)} className={css.wartosc} textAnchor="middle">{liczba(beton, 'sila')}</text>
        </>
      ) : null}
      {stal && yStali !== null && stal.sila >= 0.05 ? (
        <>
          <path d={strzalka(k.od, k.do, yStali)} className={css.silaStali} />
          <text x={x} y={yStali + (nadStala ? -7 : 16)} className={css.wartosc} textAnchor="middle">{liczba(stal.sila, 'sila')}</text>
        </>
      ) : null}
      {saSily && yStali !== null && Math.abs(yStali - yBetonu) > 30 ? (
        <Pojecie uchwyt={uchwyt} tytul="Ramię sił z" tresc="Odległość między siłą w betonie a siłą w prętach. Moment to siła razy ramię, więc im większe ramię, tym mniej stali potrzeba.">
          <path d={linia(x, Math.min(yBetonu, yStali), x, Math.max(yBetonu, yStali))} className={css.wymiar} />
          <text x={x} y={(yBetonu + yStali) / 2 + 4} className={css.objasniony} textAnchor="middle">z {liczba(przekroj.ramie, 'wymiar')}</text>
        </Pojecie>
      ) : null}
    </>
  );
}

const strzalka = (odX: number, doX: number, y: number): string => {
  const k = Math.sign(doX - odX) * 6;
  return `M${odX} ${y}H${doX - k / 2}M${doX - k} ${y - 4}L${doX} ${y}L${doX - k} ${y + 4}`;
};

function OsObojetna({ u, y, odSciskanej, rozciaganaGora, zarysowany, uchwyt }: {
  u: Uklad; y: number; odSciskanej: number; rozciaganaGora: boolean; zarysowany: boolean; uchwyt: UchwytDymkow;
}) {
  const strona = rozciaganaGora ? 'Powyżej' : 'Poniżej';
  const tresc = `Na tej linii beton nie jest ani ściskany, ani rozciągany. Leży ${zJednostka(odSciskanej, 'wymiar')} od krawędzi ściskanej. ${
    zarysowany
      ? `${strona} niej beton jest rozciągany i popękał, więc nie przenosi sił. Rozciąganie przejmują pręty.`
      : `${strona} niej beton jest rozciągany, ale jeszcze nie pękł, więc pracuje razem z prętami.`
  }`;
  return (
    <Pojecie uchwyt={uchwyt} tytul="Oś obojętna" tresc={tresc}>
      <rect x={u.z(0) - u.polSrodnika} width={u.sigma.do - u.z(0) + u.polSrodnika} y={y - 5} height="10" className={css.pole} data-pomocnicze="" />
      <line x1={u.z(0) - u.polSrodnika - 4} x2={u.sigma.do} y1={y} y2={y} className={css.os} />
      <text x={u.z(0)} y={rozciaganaGora ? y - 5 : y + 13} className={css.objasniony} textAnchor="middle">{u.polSrodnika < 38 ? 'oś' : 'oś obojętna'}</text>
    </Pojecie>
  );
}
