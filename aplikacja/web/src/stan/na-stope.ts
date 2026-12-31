/** Siły, które słup oddaje stopie. Słup nie zna ekranu stopy, a stopa ekranu słupa, więc spotykają się tutaj. */
import type { SilyNaStope } from '@strzemie/edycja/stopa';

export interface SilyZeSlupa extends SilyNaStope {
  /** Wraca do słupa, z całą historią cofania. */
  wroc: () => void;
}

/** Wpisuje je `powloka/`, gdy ekran stopy istnieje. null = słup pokazuje same siły, bez przycisku. */
export const naStope: { otworz: ((sily: SilyZeSlupa) => void) | null } = { otworz: null };
