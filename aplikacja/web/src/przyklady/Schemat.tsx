/** Nieruchomy rysunek belki z podporami i obciążeniami. Galeria pokazuje go bez podpisów, notka z podpisami, wymiarami i zbrojeniem. */
import { geometriaPrzekroju, miejscaStrzemion, rozmiescPrety, zbudujModel, type Obciazenie, type Projekt, type PrzegubBelki } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { utworzOsX, type OsX } from '../os-x.ts';
import { stronaPodpory, znakPodpory, znakPrzegubu } from '../schemat/symbole.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import css from './schemat.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const RZAD = 16;

type Rozlozone = Extract<Obciazenie, { x1: number }>;
type Punktowe = Exclude<Obciazenie, { x1: number }>;

interface Props {
  projekt: Projekt;
  szerokosc: number;
  /** Tekst przy obciążeniu. Bez niego powstaje sam rysunek, bez wymiarów i zbrojenia. */
  podpis?: (o: Obciazenie) => string;
  /** Obciążenia prostopadłe do rysunku. Rysuje się je jak na tablicy: kółko z kropką to grot, który idzie ku patrzącemu, a z krzyżykiem ogon, który idzie od niego. */
  prostopadle?: readonly Obciazenie[];
  /** Belka widziana z góry. Projekt ma już wtedy obciążenia i podpory z tej płaszczyzny. */
  zGory?: boolean;
}

/** Czy obciążenie działa wzdłuż belki. */
const wzdluz = (o: Obciazenie): boolean => 'pochylenie' in o && Math.abs(o.pochylenie ?? 0) > 45;

