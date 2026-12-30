/** Słowa o pożarze. Czas zawsze jest przybliżony, bo próby w piecu różnią się od obliczeń. */
import { CZAS_MAX, KROK_KLATKI, type PostacWPozarze, type Projekt, type UstawieniaPozaru } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';

/** Te same słowa i to samo zaokrąglenie w dół co w zdaniach silnika. Pilnuje tego test. */
export const okolo = (czas: number): string =>
  (czas >= CZAS_MAX ? `co najmniej ${CZAS_MAX} minut` : czas < KROK_KLATKI ? 'mniej niż 5 minut' : `około ${Math.floor(czas / KROK_KLATKI) * KROK_KLATKI} minut`);

export const NAZWA_POSTACI: Record<PostacWPozarze, string> = {
  zginanie: 'Zginanie', scinanie: 'Ścinanie', skrecanie: 'Skręcanie', odpryskiwanie: 'Zginanie po odpryśnięciu naroża',
};

export const poMinucie = (minuta: number): string => (minuta === 0 ? 'Przed pożarem' : `Po ${minuta} ${minuta === 1 ? 'minucie' : 'minutach'}`);

export const nazwaKlasy = (wymagana: UstawieniaPozaru['wymagana']): string => (wymagana === null ? 'bez wymagania' : `R\u00a0${wymagana}`);

export const STRONY: Record<UstawieniaPozaru['strony'], string> = { trzy: 'Dół i boki', cztery: 'Dookoła' };
export const KRUSZYWO: Record<UstawieniaPozaru['kruszywo'], string> = { krzemionkowe: 'Krzemionkowe', wapienne: 'Wapienne' };

/** Pożar jako część belki, do porównania dwóch wersji projektu. */
export const CECHA_POZARU = {
  nazwa: 'Pożar',
  wartosc: (p: Projekt): unknown => p.pozar ?? null,
  opis: ({ pozar }: Projekt): string => (!pozar ? 'nie sprawdzany'
    : [nazwaKlasy(pozar.wymagana), STRONY[pozar.strony].toLowerCase(), ...(pozar.oslona > 0 ? [`osłona ${zJednostka(pozar.oslona, 'wymiar')}`] : [])].join(', ')),
};
