/** Belka z boku z wyciągniętymi prętami i jej przekroje. Pręt i pozycja w wykazie wskazują się nawzajem. */
import type { ComponentProps, ReactNode } from 'react';
import { licaPodpor, oparcieWModelu, oparta, zamocowana, type Model, type Pozycja, type SlupPrzyPodporze, type SlupyPodpor, type Wykaz } from '@strzemie/silnik';
import { zapis } from '../format.ts';
import { PISMO, rozsun, szerokoscTekstu } from '../ui/etykiety.ts';
import { stukniecie } from '../gest/bez-ruchu.ts';
import css from './prety.module.css';
import { gruboscSciany, PODPORA, ulozPrzekroj, wWidoku, type Przekroj, type UkladPrzekroju, type UkladWidoku } from './uklad.ts';
import { kolejnePary, wymagane } from '@strzemie/silnik/krotki';

export interface Wskazywanie {
  nr: number | null;
  /** Grupa jest podana tylko wtedy, gdy wskazano pręt na rysunku, a nie pozycję w wykazie. */
  onWskaz: (nr: number | null, indeksGrupy?: number) => void;
}

interface PropsWidoku {
  model: Model;
  wykaz: Wykaz;
  u: UkladWidoku;
  przekroje?: readonly Przekroj[];
  slupy?: SlupyPodpor | undefined;
  wskazywanie?: Wskazywanie;
  /** Grupy prętów i strefy strzemion, które różnią się od belki obok. */
  zmienione?: ReadonlySet<string>;
  /** To, co na arkuszu dochodzi do rysunku: obwiednia pod belką i uchwyty na prętach. */
  children?: ReactNode;
  /** Zdarzenia rysunku, na którym coś się ciągnie. Taki rysunek jest grupą z uchwytami, a nie obrazem. */
  gesty?: ComponentProps<'svg'> & { readonly 'data-ciagnie'?: '' | undefined };
}

const n = (v: number): string => String(Math.round(v * 10) / 10);
const mm = (m: number): string => zapis(m * 1000, 0);

export const pozycjaNr = ({ pozycje }: Wykaz, nr: number): Pozycja => wymagane(pozycje[nr - 1], 'pozycja');

/** Najechanie działa myszą, a stuknięcie palcem. Linia ma pole trafienia szersze niż ona sama. */
export const wskazuje = (nr: number, { nr: wskazany, onWskaz }: Wskazywanie, indeksGrupy?: number) => ({
  onPointerEnter: (e: { pointerType: string }) => { if (e.pointerType === 'mouse') onWskaz(nr, indeksGrupy); },
  onPointerLeave: (e: { pointerType: string }) => { if (e.pointerType === 'mouse') onWskaz(null); },
  onPointerDown: stukniecie(() => onWskaz(wskazany === nr ? null : nr, indeksGrupy)),
});

function Czesc({ nr, grupa, wskazywanie, wyrozniona = false, children }: { nr: number; grupa?: number; wskazywanie: Wskazywanie | undefined; wyrozniona?: boolean; children: ReactNode }) {
  return <g className={css.czesc} data-wskazana={wskazywanie?.nr === nr || wyrozniona || undefined} {...(wskazywanie ? wskazuje(nr, wskazywanie, grupa) : {})}>{children}</g>;
}

/** Widoczna linia i niewidoczna, w którą łatwo trafić. */
const Linia = ({ d, klasa }: { d: string; klasa: string | undefined }) => <><path className={css.trafienie} d={d} /><path className={klasa} d={d} /></>;

