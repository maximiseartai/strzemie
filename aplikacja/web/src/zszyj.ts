export const zszyj = <T, U>(lewe: readonly T[], prawe: readonly U[], czego: string): [T, U][] => lewe.map((t, i) => {
  const u = prawe[i];

  if (u === undefined) throw new Error(`Brakuje: ${czego} ${i + 1}.`);

  return [t, u];
});
