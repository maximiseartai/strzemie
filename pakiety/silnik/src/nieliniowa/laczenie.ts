/**
 * Ścinanie i skręcanie w jednym przekroju prawdziwej belki.
 *
 * W przekroju pełnym moment skręcający obiega przekrój przy krawędzi, a siłę poprzeczną niesie też rdzeń. Na jednym boku skutki się
 * dodają, na drugim odejmują, więc wykorzystania łączą się po okręgu. W skrzynce nie ma rdzenia: jedna ścianka bierze sumę obu.
 * Tak samo rozdziela to AASHTO LRFD 2014 (5.8.3.6.2), zapisane w V. B. Almeida, B. Horowitz, RIEM 16 (2023) e16102, wzór (59):
 * https://www.scielo.br/j/riem/a/Z5LyjqM3CxdGmSYf8XdQtdR/?lang=en
 *
 * Rysa ukośna powstaje na tym boku, na którym skutki się dodają, dlatego zarysowanie zostaje sumą.
 *
 * @param odV wykorzystanie nośności przez samą siłę poprzeczną
 * @param odT wykorzystanie nośności przez sam moment skręcający
 */
export const polaczVT = (odV: number, odT: number, skrzynka: boolean): number => (skrzynka ? odV + odT : Math.hypot(odV, odT));
