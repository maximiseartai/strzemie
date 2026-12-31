export const kluczNazwy = (nazwa: string): string => {
  const zwykla = nazwa.trim().replaceAll(/\s+/gu, ' ');

  return `${zwykla.slice(0, 1).toLocaleLowerCase('pl')}${zwykla.slice(1)}`;
};
