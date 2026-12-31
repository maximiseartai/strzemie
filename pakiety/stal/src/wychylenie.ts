import type { BelkaStalowa, WynikZwichrzenia } from './belka.ts';
import type { GatunekStali } from './gatunki.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';

export type KrzywaWyboczenia = 'a0' | 'a' | 'b' | 'c' | 'd';

const LUK_DO_DLUGOSCI = { a0: 1 / 350, a: 1 / 300, b: 1 / 250, c: 1 / 200, d: 1 / 150 } as const satisfies Record<KrzywaWyboczenia, number>;

const CZESC_LUKU_PRZY_ZWICHRZENIU = 0.5;

const SMUKLY_OD = 1.2;

export function krzywaWyboczeniaWBok({ h, b, tf }: Pick<PrzekrojDwuteowy, 'h' | 'b' | 'tf'>, gatunek: GatunekStali): KrzywaWyboczenia {
  const wysokowytrzymala = gatunek === 'S460';

  if (h / b > SMUKLY_OD) return tf <= 40 ? (wysokowytrzymala ? 'a0' : 'b') : wysokowytrzymala ? 'a' : 'c';

  return tf <= 100 ? (wysokowytrzymala ? 'a' : 'c') : wysokowytrzymala ? 'c' : 'd';
}

export type WychyleniePasa = { rodzaj: 'stoi'; lukMm: number; wBokMm: number } | { rodzaj: 'ucieka'; lukMm: number };

export function wychyleniePasa({ przekroj, gatunek }: Pick<BelkaStalowa, 'przekroj' | 'gatunek'>, { mnoznik, odcinekM: [a, b] }: Pick<WynikZwichrzenia, 'mnoznik' | 'odcinekM'>): WychyleniePasa {
  const lukMm = CZESC_LUKU_PRZY_ZWICHRZENIU * LUK_DO_DLUGOSCI[krzywaWyboczeniaWBok(przekroj, gatunek)] * (b - a) * 1000;

  return mnoznik > 1 ? { rodzaj: 'stoi', lukMm, wBokMm: lukMm / (mnoznik - 1) } : { rodzaj: 'ucieka', lukMm };
}
