import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Wzor } from '../src/obliczenia/Wzor.tsx';
import { wKolorze, znakStanu, type ZnakStanu } from '../src/przemieszczenia/kolory-stanow.ts';

const EKRAN = resolve(import.meta.dirname, '../src/przemieszczenia');

const [WZOR, WYKRES] = ['przemieszczenia.module.css', 'rysunek/rysunek.module.css'].map((plik) => readFileSync(resolve(EKRAN, plik), 'utf8'));

const ZNAKI: readonly ZnakStanu[] = ['P', '1', '2', '3', '4'];

interface Kreska {
  kolor: string | undefined;
  wzor: string | undefined;
}

function ostatnia(css: string, selektor: string, wlasciwosc: RegExp): string | undefined {
  const reguly = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s!.split(',').some((q) => q.trim().endsWith(selektor)));

  return reguly.flatMap(([, , tresc]) => [...tresc!.matchAll(wlasciwosc)].map((m) => m[1]!)).at(-1);
}

const weWzorze = (z: ZnakStanu): Kreska => ({
  kolor: ostatnia(WZOR!, `:global(.stan-${z})`, /border[^:]*:[^;]*var\((--[\w-]+)\)/g), wzor: ostatnia(WZOR!, `:global(.stan-${z})`, /border-bottom:\s*\S+ (\w+)/g),
});

const naWykresie = (z: ZnakStanu): Kreska => {
  const selektor = z === 'P' ? '.kontur' : `[data-stan='${z}'] .kontur`;

  return { kolor: ostatnia(WYKRES!, selektor, /stroke:\s*var\((--[\w-]+)\)/g), wzor: ostatnia(WYKRES!, selektor, /stroke-dasharray:\s*([\d ]+)/g) };
};

const html = (tex: string): string => renderToStaticMarkup(createElement(Wzor, { tex }));

describe('kolor stanu', () => {
  it('ten sam stan ma ten sam token na wykresie i pod symbolem', () => {
    expect(ostatnia(WYKRES!, '.kontur', /stroke:\s*var\((--[\w-]+)\)/g)).toBeDefined();
    expect(weWzorze('P').kolor).toBe('--dane-3');

    for (const z of ZNAKI.slice(1)) expect(weWzorze(z).kolor, z).toBe(naWykresie(z).kolor);

    expect(new Set(ZNAKI.map((z) => weWzorze(z).kolor)).size).toBe(ZNAKI.length);
  });

  it('kolejne stany jednostkowe różnią się także kreską, więc widać je bez kolorów', () => {
    const jednostkowe = ZNAKI.slice(1);

    expect(new Set(jednostkowe.map((z) => weWzorze(z).wzor ?? 'solid')).size).toBe(jednostkowe.length);
    expect(new Set(jednostkowe.map((z) => naWykresie(z).wzor ?? 'ciągła')).size).toBe(jednostkowe.length);
  });

  it('stany od czwartego mają wspólną kreskę, a numer mówi, który to', () => {
    expect([0, 1, 2, 3, 7].map(znakStanu)).toEqual(['1', '2', '3', '4', '4']);
  });

  it('wzór przyjmuje klasę stanu i żadnej innej', () => {
    expect(html(wKolorze('M_1', '1'))).toContain('stan-1');
    expect(html(String.raw`\htmlClass{inna}{M_1}`)).not.toContain('class="enclosing inna"');
    expect(html(String.raw`\href{https://example.com}{M_1}`)).not.toContain('<a ');
  });
});
