import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { GdsButton, GdsIcon, GdsInput, GdsSelect } from '@gilmotech/design-system';
import { GtAlert, GtAuthCard, GtPasswordField } from '@gilmotech/design-system/app';
import { ExchangeService } from '../../../core/services/exchange.service';
import { EXTERNAL_ROLE_OPTIONS } from '../../../core/models/exchange.model';

/**
 * Formulaire d'inscription pour les utilisateurs externes du portail Exchange.
 *
 * <p>Collecte les informations d'identification et le rôle de l'utilisateur.
 * Après succès, affiche un message demandant la vérification de l'email.
 */
@Component({
  selector: 'app-external-registration',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, GtAuthCard, GtAlert, GtPasswordField, GdsInput, GdsSelect, GdsButton, GdsIcon],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <gt-auth-card heading="CliniTrak Exchange" subtitle="Créer votre compte externe">

      @if (errorMessage()) {
        <div class="mb-4">
          <gt-alert variant="danger" heading="Erreur">{{ errorMessage() }}</gt-alert>
        </div>
      }

      @if (submitted()) {
        <div class="py-6 text-center">
          <gds-icon name="message-square" [size]="40" class="mb-4 text-brand-700" aria-hidden="true" />
          <h2 class="m-0 mb-2 text-xl font-semibold text-ink">Vérifiez votre email</h2>
          <p class="m-0 mb-6 text-ink-soft" data-testid="register-done">
            Un e-mail de vérification vous a été envoyé à votre adresse.
            Cliquez sur le lien qu’il contient pour activer votre compte.
          </p>
          <a routerLink="../login" class="no-underline">
            <gds-button variant="secondary">Retour à la connexion</gds-button>
          </a>
        </div>
      } @else {
        <form [formGroup]="registerForm" (ngSubmit)="onSubmit()" class="flex flex-col gap-4">

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <gds-input formControlName="firstName" label="Prénom" required placeholder="Prénom"
              autocomplete="given-name" [error]="requiredError('firstName')" />
            <gds-input formControlName="lastName" label="Nom" required placeholder="Nom de famille"
              autocomplete="family-name" [error]="requiredError('lastName')" />
          </div>

          <gds-input formControlName="email" label="Email" type="email" required
            placeholder="vous@organisation.com" autocomplete="email" [error]="emailError()" />

          <gds-input formControlName="organization" label="Organisation"
            placeholder="Firme, institution, hôpital..." autocomplete="organization" />

          <gds-select formControlName="role" label="Rôle" [options]="roleOptions"
            optionLabel="label" optionValue="value" placeholder="Sélectionner votre rôle"
            [error]="requiredError('role')" />

          <gt-password-field formControlName="password" label="Mot de passe"
            autocomplete="new-password" hint="Minimum 8 caractères" [error]="passwordError()" />

          <gds-button type="submit" block [loading]="isLoading()" [disabled]="registerForm.invalid || isLoading()">
            <gds-icon gdsIconLeading name="user-plus" [size]="18" />
            Créer mon compte
          </gds-button>
        </form>

        <p class="m-0 mt-6 text-center text-sm text-ink-soft">
          Déjà inscrit ?
          <a routerLink="../login" class="text-brand-700 hover:underline">Se connecter</a>
        </p>
      }
    </gt-auth-card>
  `,
})
export class ExternalRegistrationComponent {

  private readonly exchangeService = inject(ExchangeService);
  private readonly fb = inject(FormBuilder);

  /** Indique si la soumission est en cours. */
  protected readonly isLoading = signal(false);

  /** Indique si l'inscription a réussi (affiche le message de vérification). */
  protected readonly submitted = signal(false);

  /** Message d'erreur à afficher (vide si aucune erreur). */
  protected readonly errorMessage = signal('');

  /** Options de rôle pour le dropdown. */
  protected readonly roleOptions = EXTERNAL_ROLE_OPTIONS;

  protected readonly registerForm = this.fb.group({
    firstName:    ['', Validators.required],
    lastName:     ['', Validators.required],
    email:        ['', [Validators.required, Validators.email]],
    organization: [''],
    role:         ['', Validators.required],
    password:     ['', [Validators.required, Validators.minLength(8)]],
  });

  /** « Obligatoire » si le champ requis a été modifié puis laissé vide. */
  protected requiredError(name: 'firstName' | 'lastName' | 'role'): string {
    const c = this.registerForm.controls[name];
    return c.dirty && c.errors?.['required'] ? 'Obligatoire' : '';
  }

  /** Erreur du champ email (après modification). */
  protected emailError(): string {
    const c = this.registerForm.controls.email;
    if (!c.dirty) return '';
    if (c.errors?.['required']) return 'Obligatoire';
    if (c.errors?.['email']) return 'Format invalide';
    return '';
  }

  /** Erreur du champ mot de passe (après modification). */
  protected passwordError(): string {
    const c = this.registerForm.controls.password;
    if (!c.dirty) return '';
    if (c.errors?.['required']) return 'Obligatoire';
    if (c.errors?.['minlength']) return 'Minimum 8 caractères';
    return '';
  }

  /**
   * Soumet le formulaire d'inscription.
   * En cas de succès, affiche le message de vérification email.
   */
  protected onSubmit(): void {
    if (this.registerForm.invalid) return;

    this.isLoading.set(true);
    this.errorMessage.set('');

    const { firstName, lastName, email, organization, role, password } = this.registerForm.value;

    this.exchangeService.register({ firstName, lastName, email, organization, role, password }).subscribe({
      next: () => {
        this.submitted.set(true);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.error?.detail ?? 'Erreur lors de l\'inscription. Veuillez réessayer.');
      },
    });
  }
}
