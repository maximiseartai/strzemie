import { it } from 'vitest';
import { sprawdzEkran } from './zwiad-cofania.ts';
import { EKRANY } from './kolumny-ekranow.ts';

it.each(EKRANY.obwiednia)('$nazwa: zmieniasz cokolwiek i cofasz, a pola i wybory wyglądają jak przed zmianą', sprawdzEkran);
