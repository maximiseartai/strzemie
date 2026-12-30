/** Z czego liczyć przekrój. Wybór jest wspólny dla naprężeń i dla punktu, bo to te same liczby. */
import type { MaterialPrzekroju } from '@strzemie/silnik';
import { Segmenty } from '../ui/index.tsx';

export interface ZCzego {
  /** Żelbet, jaki jest, albo sam beton bez rys, tak jak w zadaniach. */
  material: MaterialPrzekroju;
  onMaterial: (m: MaterialPrzekroju) => void;
}

/** Ten sam wybór co przy rdzeniu. */
export const WyborMaterialu = ({ material, onMaterial }: ZCzego) => (
  <Segmenty<MaterialPrzekroju> nazwa="Z czego liczyć przekrój" wartosc={material} opcje={[{ wartosc: 'beton', etykieta: 'Sam beton' }, { wartosc: 'zelbet', etykieta: 'Beton i pręty' }]} onZmiana={onMaterial} />
);
