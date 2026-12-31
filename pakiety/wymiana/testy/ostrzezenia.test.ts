import { expect, it } from 'vitest';
import { p, uklad, UTWIERDZENIE, w } from '../../uklady/testy/pomoc.ts';
import { zapiszRobot } from '../src/robot/zapis.ts';
import { zapiszSaf } from '../src/saf/zapis.ts';

const wspornik = (koniecObciazenia: number) => uklad({
  wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 4, 0)],
  prety: [p('AB', 'A', 'B')],
  obciazenia: [{ rodzaj: 'liniowe', prety: ['AB'], x1: 1, x2: koniecObciazenia, q1: 5, q2: 5 }],
});

const ZAPISY = { Robot: zapiszRobot, SAF: zapiszSaf };

it.each(Object.entries(ZAPISY))('%s: część obciążenia spoza pręta nie znika z pliku po cichu', async (_, zapisz) => {
  const tresci = async (koniec: number) => (await zapisz(wspornik(koniec))).uwagi.map((u) => u.tresc).join(' ');

  expect(await tresci(6)).toContain('leży poza prętem i nie jest liczona');
  expect(await tresci(4)).not.toContain('leży poza prętem');
});
