import { inspect } from 'node:util';

export function doDziennika(tekst: string): void {
  process.stderr.write(`${tekst}\n`);
}

export const bladDoDziennika = (cause: Error): void => doDziennika(inspect(cause));
