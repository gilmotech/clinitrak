import { registerLocaleData } from '@angular/common';
import localeFrBe from '@angular/common/locales/fr-BE';

/**
 * Enregistre les données de locale utilisées explicitement par les pipes (`currency:…:'fr-BE'`).
 *
 * <p>Sans cet appel, Angular lève NG0701 (« Missing locale data ») à l'affichage d'un montant.
 * Appelé au démarrage de l'application et dans les tests des écrans concernés.
 */
export function registerAppLocales(): void {
  registerLocaleData(localeFrBe, 'fr-BE');
}
