/** Przekrój ze Strzemienia pod siłami z innego programu: tamten liczy siły, a ten beton i pręty. */
import { zbudujModel } from '../model.ts';
import { oparcieWModelu } from '../oparcie.ts';
import type { Projekt } from '../schemat.ts';
import { krzywaNosnosci } from '../sgn/bryla.ts';
import { nosnoscScinania } from '../sgn/scinanie.ts';
import { materialyGraniczne, przekrojUkosny } from '../sgn/ukosnie.ts';
import { wysokoscUzyteczna } from '../sgn/wspolne.ts';
import { nosnoscZginania } from '../sgn/zginanie.ts';
import type { CudzeSily } from '../import/tabela.ts';

export interface WynikSil {
  /** Największy stosunek siły do nośności i miejsce, w którym wypada, m. */
  wytezenie: number;
  x: number;
  rodzaj: 'zginanie' | 'scinanie';
}

/** null = w tabeli nie ma żadnej siły, którą da się sprawdzić. */
export function sprawdzSily(projekt: Projekt, sily: CudzeSily): WynikSil | null {
  const model = zbudujModel(projekt);
  if (model.przestrzen) return null;
  const { podpory, dlugosc } = projekt.belka;
  let naj: WynikSil | null = null;
  const dodaj = (wytezenie: number, x: number, rodzaj: WynikSil['rodzaj']) => { if (!naj || wytezenie > naj.wytezenie) naj = { wytezenie, x, rodzaj }; };
  sily.x.forEach((x, i) => {
    if (x > dlugosc) return;
    const sekcja = model.sekcje.find((s) => s.odX <= x && x <= s.doX) ?? model.sekcje.at(-1)!;
    const N = sily.N[i]!;
    /** Nośność po obu stronach. Siła podłużna zmienia ją tak samo jak w słupie. */
    const krzywa = Math.abs(N) > 0.05 ? krzywaNosnosci(przekrojUkosny(model, sekcja), materialyGraniczne(model), N, true) : null;
    for (const M of [sily.Mmax[i]!, sily.Mmin[i]!]) {
      if (!Number.isFinite(M) || M === 0) continue;
      const strona = M > 0 ? 'dol' : 'gora';
      const MRd = Math.abs(N) <= 0.05 ? nosnoscZginania(model, sekcja, strona).MRd : krzywa ? Math.max(0, ...krzywa.punkty.map(([m]) => (M > 0 ? m : -m))) : 0;
      dodaj(Math.abs(M) / MRd, x, 'zginanie');
    }
    const V = Math.abs(sily.V[i]!);
    if (!(V > 0)) return;
    const M = Math.abs(sily.Mmin[i]!) > Math.abs(sily.Mmax[i]!) ? sily.Mmin[i]! : sily.Mmax[i]!;
    const d = wysokoscUzyteczna(model, sekcja, M < 0 ? 'gora' : 'dol') / 1000;
    const nosnosc = nosnoscScinania(model, sekcja, { VEd: V, MEd: Number.isFinite(M) ? M : 0, TEd: 0, ...(N !== 0 && { N: { min: N, max: N } }) });
    // Bliżej niż d od lica część obciążenia idzie prosto w podporę, więc tam wystarcza nośność ściskanego betonu, 6.2.1(8).
    const przyPodporze = podpory.some((p) => Math.abs(x - p.x) < oparcieWModelu(model, p).odOsiDoLica_m + d);
    dodaj(V / (przyPodporze ? Math.max(nosnosc.VRdmax, nosnosc.VRd) : nosnosc.VRd), x, 'scinanie');
  });
  return naj;
}