export function Schemat({ projekt, szerokosc, podpis, prostopadle = [], zGory = false }: Props) {
  const { belka: { dlugosc: L, podpory, przeguby = [] }, obciazenia } = projekt;
  const margines = podpis ? 26 : 18;
  const os = osSymetryczna({ L, szerokosc, margines });
  const lewy = os.lewy - margines;
  const wPolu = (srodek: number, szer: number) => Math.min(Math.max(srodek, lewy + szer / 2), lewy + szerokosc - szer / 2);
  const tekst = (o: Obciazenie) => (podpis ? skroc(podpis(o), szerokosc) : '');

  const rozlozone = obciazenia.filter((o): o is Rozlozone => 'x1' in o && o.x1 < L && o.x2 > o.x1);
  const punktowe = obciazenia.filter((o): o is Punktowe => !('x1' in o) && (podpis !== undefined || o.rodzaj !== 'temperatura'));

  const xSil = punktowe.flatMap((o) => (o.rodzaj === 'temperatura' ? [] : o.rodzaj === 'pojazd' ? o.osie.map((s) => o.x + s.dx) : [o.x])).map(os.doPx);
  const pasma = rozlozone.map((o) => {
    const [x1, x2] = [os.doPx(o.x1), os.doPx(Math.min(o.x2, L))];
    const szer = podpis ? szerokoscTekstu(tekst(o), PISMO) + 10 : 0;
    const srodek = wPolu(miejsceMiedzySilami(x1, x2, szer, xSil), szer);
    return { o, x1, x2, srodek, szer, od: Math.min(x1, srodek - szer / 2), do: Math.max(x2, srodek + szer / 2) };
  });
  const tory = rzedy(pasma, -0.5);
  const ileTorow = Math.max(-1, ...tory) + 1;
  const tor = Math.min(podpis ? 25 : 13, (podpis ? 200 : 40) / Math.max(ileTorow, 1));

  const napisy = podpis ? punktowe.map((o) => {
    const szer = szerokoscTekstu(tekst(o), PISMO) + 6;
    const srodek = wPolu(os.doPx(srodekPunktowego(o, L)), szer);
    return { o, srodek, od: srodek - szer / 2, do: srodek + szer / 2 };
  }) : [];
  const wiersze = rzedy(napisy, 8);
  const ileWierszy = Math.max(-1, ...wiersze) + 1;

  const pxNaMetr = os.doPx(1) - os.doPx(0);
  const [hMin, hMax] = podpis ? [34, 60] : [12, 24];
  const { od: zOd, do: zDo } = geometriaPrzekroju(projekt.przekroj).szerokoscCalkowita;
  const h = Math.min(Math.max(((zGory ? zDo - zOd : projekt.przekroj.h) / 1000) * pxNaMetr, hMin), hMax);
  const yOgon = ileWierszy * RZAD + 2;
  const yGora = yOgon + (punktowe.some((o) => o.rodzaj !== 'temperatura') ? (podpis ? 20 : 12) : 0) + ileTorow * tor + 2;
  const yDol = yGora + h;
  const wysokosc = Math.ceil(yDol + (podpis ? 46 : 20));
  const maxQ = Math.max(1e-9, ...rozlozone.flatMap((o) => koncePasma(o).map(Math.abs)));

  return (
    <svg className={css.schemat} width={szerokosc} height={wysokosc} viewBox={`${lewy} 0 ${szerokosc} ${wysokosc}`} role="img" aria-label={`Schemat belki: ${projekt.nazwa}`}>
      {pasma.map(({ o, x1, x2, srodek, szer }, i) => (
        <Pasmo key={o.id} o={o} x1={x1} x2={x2} y={yGora - wymagane(tory[i], 'tor') * tor - 1} tor={tor} maxQ={maxQ} podpis={{ od: srodek - szer / 2, do: srodek + szer / 2 }} />
      ))}
      <rect className={css.belka} x={os.doPx(0)} y={yGora} width={os.doPx(L) - os.doPx(0)} height={h} />
      {podpis && !zGory ? <Zbrojenie projekt={projekt} os={os} yGora={yGora} h={h} /> : null}
      {prostopadle.flatMap((o) => groty(o, os).map((x) => ({ x, od: o.rodzaj === 'liniowe' ? o.q1 + o.q2 < 0 : o.rodzaj === 'sila' && o.P < 0 }))).map(({ x, od }, i) => (
        <g key={i}>
          <circle className={css.grot} cx={x} cy={yGora + h / 2} r={3.5} />
          {od ? <path className={css.grot} d={`M${n(x - 2.5)} ${n(yGora + h / 2 - 2.5)}l5 5m0 -5l-5 5`} /> : <circle className={css.kropka} cx={x} cy={yGora + h / 2} r={1} />}
        </g>
      ))}
      {punktowe.map((o) => <Sila key={o.id} o={o} os={os} yOgon={yOgon} yGora={yGora} h={h} />)}
      {podpory.map((p) => (
        <Podpora key={p.id} p={p} x={os.doPx(p.x)} yGora={yGora} yDol={yDol} L={L} />
      ))}
      {przeguby.map((g) => <Przegub key={g.id} g={g} x={os.doPx(g.x)} yGora={yGora} yDol={yDol} />)}
      {pasma.map(({ o, srodek }, i) => (podpis && tor >= 14 ? (
        <text key={o.id} className={css.podpis} x={srodek} y={yGora - wymagane(tory[i], 'tor') * tor - tor / 2 + 4}>{tekst(o)}</text>
      ) : null))}
      {napisy.map(({ o, srodek }, i) => (
        <text key={o.id} className={css.podpis} x={srodek} y={(ileWierszy - 1 - wymagane(wiersze[i], 'wiersz')) * RZAD + 12}>{tekst(o)}</text>
      ))}
      {podpis ? <Wymiary projekt={projekt} os={os} yDol={yDol} /> : null}
    </svg>
  );
}

/** Miejsca grotów na belce, px. */
function groty(o: Obciazenie, os: OsX): number[] {
  if (o.rodzaj === 'pojazd') return o.osie.map((s) => os.doPx(o.x + s.dx));
  if (o.rodzaj === 'sila') return [os.doPx(o.x)];
  if (o.rodzaj !== 'liniowe') return [];
  const [a, b] = [os.doPx(o.x1), os.doPx(o.x2)];
  const ile = Math.max(Math.round((b - a) / 20), 1);
  return Array.from({ length: ile }, (_, i) => a + ((b - a) * (i + 0.5)) / ile);
}

