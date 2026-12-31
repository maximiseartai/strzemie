import type { Zdanie } from './zdanie.ts';

export class BladNarzedzia extends Error {
  readonly zdanie: Zdanie;

  constructor(tresc: Zdanie) {
    super(tresc);
    this.zdanie = tresc;
  }
}
