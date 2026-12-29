import { Injectable, signal } from '@angular/core';

/**
 * État partagé de la mise en page : ouverture du menu latéral en tiroir sur petit écran (en dessous de {@code md}).
 * Sur grand écran le menu est toujours visible et ce signal est sans effet.
 */
@Injectable({ providedIn: 'root' })
export class LayoutStateService {
  /** Vrai quand le tiroir du menu est ouvert (petit écran). */
  readonly mobileMenuOpen = signal(false);

  /** Ouvre ou ferme le tiroir. */
  toggleMobileMenu(): void { this.mobileMenuOpen.update(v => !v); }

  /** Ferme le tiroir (navigation, fond, touche Échap). */
  closeMobileMenu(): void { this.mobileMenuOpen.set(false); }
}
