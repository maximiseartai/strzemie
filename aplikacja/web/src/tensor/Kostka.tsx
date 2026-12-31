import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { doCyfr, zKropka } from '@strzemie/silnik/zapis';
import { bezResztek, najwiekszyModul } from '@strzemie/uklady';
import {
  dlugosc,
  glowne,
  macierzTensora,
  najblizszeOsieGlowne,
  naPlaszczyznie,
  obroconeOsie,
  OSIE,
  wOsiach,
  type Macierz3,
  type NaPlaszczyznie,
  type Os,
  type Tensor,
  type Wektor3,
} from '@strzemie/silnik';
import { W4 } from '../przemieszczenia/liczby.ts';
import { grot } from '../schemat/ksztalty.ts';
import { naEkran, naProstych, przekrojKostki, scianyKostki, W_GORE, W_PRAWO, type PunktEkranu, type Rzut3D, type Sciana } from './rzut.ts';
import { ustawTensor } from './stan.ts';
import { gest } from '../ui/gest.ts';
import css from './tensor.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const POL_KRAWEDZI_PX = 68;

const NAJDLUZSZA_STRZALKA = 1.35;

const RADIANOW_NA_PX = 0.012;

const PRZYCIAGA_OD = 0.05;

const DOLNE = ['₁', '₂', '₃'] as const;

const linia = (punkty: readonly PunktEkranu[]): string => `M${punkty.map(([x, y]) => `${zKropka(x)} ${zKropka(y)}`).join('L')}`;

interface PropsStrzalki {
  rzut: Rzut3D;
  od: Wektor3;
  dokad: Wektor3;
  rodzaj: 'rozciaganie' | 'sciskanie' | 'scinanie' | 'wektor';
}

function Strzalka({ rzut, od, dokad, rodzaj }: PropsStrzalki) {
  const [a, b] = [naEkran(rzut, od), naEkran(rzut, dokad)];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const L = Math.hypot(dx, dy);

  if (L < 1) return null;

  const rozmiar = Math.min(9, 0.6 * L);

  return (
    <g className={css.strzalka} data-rodzaj={rodzaj}>
      <path d={linia([a, [b[0] - (dx / L) * rozmiar * 0.7, b[1] - (dy / L) * rozmiar * 0.7]])} />
      <path d={grot(b[0], b[1], dx, dy, rozmiar)} />
    </g>
  );
}

function Podpis({ rzut, przy, dalej, tekst, mocny = false }: { rzut: Rzut3D; przy: Wektor3; dalej: Wektor3; tekst: string; mocny?: boolean }) {
  const [a, b] = [naEkran(rzut, przy), naEkran(rzut, naProstych([1, przy], [1, dalej]))];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [x, y] = [a[0] + (12 * (b[0] - a[0])) / L, a[1] + (12 * (b[1] - a[1])) / L];

  return <text className={css.podpis} data-mocny={mocny || undefined} x={x} y={y + 4} textAnchor={b[0] - a[0] > 3 ? 'start' : b[0] - a[0] < -3 ? 'end' : 'middle'}>{tekst}</text>;
}

function OsieUkladu({ rzut }: { rzut: Rzut3D }) {
  const poczatek: Rzut3D = { ...rzut, srodek: [44, rzut.srodek[1] * 2 - 40], pxNaJednostke: 26 };

  return (
    <g className={css.osie}>
      {OSIE.map((os) => {
        const koniec: Wektor3 = [Number(os === 0), Number(os === 1), Number(os === 2)];
        const [x, y] = naEkran(poczatek, naProstych([1.45, koniec]));

        return (
          <g key={os}>
            <path d={linia([poczatek.srodek, naEkran(poczatek, koniec)])} />
            <text x={x} y={y + 4} textAnchor="middle">x{DOLNE[os]}</text>
          </g>
        );
      })}
    </g>
  );
}

