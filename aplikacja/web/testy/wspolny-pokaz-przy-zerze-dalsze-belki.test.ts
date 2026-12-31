import { describe } from 'vitest';
import { obrazNieZalezyOdObciazen, W_PIERWSZEJ_POLOWIE } from './obraz-przy-zerze.ts';

describe('przy suwaku na zerze', () => {
  obrazNieZalezyOdObciazen((nr) => nr >= W_PIERWSZEJ_POLOWIE);
});
