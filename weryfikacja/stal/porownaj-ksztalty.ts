import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { odczytajJson } from '../../pakiety/silnik/src/granica.ts';
import { wymagane } from '../../pakiety/silnik/src/wspolne.ts';
import { przekrojStalowy } from '../../pakiety/stal/src/index.ts';

const GRANICE = { 'A, I, W': [-0.03, 0.03], It: [-0.17, 0.02], Iw: [-0.04, 0.04], 'odległość środka ścinania': [-0.01, 0.11] } as const;

const zPliku = z.object({
  ksztalty: z.array(z.object({ nazwa: z.string(), seria: z.string(), A: z.number(), Iy: z.number(), Iz: z.number(), Imin: z.number(), It: z.number(), Iw: z.number(), WelY: z.number(), WelZ: z.number(), WplY: z.number(), WplZ: z.number(), srodek: z.number() })),
});

const odczytane = odczytajJson(zPliku, readFileSync(new URL('ksztalty.json', import.meta.url), 'utf8'));

if (!odczytane.ok) throw new Error(odczytane.powod);

const wpisy = odczytane.dane.ksztalty.flatMap((q) => {
  const p = wymagane(przekrojStalowy(q.nazwa) ?? undefined, q.nazwa);
  const katownik = p.rodzaj === 'katownik';
  const [Iy, Iz] = katownik ? [q.Imin, q.Imin] : [q.Iy, q.Iz];
  const wskazniki = katownik ? [] : ([['WelY', p.WelY, q.WelY], ['WelZ', p.WelZ, q.WelZ], ['WplY', p.WplY, q.WplY], ['WplZ', p.WplZ, q.WplZ]] as const);

  return [
    ...([['A', p.A, q.A], ['Iy', p.Iy, Iy], ['Iz', p.Iz, Iz], ...wskazniki] as const).map(([co, a, b]) => ({ grupa: 'A, I, W' as const, id: `${q.nazwa} ${co}`, odchylka: a / b - 1 })),
    { grupa: 'It' as const, id: q.nazwa, odchylka: p.It / q.It - 1 },
    ...(p.Iw > 0 ? [{ grupa: 'Iw' as const, id: q.nazwa, odchylka: p.Iw / q.Iw - 1 }] : []),
    ...('doSrodkaScinania' in p ? [{ grupa: 'odległość środka ścinania' as const, id: q.nazwa, odchylka: p.doSrodkaScinania / q.srodek - 1 }] : []),
  ];
});

const zle = wpisy.filter(({ grupa, odchylka }) => odchylka < GRANICE[grupa][0] || odchylka > GRANICE[grupa][1]);

for (const [grupa, [od, dokad]] of Object.entries(GRANICE)) {
  const swoje = wpisy.filter((w) => w.grupa === grupa).map((w) => 100 * w.odchylka);
  console.log(`${grupa.padEnd(28)} ${String(swoje.length).padStart(4)}  od ${Math.min(...swoje).toFixed(1)}% do ${Math.max(...swoje).toFixed(1)}%  wolno od ${100 * od}% do ${100 * dokad}%`);
}

for (const w of zle) console.log(`PRZEKROCZONE ${w.grupa}, ${w.id}: ${(100 * w.odchylka).toFixed(1)}%`);

console.log(zle.length === 0 ? 'ZGODNE' : `NIEZGODNE: ${zle.length}`);

process.exitCode = zle.length === 0 ? 0 : 1;
