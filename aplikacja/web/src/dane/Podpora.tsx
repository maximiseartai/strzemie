/** Podpora: wybór rodzaju po znaku z wykładów, rysunek ruchów, które zabiera, i reakcje, które za nie oddaje. */
import {
  niosace, rodzajPodpory, RODZAJE_PODPOR, trzyma, type IdRodzajuPodpory, type Podpora, type RodzajPodpory, type Wiez,
} from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { stronaPodpory, znakPodpory } from '../schemat/symbole.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useUklad } from '../stan/uklad.ts';
import { Dymek, Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakPodpor, ZnakSlupa } from '../ui/znaki.tsx';
import { reakcjePodpor, skrajne, SKLADOWE_PODPORY } from '../wykresy/reakcje.ts';
import { zmienPodpore, zmienRaz } from './edycja.ts';
import { BELKA, Figura, PLOTNO, Sily, Wolne, type Ruch } from './ruchy.tsx';
import { WyborZRysunku } from './WyborZRysunku.tsx';
import css from './podpora.module.css';
import { klucze } from '@strzemie/silnik/krotki';

const RODZAJE = klucze(RODZAJE_PODPOR);
/** Podpory z pierwszego wykładu. Pozostałe stoją pod przyciskiem. */
const NAJCZESTSZE = 3;
const PODPIS: Record<IdRodzajuPodpory, string> = {
  przegubowaNieprzesuwna: 'Przegubowa nieprzesuwna', przegubowaPrzesuwna: 'Przegubowa przesuwna', utwierdzenie: 'Utwierdzenie', utwierdzeniePrzesuwneWzdluz: 'Teleskop',
  utwierdzeniePrzesuwneWPoprzek: 'Łyżwa', sprezysta: 'Sprężysta', utwierdzenieSprezyste: 'Utwierdzenie sprężyste',
};
const RUCHY = ['pion', 'wzdluz', 'obrot'] as const satisfies readonly Ruch[];

/** Znak podpory na końcu belki albo w jej środku, zależnie od tego, gdzie ona stoi. Taki sam jest na schemacie. */
function Znak({ wiezy, strona }: { wiezy: Podpora['wiezy']; strona: -1 | 0 | 1 }) {
  const [yGora, yDol] = [8, 18];
  const x = strona === 0 ? 28 : strona < 0 ? 17 : 39;
  const z = znakPodpory({ wiezy }, { x, yGora, yDol, strona, skala: 1.1 });
  const [od, doo] = strona === 0 ? [2, 54] : strona < 0 ? [x, 54] : [2, x];
  return (
    <svg className={css.znak} viewBox="0 0 56 40" aria-hidden>
      <rect className={css.belka} x={od} y={yGora} width={doo - od} height={yDol - yGora} />
      <path className={css.podloze} d={z.podloze} />
      <path d={z.kreski + z.naBelce} />
      <path className={css.bryly} d={z.bryly} />
    </svg>
  );
}

export function WyborPodpory({ s }: { s: Podpora }) {
  const L = useProjekt((st) => st.projekt.belka.dlugosc);
  const strona = stronaPodpory(s.x, L);
  return (
    <WyborZRysunku
      nazwa="Rodzaj podpory" wartosc={rodzajPodpory(s)} odRazu={NAJCZESTSZE} znakReszty={ZnakPodpor} reszta="Rzadsze podpory"
      opcje={RODZAJE.map((k) => {
        const r: RodzajPodpory = RODZAJE_PODPOR[k];
        return { wartosc: k, nazwa: r.inaczej ? `${r.nazwa}, ${r.inaczej}` : r.nazwa, podpis: PODPIS[k], rysunek: <Znak wiezy={r.wiezy} strona={strona} /> };
      })}
      onZmiana={(k) => zmienRaz(zmienPodpore(s.id, { wiezy: RODZAJE_PODPOR[k].wiezy }))}
    />
  );
}

const jakTrzyma = (w: Wiez): string => (w === 'zablokowany' ? 'trzyma' : w === 'wolny' ? 'puszcza' : 'trzyma sprężyście');

