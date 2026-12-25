import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '@env/environment';
import { Observable } from 'rxjs';
import { CustomObjectRegistry } from './custom-object-types';
import { CustomFieldValues } from './custom-fields.model';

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

  /** @param objectType type d'objet @returns vrai si le module déclare une API de valeurs pour ce type */
  supports(objectType: string): boolean {
    return !!this.registry.find(objectType)?.valuesPath;
  }

  private url(objectType: string, id: string): string {
    const path = this.registry.find(objectType)?.valuesPath;
    if (!path) {
      throw new Error(`Pas d'API de valeurs déclarée pour le type d'objet : ${objectType}`);
    }
    return `${environment.apiBaseUrl}${path}/${objectType}/${id}`;
  }
}
