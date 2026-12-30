// Znaki, które program drukujący PDF zapisał inaczej, niż wyglądają na papierze.

const ZAKRESY: [od: number, znaki: string][] = [];
const GRECKIE = 'αβγδεζηθικλμνξοπρςστυφχψω';
const GRECKIE_WIELKIE = 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΘΣΤΥΦΧΨΩ';
const WIELKIE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const MALE = WIELKIE.toLowerCase();

// Word zapisuje numer glifu fontu Cambria Math w miejscu znaku. Pismo indeksów i pismo indeksów w indeksach
// mają ten sam układ, przesunięty o 248.
ZAKRESY.push([1827, WIELKIE], [1853, MALE]);
for (const p of [0, 248]) {
  ZAKRESY.push(
    [2868 + p, '0123456789+-'], [2885 + p, WIELKIE], [2911 + p, MALE], [2936 + p, GRECKIE_WIELKIE], [2961 + p, GRECKIE],
    [3002 + p, WIELKIE], [3028 + p, MALE], [3055 + p, GRECKIE_WIELKIE], [3080 + p, GRECKIE],
  );
}
ZAKRESY.push([3397, '+-'], [3400, '*'], [3404, '=']);
ZAKRESY.push([3419, '{{{{}}}}[[[[]]]](((())))'], [3493, '√√√√'], [4666, '()[]{}()[]{}()[]{}()[]{}']);

const glif = (nr: number): string | undefined => {
  for (const [od, znaki] of ZAKRESY) if (nr >= od && nr < od + znaki.length) return znaki[nr - od];
  return undefined;
};

/** Czy znak jest drobną cyfrą albo literą zapisaną numerem glifu. */
const drobnyGlif = (z: string): boolean => { const k = z.codePointAt(0)!; return k >= 2868 && k < 3420 && glif(k) !== undefined; };

/** Znak drobnego pisma, który pdf.js dokleił do końca poprzedniego napisu, bo font podaje dla niego zerową szerokość. */
export function doklejonyZnak(t: string): string {
  const z = [...t.trimEnd()], o = z.at(-1);
  return o && z.length > 1 && drobnyGlif(o) && !z.slice(0, -1).some(drobnyGlif) ? o : '';
}

/** Znak z numeru glifu: numer wprost (U+0B34 to 2868) albo zapisany cyframi dziesiętnymi (U+2868 to 2868). */
const zNumeruGlifu = (z: string): string => {
  const kod = z.codePointAt(0)!;
  if (kod < 0x700 || kod > 0x4fff || (kod >= 0x1e00 && kod < 0x2800)) return z;
  const wprost = glif(kod);
  if (wprost) return wprost;
  const cyfry = kod.toString(16);
  return /^\d+$/.test(cyfry) ? glif(Number(cyfry)) ?? z : z;
};

// Font Symbol w zakresie prywatnym: greka i części wysokich nawiasów.
const SYMBOL: Record<string, string> = {
  '\uf02d': '-', '\uf0d7': '*', '\uf0b4': '*', '\uf0b7': '*', '\uf03d': '=', '\uf0a3': '≤', '\uf0b3': '≥', '\uf0d6': '√', '\uf02b': '+', '\uf028': '(', '\uf029': ')',
  '\uf061': 'α', '\uf062': 'β', '\uf067': 'γ', '\uf064': 'δ', '\uf065': 'ε', '\uf06c': 'λ', '\uf06d': 'μ', '\uf06e': 'ν', '\uf070': 'π', '\uf072': 'ρ', '\uf073': 'σ', '\uf074': 'τ',
  '\uf066': 'φ', '\uf06a': 'φ', '\uf078': 'ξ', '\uf068': 'η', '\uf077': 'ω', '\uf079': 'ψ', '\uf044': 'Δ', '\uf053': 'Σ', '\uf046': 'φ',
};

/** Części wysokiego nawiasu składanego z kawałków: góra, środek, dół. */
export const KAWALKI_NAWIASU: Record<string, string> = {
  '\uf8eb': '(', '\uf8ec': '(', '\uf8ed': '(', '\uf8f6': ')', '\uf8f7': ')', '\uf8f8': ')', '\uf0e6': '(', '\uf0e7': '(', '\uf0e8': '(', '\uf0f6': ')', '\uf0f7': ')', '\uf0f8': ')',
  '⎛': '(', '⎜': '(', '⎝': '(', '⎞': ')', '⎟': ')', '⎠': ')', '⎡': '[', '⎢': '[', '⎣': '[', '⎤': ']', '⎥': ']', '⎦': ']',
  '\uf0e9': '[', '\uf0ea': '[', '\uf0eb': '[', '\uf0f9': ']', '\uf0fa': ']', '\uf0fb': ']',
};

/** Znak, którego font w pliku nie nazywa. Nie wolno go pominąć: „7d” bez „d” to inna liczba. */
export const NIECZYTELNY = '\ufffd';
const GORNE = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻';
const CWIARTKI: Record<string, string> = { '½': '⟨⟨1⟩/⟨2⟩⟩', '¼': '⟨⟨1⟩/⟨4⟩⟩', '¾': '⟨⟨3⟩/⟨4⟩⟩', '⅓': '⟨⟨1⟩/⟨3⟩⟩', '⅔': '⟨⟨2⟩/⟨3⟩⟩' };

/** Napis zwykłymi znakami. `font` rozstrzyga znaki, które w każdym foncie znaczą co innego. */
export const czysty = (t0: string, font = ''): string => {
  // części klamry wokół kilku wierszy nic nie liczą
  const t = (/OpenSymbol|StarSymbol/i.test(font) ? t0.replaceAll('\u0012', '-') : t0)
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g, (g) => `^⟨${[...g].map((z) => '0123456789+-'[GORNE.indexOf(z)]).join('')}⟩`)
    .replace(/[½¼¾⅓⅔]/g, (z) => CWIARTKI[z]!);
  let s = '';
  for (const z of t.replace(/[\uf8f1-\uf8f4\uf8fc-\uf8fe\uf0ec-\uf0ef\uf0fc-\uf0fe⎧⎨⎩⎪⎫⎬⎭]/g, '')) s += SYMBOL[z] ?? KAWALKI_NAWIASU[z] ?? zNumeruGlifu(z);
  // pogrubione cyfry Worda mają odstęp po przecinku: „411, 53”
  return s.replace(/([\u{1d7ce}-\u{1d7ff}][.,]) (?=[\u{1d7ce}-\u{1d7ff}])/gu, '$1').normalize('NFKC')
    .replace(/[\u2212\u2013\u2014\u2010\u2011\u00ad]/g, '-').replace(/[⋅·∙×∗•]/g, '*').replace(/[ØøΦφϕ∅⌀Ø]/g, 'φ').replace(/µ/g, 'μ').replace(/[ɛϵ]/g, 'ε')
    .replace(/[⁄∕]/g, '/').replace(/[\u00a0\u2000-\u200b\u202f]/g, ' ').replace(/[\t\n\r]/g, ' ').replace(/[\u0000-\u001f]/g, NIECZYTELNY).replace(/[˂]/g, '<').replace(/[˃]/g, '>');
};
