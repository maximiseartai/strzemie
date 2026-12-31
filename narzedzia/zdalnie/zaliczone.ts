import { git } from '../proba/galaz.ts';

const ZALICZONE = 'refs/zaliczone';

const ILE_OSTATNICH = 40;

export interface ZadanieWRepo {
  readonly repo: string;
  readonly zadanie: string;
}

export interface OdCzegoLiczyc {
  readonly sha: string;
  readonly zmienione: readonly string[];
}

const wiersze = (tekst: string): string[] => tekst.split('\n').filter(Boolean);

function zaliczone({ repo, zadanie }: ZadanieWRepo): string[] {
  return wiersze(git(repo, ['for-each-ref', '--sort=-creatordate', '--format=%(objectname)', `${ZALICZONE}/${zadanie}`]));
}

export function zalicz(wRepo: ZadanieWRepo, sha: string): void {
  const { repo, zadanie } = wRepo;
  git(repo, ['update-ref', `${ZALICZONE}/${zadanie}/${sha}`, sha]);

  for (const stary of zaliczone(wRepo).slice(ILE_OSTATNICH)) git(repo, ['update-ref', '-d', `${ZALICZONE}/${zadanie}/${stary}`]);
}

export function najblizszyZaliczony(wRepo: ZadanieWRepo, main: string): OdCzegoLiczyc {
  const { repo } = wRepo;
  const nowe = wiersze(git(repo, ['ls-files', '--others', '--exclude-standard']));
  const zMaina = git(repo, ['merge-base', main, 'HEAD']);

  const porownane = [...new Set([zMaina, ...zaliczone(wRepo)])].map((sha): OdCzegoLiczyc => ({ sha, zmienione: [...wiersze(git(repo, ['diff', '--name-only', '--diff-filter=d', sha])), ...nowe] }));

  return porownane.reduce((najblizszy, inny) => (inny.zmienione.length < najblizszy.zmienione.length ? inny : najblizszy));
}
