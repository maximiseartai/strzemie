import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

interface Podpis {
  readonly stan: string;
  readonly wydawca: string;
}

const ZAPYTANIE = `
  [Console]::OutputEncoding = [Text.Encoding]::UTF8
  $podpis = Get-AuthenticodeSignature -LiteralPath $env:STRZEMIE_PLIK
  $kto = $podpis.SignerCertificate
  @{ stan = [string]$podpis.Status; wydawca = $(if ($kto) { $kto.GetNameInfo('SimpleName', $false) } else { '' }) } | ConvertTo-Json -Compress
`;

const NAJDLUZEJ_MS = 60_000;

async function podpisWedlugWindowsa(plik: string): Promise<Podpis> {
  const { PSModulePath: _modulyInnegoPowershella, ...srodowisko } = process.env;

  const powershell = join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');

  const { stdout } = await promisify(execFile)(powershell, ['-NoProfile', '-NonInteractive', '-Command', ZAPYTANIE], {
    env: { ...srodowisko, STRZEMIE_PLIK: plik },
    timeout: NAJDLUZEJ_MS,
    windowsHide: true,
  });

  const podpis: Podpis = JSON.parse(stdout);

  return podpis;
}

export async function dlaczegoOdrzucic(wydawcy: readonly string[], plik: string, sprawdz: (plik: string) => Promise<Podpis> = podpisWedlugWindowsa): Promise<string | null> {
  try {
    const { stan, wydawca } = await sprawdz(plik);

    if (stan !== 'Valid') {
      return `Podpis pliku: ${stan}.`;
    }

    return wydawcy.includes(wydawca) ? null : `Plik podpisał ktoś inny: ${wydawca}.`;
  } catch {
    return 'Windows nie sprawdził podpisu pliku.';
  }
}
