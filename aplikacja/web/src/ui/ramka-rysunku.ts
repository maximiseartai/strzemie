import { wymagane } from '@strzemie/silnik/krotki';

export const ramkaRysunku = ({ currentTarget }: { readonly currentTarget: SVGElement }): DOMRect => wymagane(currentTarget.ownerSVGElement, 'rysunek').getBoundingClientRect();
