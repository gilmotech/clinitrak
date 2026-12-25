import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '@env/environment';
import { Observable } from 'rxjs';
import { CustomObjectRegistry } from './custom-object-types';
import { CustomFieldValues, CustomValuesSearchResult } from './custom-fields.model';

/**
 * Lecture et écriture des valeurs de champs configurables d'un objet existant, par l'API générique {@code custom-values}
 * du module (chemin déclaré dans le registre). Même service pour tous les modules.
 */
@Injectable({ providedIn: 'root' })
export class CustomValuesApiService {
  private readonly http = inject(HttpClient);
  private readonly registry = inject(CustomObjectRegistry);

  /** @param objectType type d'objet @param id objet @returns les valeurs lisibles par l'utilisateur */
  read(objectType: string, id: string): Observable<CustomFieldValues> {
    return this.http.get<CustomFieldValues>(this.url(objectType, id));
  }

  /**
   * @param objectType type d'objet
   * @param id objet
   * @param customFields valeurs soumises (une clé à {@code null} supprime la valeur)
   * @returns les valeurs enregistrées
   */
  write(objectType: string, id: string, customFields: CustomFieldValues): Observable<CustomFieldValues> {
    return this.http.put<CustomFieldValues>(this.url(objectType, id), { customFields });
  }

  /**
   * Recherche par égalité exacte sur un champ configurable.
   *
   * @param objectType type d'objet
   * @param key clé du champ (actif et lisible, sinon 404)
   * @param value valeur recherchée (comparaison textuelle exacte : {@code true}, {@code 12.5}, {@code 2026-03-01})
   * @param page page (0 par défaut)
   * @param size taille (50 par défaut, plafonnée à 100 par le serveur)
   * @returns les ids des objets du tenant correspondant, avec la pagination
   */
  search(objectType: string, key: string, value: string, page = 0, size = 50): Observable<CustomValuesSearchResult> {
    const params = new HttpParams().set('key', key).set('value', value).set('page', page).set('size', size);
    return this.http.get<CustomValuesSearchResult>(this.url(objectType, 'search'), { params });
  }

  /** @param objectType type d'objet @returns vrai si le module déclare une API de valeurs pour ce type */
  supports(objectType: string): boolean {
    return !!this.registry.find(objectType)?.valuesPath;
  }

  private url(objectType: string, suffix: string): string {
    const path = this.registry.find(objectType)?.valuesPath;
    if (!path) {
      throw new Error(`Pas d'API de valeurs déclarée pour le type d'objet : ${objectType}`);
    }
    return `${environment.apiBaseUrl}${path}/${objectType}/${suffix}`;
  }
}
