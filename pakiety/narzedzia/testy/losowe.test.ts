import { RODZAJE_NOWEGO } from '../src/nowy.ts';
import { losoweDzialania } from './losowe-dzialania.ts';

losoweDzialania(RODZAJE_NOWEGO.filter((rodzaj) => rodzaj !== 'sciana'));
