import type { PowodPorazki } from './wykonawcy.ts';

export const poPorazce = (powod: PowodPorazki, coZmienic: string, mniej = coZmienic): string => (powod === 'zaDlugo' ? `Liczenie trwało za długo, więc program je przerwał. ${mniej}` : coZmienic);
