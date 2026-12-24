import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { GdsButton, GdsCheckbox, GdsIcon, GdsInput } from '@gilmotech/design-system';
import { GtAlert, GtAuthCard, GtPasswordField } from '@gilmotech/design-system/app';
import { AuthService } from '../../../core/services/auth.service';
import { authError, isLoading } from '../../../core/store/auth.store';

/**
 * Page de connexion CliniTrak.
 *
 * <p>Carte d'authentification plein écran (design system). Gère les états loading,
 * erreur serveur, validation et succès avant redirection vers {@code returnUrl}.
 */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, GtAuthCard, GtAlert, GtPasswordField, GdsInput, GdsCheckbox, GdsButton, GdsIcon],
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class LoginComponent {

  private readonly authService = inject(AuthService);
  private readonly router      = inject(Router);
  private readonly fb          = inject(FormBuilder);

  protected readonly isLoading    = isLoading;
  protected readonly authError    = authError;
  protected readonly loginSuccess = signal(false);

  protected readonly loginForm = this.fb.group({
    email:      ['', [Validators.required, Validators.email]],
    password:   ['', [Validators.required, Validators.minLength(8)]],
    rememberMe: [false],
  });

  protected get emailCtrl()    { return this.loginForm.controls.email; }
  protected get passwordCtrl() { return this.loginForm.controls.password; }

  /** Message d'erreur du champ email (vide si valide ou non touché). */
  protected emailError(): string {
    const c = this.emailCtrl;
    if (!c.touched) return '';
    if (c.errors?.['required']) return "L'adresse email est obligatoire";
    if (c.errors?.['email']) return "Format d'email invalide";
    return '';
  }

  /** Message d'erreur du champ mot de passe (vide si valide ou non touché). */
  protected passwordError(): string {
    const c = this.passwordCtrl;
    if (!c.touched) return '';
    if (c.errors?.['required']) return 'Le mot de passe est obligatoire';
    if (c.errors?.['minlength']) return 'Minimum 8 caractères requis';
    return '';
  }

  /** Soumet le formulaire de connexion. */
  protected onSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    const { email, password } = this.loginForm.value;

    const tenantSlug = email!.split('@')[1]?.split('.')[0]?.toLowerCase() ?? '';
    if (tenantSlug) {
      localStorage.setItem('ct_tenant_override', tenantSlug);
    }

    this.authService.login({ email: email!, password: password! }).subscribe({
      next: () => {
        this.loginSuccess.set(true);
        setTimeout(() => {
          const returnUrl = new URLSearchParams(window.location.search).get('returnUrl') ?? '/dashboard';
          this.router.navigateByUrl(returnUrl);
        }, 900);
      },
    });
  }
}
