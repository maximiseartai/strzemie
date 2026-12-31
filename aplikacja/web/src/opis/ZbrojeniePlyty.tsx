import { oparcieWPlycie, spisPlyty } from '@strzemie/silnik';
import type { Plyta, PozycjaPlyty, RolaPreta, WykazPlyty } from '@strzemie/silnik';
import { liczba, zapis } from '../format.ts';
import notka from '../notka/notka.module.css';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { Lancuch, n, odcinek } from './Rysunki.tsx';
import css from './opis.module.css';

const BOK = 14;
const GORA = 34;
const GRUBOSC = 30;
const ZEBRO = 26;
const SCIANA = 32;
const POD_ZEBRAMI = 44;
const SREDNICA_NUMERU = 18;
const OD_KRAWEDZI = 6;
const RZAD = 34;
const RAMIE = 10;

const opisPreta = (p: Pick<PozycjaPlyty, 'srednica' | 'rozstaw'>): string => `⌀${liczba(p.srednica, 'wymiar')} co ${liczba(p.rozstaw, 'wymiar')}`;
const NAZWA: Record<RolaPreta, string> = { dolny: 'dolne', gorny: 'górne', rozdzielczyDolny: 'rozdzielcze dolne', rozdzielczyGorny: 'rozdzielcze górne' };

function Numer({ p, x, y }: { p: PozycjaPlyty; x: number; y: number }) {
  return <g className={css.numer}><circle cx={n(x)} cy={n(y)} r={9} /><text x={n(x)} y={n(y + 4.5)} textAnchor="middle">{p.nr}</text></g>;
}

export function RysunekZbrojeniaPlyty({ plyta, wykaz, szerokosc }: { plyta: Plyta; wykaz: WykazPlyty; szerokosc: number }) {
  const { belka: { podpory, dlugosc: L } } = plyta;
  const osie = [...podpory].sort((a, b) => a.x - b.x);
  const krawedzie = osie.map((s) => oparcieWPlycie(plyta, s).krawedzie_m);
  const [od, dokad] = [Math.min(0, krawedzie[0]![0]), Math.max(L, krawedzie.at(-1)![1])];
  const skala = (szerokosc - 2 * BOK) / (dokad - od);
  const x = (v: number): number => BOK + (v - od) * skala;
  const [yGora, yDol] = [GORA, GORA + GRUBOSC];
  const glowne = wykaz.pozycje.filter((p) => p.rola === 'dolny' || p.rola === 'gorny');
  const grupy = [...Map.groupBy(glowne, (p) => `${p.rola}|${p.srednica}|${p.rozstaw}|${plyta.zbrojenie.prety.findIndex((g) => p.od >= g.odX - 0.5 && p.do <= g.doX + 0.5 && g.srednica === p.srednica && g.rozstaw === p.rozstaw && (g.polozenie === 'dol') === (p.rola === 'dolny'))}`).values()];
  const yPretow = (rola: RolaPreta): number => (rola === 'dolny' ? yDol - OD_KRAWEDZI : rola === 'gorny' ? yGora + OD_KRAWEDZI : rola === 'rozdzielczyDolny' ? yDol - OD_KRAWEDZI - 4 : yGora + OD_KRAWEDZI + 4);
  const pret = (p: PozycjaPlyty, y: number, doGory: boolean): string => {
    const ramie = (gdzie: number) => `M${n(x(gdzie))} ${n(y)}v${doGory ? -RAMIE : RAMIE}`;
    return odcinek([x(p.od), y], [x(p.do), y]) + (p.ramieOd > 0 ? ramie(p.od) : '') + (p.ramieDo > 0 ? ramie(p.do) : '');
  };
  const wPoprzek = [...new Map(wykaz.pozycje.filter((p) => p.rola.startsWith('rozdzielczy')).map((p) => [p.rola, p])).values()];
  const punkty = (p: PozycjaPlyty): number[] => { const ile = Math.ceil(((p.do - p.od) * 1000) / p.rozstaw - 1e-9); return Array.from({ length: ile + 1 }, (_, i) => p.od + ((p.do - p.od) * i) / ile); };
  const yOsi = yDol + POD_ZEBRAMI + 34;
  const yPierwszego = yOsi + 36;
  const miejsce: Record<RolaPreta, { x: number; y: number }> = {
    gorny: { x: x(L * 0.18), y: GORA - 18 }, rozdzielczyGorny: { x: x(L * 0.52), y: GORA - 18 }, dolny: { x: x((osie[0]!.x + osie[1]!.x) / 2), y: yDol + POD_ZEBRAMI }, rozdzielczyDolny: { x: x((osie.at(-2)!.x + osie.at(-1)!.x) / 2), y: yDol + POD_ZEBRAMI },
  };
  const podpisane = [...Map.groupBy(new Map(wykaz.pozycje.map((p) => [p.nr, p])).values(), (p) => p.rola).values()].map((lista) => {
    const [p] = lista as [PozycjaPlyty];
    const polowa = (szerokoscTekstu(opisPreta(p), PISMO) + lista.length * (SREDNICA_NUMERU + 2) + 8) / 2;
    const { x: srodek, y } = miejsce[p.rola];
    return { p, lista, polowa, y, os: srodek, srodek: Math.min(Math.max(srodek, polowa), szerokosc - polowa) };
  });
  return (
    <svg className={css.rysunek} width={szerokosc} height={yPierwszego + grupy.length * RZAD} viewBox={`0 0 ${szerokosc} ${yPierwszego + grupy.length * RZAD}`} role="img" aria-label="Zbrojenie płyty w przekroju wzdłuż pasma">
      <rect className={css.beton} x={n(x(od))} y={yGora} width={n(x(dokad) - x(od))} height={GRUBOSC} />
      {osie.map((s, i) => {
        const skrajna = i === 0 || i === osie.length - 1;
        return <rect key={s.id} className={css.beton} x={n(x(krawedzie[i]![0]))} y={yDol} width={n(Math.max(2, (s.szerokosc / 1000) * skala))} height={skrajna ? SCIANA : ZEBRO} />;
      })}
      {wPoprzek.flatMap((p) => punkty(p).map((v) => <circle key={`${p.rola}-${v}`} className={css.pret} cx={n(x(v))} cy={yPretow(p.rola)} r={1.4} />))}
      <path className={css.pretWzdluz} d={glowne.map((p) => pret(p, yPretow(p.rola), p.rola === 'dolny')).join('')} />
      {podpisane.map(({ p, lista, polowa, y, os, srodek }) => (
        <g key={p.rola}>
          <path className={css.odnosnik} d={odcinek([os, y < yPretow(p.rola) ? y + 9 : y - 9], [os, yPretow(p.rola)])} />
          {lista.map((q, i) => <Numer key={`${q.nr}-${q.od}`} p={q} x={srodek - polowa + 9 + i * (SREDNICA_NUMERU + 2)} y={y} />)}
          <text x={n(srodek + polowa)} y={n(y + 4.5)} textAnchor="end">{opisPreta(p)}</text>
        </g>
      ))}
      <Lancuch punkty={osie.map((s) => s.x)} naPx={x} stala={yOsi} podpis={(v) => zapis(v, 2)} />
      {grupy.map((lista, i) => {
        const y = yPierwszego + i * RZAD;
        return lista.map((p, k) => {
          const tekst = `${p.liczba}⌀${liczba(p.srednica, 'wymiar')} co ${liczba(p.rozstaw, 'wymiar')}, l = ${zapis(p.dlugosc / 1000, 2)}\u202fm`;
          const poczatek = Math.min(x(p.od) + 20, szerokosc - szerokoscTekstu(tekst, PISMO) - SREDNICA_NUMERU);
          return (
            <g key={`${p.nr}-${p.od}`}>
              <path className={css.pretWzdluz} d={pret(p, y + (k % 2) * 4, p.rola === 'dolny')} />
              <Numer p={p} x={poczatek} y={y - 12} />
              <text x={n(poczatek + 14)} y={n(y - 7.5)}>{tekst}</text>
            </g>
          );
        });
      })}
    </svg>
  );
}

