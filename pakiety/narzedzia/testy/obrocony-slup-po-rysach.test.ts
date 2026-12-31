import { momentyPoLatach } from '@strzemie/edycja/rama-po-rysach';
import { zSlupem } from '@strzemie/edycja/slup';
import { ugiecieRygla } from '@strzemie/edycja/ugiecie-rygla';
import { wymagane } from '@strzemie/silnik/wspolne';
import type { Uklad } from '@strzemie/uklady';
import { expect, it } from 'vitest';
import { losowaRama } from '../../uklady/testy/losowa-rama.ts';

const RZAD = { liczba: 3, srednica: 20 };

const MIEDZY = { liczba: 1, srednica: 20 };

const jestSlupem = ({ przekroj }: Uklad['prety'][number]): boolean => przekroj === 'slup';

const zePretami = (u: Uklad): Uklad => ({
  ...u, elementy: u.prety.filter(jestSlupem).map(({ id }) => {
    const { e } = zSlupem(u, id);

    return { ...e, id: `element ${id}`, zbrojenie: { ...e.zbrojenie, prety: { uklad: 'boki', dol: RZAD, gora: RZAD, przod: MIEDZY, tyl: MIEDZY } } };
  }),
});

const zObroconymiSlupami = (u: Uklad, obrot: 90 | 270): Uklad => ({
  ...u, prety: u.prety.map((p) => (jestSlupem(p) ? { ...p, obrot } : p)),
  przekroje: u.przekroje.map((s) => (s.id === 'slup' && s.rodzaj === 'ksztalt' && s.ksztalt.ksztalt === 'prostokat' ? { ...s, ksztalt: { ...s.ksztalt, b: s.ksztalt.h, h: s.ksztalt.b } } : s)),
});

it.each(([1, 2, 3, 4] as const).flatMap((ziarno) => ([90, 270] as const).map((obrot) => ({ ziarno, obrot }))))('słup z zamienionymi bokami, obrócony o $obrot°, rysuje się tak samo, rama $ziarno', ({ ziarno, obrot }) => {
  const prosta = zePretami(losowaRama(ziarno));
  const obrocona = zePretami(zObroconymiSlupami(losowaRama(ziarno), obrot));
  const [a, b] = [prosta, obrocona].map((u) => wymagane(momentyPoLatach(u), 'momenty').zmiana);

  for (const [nr, p] of prosta.prety.entries()) {
    const [wprost, poObrocie] = [wymagane(a?.get(nr), p.id), wymagane(b?.get(nr), p.id)];
    const znak = jestSlupem(p) ? Math.sign(poObrocie.poczatekKNm * wprost.poczatekKNm + poObrocie.koniecKNm * wprost.koniecKNm) : 1;

    expect(poObrocie.poczatekKNm * znak, p.id).toBeCloseTo(wprost.poczatekKNm, 6);
    expect(poObrocie.koniecKNm * znak, p.id).toBeCloseTo(wprost.koniecKNm, 6);

    if (!jestSlupem(p)) expect(wymagane(ugiecieRygla(obrocona, p.id), p.id).mm, p.id).toBeCloseTo(wymagane(ugiecieRygla(prosta, p.id), p.id).mm, 6);
  }
});
