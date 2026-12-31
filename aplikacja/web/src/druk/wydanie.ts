import css from './wydanie.module.css';

function wPowlokachPrzodkow(kopia: Element, przodek: Element | null): Element {
  if (!przodek || przodek === document.body) return kopia;
  const powloka = document.importNode(przodek, false);
  powloka.removeAttribute('id');
  powloka.append(kopia);

  return wPowlokachPrzodkow(powloka, przodek.parentElement);
}

export class Wydanie<E extends Element = Element> {
  readonly kopia: E;

  readonly #korzen: Element;

  private constructor(zrodlo: E) {
    this.kopia = document.importNode(zrodlo, true);
    const korzen = document.createElement('div');
    korzen.className = css.wydanie ?? '';
    korzen.inert = true;
    korzen.setAttribute('aria-hidden', 'true');
    korzen.append(wPowlokachPrzodkow(this.kopia, zrodlo.parentElement));
    document.body.append(korzen);
    this.#korzen = korzen;
  }

  static async zrob<E extends Element, T>(zrodlo: E, uzyj: (wydanie: Wydanie<E>) => Promise<T>): Promise<T> {
    const wydanie = new Wydanie(zrodlo);

    try {
      return await uzyj(wydanie);
    } finally {
      wydanie.#korzen.remove();
    }
  }
}
