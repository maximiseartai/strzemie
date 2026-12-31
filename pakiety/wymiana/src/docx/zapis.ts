import { doXml, spakuj, type Bajty } from '../zip.ts';
import type { Blok, DokumentWorda, Komorka, Napis, Rysunek, Wtret } from './model.ts';
import { GLOWA_XML, NUMEROWANIE_XML, STYLE_XML, USTAWIENIA_XML } from './style.ts';
import type { KawalekWzoru } from './wzory.ts';

const PRZESTRZENIE = [
  ['w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'], ['r', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'], ['m', 'http://schemas.openxmlformats.org/officeDocument/2006/math'],
  ['wp', 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'], ['a', 'http://schemas.openxmlformats.org/drawingml/2006/main'], ['pic', 'http://schemas.openxmlformats.org/drawingml/2006/picture'],
] as const;

const XMLNS = PRZESTRZENIE.map(([skrot, adres]) => `xmlns:${skrot}="${adres}"`).join(' ');

const TWIPOW_NA_MM = 1440 / 25.4;

const EMU_NA_MM = 36_000;

const STRONA_MM = { szerokosc: 210, wysokosc: 297, gora: 25, dol: 20, lewy: 20, prawy: 20 } as const;

export const SZEROKOSC_TRESCI_MM = STRONA_MM.szerokosc - STRONA_MM.lewy - STRONA_MM.prawy;

const NAJWYZSZY_RYSUNEK_MM = STRONA_MM.wysokosc - STRONA_MM.gora - STRONA_MM.dol - 20;

const twipy = (mm: number): number => Math.round(mm * TWIPOW_NA_MM);

function napis({ tekst, gruby, pochyly, szary, poziom }: Napis): string {
  const cechy = `${gruby ? '<w:b/>' : ''}${pochyly ? '<w:i/>' : ''}${szary ? '<w:color w:val="595959"/>' : ''}${poziom ? `<w:vertAlign w:val="${poziom === 'dol' ? 'subscript' : 'superscript'}"/>` : ''}`;

  return tekst === '' ? '' : `<w:r>${cechy ? `<w:rPr>${cechy}</w:rPr>` : ''}<w:t xml:space="preserve">${doXml(tekst)}</w:t></w:r>`;
}

const wzorXml = (wzor: readonly KawalekWzoru[]): string => `<m:oMath>${wzor.map((k) => k.xml).join('')}</m:oMath>`;

const wtret = (w: Wtret): string => ('tekst' in w ? napis(w) : 'wzor' in w ? wzorXml(w.wzor) : '<w:r><w:br/></w:r>');

const wtrety = (tresc: readonly Wtret[]): string => tresc.map(wtret).join('');

const akapit = (styl: string | null, tresc: string, dodatki = ''): string => `<w:p>${styl || dodatki ? `<w:pPr>${styl ? `<w:pStyle w:val="${styl}"/>` : ''}${dodatki}</w:pPr>` : ''}${tresc}</w:p>`;

const RAZEM_Z_NASTEPNYM = '<w:keepNext/>';

const wzorWAkapicie = (wzor: readonly KawalekWzoru[], ostatni: boolean): string => akapit('Wzor', `<m:oMathPara><m:oMathParaPr><m:jc m:val="left"/></m:oMathParaPr>${wzorXml(wzor)}</m:oMathPara>`, ostatni ? '' : RAZEM_Z_NASTEPNYM);

const LICZBA = /^[−–-]?[\d\s,.]*\d|^–$/;

const tekstKomorki = ({ tresc }: Komorka): string => tresc.map((w) => ('tekst' in w ? w.tekst : 'wzor' in w ? '' : ' ')).join('').trim();

function kolumnyZLiczbami(wiersze: readonly (readonly Komorka[])[]): boolean[] {
  const ile = Math.max(0, ...wiersze.map((w) => w.reduce((s, k) => s + k.kolumn, 0)));
  const liczb = Array.from({ length: ile }, () => 0);

  for (const wiersz of wiersze) {
    let kolumna = 0;

    for (const k of wiersz) {
      const tekst = tekstKomorki(k);

      if (!k.naglowek && tekst !== '') liczb[kolumna]! += LICZBA.test(tekst) ? 1 : -1;
      kolumna += k.kolumn;
    }
  }

  return liczb.map((n) => n > 0);
}

const TWIPOW_NA_ZNAK = 106;

const ODSTEP_KOMORKI_TWIPY = 170;

const wierszeKomorki = ({ tresc }: Komorka): string[] => tresc.map((w) => ('tekst' in w ? w.tekst : 'wzor' in w ? 'x'.repeat(Math.ceil(w.wzor.reduce((s, k) => s + k.znakow, 0))) : '\n')).join('').split('\n');

const najdluzszy = (napisy: readonly string[]): number => napisy.reduce((naj, t) => Math.max(naj, t.trim().length), 0);

const wTwipach = (znakow: readonly number[]): number[] => znakow.map((n) => n * TWIPOW_NA_ZNAK + ODSTEP_KOMORKI_TWIPY);

const suma = (t: readonly number[]): number => t.reduce((s, v) => s + v, 0);

export function szerokosciKolumn(wiersze: readonly (readonly Komorka[])[], dostepna: number): number[] {
  const ile = Math.max(1, ...wiersze.map((w) => w.reduce((s, k) => s + k.kolumn, 0)));
  const [najmniej, chce] = [Array.from({ length: ile }, () => 1), Array.from({ length: ile }, () => 1)];

  for (const wiersz of wiersze) {
    let kolumna = 0;

    for (const k of wiersz) {
      if (k.kolumn === 1) {
        const napisy = wierszeKomorki(k);
        najmniej[kolumna] = Math.max(najmniej[kolumna]!, najdluzszy(napisy.flatMap((t) => t.split(' '))));
        chce[kolumna] = Math.max(chce[kolumna]!, najdluzszy(napisy));
      }

      kolumna += k.kolumn;
    }
  }

  const [min, max] = [wTwipach(najmniej), wTwipach(chce)];
  const wolne = dostepna - suma(min);

  if (suma(max) <= dostepna || wolne <= 0) return (wolne <= 0 ? min : max).map((v, _, t) => Math.floor((v * dostepna) / suma(t)));

  return min.map((v, i) => Math.floor(v + (wolne * (max[i]! - v)) / (suma(max) - suma(min))));
}

function tabela({ wiersze, wierszyNaglowka }: Extract<Blok, { rodzaj: 'tabela' }>): string {
  const liczbowe = kolumnyZLiczbami(wiersze.slice(wierszyNaglowka));
  const szerokosci = szerokosciKolumn(wiersze, twipy(SZEROKOSC_TRESCI_MM));

  const wierszeXml = wiersze.map((wiersz, i) => {
    const wNaglowku = i < wierszyNaglowka;
    let kolumna = 0;

    const komorki = wiersz.map((k) => {
      const doPrawej = liczbowe[kolumna + k.kolumn - 1] && !(k.naglowek && !wNaglowku);
      const szerokosc = suma(szerokosci.slice(kolumna, kolumna + k.kolumn));
      kolumna += k.kolumn;

      return `<w:tc><w:tcPr><w:tcW w:w="${szerokosc}" w:type="dxa"/>${k.kolumn > 1 ? `<w:gridSpan w:val="${k.kolumn}"/>` : ''}${wNaglowku ? '<w:vAlign w:val="bottom"/>' : ''}</w:tcPr>${akapit('Komorka', wtrety(wNaglowku ? k.tresc.map((w) => ('tekst' in w ? { ...w, gruby: true } : w)) : k.tresc), `${wNaglowku ? RAZEM_Z_NASTEPNYM : ''}${doPrawej ? '<w:jc w:val="right"/>' : ''}`)}</w:tc>`;
    }).join('');

    return `<w:tr><w:trPr><w:cantSplit/>${wNaglowku ? '<w:tblHeader/>' : ''}</w:trPr>${komorki}</w:tr>`;
  }).join('');

  return `<w:tbl><w:tblPr><w:tblStyle w:val="TabelaObliczen"/><w:tblW w:w="5000" w:type="pct"/><w:tblLayout w:type="autofit"/></w:tblPr><w:tblGrid>${szerokosci.map((v) => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>${wierszeXml}</w:tbl>${akapit(null, '', '<w:spacing w:after="60" w:line="120" w:lineRule="exact"/>')}`;
}

function rysunek(r: Rysunek, nr: number): string {
  const skala = Math.min(1, SZEROKOSC_TRESCI_MM / r.szerokoscMm, NAJWYZSZY_RYSUNEK_MM / r.wysokoscMm);
  const wymiary = `cx="${Math.round(r.szerokoscMm * skala * EMU_NA_MM)}" cy="${Math.round(r.wysokoscMm * skala * EMU_NA_MM)}"`;
  const nazwa = `name="Rysunek ${nr}" descr="${doXml(r.opis)}"`;
  const obraz = `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${wymiary}/><wp:docPr id="${nr}" ${nazwa}/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${nr}" ${nazwa}/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="obraz${nr}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${wymiary}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
  const podpis = `<w:r><w:t xml:space="preserve">Rys. </w:t></w:r><w:fldSimple w:instr=" SEQ Rys. \\* ARABIC "><w:r><w:t>${nr}</w:t></w:r></w:fldSimple>${napis({ tekst: `. ${r.podpis ?? r.opis}` })}`;

  return akapit('Rysunek', `<w:r>${obraz}</w:r>`) + akapit('Caption', podpis);
}

function blok(b: Blok, nrRysunku: number, nastepny: Blok | undefined): string {
  switch (b.rodzaj) {
    case 'naglowek': return akapit(`Heading${b.poziom}`, wtrety(b.tresc), b.odNowejStrony ? '<w:pageBreakBefore/>' : '');
    case 'akapit': return akapit(b.szary ? 'Dopisek' : null, wtrety(b.tresc), nastepny?.rodzaj === 'wzor' ? RAZEM_Z_NASTEPNYM : '');
    case 'lista': return b.punkty.map((p) => akapit('ListBullet', wtrety(p))).join('');
    case 'tabela': return tabela(b);
    case 'wzor': return b.wiersze.map((w, i) => wzorWAkapicie(w, i === b.wiersze.length - 1)).join('');
    case 'rysunek': return rysunek(b, nrRysunku);
    default: return b satisfies never;
  }
}

function dokumentXml(bloki: readonly Blok[]): string {
  const numery = new Map(bloki.flatMap((b) => (b.rodzaj === 'rysunek' ? [b] : [])).map((b, i) => [b, i + 1]));
  const { szerokosc, wysokosc, gora, dol, lewy, prawy } = STRONA_MM;

  return `${GLOWA_XML}<w:document ${XMLNS}><w:body>${bloki.map((b, i) => blok(b, b.rodzaj === 'rysunek' ? numery.get(b)! : 0, bloki[i + 1])).join('')}<w:sectPr><w:headerReference w:type="default" r:id="naglowek"/><w:footerReference w:type="default" r:id="stopka"/><w:pgSz w:w="${twipy(szerokosc)}" w:h="${twipy(wysokosc)}"/><w:pgMar w:top="${twipy(gora)}" w:right="${twipy(prawy)}" w:bottom="${twipy(dol)}" w:left="${twipy(lewy)}" w:header="567" w:footer="454" w:gutter="0"/></w:sectPr></w:body></w:document>`;
}

const DO_PRAWEJ = `<w:tabs><w:tab w:val="right" w:pos="${twipy(SZEROKOSC_TRESCI_MM)}"/></w:tabs>`;

const pole = (nazwa: string): string => `<w:fldSimple w:instr=" ${nazwa} "><w:r><w:t>1</w:t></w:r></w:fldSimple>`;

const OPAKOWANIE = 'http://schemas.openxmlformats.org/package/2006';

const RELACJE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const TYPY = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

const CZESCI = [
  ['style', 'styles', 'styles.xml'], ['numeracja', 'numbering', 'numbering.xml'], ['ustawienia', 'settings', 'settings.xml'], ['naglowek', 'header', 'header1.xml'], ['stopka', 'footer', 'footer1.xml'],
] as const;

const typ = (plik: string, rodzaj: string): string => `<Override PartName="/${plik}" ContentType="${rodzaj}"/>`;

const relacja = (id: string, rodzaj: string, cel: string): string => `<Relationship Id="${id}" Type="${rodzaj}" Target="${cel}"/>`;

export function zapiszDocx({ tytul, naglowek, stopka, bloki }: DokumentWorda): Promise<Bajty> {
  const obrazy = bloki.flatMap((b) => (b.rodzaj === 'rysunek' ? [b.png] : []));

  return spakuj([
    ['[Content_Types].xml', `${GLOWA_XML}<Types xmlns="${OPAKOWANIE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${typ('word/document.xml', `${TYPY}.document.main+xml`)}${CZESCI.map(([, rodzaj, plik]) => typ(`word/${plik}`, `${TYPY}.${rodzaj}+xml`)).join('')}${typ('docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml')}</Types>`],
    ['_rels/.rels', `${GLOWA_XML}<Relationships xmlns="${OPAKOWANIE}/relationships">${relacja('dokument', `${RELACJE}/officeDocument`, 'word/document.xml')}${relacja('wlasciwosci', `${OPAKOWANIE}/relationships/metadata/core-properties`, 'docProps/core.xml')}</Relationships>`],
    ['docProps/core.xml', `${GLOWA_XML}<cp:coreProperties xmlns:cp="${OPAKOWANIE}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${doXml(tytul)}</dc:title><dc:language>pl-PL</dc:language></cp:coreProperties>`],
    ['word/document.xml', dokumentXml(bloki)],
    ['word/_rels/document.xml.rels', `${GLOWA_XML}<Relationships xmlns="${OPAKOWANIE}/relationships">${CZESCI.map(([id, rodzaj, plik]) => relacja(id, `${RELACJE}/${rodzaj}`, plik)).join('')}${obrazy.map((_, i) => relacja(`obraz${i + 1}`, `${RELACJE}/image`, `media/obraz${i + 1}.png`)).join('')}</Relationships>`],
    ['word/styles.xml', STYLE_XML], ['word/numbering.xml', NUMEROWANIE_XML], ['word/settings.xml', USTAWIENIA_XML],
    ['word/header1.xml', `${GLOWA_XML}<w:hdr ${XMLNS}>${akapit('Header', napis({ tekst: naglowek }))}</w:hdr>`],
    ['word/footer1.xml', `${GLOWA_XML}<w:ftr ${XMLNS}>${akapit('Footer', `${napis({ tekst: stopka })}<w:r><w:tab/></w:r>${napis({ tekst: 'Strona ' })}${pole('PAGE')}${napis({ tekst: ' z ' })}${pole('NUMPAGES')}`, DO_PRAWEJ)}</w:ftr>`],
    ...obrazy.map((png, i) => [`word/media/obraz${i + 1}.png`, png] as const),
  ]);
}
