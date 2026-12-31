/** Cała konstrukcja z pliku, z zaznaczonym ciągiem prętów. Kliknięcie w pręt wybiera jego ciąg. */
import { useMemo } from 'react';
import type { CiagPretow, ModelStr } from '@strzemie/silnik';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { znakPodpory } from '../schemat/symbole.ts';
import css from './roznica.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

const BRZEG = 40;
/** W ramie przestrzennej oś w głąb biegnie w górę w prawo, jak na szkicu. */
const [GLAB_X, GLAB_Y] = [0.45, 0.28];

export function Konstrukcja({ model, ciagi, wybrany, onWybierz }: { model: ModelStr; ciagi: readonly CiagPretow[]; wybrany: number; onWybierz: (nr: number) => void }) {
  const [ramka, szerokosc] = useSzerokosc(900);
  const rysunek = useMemo(() => {
    const rzut = new Map(model.wezly.map((w) => [w.nr, { x: w.x + GLAB_X * w.y, y: -(w.z + GLAB_Y * w.y) }]));
    const punkty = [...rzut.values()];
    const [x0, x1, y0, y1] = [Math.min(...punkty.map((p) => p.x)), Math.max(...punkty.map((p) => p.x)), Math.min(...punkty.map((p) => p.y)), Math.max(...punkty.map((p) => p.y))];
    const w = Math.max(szerokosc - 2 * BRZEG, 50);
    const skala = Math.min(w / Math.max(x1 - x0, 1e-6), 520 / Math.max(y1 - y0, 1e-6));
    const px = (nr: number) => { const p = rzut.get(nr); return p ? { x: BRZEG + (p.x - x0) * skala + (w - (x1 - x0) * skala) / 2, y: BRZEG + (p.y - y0) * skala } : null; };
    const odcinek = (a: number, b: number) => { const [p, q] = [px(a), px(b)]; return p && q ? `M${zKropka(p.x)} ${zKropka(p.y)}L${zKropka(q.x)} ${zKropka(q.y)}` : ''; };
    return {
      wysokosc: Math.max(160, (y1 - y0) * skala + 2 * BRZEG), px, wszystkie: model.prety.map((p) => odcinek(p.poczatek, p.koniec)).join(''),
      ciagi: ciagi.map((c) => odcinek(wymagane(c.wezly[0], 'początek ciągu').nr, wymagane(c.wezly.at(-1), 'koniec ciągu').nr)),
    };
  }, [model, ciagi, szerokosc]);
  // W siatce z tysiącami prętów każdy z nich byłby osobnym celem na kilka pikseli.
  const klikalne = ciagi.length <= 60;
  return (
    <div className={css.srodek}>
      <div ref={ramka} className={css.konstrukcja}>
        <svg width={szerokosc} height={rysunek.wysokosc} role="img" aria-label={`Konstrukcja z pliku, zaznaczony ciąg prętów ${wymagane(ciagi[wybrany], 'wybrany ciąg').prety.map((p) => p.nr).slice(0, 8).join(', ')}`}>
          <path className={css.prety} d={rysunek.wszystkie} />
          {model.podpory.length <= 40 ? model.podpory.flatMap((p) => p.wezly.map((w) => {
            const q = rysunek.px(w);
            if (!q) return null;
            const wolne = new Set(p.wolne);
            const z = znakPodpory({ wiezy: {
              pion: p.sprezyste.UZ ? { sztywnosc: p.sprezyste.UZ } : wolne.has('UZ') ? 'wolny' : 'zablokowany', wzdluz: wolne.has('UX') ? 'wolny' : 'zablokowany', obrot: wolne.has('RY') ? 'wolny' : 'zablokowany',
            } }, { x: q.x, yGora: q.y, yDol: q.y, strona: 0 });
            return <g key={w}><path className={css.podloze} d={z.podloze} /><path className={css.kreski} d={z.kreski} /><path className={css.bryly} d={z.bryly} /></g>;
          })) : null}
          <path className={css.ciag} d={rysunek.ciagi[wybrany]} />
          {klikalne ? rysunek.ciagi.map((d, i) => <path key={i} className={css.cel} d={d} onClick={() => onWybierz(i)} />) : null}
        </svg>
      </div>
    </div>
  );
}
