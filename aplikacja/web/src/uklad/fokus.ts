let ostatnioWskaznikiem = false;

const wskaznik = (): void => { ostatnioWskaznikiem = true; };

const klawiatura = (e: KeyboardEvent): void => { if (e.key === 'Tab') ostatnioWskaznikiem = false; };

export function sledzFokus(): () => void {
  window.addEventListener('pointerdown', wskaznik, { capture: true });
  window.addEventListener('keydown', klawiatura, { capture: true });

  return () => {
    window.removeEventListener('pointerdown', wskaznik, { capture: true });
    window.removeEventListener('keydown', klawiatura, { capture: true });
  };
}

export function oddajFokusRysunkowi(): void {
  const rysunek = document.querySelector<HTMLElement>('[data-rysunek]');

  if (!rysunek) return;

  rysunek.focus({ preventScroll: true });

  if (ostatnioWskaznikiem) rysunek.dataset['mysz'] = '';
}

export function oddajFokusPoKliknieciu(): void {
  if (ostatnioWskaznikiem) oddajFokusRysunkowi();
}
