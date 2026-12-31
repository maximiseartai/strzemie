/** Plansza: klocki się chwyta, a one przyklejają się krawędzią do krawędzi. Środek ciężkości i osie główne idą za ręką w tej samej klatce. */
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { konturyKlocka, osieGlowne, ramkaCalosci, ramkaKlocka, type Klocek, type XY, type Zlozony } from '@strzemie/silnik';
import { prostaWPolu } from '../przekroj/rdzen.ts';
import { Uchwyt } from '../przekroj/Uchwyt.tsx';
import { usun, useKlocki, zakonczGest, zaznacz, zmienKlocki } from './stan.ts';
import { numery } from './numery.ts';
import { dopasujKadr, rzut, sciezka, type Kadr, type Rzut } from './rzut.ts';
import { klocekZ, mm, nazwaKlocka, obrocony, przyklej, wymiar, type Prowadnica } from './uklad.ts';
import { linieWymiarow, odleglosci, poCiagnieciu, wierzcholki, zNowymWierzcholkiem, zWierzcholkiem, type LiniaWymiaru } from './wymiary.ts';
import rysunek from '../przekroj/przekroj.module.css';
import wymiary from '../przekroj/wymiary.module.css';
import { gest as gestPalca } from '../ui/gest.ts';
import css from './klocki.module.css';
import { paryWKolo } from '@strzemie/silnik/krotki';

/** Z tylu pikseli klocek przeskakuje na cudzą krawędź. Na ekranie zawsze tyle samo, bez względu na skalę. */
const PRZYCIAGANIE = 8;
/** Kliknięcie, które drgnęło mniej, tylko zaznacza. */
const DRGNIECIE = 3;

const STRZALKI = new Map<string, XY>([['ArrowLeft', { x: -1, y: 0 }], ['ArrowRight', { x: 1, y: 0 }], ['ArrowUp', { x: 0, y: 1 }], ['ArrowDown', { x: 0, y: -1 }]]);

interface Gest {
  id: string;
  x: number;
  y: number;
  wzor: Klocek[];
  linia: LiniaWymiaru | null;
}

