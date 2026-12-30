import {
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import { RouterLink }    from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GdsBadge, GdsBadgeVariant, GdsButton, GdsCard, GdsIcon, GdsIconName, GdsInput } from '@gilmotech/design-system';
import { GdsKpi } from '@gilmotech/design-system/charts';
import { GtAlert, GtPageHeader, GtSkeleton, GtTooltip } from '@gilmotech/design-system/app';

import { currentUser, hasAnyRole, hasModule } from '../../core/store/auth.store';
import { SystemRole }               from '../../core/models/user.model';
import { DashboardService }         from './dashboard.service';
import {
  DashboardCard,
  DashboardStats,
  StudyStatsSummary,
  TimelineItem,
  UrgentTask,
} from './dashboard.models';

/**
 * Tableau de bord principal de CliniTrak.
 *
 * <p>Affiche les KPI en temps réel, les cards modules (filtrées par RBAC),
 * les tâches urgentes et la timeline des échéances cliniques.
 * Supporte le raccourci clavier Ctrl+K pour la recherche globale.
 *
 * @example
 * Accessible via la route `/dashboard` (lazy-loaded depuis app.routes.ts).
 */
@Component({
  selector:    'app-dashboard',
  standalone:  true,
  templateUrl: './dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsIcon,
    GdsInput,
    GdsKpi,
    GtAlert,
    GtPageHeader,
    GtSkeleton,
    GtTooltip,
  ],
})
export class DashboardComponent implements OnInit, OnDestroy {

  private readonly dashboardService = inject(DashboardService);

  // ─── Store signals ────────────────────────────────────────────
  /** Utilisateur authentifié courant (lecture seule depuis le store). */
  protected readonly currentUser = currentUser;

  // ─── Constantes ───────────────────────────────────────────────
  /** Date courante exposée pour le pipe date dans le template. */
  protected readonly today = new Date();

  // ─── État local ───────────────────────────────────────────────
  /** Indicateur de chargement global. */
  protected readonly isLoading = signal(true);
  /** Statistiques agrégées de tous les modules. */
  protected readonly dashboardStats = signal<DashboardStats | null>(null);
  /** Tâches urgentes à traiter. */
  protected readonly urgentTasks = signal<UrgentTask[]>([]);
  /** Échéances de la timeline. */
  protected readonly timeline = signal<TimelineItem[]>([]);
  /** Index de la card survolée (-1 si aucune). */
  protected readonly activeCardIndex = signal<number>(-1);
  /** Requête de recherche globale. */
  protected readonly searchQuery = signal('');
  /** Visibilité de la barre de recherche globale. */
  protected readonly showGlobalSearch = signal(false);

  /** Valeurs animées des KPI (counter up). */
  protected readonly animatedStudies     = signal(0);
  protected readonly animatedPending     = signal(0);
  protected readonly animatedCtcDossiers = signal(0);
  protected readonly animatedDispToday   = signal(0);

  private readonly keydownListener = (e: KeyboardEvent) => this.handleKeydown(e);

  // ─── Computed signals ─────────────────────────────────────────

