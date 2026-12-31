import type { Ekran, ZmianaEkranu } from '@strzemie/narzedzia/okno';
import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { daSieOtworzycSlup } from '@strzemie/edycja/slup';
import { dokument, jestBelka, jestPowierzchnia, jestStopa, jestTeczka, naEkranieUklad, type Tresc } from '../stan/dokument.ts';
import { jestSamymSlupem, otworzPret, pokazSlup, useUklad } from '../stan/uklad.ts';
import { otworzElement as zaznaczICzesc, useWidok, type Zaznaczenie } from '../stan/widok.ts';

const ZRZUT_PX = 1000;

export function ekranTeraz(): Ekran {
  const { strona, widok, zaznaczenie } = useWidok.getState();
  const { pret, zeStropu, slup } = useUklad.getState();
  const otwarty = pret ?? zeStropu;
  return {
    strona: strona === 'belka' ? 'dokument' : strona, widok, zaznaczone: zaznaczenie?.id ?? null, widoczne: document.visibilityState === 'visible',
    otwartyElement: otwarty ? { ...otwarty.element, nazwa: otwarty.nazwa } : naEkranieUklad() && slup !== null ? { id: slup, nr: 0, nazwa: `Słup ${slup}` } : null,
  };
}

export async function otworzNaEkranie(id: string, nr = 0): Promise<boolean> {
  const { tresc } = dokument();
  if (jestTeczka(tresc)) {
    if (!tresc.elementy.some((e) => e.id === id)) return false;
    (await import('../teczka/otworz.ts')).otworzElement(id, nr);
    return true;
  }
  const { uklad } = useUklad.getState();
  const pret = uklad?.prety.find((p) => p.id === id);
  if (!uklad || !pret) return false;
  if (daSieOtworzycSlup(uklad, pret)) pokazSlup(id);
  else if (daSieOtworzyc(uklad, pret)) otworzPret((await import('../uklad/otwarty-pret.ts')).otwartyPret(uklad, id));
  else return false;
  return true;
}

function czescBelki(id: string): Zaznaczenie | null {
  const { tresc } = dokument();
  if (!jestBelka(tresc)) return null;
  const { belka, zbrojenie, obciazenia } = tresc;
  const czesci = { podpora: belka.podpory, przegub: belka.przeguby ?? [], prety: zbrojenie.prety, strzemiona: zbrojenie.strzemiona, obciazenie: obciazenia };
  const rodzaj = (Object.keys(czesci) as (keyof typeof czesci)[]).find((k) => czesci[k].some((c) => c.id === id));
  return rodzaj ? { rodzaj, id } : null;
}

const kameraDla = async (t: Tresc): Promise<((k: 'start' | 'bok' | 'przod' | 'gora') => void)> => {
  if (jestBelka(t) || useUklad.getState().pret) return (patrz) => useWidok.setState({ patrz });
  if (jestPowierzchnia(t)) return (await import('../powierzchnia/widok.ts')).patrz;
  if (jestTeczka(t) && !useUklad.getState().zeStropu) return (await import('../teczka/widok.ts')).patrz;
  const { uklad, slup } = useUklad.getState();
  if (uklad && (jestSamymSlupem(uklad) || slup !== null)) { const { ustawStan } = await import('../slup/stan.ts'); return (widok) => ustawStan({ widok }); }
  return jestStopa(uklad) ? (await import('../stopa/kadr.ts')).patrz : (await import('../uklad/widok.ts')).patrz;
};

export async function ustawEkran({ strona, widok, otworz, zaznacz, kolory, stanObciazen, x, kamera }: ZmianaEkranu): Promise<string | null> {
  if (otworz !== undefined && !(await otworzNaEkranie(otworz))) return `Elementu „${otworz}” nie da się otworzyć. Otwiera się rygiel albo słup żelbetowej ramy i element stropu, po id z narzędzia stan.`;
  const czesc = zaznacz === undefined ? null : czescBelki(zaznacz);
  if (zaznacz !== undefined && !czesc) return `Na belce nie ma części „${zaznacz}”. Id podaje stan.`;
  useWidok.setState({
    ...(strona !== undefined && { strona: strona === 'dokument' ? 'belka' : strona }), ...(widok !== undefined && { strona: 'belka', widok }), ...(kolory !== undefined && { mapa: kolory }),
    ...(stanObciazen !== undefined && { stan: stanObciazen }), ...(x !== undefined && { xPrzypiety: x, x: null, panel: 'przekroj' }),
  });
  if (czesc) zaznaczICzesc(czesc);
  if (kamera !== undefined) (await kameraDla(dokument().tresc))(kamera);
  return null;
}

const klatka = (): Promise<unknown> => new Promise((gotowe) => { const zegar = setTimeout(gotowe, 400); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(zegar); gotowe(null); })); });

export async function zrobZrzut(): Promise<{ typ: string; base64: string } | null> {
  await klatka();
  const plotno = [...document.querySelectorAll('canvas')].filter((c) => c.getAttribute('aria-hidden') !== 'true').sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (!plotno || plotno.width === 0) return null;
  const obraz = await new Promise<ImageBitmap | null>((gotowe) => requestAnimationFrame(() => void createImageBitmap(plotno).then(gotowe, () => gotowe(null))));
  if (!obraz) return null;
  const skala = Math.min(1, ZRZUT_PX / Math.max(obraz.width, obraz.height));
  const kopia = document.createElement('canvas');
  [kopia.width, kopia.height] = [Math.round(obraz.width * skala), Math.round(obraz.height * skala)];
  const rysuj = kopia.getContext('2d');
  if (!rysuj) return null;
  rysuj.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--tlo');
  rysuj.fillRect(0, 0, kopia.width, kopia.height);
  rysuj.drawImage(obraz, 0, 0, kopia.width, kopia.height);
  return { typ: 'image/png', base64: kopia.toDataURL('image/png').slice('data:image/png;base64,'.length) };
}
