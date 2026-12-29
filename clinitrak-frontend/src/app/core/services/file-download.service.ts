import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';

/**
 * Utilitaires de téléchargement de fichiers reçus du serveur en {@code blob} (exports Excel, PDF...).
 *
 * <p>Les appels HTTP restent dans les services métier (ils demandent {@code observe: 'response'} et
 * {@code responseType: 'blob'}) ; ce service s'occupe du nom de fichier, de l'enregistrement par le navigateur et du
 * message d'erreur, y compris quand le corps d'erreur est lui-même un blob.
 */
@Injectable({ providedIn: 'root' })
export class FileDownloadService {

  /**
   * Extrait le nom de fichier d'un en-tête {@code Content-Disposition}.
   *
   * @param header valeur de l'en-tête (peut être {@code null})
   * @param fallback nom utilisé si l'en-tête est absent ou sans nom
   * @returns le nom de fichier
   */
  filenameFrom(header: string | null, fallback: string): string {
    if (!header) {
      return fallback;
    }
    const star = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
    if (star) {
      try {
        return decodeURIComponent(star[1].trim());
      } catch {
        // on tente le nom simple
      }
    }
    const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
    return plain ? plain[1].trim() : fallback;
  }

  /**
   * Enregistre le corps d'une réponse blob via le navigateur.
   *
   * @param response réponse complète (corps blob et en-têtes)
   * @param fallback nom de fichier de repli
   * @returns le nom de fichier utilisé
   */
  saveResponse(response: HttpResponse<Blob>, fallback: string): string {
    const name = this.filenameFrom(response.headers.get('Content-Disposition'), fallback);
    if (response.body) {
      this.save(response.body, name);
    }
    return name;
  }

  /**
   * Déclenche le téléchargement d'un blob.
   *
   * @param blob contenu
   * @param name nom du fichier proposé
   */
  save(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  /**
   * Lit le détail d'une erreur d'export ({@code ProblemDetail}), même si le corps d'erreur est un blob.
   *
   * @param error erreur HTTP
   * @param fallback message si aucun détail n'est lisible
   * @returns le message à afficher
   */
  async errorDetail(error: unknown, fallback: string): Promise<string> {
    const body = error instanceof HttpErrorResponse ? error.error : null;
    try {
      const parsed = body instanceof Blob ? JSON.parse(await body.text()) : body;
      const detail = parsed && typeof parsed === 'object' ? (parsed as { detail?: unknown }).detail : null;
      return typeof detail === 'string' && detail ? detail : fallback;
    } catch {
      return fallback;
    }
  }
}
