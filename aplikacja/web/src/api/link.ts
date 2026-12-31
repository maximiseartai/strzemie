/** Rzecz w linku: część adresu po znaku #, której przeglądarka nie wysyła na serwer. */
import type { Json } from '@strzemie/edycja/json';
import { koduj, odkoduj } from '@strzemie/edycja/kod';
import { powiadom } from './powiadomienia.tsx';

/** `rodzaj` mówi, co jest w środku, na przykład `belka`: same małe litery. */
export async function adresLinku(rodzaj: string, dane: Json): Promise<string> {
  const adres = new URL(location.href);
  adres.search = '';
  adres.hash = `${rodzaj}=${await koduj(dane)}`;
  return adres.href;
}

/** Kopiuje link. Safari pozwala na to tylko wprost po kliknięciu, dlatego do schowka idzie obietnica, a nie gotowy tekst. */
export async function skopiujLink(rodzaj: string, dane: Json): Promise<void> {
  const adres = adresLinku(rodzaj, dane);
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': adres.then((a) => new Blob([a], { type: 'text/plain' })) })]);
  } catch {
    history.replaceState(null, '', await adres);
    powiadom({ tytul: 'Link jest w pasku adresu', opis: 'Przeglądarka nie pozwoliła go skopiować. Skopiuj go stamtąd.', czas: 15_000 });
    return;
  }
  const opis = gdzieSieOtworzy();
  powiadom({ tytul: 'Skopiowano link', ...(opis === null ? {} : { opis }) });
}

/** null = wszędzie, bo to adres publicznej strony. */
function gdzieSieOtworzy(): string | null {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) return 'Otworzy się tylko na tym komputerze, bo program działa tu lokalnie.';
  return location.protocol.startsWith('http') ? null : 'Otworzy się na komputerze, na którym jest zainstalowane Strzemię.';
}

/** Co niesie adres strony. null = nic. Czyści adres od razu, więc odświeżenie nie otworzy tej samej rzeczy drugi raz. */
export async function odbierzLink(): Promise<{ rodzaj: string; dane: Json } | 'uszkodzony' | null> {
  // Część komunikatorów zamienia znak równości na %3D i dokleja kropkę albo nawias z końca zdania.
  const [, rodzaj, kod] = /^#([a-z]+)(?:=|%3D)([\w-]*)/i.exec(location.hash) ?? [];
  if (rodzaj === undefined || kod === undefined) return null;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    return { rodzaj, dane: await odkoduj(kod) };
  } catch {
    return 'uszkodzony';
  }
}
