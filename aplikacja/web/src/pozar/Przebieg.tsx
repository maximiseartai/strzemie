/** Suwak minut i wykres pod nim na tej samej osi: nośność spada, obciążenie stoi, a przecięcie to czas, na który belki wystarcza. */
import { useId, useMemo } from 'react';
import { CZAS_MAX, KROK_KLATKI, type AnalizaPozarowa, type UstawieniaPozaru } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { zapasSlowami } from '../powloka/werdykt.ts';
import suwakCss from '../scena/odtwarzacz.module.css';
import { PISMO } from '../ui/etykiety.ts';
import { ladnyZakres, podzialki } from '../wykresy/skala.ts';
import { nazwaKlasy, okolo, poMinucie } from './slowa.ts';
import { nosnoscWChwili, useSuwak } from './stan.ts';
import css from './pozar.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props {
  pozar: AnalizaPozarowa;
  wymagana: UstawieniaPozaru['wymagana'];
  minuta: number;
  szerokosc: number;
}

const LEWY = 40;
const PRAWY = 12;
const GORA = 20;
const DOL = 24;
const WYSOKOSC = 152;
/** Połowa gałki suwaka, px. O tyle suwak wystaje poza oś, żeby środek gałki stał dokładnie nad swoją minutą. */
const GALKA = 8;
/** Powyżej tylu razy większej nośności różnica nic już nie mówi, a spłaszczyłaby miejsce przecięcia. */
const NAJWYZEJ = 4;
/** Miejsce na najdłuższy podpis przecięcia i na nazwę linii, px. */
const PODPIS = 100;
const NAZWA = 64;