/** `utworzOsX` zostawia miejsce na podpisy osi pionowej. Tu ich nie ma, więc oś jest dłuższa, a rysunek przesunięty. */
function osSymetryczna({ L, szerokosc, margines }: { L: number; szerokosc: number; margines: number }): OsX {
  const { lewy, prawy } = utworzOsX(L, szerokosc);
  return utworzOsX(L, szerokosc + lewy + prawy - 2 * margines);
}

/** Środek podpisu najbliżej środka pasma, w którym nie zasłania on żadnej strzałki. */
function miejsceMiedzySilami(x1: number, x2: number, szer: number, sily: readonly number[]): number {
  const srodek = (x1 + x2) / 2;
  const luz = (x2 - x1 - szer) / 2;
  for (let d = 0; d <= luz; d += 8) {
    const wolne = [srodek + d, srodek - d].find((s) => sily.every((x) => Math.abs(x - s) > szer / 2 + 4));
    if (wolne !== undefined) return wolne;
  }
  return srodek;
}

/** Każdy odcinek dostaje najniższy rząd, w którym od sąsiadów dzieli go co najmniej `odstep`. */
function rzedy(odcinki: readonly { od: number; do: number }[], odstep: number): number[] {
  const wynik: number[] = [];
  odcinki.forEach((o, i) => {
    let rzad = 0;
    const zajety = (r: number) => odcinki.slice(0, i).some((z, k) => wynik[k] === r && z.od < o.do + odstep && o.od < z.do + odstep);
    while (zajety(rzad)) rzad++;
    wynik.push(rzad);
  });
  return wynik;
}

function skroc(tekst: string, szerokosc: number): string {
  if (szerokoscTekstu(tekst, PISMO) <= szerokosc - 20) return tekst;
  let n = tekst.length;
  while (n > 1 && szerokoscTekstu(`${tekst.slice(0, n)}…`, PISMO) > szerokosc - 20) n--;
  return `${tekst.slice(0, n).trimEnd()}…`;
}

const srodekPunktowego = (o: Punktowe, L: number): number =>
  o.rodzaj === 'temperatura' ? L / 2 : o.rodzaj === 'pojazd' ? o.x + Math.max(...o.osie.map((s) => s.dx)) / 2 : o.x;

const koncePasma = (o: Rozlozone): [number, number] => (o.rodzaj === 'liniowe' ? [o.q1, o.q2] : [o.t1, o.t2]);

function Pasmo({ o, x1, x2, y, tor, maxQ, podpis }: { o: Rozlozone; x1: number; x2: number; y: number; tor: number; maxQ: number; podpis: { od: number; do: number } }) {
  const [w1, w2] = koncePasma(o);
  const max = Math.max(Math.abs(w1), Math.abs(w2));
  // Pasmo z podpisem musi być wyższe od tekstu.
  const najnizsze = podpis.do > podpis.od ? 0.8 : 0.6;
  const pelna = (tor - 3) * (najnizsze + (1 - najnizsze) * (max / maxQ));
  const [h1, h2] = max === 0 ? [0, 0] : [(pelna * w1) / max, (pelna * w2) / max];
  const ile = Math.max(Math.round((x2 - x1) / (tor < 16 ? 12 : 20)), 1);
  let znaki = '';
  for (let i = 0; i <= ile; i++) {
    const t = i / ile;
    const x = x1 + (x2 - x1) * t;
    const h = h1 + (h2 - h1) * t;
    if (Math.abs(h) < 5 || (x > podpis.od && x < podpis.do)) continue;
    znaki += wzdluz(o)
      ? i === ile ? '' : poziomaStrzalka(x + 1, x + (x2 - x1) / ile - 3, y - Math.abs(h) / 2, 2.5, (('pochylenie' in o && o.pochylenie) || 0) * h)
      : o.rodzaj === 'liniowe'
      ? h > 0 ? strzalka(x, y - h, y, 2.5) : strzalka(x, y, y + h, 2.5)
      : i === ile ? '' : petla(x + (x2 - x1) / ile / 2, y - Math.abs(h) / 2, 3, Math.abs(h) / 2 - 1, Math.sign(h));
  }
  // Obciążenie, które na odcinku zmienia znak, przechodzi przez zero.
  const przejscie = h1 * h2 < 0 ? `L${n(x1 + ((x2 - x1) * h1) / (h1 - h2))} ${n(y)}` : '';
  return (
    <>
      <path className={css.pasmo} d={`M${n(x1)} ${n(y)}V${n(y - Math.abs(h1))}${przejscie}L${n(x2)} ${n(y - Math.abs(h2))}V${n(y)}Z`} />
      <path className={css.znaki} d={znaki} />
    </>
  );
}

