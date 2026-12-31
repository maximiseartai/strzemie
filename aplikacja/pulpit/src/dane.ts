/** Gdzie leżą dane. Pyta o to okno i polecenie `polaczenie`, które działa bez Electrona, więc tu nie wolno go importować. */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

type Srodowisko = Record<string, string | undefined>;

export function katalogDanych(system: NodeJS.Platform = process.platform, env: Srodowisko = process.env, dom: string = homedir()): string {
  const profil = katalogProfilu(system, env, dom);

  return system === 'win32' && profil === profilWindowsa(env, dom) ? join(dom, 'Strzemie') : profil;
}

const profilWindowsa = (env: Srodowisko, dom: string): string => join(env.APPDATA ?? join(dom, 'AppData', 'Roaming'), 'Strzemie');

export function katalogProfilu(system: NodeJS.Platform = process.platform, env: Srodowisko = process.env, dom: string = homedir()): string {
  if (env.STRZEMIE_DANE) return env.STRZEMIE_DANE;
  // Wersja przenośna trzyma dane obok siebie, więc na pendrivie wędrują razem z programem.
  if (env.PORTABLE_EXECUTABLE_DIR) {
    const obok = join(env.PORTABLE_EXECUTABLE_DIR, 'Strzemie-dane');
    if (daSiePisac(obok)) return obok;
  }
  // Bez polskich znaków, bo tę ścieżkę wkleja się też do ustawień innych programów.
  if (system === 'win32') return profilWindowsa(env, dom);
  if (system === 'darwin') return join(dom, 'Library', 'Application Support', 'Strzemie');
  return join(env.XDG_CONFIG_HOME ?? join(dom, '.config'), 'Strzemie');
}

/** Dysk sieciowy w pracowni bywa tylko do odczytu, a prawa na Windowsie widać dopiero przy próbie zapisu. */
function daSiePisac(katalog: string): boolean {
  const proba = join(katalog, '.proba');
  try {
    mkdirSync(katalog, { recursive: true });
    writeFileSync(proba, '');
    rmSync(proba);
    return true;
  } catch {
    return false;
  }
}