export function Plansza({ ref, zlozony, szerokosc, wysokosc }: { ref: Ref<SVGSVGElement>; zlozony: Zlozony | null; szerokosc: number; wysokosc: number }) {
  const klocki = useKlocki((s) => s.przekroj.klocki);
  const zaznaczony = useKlocki((s) => s.zaznaczony);
  const [gest, ustawGest] = useState<Gest | null>(null);
  const [ruszony, ustawRuszony] = useState(false);
  const [prowadnice, ustawProwadnice] = useState<Prowadnica[]>([]);
  const poprzedni = useRef<Kadr | null>(null);
  const ciagniety = useKlocki((s) => s.gest !== null);

  const ramka = klocki.length > 0 ? ramkaCalosci(klocki) : { x0: 0, y0: 0, x1: 100, y1: 100 };
  const kadr = dopasujKadr(poprzedni.current, ramka, szerokosc, wysokosc, ciagniety || gest !== null);
  useLayoutEffect(() => { poprzedni.current = kadr; });
  const r = rzut(kadr);
  const prog = (dokladnie: boolean) => (dokladnie ? 0 : PRZYCIAGANIE / r.skala);
  const wybrany = klocki.find((k) => k.id === zaznaczony) ?? null;

  const chwyc = (e: PointerEvent<SVGGElement>, id: string, linia: LiniaWymiaru | null) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    // Pole, w którym ktoś przed chwilą pisał, trzyma swój tekst, dopóki ma fokus, i nie szłoby za ręką.
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    zaznacz(id);
    ustawRuszony(false);
    ustawGest({ id, x: e.clientX, y: e.clientY, wzor: klocki, linia });
  };
  const ciagnij = (e: PointerEvent<SVGGElement>) => {
    if (!gest) return;
    const [px, py] = [e.clientX - gest.x, e.clientY - gest.y];
    if (!ruszony && Math.hypot(px, py) < DRGNIECIE) return;
    const [dx, dy] = [px / r.skala, -py / r.skala];
    // Przeglądarka podaje ruch tuż przed narysowaniem klatki, a React domyślnie rysuje dopiero po niej.
    flushSync(() => {
      ustawRuszony(true);
      const { linia } = gest;

      if (linia) {
        zmienKlocki(() => poCiagnieciu(gest.wzor, gest.id, linia, { x: dx, y: dy }, prog(e.altKey)), `wymiar:${gest.id}:${linia.klucz}`);

        return;
      }

      const { klocek, prowadnice: nowe } = przyklej(klocekZ(gest.wzor, gest.id), gest.wzor.filter((k) => k.id !== gest.id), { x: dx, y: dy }, prog(e.altKey));
      zmienKlocki((k) => k.map((q) => (q.id === gest.id ? klocek : q)), `przesun:${gest.id}`);
      ustawProwadnice(nowe);
    });
  };
  const pusc = () => {
    if (!gest) return;
    ustawGest(null);
    ustawProwadnice([]);
    zakonczGest();
  };
  const klawisz = (e: KeyboardEvent<SVGGElement>, k: Klocek) => {
    const krok = e.altKey ? 0.1 : e.shiftKey ? 10 : 1;
    const ruch = STRZALKI.get(e.key);

    if (ruch) zmienKlocki((w) => w.map((q) => (q.id === k.id ? { ...q, x: q.x + ruch.x * krok, y: q.y + ruch.y * krok } : q)), `strzalki:${k.id}`);
    else if (e.key === 'Enter' || e.key === ' ') zaznacz(k.id === zaznaczony ? null : k.id);
    else if (e.key === 'Delete' || e.key === 'Backspace') usun(k.id);
    else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) zmienKlocki((w) => w.map((q) => (q.id === k.id ? obrocony(q, e.shiftKey ? 90 : -90) : q)));
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  // Wycięcia leżą na wierzchu, bo inaczej nie dałoby się ich ani zobaczyć, ani chwycić.
  const kolejnosc = [...klocki.filter((k) => !k.odjety), ...klocki.filter((k) => k.odjety)];
  const ruchy = { onPointerMove: ciagnij, onPointerUp: (e: PointerEvent<SVGGElement>) => { ciagnij(e); pusc(); }, onPointerCancel: pusc };
  return (
    <svg
      ref={ref} className={`${rysunek.rysunek} ${css.plansza}`} width={szerokosc} height={wysokosc} role="group" aria-label={`Przekrój z klocków: ${klocki.length}`}
      onPointerDown={() => zaznacz(null)}
    >
      {klocki.length > 0 ? <OsiePoczatkowe r={r} rog={{ x: ramka.x0, y: ramka.y0 }} wysokosc={wysokosc} szerokosc={szerokosc} /> : null}
      {/* Ścianka profilu ma kilka pikseli, więc chwyta się go też za puste miejsce między półkami. Leży to pod wszystkim, więc niczego nie zasłania. */}
      {klocki.filter((k) => k.ksztalt.rodzaj === 'profil').map((k) => {
        const { x0, y0, x1, y1 } = ramkaKlocka(k);
        return (
          <g key={k.id} ref={gestPalca} className={css.klocek} aria-hidden data-pole={klocki.indexOf(k) + 1} data-chwycony={(gest?.id === k.id && ruszony) || undefined} onPointerDown={(e) => chwyc(e, k.id, null)} {...ruchy}>
            <rect x={r.x(x0)} y={r.y(y1)} width={(x1 - x0) * r.skala} height={(y1 - y0) * r.skala} className={rysunek.pole} data-pomocnicze="" />
          </g>
        );
      })}
      {kolejnosc.map((k) => {
        const nr = klocki.indexOf(k) + 1;
        const { odLewej, odDolu } = odleglosci(k, ramka);
        return (
          <g
            key={k.id} ref={gestPalca} className={css.klocek} data-klocek={nr} data-odjety={k.odjety || undefined} data-zaznaczony={k.id === zaznaczony || undefined}
            data-chwycony={(gest?.id === k.id && ruszony) || undefined}
            role="button" tabIndex={0} aria-pressed={k.id === zaznaczony}
            aria-label={`${k.odjety ? 'Wycięcie' : 'Klocek'} ${nr}, ${nazwaKlocka(k.ksztalt)}, od lewej ${mm(odLewej)}, od dołu ${mm(odDolu)} mm`}
            onPointerDown={(e) => chwyc(e, k.id, null)} onKeyDown={(e) => klawisz(e, k)} onBlur={gest ? undefined : zakonczGest} {...ruchy}
          >
            <path d={sciezka(konturyKlocka(k), r)} className={css.obwodka} data-pomocnicze="" />
            <path d={sciezka(konturyKlocka(k), r)} fillRule="evenodd" className={css.material} />
          </g>
        );
      })}
      {numery(klocki, r).map(({ nr, x, y }) => <text key={nr} x={x} y={y + 4.5} className={css.numer} textAnchor="middle">{nr}</text>)}
      {zlozony ? <Osie p={zlozony} r={r} pole={{ szerokosc, wysokosc }} /> : null}
      {prowadnice.map((p) => (
        <line
          key={`${p.os}${p.w}`} className={css.prowadnica} data-pomocnicze=""
          {...(p.os === 'x' ? { x1: r.x(p.w), x2: r.x(p.w), y1: r.y(p.od) + 12, y2: r.y(p.do) - 12 } : { y1: r.y(p.w), y2: r.y(p.w), x1: r.x(p.od) - 12, x2: r.x(p.do) + 12 })}
        />
      ))}
      {wybrany && !(ruszony && gest && !gest.linia) ? (
        <g data-pomocnicze="">
          {linieWymiarow(klocki, wybrany).map((l) => (
            <g
              key={l.klucz} ref={gestPalca} className={wymiary.wymiar} data-wymiar={l.klucz} data-pion={Math.abs(l.do.y - l.od.y) > Math.abs(l.do.x - l.od.x) || undefined}
              data-chwycony={gest?.linia?.klucz === l.klucz || undefined} onPointerDown={(e) => chwyc(e, wybrany.id, l)} {...ruchy}
            >
              <Wymiar l={l} r={r} wartosc={wymiar(wybrany.ksztalt, l.klucz)} />
            </g>
          ))}
          <Wierzcholki k={wybrany} r={r} />
        </g>
      ) : null}
    </svg>
  );
}

