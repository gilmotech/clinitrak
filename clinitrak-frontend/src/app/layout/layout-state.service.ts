import { Injectable, signal } from '@angular/core';

/**
 * État partagé de la mise en page : ouverture du menu latéral en tiroir sur petit écran (en dessous de {@code md}).
 * Sur grand écran le menu est toujours visible et ce signal est sans effet.
 */
@Injectable({ providedIn: 'root' })
export class LayoutStateService {
  /** Vrai quand le tiroir du menu est ouvert (petit écran). */
  readonly mobileMenuOpen = signal(false);

  constructor() {
    // Le tiroir n'existe qu'en dessous de `md` : le fermer au passage en grand écran évite qu'il reste « ouvert » et
    // force l'affichage des libellés dans le menu replié.
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      window.matchMedia('(min-width: 768px)').addEventListener('change', e => { if (e.matches) { this.closeMobileMenu(); } });
    }
  }

  /** Ouvre ou ferme le tiroir. */
  toggleMobileMenu(): void { this.mobileMenuOpen.update(v => !v); }

  /** Ferme le tiroir (navigation, fond, touche Échap). */
  closeMobileMenu(): void { this.mobileMenuOpen.set(false); }
}
