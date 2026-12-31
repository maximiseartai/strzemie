import { spawnSync } from 'node:child_process';

const { status } = spawnSync('git', ['config', 'core.hooksPath', 'narzedzia/hooki'], { stdio: 'ignore' });

if (status !== 0) {
  console.log('To nie jest repo gita, więc hook przed commitem zostaje wyłączony.');
}
