# Skąd są te reguły

- Źródło: [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop), licencja MIT, kopia w `LICENSE` obok.
- Wersja: commit `c44ef22ca116d0ba62a3ff663a0bd13a3f3fa40b` (10.09.2026), katalog `skills/install-anti-slop/assets/anti-slop`. Porównane plik po pliku, bez różnic.
- Wtyczki: `index.ts`, włączona w `.oxlintrc.json`. `effect/index.ts` leży obok, ale jest wyłączona, bo projekt nie używa Effect.
- Zmiany względem źródła: tylko ten plik i `LICENSE`. Reguły są bez zmian.
- Zależność: `@oxlint/plugins` w tej samej wersji co `oxlint`. Podnosi się je razem.
- Wyłączona reguła: `require-safety-comment-for-type-assertion`, bo wymaga komentarza, a repo ich zakazuje (`repo/bez-komentarzy`).
- Nowsza zmiana, której tu nie ma: `d2a9aea`, `require-readable-spacing` zostawia obok siebie kolejne jednowierszowe deklaracje.
