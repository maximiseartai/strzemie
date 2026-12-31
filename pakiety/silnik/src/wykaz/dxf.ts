/**
 * Zapis DXF w wersji R12, którą otwiera każdy program do rysowania. Same proste elementy: linie, łamane, okręgi i napisy.
 * Plik zawiera tylko znaki ASCII. Polskie litery zapisujemy jako \U+XXXX, a znak średnicy jako %%c, bo R12 nie ma innego sposobu.
 */

export type Punkt2 = readonly [x: number, y: number];

export type ElementRysunku =
  | { typ: 'linia'; warstwa: string; a: Punkt2; b: Punkt2 }
  | { typ: 'lamana'; warstwa: string; punkty: readonly Punkt2[]; zamknieta?: boolean }
  | { typ: 'okrag'; warstwa: string; srodek: Punkt2; r: number }
  | { typ: 'tekst'; warstwa: string; p: Punkt2; wysokosc: number; tresc: string; wyrownanie?: 'lewo' | 'srodek' | 'prawo'; kat?: number };

export interface Warstwa {
  nazwa: string;
  /** Numer koloru AutoCAD-a. 7 = czarny na białym tle, biały na czarnym. */
  kolor: number;
  linia?: 'CONTINUOUS' | 'DASHED';
}

const STYL = 'OPIS';

const jakoKod = (znak: string): string => {
  const kod = znak.codePointAt(0)!;

  return kod > 0xffff ? '?' : `\\U+${kod.toString(16).toUpperCase().padStart(4, '0')}`;
};

const bezPolecen = (s: string): string => s.replaceAll('%%', '%%%%%%').replace(/\\(?=U\+)/g, jakoKod).replace(/\s+/g, (biale) => (/[\n\r\t]/.test(biale) ? ' ' : biale));

const naAscii = (s: string): string => bezPolecen(s).replace(/[øØ⌀]/g, '%%c').replace(/[\u00a0\u202f]/g, ' ').replace(/[^\x20-\x7e]/gu, jakoKod);

const liczba = (v: number): string => String(Math.round(v * 1e4) / 1e4 || 0);

const SKALA_BELKI = 20;

const PROPORCJA_OKNA = 1.34;

const ZAPAS_WIDOKU = 1.05;

