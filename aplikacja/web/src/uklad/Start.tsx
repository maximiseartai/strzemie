/** Co chcesz policzyć? Każda karta otwiera gotową konstrukcję, którą od razu można zmieniać, a ostatnia pustą kartkę. */
import type { Uklad } from '@strzemie/uklady';
import { projektStartowy } from '@strzemie/silnik';
import { stropHali } from '@strzemie/strop';
import { nowaBelka, nowaKonstrukcja, nowaPowierzchnia, nowyStrop } from '../api/zapis.ts';
import { plytaKwadratowa, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { belkaStalowaNaStart } from '@strzemie/edycja/belka-stalowa';
import { slupStartowy } from '@strzemie/edycja/slup';
import { dokument } from '../stan/dokument.ts';
import { startowaStopa } from '../stopa/model.ts';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { KIERUNKI_KAMERY, PIERWSZA, rzut } from '../kamera/rzut.ts';
import { jestKratownica, pustyUklad } from '@strzemie/edycja/uklad';
import { rozmiesc } from './rozmieszczenie.ts';
import { odNowa, Z_OBWIEDNIA } from './stan.ts';
import { pokazCalosc } from './widok.ts';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import css from './start.module.css';

type Karta = 'belka' | 'belkaStalowa' | 'slup' | 'stopa' | 'strop' | 'sciana' | 'plyta' | IdZaczatku | 'nic';
const KARTY: readonly { id: Karta; nazwa: string }[] = [
  { id: 'belka', nazwa: 'Belka' }, { id: 'belkaStalowa', nazwa: 'Belka stalowa' }, { id: 'slup', nazwa: 'Słup' }, { id: 'stopa', nazwa: 'Stopa' }, { id: 'strop', nazwa: 'Strop' }, { id: 'sciana', nazwa: 'Ściana' }, { id: 'plyta', nazwa: 'Płyta' },
  ...(['projekt', 'rama', 'pietra', 'kratownica', 'luk', 'rama3d', 'ruszt'] as const).map((id) => ({ id, nazwa: ZACZATKI[id].nazwa })), { id: 'nic', nazwa: 'Narysuj sam' },
];

async function wybierz(id: Karta): Promise<void> {
  if (id === 'belka') {
    // Program zaczyna od belki, więc przy pierwszym uruchomieniu już ona na niego czeka.
    const { tresc, zmieniony, sesja } = dokument();
    if (sesja === 0 && !zmieniony && tresc.nazwa === projektStartowy().nazwa) useWidok.setState({ strona: 'belka' });
    else await nowaBelka();
    return;
  }
  if (id === 'belkaStalowa') return nowaKonstrukcja(belkaStalowaNaStart());

  if (id === 'slup') return nowaKonstrukcja(slupStartowy());
  if (id === 'stopa') return nowaKonstrukcja(startowaStopa());
  if (id === 'strop') return nowyStrop(stropHali());
  if (id === 'sciana') return nowaPowierzchnia(scianaZOknem());
  if (id === 'plyta') return nowaPowierzchnia(plytaKwadratowa());
  if (id === 'nic') {
    await nowaKonstrukcja(pustyUklad());
    odNowa({ narzedzie: 'pret' });
    pokazCalosc(true);
    return;
  }
  await nowaKonstrukcja(zbudujZaczatek(id));
  const { uklad } = useUklad.getState();
  if (uklad) odNowa({ zaczatek: { id, wartosci: ZACZATKI[id].start, uklad }, widok: ZACZATKI[id].zUkosa ? 'start' : 'bok', kolory: jestKratownica(uklad) ? 'N' : 'M', kratownica: jestKratownica(uklad), ...(uklad.obwiednia && Z_OBWIEDNIA) });
  pokazCalosc(true);
}

export default function Start() {
  return (
    <main className={css.start}>
      <h1>Co chcesz policzyć?</h1>
      <div className={css.karty}>
        {KARTY.map(({ id, nazwa }) => <button key={id} type="button" className={css.karta} onClick={() => void wybierz(id)}><Obrazek id={id} /><span>{nazwa}</span></button>)}
      </div>
    </main>
  );
}

const [SZER, WYS] = [160, 100];
const obrazki = new Map<Karta, ReturnType<typeof policzObrazek>>();

/** Obrazek karty powstaje z tej samej konstrukcji, którą karta otworzy. */
function policzObrazek(u: Uklad, zUkosa: boolean) {
  const strona = zUkosa ? KIERUNKI_KAMERY.start : KIERUNKI_KAMERY.bok;
  const E = rzut({ ...PIERWSZA, ...strona, s: 1, srodek: { x: 0, y: 0, z: 0 }, cx: 0, cy: 0 });
  const p = u.wezly.map(E);
  const [x0, x1, y0, y1] = [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))];
  const s = Math.min(124 / Math.max(x1 - x0, 1e-6), 58 / Math.max(y1 - y0, 1e-6), 14);
  const k = { ...PIERWSZA, ...strona, s, srodek: { x: 0, y: 0, z: 0 }, cx: SZER / 2 - (s * (x0 + x1)) / 2, cy: 46 - (s * (y0 + y1)) / 2 };
  const r = rozmiesc({ ...u, obciazenia: [] }, k, false);
  return { kreski: u.prety.map((q) => { const [a, b] = [r.wezly.get(q.od)!, r.wezly.get(q.do)!]; return `M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}`; }).join(''), podpory: zUkosa ? [] : r.podpory };
}
const n = (v: number): number => Math.round(v * 10) / 10;

