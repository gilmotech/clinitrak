import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '@env/environment';
import { Observable } from 'rxjs';
import { CustomObjectRegistry } from './custom-object-types';
import { FieldDefinition, FieldDefinitionCreate, FieldDefinitionUpdate } from './custom-fields.model';

/**
 * Accès aux définitions de champs configurables d'un type d'objet. Le chemin vient du registre : le service est le même pour
 * tous les modules.
 */
@Injectable({ providedIn: 'root' })
export class CustomFieldsApiService {
  private readonly http = inject(HttpClient);
  private readonly registry = inject(CustomObjectRegistry);

  /**
   * @param objectType type d'objet
   * @returns ses définitions (un non-administrateur ne reçoit que les champs actifs qu'il peut lire)
   */
  definitions(objectType: string): Observable<FieldDefinition[]> {
    return this.http.get<FieldDefinition[]>(this.url(objectType), { params: new HttpParams().set('objectType', objectType) });
  }

  /** @param body champ à créer @returns le champ créé (409 si la clé existe, même désactivée) */
  create(body: FieldDefinitionCreate): Observable<FieldDefinition> {
    return this.http.post<FieldDefinition>(this.url(body.objectType), body);
  }

  /** @param objectType type d'objet @param id champ @param body nouvelles valeurs @returns le champ modifié */
  update(objectType: string, id: string, body: FieldDefinitionUpdate): Observable<FieldDefinition> {
    return this.http.put<FieldDefinition>(`${this.url(objectType)}/${id}`, body);
  }

  /** @param objectType type d'objet @param id champ à désactiver (les valeurs sont conservées) */
  deactivate(objectType: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.url(objectType)}/${id}`);
  }

  private url(objectType: string): string {
    const declared = this.registry.find(objectType);
    if (!declared) {
      throw new Error(`Type d'objet personnalisable non déclaré : ${objectType}`);
    }
    return `${environment.apiBaseUrl}${declared.definitionsPath}`;
  }
}
