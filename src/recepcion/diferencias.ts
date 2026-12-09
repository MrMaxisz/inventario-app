export const TIPOS_DIFERENCIA = {
  faltante: 'Faltante',
  sobrante: 'Sobrante',
  danado: 'Dañado',
  material_distinto: 'Material distinto',
  otro: 'Otro',
};

export type TipoDiferencia = keyof typeof TIPOS_DIFERENCIA;

export function nombreDiferencia(tipo: string) {
  return TIPOS_DIFERENCIA[tipo as TipoDiferencia] ?? tipo;
}
