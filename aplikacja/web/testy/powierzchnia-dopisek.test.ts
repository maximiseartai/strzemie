import { jestPoliczone, licz } from '@strzemie/edycja/powierzchnia-wynik';
import { plytaKwadratowa, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { zCiezarem } from '@strzemie/edycja/powierzchnia';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';

import { Odpowiedz } from '../src/powierzchnia/Kolumna.tsx';
import { useWynik } from '../src/powierzchnia/wynik.ts';

const NA_START = { ...useWynik.getInitialState() };

afterEach(() => {
  Object.assign(useWynik.getInitialState(), NA_START);
});

function podOdpowiedzia(p: Powierzchnia) {
  const html = renderToStaticMarkup(createElement(Odpowiedz, { p, telefon: false }));
  const znalezione = /data-miejsce-na="(?<miejsceNa>[^"]*)"[^>]*><span>(?<dopisek>[^<]*)<\/span>/u.exec(html)?.groups;

  return { miejsceNa: znalezione?.miejsceNa, dopisek: znalezione?.dopisek };
}

describe('zdanie pod odpowiedzią przychodzi z wynikiem, a dane pod nim stoją', () => {
  it.each([
    ['ściana', scianaZOknem()],
    ['ściana z ciężarem własnym', zCiezarem(scianaZOknem(), true)],
    ['płyta', plytaKwadratowa()],
  ])('%s: zanim się policzy, ma już miejsce na zdanie, które przyjdzie', (_, p) => {
    const wTrakcie = podOdpowiedzia(p);
    const wynik = licz({ powierzchnia: p, wReku: false, gestosc: 1, kratownica: false, kombinacje: null });
    Object.assign(useWynik.getInitialState(), { wynik, dobry: jestPoliczone(wynik) ? wynik : null });
    const poPoliczeniu = podOdpowiedzia(p);

    expect(wTrakcie.dopisek).toBe('');
    expect(poPoliczeniu.dopisek).not.toBe('');
    expect(wTrakcie.miejsceNa).toBe(poPoliczeniu.dopisek);
  });
});
