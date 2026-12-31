import type { Wezel } from '@strzemie/wymiana';

type Znak = number | string;

const elementy = (w: Wezel): Wezel[] => Array.from(w.childNodes).filter((d) => d.nodeName !== '#text' && d.nodeName !== 'annotation');

const napis = (w: Wezel): string => (w.textContent ?? '').replaceAll(/[\s\u2061-\u2064\u200b]/g, '');

function znaki(w: Wezel): Znak[] {
  const [a, b] = elementy(w);

  switch (w.nodeName) {
    case 'mn': return [Number(napis(w).replace(',', '.'))];
    case 'mfrac': return [liczba(a!) / liczba(b!)];
    case 'msqrt': return [Math.sqrt(policz(elementy(w).flatMap(znaki)))];
    case 'msup': return [...znaki(a!), '^', liczba(b!)];
    case 'mi':
    case 'mo':
    case 'mtext': return napis(w) === '' ? [] : [napis(w)];
    case 'mspace': return [];
    default: return elementy(w).flatMap(znaki);
  }
}

const liczba = (w: Wezel): number => policz(znaki(w));

const ZAMYKA = new Map([['(', ')'], ['[', ']'], ['∣', '∣']]);

function policz(znakiWzoru: readonly Znak[]): number {
  let i = 0;

  const wez = (oczekiwany: string): void => {
    if (znakiWzoru[i] !== oczekiwany) throw new Error(`Zamiast „${oczekiwany}” jest „${znakiWzoru[i]}”.`);
    i++;
  };

  function podstawa(): number {
    const z = znakiWzoru[i++];

    if (z === undefined) throw new Error('Wzór się urwał.');

    if (!(Number.isNaN(Number(z)))) return Number(z);

    if (z === 'π') return Math.PI;

    if (z === 'max' || z === 'min') {
      wez('(');
      const liczby = [suma()];

      while (znakiWzoru[i] === ';') {
        i++;
        liczby.push(suma());
      }

      wez(')');

      return Math[z](...liczby);
    }

    const koniec = ZAMYKA.get(String(z));

    if (!koniec) throw new Error(`To nie jest liczba: „${z}”.`);
    const v = suma();
    wez(koniec);

    return z === '∣' ? Math.abs(v) : v;
  }

  function czynnik(): number {
    const znak = znakiWzoru[i] === '−' || znakiWzoru[i] === '-' ? -1 : 1;

    if (znak < 0 || znakiWzoru[i] === '+') i++;
    const v = podstawa();

    if (znakiWzoru[i] !== '^') return znak * v;
    i++;

    return znak * v ** podstawa();
  }

  function iloczyn(): number {
    let v = czynnik();

    for (;;) {
      const z = znakiWzoru[i];

      if (z === '⋅' || z === '/') {
        i++;
        v = z === '⋅' ? v * czynnik() : v / czynnik();
      } else if (z !== undefined && (!Number.isNaN(Number(z)) || z === '(' || z === '[')) v *= czynnik();
      else return v;
    }
  }

  function suma(): number {
    let v = iloczyn();

    while (znakiWzoru[i] === '+' || znakiWzoru[i] === '−') v += znakiWzoru[i++] === '+' ? iloczyn() : -iloczyn();

    return v;
  }

  const wynik = suma();

  if (i < znakiWzoru.length) throw new Error(`Nie wiem, co zrobić z „${znakiWzoru[i]}”.`);

  return wynik;
}

export function wartoscWzoru(math: Wezel): number | null {
  try {
    return liczba(math);
  } catch {
    return null;
  }
}