export function TabelaStaliPlyty({ wykaz }: { wykaz: WykazPlyty }) {
  const spis = spisPlyty(wykaz);

  return (
    <div>
      <h3>Wykaz stali</h3>
      <table className={notka.tabela}>
        <thead><tr><th scope="col">Nr</th><th scope="col" className={notka.doLewej}>Pręty</th><th scope="col">Długość, m</th><th scope="col">Sztuk</th><th scope="col">Razem, m</th><th scope="col">Masa, kg</th></tr></thead>
        <tbody>
          {spis.pozycje.map((p) => (
            <tr key={p.nr}><td>{p.nr}</td><th scope="row" className={notka.doLewej}>{opisPreta(wykaz.pozycje.find((q) => q.nr === p.nr)!)}, {NAZWA[spis.role.get(p.nr)!]}</th><td>{zapis(p.dlugosc / 1000, 2)}</td><td>{zapis(p.liczba, 0)}</td><td>{zapis(p.dlugoscRazem, 1)}</td><td>{zapis(p.masa, 1)}</td></tr>
          ))}
          {wykaz.sumy.length > 1 ? wykaz.sumy.map((s) => <tr key={s.srednica}><td /><th scope="row" className={notka.doLewej} colSpan={3}>Razem ⌀{liczba(s.srednica, 'wymiar')}</th><td>{zapis(s.dlugosc, 1)}</td><td>{zapis(s.masa, 1)}</td></tr>) : null}
          <tr><td /><th scope="row" className={notka.doLewej} colSpan={4}><b>Razem {wykaz.gatunek}</b></th><td><b>{zapis(wykaz.masa, 0)}</b></td></tr>
        </tbody>
      </table>
      <p className={notka.dopisek}>
        Cała płyta, {zapis(wykaz.szerokosc, 2)}{'\u202f'}m w poprzek pasma, licząc w osiach. Wychodzi {zapis(wykaz.naMetrKwadratowy, 1)}{'\u202f'}kg stali na metr kwadratowy. Pręty dłuższe niż 12{'\u202f'}m są podzielone, z zakładem doliczonym do długości.
        {wykaz.uwagi.map((u) => ` ${u}`)}
      </p>
    </div>
  );
}
