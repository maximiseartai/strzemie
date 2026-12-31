/** Siły, które słup oddaje stopie. Słup nie zna ekranu stopy, a stopa ekranu słupa, więc spotykają się tutaj. */
import type { KlasaBetonu, Stopa, ZestawSilStopy } from '@strzemie/silnik';

export interface SilyZeSlupa {
  /** Skąd są, na przykład „Słup AB”. */
  nazwa: string;
  /** Przekrój słupa w osiach stopy, mm: L wzdłuż osi x układu, B wzdłuż osi z. */
  slup: Stopa['slup'];
  beton: KlasaBetonu;
  /** Co najmniej jeden. Znaki jak w `silyZReakcji`: V w dół, H i M dociskają dodatnią krawędź. Siły są w podstawie słupa, czyli na wierzchu stopy. */
  zestawy: ZestawSilStopy[];
  /** Co stopa ma powiedzieć o tych siłach, jednym zdaniem. null = nic. */
  uwaga: string | null;
  /** Wraca do słupa, z całą historią cofania. */
  wroc: () => void;
}

/**
 * Wpisuje je `powloka/`, gdy ekran stopy istnieje. null = słup pokazuje same siły, bez przycisku. `otworzWRamie` nie przenosi żadnych sił: stopa
 * staje w dokumencie ramy i czyta je z obwiedni.
 */
export const naStope: { otworz: ((sily: SilyZeSlupa) => void) | null; otworzWRamie: ((wezel: string) => void) | null } = { otworz: null, otworzWRamie: null };
