/** Ustawienia pożaru w projekcie. Brak ustawień znaczy, że pożar jest wyłączony i nic o nim nie widać. */
import { z } from 'zod';

/** Klasy odporności ogniowej R z warunków technicznych, minuty. */
export const KLASY_R = [15, 30, 60, 90, 120, 180, 240] as const;
export type KlasaR = (typeof KLASY_R)[number];

const zWlaczonyPozar = z.object({
  /** Wymagana klasa R, min. null = brak wymagania, program podaje sam czas. */
  wymagana: z.literal(KLASY_R).nullable(),
  /** Które ściany belki grzeje ogień. `trzy` = góra jest pod stropem. */
  strony: z.enum(['trzy', 'cztery']),
  kruszywo: z.enum(['krzemionkowe', 'wapienne']),
  /** Czy pręty podłużne obrobiono na zimno, bo takie szybciej słabną. null = według gatunku stali. */
  stalNaZimno: z.boolean().nullable(),
  /** Woda w betonie, % masy. Jej odparowanie zabiera ciepło. Norma podaje krzywe od 0 do 3. */
  wilgotnosc: z.number().min(0).max(3),
  /** Osłona, np. tynk na siatce, jako równoważna grubość betonu, mm. */
  oslona: z.number().nonnegative().max(100),
});

export type UstawieniaPozaru = z.infer<typeof zWlaczonyPozar>;

/** Do `zProjekt`. Domyślnie wyłączone: brak pola. */
export const zPozar = zWlaczonyPozar.optional();

/** Ustawienia zaraz po włączeniu. Wymagania nie ma, bo program nie wie, w jakim budynku stoi belka. */
export const POZAR_PO_WLACZENIU: UstawieniaPozaru = {
  wymagana: null, strony: 'trzy', kruszywo: 'krzemionkowe', stalNaZimno: null, wilgotnosc: 1.5, oslona: 0,
};
