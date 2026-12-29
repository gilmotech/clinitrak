import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { GdsButton, GdsIcon, GdsInput } from '@gilmotech/design-system';
import { GtAlert, GtAuthCard, GtSpinner } from '@gilmotech/design-system/app';
import { ExchangeService } from '../../../core/services/exchange.service';

/** États de la page de vérification de l'e-mail. */
export type EmailVerificationState = 'loading' | 'success' | 'invalid' | 'missing' | 'error';

/**
 * Page publique de vérification de l'adresse e-mail d'un sponsor (portail Exchange).
 *
 * <p>Atteinte via le lien envoyé par le serveur : {@code /exchange/verify?token=<jeton>}. Lit le jeton, appelle
 * {@code GET /api/v1/exchange/auth/verify/{token}} puis affiche le succès (bouton vers la connexion) ou un échec
 * (jeton invalide, expiré ou déjà utilisé) avec la possibilité de demander un nouvel e-mail.
 */
@Component({
  selector: 'app-email-verification',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, GtAuthCard, GtAlert, GtSpinner, GdsInput, GdsButton, GdsIcon],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <gt-auth-card heading="CliniTrak Exchange" subtitle="Vérification de votre adresse e-mail">
      <div data-testid="verify-card" class="text-center">
        @switch (state()) {
          @case ('loading') {
            <div class="flex flex-col items-center gap-3 py-4 text-ink-soft">
              <gt-spinner />
              <p class="m-0" data-testid="verify-loading">Vérification en cours...</p>
            </div>
          }
          @case ('success') {
            <h2 class="m-0 mb-2 text-xl font-semibold text-accent-green" data-testid="verify-success">Adresse e-mail vérifiée</h2>
            <p class="m-0 mb-6 text-ink-soft">Votre compte est activé. Vous pouvez maintenant vous connecter.</p>
            <a routerLink="/exchange/login" class="no-underline">
              <gds-button block>
                <gds-icon gdsIconLeading name="arrow-right" [size]="18" />
                Se connecter
              </gds-button>
            </a>
          }
          @default {
            <h2 class="m-0 mb-2 text-xl font-semibold text-accent-red" data-testid="verify-failure">
              @if (state() === 'missing') {
                Lien de vérification incomplet
              } @else if (state() === 'error') {
                Vérification impossible pour le moment
              } @else {
                Lien de vérification invalide ou expiré
              }
            </h2>
            <p class="m-0 mb-6 text-ink-soft">
              @if (state() === 'missing') {
                Aucun jeton de vérification n'a été trouvé dans ce lien. Ouvrez le lien tel qu'il figure dans l'e-mail reçu, ou demandez-en un nouveau ci-dessous.
              } @else if (state() === 'error') {
                Le service est momentanément indisponible. Réessayez dans quelques instants.
              } @else {
                Ce lien n'est plus valable : il a expiré ou il a déjà été utilisé. Si vous avez déjà vérifié votre adresse, connectez-vous. Sinon, demandez un nouvel e-mail.
              }
            </p>

            @if (state() !== 'error') {
              <form (submit)="$event.preventDefault(); resend()" class="flex flex-col gap-3 text-left">
                <gds-input
                  [formControl]="email" type="email" label="Votre adresse e-mail" autocomplete="email"
                  placeholder="vous@organisation.com" inputId="resend-email"
                />
                <gds-button type="submit" block [disabled]="email.invalid || isResending()" [loading]="isResending()">
                  Renvoyer l'e-mail de vérification
                </gds-button>
              </form>
            }

            @if (resendMessage()) {
              <div class="mt-4 text-left" data-testid="resend-done"><gt-alert variant="success">{{ resendMessage() }}</gt-alert></div>
            }
            @if (resendError()) {
              <div class="mt-4 text-left" data-testid="resend-error"><gt-alert variant="danger">{{ resendError() }}</gt-alert></div>
            }

            <p class="m-0 mt-6 text-sm text-ink-soft">
              <a routerLink="/exchange/login" class="text-brand-700 hover:underline">Aller à la connexion</a>
            </p>
          }
        }
      </div>
    </gt-auth-card>
  `,
})
export class EmailVerificationComponent implements OnInit {

  private readonly exchangeService = inject(ExchangeService);
  private readonly route = inject(ActivatedRoute);

  /** État courant de la vérification. */
  protected readonly state = signal<EmailVerificationState>('loading');

  /** Adresse saisie pour le renvoi. */
  protected readonly email = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] });

  /** Renvoi en cours. */
  protected readonly isResending = signal(false);

  /** Message neutre affiché après un renvoi. */
  protected readonly resendMessage = signal('');

  /** Erreur de renvoi. */
  protected readonly resendError = signal('');

  /** Lit le jeton dans l'URL et lance la vérification. */
  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token')?.trim();
    if (!token) {
      this.state.set('missing');
      return;
    }
    this.exchangeService.verifyEmail(token).subscribe({
      next: () => this.state.set('success'),
      error: (err: HttpErrorResponse) => this.state.set(err.status === 404 || err.status === 400 ? 'invalid' : 'error'),
    });
  }

  /** Demande l'envoi d'un nouvel e-mail de vérification (réponse neutre du serveur). */
  protected resend(): void {
    if (this.email.invalid || this.isResending()) return;
    this.isResending.set(true);
    this.resendMessage.set('');
    this.resendError.set('');
    this.exchangeService.resendVerification(this.email.value.trim()).subscribe({
      next: () => {
        this.isResending.set(false);
        this.resendMessage.set('Si un compte non vérifié existe pour cette adresse, un nouvel e-mail vient d\'être envoyé. Le lien est valable pour une durée limitée.');
      },
      error: () => {
        this.isResending.set(false);
        this.resendError.set('Le renvoi a échoué. Réessayez dans quelques instants.');
      },
    });
  }
}
