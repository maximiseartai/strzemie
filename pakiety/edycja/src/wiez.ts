import type { Wiez } from '@strzemie/silnik';

export const jestSprezyna = (w: Wiez): w is Exclude<Wiez, 'wolny' | 'zablokowany'> => w !== 'wolny' && w !== 'zablokowany';
