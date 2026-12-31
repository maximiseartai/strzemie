import { runInNewContext } from 'node:vm';

interface Grupa {
  tresc: string;
  koniec: number;
}

function grupa(tex: string, od: number): Grupa {
  if (tex[od] !== '{') throw new Error(`Brakuje klamry: ${tex.slice(od)}`);
  let glebokosc = 0;

  for (let i = od; i < tex.length; i++) {
    if (tex[i] === '{') glebokosc++;
    else if (tex[i] === '}') glebokosc--;

    if (glebokosc === 0) return { tresc: tex.slice(od + 1, i), koniec: i + 1 };
  }

  throw new Error(`Niezamknięta klamra: ${tex}`);
}

const POLECENIE = /\\frac|\\sqrt|\^(?=\{)/;

function doJs(tex: string): string {
  const jest = POLECENIE.exec(tex);

  if (!jest) return tex;
  const [przed, za] = [tex.slice(0, jest.index), jest.index + jest[0].length];
  const pierwsza = grupa(tex, za);

  if (jest[0] === String.raw`\frac`) {
    const druga = grupa(tex, pierwsza.koniec);

    return `${przed}((${doJs(pierwsza.tresc)})/(${doJs(druga.tresc)}))${doJs(tex.slice(druga.koniec))}`;
  }

  return `${przed}${jest[0] === '^' ? '**' : 'Math.sqrt'}(${doJs(pierwsza.tresc)})${doJs(tex.slice(pierwsza.koniec))}`;
}

const ZAPIS: readonly (readonly [string, string])[] = [
  ['{,}', '.'], [String.raw`\left`, ''], [String.raw`\right`, ''], [String.raw`\tfrac`, String.raw`\frac`], ['[', '('], [']', ')'], [String.raw`\cdot`, '*'], [String.raw`\pi`, 'Math.PI'], [String.raw`\max`, 'Math.max'], [String.raw`\min`, 'Math.min'], [';', ','],
];

export function policzTex(tex: string): number {
  const js = doJs(ZAPIS.reduce((s, [z, na]) => s.replaceAll(z, na), tex).replaceAll(/\|([^|]*)\|/g, 'Math.abs($1)')).replaceAll('^', '**').replaceAll(/([\d)])\s*(?=\(|Math)/g, '$1*');

  if (!/^[\d\s.,+\-*/()]*$/.test(js.replaceAll(/Math\.(?:sqrt|abs|max|min|PI)/g, ''))) throw new Error(`Nieznany zapis: ${js}`);

  return Number(runInNewContext(js, { Math }));
}
