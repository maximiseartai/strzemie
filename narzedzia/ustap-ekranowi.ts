import { constants, setPriority } from 'node:os';

export function ustapEkranowi(): void {
  if (process.env.CI === undefined) setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
}
