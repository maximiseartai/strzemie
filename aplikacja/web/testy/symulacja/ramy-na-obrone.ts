import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import type { Uklad } from '@strzemie/uklady';

export interface RamyNaObrone {
  readonly 'stoi': Uklad;
  readonly 'nie stoi': Uklad;
}

export function noweRamyNaObrone(): RamyNaObrone {
  const stoi = zbudujZaczatek('projekt');

  return {
    'stoi': stoi,
    'nie stoi': { ...stoi, wezly: stoi.wezly.map((wezel) => {
      const { podpora: _, ...bezPodpory } = wezel;

      return bezPodpory;
    }) },
  };
}
