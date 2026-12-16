/** Perfiles públicos del estudio, los mismos que enlaza el sitio actual. */
export const REDES = [
  { red: "instagram", nombre: "Instagram", url: "https://www.instagram.com/estudiosaasociados/" },
  { red: "facebook", nombre: "Facebook", url: "https://www.facebook.com/AsociadosPropiedades/" },
] as const;

export type Red = (typeof REDES)[number]["red"];
