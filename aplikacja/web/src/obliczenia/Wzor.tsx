/** Wzór złożony KaTeX-em. */
import { memo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

const LIMIT = 2000;
const zlozone = new Map<string, string>();

function zloz(tex: string): string {
  let html = zlozone.get(tex);
  if (html === undefined) {
    // Przeciąganie obciążenia tworzy nowy tekst w każdej klatce, więc pamięć trzeba czasem opróżnić.
    if (zlozone.size >= LIMIT) zlozone.clear();
    html = katex.renderToString(tex, { throwOnError: false, output: 'htmlAndMathml', strict: false });
    zlozone.set(tex, html);
  }
  return html;
}

export const Wzor = memo(function Wzor({ tex, className }: { tex: string; className?: string | undefined }) {
  // eslint-disable-next-line react/no-danger -- HTML tworzy KaTeX z LaTeX-a silnika, bez zaufanych poleceń.
  return <span className={className} dangerouslySetInnerHTML={{ __html: zloz(tex) }} />;
});
