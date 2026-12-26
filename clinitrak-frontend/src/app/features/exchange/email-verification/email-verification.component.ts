import { Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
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
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="tw-min-h-screen tw-bg-gradient-to-b tw-from-blue-50 tw-to-white tw-flex tw-items-center tw-justify-center tw-p-4">
      <div class="tw-w-full tw-max-w-md">
        <div class="tw-text-center tw-mb-8">
          <h1 class="tw-text-3xl tw-font-bold tw-text-blue-700">CliniTrak Exchange</h1>
          <p class="tw-text-gray-500 tw-mt-1">Vérification de votre adresse e-mail</p>
        </div>

        <div class="tw-bg-white tw-rounded-2xl tw-shadow-lg tw-p-8 tw-text-center" data-testid="verify-card">
          @switch (state()) {
            @case ('loading') {
              <i class="pi pi-spin pi-spinner tw-text-3xl tw-text-blue-600"></i>
              <p class="tw-mt-3 tw-text-gray-600" data-testid="verify-loading">Vérification en cours...</p>
            }
            @case ('success') {
              <h2 class="tw-text-xl tw-font-semibold tw-text-green-700 tw-mb-2" data-testid="verify-success">
                Adresse e-mail vérifiée
              </h2>
              <p class="tw-text-gray-600 tw-mb-6">Votre compte est activé. Vous pouvez maintenant vous connecter.</p>
              <a routerLink="/exchange/login"
                 class="tw-inline-block tw-bg-blue-600 tw-text-white tw-font-medium tw-rounded-lg tw-px-5 tw-py-2.5 hover:tw-bg-blue-700">
                Se connecter
              </a>
            }
            @default {
              <h2 class="tw-text-xl tw-font-semibold tw-text-red-700 tw-mb-2" data-testid="verify-failure">
                @if (state() === 'missing') {
                  Lien de vérification incomplet
                } @else if (state() === 'error') {
                  Vérification impossible pour le moment
                } @else {
                  Lien de vérification invalide ou expiré
                }
              </h2>
              <p class="tw-text-gray-600 tw-mb-6">
                @if (state() === 'missing') {
                  Aucun jeton de vérification n'a été trouvé dans ce lien. Ouvrez le lien tel qu'il figure dans l'e-mail reçu, ou demandez-en un nouveau ci-dessous.
                } @else if (state() === 'error') {
                  Le service est momentanément indisponible. Réessayez dans quelques instants.
                } @else {
                  Ce lien n'est plus valable : il a expiré ou il a déjà été utilisé. Si vous avez déjà vérifié votre adresse, connectez-vous. Sinon, demandez un nouvel e-mail.
                }
              </p>

              @if (state() !== 'error') {
                <form (submit)="$event.preventDefault(); resend()" class="tw-text-left tw-space-y-3">
                  <label for="resend-email" class="tw-text-sm tw-font-medium tw-text-gray-700">Votre adresse e-mail</label>
                  <input id="resend-email" type="email" [formControl]="email" autocomplete="email"
                         placeholder="vous@organisation.com"
                         class="tw-w-full tw-border tw-border-gray-300 tw-rounded-lg tw-px-3 tw-py-2" />
                  <button type="submit" [disabled]="email.invalid || isResending()"
                          class="tw-w-full tw-bg-blue-600 tw-text-white tw-font-medium tw-rounded-lg tw-px-5 tw-py-2.5 hover:tw-bg-blue-700 disabled:tw-opacity-50">
                    Renvoyer l'e-mail de vérification
                  </button>
                </form>
              }

              @if (resendMessage()) {
                <p class="tw-mt-4 tw-text-sm tw-text-green-700" data-testid="resend-done">{{ resendMessage() }}</p>
              }
              @if (resendError()) {
                <p class="tw-mt-4 tw-text-sm tw-text-red-600" data-testid="resend-error">{{ resendError() }}</p>
              }

              <p class="tw-mt-6 tw-text-sm tw-text-gray-500">
                <a routerLink="/exchange/login" class="tw-text-blue-600 hover:tw-underline">Aller à la connexion</a>
              </p>
            }
          }
        </div>
      </div>
    </div>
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
