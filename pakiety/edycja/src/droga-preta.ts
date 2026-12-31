import { coZmienia, Liczba, liczbyW, type SkadDana } from '@strzemie/silnik';
import { daneDrogiPreta, type DaneDrogiPreta, type PretStalowyUkladu, type Uklad } from '@strzemie/uklady';
import { jestBelkaStalowa } from './belka-stalowa.ts';
import { skadZDokumentow, wartoscW, zMiejsca, zrodlaElementu, type Sciezka, type Zrodla } from './droga-elementu.ts';
import { zrodlaUkladu } from './zrodla-rygla.ts';

const Z_ELEMENTU: ReadonlySet<string> = new Set(['gatunek', 'metoda', 'obciazenieNa']);

export function skadDanePreta(u: Uklad, b: PretStalowyUkladu): SkadDana {
  const { pret, ugiecie, element } = b;
  const nrElementu = (u.elementy ?? []).findIndex((e) => e.id === element.id);
  const nrPrzekroju = u.przekroje.findIndex((p) => u.prety.some((q) => element.prety.includes(q.id) && q.przekroj === p.id));

  const policz = (inny: Uklad): DaneDrogiPreta | null => {
    const jego = inny.elementy?.[nrElementu];

    return jego && jestBelkaStalowa(jego) ? daneDrogiPreta(inny, jego, b) : null;
  };

  const rama = zrodlaUkladu(u, policz);
  const { wElemencie, alboPrzyjete } = zrodlaElementu(u, nrElementu);
  const zeZmian = (grupa: 'przekroje' | 'elementy', nr: number, wartosc: (d: DaneDrogiPreta | null) => number): Zrodla => coZmienia(u, liczbyW(Liczba.dane(u)[grupa]?.[nr] ?? []), (inny) => [wartosc(policz(inny))]).flat();

  const zUkladu = (czesc: 'pret' | 'ugiecie', sciezka: Sciezka): Zrodla => {
    const wartosc = (d: DaneDrogiPreta | null): number => wartoscW(d && d[czesc], sciezka);

    return [...rama.coZmienia(null, wartosc), ...zeZmian('elementy', nrElementu, wartosc)];
  };

  const zPrzekroju = (sciezka: Sciezka): Zrodla => {
    const nazwa = zMiejsca(u, 'przekroje', String(nrPrzekroju), 'nazwa');

    return nazwa.length > 0 ? nazwa : zeZmian('przekroje', nrPrzekroju, (d) => wartoscW(d && d.pret, sciezka));
  };

  const zPreta = (sciezka: Sciezka): Zrodla => {
    const [pole = '', nizej] = sciezka;

    if (pole === 'przekroj') return zPrzekroju(sciezka);

    if (Z_ELEMENTU.has(pole)) return alboPrzyjete(pole, String(Liczba.zMiejsca({ dokument: pret, sciezka })?.wartosc ?? ''));

    if (pole === 'ktoTrzyma' && nizej === 'rodzaj') return wElemencie('gornyPas.trzyma');
    const znalezione = zUkladu('pret', sciezka);

    return pole === 'oparcie' && znalezione.length === 0 ? alboPrzyjete(pole, `${wartoscW(pret, sciezka)}\u202fmm`) : znalezione;
  };

  const zUgiecia = (sciezka: Sciezka): Zrodla => (sciezka[0] === 'mianownik' ? alboPrzyjete('ugiecieGraniczne', `L/${ugiecie.mianownik}`) : zUkladu('ugiecie', sciezka));

  return skadZDokumentow([[pret, zPreta], [ugiecie, zUgiecia]]);
}