export function Widok({ model, wykaz, u, przekroje = [], slupy, wskazywanie, zmienione, gesty, children }: PropsWidoku) {
  const { projekt, geometria: { h, obrys, otwor } } = model;
  const { belka: { podpory, dlugosc: L }, zbrojenie } = projekt;
  const { x, y } = u;
  const poziomy = (punkty: readonly { y: number }[]) => [...new Set(punkty.map((p) => p.y))].filter((v) => v > 0 && v < h)
    .map((v) => `M${n(x(u.beton.od))} ${n(y(v))}H${n(x(u.beton.do))}`).join('');
  const strefy = new Map(wykaz.strzemiona.filter((s) => s.indeksStrefy !== null).map((s) => [`${s.indeksStrefy}/${s.nr}`, s]));
  const osie = [...new Set([0, ...podpory.map((p) => p.x), L])].sort((a, b) => a - b);
  const zWymiarami = u.wyciagniete.length > 0;
  const lica = licaPodpor(model);
  return (
    <svg className={css.rysunek} width={u.szerokosc} height={u.wysokosc} viewBox={`0 0 ${u.szerokosc} ${u.wysokosc}`} role={gesty ? 'group' : 'img'} aria-label={`Zbrojenie belki: ${projekt.nazwa}`} {...gesty}>
      {u.obwiednia ? <path className={css.os} d={podpory.flatMap((p) => { const s = model.strefyPodpor.find((q) => q.id === p.id); return (s ? [s.od, s.do] : [p.x]).map((v) => `M${n(x(v))} ${n(y(0))}V${u.wysokosc}`); }).join('')} /> : null}
      <rect className={css.beton} x={x(u.beton.od)} y={y(h)} width={x(u.beton.do) - x(u.beton.od)} height={y(0) - y(h)} />
      <path className={css.krawedz} d={poziomy(obrys)} />
      {otwor ? <path className={css.ukryta} d={poziomy(otwor)} /> : null}
      {podpory.map((p) => {
        const wLewo = p.x < L / 2;
        const slup = slupy?.get(p.id);

        if (slup) {
          const [lewy, prawy] = oparcieWModelu(model, p).krawedzie_m;

          return <Slup key={p.id} lewy={x(lewy)} prawy={x(prawy)} gora={y(h)} dol={y(0)} slup={slup} />;
        }

        if (!oparta(p) && !zamocowana(p)) return null;
        if (oparta(p)) {
          const { krawedzie_m: [lewa, prawa] } = oparcieWModelu(model, p);
          const [od, dokad] = [Math.min(lewa, p.x - 0.05), Math.max(prawa, p.x + 0.05)];
          return <rect key={p.id} className={css.podpora} x={x(od)} y={y(0)} width={x(dokad) - x(od)} height={PODPORA} />;
        }
        const g = gruboscSciany(p);
        return <rect key={p.id} className={css.sciana} x={x(wLewo ? p.x - g : p.x)} y={y(h) - 8} width={x(g) - x(0)} height={y(0) - y(h) + 16} />;
      })}
      {[...strefy.values()].map((s) => {
        const [g, d] = [Math.max(...s.naroza.map((p) => p.y)), Math.min(...s.naroza.map((p) => p.y))];
        return (
          <Czesc key={`${s.indeksStrefy}/${s.nr}`} nr={s.nr} wskazywanie={wskazywanie} wyrozniona={zmienione?.has(wymagane(zbrojenie.strzemiona[wymagane(s.indeksStrefy, 'numer strefy')], 'strefa strzemion').id) ?? false}>
            <Linia klasa={css.strzemie} d={s.x.map((v) => `M${n(x(v))} ${n(y(g))}V${n(y(d))}`).join('')} />
          </Czesc>
        );
      })}
      {wWidoku(wykaz).map((p) => (
        <Czesc key={`${p.indeksGrupy}/${p.y}/${p.odX}`} nr={p.nr} grupa={p.indeksGrupy} wskazywanie={wskazywanie} wyrozniona={zmienione?.has(wymagane(zbrojenie.prety[p.indeksGrupy], 'pręt').id) ?? false}>
          <Linia klasa={css.pret} d={`${p.ramieOd ? `M${n(x(p.odX))} ${n(y(wBetonie(p.y + p.ramieOd, h)))}L` : 'M'}${n(x(p.odX))} ${n(y(p.y))}H${n(x(p.doX))}${p.ramieDo ? `V${n(y(wBetonie(p.y + p.ramieDo, h)))}` : ''}`} />
        </Czesc>
      ))}
      {zWymiarami ? (
        <>
          {przekroje.map((p) => (
            <g key={p.nazwa}>
              <path className={css.znak} d={`M${n(x(p.x))} ${n(y(h) - 4)}v-8M${n(x(p.x))} ${n(y(0) + 4)}v8`} />
              <text className={css.litera} x={x(p.x)} y={y(h) - 16}>{p.nazwa}</text>
            </g>
          ))}
          {zbrojenie.strzemiona.map((s, i) => {
            const ulozone = wykaz.strzemiona.find((q) => q.indeksStrefy === i);
            if (!ulozone) return null;
            const [a, b] = [x(Math.max(0, s.odX)), x(Math.min(L, s.doX))];
            // Odległość, w której naprawdę staną. Bywa mniejsza od wpisanej, gdy strefa nie dzieli się równo.
            const co = Math.round(ulozone.rozstaw ?? s.rozstaw);
            const opis = [`${ulozone.x.length} nr${ulozone.nr} co ${co}`, `co ${co}`].find((t) => szerokoscTekstu(t, PISMO) < b - a - 8);
            return <Czesc key={s.id} nr={ulozone.nr} wskazywanie={wskazywanie}><Wymiar a={a} b={b} y={u.yStref} opis={opis} /></Czesc>;
          })}
          {osie.slice(1).map((b, i) => {
            const opis = mm(b - wymagane(osie[i], 'oś pręta'));
            return <Wymiar key={b} a={x(wymagane(osie[i], 'oś pręta'))} b={x(b)} y={u.yPrzesel} opis={szerokoscTekstu(opis, PISMO) < x(b) - x(wymagane(osie[i], 'oś pręta')) - 8 ? opis : undefined} />;
          })}
          {u.yPodpor === null ? null : <WymiaryPodpor lica={lica} x={x} y={u.yPodpor} />}
        </>
      ) : null}
      {u.wyciagniete.map((p, i) => <WyciagnietyPret key={`${p.indeksGrupy}/${i}`} p={p} u={u} wykaz={wykaz} wskazywanie={wskazywanie} />)}
      {children}
    </svg>
  );
}

