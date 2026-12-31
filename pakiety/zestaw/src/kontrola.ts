/**
 * Sprawdzenie kodu przed uruchomieniem. Przepuszczamy tylko wymienione niżej konstrukcje, a wszystko inne odrzucamy,
 * więc kod nie ma jak nazwać niczego poza swoimi wejściami, zmiennymi lokalnymi i pięcioma funkcjami `Math`.
 */
import { stripTypeScriptTypes } from 'node:module';
import { parse, type AnyNode, type Expression, type FunctionDeclaration, type Pattern, type Program } from 'acorn';
import { NAZWY_JAWNE, type Nazwy } from './umowa.ts';

export interface Zlozonosc {
  /** Operatory arytmetyczne, porównania i wywołania `Math`. */
  dzialania: number;
  /** Liczby w kodzie poza 0, 1, 2 i potęgami dziesięciu, które służą do zamiany jednostek. */
  stale: number;
  /** Wiersze z kodem, bez pustych i bez komentarzy. */
  linie: number;
}

/** Limity z polecenia dla LLM. Linii bazowych nie dotyczą. */
export const LIMITY: Zlozonosc = { dzialania: 120, stale: 25, linie: 60 };

export type WynikKontroli =
  | { ok: true; /** Funkcja `oblicz` bez `export` i typów, gotowa do uruchomienia. */ kod: string; zlozonosc: Zlozonosc }
  | { ok: false; bledy: string[] };

const FUNKCJE_MATH = new Set(['min', 'max', 'sqrt', 'pow', 'abs']);
const DZIALANIA = new Set(['+', '-', '*', '/', '**']);
const POROWNANIA = new Set(['<', '>', '<=', '>=', '===', '!==', '==', '!=']);
const PRZYPISANIA = new Set(['=', '+=', '-=', '*=', '/=', '**=']);

const INSTRUKCJE = ['BlockStatement', 'EmptyStatement', 'VariableDeclaration', 'IfStatement', 'ExpressionStatement', 'ReturnStatement'] as const;

const WYRAZENIA = ['Literal', 'Identifier', 'MemberExpression', 'UnaryExpression', 'BinaryExpression', 'LogicalExpression', 'ConditionalExpression', 'CallExpression'] as const;

const jestInstrukcja = (w: AnyNode): w is Extract<AnyNode, { type: (typeof INSTRUKCJE)[number] }> => INSTRUKCJE.some((dozwolona) => dozwolona === w.type);

const jestWyrazeniem = (w: Expression): w is Extract<Expression, { type: (typeof WYRAZENIA)[number] }> => WYRAZENIA.some((dozwolone) => dozwolone === w.type);

export function sprawdzKod(zrodlo: string, { nazwy = NAZWY_JAWNE, limity = LIMITY }: { nazwy?: Nazwy; limity?: Zlozonosc | null } = {}): WynikKontroli {
  let kod: string;
  let program: Program;
  const komentarze: { od: number; do: number }[] = [];
  try {
    kod = bezTypow(zrodlo);
    program = parse(kod, { ...OPCJE_PARSERA, onComment: (_blok, _tekst, od, do_) => komentarze.push({ od, do: do_ }) });
  } catch (e) {
    return { ok: false, bledy: [`Kod się nie wczytuje: ${(e as Error).message.split('\n')[0]}`] };
  }
  const bledy: string[] = [];
  const funkcja = jedynaFunkcja(program);
  if (!funkcja) return { ok: false, bledy: ['Kod ma zawierać dokładnie jedną rzecz: `export function oblicz(b) { ... }` z jednym parametrem.'] };

  const zlozonosc = { ...przejdz(funkcja, nazwy, (tresc, wezel) => bledy.push(`Wiersz ${kod.slice(0, wezel.start).split('\n').length}: ${tresc}`)), linie: 0 };
  let bezKomentarzy = kod;
  for (const k of komentarze) bezKomentarzy = bezKomentarzy.slice(0, k.od) + bezKomentarzy.slice(k.od, k.do).replace(/[^\n]/g, ' ') + bezKomentarzy.slice(k.do);
  zlozonosc.linie = bezKomentarzy.split('\n').filter((w) => w.trim() !== '').length;
  if (limity) {
    for (const [miara, nazwa] of [['dzialania', 'działań'], ['stale', 'stałych liczbowych'], ['linie', 'wierszy']] as const) {
      if (zlozonosc[miara] > limity[miara]) bledy.push(`Kod ma ${zlozonosc[miara]} ${nazwa}, a limit to ${limity[miara]}.`);
    }
  }
  return bledy.length > 0 ? { ok: false, bledy } : { ok: true, kod: kod.slice(funkcja.start, funkcja.end), zlozonosc };
}

