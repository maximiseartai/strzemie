/** Stopa z góry: nacisk gruntu, rdzeń i siła. L leży poziomo, a B w dół, tak samo jak bryła oglądana z góry. */
import { liniaObwodu, przytnij, type Odpor, type PunktRzutu } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { zapis, zJednostka } from '../format.ts';
import { zakresBoku, zakresPrzesuniecia } from './model.ts';
import { odSlupa, type Obwod } from './obwod.ts';
import { metry, mpa, opisMimosrodu } from './opis.ts';
import { odsuniety, type Obraz } from './przestrzen.ts';
import { KROK, przesunSile, przesunSlup, rozciagnij } from './ruchy.ts';
import { n, sciezka, useStojaca, type Px } from './skala.ts';
import { ustaw, useStopa } from './stan.ts';
import { Kolko, Uchwyt } from './Uchwyt.tsx';
import css from './rysunek.module.css';
import cssPlaski from './plaski.module.css';
import { wymagane } from '@strzemie/silnik/krotki';
import { NAROZA_PROSTOKATA, podstawaZ, policzonaZ } from './podstawa.ts';
import { ramkaRysunku } from '../ui/ramka-rysunku.ts';

const MARGINES = { lewo: 56, prawo: 72, gora: 28, dol: 48 } as const;
const MAGNES = 9;
/** Od najmniejszego nacisku do największego. */
const PASMA = 5;

/** Pasma nacisku między równymi progami. Każde ma jeden równy odcień, bo gradient należy do bryły. */
function pasma({ docisk, plaszczyzna: p }: Odpor, skala: number, granica: number | null): { obrys: PunktRzutu[]; klasa: number | 'zle' }[] {
  const [w, gora] = [skala / PASMA, granica ?? Infinity];
  const miedzy = (od: number, dokad: number) => przytnij(przytnij(docisk, { ...p, p0: p.p0 - od }), { p0: dokad - p.p0, L: -p.L, B: -p.B });
  const wynik = Array.from({ length: PASMA }, (_, i): { obrys: PunktRzutu[]; klasa: number | 'zle' } => ({ obrys: miedzy(i * w, i === PASMA - 1 ? gora : Math.min((i + 1) * w, gora)), klasa: i }));
  return [...wynik, { obrys: miedzy(gora, Infinity), klasa: 'zle' as const }].filter((q) => q.obrys.length > 2);
}

