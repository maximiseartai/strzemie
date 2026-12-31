/** Przekrój w skali z temperaturą betonu i podpisem przy każdym rzędzie prętów. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { AnalizaPozarowa, Model } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { obrysBetonu, utworzUklad, type Uklad } from '../przekroj/uklad.ts';
import { RAMPA } from '../scena/mapy.ts';
import { otworzElement } from '../stan/widok.ts';
import { PISMO, PLYTKA, rozsun } from '../ui/etykiety.ts';
import { naHex } from '../ui/kolor.ts';
import { izoterma, obrazTemperatury, pokoloruj, PUNKTY, tablicaKolorow, type ObrazTemperatury } from './obraz.ts';
import { najgoretszy, rzedyPretow, type PretWOgniu } from './prety.ts';
import css from './pozar.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props {
  model: Model;
  pozar: AnalizaPozarowa;
  x: number;
  minuta: number;
  szerokosc: number;
  /** Granica, za którą metoda normy nie liczy już betonu, 500°C. */
  zGranica: boolean;
}

/** Miejsce na linię obrysu, px. */
const BRZEG = 4;
const GRANICA = 500;

export function Mapa({ model, pozar, x, minuta, szerokosc, zGranica }: Props) {
  const { projekt: { przekroj }, geometria } = model;
  const u = utworzUklad(przekroj, szerokosc, 'naprezenia');
  const wysokosc = u.dol - u.gora + 2 * BRZEG;
  const gora = u.gora - BRZEG;
  const obrys = obrysBetonu(przekroj, u);
  const rzedy = useMemo(() => rzedyPretow(model, pozar, x), [model, pozar, x]);
  const obraz = useMemo(() => obrazTemperatury(geometria, pozar.pole), [geometria, pozar.pole]);
  const [wskazany, wskaz] = useState<string | null>(null);

  const widoczne = rzedy.map((r) => r.filter((p) => !u.urwana || (Math.abs(p.z) + p.srednica / 2) * u.skala < u.polPolki)).filter((r) => r.length > 0);
  const podpisane = widoczne.map((r) => r.find((p) => p.klucz === wskazany) ?? najgoretszy(r, minuta));
  const yPodpisow = rozsun(podpisane.map((p) => ({ srodek: u.y(p.y), rozmiar: PLYTKA.wysokosc })), gora, gora + wysokosc, 0);
  const xPodpisu = Math.min(u.z(geometria.szerokoscCalkowita.od), u.przekroj.do) + 24;
  return (
    <div className={css.mapa} style={{ width: szerokosc, height: wysokosc }}>
      <Beton obraz={obraz} minuta={minuta} obrys={obrys} u={u} gora={gora} szerokosc={szerokosc} wysokosc={wysokosc} zGranica={zGranica} />
      <svg width={szerokosc} height={wysokosc} viewBox={`0 ${gora} ${szerokosc} ${wysokosc}`} role="group" aria-label="Temperatura prętów w przekroju">
        <path d={obrys} className={css.obrys} />
        {podpisane.map((p, i) => {
          const d = `M${u.z(p.z)} ${u.y(p.y)}H${xPodpisu - 16}L${xPodpisu - 4} ${yPodpisow[i]}`;
          return <g key={p.klucz} className={css.odnosnik}><path d={d} /><path d={d} /></g>;
        })}
        {widoczne.flat().map((p) => <Pret key={p.klucz} p={p} u={u} wskazany={p.klucz === wskazany} onWskaz={wskaz} />)}
        {podpisane.map((p, i) => (
          <text key={p.klucz} x={xPodpisu} y={wymagane(yPodpisow[i], 'wysokość podpisu') + PISMO / 3} className={css.podpis}>
            <tspan>{zJednostka(p.temperatura(minuta), 'temperatura')}</tspan>, zostało {zJednostka(p.reszta(minuta) * 100, 'procent')}
          </text>
        ))}
      </svg>
    </div>
  );
}

