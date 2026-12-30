/** Wykaz stali: każda pozycja z kształtem, a na kartce także stal, metry i sumy. */
import { punktyKsztaltu, type Ksztalt as KsztaltPreta, type Wykaz } from '@strzemie/silnik';
import { zapis } from '../format.ts';
import { WYS_POZYCJI, WYS_WIERSZA } from './arkusz.ts';
import css from './prety.module.css';
import { Numer, wskazuje, type Wskazywanie } from './Rysunek.tsx';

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
  wykaz: Wykaz;
  /** Pozycje, które zmieściły się na tej kartce. */
  od: number;
  do: number;
  /** Sumy stoją pod ostatnią pozycją. */
  zSumami: boolean;
}

export function TabelaNaKartce({ wykaz, od, do: dokad, zSumami }: PropsKartki) {
  return (
    <table className={css.wykazNaKartce}>
      <thead>
        <tr style={{ height: WYS_WIERSZA }}>
          <th>Nr</th><th>Kształt, mm</th><th>⌀, mm</th><th>Stal</th><th>Długość, mm</th><th>Liczba</th><th>Razem, m</th><th>Masa, kg</th>
        </tr>
      </thead>
      <tbody>
        {wykaz.pozycje.slice(od, dokad).map((p) => (
          <tr key={p.nr} style={{ height: WYS_POZYCJI }}>
            <td><ZnakNumeru nr={p.nr} /></td><td><Ksztalt p={p} /></td><td>{p.srednica}</td><td>{p.gatunek}</td>
            <td>{zapis(p.dlugosc, 0)}</td><td>{p.liczba}</td><td>{zapis(p.dlugoscRazem, 2)}</td><td>{zapis(p.masa, 1)}</td>
          </tr>
        ))}
        {zSumami ? wykaz.sumy.map((s) => (
          <tr key={`${s.gatunek}/${s.srednica}`} className={css.suma} style={{ height: WYS_WIERSZA }}>
            <td /><td>Razem</td><td>{s.srednica}</td><td>{s.gatunek}</td><td /><td /><td>{zapis(s.dlugosc, 2)}</td><td>{zapis(s.masa, 1)}</td>
          </tr>
        )) : null}
        {zSumami ? <tr className={css.razem} style={{ height: WYS_WIERSZA }}><td /><td colSpan={6}>Masa stali</td><td>{zapis(wykaz.masa, 1)}</td></tr> : null}
      </tbody>
    </table>
  );
}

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
    <svg className={css.rysunek} width={SZER} height={WYS} viewBox={`0 0 ${SZER} ${WYS}`} role="img" aria-label={opisKsztaltu(ksztalt)}>
      {ksztalt.haki.poczatek ? <Strzemie k={ksztalt} /> : <Prosty odcinki={ksztalt.odcinki} />}
    </svg>
  );
}

const opisKsztaltu = ({ odcinki, haki }: KsztaltPreta): string => `${odcinki.join(', ')} mm${haki.poczatek ? `, haki ${haki.poczatek.prosty} mm` : ''}`;

function Prosty({ odcinki }: { odcinki: readonly number[] }) {
  // Pierwsze jest ramię, a prosty odcinek stoi za nim. Pręt bez ramion ma tylko jego.
  const [ramieOd, prosty, ramieDo] = odcinki.length === 1 ? [undefined, odcinki[0]!, undefined] : [odcinki[0], odcinki[1]!, odcinki[2]];
  const [a, b] = [ramieOd ? 36 : 4, SZER - (ramieDo ? 36 : 4)];
  const y = 32;
  return (
    <>
      <path className={css.pret} d={`${ramieOd ? `M${a} ${y - HAK}V${y}` : `M${a} ${y}`}H${b}${ramieDo ? `V${y - HAK}` : ''}`} />
      <text className={css.liczba} x={(a + b) / 2} y={y - 6}>{zapis(prosty, 0)}</text>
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
  const [wys, szer] = k.odcinki;
  return (
    <>
      <path className={css.strzemie} d={`M${punkty.map(px).join('L')}`} />
      <text className={css.wymiarHaka} x={lewy - 5} y={WYS / 2 + 4.5} textAnchor="end">{zapis(wys!, 0)}</text>
      <text className={css.wymiarHaka} x={prawy + 6} y={WYS / 2 - 3}>{szer === undefined ? '' : `× ${zapis(szer, 0)}`}</text>
      <text className={css.wymiarHaka} x={prawy + 6} y={WYS / 2 + 13}>haki {k.haki.poczatek!.prosty}</text>
    </>
  );
}
