//mientras nadie le ponga prefijo a una empresa, sus folios usan E y su id de SAB
export function prefijoProvisional(sabEmpresaId: number): string {
  return `E${sabEmpresaId}`;
}

//el provisional de otra empresa, aunque todavia no lo use
export function esProvisionalDeOtra(prefijo: string, sabEmpresaId: number): boolean {
  return /^E[1-9]\d*$/.test(prefijo) && prefijo !== prefijoProvisional(sabEmpresaId);
}
