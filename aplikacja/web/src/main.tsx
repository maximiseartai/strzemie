import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Powloka from './powloka/index.tsx';
import './styl/baza.css';
import { krojeEkranuWczytane } from './styl/kroje.ts';
import { wymagane } from '@strzemie/silnik/krotki';

void krojeEkranuWczytane().then(() => {
  createRoot(wymagane(document.getElementById('root'), 'miejsce na program w index.html')).render(
    <StrictMode>
      <Powloka />
    </StrictMode>,
  );
});

// Wersja ze strony zapamiętuje swoje pliki, więc następnym razem otworzy się bez internetu. Bez tego też działa, tylko z siecią.
if (import.meta.env.PROD && import.meta.env.MODE === 'strona') {
  const zapamietaj = async () => {
    if ('serviceWorker' in navigator) await navigator.serviceWorker.register('./sw.js');
  };

  window.addEventListener('load', () => void import('./scena/index.tsx').then(zapamietaj).catch(() => undefined));
}

// Dostęp do stanu dla skryptów zrzutów i pomiarów. W wersji zbudowanej tego nie ma.
if (import.meta.env.DEV) {
  void Promise.all([import('./stan/projekt.ts'), import('./stan/widok.ts')]).then(([projekt, widok]) => {
    Object.assign(window, { strzemie: { ...projekt, ...widok } });
  });
}
