import { RODZAJE_NOWEGO } from '../src/nowy.ts';
import { losoweDzialania, losoweDzialaniaNaPustych } from './losowe-dzialania.ts';

losoweDzialaniaNaPustych();

losoweDzialania(RODZAJE_NOWEGO.filter((rodzaj) => rodzaj !== 'sciana'));
