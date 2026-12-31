import type { DataTexture } from 'three';

export function daneTekstury({ image: { data }, name }: DataTexture): Float32Array {
  if (!(data instanceof Float32Array)) throw new Error(`Tekstura ${name} nie trzyma liczb zmiennoprzecinkowych.`);

  return data;
}
