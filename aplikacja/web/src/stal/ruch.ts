import type { PrzekrojBelki } from './ksztalt.ts';

type Ruchoma = Exclude<keyof PrzekrojBelki, 'x'>;

type Predkosci = Record<Ruchoma, number>;

interface Sprezyna {
  naSekunde: number;
  tlumienie: number;
}

export type Tryb = 'swobodnie' | 'wReku' | 'ucieka';

const W_REKU: Sprezyna = { naSekunde: 70, tlumienie: 1 };

const W_DOL: Sprezyna = { naSekunde: 16, tlumienie: 1 };

const W_BOK: Sprezyna = { naSekunde: 13, tlumienie: 0.3 };

const UCIECZKA = { naPoczatku: 1.2, tlumienie: 0.6, rozpedzaSie: 1.9 } as const;

const W_PIONIE = ['wDol', 'naprezenieDoFy'] as const satisfies readonly Ruchoma[];

const NA_BOKI = ['wBok', 'obrot'] as const satisfies readonly Ruchoma[];

const PODKROK_S = 1 / 240;

const NAJDLUZSZA_KLATKA_S = 0.05;

const SPOKOJ = 1e-4;

const BEZ_RUCHU: Predkosci = { wDol: 0, wBok: 0, obrot: 0, naprezenieDoFy: 0 };

export class RuchBelki {
  przekroje: readonly PrzekrojBelki[];

  private cel: readonly PrzekrojBelki[];

  private predkosci: Predkosci[];

  private tryb: Tryb = 'swobodnie';

  private odPoczatkuUcieczki = 0;

  constructor(start: readonly PrzekrojBelki[]) {
    this.przekroje = start;
    this.cel = start;
    this.predkosci = start.map(() => ({ ...BEZ_RUCHU }));
  }

  prowadz(cel: readonly PrzekrojBelki[], tryb: Tryb): void {
    if (tryb === 'ucieka' && this.tryb !== 'ucieka') this.odPoczatkuUcieczki = 0;
    this.tryb = tryb;
    this.cel = cel;

    if (cel.length === this.przekroje.length) this.przekroje = this.przekroje.map((p, i) => ({ ...p, x: cel[i]!.x }));
    else this.stan(cel);
  }

  stan(przekroje: readonly PrzekrojBelki[]): void {
    this.przekroje = przekroje;
    this.predkosci = przekroje.map(() => ({ ...BEZ_RUCHU }));
  }

  krok(sekund: number): boolean {
    const czas = Math.min(sekund, NAJDLUZSZA_KLATKA_S);
    const ile = Math.max(1, Math.ceil(czas / PODKROK_S));
    const teraz = this.przekroje.map((p) => ({ ...p }));

    for (let i = 0; i < ile; i++) this.podkrok(teraz, czas / ile);
    const stoi = teraz.every((p, i) => [...W_PIONIE, ...NA_BOKI].every((k) => Math.abs(p[k] - this.cel[i]![k]) < SPOKOJ && Math.abs(this.predkosci[i]![k]) < SPOKOJ * W_BOK.naSekunde));

    if (stoi) this.stan(this.cel);
    else this.przekroje = teraz;

    return !stoi;
  }

  private naBoki(): Sprezyna {
    if (this.tryb !== 'ucieka') return this.tryb === 'wReku' ? W_REKU : W_BOK;
    const rozped = Math.min(this.odPoczatkuUcieczki / UCIECZKA.rozpedzaSie, 1) ** 2;

    return { naSekunde: UCIECZKA.naPoczatku + (W_BOK.naSekunde - UCIECZKA.naPoczatku) * rozped, tlumienie: UCIECZKA.tlumienie };
  }

  private podkrok(teraz: PrzekrojBelki[], dt: number): void {
    this.odPoczatkuUcieczki += dt;
    const sprezyny = [[W_PIONIE, this.tryb === 'wReku' ? W_REKU : W_DOL], [NA_BOKI, this.naBoki()]] as const;

    teraz.forEach((p, i) => {
      const [v, cel] = [this.predkosci[i]!, this.cel[i]!];

      for (const [ruchome, { naSekunde: w, tlumienie }] of sprezyny) {
        for (const k of ruchome) {
          v[k] += (w * w * (cel[k] - p[k]) - 2 * tlumienie * w * v[k]) * dt;
          p[k] += v[k] * dt;
        }
      }
    });
  }
}