const WYSOKOSC_SLUPA_PX = 14;

function Slup({ lewy, prawy, gora, dol, slup }: { lewy: number; prawy: number; gora: number; dol: number; slup: SlupPrzyPodporze }) {
  const czesci = [...(slup.gora ? [{ od: gora, do: gora - WYSOKOSC_SLUPA_PX }] : []), ...(slup.dol ? [{ od: dol, do: dol + WYSOKOSC_SLUPA_PX }] : [])];

  return czesci.map((c) => (
    <g key={c.do}>
      <rect className={css.trzon} x={lewy} y={Math.min(c.od, c.do)} width={prawy - lewy} height={WYSOKOSC_SLUPA_PX} />
      <path className={css.krawedz} d={`M${n(lewy)} ${n(c.od)}V${n(c.do)}M${n(prawy)} ${n(c.od)}V${n(c.do)}`} />
    </g>
  ));
}

/** Zagięty koniec, dłuższy niż belka jest wysoka, wchodzi w ścianę, a na tym rysunku kończy się na jej krawędzi. */
const wBetonie = (v: number, h: number): number => Math.min(Math.max(v, 0), h);

function WyciagnietyPret({ p, u: { x, szerokosc }, wykaz, wskazywanie }: { p: UkladWidoku['wyciagniete'][number]; u: UkladWidoku; wykaz: Wykaz; wskazywanie: Wskazywanie | undefined }) {
  const pozycja = pozycjaNr(wykaz, p.nr);
  const [a, b] = [x(p.odX), x(p.doX)];
  const opis = `${p.sztuk}⌀${pozycja.srednica}  L = ${zapis(pozycja.dlugosc, 0)}`;
  const szer = szerokoscTekstu(opis, PISMO) + 26;
  const od = Math.max(Math.min((a + b) / 2 - szer / 2, szerokosc - szer), 0);
  return (
    <Czesc nr={p.nr} grupa={p.indeksGrupy} wskazywanie={wskazywanie}>
      <Linia klasa={css.pret} d={`M${n(a)} ${n(p.py + p.hakOd)}V${n(p.py)}H${n(b)}V${n(p.py + p.hakDo)}`} />
      <Numer nr={p.nr} x={od + 9} y={p.py - 12} />
      <text className={css.opis} x={od + 24} y={p.py - 7.5}>{opis}</text>
      {[{ px: a, hak: p.hakOd, ramie: p.ramieOd, zwrot: -1 }, { px: b, hak: p.hakDo, ramie: p.ramieDo, zwrot: 1 }].map(({ px, hak, ramie, zwrot }) => (ramie === 0 ? null : (
        <text key={zwrot} className={css.wymiarHaka} x={px - zwrot * 5} y={p.py + hak / 2 + 4.5} textAnchor={zwrot > 0 ? 'end' : 'start'}>{zapis(Math.abs(ramie), 0)}</text>
      )))}
      {p.ramieOd !== 0 || p.ramieDo !== 0 ? <text className={css.liczba} x={(a + b) / 2} y={p.py + 14}>{zapis(wymagane(pozycja.ksztalt.odcinki[1], 'odcinek wykresu'), 0)}</text> : null}
      {/* Oba kawałki leżą tuż obok siebie, a długość zakładu stoi pod miejscem, w którym zachodzą. */}
      {p.zaklad > 0 ? <text className={css.opisZakladu} x={a + (x(p.zaklad) - x(0)) / 2} y={p.yZakladu + 15}>zakład {mm(p.zaklad)}</text> : null}
    </Czesc>
  );
}

