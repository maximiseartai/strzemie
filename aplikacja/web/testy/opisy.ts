import { licz, podpowiedz } from '@strzemie/edycja/powierzchnia-wynik';
import { plytaKwadratowa, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { slupStartowy, zmienZbrojenie } from '@strzemie/edycja/slup';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import { stropHali, type Teczka } from '@strzemie/strop';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import type { Uklad } from '@strzemie/uklady';
import type { DokumentOpisu } from '../src/opis/Dokument.tsx';
import { dokumentStropu } from '../src/opis/index.tsx';
import { dokumentPowierzchni } from '../src/opis/powierzchnia/index.tsx';
import { opisPowierzchni } from '../src/opis/powierzchnia/tresc.ts';
import { dokumentRamy } from '../src/opis/rama/index.tsx';
import { opisRamy } from '../src/opis/rama/tresc.ts';
import { opisStropu } from '../src/opis/tresc.ts';
import { useWynik } from '../src/powierzchnia/wynik.ts';
import { zeStopaRamy } from '../src/stopa/model.ts';
import { otwartyPret } from '../src/uklad/otwarty-pret.ts';

export const cienkiStrop = (): Teczka => { const t = stropHali();

 return { ...t, elementy: t.elementy.map((e) => (e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, grubosc: 60 } } : e.rodzaj === 'belka' && e.projekt.przekroj.ksztalt === 'teowy' ? { ...e, projekt: { ...e.projekt, przekroj: { ...e.projekt.przekroj, h: 300 } } } : e)) }; };

export function zRyglem(): Uklad {
  const zeSlupem = zmienZbrojenie(zeStopaRamy(zbudujZaczatek('projekt'), 'B'), 'BE', (z) => ({ ...z, otulina: z.otulina + 5 }));
  const o = otwartyPret(zeSlupem, 'DE');

  return o.doUkladu({ ...o.poczatek, zbrojenie: { ...o.poczatek.zbrojenie, prety: o.poczatek.zbrojenie.prety.map((g) => ({ ...g, srednica: 12 })) } });
}

function opisZWynikiem(p: Powierzchnia): DokumentOpisu {
  useWynik.setState({ podpowiedz: p.praca === 'tarcza' ? { z: p, wynik: podpowiedz(p) } : null });

  return dokumentPowierzchni(opisPowierzchni(p, licz({ powierzchnia: p, wReku: false, gestosc: 1, kratownica: true, kombinacje: null })));
}

export const OPISY: readonly (readonly [string, DokumentOpisu])[] = [
  ['strop', dokumentStropu(opisStropu(stropHali()))], ['strop za cienki', dokumentStropu(opisStropu(cienkiStrop()))], ['rama z ryglem', dokumentRamy(opisRamy(zRyglem()))], ['słup', dokumentRamy(opisRamy(slupStartowy()))],
  ...(Object.keys(ZACZATKI) as IdZaczatku[]).map((id) => [ZACZATKI[id].nazwa, dokumentRamy(opisRamy(zbudujZaczatek(id)))] as const),
  ...[scianaZOknem(), plytaKwadratowa()].map((p) => [p.nazwa, opisZWynikiem(p)] as const),
];