function StrzalkiSciany({ sciana, osie, sigma, rzut, glowneMPa, wGlownych }: { sciana: Sciana; osie: Macierz3; sigma: Macierz3; rzut: Rzut3D; glowneMPa: Wektor3; wGlownych: boolean }) {
  const { os, strona } = sciana;
  const najwieksze = najwiekszyModul(glowneMPa) || 1;
  const srodek = sciana.normalna;
  const ile = (v: number) => (NAJDLUZSZA_STRZALKA * Math.abs(v)) / najwieksze;
  const normalne = bezResztek(sigma[os][os], najwieksze);
  const koniec = naProstych([1 + ile(normalne) + 0.12, sciana.normalna]);
  const przyScianie = naProstych([1.04, sciana.normalna]);

  return (
    <g>
      {OSIE.filter((q) => q !== os).map((q: Os) => {
        const tau = bezResztek(sigma[os][q], najwieksze);

        if (tau === 0) return null;

        const kierunek = naProstych([strona * Math.sign(tau), osie[q]]);
        const czubek = naProstych([1, srodek], [Math.min(ile(tau), 0.95), kierunek]);

        return (
          <g key={q}>
            <Strzalka rzut={rzut} od={srodek} dokad={czubek} rodzaj="scinanie" />
            {os < q ? <Podpis rzut={rzut} przy={czubek} dalej={kierunek} tekst={W4(doCyfr(tau, 3))} /> : null}
          </g>
        );
      })}
      {normalne === 0 ? null : <Strzalka rzut={rzut} od={normalne > 0 ? przyScianie : koniec} dokad={normalne > 0 ? koniec : przyScianie} rodzaj={normalne > 0 ? 'rozciaganie' : 'sciskanie'} />}
      {normalne === 0 ? null : <Podpis rzut={rzut} przy={koniec} dalej={sciana.normalna} mocny tekst={`σ${wGlownych ? DOLNE[ktoreGlowne(glowneMPa, normalne)] : `${DOLNE[os]}${DOLNE[os]}`} ${W4(doCyfr(normalne, 4))}`} />}
    </g>
  );
}

const ktoreGlowne = (glowneMPa: Wektor3, v: number): Os => OSIE.reduce<Os>((naj, i) => (Math.abs(glowneMPa[i] - v) < Math.abs(glowneMPa[naj] - v) ? i : naj), 0);

const najwiekszeScinanie = (t: Tensor): number => Math.max(Math.abs(t['12']), Math.abs(t['13']), Math.abs(t['23']));

export function Kostka({ sigma, osie, szer, wys }: { sigma: Tensor; osie: Macierz3; szer: number; wys: number }) {
  const [trzymana, ustawTrzymana] = useState(false);
  const poprzednio = useRef<PunktEkranu>([0, 0]);
  const wReku = useRef(osie);
  const rzut: Rzut3D = { srodek: [szer / 2, wys / 2 + 8], pxNaJednostke: POL_KRAWEDZI_PX };
  const { wartosci } = glowne(sigma);
  const najwieksze = najwiekszyModul(wartosci);
  const obrocone = wOsiach(sigma, osie);
  const wGlownych = bezResztek(najwiekszeScinanie(obrocone), najwieksze) === 0;
  const sciany = scianyKostki(osie);

  useEffect(() => {
    wReku.current = osie;
  }, [osie]);

  const obroc = (wPrawoRad: number, wDolRad: number) => {
    wReku.current = obroconeOsie(obroconeOsie(wReku.current, W_GORE, wPrawoRad), W_PRAWO, wDolRad);
    ustawTensor({ drogaDoGlownych: null, osieZReki: wReku.current });
  };

  const pusc = () => {
    if (!trzymana) return;

    ustawTrzymana(false);

    if (najwiekszeScinanie(wOsiach(sigma, wReku.current)) < PRZYCIAGA_OD * (wartosci[0] - wartosci[2])) ustawTensor({ osieZReki: najblizszeOsieGlowne(sigma, wReku.current) });
  };

  const klawisz = (e: KeyboardEvent) => {
    const krok = (e.shiftKey ? 15 : 3) * (Math.PI / 180);
    const ruch = { ArrowLeft: [-krok, 0], ArrowRight: [krok, 0], ArrowUp: [0, -krok], ArrowDown: [0, krok] }[e.key];

    if (!ruch) return;

    e.preventDefault();
    obroc(wymagane(ruch[0], 'ruch'), wymagane(ruch[1], 'ruch'));
  };

  const chwyc = (e: PointerEvent<SVGGElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    poprzednio.current = [e.clientX, e.clientY];
    ustawTrzymana(true);
  };

  const prowadz = (e: PointerEvent<SVGGElement>) => {
    if (!trzymana) return;

    obroc((e.clientX - poprzednio.current[0]) * RADIANOW_NA_PX, (e.clientY - poprzednio.current[1]) * RADIANOW_NA_PX);
    poprzednio.current = [e.clientX, e.clientY];
  };

  return (
    <svg width={szer} height={wys} role="group" aria-label={`Kostka naprężeń${wGlownych ? ' w kierunkach głównych, bez ścinania' : ''}`}>
      <OsieUkladu rzut={rzut} />
      {sciany.map((s) => (s.widoczna ? null : <path key={`${s.os}${s.strona}`} className={css.niewidoczna} d={`${linia(s.naroza.map((n) => naEkran(rzut, n)))}Z`} />))}
      <g ref={gest} className={css.kostka} tabIndex={0} role="group" aria-label="Obracana kostka. Strzałki na klawiaturze obracają." data-trzymany={trzymana || undefined} onPointerDown={chwyc} onPointerMove={prowadz} onPointerUp={pusc} onPointerCancel={pusc} onKeyDown={klawisz}>
        <circle className={css.poleChwytu} cx={rzut.srodek[0]} cy={rzut.srodek[1]} r={1.9 * POL_KRAWEDZI_PX} />
        {sciany.map((s) => (s.widoczna ? <path key={`${s.os}${s.strona}`} className={css.sciana} d={`${linia(s.naroza.map((n) => naEkran(rzut, n)))}Z`} /> : null))}
      </g>
      <g pointerEvents="none">
        {sciany.map((s) => (s.widoczna ? <StrzalkiSciany key={`${s.os}${s.strona}`} sciana={s} osie={osie} sigma={macierzTensora(obrocone)} rzut={rzut} glowneMPa={wartosci} wGlownych={wGlownych} /> : null))}
      </g>
    </svg>
  );
}

