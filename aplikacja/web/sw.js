/* Dzięki temu plikowi strona działa bez internetu. Numer wersji i listę plików wpisuje budowanie, patrz vite.config.ts. */
const WERSJA = 'WERSJA';
const PLIKI = ['PLIKI'];
// Pod jedną domeną mogą stać też inne strony, więc nazwa zawiera adres tej.
const MOJE = `strzemie ${self.registration.scope} `;
const SKRYTKA = MOJE + WERSJA;

self.addEventListener('install', (e) => {
  // Strona startowa zawsze z serwera, bo przeglądarka mogła zapamiętać poprzednią, z innymi nazwami plików.
  const zapytania = PLIKI.map((p) => new Request(p, { cache: p === './' ? 'reload' : 'default' }));
  e.waitUntil(caches.open(SKRYTKA).then((s) => s.addAll(zapytania)));
});

// Nowa wersja czeka z włączeniem, aż zamkną się karty ze starą, więc otwarta strona do końca ma swoje pliki.
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const stare = (await caches.keys()).filter((n) => n.startsWith(MOJE) && n !== SKRYTKA);
    await Promise.all(stare.map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

const zapamietane = async (co) => (await caches.open(SKRYTKA)).match(co, { ignoreVary: true });

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  // Stronę bierzemy z sieci, żeby poprawki docierały od razu. Reszta ma w nazwie skrót treści, więc nigdy nie jest nieaktualna.
  e.respondWith(e.request.mode === 'navigate'
    ? fetch(e.request, { signal: AbortSignal.timeout(4000) }).catch(async (blad) => (await zapamietane('./')) ?? Promise.reject(blad))
    : zapamietane(e.request).then((plik) => plik ?? fetch(e.request)));
});
