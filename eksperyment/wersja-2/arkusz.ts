/**
 * Szybki algorytm jako arkusz Excela i jako kartka ze wzorami. Oba powstają z jednej listy, więc nie mogą się różnić.
 *   node eksperyment/wersja-2/arkusz.ts   zapisuje arkusz.xlsx i KARTKA.md
 * Dotyczy prostokąta z jedną warstwą prętów, podpartego na końcach. Plik XLSX składamy sami, bez bibliotek.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import type { Belka, Wynik } from '../../pakiety/uproszczony/src/szybki.ts';

/** `formula` w składni Excela, z nazwami w klamrach. */
interface Wiersz { nazwa: string; opis: string; jednostka: string; zrodlo: string; formula: string }

export const DANE: { nazwa: string; opis: string; jednostka: string; pole: keyof Belka; przyklad: number }[] = [
  { nazwa: 'b', opis: 'szerokość', jednostka: 'mm', pole: 'b', przyklad: 300 },
  { nazwa: 'h', opis: 'wysokość', jednostka: 'mm', pole: 'h', przyklad: 500 },
  { nazwa: 'fck', opis: 'beton, od C12/15 do C50/60', jednostka: 'MPa', pole: 'fck', przyklad: 30 },
  { nazwa: 'c', opis: 'otulina strzemienia', jednostka: 'mm', pole: 'c', przyklad: 25 },
  { nazwa: 'n1', opis: 'pręty dolne, sztuk', jednostka: '', pole: 'nDol', przyklad: 4 },
  { nazwa: 'fi1', opis: 'pręty dolne, średnica', jednostka: 'mm', pole: 'fiDol', przyklad: 20 },
  { nazwa: 'n2', opis: 'pręty górne, sztuk', jednostka: '', pole: 'nGora', przyklad: 2 },
  { nazwa: 'fi2', opis: 'pręty górne, średnica', jednostka: 'mm', pole: 'fiGora', przyklad: 12 },
  { nazwa: 'fis', opis: 'strzemiona, średnica', jednostka: 'mm', pole: 'fiStrz', przyklad: 8 },
  { nazwa: 'm', opis: 'strzemiona, ramion', jednostka: '', pole: 'ramiona', przyklad: 2 },
  { nazwa: 's', opis: 'strzemiona, rozstaw', jednostka: 'mm', pole: 'rozstaw', przyklad: 200 },
  { nazwa: 'L', opis: 'rozpiętość', jednostka: 'mm', pole: 'L', przyklad: 6000 },
  { nazwa: 'Mqp', opis: 'moment prawie stały w środku', jednostka: 'kNm', pole: 'Mqp', przyklad: 90 },
];

const w = (nazwa: string, formula: string, jednostka: string, zrodlo: string, opis: string): Wiersz => ({ nazwa, formula, jednostka, zrodlo, opis });
/** Dodatni pierwiastek a·x² + b·x = c. */
const pierwiastek = (a: string, b: string, c: string): string => `(SQRT((${b})^2+4*${a}*(${c}))-(${b}))/(2*${a})`;