const OSIE_NIEOBROCONE: Macierz3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

export function KostkaZPlaszczyzna({ sigma, normalna, szer, wys }: { sigma: Tensor; normalna: Wektor3; szer: number; wys: number }) {
  const rzut: Rzut3D = { srodek: [szer / 2, wys / 2 + 8], pxNaJednostke: POL_KRAWEDZI_PX };
  const q: NaPlaszczyznie | null = naPlaszczyznie(sigma, normalna);
  const sciany = scianyKostki(OSIE_NIEOBROCONE);
  const obrys = (s: Sciana) => `${linia(s.naroza.map((n) => naEkran(rzut, n)))}Z`;

  if (!q) return null;

  const k = (1.2 * NAJDLUZSZA_STRZALKA) / Math.max(dlugosc(q.wektor), 1e-9);
  const [f, wzdluzNormalnej, styczny] = [naProstych([k, q.wektor]), naProstych([k * q.sigma, q.normalna]), naProstych([k, q.kierunekTau])];

  return (
    <svg width={szer} height={wys} role="group" aria-label={`Płaszczyzna przecina kostkę. σ ${W4(q.sigma)} MPa, τ ${W4(q.tau)} MPa`}>
      <OsieUkladu rzut={rzut} />
      {sciany.map((s) => (s.widoczna ? null : <path key={`${s.os}${s.strona}`} className={css.niewidoczna} d={obrys(s)} />))}
      <path className={css.plaszczyzna} d={`${linia(przekrojKostki(q.normalna).map((p) => naEkran(rzut, p)))}Z`} />
      {sciany.map((s) => (s.widoczna ? <path key={`${s.os}${s.strona}`} className={css.krawedz} d={obrys(s)} /> : null))}
      <path className={css.rozklad} d={linia([naEkran(rzut, wzdluzNormalnej), naEkran(rzut, f), naEkran(rzut, styczny)])} />
      <Strzalka rzut={rzut} od={[0, 0, 0]} dokad={wzdluzNormalnej} rodzaj={q.sigma >= 0 ? 'rozciaganie' : 'sciskanie'} />
      <Strzalka rzut={rzut} od={[0, 0, 0]} dokad={styczny} rodzaj="scinanie" />
      <Strzalka rzut={rzut} od={[0, 0, 0]} dokad={f} rodzaj="wektor" />
      <Podpis rzut={rzut} przy={f} dalej={f} mocny tekst="f" />
      <Podpis rzut={rzut} przy={wzdluzNormalnej} dalej={wzdluzNormalnej} tekst="σ" />
      <Podpis rzut={rzut} przy={styczny} dalej={styczny} tekst="τ" />
    </svg>
  );
}
