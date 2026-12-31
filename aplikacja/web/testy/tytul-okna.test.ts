import { expect, it } from 'vitest';

import { tytulOkna } from '../src/powloka/tytul.ts';

it('dopóki nikt nie wybrał, co policzyć, okno nazywa się jak program', () => {
  expect(tytulOkna('nowa', 'Belka stropowa')).toBe('Strzemię');
});

it('potem w tytule stoi nazwa projektu, także na stronach pomocniczych', () => {
  expect(tytulOkna('belka', 'Belka stropowa')).toBe('Belka stropowa, Strzemię');
  expect(tytulOkna('obrona', 'Belka stropowa')).toBe('Belka stropowa, Strzemię');
});