export const CZESCI: { tytul: string; wiersze: Wiersz[] }[] = [
  { tytul: 'Pręty i materiały', wiersze: [
    w('As', '{n1}*PI()*{fi1}^2/4', 'mm²', 'pole prętów', 'pręty dolne'),
    w('A2', '{n2}*PI()*{fi2}^2/4', 'mm²', 'pole prętów', 'pręty górne'),
    w('Aw', 'PI()*{fis}^2/4/{s}*500/1.15', 'N/mm', '6.2.3', 'jedno ramię strzemion na 1 mm belki razy f_ywd'),
    w('d', '{h}-{c}-{fis}-{fi1}/2', 'mm', '6.1', 'od góry do prętów dolnych'),
    w('d2', '{c}+{fis}+{fi2}/2', 'mm', '6.1', 'od góry do prętów górnych'),
    w('fcd', '{fck}/1.4', 'MPa', '3.1.6, NA.2.2', 'beton'),
    w('fyd', '500/1.15', 'MPa', '3.2.7', 'stal'),
    w('nufcd', '0.6*(1-{fck}/250)*{fcd}', 'MPa', '(6.6N)', 'beton w krzyżulcach'),
    w('fctm', '0.3*{fck}^(2/3)', 'MPa', 'tabl. 3.1', 'beton na rozciąganie'),
    w('Ecm', '22000*(({fck}+8)/10)^0.3', 'MPa', 'tabl. 3.1', 'moduł betonu'),
  ] },
  { tytul: 'Zginanie', wiersze: [
    w('Nc', '17/21*{b}*{fcd}', 'N/mm', '(3.17)', 'siła w betonie na 1 mm strefy ściskanej'),
    w('A2n', 'IF({s}<=15*{fi2},{A2}*(1-{fcd}/{fyd}),0)', 'mm²', '9.2.1.2(3)', 'pręty górne w ściskaniu, bez wypartego betonu'),
    w('xp', `MIN(({As}+{A2})*{fyd}/{Nc},MAX(({As}-{A2n})*{fyd}/{Nc},${pierwiastek('{Nc}', '700*{A2n}-{As}*{fyd}', '700*{A2n}*{d2}')},${pierwiastek('{Nc}', '700*{A2}-{As}*{fyd}', '700*{A2}*{d2}')}))`, 'mm', '6.1(2)', 'oś obojętna, gdy pręty dolne płyną'),
    w('xs', `MIN(${pierwiastek('{Nc}', '700*{As}-{A2}*{fyd}', '700*{As}*{d}')},MAX(${pierwiastek('{Nc}', '700*{As}+{A2n}*{fyd}', '700*{As}*{d}')},${pierwiastek('{Nc}', '700*({As}+{A2n})', '700*({As}*{d}+{A2n}*{d2})')},${pierwiastek('{Nc}', '700*({As}+{A2})', '700*({As}*{d}+{A2}*{d2})')}))`, 'mm', '6.1(2)', 'oś obojętna, gdy pręty dolne są sprężyste'),
    w('x', 'MIN({xp},{xs})', 'mm', '6.1', 'prawdziwa jest mniejsza'),
    w('s1', 'MIN({fyd},700*({d}-{x})/{x})', 'MPa', '3.2.7', 'naprężenie w prętach dolnych'),
    w('s2', 'MAX(-{fyd},MIN({fyd},700*({x}-{d2})/{x}))', 'MPa', '3.2.7', 'naprężenie w prętach górnych, ściskanie dodatnie'),
    w('MRd', '({As}*{s1}*{d}-99/238*{Nc}*{x}^2-IF({s2}<0,{A2},{A2n})*{s2}*{d2})/10^6', 'kNm', '6.1', 'NOŚNOŚĆ NA ZGINANIE'),
  ] },
  { tytul: 'Ścinanie', wiersze: [
    w('ctV', 'MIN(2,MAX(1,SQRT(MAX(0,{b}*{nufcd}/({m}*{Aw})-1))))', '', '6.2.3(2), NA.2.5', 'ctg θ, który zrównuje strzemiona z betonem'),
    w('VRds', '0.9*{d}*{m}*{Aw}*{ctV}/1000', 'kN', '(6.8)', 'strzemiona'),
    w('VRdmax', '0.9*{d}*{b}*{nufcd}/({ctV}+1/{ctV})/1000', 'kN', '(6.9)', 'krzyżulce'),
    w('k', 'MIN(2,1+SQRT(200/{d}))', '', '6.2.2(1)', 'wpływ wysokości'),
    w('VRdc', 'MAX(0.18/1.4*{k}*(100*MIN(0.02,{As}/({b}*{d}))*{fck})^(1/3),0.035*{k}^1.5*SQRT({fck}))*{b}*{d}/1000', 'kN', '(6.2.a), (6.2.b)', 'sam beton'),
    w('VRd', 'MAX({VRdc},MIN({VRds},{VRdmax}))', 'kN', '6.2.1', 'NOŚNOŚĆ NA ŚCINANIE'),
  ] },
  { tytul: 'Samo skręcanie', wiersze: [
    w('tef', 'MAX({b}*{h}/(2*({b}+{h})),2*({h}-{d}),2*{d2})', 'mm', '6.3.2(1)', 'grubość ścianki rury'),
    w('Ak', 'MAX(0,{b}-{tef})*MAX(0,{h}-{tef})', 'mm²', '6.3.2(1)', 'pole w środku rury'),
    w('pas', 'MIN({As},{A2})*{fyd}/MAX(1,{b}+{h}-2*{tef})', 'N/mm', '(6.28)', 'słabszy pas prętów podłużnych'),
    w('ctT', 'MIN(2,MAX(1,SQRT(MIN(MAX(0,{nufcd}*{tef}/{Aw}-1),{pas}/{Aw}))))', '', '6.3.2(2)', 'ctg θ'),
    w('TRd', '2*{Ak}*MAX(0.7*{fctm}/1.4*{tef},MIN({nufcd}*{tef}/({ctT}+1/{ctT}),{Aw}*{ctT},{pas}/{ctT}))/10^6', 'kNm', '(6.26), (6.28), (6.30), (6.31)', 'NOŚNOŚĆ NA SKRĘCANIE'),
  ] },
  { tytul: 'Pełzanie, skurcz i sztywność', wiersze: [
    w('h0', '{b}*{h}/({b}+{h})', 'mm', '(B.6)', 'miarodajny wymiar'),
    w('a', 'MIN(1,35/({fck}+8))', '', '(B.8c)', 'poprawka dla mocnego betonu'),
    w('phi', '(1+5/{h0}^(1/3)*{a}^0.7)*{a}^0.2*16.8/SQRT({fck}+8)/(0.1+28^0.2)', '', '(B.1) do (B.5)', 'pełzanie końcowe, wilgotność 50%, obciążenie po 28 dniach'),
    w('ae', '200000*(1+{phi})/{Ecm}', '', '(7.20)', 'stal wobec betonu po latach'),
    w('a0', '200000/{Ecm}-1', '', '7.4.3', 'stal wobec betonu zaraz po obciążeniu, mniej 1'),
    w('ecs', '(MIN(1,MAX(1.15-0.0015*{h0},1.05-0.001*{h0},0.825-0.00025*{h0},0.7))*0.85*660*EXP(-0.012*({fck}+8))*1.55*0.875+2.5*({fck}-10))/10^6', '', '(3.8) do (3.12), (B.11)', 'skurcz końcowy'),
    w('S', '{As}*{d}+{A2}*{d2}', 'mm³', 'statyka', 'pręty razy odległość od góry'),
    w('J', '{As}*{d}^2+{A2}*{d2}^2', 'mm⁴', 'statyka', 'pręty razy kwadrat odległości'),
    w('y0', '({b}*{h}^2/2+{a0}*{S})/({b}*{h}+{a0}*({As}+{A2}))', 'mm', '7.4.3', 'środek przekroju bez rys zaraz po obciążeniu'),
    w('Mcr', '{fctm}*({b}*{h}^3/3+{a0}*{J}-({b}*{h}^2/2+{a0}*{S})*{y0})/({h}-{y0})/10^6', 'kNm', '7.4.3(3)', 'MOMENT RYSUJĄCY'),
    w('y1', '({b}*{h}^2/2+({ae}-1)*{S})/({b}*{h}+({ae}-1)*({As}+{A2}))', 'mm', '7.4.3', 'środek przekroju bez rys po latach'),
    w('I1', '{b}*{h}^3/3+({ae}-1)*{J}-({b}*{h}^2/2+({ae}-1)*{S})*{y1}', 'mm⁴', '7.4.3', 'przekrój bez rys'),
    w('x2', pierwiastek('({b}/2)', '{ae}*{As}+({ae}-1)*{A2}', '{ae}*{As}*{d}+({ae}-1)*{A2}*{d2}'), 'mm', '7.4.3', 'oś obojętna w rysie'),
    w('I2', '{b}*{x2}^3/3+{ae}*{As}*({d}-{x2})^2+({ae}-1)*{A2}*({x2}-{d2})^2', 'mm⁴', '7.4.3', 'przekrój w rysie'),
  ] },
  { tytul: 'Rysa', wiersze: [
    w('ss', '{ae}*{Mqp}*10^6*({d}-{x2})/{I2}', 'MPa', '7.3.4', 'naprężenie w prętach'),
    w('hc', 'MIN(2.5*({h}-{d}),({h}-{x2})/3,{h}/2)', 'mm', '7.3.2(3)', 'pas betonu, który pręty wciągają do pracy'),
    w('ro', '{As}/({b}*{hc})', '', '(7.10)', 'zbrojenie tego pasa'),
    w('sr', 'IF(({b}-2*({c}+{fis})-{fi1})/({n1}-1)>5*({c}+{fis}+{fi1}/2),1.3*({h}-{x2}),3.4*({c}+{fis})+0.17*{fi1}/{ro})', 'mm', '(7.11), (7.14)', 'największy rozstaw rys'),
    w('wk', 'IF({Mqp}<={Mcr},0,IF({h}-{d}>{hc},1.3*({h}-{x2})^2*{ss}/({d}-{x2}),{sr}*MAX({ss}-0.4*{fctm}*(1/{ro}+200000/{Ecm}),0.6*{ss}))/200000)', 'mm', '(7.8), (7.9)', 'SZEROKOŚĆ RYSY'),
  ] },
  { tytul: 'Ugięcie', wiersze: [
    w('u', 'MIN(1,{Mcr}/{Mqp})', '', '7.4.3', 'moment rysujący przez moment w środku'),
    w('z', 'SQRT(1-{u})', '', 'M(ξ) = M·(1 − ξ²)', 'zarysowana część połowy belki'),
    w('cM', '{z}-{z}^2/2-{z}^3/3+{z}^4/4-0.5*{u}^2*LN(1+{z})', '', 'całka z (7.18), (7.19)', 'udział rys w ugięciu od momentu'),
    w('cS', '{z}-{z}^2/2-0.5*{u}^2*(LN(1+{z})/2-LN({u})/4+{z}/(2+2*{z}))', '', 'całka z (7.18), (7.19)', 'udział rys w ugięciu od skurczu'),
    w('fM', '{L}^2*{ae}*{Mqp}*10^6*(5/48/{I1}+(1/{I2}-1/{I1})*{cM}/4)/200000', 'mm', '(7.18)', 'od obciążenia'),
    w('fS', '{L}^2*{ecs}*{ae}*(({S}-({As}+{A2})*{y1})/{I1}*(1/8-{cS}/4)+({S}-({As}+{A2})*{x2})/{I2}*{cS}/4)', 'mm', '(7.21)', 'od skurczu'),
    w('f', 'MAX(ABS({fM}+{fS}),ABS(0.7125*{fM}+0.75*{fS}))', 'mm', '7.4.3', 'UGIĘCIE'),
  ] },
];
const WYNIKI = { MRd: 'MRd', VRd: 'VRd', TRd: 'TRd', wk: 'wk', f: 'f' } as const satisfies Record<keyof Wynik, string>;