export function Rzut({ u, o, przebicie, szer, wys }: { u: Uklad; o: Obraz; przebicie: Obwod | null; szer: number; wys: number }) {
  const skalaNacisku = useStopa((s) => s.skala);
  const { odpor, granica, c, stopa: { stopnie, przesuniecie: p, rodzaj }, slup, policzone, sila } = o;
  const a = podstawaZ(o.stopa);
  const lawa = rodzaj === 'lawa';
  const s0 = Math.max(Math.min((szer - MARGINES.lewo - MARGINES.prawo) / a.L, (wys - MARGINES.gora - MARGINES.dol) / a.B), 8);
  const { s, x0, y0 } = useStojaca({ s: s0, x0: MARGINES.lewo + (szer - MARGINES.lewo - MARGINES.prawo) / 2, y0: MARGINES.gora + (wys - MARGINES.gora - MARGINES.dol) / 2 }, `${szer}x${wys}`);
  const E = ({ L, B }: PunktRzutu): Px => [x0 + s * L, y0 + s * B];
  const prostokat = (L: number, B: number, m: PunktRzutu = { L: 0, B: 0 }) => { const [x, y] = E({ L: m.L - L / 2, B: m.B - B / 2 }); return { x: n(x), y: n(y), width: n(L * s), height: n(B * s) }; };
  const wMetrach = (dx: number, dy: number) => ({ L: lawa ? 0 : dx / s, B: dy / s });
  const nr = policzone?.nr ?? 0;
  const e = sila?.e;
  const w = (q: 'L' | 'B') => Math.min(Math.max(wymagane(e, 'mimośród siły')[q], -0.6 * a[q]), 0.6 * a[q]);
  const rdzen: readonly PunktRzutu[] = lawa ? NAROZA_PROSTOKATA.map(([l, b]) => ({ L: (l * a.L) / 2, B: (b * a.B) / 6 })) : [{ L: a.L / 6, B: 0 }, { L: 0, B: a.B / 6 }, { L: -a.L / 6, B: 0 }, { L: 0, B: -a.B / 6 }];
  const [prawy, dolny] = [E({ L: a.L / 2, B: 0 }), E({ L: 0, B: a.B / 2 })];
  return (
    <svg className={css.plaski} width={szer} height={wys} role="group" aria-label={opis(o)}>
      <rect className={cssPlaski.pusta} {...prostokat(a.L, a.B)} />
      {odpor ? pasma(odpor, skalaNacisku, granica).map((q) => <path key={q.klasa} className={cssPlaski.pasmo} data-pasmo={q.klasa} d={sciezka(q.obrys.map(E))} />) : null}
      <rect className={cssPlaski.obrys} {...prostokat(a.L, a.B)} />
      {stopnie.slice(1).map((q, i) => <rect key={i} className={cssPlaski.stopien} {...prostokat(q.L, q.B, p)} />)}
      {odpor && odpor.udzial < 1 ? <Oderwane o={o} odpor={odpor} E={E} /> : null}
      <path className={css.rdzen} d={sciezka(rdzen.map(E))} />
      {lawa ? null : <ellipse className={css.elipsa} cx={n(x0)} cy={n(y0)} rx={n((s * a.L) / 3)} ry={n((s * a.B) / 3)} />}
      <Uchwyt
        co="slup" nazwa="Słup" onStart={() => ustaw({ kombinacja: nr })}
        ruch={(przed, dx, dy, drobno) => przesunSlup(przed, nr, wMetrach(dx, dy), drobno ? 0 : MAGNES / s, drobno)}
        klawisz={(przed, prawo, gora, drobno) => { const m = drobno ? KROK.drobno : KROK.bok; return przesunSlup(przed, nr, { L: lawa ? 0 : prawo * m, B: -gora * m }, 0, drobno); }}
      >{slup.ksztalt === 'kolo' ? <circle className={cssPlaski.slup} cx={n(E(p)[0])} cy={n(E(p)[1])} r={n((s * slup.srednica) / 2000)} /> : <rect className={cssPlaski.slup} data-stoi={Math.max(zakresPrzesuniecia(u, 'L'), zakresPrzesuniecia(u, 'B')) < 0.01 || undefined} {...prostokat(c.L, c.B, p)} />}</Uchwyt>
      {przebicie ? <Obrecz o={o} przebicie={przebicie} E={E} s={s} /> : null}
      {odpor ? <Naroza odpor={odpor} E={E} granica={granica} /> : null}
      {lawa ? null : (
        <Uchwyt
          co="bokL" nazwa="Długość L" suwak={{ teraz: a.L, od: zakresBoku(u, 'L')[0], do: zakresBoku(u, 'L')[1], tekst: `${metry(a.L)} m` }}
          ruch={(przed, dx, _dy, drobno) => rozciagnij(przed, 'L', dx / s, drobno)} klawisz={(przed, prawo, gora, drobno) => rozciagnij(przed, 'L', ((prawo || gora) * (drobno ? KROK.drobno : KROK.bok)) / 2, drobno)}
        ><path className={css.poleLinii} d={`M${n(prawy[0])} ${n(E({ L: 0, B: -a.B / 2 })[1])}V${n(E({ L: 0, B: a.B / 2 })[1])}`} /><Kolko x={prawy[0]} y={prawy[1]} /></Uchwyt>
      )}
      <Uchwyt
        co="bokB" nazwa="Szerokość B" suwak={{ teraz: a.B, od: zakresBoku(u, 'B')[0], do: zakresBoku(u, 'B')[1], tekst: `${metry(a.B)} m` }}
        ruch={(przed, _dx, dy, drobno) => rozciagnij(przed, 'B', dy / s, drobno)} klawisz={(przed, prawo, gora, drobno) => rozciagnij(przed, 'B', ((prawo || gora) * (drobno ? KROK.drobno : KROK.bok)) / 2, drobno)}
      ><path className={css.poleLinii} d={`M${n(E({ L: -a.L / 2, B: 0 })[0])} ${n(dolny[1])}H${n(E({ L: a.L / 2, B: 0 })[0])}`} /><Kolko x={dolny[0]} y={dolny[1]} /></Uchwyt>
      <text className={css.wymiar} x={n(dolny[0])} y={n(dolny[1] + 36)} textAnchor="middle">{lawa ? '1 m ściany' : `L = ${metry(a.L)} m`}</text>
      <text className={css.wymiar} x={n(prawy[0] + 14)} y={n(prawy[1] + 4)}>B = {metry(a.B)} m</text>
      {e && policzone ? (
        <Uchwyt
          co="sila" nazwa={`Siła ${zJednostka(sila.V, 'sila')}, ${opisMimosrodu(e, lawa)}`} onStart={() => ustaw({ kombinacja: nr })}
          ruch={(przed, dx, dy, drobno) => przesunSile(przed, nr, wMetrach(dx, dy), drobno ? 0 : MAGNES / s)}
          klawisz={(przed, prawo, gora, drobno) => { const m = drobno ? KROK.sila / 5 : KROK.sila; return przesunSile(przed, nr, { L: lawa ? 0 : prawo * m, B: -gora * m }, 0); }}
        ><Punkt miejsce={E({ L: w('L'), B: w('B') })} srodek={[x0, y0]} opis={opisMimosrodu(e, lawa)} prawo={w('L') > 0} /></Uchwyt>
      ) : null}
    </svg>
  );
}