/** Belka na dwóch podporach, tak jak na pierwszym wykładzie. */
const BELKA: Uklad = {
  ...pustyUklad(), wezly: [
    { id: 'A', x: 0, y: 0, z: 0, podpora: { wiezy: { x: 'zablokowany', y: 'zablokowany', z: 'zablokowany', wokolX: 'wolny', wokolY: 'wolny', wokolZ: 'wolny' } } },
    { id: 'B', x: 6, y: 0, z: 0, podpora: { wiezy: { x: 'wolny', y: 'zablokowany', z: 'zablokowany', wokolX: 'wolny', wokolY: 'wolny', wokolZ: 'wolny' } } },
  ], prety: [{ id: 'AB', od: 'A', do: 'B', przekroj: 'p' }], przekroje: [{ id: 'p', rodzaj: 'sztywnosc', EI: 1 }],
};

const SLUP = slupStartowy();

function Obrazek({ id }: { id: Karta }) {
  if (id === 'nic') {
    return (
      <svg viewBox={`0 0 ${SZER} ${WYS}`} aria-hidden>
        <path className={css.kreska} d="M30 78 66 30" /><path className={css.duch} d="M66 30 124 46" />
        {[[30, 78], [66, 30], [124, 46]].map(([x, y]) => <circle key={x} className={css.wezel} cx={x} cy={y} r={4} />)}
      </svg>
    );
  }
  if (id === 'belkaStalowa') {
    return (
      <svg viewBox={`0 0 ${SZER} ${WYS}`} aria-hidden>
        <path className={css.podpora} d="M60 74 136 52V57L60 79M124 55.5V35" />
        <path className={css.kreska} d="M24 40H60V45H45V74H60V79H24V74H39V45H24ZM24 40Q82 42 100 18H136Q118 42 60 40M60 45Q118 47 136 23V18" />
      </svg>
    );
  }

  if (id === 'stopa') {
    return (
      <svg viewBox={`0 0 ${SZER} ${WYS}`} aria-hidden>
        <path className={css.kreska} d="M71 12V42H34V60H126V42H89V12" />
        <path className={css.duch} fill="none" d="M34 67V76L126 88V67" />
      </svg>
    );
  }
  if (id === 'strop') return <ObrazekStropu />;
  // Siła opływa okno w drodze do podpór, a płyta ugina się między ścianami: to samo, co pokaże ekran.
  if (id === 'sciana') {
    return (
      <svg viewBox={`0 0 ${SZER} ${WYS}`} aria-hidden>
        <path className={css.nitka} d="M50 16C50 34 32 40 31 74M66 16C66 34 38 36 36 74M94 16C94 34 122 36 124 74M110 16C110 34 128 40 129 74" />
        <path className={css.kreska} d="M24 16H136V74H24ZM64 36H96V56H64Z" />
        <path className={css.podpora} d="M33 76 27 85H39ZM24 88H42M127 76 121 85H133ZM118 88H136" />
      </svg>
    );
  }
  if (id === 'plyta') {
    return (
      <svg viewBox={`0 0 ${SZER} ${WYS}`} aria-hidden>
        <path className={css.podpora} d="M18 54V70M94 78V94M142 40V56" />
        <path className={css.nitka} d="M43 44Q84 66 119 66M68 34Q100 58 130 53M44 61Q74 54 92 24M69 69Q102 62 117 32" />
        <path className={css.kreska} d="M18 50 66 16 142 36 94 74Z" />
      </svg>
    );
  }
  let o = obrazki.get(id);
  if (!o) obrazki.set(id, (o = id === 'belka' || id === 'slup' ? policzObrazek(id === 'slup' ? SLUP : BELKA, false) : policzObrazek(zbudujZaczatek(id), ZACZATKI[id].zUkosa ?? false)));
  return (
    <svg viewBox={`0 0 ${SZER} ${WYS}`} aria-hidden>
      <path className={css.kreska} d={o.kreski} />
      {o.podpory.map((p) => <g key={p.wezel} className={css.podpora} transform={p.transform.replace('scale(1.35)', 'scale(0.8)')}><path d={p.znak.podloze + p.znak.kreski} /><path className={css.bryly} d={p.znak.bryly} /></g>)}
    </svg>
  );
}

/** Płyta na żebrach, żebra na podciągu, podciąg na słupach: strop z tej karty, narysowany z ukosa. */
function ObrazekStropu() {
  const P = (x: number, y: number, z: number) => `${n(24 + 9.2 * x + 4.4 * z)} ${n(72 - 9 * y - 2.6 * z)}`;
  const linia = (a: string, b: string) => `M${a}L${b}`;
  const plyta = [P(0, 4, 0), P(10, 4, 0), P(10, 4, 6), P(0, 4, 6)];
  return (
    <svg viewBox={`0 0 ${SZER} ${WYS}`} aria-hidden>
      <path className={css.podpora} d={[2, 4, 6, 8].map((x) => linia(P(x, 3.6, 0), P(x, 3.6, 6))).join('')} />
      <path className={css.kreska} d={linia(P(0, 3, 3), P(10, 3, 3)) + [0.2, 5, 9.8].map((x) => linia(P(x, 3, 3), P(x, -1.6, 3))).join('')} />
      <path className={css.kreska} d={`M${plyta.join('L')}z`} />
    </svg>
  );
}
