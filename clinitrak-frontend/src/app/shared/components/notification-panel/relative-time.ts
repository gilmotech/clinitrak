/**
 * Date relative en français (« à l'instant », « il y a 5 min », « il y a 3 h », « hier », « il y a 4 j »), puis la date
 * courte au-delà d'une semaine.
 *
 * @param iso date ISO de la notification
 * @param now instant de référence (injectable pour les tests)
 * @returns le texte à afficher, ou une chaîne vide si la date est invalide
 */
export function relativeTime(iso: string | undefined | null, now: Date = new Date()): string {
  // Le serveur renvoie des dates UTC sans désignateur de fuseau : sans « Z », le navigateur les lirait en heure locale.
  const t = iso ? new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : iso + 'Z').getTime() : NaN;
  if (Number.isNaN(t)) { return ''; }
  const seconds = Math.max(0, Math.floor((now.getTime() - t) / 1000));
  if (seconds < 60) { return 'à l\'instant'; }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) { return `il y a ${minutes} min`; }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) { return `il y a ${hours} h`; }
  const days = Math.floor(hours / 24);
  if (days === 1) { return 'hier'; }
  if (days < 7) { return `il y a ${days} j`; }
  return new Date(t).toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit', year: '2-digit' });
}