function Pret({ p, u, wskazany, onWskaz }: { p: PretWOgniu; u: Uklad; wskazany: boolean; onWskaz: (klucz: string | null) => void }) {
  const [cx, cy] = [u.z(p.z), u.y(p.y)];
  return (
    <g className={css.pret} onPointerEnter={() => onWskaz(p.klucz)} onPointerLeave={() => onWskaz(null)} onClick={() => otworzElement({ rodzaj: 'prety', id: p.idGrupy })}>
      <circle cx={cx} cy={cy} r={11} className={css.pole} />
      <circle cx={cx} cy={cy} r={Math.max((p.srednica * u.skala) / 2, 2)} data-wskazany={wskazany || undefined} />
    </g>
  );
}

interface PropsBetonu {
  obraz: ObrazTemperatury;
  minuta: number;
  obrys: string;
  u: Uklad;
  /** Górny brzeg płótna we współrzędnych rysunku, px. */
  gora: number;
  szerokosc: number;
  wysokosc: number;
  zGranica: boolean;
}

/** Kolory betonu. Płótno zamiast SVG, bo suwak zmienia cały obraz w każdej klatce. */
function Beton({ obraz, minuta, obrys, u, gora, szerokosc, wysokosc, zGranica }: PropsBetonu) {
  const plotno = useRef<HTMLCanvasElement>(null);
  const [zasoby] = useState(() => {
    const maly = document.createElement('canvas');
    maly.width = maly.height = PUNKTY;
    const ctx = wymagane(maly.getContext('2d'), 'płótno');
    return { maly, ctx, piksele: ctx.createImageData(PUNKTY, PUNKTY), pole: new Float32Array(PUNKTY ** 2), kolory: tablicaKolorow([naHex(RAMPA[0]), naHex(RAMPA[1]), naHex(RAMPA[2])]) };
  });
  useLayoutEffect(() => {
    const { maly, ctx: naMaly, piksele, pole, kolory } = zasoby;
    obraz.wpisz(minuta, pole);
    pokoloruj(pole, kolory, piksele.data);
    naMaly.putImageData(piksele, 0, 0);

    const el = wymagane(plotno.current, 'płótno');
    const gestosc = window.devicePixelRatio;
    el.width = Math.round(szerokosc * gestosc);
    el.height = Math.round(wysokosc * gestosc);
    const ctx = wymagane(el.getContext('2d'), 'płótno');
    ctx.scale(gestosc, gestosc);
    ctx.translate(0, -gora);
    ctx.clip(new Path2D(obrys), 'evenodd');
    // Skrajne punkty obrazu leżą na krawędzi betonu, a piksel ma szerokość, więc obraz wystaje o pół piksela z każdej strony.
    const [lewa, prawa, dol, szczyt] = [u.z(obraz.z[1]), u.z(obraz.z[0]), u.y(obraz.y[0]), u.y(obraz.y[1])];
    const [dx, dy] = [(prawa - lewa) / (PUNKTY - 1), (dol - szczyt) / (PUNKTY - 1)];
    ctx.save();
    // Dodatnie z jest na rysunku po lewej, a w obrazie po prawej.
    ctx.translate(prawa + dx / 2, szczyt - dy / 2);
    ctx.scale(-1, 1);
    ctx.drawImage(maly, 0, 0, dx * PUNKTY, dy * PUNKTY);
    ctx.restore();

    if (!zGranica) return;
    const linia = izoterma(pole, GRANICA);
    ctx.beginPath();
    for (let i = 0; i + 3 < linia.length; i += 4) {
      ctx.moveTo(prawa - wymagane(linia[i], 'punkt linii') * dx, dol - wymagane(linia[i + 1], 'punkt linii') * dy);
      ctx.lineTo(prawa - wymagane(linia[i + 2], 'punkt linii') * dx, dol - wymagane(linia[i + 3], 'punkt linii') * dy);
    }
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = naHex('var(--tlo)');
    ctx.stroke();
  }, [zasoby, obraz, minuta, obrys, u.skala, u.z(0), gora, szerokosc, wysokosc, zGranica]);
  return <canvas ref={plotno} style={{ width: szerokosc, height: wysokosc }} aria-hidden />;
}
