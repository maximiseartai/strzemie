/** Szuka bazy, którą zostawiło `npm start`. Leży w katalogu programu, a ten każdy trzyma gdzie indziej. */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const BAZA = join('dane-uzytkownika', 'strzemie.db');
/** Miejsca, w które rozpakowuje się pobrany program. */
const DALSZE = ['Desktop', 'Documents', 'Downloads', 'Pulpit', 'Dokumenty', 'Pobrane'];

/**
 * Katalog domowy i jeden poziom niżej, na Windowsie i Linuksie także Pulpit, Dokumenty i Pobrane.
 * Mac pytałby przy nich o zgodę na dostęp, zanim ktokolwiek zrozumie po co, więc tam zostaje menu.
 */
export function dawneBazy(dom: string, system: NodeJS.Platform = process.platform): string[] {
  const chronione = system === 'darwin' ? [...DALSZE, 'Library', 'Movies', 'Music', 'Pictures'] : [];
  const miejsca = [dom, ...(system === 'darwin' ? [] : DALSZE.map((d) => join(dom, d)))];
  return miejsca.flatMap((miejsce) => podkatalogi(miejsce).filter((k) => !chronione.includes(k)).map((k) => join(miejsce, k, BAZA))).filter((p) => existsSync(p));
}

function podkatalogi(katalog: string): string[] {
  try {
    return readdirSync(katalog, { withFileTypes: true }).filter((w) => w.isDirectory() && !w.name.startsWith('.')).map((w) => w.name);
  } catch {
    return [];
  }
}
