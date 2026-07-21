import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

/**
 * Descarga un PDF protegido del API.
 *
 * Un `<a href="/api/…/pdf">` navega fuera de Angular y no lleva el header
 * `Authorization` que pone el interceptor, así que el backend responde 403.
 * Se pide como blob por HttpClient (interceptado, con token) y se entrega
 * mediante un objectURL efímero.
 */
export async function descargarPdf(http: HttpClient, url: string, nombre: string): Promise<void> {
  const blob = await firstValueFrom(http.get(url, { responseType: 'blob' }));
  const objectUrl = URL.createObjectURL(blob);
  try {
    const enlace = document.createElement('a');
    enlace.href = objectUrl;
    enlace.download = nombre.endsWith('.pdf') ? nombre : `${nombre}.pdf`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
  } finally {
    // El navegador ya tomó el blob; liberar en el siguiente tick evita cancelar la descarga.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  }
}