const OPCJE_PARSERA = { ecmaVersion: 2024, sourceType: 'module' } as const;

/** Model oddaje JavaScript, ale kod z typami też przyjmujemy. Typy znikają, a położenie znaków się nie zmienia. */
function bezTypow(zrodlo: string): string {
  try {
    parse(zrodlo, OPCJE_PARSERA);
    return zrodlo;
  } catch {
    return stripTypeScriptTypes(zrodlo);
  }
}

function jedynaFunkcja({ body }: Program): FunctionDeclaration | null {
  const [wezel] = body;
  if (body.length !== 1 || wezel?.type !== 'ExportNamedDeclaration') return null;
  const f = wezel.declaration;
  return f?.type === 'FunctionDeclaration' && f.id.name === 'oblicz' && !f.async && !f.generator
    && f.params.length === 1 && f.params[0]!.type === 'Identifier' ? f : null;
}

type Zglos = (tresc: string, wezel: { start: number }) => void;

function przejdz(funkcja: FunctionDeclaration, { wejscia, wyjscia }: Nazwy, zglos: Zglos): Pick<Zlozonosc, 'dzialania' | 'stale'> {
  const parametr = (funkcja.params[0] as { name: string }).name;
  const zmienne = new Set<string>();
  const licznik = { dzialania: 0, stale: 0 };
  const zabronione = new Set([parametr, 'Math', 'undefined', 'NaN', 'Infinity', 'arguments', 'eval', 'oblicz']);

  const zadeklaruj = (wzor: Pattern) => {
    if (wzor.type !== 'Identifier') return zglos('Zmienna musi mieć zwykłą nazwę.', wzor);
    if (zabronione.has(wzor.name)) return zglos(`Nazwa „${wzor.name}” jest zajęta.`, wzor);
    zmienne.add(wzor.name);
  };

  const instrukcja = (w: AnyNode): void => {
    if (!jestInstrukcja(w)) return zglos(`Niedozwolona instrukcja (${w.type}).`, w);

    switch (w.type) {
      case 'BlockStatement':
        return w.body.forEach(instrukcja);
      case 'EmptyStatement':
        return;
      case 'VariableDeclaration':
        return w.declarations.forEach((d) => {
          if (d.id.type === 'ObjectPattern' && d.init?.type === 'Identifier' && d.init.name === parametr) return zWejscia(d.id);
          if (d.init) wyrazenie(d.init);
          zadeklaruj(d.id);
        });
      case 'IfStatement':
        wyrazenie(w.test);
        instrukcja(w.consequent);
        if (w.alternate) instrukcja(w.alternate);
        return;
      case 'ExpressionStatement': {
        const p = w.expression;
        if (p.type !== 'AssignmentExpression' || !PRZYPISANIA.has(p.operator) || p.left.type !== 'Identifier' || !zmienne.has(p.left.name)) {
          return zglos('Dozwolone jest tylko przypisanie do własnej zmiennej.', w);
        }
        if (p.operator !== '=') licznik.dzialania++;
        return wyrazenie(p.right);
      }
      case 'ReturnStatement':
        return wynik(w.argument ?? null, w);
    }
  };

  /** `const { b_mm, h_mm: h } = b;` */
  const zWejscia = (wzor: Extract<Pattern, { type: 'ObjectPattern' }>) => {
    for (const p of wzor.properties) {
      if (p.type !== 'Property' || p.computed || p.key.type !== 'Identifier') zglos('Wejścia odczytuj po nazwie.', p);
      else if (!wejscia.includes(p.key.name)) zglos(`Nie ma wejścia „${p.key.name}”.`, p);
      else zadeklaruj(p.value);
    }
  };

  const wynik = (obiekt: Expression | null, w: AnyNode) => {
    if (obiekt?.type !== 'ObjectExpression') return zglos(`Funkcja ma zwrócić obiekt { ${wyjscia.join(', ')} }.`, w);
    const nazwy = new Set<string>();
    for (const p of obiekt.properties) {
      if (p.type !== 'Property' || p.computed || p.kind !== 'init' || p.method || p.key.type !== 'Identifier') {
        zglos('Niedozwolone pole wyniku.', p);
        continue;
      }
      nazwy.add(p.key.name);
      wyrazenie(p.value);
    }
    if (nazwy.size !== wyjscia.length || obiekt.properties.length !== wyjscia.length || !wyjscia.every((n) => nazwy.has(n))) {
      zglos(`Wynik ma mieć dokładnie pola: ${wyjscia.join(', ')}.`, w);
    }
  };

  const wyrazenie = (w: Expression): void => {
    if (!jestWyrazeniem(w)) return zglos(`Niedozwolone wyrażenie (${w.type}).`, w);

    switch (w.type) {
      case 'Literal':
        if (typeof w.value !== 'number') return zglos('Dozwolone są tylko liczby.', w);
        if (!jednostkowa(w.value)) licznik.stale++;
        return;
      case 'Identifier':
        if (!zmienne.has(w.name)) zglos(`Nieznana nazwa „${w.name}”.`, w);
        return;
      case 'MemberExpression':
        if (w.computed || w.object.type !== 'Identifier' || w.object.name !== parametr || w.property.type !== 'Identifier') {
          return zglos('Dozwolony jest tylko odczyt wejścia, np. b.nazwa.', w);
        }
        if (!wejscia.includes(w.property.name)) zglos(`Nie ma wejścia „${w.property.name}”.`, w);
        return;
      case 'UnaryExpression':
        if (w.operator !== '-' && w.operator !== '+' && w.operator !== '!') return zglos(`Niedozwolony operator ${w.operator}.`, w);
        return wyrazenie(w.argument);
      case 'BinaryExpression':
        if (!DZIALANIA.has(w.operator) && !POROWNANIA.has(w.operator)) zglos(`Niedozwolony operator ${w.operator}.`, w);
        licznik.dzialania++;
        if (w.left.type === 'PrivateIdentifier') return zglos('Niedozwolona nazwa prywatna.', w);
        wyrazenie(w.left);
        return wyrazenie(w.right);
      case 'LogicalExpression':
        if (w.operator === '??') zglos('Niedozwolony operator ??.', w);
        wyrazenie(w.left);
        return wyrazenie(w.right);
      case 'ConditionalExpression':
        [w.test, w.consequent, w.alternate].forEach(wyrazenie);
        return;
      case 'CallExpression': {
        const f = w.callee;
        if (w.optional || f.type !== 'MemberExpression' || f.computed || f.object.type !== 'Identifier' || f.object.name !== 'Math'
          || f.property.type !== 'Identifier' || !FUNKCJE_MATH.has(f.property.name)) {
          return zglos(`Wolno wywołać tylko ${[...FUNKCJE_MATH].map((n) => `Math.${n}`).join(', ')}.`, w);
        }
        licznik.dzialania++;
        for (const a of w.arguments) {
          if (a.type === 'SpreadElement') zglos('Niedozwolone rozwinięcie argumentów.', a);
          else wyrazenie(a);
        }
        return;
      }
    }
  };

  funkcja.body.body.forEach(instrukcja);
  if (funkcja.body.body.at(-1)?.type !== 'ReturnStatement') zglos('Ostatnią instrukcją ma być return.', funkcja.body);
  return licznik;
}

const jednostkowa = (v: number): boolean => v === 0 || v === 1 || v === 2 || (v > 0 && Number.isInteger(Math.round(Math.log10(v) * 1e9) / 1e9));