const ODSUNIECIE = 14;

/** Linia wymiarowa z liczbą i uchwytem przy tym końcu, który się rusza. */
function Wymiar({ l, r, wartosc }: { l: LiniaWymiaru; r: Rzut; wartosc: number }) {
  const [bx, by] = [l.bok.x * ODSUNIECIE, -l.bok.y * ODSUNIECIE];
  const [a, b] = [{ x: r.x(l.od.x) + bx, y: r.y(l.od.y) + by }, { x: r.x(l.do.x) + bx, y: r.y(l.do.y) + by }];
  const srodek = { x: (a.x + b.x) / 2 + l.bok.x * 10, y: (a.y + b.y) / 2 - l.bok.y * 10 };
  const kotwica = l.bok.x < -0.5 ? 'end' : l.bok.x > 0.5 ? 'start' : 'middle';
  return (
    <>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={wymiary.pole} />
      <circle cx={b.x} cy={b.y} r="16" className={wymiary.poleUchwytu} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={wymiary.linia} />
      <circle cx={b.x} cy={b.y} r="5" className={wymiary.uchwyt} />
      <text x={srodek.x} y={srodek.y + (l.bok.y < -0.5 ? 9 : l.bok.y > 0.5 ? 0 : 4)} textAnchor={kotwica} className={wymiary.symbol}>{mm(wartosc)}</text>
    </>
  );
}

