//ruta publica del contenido de un archivo; vive aparte para que los dtos no dependan del servicio
export function urlArchivo(archivoId: string | null): string | null {
  return archivoId ? `/api/v1/archivos/${archivoId}/contenido` : null;
}