function Sila({ o, os, yOgon, yGora, h }: { o: Punktowe; os: OsX; yOgon: number; yGora: number; h: number }) {
  switch (o.rodzaj) {
    case 'sila':
      if (wzdluz(o)) return <path className={css.sila} d={poziomaStrzalka(os.doPx(o.x) - (o.x > 0 ? 36 : 0), os.doPx(o.x) + (o.x > 0 ? 0 : 36), yGora + h / 2, 4, (o.pochylenie ?? 0) * o.P)} />;
      return <path className={css.sila} d={o.P < 0 ? strzalka(os.doPx(o.x), yGora - 1, yOgon, 4) : strzalka(os.doPx(o.x), yOgon, yGora - 1, 4)} />;
    case 'pojazd':
      return <path className={css.sila} d={o.osie.map((s) => strzalka(os.doPx(o.x + s.dx), yOgon, yGora - 1, 4)).join('')} />;
    case 'moment':
      return <path className={css.sila} d={petla(os.doPx(o.x), yGora + h / 2, h / 2 + 5, h / 2 + 5, Math.sign(o.M))} />;
    case 'skrecajacy':
      return <path className={css.sila} d={petla(os.doPx(o.x), yGora + h / 2, 5, h / 2 + 6, Math.sign(o.T))} />;
    case 'temperatura':
      return null;
    default:
      return o satisfies never;
  }
}

/** Te same znaki co na schemacie, tylko bez koloru, bo tu nic nie da się chwycić. */
function Podpora({ p, x, yGora, yDol, L }: { p: Projekt['belka']['podpory'][number]; x: number; yGora: number; yDol: number; L: number }) {
  const z = znakPodpory(p, { x, yGora, yDol, strona: stronaPodpory(p.x, L) });
  return (
    <>
      <path className={css.znaki} d={z.podloze} />
      <path className={css.sciana} d={z.kreski + z.naBelce} />
      <path className={css.podpora} d={z.bryly} />
    </>
  );
}

function Przegub({ g, x, yGora, yDol }: { g: PrzegubBelki; x: number; yGora: number; yDol: number }) {
  // Belka w galerii jest niska, więc znak kurczy się razem z nią.
  const z = znakPrzegubu(g, { x, yGora, yDol, skala: Math.min(1, (yDol - yGora) / 13) });
  return (
    <>
      <path className={css.przerwa} d={z.przerwa} />
      <path className={css.znaki} d={z.krawedzie} />
      <path className={css.sciana} d={z.kreski} />
      <path className={css.podpora} d={z.bryly} />
    </>
  );
}