/** Wartości wszystkich wierszy, policzone z tych samych formuł co w arkuszu. */
export function policzArkusz(dane: Readonly<Record<string, number>>): Record<string, number> {
  const v: Record<string, number> = { ...dane };
  for (const { nazwa, formula } of CZESCI.flatMap((c) => c.wiersze)) v[nazwa] = FUNKCJE.get(nazwa) ? FUNKCJE.get(nazwa)!(v) : skompiluj(nazwa, formula)(v);
  return v;
}
const FUNKCJE = new Map<string, (v: Record<string, number>) => number>();
function skompiluj(nazwa: string, formula: string): (v: Record<string, number>) => number {
  const js = formula.replace(/\{(\w+)\}/g, 'v.$1').replaceAll('^', '**').replaceAll('PI()', 'Math.PI').replace(/\bIF\(/g, 'jesli(')
    .replace(/\b(SQRT|MIN|MAX|ABS|EXP)\(/g, (_, f: string) => `Math.${f.toLowerCase()}(`).replace(/\bLN\(/g, 'Math.log(');
  // Formuły są w tym pliku, nie przychodzą z zewnątrz.
  // eslint-disable-next-line no-new-func
  const f = new Function('v', 'jesli', `return ${js};`) as (v: Record<string, number>, jesli: (c: boolean, a: number, b: number) => number) => number;
  const gotowa = (v: Record<string, number>): number => f(v, (c, a, b) => (c ? a : b));
  FUNKCJE.set(nazwa, gotowa);
  return gotowa;
}
export const zArkusza = (b: Belka): Wynik => {
  const v = policzArkusz(Object.fromEntries(DANE.map((d) => [d.nazwa, b[d.pole] as number])));
  return Object.fromEntries(Object.entries(WYNIKI).map(([pole, nazwa]) => [pole, v[nazwa]!])) as unknown as Wynik;
};

// --- XLSX ---

const xml = (t: string): string => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
/** Archiwum ZIP bez kompresji: tyle wystarcza Excelowi. Data jest stała, więc ten sam arkusz to ten sam plik. */
function zip(pliki: Record<string, string>): Buffer {
  const [lokalne, spis]: [Buffer[], Buffer[]] = [[], []];
  let gdzie = 0;
  for (const [nazwa, tresc] of Object.entries(pliki)) {
    const [n, t] = [Buffer.from(nazwa), Buffer.from(tresc)];
    const wspolne = Buffer.alloc(26);
    wspolne.writeUInt16LE(20, 0);
    wspolne.writeUInt16LE(0x0800, 2);
    wspolne.writeUInt16LE(0x5c21, 8);
    wspolne.writeUInt32LE(crc32(t), 10);
    wspolne.writeUInt32LE(t.length, 14);
    wspolne.writeUInt32LE(t.length, 18);
    wspolne.writeUInt16LE(n.length, 22);
    const naglowek = Buffer.concat([Buffer.from('PK\x03\x04'), wspolne, n, t]);
    const koniec = Buffer.alloc(14);
    koniec.writeUInt32LE(gdzie, 10);
    spis.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00'), wspolne, koniec, n]));
    lokalne.push(naglowek);
    gdzie += naglowek.length;
  }
  const stopka = Buffer.alloc(22);
  stopka.write('PK\x05\x06', 'latin1');
  stopka.writeUInt16LE(spis.length, 8);
  stopka.writeUInt16LE(spis.length, 10);
  stopka.writeUInt32LE(Buffer.concat(spis).length, 12);
  stopka.writeUInt32LE(gdzie, 16);
  return Buffer.concat([...lokalne, ...spis, stopka]);
}

function xlsx(): Buffer {
  const wartosci = policzArkusz(Object.fromEntries(DANE.map((d) => [d.nazwa, d.przyklad])));
  const wiersze: string[] = [];
  const adres: Record<string, string> = {};
  const tekst = (kol: string, nr: number, t: string, styl = 0): string => `<c r="${kol}${nr}" s="${styl}" t="inlineStr"><is><t>${xml(t)}</t></is></c>`;
  const dodaj = (komorki: (nr: number) => string): void => { wiersze.push(`<row r="${wiersze.length + 1}">${komorki(wiersze.length + 1)}</row>`); };
  dodaj((nr) => tekst('A', nr, 'Belka żelbetowa, prostokąt podparty na końcach, obciążenie równomierne, stal B500', 1));
  dodaj((nr) => tekst('A', nr, 'Zmieniaj tylko żółte pola. Wzory według PN-EN 1992-1-1 z polskim załącznikiem. To szacunek, a nie projekt.'));
  dodaj((nr) => ['Symbol', 'Wartość', 'Jednostka', 'Co to jest', 'Skąd'].map((t, i) => tekst('ABCDE'[i]!, nr, t, 1)).join(''));
  for (const d of DANE) dodaj((nr) => { adres[d.nazwa] = `$B$${nr}`; return `${tekst('A', nr, d.nazwa)}<c r="B${nr}" s="2"><v>${d.przyklad}</v></c>${tekst('C', nr, d.jednostka)}${tekst('D', nr, d.opis)}${tekst('E', nr, 'dane')}`; });
  for (const { tytul, wiersze: lista } of CZESCI) {
    dodaj((nr) => tekst('A', nr, tytul, 1));
    for (const q of lista) dodaj((nr) => {
      adres[q.nazwa] = `$B$${nr}`;
      const wynik = Object.values(WYNIKI).some((n) => n === q.nazwa);
      const formula = q.formula.replace(/\{(\w+)\}/g, (_, n: string) => adres[n]!);
      return `${tekst('A', nr, q.nazwa, wynik ? 1 : 0)}<c r="B${nr}" s="${wynik ? 3 : 0}"><f>${xml(formula)}</f><v>${wartosci[q.nazwa]}</v></c>${tekst('C', nr, q.jednostka)}${tekst('D', nr, q.opis)}${tekst('E', nr, q.zrodlo)}`;
    });
  }
  const g = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const m = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const o = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const paczka = 'http://schemas.openxmlformats.org/package/2006';
  const typ = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip({
    '[Content_Types].xml': `${g}<Types xmlns="${paczka}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${typ}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${typ}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${typ}.styles+xml"/></Types>`,
    '_rels/.rels': `${g}<Relationships xmlns="${paczka}/relationships"><Relationship Id="rId1" Type="${o}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${g}<workbook xmlns="${m}" xmlns:r="${o}"><sheets><sheet name="Belka" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels': `${g}<Relationships xmlns="${paczka}/relationships"><Relationship Id="rId1" Type="${o}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${o}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${g}<styleSheet xmlns="${m}"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.000"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2B3"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" applyFont="1"/><xf fillId="2" applyFill="1"/><xf numFmtId="164" fontId="1" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${g}<worksheet xmlns="${m}"><cols><col min="1" max="1" width="10" customWidth="1"/><col min="2" max="2" width="16" customWidth="1"/><col min="3" max="3" width="11" customWidth="1"/><col min="4" max="4" width="62" customWidth="1"/><col min="5" max="5" width="34" customWidth="1"/></cols><sheetData>${wiersze.join('')}</sheetData></worksheet>`,
  });
}

// --- Kartka ---

const NAZWY: Record<string, string> = { fi1: 'φ₁', fi2: 'φ₂', fis: 'φ_s', n1: 'n₁', n2: 'n₂', fck: 'f_ck', As: 'A_s', A2: 'A_s2', Aw: 'a_w', d2: 'd₂', fcd: 'f_cd', fyd: 'f_yd', nufcd: 'νf_cd', fctm: 'f_ctm', Ecm: 'E_cm', Nc: 'N_c', A2n: 'A′_s2', xp: 'x_p', xs: 'x_s', s1: 'σ₁', s2: 'σ₂', MRd: 'M_Rd', ctV: 'ctg_V', VRds: 'V_Rd,s', VRdmax: 'V_Rd,max', VRdc: 'V_Rd,c', VRd: 'V_Rd', tef: 't_ef', Ak: 'A_k', ctT: 'ctg_T', TRd: 'T_Rd', h0: 'h₀', phi: 'φ_∞', ae: 'α_e', a0: 'α₀', ecs: 'ε_cs', y0: 'y₀', Mcr: 'M_cr', y1: 'y_I', I1: 'I_I', x2: 'x_II', I2: 'I_II', ss: 'σ_s', hc: 'h_c,ef', ro: 'ρ', sr: 's_r,max', wk: 'w_k', cM: 'c_M', cS: 'c_S', fM: 'f_M', fS: 'f_S', Mqp: 'M_qp' };
const ladnie = (n: string): string => NAZWY[n] ?? n;
const pl = (v: number): string => (v === 0 ? '0' : Math.abs(v) >= 1e6 || Math.abs(v) < 1e-3 ? v.toExponential(3) : String(Number(v.toPrecision(4)))).replace('.', ',');
function kartka(): string {
  const v = policzArkusz(Object.fromEntries(DANE.map((d) => [d.nazwa, d.przyklad])));
  const wzor = (f: string): string => f.replace(/\{(\w+)\}/g, (_, n: string) => ladnie(n)).replaceAll('SQRT', '√').replaceAll('PI()', 'π').replaceAll('*', '·').replaceAll('MIN(', 'min(').replaceAll('MAX(', 'max(')
    .replaceAll('IF(', 'jeśli(').replaceAll('LN(', 'ln(').replaceAll('EXP(', 'exp(').replaceAll('ABS(', 'abs(').replaceAll(',', '; ').replace(/(\d)\.(\d)/g, '$1,$2').replaceAll('_Rd; ', '_Rd,').replaceAll('h_c; ef', 'h_c,ef').replaceAll('s_r; max', 's_r,max');
  return `# Belka na kartce

Te same wzory co w szybkim algorytmie i w [arkusz.xlsx](arkusz.xlsx). Prostokąt z jedną warstwą prętów, podparty na końcach, obciążenie równomierne, stal B500, beton do C50/60.
Liczymy w N, mm i MPa, a momenty podajemy w kNm. \`jeśli(warunek; tak; nie)\`. Tabele i liczby wpisuje \`node eksperyment/wersja-2/arkusz.ts\`.

Przykład: ${DANE.map((d) => `${ladnie(d.nazwa)} = ${pl(d.przyklad)}${d.jednostka ? ` ${d.jednostka}` : ''}`).join(', ')}.

${CZESCI.map(({ tytul, wiersze }) => `## ${tytul}\n\n| Symbol | Wzór | W przykładzie | Skąd | Co to jest |\n| --- | --- | ---: | --- | --- |\n${wiersze.map((q) => `| ${ladnie(q.nazwa)} | \`${wzor(q.formula)}\` | ${pl(v[q.nazwa]!)} ${q.jednostka} | ${q.zrodlo} | ${q.opis} |`).join('\n')}`).join('\n\n')}
`;
}

export const pliki = (): { arkusz: Buffer; kartka: string } => ({ arkusz: xlsx(), kartka: kartka() });

if (import.meta.main) {
  const { arkusz, kartka: tekst } = pliki();
  writeFileSync(join(import.meta.dirname, 'arkusz.xlsx'), arkusz);
  writeFileSync(join(import.meta.dirname, 'KARTKA.md'), tekst);
}