const opis = ({ odpor }: Obraz): string => `Rzut stopy. ${odpor ? `Grunt dociska ${zapis(100 * odpor.udzial, 0)}% podstawy, największy nacisk ${zJednostka(odpor.max, 'nacisk')}.` : 'Siła wypada poza podstawę.'}`;

/** Siła i linia od środka do niej. Mimośród stoi przy niej, gdy jest w ręku, a poza tym w nagłówku. */
function Punkt({ miejsce: [x, y], srodek: [cx, cy], opis: liczby, prawo }: { miejsce: Px; srodek: Px; opis: string; prawo: boolean }) {
  const wReku = useStopa((s) => s.ciagnie === 'sila');
  return (
    <>
      <path className={css.spad} d={`M${n(cx)} ${n(cy)}L${n(x)} ${n(y)}`} />
      <circle className={css.pole} cx={n(x)} cy={n(y)} r={24} />
      <circle className={css.kolko} cx={n(x)} cy={n(y)} r={9} />
      {wReku ? <text className={css.mimosrod} x={n(x)} y={n(y - 20)} textAnchor={prawo ? 'end' : 'start'}>{liczby}</text> : null}
    </>
  );
}

/** Tam, gdzie grunt nie dotyka stopy, zostaje pusta kartka i jedno słowo. */
function Oderwane({ o, odpor, E }: { o: Obraz; odpor: Odpor; E: (p: PunktRzutu) => Px }) {
  const { plaszczyzna: p } = odpor;
  const a = podstawaZ(o.stopa);
  const cala = NAROZA_PROSTOKATA.map(([l, b]) => ({ L: (l * a.L) / 2, B: (b * a.B) / 2 }));
  const oderwana = przytnij(cala, { p0: -p.p0, L: -p.L, B: -p.B });
  if (oderwana.length < 3) return null;
  const [x, y] = E({ L: oderwana.reduce((s, q) => s + q.L, 0) / oderwana.length, B: oderwana.reduce((s, q) => s + q.B, 0) / oderwana.length });
  return <g><path className={cssPlaski.oderwana} d={sciezka(oderwana.map(E))} />{odpor.udzial < 0.93 ? <text className={css.opis} x={n(x)} y={n(y)} textAnchor="middle">odrywa się {zapis(100 * (1 - odpor.udzial), 0)}%</text> : null}</g>;
}

