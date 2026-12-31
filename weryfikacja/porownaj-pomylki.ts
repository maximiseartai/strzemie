import { zapis } from '@strzemie/silnik/zapis';
import { odchylka, porownajPomylki } from './pomylki.ts';

const TOLERANCJA = { zginanie: 0.005, scinanie: 0.02 } as const;

const porownania = porownajPomylki();

const zaDaleko = (['zginanie', 'scinanie'] as const).filter((sposob) => {
  const moje = porownania.filter((p) => p.sposob === sposob).toSorted((a, b) => odchylka(b) - odchylka(a));
  const [najgorsze] = moje;

  console.log(`${sposob.padEnd(10)} ${moje.length} porównań, połowa do ${zapis(100 * odchylka(moje[moje.length >> 1]!), 2)}%, najwięcej ${zapis(100 * odchylka(najgorsze!), 2)}%, wolno ${zapis(100 * TOLERANCJA[sposob], 1)}%: ${najgorsze!.belka}, ${najgorsze!.stan}`);

  for (const p of moje.filter((q) => odchylka(q) > TOLERANCJA[sposob])) console.log(`  ${p.belka}, ${p.stan}: ${zapis(p.nasza, 3)} zamiast ${zapis(p.odniesienie, 3)}`);

  return odchylka(najgorsze!) > TOLERANCJA[sposob];
});

process.exit(zaDaleko.length > 0 ? 1 : 0);
