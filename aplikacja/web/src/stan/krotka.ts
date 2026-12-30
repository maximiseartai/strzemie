/** Krótka odpowiedź na górę ekranu, gdy lewy pasek jest schowany. Wpisuje ją otwarty element, bo nagłówek nie zna jego rachunku. */
import { create } from 'zustand';

export const useKrotka = create<{ tekst: string; zle: boolean } | { tekst: null }>(() => ({ tekst: null }));