function Wierzcholki({ k, r }: { k: Klocek; r: Rzut }) {
  const punkty = wierzcholki(k);
  const naMiejsce = (x: number, y: number, dokladnie: boolean): XY => {
    const c = dokladnie ? 10 : 1;
    return { x: Math.round(((x - r.x(0)) / r.skala) * c) / c, y: Math.round(((r.y(0) - y) / r.skala) * c) / c };
  };
  const podmien = (nowy: (q: Klocek) => Klocek, gest: string | null) => zmienKlocki((w) => w.map((q) => (q.id === k.id ? nowy(q) : q)), gest);
  return (
    <g onPointerUp={zakonczGest}>
      {paryWKolo(punkty).map(([p, q], i) => (
        <g
          key={`s${i}`} className={css.nowyWierzcholek} transform={`translate(${(r.x(p.x) + r.x(q.x)) / 2} ${(r.y(p.y) + r.y(q.y)) / 2})`} data-nowy-wierzcholek={i + 1}
          onPointerDown={(e) => { e.stopPropagation(); podmien((w) => zNowymWierzcholkiem(w, i), null); }}
        >
          <circle r="14" /><circle r="4.5" />
        </g>
      ))}
      {punkty.map((p, i) => (
        <g key={i} onPointerDown={(e) => e.stopPropagation()}>
          <Uchwyt x={r.x(p.x)} y={r.y(p.y)} co="punkt" onPrzesun={(x, y, dokladnie) => podmien((w) => zWierzcholkiem(w, i, naMiejsce(x, y, dokladnie)), `wierzcholek:${k.id}:${i}`)}>{null}</Uchwyt>
        </g>
      ))}
    </g>
  );
}

/** Osie, od których mierzy się odległości: lewy dolny róg przekroju. */
function OsiePoczatkowe({ r, rog, szerokosc, wysokosc }: { r: Rzut; rog: XY; szerokosc: number; wysokosc: number }) {
  const [x, y] = [r.x(rog.x), r.y(rog.y)];
  return (
    <g>
      <path d={`M${x} ${wysokosc - 4}V4M4 ${y}H${szerokosc - 4}`} className={css.osPoczatkowa} />
      <text x={szerokosc - 6} y={y - 6} className={rysunek.podpis} textAnchor="end">y</text>
      <text x={x + 6} y={14} className={rysunek.podpis}>z</text>
    </g>
  );
}

/** Środek ciężkości i osie główne przez całe pole. Liczby osi widać tylko wtedy, gdy są obrócone. */
function Osie({ p, r, pole }: { p: Zlozony; r: Rzut; pole: { szerokosc: number; wysokosc: number } }) {
  const { kat } = osieGlowne(p);
  const srodek = { x: r.x(p.x), y: r.y(p.y) };
  // `prostaWPolu` liczy kąt na ekranie, gdzie y idzie w dół.
  const [pierwsza, druga] = [prostaWPolu(srodek, -kat, pole), prostaWPolu(srodek, 90 - kat, pole)];
  if (!pierwsza || !druga) return null;
  const obrocone = Math.abs(kat) > 0.05 && Math.abs(Math.abs(kat) - 90) > 0.05;
  return (
    <g data-osie="">
      <path d={`M${pierwsza[0]} ${pierwsza[1]}L${pierwsza[2]} ${pierwsza[3]}M${druga[0]} ${druga[1]}L${druga[2]} ${druga[3]}`} className={css.osGlowna} />
      {obrocone ? (
        <>
          <text x={pierwsza[2] - 12} y={pierwsza[3] + (kat > 0 ? 16 : -8)} className={rysunek.wartosc} textAnchor="middle">1</text>
          <text x={(druga[1] < druga[3] ? druga[0] : druga[2]) + 12} y={14} className={rysunek.wartosc} textAnchor="middle">2</text>
        </>
      ) : null}
      <circle cx={srodek.x} cy={srodek.y} r="4" className={css.srodek} />
      <text x={srodek.x + 9} y={srodek.y - 8} className={rysunek.wartosc}>C</text>
    </g>
  );
}

