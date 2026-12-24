import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { GdsButton, GdsIcon, GdsInput } from '@gilmotech/design-system';
import { GtAlert, GtAuthCard, GtPasswordField } from '@gilmotech/design-system/app';
import { ExchangeService } from '../../../core/services/exchange.service';

/**
 * Page de connexion spécifique aux utilisateurs externes du portail Exchange.
 *
 * <p>Distinct du login interne CliniTrak. Stocke le token Exchange dans
 * localStorage sous {@code exchange_access_token} et redirige vers le suivi.
 */
@Component({
  selector: 'app-exchange-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, GtAuthCard, GtAlert, GtPasswordField, GdsInput, GdsButton, GdsIcon],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <gt-auth-card heading="CliniTrak Exchange" subtitle="Connexion au portail externe">

      @if (errorMessage()) {
        <div class="mb-4">
          <gt-alert variant="danger" heading="Erreur de connexion">{{ errorMessage() }}</gt-alert>
        </div>
      }

      <form [formGroup]="loginForm" (ngSubmit)="onSubmit()" class="flex flex-col gap-4">
        <gds-input
          formControlName="email"
          label="Email"
          type="email"
          required
          placeholder="vous@organisation.com"
          autocomplete="email"
          [error]="emailError()"
        />

        <gt-password-field
          formControlName="password"
          label="Mot de passe"
          autocomplete="current-password"
          [error]="passwordError()"
        />

        <gds-button type="submit" block [loading]="isLoading()" [disabled]="loginForm.invalid || isLoading()">
          <gds-icon gdsIconLeading name="arrow-right" [size]="18" />
          Se connecter
        </gds-button>
      </form>

      <div class="mt-6 space-y-1 text-center text-sm text-ink-soft">
        <p class="m-0">
          Pas encore de compte ?
          <a routerLink="../register" class="text-brand-700 hover:underline">S'inscrire</a>
        </p>
        <p class="m-0">
          <a routerLink="../" class="text-ink-faint hover:underline">Retour à l'accueil</a>
        </p>
      </div>
    </gt-auth-card>
  `,
})
export class ExchangeLoginComponent {

  private readonly exchangeService = inject(ExchangeService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  /** Indique si la requête de login est en cours. */
  protected readonly isLoading = signal(false);

  /** Message d'erreur de connexion (vide si aucune erreur). */
  protected readonly errorMessage = signal('');

  protected readonly loginForm = this.fb.group({
    email:    ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  /** Erreur du champ email (après modification). */
  protected emailError(): string {
    const c = this.loginForm.controls.email;
    if (!c.dirty) return '';
    if (c.errors?.['required']) return "L'email est obligatoire";
    if (c.errors?.['email']) return "Format d'email invalide";
    return '';
  }

  /** Erreur du champ mot de passe (après modification). */
  protected passwordError(): string {
    const c = this.loginForm.controls.password;
    return c.dirty && c.errors?.['required'] ? 'Le mot de passe est obligatoire' : '';
  }

  /**
   * Soumet le formulaire de connexion Exchange.
   * En cas de succès, navigue vers le suivi des demandes.
   */
  protected onSubmit(): void {
    if (this.loginForm.invalid) return;

    this.isLoading.set(true);
    this.errorMessage.set('');

    const { email, password } = this.loginForm.value;

    this.exchangeService.login(email!, password!).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/exchange/tracking']);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.error?.detail ?? 'Identifiants incorrects. Veuillez réessayer.');
      },
    });
  }
}