  /**
   * Heure-dépendant : salutation personnalisée.
   */
  protected readonly greeting = computed<string>(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Bonjour';
    if (h < 18) return 'Bon après-midi';
    return 'Bonsoir';
  });

  /**
   * Nombre de tâches accessibles dont la deadline est dans moins de 7 jours.
   */
  protected readonly urgentTasksCount = computed<number>(() =>
    this.filteredUrgentTasks().filter(t => {
      const diff = t.deadline.getTime() - Date.now();
      return diff < 7 * 24 * 3600 * 1000;
    }).length
  );

  /**
   * Statistiques études extraites du store global.
   */
  protected readonly studyStats = computed<StudyStatsSummary | null>(() =>
    this.dashboardStats()?.studyStats ?? null
  );

  /**
   * Définitions des cards modules — filtrées selon les rôles RBAC.
   */
  protected readonly visibleCards = computed<DashboardCard[]>(() => {
    const user = this.currentUser();
    if (!user) return [];

    const userRoles = new Set(user.roles);

    return ALL_MODULE_CARDS.filter(card => {
      if (card.module && !hasModule(card.module)) return false;
      if (!card.requiredRoles || card.requiredRoles.length === 0) return true;
      return card.requiredRoles.some(r => userRoles.has(r));
    });
  });

  /**
   * Routes de base accessibles à l'utilisateur (ex: "/ethics", "/ctc").
   * Dérivé de visibleCards — sert à filtrer tâches et timeline.
   */
  private readonly allowedRoutes = computed<Set<string>>(() =>
    new Set(this.visibleCards().map(c => c.route))
  );

  /**
   * Tâches urgentes filtrées selon les modules accessibles (RBAC).
   */
  protected readonly filteredUrgentTasks = computed<UrgentTask[]>(() => {
    const allowed = this.allowedRoutes();
    return this.urgentTasks().filter(t => {
      const base = '/' + t.route.split('/')[1];
      return allowed.has(base);
    });
  });

  /**
   * Timeline filtrée selon les modules accessibles (RBAC).
   */
  protected readonly filteredTimeline = computed<TimelineItem[]>(() => {
    const allowed = this.allowedRoutes();
    return this.timeline().filter(item => {
      const base = '/' + item.route.split('/')[1];
      return allowed.has(base);
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Cycle de vie
  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    document.addEventListener('keydown', this.keydownListener);
    this.loadDashboard();
  }

  ngOnDestroy(): void {
    document.removeEventListener('keydown', this.keydownListener);
  }

  // ─────────────────────────────────────────────────────────────
  // Chargement des données
  // ─────────────────────────────────────────────────────────────

  /** Charge toutes les données du tableau de bord depuis {@link DashboardService}. */
  private loadDashboard(): void {
    this.isLoading.set(true);
    this.dashboardService.loadAll().subscribe({
      next: data => {
        this.dashboardStats.set(data.stats);
        this.urgentTasks.set(data.urgentTasks);
        this.timeline.set(data.timeline);
        this.isLoading.set(false);
        this.animateCounters(
          data.stats.studyStats.active,
          data.stats.ethicsStats.pendingSubmissions,
          data.stats.ctcStats.activeDossiers,
          data.stats.pharmacyStats.dispensationsToday,
        );
      },
      error: err => {
        console.error('[DashboardComponent] Erreur chargement dashboard', err);
        this.isLoading.set(false);
      },
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Animations compteurs KPI
  // ─────────────────────────────────────────────────────────────

  /**
   * Anime les compteurs KPI avec requestAnimationFrame (sans lib externe).
   *
   * @param studies   nombre d'études actives
   * @param pending   soumissions CE en attente
   * @param ctc       dossiers CTC actifs
   * @param dispToday dispensations du jour
   */
  private animateCounters(
    studies: number,
    pending: number,
    ctc: number,
    dispToday: number,
  ): void {
    const duration = 900;
    const fps = 60;
    const steps = Math.round((duration / 1000) * fps);

    const targets: Array<{ signal: ReturnType<typeof signal<number>>; target: number }> = [
      { signal: this.animatedStudies,     target: studies    },
      { signal: this.animatedPending,     target: pending    },
      { signal: this.animatedCtcDossiers, target: ctc        },
      { signal: this.animatedDispToday,   target: dispToday  },
    ];

    let step = 0;

    const tick = () => {
      step++;
      const progress = this.easeOut(step / steps);
      for (const item of targets) {
        item.signal.set(Math.round(item.target * progress));
      }
      if (step < steps) {
        requestAnimationFrame(tick);
      } else {
        for (const item of targets) {
          item.signal.set(item.target);
        }
      }
    };

    requestAnimationFrame(tick);
  }

  /** Fonction easing pour les animations compteurs. */
  private easeOut(t: number): number {
    return 1 - Math.pow(1 - t, 3);
  }

  // ─────────────────────────────────────────────────────────────
  // Raccourcis clavier
  // ─────────────────────────────────────────────────────────────

  /**
   * Gère les raccourcis clavier globaux.
   * Ctrl+K → toggle recherche. Escape → ferme recherche.
   *
   * @param e événement clavier
   */
  private handleKeydown(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault();
      this.showGlobalSearch.update(v => !v);
    }
    if (e.key === 'Escape' && this.showGlobalSearch()) {
      this.showGlobalSearch.set(false);
      this.searchQuery.set('');
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Helpers template
  // ─────────────────────────────────────────────────────────────

  /**
   * Calcule le nombre de jours restants avant une deadline.
   *
   * @param deadline date limite
   * @returns nombre de jours (négatif si dépassée)
   */
  protected daysUntil(deadline: Date): number {
    const ms = deadline.getTime() - Date.now();
    return Math.ceil(ms / (1000 * 3600 * 24));
  }

  /**
   * Libellé humain pour le temps restant avant une échéance.
   *
   * @param deadline date limite
   * @returns libellé affiché (ex: 'Aujourd\'hui', 'Demain', 'Dans 3 jours', 'En retard')
   */
  protected deadlineLabel(deadline: Date): string {
    const d = this.daysUntil(deadline);
    if (d < 0)  return 'En retard';
    if (d === 0) return 'Aujourd\'hui';
    if (d === 1) return 'Demain';
    return `Dans ${d} jours`;
  }

  /**
   * Classe de fond du point de priorité (jetons du thème).
   *
   * @param priority priorité de la tâche
   * @returns classe Tailwind de fond
   */
  protected priorityClass(priority: string): string {
    switch (priority) {
      case 'high':   return 'bg-accent-red';
      case 'medium': return 'bg-accent-amber';
      default:       return 'bg-accent-green';
    }
  }

  /**
   * Libellé textuel de la priorité (le sens ne repose pas sur la seule couleur).
   *
   * @param priority priorité de la tâche
   * @returns libellé lisible
   */
  protected priorityLabel(priority: string): string {
    switch (priority) {
      case 'high':   return 'Priorité haute';
      case 'medium': return 'Priorité moyenne';
      default:       return 'Priorité basse';
    }
  }

  /**
   * Classe de couleur du texte d'échéance selon l'urgence.
   *
   * @param deadline date limite
   * @returns classe Tailwind de texte
   */
  protected deadlineClass(deadline: Date): string {
    const d = this.daysUntil(deadline);
    if (d <= 1) return 'text-danger font-medium';
    if (d <= 3) return 'text-severity-moderate font-medium';
    return 'text-ink-soft';
  }

  /** Ferme la recherche globale. */
  protected closeSearch(): void {
    this.showGlobalSearch.set(false);
    this.searchQuery.set('');
  }

  /** Classes Tailwind (texte + fond doux) d'une teinte de module. */
  protected toneClasses(tone: string): string {
    const t = MODULE_TONES[tone] ?? MODULE_TONES['neutral'];
    return `${t.text} ${t.bg}`;
  }

  /** Classe de texte d'une teinte de module. */
  protected toneText(tone: string): string {
    return (MODULE_TONES[tone] ?? MODULE_TONES['neutral']).text;
  }

  /** Classe de fond (aplat) d'une teinte de module, pour les pastilles de la timeline. */
  protected toneSolid(tone: string): string {
    return (MODULE_TONES[tone] ?? MODULE_TONES['neutral']).solid;
  }

  /** Convertit un nom d'icône du modèle en nom d'icône du design system. */
  protected asIcon(name: string): GdsIconName {
    return name as GdsIconName;
  }

  /** Variante de badge du design system pour la sévérité d'un badge de card. */
  protected badgeVariant(severity: string): GdsBadgeVariant {
    return severity === 'secondary' ? 'neutral' : (severity as GdsBadgeVariant);
  }

  /**
   * Visuel (icône du design system + teinte) d'une icône de module fournie par les données.
   * Les données du service portent des noms d'icônes historiques : ils sont traduits ici.
   *
   * @param legacyIcon nom d'icône historique (préfixe de l'ancienne bibliothèque d'icônes + nom)
   * @returns icône et teinte
   */
  protected moduleVisual(legacyIcon: string): { icon: GdsIconName; tone: string } {
    return LEGACY_ICONS[legacyIcon.replace(/^pi-/, '')] ?? { icon: 'circle-dot', tone: 'neutral' };
  }
}

/** Teintes de module : texte, fond doux et aplat, exprimés en jetons du thème (clair et sombre). */
const MODULE_TONES: Record<string, { text: string; bg: string; solid: string }> = {
  blue:    { text: 'text-accent-blue',   bg: 'bg-accent-blue-soft',   solid: 'bg-accent-blue' },
  indigo:  { text: 'text-accent-indigo', bg: 'bg-accent-indigo-soft', solid: 'bg-accent-indigo' },
  amber:   { text: 'text-accent-amber',  bg: 'bg-accent-amber-soft',  solid: 'bg-accent-amber' },
  green:   { text: 'text-accent-green',  bg: 'bg-accent-green-soft',  solid: 'bg-accent-green' },
  red:     { text: 'text-accent-red',    bg: 'bg-accent-red-soft',    solid: 'bg-accent-red' },
  brand:   { text: 'text-brand-600',     bg: 'bg-muted',              solid: 'bg-brand-600' },
  neutral: { text: 'text-ink-soft',      bg: 'bg-muted',              solid: 'bg-ink-faint' },
};

/** Traduction des icônes historiques des données du service vers le registre du design system. */
const LEGACY_ICONS: Record<string, { icon: GdsIconName; tone: string }> = {
  'book':        { icon: 'book-open',    tone: 'blue' },
  'shield':      { icon: 'file-check',   tone: 'indigo' },
  'sitemap':     { icon: 'activity',     tone: 'amber' },
  'box':         { icon: 'package',      tone: 'green' },
  'globe':       { icon: 'external-link', tone: 'brand' },
  'folder-open': { icon: 'file-text',    tone: 'neutral' },
  'euro':        { icon: 'credit-card',  tone: 'amber' },
  'cog':         { icon: 'settings',     tone: 'red' },
  'users':       { icon: 'users',        tone: 'blue' },
  'send':        { icon: 'arrow-right',  tone: 'blue' },
  'file-edit':   { icon: 'pencil',       tone: 'red' },
};

// ─────────────────────────────────────────────────────────────
// Définitions statiques des cards modules
// ─────────────────────────────────────────────────────────────

/**
 * Toutes les cards modules de la plateforme.
 * Filtrées dynamiquement dans `visibleCards` selon les rôles RBAC.
 */
const ALL_MODULE_CARDS: DashboardCard[] = [
  {
    id:         'studies',
    module:     'CTC',
    title:      'Études cliniques',
    subtitle:   'Gestion du portefeuille d\'études',
    route:      '/studies',
    icon:       'book-open',
    color:      'blue',
    colorLight: 'bg-accent-blue-soft',
    value:      '—',
    trend:      'Portefeuille actif',
    trendUp:    true,
    actions: [
      { label: 'Nouvelle étude', icon: 'plus',   route: '/studies/new' },
      { label: 'Rechercher',     icon: 'search', route: '/studies'     },
    ],
  },
  {
    id:         'ethics',
    module:     'ETHICS',
    title:      'Comité d\'Éthique',
    subtitle:   'Soumissions et avis CE',
    route:      '/ethics',
    icon:       'file-check',
    color:      'indigo',
    colorLight: 'bg-accent-indigo-soft',
    value:      '—',
    trend:      '4 dossiers en cours',
    trendUp:    true,
    requiredRoles: [
      SystemRole.CE_SECRETARY,
      SystemRole.CE_COORDINATOR,
      SystemRole.ADMIN_TENANT,
      SystemRole.SUPER_ADMIN,
    ],
    actions: [
      { label: 'Nouvelle soumission', icon: 'plus',   route: '/ethics/new' },
      { label: 'Calendrier CE',       icon: 'calendar', route: '/ethics'     },
    ],
  },
  {
    id:         'ctc',
    module:     'CTC',
    title:      'CTC',
    subtitle:   'Centre de Thérapie Cellulaire',
    route:      '/ctc',
    icon:       'activity',
    color:      'amber',
    colorLight: 'bg-accent-amber-soft',
    value:      '—',
    trend:      '11 dossiers actifs',
    trendUp:    true,
    requiredRoles: [
      SystemRole.CTC_DESK,
      SystemRole.CTC_CRA,
      SystemRole.CTC_PM,
      SystemRole.CTC_COFI,
      SystemRole.CTC_MANAGER,
      SystemRole.CTC_COORDINATOR,
      SystemRole.ADMIN_TENANT,
      SystemRole.SUPER_ADMIN,
    ],
    actions: [
      { label: 'Nouveau dossier', icon: 'plus',     route: '/ctc/new'  },
      { label: 'Tableau de bord', icon: 'chart-column', route: '/ctc'      },
    ],
  },
  {
    id:         'pharmacy',
    module:     'PHARMACY',
    title:      'Pharmacie',
    subtitle:   'Médicaments expérimentaux',
    route:      '/pharmacy',
    icon:       'package',
    color:      'green',
    colorLight: 'bg-accent-green-soft',
    value:      '—',
    trend:      '7 dispensations / jour',
    trendUp:    true,
    requiredRoles: [
      SystemRole.PHARMACIST,
      SystemRole.ADMIN_TENANT,
      SystemRole.SUPER_ADMIN,
    ],
    actions: [
      { label: 'Nouvelle dispensation', icon: 'plus',      route: '/pharmacy/dispense' },
      { label: 'Stock',                  icon: 'package-open', route: '/pharmacy'          },
    ],
  },
  {
    id:         'exchange',
    module:     'EXCHANGE',
    title:      'Échanges externes',
    subtitle:   'Portail partenaires et CRO',
    route:      '/exchange',
    icon:       'external-link',
    color:      'brand',
    colorLight: 'bg-muted',
    value:      '—',
    trend:      'Demandes actives',
    trendUp:    true,
    actions: [
      { label: 'Nouvelle demande', icon: 'plus',      route: '/exchange/new' },
      { label: 'Messagerie',       icon: 'message-square', route: '/exchange'      },
    ],
  },
  {
    id:         'documents',
    module:     'DOCUMENT',
    title:      'Documents',
    subtitle:   'GED — archivage sécurisé',
    route:      '/documents',
    icon:       'file-text',
    color:      'neutral',
    colorLight: 'bg-muted',
    value:      '—',
    trend:      'MinIO chiffré',
    trendUp:    true,
    actions: [
      { label: 'Déposer',     icon: 'upload', route: '/documents/upload' },
      { label: 'Rechercher',  icon: 'search', route: '/documents'         },
    ],
  },
  {
    id:         'billing',
    module:     'BILLING',
    title:      'Facturation',
    subtitle:   'Facturation et conventions',
    route:      '/billing',
    icon:       'credit-card',
    color:      'amber',
    colorLight: 'bg-accent-amber-soft',
    value:      '—',
    trend:      'Gestion financière',
    trendUp:    true,
    requiredRoles: [
      SystemRole.CTC_COFI,
      SystemRole.CTC_PM,
      SystemRole.CTC_MANAGER,
      SystemRole.CTC_COORDINATOR,
      SystemRole.ADMIN_TENANT,
      SystemRole.SUPER_ADMIN,
      SystemRole.PHARMACIST,
      SystemRole.CE_SECRETARY,
      SystemRole.CE_COORDINATOR,
    ],
    actions: [
      { label: 'Nouvelle facture',  icon: 'plus',     route: '/billing/new' },
      { label: 'Tableau de bord',   icon: 'chart-column', route: '/billing'     },
    ],
  },
  {
    id:         'admin',
    title:      'Administration',
    subtitle:   'Gestion des utilisateurs et tenant',
    route:      '/admin',
    icon:       'settings',
    color:      'red',
    colorLight: 'bg-accent-red-soft',
    value:      '—',
    trend:      'Configuration système',
    trendUp:    true,
    requiredRoles: [
      SystemRole.ADMIN_TENANT,
      SystemRole.SUPER_ADMIN,
    ],
    actions: [
      { label: 'Utilisateurs', icon: 'users', route: '/admin/users'  },
      { label: 'Audit logs',   icon: 'list',  route: '/admin/audit'  },
    ],
  },
];
