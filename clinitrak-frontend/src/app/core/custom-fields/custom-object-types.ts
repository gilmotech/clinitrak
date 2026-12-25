import { EnvironmentProviders, inject, Injectable, InjectionToken, makeEnvironmentProviders } from '@angular/core';

/**
 * Déclaration d'un type d'objet personnalisable. Chaque module apporte la sienne (fichier
 * {@code <module>.custom-objects.ts}) et l'enregistre avec {@link provideCustomObjectTypes} : ni l'écran d'administration
 * ni le composant de champs dynamiques ne connaissent les modules.
 */
export interface CustomObjectType {
  /** Code du type d'objet côté serveur (ex. {@code STUDY}). */
  objectType: string;
  /** Titre affiché dans l'administration. */
  title: string;
  /** Module vendable requis pour voir ce type (absent = toujours proposé). */
  module?: string;
  /** Chemin des définitions, relatif à l'URL de base de l'API (ex. {@code /v1/studies/field-definitions}). */
  definitionsPath: string;
  /** Chemin des valeurs d'un objet, relatif à l'URL de base (ex. {@code /v1/billing/custom-values}) ; absent = valeurs gérées par l'écran de l'objet. */
  valuesPath?: string;
  /**
   * Rôles externes (portail) auxquels un administrateur peut ouvrir explicitement un champ de ce type. Pour ces rôles, une
   * liste vide ne veut pas dire « tous » : le champ reste invisible tant que le rôle n'est pas coché.
   */
  externalRoles?: string[];
  /** Vrai si les champs de ce type peuvent être marqués « imprimables » (PDF, e-mails) : la case n'est proposée que pour eux. */
  printable?: boolean;
}

/** Jeton multi-fournisseurs des types d'objets personnalisables. */
export const CUSTOM_OBJECT_TYPES = new InjectionToken<CustomObjectType[][]>('CUSTOM_OBJECT_TYPES');

/**
 * Enregistre les types d'objets personnalisables d'un module.
 *
 * @param types types du module
 * @returns fournisseurs à ajouter à la configuration de l'application
 */
export function provideCustomObjectTypes(...types: CustomObjectType[]): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: CUSTOM_OBJECT_TYPES, multi: true, useValue: types }]);
}

/** Registre en lecture des types d'objets déclarés par les modules. */
@Injectable({ providedIn: 'root' })
export class CustomObjectRegistry {
  private readonly declared = inject(CUSTOM_OBJECT_TYPES, { optional: true }) ?? [];

  /** @returns tous les types déclarés, triés par titre */
  all(): CustomObjectType[] {
    return this.declared.flat().sort((a, b) => a.title.localeCompare(b.title));
  }

  /** @param objectType code du type @returns sa déclaration, ou undefined */
  find(objectType: string): CustomObjectType | undefined {
    return this.all().find(t => t.objectType === objectType);
  }
}