export const Numer = ({ nr, x, y }: { nr: number; x: number; y: number }) => (
  <g className={css.numer}>
    <circle cx={x} cy={y} r={9} />
    <text x={x} y={y + 4.5}>{nr}</text>
  </g>
);

const Wymiar = ({ a, b, y, opis }: { a: number; b: number; y: number; opis: string | undefined }) => (
  <>
    <path className={css.wymiar} d={`M${n(a)} ${n(y)}H${n(b)}M${n(a - 3)} ${n(y + 3)}l6 -6M${n(b - 3)} ${n(y + 3)}l6 -6`} />
    {opis ? <text className={css.liczba} x={(a + b) / 2} y={y - 5}>{opis}</text> : null}
  </>
);

const OD_BETONU = 18;

const DRUGI_RZAD = 20;

function WymiaryPrzekroju({ u: { x, y, wymiary, lewa } }: { u: UkladPrzekroju }) {
  const wPoprzek = [...wymiary.z].toSorted((a, b) => x(a) - x(b));
  const [lewy, prawy, gora] = [wymagane(wPoprzek[0], 'wymiar w poprzek'), wymagane(wPoprzek.at(-1), 'wymiar w poprzek'), wymagane(wymiary.y.at(-1), 'rzędna')];
  const poziome = [{ poziomy: wPoprzek, yLinii: y(0) + OD_BETONU }, ...(wPoprzek.length > 2 ? [{ poziomy: [lewy, prawy], yLinii: y(0) + OD_BETONU + DRUGI_RZAD }] : [])];
  const pionowe = [{ poziomy: wymiary.y, xLinii: lewa - OD_BETONU / 2 }, ...(wymiary.y.length > 2 ? [{ poziomy: [0, gora], xLinii: lewa - OD_BETONU / 2 - DRUGI_RZAD }] : [])];

  return (
    <>
      {poziome.flatMap((rzad) => rzad.poziomy.slice(1).map((v, i) => <Wymiar key={`${rzad.yLinii}/${v}`} a={x(wymagane(rzad.poziomy[i], 'poziom'))} b={x(v)} y={rzad.yLinii} opis={zapis(Math.abs(v - wymagane(rzad.poziomy[i], 'poziom')), 0)} />))}
      {pionowe.flatMap((rzad) => rzad.poziomy.slice(1).map((v, i) => <WymiarPionowy key={`${rzad.xLinii}/${v}`} a={y(wymagane(rzad.poziomy[i], 'poziom'))} b={y(v)} x={rzad.xLinii} opis={zapis(v - wymagane(rzad.poziomy[i], 'poziom'), 0)} />))}
    </>
  );
}

const WymiarPionowy = ({ a, b, x, opis }: { a: number; b: number; x: number; opis: string }) => (
  <>
    <path className={css.wymiar} d={`M${n(x)} ${n(a)}V${n(b)}M${n(x - 3)} ${n(a + 3)}l6 -6M${n(x - 3)} ${n(b + 3)}l6 -6`} />
    <text className={css.liczba} transform={`translate(${n(x - 4)} ${n((a + b) / 2)}) rotate(-90)`}>{opis}</text>
  </>
);

interface PropsPrzekroju {
  model: Model;
  wykaz: Wykaz;
  przekroj: Przekroj;
  /** px na mm. */
  skala: number;
  wskazywanie?: Wskazywanie;
  zmienione?: ReadonlySet<string>;
  zOpisami?: boolean;
}

