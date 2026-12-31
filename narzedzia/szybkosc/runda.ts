import type { Pomiar } from '../../pakiety/silnik/testy/szybkosc.ts';
import { zmierzNaPrzemian } from './na-przemian.ts';
import { kandydatPierwszy as czyKandydatPierwszy } from './rozstrzygnij.ts';
import type { WynikRundy, ZlecenieRundy } from './umowa.ts';
import { wczytajPomiary } from './wczytaj-pomiary.ts';

const { plikKandydata, plikDawny, nazwy, nr, sztuczneSpowolnienie }: ZlecenieRundy = JSON.parse(process.argv[2] ?? '{}');

const kandydatPierwszy = czyKandydatPierwszy(nr);

let bladDawnej: string | null = null;

async function wczytajDawne(): Promise<readonly Pomiar[]> {
  try {
    return await wczytajPomiary(plikDawny);
  } catch (blad) {
    bladDawnej = String(blad);

    return [];
  }
}

const wczesniejDawne = kandydatPierwszy ? undefined : await wczytajDawne();

const kandydaci = await wczytajPomiary(plikKandydata);

const dawne = wczesniejDawne ?? (await wczytajDawne());

function dawny(nazwa: string): Pomiar | undefined {
  return dawne.find((pomiar) => pomiar.nazwa === nazwa);
}

const wynik: WynikRundy = {
  opisy: kandydaci.map(({ nazwa, granicaMs, przygotuj }) => {
    const definicja = dawny(nazwa)?.przygotuj.toString();

    return { nazwa, granicaMs, porownywalny: definicja === undefined ? 'nowy' : definicja === przygotuj.toString() ? 'tak' : 'zmieniony' };
  }),
  zniknely: dawne.flatMap(({ nazwa }) => (kandydaci.some((pomiar) => pomiar.nazwa === nazwa) ? [] : [nazwa])),
  wyniki: kandydaci.flatMap((pomiar) => {
    const odniesienie = dawny(pomiar.nazwa);

    if (odniesienie === undefined || !nazwy.includes(pomiar.nazwa)) {
      return [];
    }

    const poczatek = performance.now();

    const grupa = Math.floor(nr / 2) % (pomiar.grupy ?? 1);

    const { spowolnienie, najkrotszeDawnej, najkrotszeKandydata } = zmierzNaPrzemian(
      { praca: odniesienie.przygotuj(grupa), sztucznieWolniejszaOCzesc: 0 },
      { praca: pomiar.przygotuj(grupa), sztucznieWolniejszaOCzesc: sztuczneSpowolnienie },
      pomiar.przypadki ?? 1,
      kandydatPierwszy,
    );

    const zGrupa = ([przypadek, ms]: readonly [przypadek: number, ms: number]) => [`${grupa}/${przypadek}`, ms] as const;

    return [{ nazwa: pomiar.nazwa, spowolnienie, trwaloMs: performance.now() - poczatek, najkrotszeDawnej: najkrotszeDawnej.map(zGrupa), najkrotszeKandydata: najkrotszeKandydata.map(zGrupa) }];
  }),
  bladDawnej,
};

process.stdout.write(JSON.stringify(wynik));