/** Trzy ruchy belki na tej podporze. Zabrany jest siłą, a ten, który został, belka pokazuje. */
export function RuchyPodpory({ s }: { s: Podpora }) {
  const L = useProjekt((st) => st.projekt.belka.dlugosc);
  const strona = stronaPodpory(s.x, L);
  const k = strona || -1;
  const x = strona === 0 ? PLOTNO.szer / 2 - 8 : strona < 0 ? 98 : PLOTNO.szer - 98;
  const z = znakPodpory(s, { x, ...BELKA, strona, skala: 1.7 });
  const [od, doo] = strona === 0 ? [16, PLOTNO.szer - 8] : strona < 0 ? [x, PLOTNO.szer - 8] : [8, x];
  const wolne = RUCHY.filter((r) => !trzyma(s.wiezy[r]));
  const rodzaj = rodzajPodpory(s);
  return (
    <Figura
      klucz={`${rodzaj ?? JSON.stringify(s.wiezy)}:${strona}`} x={x} k={k} ruchy={wolne}
      opis={rodzaj ? RODZAJE_PODPOR[rodzaj].opis : `W pionie ${jakTrzyma(s.wiezy.pion)}, wzdłuż ${jakTrzyma(s.wiezy.wzdluz)}, obrót ${jakTrzyma(s.wiezy.obrot)}.`}
      belka={<><rect className={css.belka} x={od} y={BELKA.yGora} width={doo - od} height={BELKA.yDol - BELKA.yGora} /><path className={css.kreski} d={z.naBelce} /></>}
    >
      <path className={css.podloze} d={z.podloze} />
      <path className={css.kreski} d={z.kreski} />
      <path className={css.bryly} d={z.bryly} />
      <Sily x={x} k={k} sily={RUCHY.filter((r) => trzyma(s.wiezy[r]))} podBelka={strona === 0} />
      <Wolne x={x} k={k} ruchy={wolne} />
    </Figura>
  );
}

/** Belka leży na słupie, więc jej reakcja jest jego siłą. W ryglu ramy otwiera się słup, który tam stoi. */
export function SlupPodPodpora({ s }: { s: Podpora }) {
  const wynik = useAnaliza();
  const zRamy = useUklad((st) => (st.pret ? (st.pret.slupy.get(s.id) ?? { dol: false, gora: false }) : null));
  const reakcje = wynik.ok ? wynik.analiza.obwiednieReakcji.sgn.find((r) => r.idPodpory === s.id) : undefined;
  if (!reakcje || !trzyma(s.wiezy.pion) || (zRamy && !zRamy.dol && !zRamy.gora) || (!zRamy && reakcje.Rmax < 1)) return null;
  return <Przyciski><Przycisk znak={ZnakSlupa} onClick={() => void import('../slup/z-belki.ts').then((m) => m.otworzSlupPodpory(s, reakcje))}>{zRamy ? 'Otwórz słup' : 'Policz słup pod belką'}</Przycisk></Przyciski>;
}

/** Siły do zaprojektowania podpory, w obu skrajnych układach obciążeń. Litery są te same co na rysunku. */
export function ReakcjePodpory({ s }: { s: Podpora }) {
  const wynik = useAnaliza();
  const projekt = useProjekt((st) => st.projekt);
  const r = wynik.ok ? reakcjePodpor(projekt, wynik.analiza, 'sgn').find((q) => q.podpora.id === s.id) : undefined;
  if (!r) return null;
  const skladowe = SKLADOWE_PODPORY.filter(({ klucz }) => (klucz === 'R' ? niosace([s]).length > 0 : klucz === 'M' ? trzyma(s.wiezy.obrot) : trzyma(s.wiezy.wzdluz) && r.zakres.wzdluz));
  return (
    <dl className={css.wartosci}>
      {skladowe.map((q) => {
        const [min, max] = skrajne(r.zakres, q);
        return (
          <div key={q.klucz}>
            <Dymek tresc="Obliczeniowa, najmniejsza i największa ze wszystkich układów obciążeń."><dt>{q.klucz === 'M' ? 'Moment' : 'Reakcja'} <b>{q.litera}</b></dt></Dymek>
            <dd>{liczba(min, q.format) === liczba(max, q.format) ? '' : `${liczba(min, q.format)} do `}{zJednostka(max, q.format)}</dd>
          </div>
        );
      })}
    </dl>
  );
}
