const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

export const GLOWA_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const KROJ = 'Calibri';

const SZARY = '595959';

const LINIA_TABELI = 'BFBFBF';

interface StylAkapitu {
  readonly id: string;
  readonly nazwa: string;
  readonly polpunktow: number;
  readonly przed: number;
  readonly po: number;
  readonly poziom?: number;
  readonly gruby?: boolean;
  readonly razemZNastepnym?: boolean;
  readonly wciecie?: number;
  readonly szary?: boolean;
  readonly srodek?: boolean;
  readonly nastepny?: string;
}

const STYLE: readonly StylAkapitu[] = [
  { id: 'Heading1', nazwa: 'heading 1', polpunktow: 32, przed: 360, po: 120, poziom: 0, gruby: true, razemZNastepnym: true, nastepny: 'Normal' },
  { id: 'Heading2', nazwa: 'heading 2', polpunktow: 26, przed: 280, po: 100, poziom: 1, gruby: true, razemZNastepnym: true, nastepny: 'Normal' },
  { id: 'Heading3', nazwa: 'heading 3', polpunktow: 22, przed: 200, po: 80, poziom: 2, gruby: true, razemZNastepnym: true, nastepny: 'Normal' },
  { id: 'Caption', nazwa: 'caption', polpunktow: 20, przed: 60, po: 200, szary: true, nastepny: 'Normal' },
  { id: 'ListBullet', nazwa: 'List Bullet', polpunktow: 22, przed: 0, po: 60 },
  { id: 'Rysunek', nazwa: 'Rysunek', polpunktow: 22, przed: 120, po: 60, razemZNastepnym: true, nastepny: 'Caption' },
  { id: 'Wzor', nazwa: 'Wzór', polpunktow: 22, przed: 40, po: 120, wciecie: 284, nastepny: 'Normal' },
  { id: 'Komorka', nazwa: 'Tekst tabeli', polpunktow: 20, przed: 30, po: 30 },
  { id: 'Dopisek', nazwa: 'Dopisek', polpunktow: 20, przed: 60, po: 160, szary: true, nastepny: 'Normal' },
  { id: 'Header', nazwa: 'header', polpunktow: 18, przed: 0, po: 0, szary: true },
  { id: 'Footer', nazwa: 'footer', polpunktow: 18, przed: 0, po: 0, szary: true },
];

function stylAkapitu(s: StylAkapitu): string {
  const akapit = [
    s.razemZNastepnym ? '<w:keepNext/>' : '', s.razemZNastepnym && s.poziom !== undefined ? '<w:keepLines/>' : '', s.id === 'ListBullet' ? '<w:numPr><w:numId w:val="1"/></w:numPr>' : '',
    `<w:spacing w:before="${s.przed}" w:after="${s.po}"/>`, s.wciecie === undefined ? '' : `<w:ind w:left="${s.wciecie}"/>`, s.poziom === undefined ? '' : `<w:outlineLvl w:val="${s.poziom}"/>`,
  ].join('');

  return `<w:style w:type="paragraph" w:styleId="${s.id}"><w:name w:val="${s.nazwa}"/><w:basedOn w:val="Normal"/>${s.nastepny ? `<w:next w:val="${s.nastepny}"/>` : ''}<w:qFormat/><w:pPr>${akapit}</w:pPr><w:rPr>${s.gruby ? '<w:b/>' : ''}${s.szary ? `<w:color w:val="${SZARY}"/>` : ''}<w:sz w:val="${s.polpunktow}"/></w:rPr></w:style>`;
}

const linia = (bok: string, grubosc = 4): string => `<w:${bok} w:val="single" w:sz="${grubosc}" w:space="0" w:color="${LINIA_TABELI}"/>`;

export const STYLE_XML = `${GLOWA_XML}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${KROJ}" w:hAnsi="${KROJ}" w:eastAsia="${KROJ}" w:cs="${KROJ}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="pl-PL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>${STYLE.map(stylAkapitu).join('')}<w:style w:type="table" w:customStyle="1" w:styleId="TabelaObliczen"><w:name w:val="Tabela obliczeń"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders>${linia('top', 8)}${linia('bottom', 8)}${linia('insideH')}</w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;

export const NUMEROWANIE_XML = `${GLOWA_XML}<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="240"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;

export const USTAWIENIA_XML = `${GLOWA_XML}<w:settings xmlns:w="${W}" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><w:zoom w:percent="100"/><w:defaultTabStop w:val="708"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><m:mathPr><m:mathFont m:val="Cambria Math"/><m:brkBin m:val="before"/><m:brkBinSub m:val="--"/><m:smallFrac m:val="0"/><m:dispDef/><m:lMargin m:val="0"/><m:rMargin m:val="0"/><m:defJc m:val="left"/><m:wrapIndent m:val="1440"/><m:intLim m:val="subSup"/><m:naryLim m:val="subSup"/></m:mathPr><w:themeFontLang w:val="pl-PL"/><w:decimalSymbol w:val=","/><w:listSeparator w:val=";"/></w:settings>`;
