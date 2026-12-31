import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const KOMPILATOR_INSTALATORA_BEZ_PLIKU_CMD_KTORY_GUBI_POLSKIE_LITERY = ['-c.toolsets.nsis=0.0.0'];

const { STRZEMIE_AKTUALIZACJE: adresAktualizacji } = process.env;

const aktualizacjeTylkoZPodpisem = adresAktualizacji === undefined ? [] : ['-c.publish.provider=generic', `-c.publish.url=${adresAktualizacji}`, '-c.forceCodeSigning=true'];

const { status } = spawnSync(
  process.execPath,
  [
    join(import.meta.dirname, 'node_modules/electron-builder/cli.js'),
    ...process.argv.slice(2),
    '--publish',
    'never',
    ...aktualizacjeTylkoZPodpisem,
    ...(process.platform === 'win32' ? KOMPILATOR_INSTALATORA_BEZ_PLIKU_CMD_KTORY_GUBI_POLSKIE_LITERY : []),
  ],
  { cwd: import.meta.dirname, stdio: 'inherit' },
);

process.exit(status ?? 1);