export function PrzekrojPretow({ model, wykaz, przekroj: { nazwa, sekcja, x }, skala, wskazywanie, zmienione, zOpisami = true }: PropsPrzekroju) {
  const { projekt: { zbrojenie }, geometria: { obrys, otwor } } = model;
  const u = ulozPrzekroj(model, skala, zOpisami);
  const lamana = (punkty: readonly { y: number; z: number }[], zamknieta: boolean) => `M${punkty.map((p) => `${n(u.x(p.z))} ${n(u.y(p.y))}`).join('L')}${zamknieta ? 'Z' : ''}`;
  const wSekcji = wykaz.prety.filter((p) => p.odX <= x && x <= p.doX);
  const nrGrupy = (i: number) => wSekcji.find((p) => p.indeksGrupy === i)?.nr ?? wymagane(wykaz.prety.find((p) => p.indeksGrupy === i), 'pręt').nr;
  const strzemiona = wykaz.strzemiona.filter((s) => s.indeksStrefy === null || s.indeksStrefy === sekcja.strzemiona?.indeksStrefy);
  const grupy = zbrojenie.prety.flatMap((g, i) => {
    const prety = sekcja.prety.filter((p) => p.indeksGrupy === i);
    return prety.length > 0 ? [{ id: g.id, i, srednica: g.srednica, prety, nr: nrGrupy(i) }] : [];
  });
  const prawa = u.prawa + 12;
  const wysokosci = rozsun(grupy.map((g) => ({ srodek: u.y(g.prety.reduce((s, p) => s + p.y, 0) / g.prety.length), rozmiar: 18 })), 8, u.wysokosc - 8, 4);
  return (
    <svg className={css.rysunek} width={u.szerokosc} height={u.wysokosc} viewBox={`0 0 ${u.szerokosc} ${u.wysokosc}`} role="img" aria-label={`Przekrój ${nazwa}`}>
      <path className={css.beton} d={`${lamana(obrys, true)}${otwor ? lamana(otwor, true) : ''}`} fillRule="evenodd" />
      {strzemiona.map((s, i) => (
        <Czesc key={i} nr={s.nr} wskazywanie={wskazywanie} wyrozniona={s.indeksStrefy !== null && (zmienione?.has(wymagane(zbrojenie.strzemiona[s.indeksStrefy], 'strefa strzemion').id) ?? false)}>
          <Linia klasa={css.strzemie} d={lamana(s.naroza, s.naroza.length > 2)} />
        </Czesc>
      ))}
      {grupy.map((g, k) => {
        // Kreska idzie od pręta najbliższego opisowi.
        const bliski = g.prety.reduce((a, p) => (u.x(p.z) > u.x(a.z) ? p : a));
        return (
          <Czesc key={g.id} nr={g.nr} wskazywanie={wskazywanie} wyrozniona={zmienione?.has(g.id) ?? false}>
            {g.prety.map((p) => <circle key={`${p.y}/${p.z}`} className={css.kropka} cx={u.x(p.z)} cy={u.y(p.y)} r={Math.max((p.srednica / 2) * skala, 2)} />)}
            {zOpisami ? (
              <>
                <path className={css.pomocnicza} d={`M${n(u.x(bliski.z))} ${n(u.y(bliski.y))}L${n(prawa)} ${n(wymagane(wysokosci[k], 'wysokość'))}`} />
                <Numer nr={g.nr} x={prawa + 9} y={wymagane(wysokosci[k], 'wysokość')} />
                <text className={css.opis} x={prawa + 24} y={wymagane(wysokosci[k], 'wysokość') + 4.5}>{g.prety.length}⌀{g.srednica}</text>
              </>
            ) : null}
          </Czesc>
        );
      })}
      {zOpisami ? (
        <>
          <text className={css.tytulPrzekroju} x={u.lewa} y={14}>{nazwa}-{nazwa}</text>
          <WymiaryPrzekroju u={u} />
        </>
      ) : null}
    </svg>
  );
}

const WymiaryPodpor = ({ lica, x, y }: { lica: readonly number[]; x: (v: number) => number; y: number }) => kolejnePary(lica).map(([a, b]) => <Wymiar key={b} a={x(a)} b={x(b)} y={y} opis={mm(b - a)} />);
