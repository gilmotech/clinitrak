import { Component, inject, input, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GdsModal, GdsMultiSelect, GdsToastService,
} from '@gilmotech/design-system';
import { GtSpinner } from '@gilmotech/design-system/app';
import { AdminService } from '../../../core/services/admin.service';
import {
  AdminTenant,
  MODULE_OPTIONS,
  ModuleType,
  TenantStatistics,
} from '../../../core/models/admin.model';

/**
 * Page de configuration détaillée d'un tenant.
 *
 * <p>Permet de modifier les paramètres de configuration (format numéro CE,
 * timezone, langue, quotas), les modules actifs et d'inviter des utilisateurs.
 * Affiche également les statistiques d'utilisation du tenant.
 */
@Component({
  selector: 'app-tenant-config',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    GdsButton,
    GdsCard,
    GdsIcon,
    GdsInput,
    GdsInputNumber,
    GdsModal,
    GdsMultiSelect,
    GtSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="mx-auto flex max-w-5xl flex-col gap-6">

      <!-- Navigation -->
      <div>
        <a routerLink="/admin/tenants" class="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
          <gds-icon name="chevron-left" [size]="16" />
          Retour à la liste des tenants
        </a>
        <h1 class="m-0 mt-1 text-2xl font-semibold text-ink">
          Configuration — {{ tenant()?.name ?? 'Chargement…' }}
        </h1>
        @if (tenant()) {
          <p class="m-0 text-sm text-ink-soft">Slug : {{ tenant()!.slug }}</p>
        }
      </div>

      @if (isLoading() && !tenant()) {
        <div class="flex justify-center py-16 text-ink-faint">
          <gt-spinner [size]="40" label="Chargement du tenant" />
        </div>
      } @else if (tenant()) {

        <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">

          <!-- Statistiques -->
          <div class="grid grid-cols-3 gap-4 lg:col-span-3">
            <gds-card variant="outlined">
              <div class="text-center">
                <p class="m-0 text-3xl font-bold text-accent-blue">{{ stats()?.userCount ?? 0 }}</p>
                <p class="m-0 mt-1 text-sm text-ink-soft">Utilisateurs</p>
              </div>
            </gds-card>
            <gds-card variant="outlined">
              <div class="text-center">
                <p class="m-0 text-3xl font-bold text-accent-indigo">{{ stats()?.studyCount ?? 0 }}</p>
                <p class="m-0 mt-1 text-sm text-ink-soft">Études totales</p>
              </div>
            </gds-card>
            <gds-card variant="outlined">
              <div class="text-center">
                <p class="m-0 text-3xl font-bold text-accent-green">{{ stats()?.activeStudies ?? 0 }}</p>
                <p class="m-0 mt-1 text-sm text-ink-soft">Études actives</p>
              </div>
            </gds-card>
          </div>

          <!-- Formulaire configuration -->
          <div class="lg:col-span-2">
            <gds-card variant="outlined">
              <h2 class="m-0 mb-4 text-lg font-semibold text-ink">Paramètres de configuration</h2>
              <form [formGroup]="configForm" (ngSubmit)="saveConfig()" class="flex flex-col gap-5">

                <gds-input label="Format numéro CE" formControlName="ceNumberFormat" placeholder="CE-{YEAR}-{SEQ}" />
                <gds-input label="Fuseau horaire" formControlName="timezone" placeholder="Europe/Brussels" />
                <gds-input label="Langue par défaut" formControlName="defaultLanguage" placeholder="fr" />

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <gds-input-number label="Nb utilisateurs max" formControlName="maxUsers" [min]="1" placeholder="50" />
                  <gds-input-number label="Quota stockage (Go)" formControlName="storageQuotaGb" [min]="1" placeholder="100" />
                </div>

                <gds-multi-select
                  label="Modules actifs"
                  formControlName="activeModules"
                  [options]="moduleOptions"
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Sélectionner les modules"
                  selectAllLabel="Tout sélectionner"
                  selectedItemsLabel="{0} modules sélectionnés"
                  clearLabel="Tout effacer"
                />

                <gds-button type="submit" [block]="true" [loading]="isSaving()">
                  <gds-icon gdsIconLeading name="check" [size]="18" />
                  Enregistrer la configuration
                </gds-button>
              </form>
            </gds-card>
          </div>

          <!-- Inviter un utilisateur -->
          <div>
            <gds-card variant="outlined">
              <h2 class="m-0 mb-2 text-lg font-semibold text-ink">Invitations</h2>
              <p class="m-0 mb-4 text-sm text-ink-soft">Invitez un utilisateur à rejoindre ce tenant.</p>
              <gds-button [block]="true" (click)="showInviteDialog.set(true)">
                <gds-icon gdsIconLeading name="user-plus" [size]="18" />
                Inviter un utilisateur
              </gds-button>

              @if (lastInvite()) {
                <div class="mt-4 rounded-control border border-accent-green bg-accent-green-soft p-3 text-sm" role="status">
                  <p class="m-0 font-medium text-ink">Invitation envoyée !</p>
                  <p class="m-0 text-ink-soft">{{ lastInvite()!.email }}</p>
                </div>
              }
            </gds-card>
          </div>

        </div>
      }

      <!-- Modale invitation -->
      <gds-modal
        [open]="showInviteDialog()"
        heading="Inviter un utilisateur"
        size="md"
        closeLabel="Fermer"
        (dismiss)="showInviteDialog.set(false)"
      >
        <form [formGroup]="inviteForm" (ngSubmit)="submitInvite()" class="flex flex-col gap-4">
          <gds-input label="Email" required type="email" formControlName="email" placeholder="user@institution.be" />
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <gds-input label="Prénom" formControlName="firstName" placeholder="Prénom" />
            <gds-input label="Nom" formControlName="lastName" placeholder="Nom" />
          </div>
          <gds-input label="Rôle" formControlName="role" placeholder="ROLE_CTC_DESK" />
        </form>

        <div gdsFooter class="flex justify-end gap-2">
          <gds-button variant="ghost" (click)="showInviteDialog.set(false)">Annuler</gds-button>
          <gds-button [loading]="isInviting()" [disabled]="inviteForm.invalid || isInviting()" (click)="submitInvite()">
            <gds-icon gdsIconLeading name="arrow-right" [size]="18" />
            Envoyer l'invitation
          </gds-button>
        </div>
      </gds-modal>

    </div>
  `,
})
export class TenantConfigComponent implements OnInit {

  private readonly adminService = inject(AdminService);
  private readonly fb = inject(FormBuilder);
  private readonly toasts = inject(GdsToastService);

  /** Identifiant du tenant depuis la route (paramètre :id). */
  readonly id = input.required<string>();

  /** Tenant courant. */
  protected readonly tenant = signal<AdminTenant | null>(null);

  /** Statistiques du tenant courant. */
  protected readonly stats = signal<TenantStatistics | null>(null);

  /** Indique si le chargement est en cours. */
  protected readonly isLoading = signal(false);

  /** Indique si la sauvegarde de config est en cours. */
  protected readonly isSaving = signal(false);

  /** Indique si l'invitation est en cours. */
  protected readonly isInviting = signal(false);

  /** Dernière invitation envoyée. */
  protected readonly lastInvite = signal<{ email: string; status: string } | null>(null);

  /** Visibilité de la modale d'invitation. */
  protected readonly showInviteDialog = signal(false);

  protected readonly moduleOptions = MODULE_OPTIONS;

  protected readonly configForm = this.fb.group({
    ceNumberFormat:  [''],
    timezone:        [''],
    defaultLanguage: [''],
    maxUsers:        [null as number | null],
    storageQuotaGb:  [null as number | null],
    activeModules:   [[] as ModuleType[]],
  });

  protected readonly inviteForm = this.fb.group({
    email:     ['', [Validators.required, Validators.email]],
    firstName: [''],
    lastName:  [''],
    role:      [''],
  });

  /** Charge le tenant et ses statistiques. */
  ngOnInit(): void {
    this.isLoading.set(true);
    const id = this.id();

    this.adminService.getTenantStatistics(id).subscribe({
      next: (s) => this.stats.set(s),
      error: () => {},
    });

    // Charge depuis la liste (pas d'endpoint getById documenté — utilise getTenants)
    this.adminService.getTenants().subscribe({
      next: (list) => {
        const t = list.find(x => x.id === id) ?? null;
        this.tenant.set(t);
        if (t) {
          this.configForm.patchValue({
            activeModules: t.activeModules,
          });
        }
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false),
    });
  }

  /**
   * Sauvegarde la configuration du tenant.
   */
  protected saveConfig(): void {
    if (!this.tenant()) return;
    this.isSaving.set(true);

    this.adminService.updateTenantConfig(this.tenant()!.id, this.configForm.value as Record<string, unknown>).subscribe({
      next: (updated) => {
        this.tenant.set(updated);
        this.isSaving.set(false);
        this.toasts.success('Configuration enregistrée.');
      },
      error: () => {
        this.isSaving.set(false);
        this.toasts.error('Impossible d\'enregistrer la configuration.');
      },
    });
  }

  /**
   * Envoie une invitation à un utilisateur.
   */
  protected submitInvite(): void {
    if (this.inviteForm.invalid || !this.tenant()) return;
    this.isInviting.set(true);

    this.adminService.inviteUser(this.tenant()!.id, this.inviteForm.value as Record<string, unknown>).subscribe({
      next: (result) => {
        this.lastInvite.set(result);
        this.isInviting.set(false);
        this.showInviteDialog.set(false);
        this.toasts.success('Invitation envoyée.');
        this.inviteForm.reset();
      },
      error: () => {
        this.isInviting.set(false);
        this.toasts.error('Impossible d\'envoyer l\'invitation.');
      },
    });
  }
}
