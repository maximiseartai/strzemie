import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PolaZaczatku } from '../src/uklad/Narzedzia.tsx';

const POLE = /aria-label="(?<nazwa>[^",]+), [^"]*"[^>]* value="(?<wartosc>[^"]*)"/gu;

export const polaNaEkranie = (): ReadonlyMap<string, string> => new Map([...renderToStaticMarkup(createElement(PolaZaczatku)).matchAll(POLE)].map(({ groups }) => [groups?.['nazwa'] ?? '', groups?.['wartosc'] ?? '']));
