/** Événement SSE décodé. */
export interface SseEvent {
  /** Nom de l'événement ({@code event:}), 'message' par défaut. */
  event: string;
  /** Données ({@code data:}), lignes multiples jointes par un saut de ligne. */
  data: string;
}

/**
 * Décodeur minimal du format Server-Sent Events, utilisable sur des morceaux de texte de taille quelconque : un événement
 * est terminé par une ligne vide ; les commentaires (lignes commençant par {@code :}, ex. battements de cœur) sont ignorés.
 * Gère les fins de ligne {@code \n}, {@code \r\n} et {@code \r}.
 */
export class SseParser {
  private buffer = '';
  private event = '';
  private data: string[] = [];

  /**
   * Alimente le décodeur avec un morceau de texte.
   *
   * @param chunk texte décodé reçu
   * @returns les événements complets qu'il termine
   */
  push(chunk: string): SseEvent[] {
    this.buffer += chunk;
    const out: SseEvent[] = [];
    const lines = this.buffer.split(/\r\n|\n|\r/);
    // Le dernier élément est une ligne incomplète (ou vide) : on la garde pour le prochain morceau.
    this.buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line === '') {
        if (this.data.length > 0) { out.push({ event: this.event || 'message', data: this.data.join('\n') }); }
        this.event = '';
        this.data = [];
      } else if (line.startsWith(':')) {
        continue;
      } else {
        const i = line.indexOf(':');
        const field = i === -1 ? line : line.slice(0, i);
        let value = i === -1 ? '' : line.slice(i + 1);
        if (value.startsWith(' ')) { value = value.slice(1); }
        if (field === 'data') { this.data.push(value); } else if (field === 'event') { this.event = value; }
      }
    }
    return out;
  }
}
