export type ZnakStanu = 'P' | '1' | '2' | '3' | '4';

const KOLEJNE: readonly ZnakStanu[] = ['1', '2', '3'];

export const znakStanu = (nr: number): ZnakStanu => KOLEJNE[nr] ?? '4';

export const wKolorze = (tex: string, znak: ZnakStanu | undefined): string => (znak ? `\\htmlClass{stan-${znak}}{${tex}}` : tex);