export function zapiszDxf(elementy: readonly ElementRysunku[], warstwy: readonly Warstwa[], skala = SKALA_BELKI): string {
  const w: string[] = [];
  const grupa = (kod: number, wartosc: string | number) => { w.push(String(kod), typeof wartosc === 'number' && kod < 60 ? liczba(wartosc) : String(wartosc)); };
  const punkt = ([x, y]: Punkt2, przesuniecie = 0) => {
    grupa(10 + przesuniecie, x);
    grupa(20 + przesuniecie, y);
    grupa(30 + przesuniecie, 0);
  };
  const sekcja = (nazwa: string, tresc: () => void) => {
    grupa(0, 'SECTION');
    grupa(2, nazwa);
    tresc();
    grupa(0, 'ENDSEC');
  };
  const tabela = (nazwa: string, ile: number, wpisy: () => void) => {
    grupa(0, 'TABLE');
    grupa(2, nazwa);
    grupa(70, ile);
    wpisy();
    grupa(0, 'ENDTAB');
  };

  const { min, max } = zasieg(elementy);

  sekcja('HEADER', () => {
    grupa(9, '$ACADVER');
    grupa(1, 'AC1009');
    grupa(9, '$EXTMIN');
    punkt(min);
    grupa(9, '$EXTMAX');
    punkt(max);
    grupa(9, '$LTSCALE');
    grupa(40, skala);
  });
  sekcja('TABLES', () => {
    tabela('VPORT', 1, () => {
      const plaski = (kod: number, [x, y]: Punkt2) => {
        grupa(kod, x);
        grupa(kod + 10, y);
      };

      const przestrzenny = (kod: number, z: number) => {
        plaski(kod, [0, 0]);
        grupa(kod + 20, z);
      };

      grupa(0, 'VPORT');
      grupa(2, '*ACTIVE');
      grupa(70, 0);
      plaski(10, [0, 0]);
      plaski(11, [1, 1]);
      plaski(12, [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2]);
      plaski(13, [0, 0]);
      plaski(14, [10, 10]);
      plaski(15, [10, 10]);
      przestrzenny(16, 1);
      przestrzenny(17, 0);
      grupa(40, ZAPAS_WIDOKU * Math.max(max[1] - min[1], (max[0] - min[0]) / PROPORCJA_OKNA, 1));
      grupa(41, PROPORCJA_OKNA);
      grupa(42, 50);

      for (const kod of [43, 44, 50, 51, 71]) grupa(kod, 0);
      grupa(72, 1000);
      grupa(73, 1);
      grupa(74, 3);

      for (const kod of [75, 76, 77, 78]) grupa(kod, 0);
    });
    tabela('LTYPE', 2, () => {
      for (const [nazwa, opis, kreski] of [['CONTINUOUS', 'ciagla', []], ['DASHED', 'przerywana', [12, -6]]] as const) {
        grupa(0, 'LTYPE');
        grupa(2, nazwa);
        grupa(70, 0);
        grupa(3, opis);
        grupa(72, 65);
        grupa(73, kreski.length);
        grupa(40, kreski.reduce<number>((s, k) => s + Math.abs(k), 0));
        for (const k of kreski) grupa(49, k);
      }
    });
    tabela('LAYER', warstwy.length, () => {
      for (const { nazwa, kolor, linia = 'CONTINUOUS' } of warstwy) {
        grupa(0, 'LAYER');
        grupa(2, nazwa);
        grupa(70, 0);
        grupa(62, kolor);
        grupa(6, linia);
      }
    });
    tabela('STYLE', 1, () => {
      grupa(0, 'STYLE');
      grupa(2, STYL);
      grupa(70, 0);
      grupa(40, 0);
      grupa(41, 1);
      grupa(50, 0);
      grupa(71, 0);
      grupa(42, 50);
      grupa(3, 'arial.ttf');
      grupa(4, '');
    });
  });
  sekcja('ENTITIES', () => {
    for (const e of elementy) {
      switch (e.typ) {
        case 'linia':
          grupa(0, 'LINE');
          grupa(8, e.warstwa);
          punkt(e.a);
          punkt(e.b, 1);
          break;
        case 'okrag':
          grupa(0, 'CIRCLE');
          grupa(8, e.warstwa);
          punkt(e.srodek);
          grupa(40, e.r);
          break;
        case 'lamana':
          grupa(0, 'POLYLINE');
          grupa(8, e.warstwa);
          grupa(66, 1);
          punkt([0, 0]);
          grupa(70, e.zamknieta ? 1 : 0);
          for (const p of e.punkty) {
            grupa(0, 'VERTEX');
            grupa(8, e.warstwa);
            punkt(p);
          }
          grupa(0, 'SEQEND');
          grupa(8, e.warstwa);
          break;
        case 'tekst':
          grupa(0, 'TEXT');
          grupa(8, e.warstwa);
          punkt(e.p);
          grupa(40, e.wysokosc);
          grupa(1, naAscii(e.tresc));

          if (e.kat) grupa(50, e.kat);
          grupa(7, STYL);
          if (e.wyrownanie && e.wyrownanie !== 'lewo') {
            grupa(72, e.wyrownanie === 'srodek' ? 1 : 2);
            punkt(e.p, 1);
          }
          break;
        default:
          e satisfies never;
      }
    }
  });
  grupa(0, 'EOF');
  return `${w.join('\r\n')}\r\n`;
}

export interface Zasieg {
  readonly min: Punkt2;
  readonly max: Punkt2;
}

const SZEROKOSC_ZNAKU = 0.62;

function rogiNapisu({ p: [x, y], wysokosc, tresc, wyrownanie = 'lewo', kat = 0 }: Extract<ElementRysunku, { typ: 'tekst' }>): Punkt2[] {
  const szerokosc = SZEROKOSC_ZNAKU * wysokosc * tresc.length;
  const od = { lewo: 0, srodek: -szerokosc / 2, prawo: -szerokosc }[wyrownanie];
  const [c, s] = [Math.cos((kat * Math.PI) / 180), Math.sin((kat * Math.PI) / 180)];

  return [[od, -0.25 * wysokosc], [od + szerokosc, -0.25 * wysokosc], [od, wysokosc], [od + szerokosc, wysokosc]].map(([u, v]): Punkt2 => [x + u! * c - v! * s, y + u! * s + v! * c]);
}

export function zasieg(elementy: readonly ElementRysunku[]): Zasieg {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const dodaj = ([x, y]: Punkt2, r = 0) => {
    [x0, y0, x1, y1] = [Math.min(x0, x - r), Math.min(y0, y - r), Math.max(x1, x + r), Math.max(y1, y + r)];
  };
  for (const e of elementy) {
    if (e.typ === 'linia') [e.a, e.b].forEach((p) => dodaj(p));
    else if (e.typ === 'lamana') e.punkty.forEach((p) => dodaj(p));
    else if (e.typ === 'okrag') dodaj(e.srodek, e.r);
    else rogiNapisu(e).forEach((p) => dodaj(p));
  }
  return Number.isFinite(x0) ? { min: [x0, y0], max: [x1, y1] } : { min: [0, 0], max: [0, 0] };
}
