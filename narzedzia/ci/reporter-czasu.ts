import { relative } from 'node:path';

import type { Reporter, TestModule } from 'vitest/node';

import { wierszCzasu } from './czasy.ts';

export default class CzasCalegoPliku implements Reporter {
  onTestModuleEnd(modul: TestModule): void {
    const { environmentSetupDuration, prepareDuration, collectDuration, setupDuration, duration } = modul.diagnostic();

    const razemMs = environmentSetupDuration + prepareDuration + collectDuration + setupDuration + duration;

    console.log(wierszCzasu('testy', relative(process.cwd(), modul.moduleId), razemMs / 1000));
  }
}
