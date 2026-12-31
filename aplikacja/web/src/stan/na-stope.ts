/** Siły, które słup oddaje stopie. Słup nie zna ekranu stopy, a stopa ekranu słupa, więc spotykają się tutaj. */
import type { SilyNaStope } from '@strzemie/edycja/stopa';

export interface SilyZeSlupa extends SilyNaStope {
  /** Wraca do słupa, z całą historią cofania. */
  wroc: () => void;
}

/**
 * Wpisuje je `powloka/`, gdy ekran stopy istnieje. null = słup pokazuje same siły, bez przycisku. `otworzWRamie` nie przenosi żadnych sił: stopa
 * staje w dokumencie ramy i czyta je z obwiedni.
 */
export const naStope: { otworz: ((sily: SilyZeSlupa) => void) | null; otworzWRamie: ((wezel: string) => void) | null } = { otworz: null, otworzWRamie: null };
