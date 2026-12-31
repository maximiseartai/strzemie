import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { odczytajJson } from '../../pakiety/silnik/src/granica.ts';
import { wymagane } from '../../pakiety/silnik/src/wspolne.ts';
import { policzPret, przekrojStalowy, type KtoTrzymaPas, type PretStalowy } from '../../pakiety/stal/src/index.ts';

const TOLERANCJE = { bimoment: 0.005, przekroj: 0.005, Ncrz: 0.005, NbRd: 0.005, Mcr: 0.005, chiLT: 0.005, interakcja: 0.005 } as const;

const WIELKOSCI = ['bimoment', 'przekroj', 'Ncrz', 'NbRd', 'Mcr', 'chiLT', 'interakcja'] as const satisfies readonly (keyof typeof TOLERANCJE)[];

const ZNIKOME = 1e-6;

const LICZY_SIE_OD = 0.1;

const liczba = z.number().nullable();

const zPliku = z.object({
  prety: z.array(z.object({
    id: z.string(), profil: z.string(), gatunek: z.enum(['S235', 'S275', 'S355', 'S420', 'S460']), L: z.number(), N: z.number(), q: z.number(), M1: z.number(), M2: z.number(), Mz1: z.number(), Mz2: z.number(), T: z.number(),
    trzyma: z.union([z.literal('plyta'), z.array(z.number())]), naPasie: z.boolean(), metoda: z.enum(['walcowane', 'ogolna']),
    wynik: z.object({ klasa: z.number(), bimoment: liczba.optional(), przekroj: liczba, Ncrz: liczba.optional(), NbRd: liczba, Mcr: liczba.optional(), chiLT: liczba, interakcja: liczba }),
  })),
});

type Pret = z.infer<typeof zPliku>['prety'][number];

function wczytaj(plik: string): Pret[] {
  const odczytane = odczytajJson(zPliku, readFileSync(new URL(plik, import.meta.url), 'utf8'));

  if (!odczytane.ok) throw new Error(odczytane.powod);

  return odczytane.dane.prety;
}

const ktoTrzyma = (trzyma: Pret['trzyma']): KtoTrzymaPas => (trzyma === 'plyta' ? { rodzaj: 'plyta' } : trzyma.length === 0 ? { rodzaj: 'nikt' } : { rodzaj: 'belki', gdzieM: trzyma });

function zDanych({ profil, gatunek, L, N, q, M1, M2, Mz1, Mz2, T, trzyma, naPasie, metoda }: Pret): PretStalowy {
  const [spadek, wBok] = [(M2 - M1) / L, (Mz2 - Mz1) / L];

  return {
    przekroj: wymagane(przekrojStalowy(profil) ?? undefined, profil), gatunek, dlugoscM: L, ktoTrzyma: ktoTrzyma(trzyma), obciazenieNa: naPasie ? 'gornyPas' : 'os', metoda, wyboczenieWPionie: { dlugoscM: L, przechylowe: false }, konce: ['widelki', 'widelki'],
    zestawy: [{
      nazwa: 'Z', przedzialy: [0, L / 2].map((a, i) => ({
        odM: a, dlugoscM: L / 2,
        sily: { N: [N], Vz: [q * (L / 2 - a) + spadek, -q], Vy: [wBok], My: [(q * a * (L - a)) / 2 + M1 + spadek * a, q * (L / 2 - a) + spadek, -q / 2], Mz: [Mz1 + wBok * a, wBok], T: [i === 0 ? T : -T] },
      })),
    }],
  };
}

const odchylki = [...wczytaj('prety.json'), ...wczytaj('rury.json')].flatMap((d) => {
  const { statecznosc: s, przekroje } = policzPret(zDanych(d));

  const zProgramu: Record<(typeof WIELKOSCI)[number], number | null> = {
    bimoment: s.sily.bimoment / 1e9, przekroj: przekroje.lacznie.wytezenie, Ncrz: s.sily.N > 0 ? s.zBoku.Ncr / 1e3 : null, NbRd: s.sily.N > 0 ? (Math.min(s.wPionie.chi, s.zBoku.chi) * s.nosnosci.NRd) / 1e3 : null,
    Mcr: s.zwichrzenie && s.zwichrzenie.lambda > LICZY_SIE_OD ? s.zwichrzenie.McrNmm / 1e6 : null, chiLT: s.zwichrzenie?.chiMod ?? 1, interakcja: s.metodaDruga.wytezenie + s.spaczenie.wytezenie,
  };

  const klasa = s.klasa.klasa === d.wynik.klasa ? [] : [{ wielkosc: 'klasa', id: d.id, silnik: s.klasa.klasa, odniesienie: d.wynik.klasa, odchylka: Infinity }];

  return [...klasa, ...WIELKOSCI.flatMap((wielkosc) => {
    const [silnik, odniesienie] = [zProgramu[wielkosc], d.wynik[wielkosc]];

    if (odniesienie === undefined) return [];

    if (silnik === null || odniesienie === null) return silnik === odniesienie || wielkosc === 'Mcr' ? [] : [{ wielkosc, id: d.id, silnik: silnik ?? NaN, odniesienie: odniesienie ?? NaN, odchylka: Infinity }];

    return [{ wielkosc, id: d.id, silnik, odniesienie, odchylka: Math.abs(silnik - odniesienie) / Math.max(ZNIKOME, Math.abs(odniesienie)) }];
  })];
});

for (const wielkosc of WIELKOSCI) {
  const swoje = odchylki.filter((w) => w.wielkosc === wielkosc);
  const najgorszy = swoje.reduce((a, b) => (b.odchylka > a.odchylka ? b : a));
  console.log(`${wielkosc.padEnd(12)} ${String(swoje.length).padStart(4)}  najwięcej ${(100 * najgorszy.odchylka).toFixed(3)}%  tolerancja ${100 * TOLERANCJE[wielkosc]}%  ${najgorszy.id}`);
}

const zle = odchylki.filter((w) => w.wielkosc === 'klasa' || WIELKOSCI.some((q) => q === w.wielkosc && w.odchylka > TOLERANCJE[q]));

for (const w of zle.slice(0, 14)) console.log(`PRZEKROCZONE ${w.wielkosc}, ${w.id}: silnik ${w.silnik}, odniesienie ${w.odniesienie}`);

console.log(zle.length === 0 ? 'ZGODNE' : `NIEZGODNE: ${zle.length}`);

process.exitCode = zle.length === 0 ? 0 : 1;