function Naroza({ odpor, E, granica }: { odpor: Odpor; E: (p: PunktRzutu) => Px; granica: number | null }) {
  // Przy zginaniu w jednym kierunku naroża są parami równe, więc wystarczą dwie liczby.
  const rozne = odpor.naroza.filter((q, i, t) => q.sigma > 0.5 && t.findIndex((r) => Math.abs(r.sigma - q.sigma) < 0.5) === i);
  return rozne.map((q) => { const [x, y] = E(q); return <text key={`${q.L}/${q.B}`} className={css.liczbaNacisku} data-zle={(granica !== null && q.sigma > granica) || undefined} x={n(x)} y={n(y + (q.B < 0 ? -8 : 18))} textAnchor="middle">{zJednostka(q.sigma, 'nacisk')}</text>; });
}

function Obrecz({ o, przebicie: { o: { a, vEd, vRd, wytezenie }, podparcie, najdalej, d }, E, s }: { o: Obraz; przebicie: Obwod; E: (p: PunktRzutu) => Px; s: number }) {
  const wReku = useStopa((q) => q.ciagnie === 'obwod');
  const { przesuniecie: p, stopnie } = o.stopa;
  const linia = liniaObwodu(policzonaZ(o).dane, a, podparcie).map((q) => sciezka(q.map(E), false)).join('');
  const zle = wytezenie > 1;
  const [gx, gy] = E(odsuniety(podparcie.bok, podparcie.promien, p, a, wymagane(stopnie[0], 'stopień swobody')).reduce((x, y) => (y.B < x.B - 1e-9 || (Math.abs(y.B - x.B) < 1e-9 && Math.abs(y.L - p.L) < Math.abs(x.L - p.L)) ? y : x)));
  const ustawObwod = (v: number) => ustaw({ obwod: Math.min(Math.max(v, 0.01), najdalej) });
  return (
    <Uchwyt
      co="obwod" nazwa="Obwód przebicia" suwak={{ teraz: a, od: 0, do: najdalej, tekst: `${metry(a)} m od słupa, beton wykorzystany w ${Math.round(100 * wytezenie)}%` }} onDwuklik={() => ustaw({ obwod: null })}
      ruch={(_, dx, dy) => {
        const r = chwycony.current;
        const naStopie = (x: number, y: number) => { const [ox, oy] = E({ L: 0, B: 0 }); return { L: (x - ox) / s, B: (y - oy) / s }; };
        if (r) ustawObwod(r.a + odSlupa(podparcie, p, naStopie(r.x + dx, r.y + dy)) - odSlupa(podparcie, p, naStopie(r.x, r.y)));
        return null;
      }}
      klawisz={(_, prawo, gora) => { ustawObwod(a + ((prawo || gora) * d) / 20); return null; }}
    >
      <path className={css.poleLinii} d={linia} onPointerDown={(e) => { const r = ramkaRysunku(e); chwycony.current = { x: e.clientX - r.left, y: e.clientY - r.top, a }; }} />
      <path className={css.obrecz} d={linia} />
      {wReku || zle ? <text className={css.wartosc} data-zle={zle || undefined} x={n(gx)} y={n(gy - 8)} textAnchor="middle">{mpa(vEd)} {zle ? '>' : '≤'} {mpa(vRd)}</text> : null}
    </Uchwyt>
  );
}
const chwycony: { current: { x: number; y: number; a: number } | null } = { current: null };
