/** Wzór złożony KaTeX-em. */
import { memo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

const KROJE_WZOROW = ['1em KaTeX_Main', 'italic 1em KaTeX_Math', '1em KaTeX_Size1', '1em KaTeX_Size2', '1em KaTeX_Size3', '1em KaTeX_Size4'];

if ('document' in globalThis) void Promise.allSettled(KROJE_WZOROW.map((kroj) => document.fonts.load(kroj)));

const LIMIT = 2000;

const KLASA_STANU = /^stan-[P1-4]$/;
const zlozone = new Map<string, string>();

function zloz(tex: string): string {
  let html = zlozone.get(tex);
  if (html === undefined) {
    // Przeciąganie obciążenia tworzy nowy tekst w każdej klatce, więc pamięć trzeba czasem opróżnić.
    if (zlozone.size >= LIMIT) zlozone.clear();
    html = katex.renderToString(tex, { throwOnError: false, output: 'htmlAndMathml', strict: false, trust: (co) => co.command === '\\htmlClass' && KLASA_STANU.test(co.class) });
    zlozone.set(tex, html);
  }
  return html;
}

export const Wzor = memo(function Wzor({ tex, className }: { tex: string; className?: string | undefined }) {
  // HTML tworzy KaTeX z LaTeX-a silnika, bez zaufanych poleceń.
  return <span className={className} dangerouslySetInnerHTML={{ __html: zloz(tex) }} />;
});
