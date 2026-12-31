import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export interface Krok {
  readonly name: string;
  readonly started_at: string | null;
  readonly completed_at: string | null;
}

export interface Zadanie {
  readonly name: string;
  readonly conclusion: string | null;
  readonly started_at: string | null;
  readonly completed_at: string | null;
  readonly steps: readonly Krok[];
}

export interface Przebieg {
  readonly id: number;
  readonly event: string;
  readonly status: string;
  readonly conclusion: string | null;
  readonly head_sha: string;
  readonly head_branch: string;
  readonly html_url: string;
  readonly path: string;
  readonly run_started_at: string;
  readonly updated_at: string;
}

const POMIARY_POZA_HISTORIA = ['proba/', 'pomiar/'];

export function doszedlDoKoncaIToNiePomiar({ conclusion, head_branch: galaz }: Przebieg): boolean {
  return (conclusion === 'success' || conclusion === 'failure') && !POMIARY_POZA_HISTORIA.some((przedrostek) => galaz.startsWith(przedrostek));
}

export function toKandydat(przebieg: Przebieg): boolean {
  return przebieg.head_branch !== 'main' && doszedlDoKoncaIToNiePomiar(przebieg);
}

export interface GitHub {
  readonly przebiegi: (filtr: string) => Promise<readonly Przebieg[]>;
  readonly zadania: (idPrzebiegu: number) => Promise<readonly Zadanie[]>;
  readonly dziennik: (idPrzebiegu: number) => Promise<string>;
}

async function gh(sciezka: string): Promise<string> {
  const { stdout } = await promisify(execFile)('gh', ['api', `repos/{owner}/{repo}/actions/${sciezka}`], { maxBuffer: 2 ** 28 });

  return stdout;
}

export const GITHUB: GitHub = {
  przebiegi: async (filtr) => {
    const { workflow_runs: przebiegi }: { readonly workflow_runs: readonly Przebieg[] } = JSON.parse(
      await gh(`workflows/sprawdz.yml/runs?event=push&per_page=100&${filtr}`),
    );

    return przebiegi;
  },
  zadania: async (idPrzebiegu) => {
    const { jobs }: { readonly jobs: readonly Zadanie[] } = JSON.parse(await gh(`runs/${idPrzebiegu}/jobs?filter=latest&per_page=100`));

    return jobs;
  },
  dziennik: async (idPrzebiegu) => (await promisify(execFile)('gh', ['run', 'view', String(idPrzebiegu), '--log'], { maxBuffer: 2 ** 28 })).stdout,
};

export async function przebiegProby(sha: string): Promise<Przebieg | undefined> {
  const { workflow_runs: przebiegi }: { readonly workflow_runs: readonly Przebieg[] } = JSON.parse(await gh(`runs?head_sha=${sha}&event=push`));

  return przebiegi.find(({ path }) => path.startsWith('.github/workflows/proba.yml'));
}