export function Przebieg({ pozar, wymagana, minuta, szerokosc }: Props) {
  const id = useId();
  const koniec = pozar.czas < CZAS_MAX ? pozar.czas : null;
  // Chwila wyczerpania leży między zapisanymi minutami, więc ma na krzywej własny punkt.
  const chwile = useMemo(() => [...pozar.pole.czasy, ...(koniec === null ? [] : [koniec])].sort((a, b) => a - b).map((t) => ({ t, m: nosnoscWChwili(pozar, t) })), [pozar, koniec]);
  const poczatek = wymagane(chwile[0], 'chwila').m;
  const teraz = nosnoscWChwili(pozar, minuta);
  const zdanie = Number.isFinite(teraz) ? zapasSlowami(teraz) : 'belka nie jest obciążona';
  const w = szerokosc - LEWY - PRAWY;
  const h = WYSOKOSC - GORA - DOL;
  const zakres = ladnyZakres(0, Math.min(Math.max(poczatek, 1.2), NAJWYZEJ), 3);
  const px = (min: number) => LEWY + (min / CZAS_MAX) * w;
  const py = (m: number) => GORA + h - (m / zakres.max) * h;
  const godziny = w < 240 ? [0, 120, 240] : [0, 60, 120, 180, 240];
  const krzywa = chwile.map(({ t, m }) => `${zKropka(px(t))},${zKropka(py(Math.min(m, 2 * NAJWYZEJ)))}`).join(' ');
  // Krzywa opada, więc nad przecięciem po prawej jest wolne miejsce. Pod koniec osi zostaje tylko lewa strona, pod linią.
  const naPrawo = koniec !== null && px(koniec) < szerokosc - PODPIS;
  // Nazwy stoją tam, gdzie krzywej nie ma: nad jej niskim końcem albo pod płaskim początkiem, a obciążenie pod swoją linią, zanim krzywa ją przetnie.
  const wczesnie = koniec !== null && px(koniec) < LEWY + NAZWA + 8;
  const ciasno = koniec !== null && !naPrawo && px(koniec) < LEWY + NAZWA + PODPIS;
  const przyKoncu = Math.max(...chwile.filter(({ t }) => px(t) > LEWY + w - NAZWA).map(({ m }) => m));
  const naKoncu = koniec !== null && py(przyKoncu) - py(1) > (wczesnie ? 2 : 1) * PISMO + 6;
  return (
    <div className={css.przebieg}>
      <p data-zle={teraz < 1 || undefined}>{poMinucie(minuta)}: {zdanie}</p>
      <div className={suwakCss.suwak} style={{ marginLeft: LEWY - GALKA, marginRight: PRAWY - GALKA }}>
        <input
          type="range" min={0} max={CZAS_MAX} step={1} value={minuta} aria-label="Minuta pożaru" aria-valuetext={`${poMinucie(minuta)}: ${zdanie}`}
          onChange={(e) => useSuwak.setState({ minuta: Number(e.target.value) })}
          onKeyDown={(e) => {
            // Strzałka idzie o tyle, co ile minut liczy silnik. Pojedyncza minuta jest dla wskaźnika.
            const kierunek = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
            if (!kierunek) return;
            e.preventDefault();
            const nowa = (kierunek > 0 ? Math.floor(minuta / KROK_KLATKI) + 1 : Math.ceil(minuta / KROK_KLATKI) - 1) * KROK_KLATKI;
            useSuwak.setState({ minuta: Math.min(Math.max(nowa, 0), CZAS_MAX) });
          }}
        />
      </div>
      {Number.isFinite(poczatek) ? (
        <svg width={szerokosc} height={WYSOKOSC} role="img" aria-label={`Nośność w czasie pożaru. Wystarcza na ${okolo(pozar.czas)}.`} className={css.wykres}>
          <defs><clipPath id={id}><rect x={LEWY} y={GORA - 1} width={w} height={h + 1} /></clipPath></defs>
          {podzialki(zakres).map((v) => (
            <g key={v}>
              <line className={v === 0 ? css.zero : css.siatka} x1={LEWY} x2={LEWY + w} y1={py(v)} y2={py(v)} />
              <text x={LEWY - 8} y={py(v) + PISMO / 3} textAnchor="end">{zJednostka(v * 100, 'procent')}</text>
            </g>
          ))}
          {godziny.map((t) => <text key={t} x={px(t)} y={WYSOKOSC - 6} textAnchor={t === CZAS_MAX ? 'end' : 'middle'}>{t}{t === CZAS_MAX ? '\u202fmin' : ''}</text>)}
          {wymagana === null ? null : (
            <>
              <line className={css.wymagane} x1={px(wymagana)} x2={px(wymagana)} y1={GORA - 4} y2={py(0)} />
              <text x={px(wymagana)} y={GORA - 8} textAnchor={wymagana === CZAS_MAX ? 'end' : 'middle'}>{nazwaKlasy(wymagana)}</text>
            </>
          )}
          <line className={css.obciazenie} x1={LEWY} x2={LEWY + w} y1={py(1)} y2={py(1)} />
          <text x={wczesnie ? LEWY + w : LEWY + 4} y={py(1) + (ciasno ? -5 : PISMO + 2)} textAnchor={wczesnie ? 'end' : 'start'}>obciążenie</text>
          {naKoncu ? <text x={LEWY + w} y={py(przyKoncu) - 5} textAnchor="end">nośność</text> : <text x={LEWY + 4} y={py(Math.min(poczatek, zakres.max)) + PISMO + 4}>nośność</text>}
          <g clipPath={`url(#${id})`}><polyline className={css.nosnosc} points={krzywa} /></g>
          <line className={css.teraz} x1={px(minuta)} x2={px(minuta)} y1={GORA} y2={py(0)} />
          {koniec === null ? null : (
            <>
              <circle className={css.przeciecie} cx={px(koniec)} cy={py(1)} r={4} />
              <text className={css.wartosc} x={px(koniec) + (naPrawo ? 8 : -8)} y={py(1) + (naPrawo ? -8 : PISMO + 4)} textAnchor={naPrawo ? 'start' : 'end'}>{okolo(koniec)}</text>
            </>
          )}
        </svg>
      ) : null}
    </div>
  );
}