function Zbrojenie({ projekt, os, yGora, h }: { projekt: Projekt; os: OsX; yGora: number; h: number }) {
  const { prety, otulina } = projekt.zbrojenie;
  const y = (mm: number) => yGora + h * (1 - mm / projekt.przekroj.h);
  const L = projekt.belka.dlugosc;
  let ramiona = '';
  for (const { x, rozstaw } of miejscaStrzemion(zbudujModel(projekt))) {
    // Na długiej belce strzemiona zlałyby się w plamę. Rysujemy wtedy co drugie, co trzecie i tak dalej.
    const co = Math.ceil(2.5 / (os.doPx(rozstaw / 1000) - os.doPx(0)));
    ramiona += x.filter((_, i) => i % co === 0).map((v) => `M${n(os.doPx(v))} ${n(y(otulina))}V${n(y(projekt.przekroj.h - otulina))}`).join('');
  }
  const linie = rozmiescPrety(projekt).flatMap((grupa, i) =>
    [...new Set(grupa.map((p) => p.y))].map((mm) => `M${n(os.doPx(wymagane(prety[i], 'pręt').odX))} ${n(y(mm))}H${n(os.doPx(Math.min(wymagane(prety[i], 'pręt').doX, L)))}`));
  return (
    <>
      <path className={css.strzemiona} d={ramiona} />
      <path className={css.prety} d={linie.join('')} />
    </>
  );
}

function Wymiary({ projekt, os, yDol }: { projekt: Projekt; os: OsX; yDol: number }) {
  const { dlugosc: L, podpory } = projekt.belka;
  const kolejne = [...podpory].sort((a, b) => a.x - b.x);
  const punkty = [...new Set([0, ...kolejne.map((p) => p.x), L])].sort((a, b) => a - b);
  const y = yDol + 36;
  return (
    <>
      <path className={css.wymiar} d={`M${n(os.doPx(0))} ${n(y)}H${n(os.doPx(L))}${punkty.map((x) => `M${n(os.doPx(x) - 3)} ${n(y + 3)}l6 -6`).join('')}`} />
      {kolejne.map((p) => <text key={p.id} className={css.litera} x={os.doPx(p.x)} y={yDol + 28}>{p.id}</text>)}
      {punkty.slice(1).map((x, i) => {
        const od = wymagane(punkty[i], 'punkt');
        const miejsce = os.doPx(x) - os.doPx(od);
        const tekst = [zJednostka(x - od, 'polozenie'), liczba(x - od, 'polozenie')].find((t) => szerokoscTekstu(t, PISMO) < miejsce - 8);
        return tekst ? <text key={x} className={css.podpis} x={(os.doPx(od) + os.doPx(x)) / 2} y={y + 4}>{tekst}</text> : null;
      })}
    </>
  );
}

const n = (v: number): string => String(Math.round(v * 10) / 10);

/** Pionowa strzałka z grotem w `do`. */
function strzalka(x: number, od: number, doo: number, grot: number): string {
  const k = Math.sign(od - doo) * grot * 1.4;
  return `M${n(x)} ${n(od)}V${n(doo)}M${n(x - grot)} ${n(doo + k)}L${n(x)} ${n(doo)}L${n(x + grot)} ${n(doo + k)}`;
}

/** Strzałka wzdłuż belki. Znak mówi, w którą stronę. */
function poziomaStrzalka(od: number, doo: number, y: number, grot: number, znak: number): string {
  const [a, b] = znak < 0 ? [doo, od] : [od, doo];
  const k = Math.sign(a - b) * grot * 1.4;
  return `M${n(a)} ${n(y)}H${n(b)}M${n(b + k)} ${n(y - grot)}L${n(b)} ${n(y)}L${n(b + k)} ${n(y + grot)}`;
}

/** Trzy czwarte elipsy z grotem na dole. Dodatni znak obraca zgodnie z ruchem wskazówek zegara. */
function petla(x: number, y: number, rx: number, ry: number, znak: number): string {
  if (ry <= 0) return '';
  const k = znak < 0 ? -1 : 1;
  const g = Math.min(4, rx);
  return `M${n(x - k * rx)} ${n(y)}A${n(rx)} ${n(ry)} 0 1 ${k > 0 ? 1 : 0} ${n(x)} ${n(y + ry)}M${n(x + k * g)} ${n(y + ry - g)}L${n(x)} ${n(y + ry)}L${n(x + k * g)} ${n(y + ry + g)}`;
}
