import { Injectable, Pipe, PipeTransform, inject, signal } from '@angular/core';

/** Dictionnaire de libellés : clé stable → texte affiché. */
export type LabelDictionary = Readonly<Record<string, string>>;

/**
 * Point unique d'accès aux libellés des écrans.
 *
 * <p>Chaque module enregistre ses libellés par défaut (français) une seule fois ({@link LabelService#register}) ; les écrans
 * demandent un libellé par sa clé stable ({@code 'billing.customer.name' | t}). La v1 n'expose aucun réglage : c'est le point
 * d'accroche de la v2 (renommage par établissement) — il suffira d'appeler {@link LabelService#setOverrides} avec les
 * libellés personnalisés du tenant, sans toucher aux écrans. Priorité : personnalisation du tenant, puis défaut, puis la clé
 * elle-même (visible, donc une clé oubliée se voit tout de suite).
 */
@Injectable({ providedIn: 'root' })
export class LabelService {
  private readonly defaults = signal<LabelDictionary>({});
  private readonly overrides = signal<LabelDictionary>({});

  /** @param dictionary libellés par défaut d'un module (fusionnés aux précédents) */
  register(dictionary: LabelDictionary): void {
    this.defaults.update(current => ({ ...current, ...dictionary }));
  }

  /** @param dictionary libellés personnalisés de l'établissement (remplace les précédents ; vide = retour aux défauts) */
  setOverrides(dictionary: LabelDictionary): void {
    this.overrides.set({ ...dictionary });
  }

  /** @returns les libellés par défaut connus (clé → texte), pour l'écran d'administration */
  defaultEntries(): [string, string][] {
    return Object.entries(this.defaults()).sort(([a], [b]) => a.localeCompare(b));
  }

  /** @returns les personnalisations en vigueur (clé → texte) */
  currentOverrides(): LabelDictionary {
    return this.overrides();
  }

  /**
   * @param key clé du libellé
   * @returns le libellé du tenant, sinon le défaut, sinon la clé. Lit des signaux : appelé depuis un template ou un
   *          {@code computed}, l'affichage suit un changement de personnalisation.
   */
  t(key: string): string {
    return this.overrides()[key] ?? this.defaults()[key] ?? key;
  }
}

/** Pipe {@code {{ 'billing.customer.name' | t }}} : non pur, il suit les changements de libellés (lecture de signaux). */
@Pipe({ name: 't', standalone: true, pure: false })
export class LabelPipe implements PipeTransform {
  private readonly labels = inject(LabelService);

  /** @param key clé du libellé @returns le libellé à afficher */
  transform(key: string): string {
    return this.labels.t(key);
  }
}
