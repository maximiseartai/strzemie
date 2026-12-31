/** Wykaz stali: każda pozycja z kształtem, a na kartce także stal, metry i sumy. */
import { punktyKsztaltu, zestawienieStali, type Ksztalt as KsztaltPreta, type SpisStali, type Wykaz } from '@strzemie/silnik';
import { zapis } from '../format.ts';
import { WYS_POZYCJI, WYS_WIERSZA } from './arkusz.ts';
import css from './prety.module.css';
import { Numer, wskazuje, type Wskazywanie } from './Rysunek.tsx';
import { wymagane } from '@strzemie/silnik/krotki';

type Pozycja = Wykaz['pozycje'][number];

export function Tabela({ wykaz, wskazywanie }: { wykaz: Wykaz; wskazywanie: Wskazywanie }) {
  return (
    <table className={css.wykaz} aria-label="Wykaz stali">
      <thead><tr><th scope="col">Nr</th><th scope="col">Kształt</th><th scope="col">Pręty</th><th scope="col">Długość, <span>mm</span></th><th scope="col">Masa, <span>kg</span></th></tr></thead>
      <tbody>
        {wykaz.pozycje.map((p) => (
          <tr key={p.nr} data-wskazana={wskazywanie.nr === p.nr || undefined} {...wskazuje(p.nr, wskazywanie)}>
            <th scope="row">
              <button type="button" aria-label={`Pokaż pozycję ${p.nr} na rysunku`} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) wskazywanie.onWskaz(p.nr); }} onBlur={() => wskazywanie.onWskaz(null)}>
                <ZnakNumeru nr={p.nr} />
              </button>
            </th>
            <td><Ksztalt p={p} /></td>
            <td>{p.liczba}⌀{p.srednica}</td>
            <td>{zapis(p.dlugosc, 0)}</td>
            <td>{zapis(p.masa, 1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const ZnakNumeru = ({ nr }: { nr: number }) => <svg className={css.rysunek} width={20} height={20} aria-hidden><Numer nr={nr} x={10} y={10} /></svg>;

interface PropsKartki {
  wykaz: SpisStali;
  /** Pozycje, które zmieściły się na tej kartce. */
  od: number;
  do: number;
  /** Sumy stoją pod ostatnią pozycją. */
  zSumami: boolean;
}

export function TabelaNaKartce({ wykaz, od, do: dokad, zSumami }: PropsKartki) {
  const { kolumny, wiersze, masa } = zestawienieStali(wykaz);
  const jednaStal = new Set(kolumny.map((k) => k.gatunek)).size === 1;

  return (
    <table className={css.wykazNaKartce} aria-label="Wykaz stali">
      <thead>
        <tr style={{ height: WYS_WIERSZA }}><th rowSpan={2}>Nr</th><th rowSpan={2}>Kształt, mm</th><th rowSpan={2}>⌀, mm</th><th rowSpan={2}>Długość, mm</th><th rowSpan={2}>Liczba</th><th className={css.nadSrednicami} colSpan={kolumny.length}>Długość razem, m</th></tr>
        <tr style={{ height: WYS_WIERSZA }}>{kolumny.map((k) => <th key={`${k.gatunek}/${k.srednica}`} className={css.srednica}>⌀{k.srednica}{jednaStal ? '' : ` ${k.gatunek}`}</th>)}</tr>
      </thead>
      <tbody>
        {wiersze.slice(od, dokad).map(({ pozycja: p, wKolumnach }) => (
          <tr key={p.nr} style={{ height: WYS_POZYCJI }}>
            <td><ZnakNumeru nr={p.nr} /></td><td><Ksztalt p={p} /></td><td>{p.srednica}</td><td>{p.zmienna ? 'śr. ' : ''}{zapis(p.dlugosc, 0)}</td><td>{p.liczba}</td>
            {wKolumnach.map((v, i) => <td key={i}>{v === null ? '' : zapis(v, 2)}</td>)}
          </tr>
        ))}
        {zSumami ? (
          <>
            <WierszSumy nazwa="Długość razem, m" wartosci={kolumny.map((k) => zapis(k.dlugosc, 2))} />
            <WierszSumy nazwa="Masa 1 m, kg" wartosci={kolumny.map((k) => zapis(k.masaMetra, 3))} />
            <WierszSumy nazwa="Masa, kg" wartosci={kolumny.map((k) => zapis(k.masa, 1))} />
            <tr className={css.razem} style={{ height: WYS_WIERSZA }}><td /><td colSpan={4}>Masa stali{jednaStal ? ` ${wymagane(kolumny[0], 'kolumna').gatunek}` : ''}, kg</td><td colSpan={kolumny.length}>{zapis(masa, 1)}</td></tr>
          </>
        ) : null}
      </tbody>
    </table>
  );
}

const WierszSumy = ({ nazwa, wartosci }: { nazwa: string; wartosci: readonly string[] }) => (
  <tr className={css.suma} style={{ height: WYS_WIERSZA }}><td /><td colSpan={4}>{nazwa}</td>{wartosci.map((v, i) => <td key={i}>{v}</td>)}</tr>
);

// ---------------------------------------------------------------- kształt

const SZER = 144;
const WYS = 44;
/** Zagięty koniec pręta podłużnego, px. W skali byłby niewidoczny obok sześciu metrów prostego. */
const HAK = 14;

const n = (v: number): string => String(Math.round(v * 10) / 10);

/** Szkic bez skali, z wymiarami po zewnętrznej krawędzi, tak jak czyta je zbrojarz. */
function Ksztalt({ p }: { p: Pozycja }) {
  const { ksztalt } = p;
  return (
    <svg className={css.rysunek} width={SZER} height={WYS} viewBox={`0 0 ${SZER} ${WYS}`} role="img" aria-label={opisKsztaltu(p)}>
      {ksztalt.haki.poczatek ? <Strzemie k={ksztalt} /> : <Prosty odcinki={ksztalt.odcinki} zmienna={p.zmienna} />}
    </svg>
  );
}

const opisKsztaltu = ({ ksztalt: { odcinki, haki, srednicaOkregu }, zmienna }: Pozycja): string => (zmienna ? `od ${zmienna[0]} do ${zmienna[1]} mm` : `${srednicaOkregu === undefined ? odcinki.join(', ') : `średnica ${srednicaOkregu}`} mm${haki.poczatek ? `, haki ${haki.poczatek.prosty} mm` : ''}`);

function Prosty({ odcinki, zmienna }: { odcinki: readonly number[]; zmienna: Pozycja['zmienna'] | undefined }) {
  // Pierwsze jest ramię, a prosty odcinek stoi za nim. Pręt bez ramion ma tylko jego.
  const [ramieOd, prosty, ramieDo] = odcinki.length === 1 ? [undefined, wymagane(odcinki[0], 'odcinek wykresu'), undefined] : odcinki.length === 2 ? [Math.min(...odcinki), Math.max(...odcinki), undefined] : [odcinki[0], wymagane(odcinki[1], 'odcinek wykresu'), odcinki[2]];
  const [a, b] = [ramieOd ? 36 : 4, SZER - (ramieDo ? 36 : 4)];
  const y = 32;
  return (
    <>
      <path className={css.pret} d={`${ramieOd ? `M${a} ${y - HAK}V${y}` : `M${a} ${y}`}H${b}${ramieDo ? `V${y - HAK}` : ''}`} />
      <text className={css.liczba} x={(a + b) / 2} y={y - 6}>{zmienna ? `${zapis(zmienna[0], 0)} do ${zapis(zmienna[1], 0)}` : zapis(prosty, 0)}</text>
      {ramieOd ? <text className={css.wymiarHaka} x={a - 5} y={y - 3} textAnchor="end">{zapis(ramieOd, 0)}</text> : null}
      {ramieDo ? <text className={css.wymiarHaka} x={b + 5} y={y - 3}>{zapis(ramieDo, 0)}</text> : null}
    </>
  );
}

/** Najkrótszy hak, który widać na szkicu, px. */
const HAK_STRZEMIENIA = 10;

function Strzemie({ k }: { k: KsztaltPreta }) {
  const zasieg = (q: KsztaltPreta) => {
    const punkty = punktyKsztaltu(q, -90);
    const [xs, ys] = [punkty.map((p) => p.x), punkty.map((p) => p.y)];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    return { punkty, x0, x1, y0, y1, skala: Math.min((SZER - 100) / Math.max(x1 - x0, 1), (WYS - 6) / (y1 - y0)) };
  };
  const dluzszy = (hak: KsztaltPreta['haki']['koniec']) => hak && { ...hak, prosty: Math.max(hak.prosty, HAK_STRZEMIENIA / zasieg(k).skala) };
  const { punkty, x0, x1, y1, skala } = zasieg({ ...k, haki: { poczatek: dluzszy(k.haki.poczatek), koniec: dluzszy(k.haki.koniec) } });
  const lewy = 40;
  const px = (p: { x: number; y: number }) => `${n(lewy + (p.x - x0) * skala)} ${n(3 + (y1 - p.y) * skala)}`;
  const prawy = lewy + (x1 - x0) * skala;
  const [wys, szer] = k.srednicaOkregu === undefined ? k.odcinki : [k.srednicaOkregu];
  return (
    <>
      <path className={css.strzemie} d={`M${punkty.map(px).join('L')}`} />
      <text className={css.wymiarHaka} x={lewy - 5} y={WYS / 2 + 4.5} textAnchor="end">{k.srednicaOkregu === undefined ? '' : '⌀'}{zapis(wymagane(wys, 'wysokość strzemienia'), 0)}</text>
      <text className={css.wymiarHaka} x={prawy + 6} y={WYS / 2 - 3}>{szer === undefined ? '' : `× ${zapis(szer, 0)}`}</text>
      <text className={css.wymiarHaka} x={prawy + 6} y={WYS / 2 + 13}>haki {wymagane(k.haki.poczatek, 'hak').prosty}</text>
    </>
  );
}
