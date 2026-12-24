import { Component, inject, input, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SlicePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { GdsBadge, GdsButton, GdsIcon, GdsTextarea } from '@gilmotech/design-system';
import { GtSpinner } from '@gilmotech/design-system/app';
import { ExchangeService } from '../../../core/services/exchange.service';
import { ExchangeMessage, SenderType } from '../../../core/models/exchange.model';

/**
 * Interface de messagerie entre l'utilisateur externe et les équipes internes.
 *
 * <p>Affiche les messages sous forme de bulles chat :
 * - Messages internes : bulle à gauche (fond bleu clair)
 * - Messages externes : bulle à droite (fond vert clair)
 */
@Component({
  selector: 'app-messaging',
  standalone: true,
  imports: [FormsModule, SlicePipe, RouterLink, GdsBadge, GdsButton, GdsIcon, GdsTextarea, GtSpinner],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="min-h-screen bg-canvas p-6">
      <div class="mx-auto max-w-3xl">

        <!-- En-tête -->
        <div class="mb-6">
          <a routerLink="/exchange/tracking" class="text-sm text-brand-700 hover:underline">
            &larr; Retour au suivi
          </a>
          <h1 class="m-0 mt-1 text-2xl font-bold text-ink">
            Messagerie — Demande #{{ requestId() | slice:0:8 }}
          </h1>
        </div>

        <!-- Zone de messages -->
        <div class="flex h-[70vh] flex-col rounded-card border border-border bg-surface">

          <!-- Liste des messages -->
          <div class="flex flex-1 flex-col gap-4 overflow-y-auto p-6">

            @if (isLoading()) {
              <div class="flex justify-center py-8"><gt-spinner /></div>
            } @else if (messages().length === 0) {
              <div class="py-12 text-center text-ink-faint">
                <gds-icon name="message-square" [size]="48" class="mb-4" aria-hidden="true" />
                <p class="m-0">Aucun message pour le moment.</p>
                <p class="m-0 text-sm">Démarrez la conversation ci-dessous.</p>
              </div>
            } @else {
              @for (msg of messages(); track msg.id) {
                @if (msg.senderType === SenderType.INTERNAL) {
                  <!-- Message interne (gauche) -->
                  <div class="mr-8 flex flex-col items-start">
                    <div class="max-w-lg rounded-card rounded-tl-none border border-accent-blue bg-accent-blue-soft px-4 py-3">
                      <div class="mb-1 flex items-center gap-2">
                        <gds-badge variant="info">Équipe interne</gds-badge>
                      </div>
                      <p class="m-0 whitespace-pre-wrap text-sm text-ink">{{ msg.content }}</p>
                    </div>
                    <span class="ml-1 mt-1 text-xs text-ink-faint">
                      {{ msg.sentAt | slice:0:10 }} à {{ msg.sentAt | slice:11:16 }}
                    </span>
                  </div>
                } @else {
                  <!-- Message externe (droite) -->
                  <div class="ml-8 flex flex-col items-end">
                    <div class="max-w-lg rounded-card rounded-tr-none border border-accent-green bg-accent-green-soft px-4 py-3">
                      <div class="mb-1 flex items-center justify-end gap-2">
                        <gds-badge variant="success">Vous</gds-badge>
                      </div>
                      <p class="m-0 whitespace-pre-wrap text-sm text-ink">{{ msg.content }}</p>
                    </div>
                    <span class="mr-1 mt-1 text-xs text-ink-faint">
                      {{ msg.sentAt | slice:0:10 }} à {{ msg.sentAt | slice:11:16 }}
                    </span>
                  </div>
                }
              }
            }
          </div>

          <!-- Zone de saisie -->
          <div class="border-t border-border p-4">
            <div class="flex items-end gap-3">
              <gds-textarea
                class="flex-1"
                ariaLabel="Votre message"
                [(ngModel)]="newMessage"
                placeholder="Écrivez votre message..."
                [rows]="3"
                resize="none"
                (keydown.ctrl.enter)="sendMessage()"
              />
              <gds-button [loading]="isSending()" [disabled]="!newMessage.trim() || isSending()" (click)="sendMessage()">
                <gds-icon gdsIconLeading name="arrow-right" [size]="18" />
                Envoyer
              </gds-button>
            </div>
            <p class="m-0 mt-1 text-xs text-ink-faint">Ctrl+Entrée pour envoyer rapidement</p>
          </div>
        </div>

      </div>
    </div>
  `,
})
export class MessagingComponent implements OnInit {

  private readonly exchangeService = inject(ExchangeService);

  /** Identifiant de la demande fourni par la route. */
  readonly requestId = input.required<string>();

  /** Messages du fil de discussion. */
  protected readonly messages = signal<ExchangeMessage[]>([]);

  /** Indique si les messages sont en cours de chargement. */
  protected readonly isLoading = signal(false);

  /** Indique si un envoi est en cours. */
  protected readonly isSending = signal(false);

  /** Contenu du message en cours de saisie. */
  protected newMessage = '';

  /** Référence à l'enum pour le template. */
  protected readonly SenderType = SenderType;

  /** Charge les messages au chargement du composant. */
  ngOnInit(): void {
    this.loadMessages(this.requestId());
  }

  /**
   * Charge les messages pour la demande courante.
   *
   * @param requestId Identifiant de la demande
   */
  private loadMessages(requestId: string): void {
    this.isLoading.set(true);
    this.exchangeService.getMessages(requestId).subscribe({
      next: (msgs) => {
        this.messages.set(msgs);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false),
    });
  }

  /**
   * Envoie le message saisi et l'ajoute à la liste.
   */
  protected sendMessage(): void {
    const content = this.newMessage.trim();
    if (!content) return;

    this.isSending.set(true);
    this.exchangeService.sendMessage(this.requestId(), content).subscribe({
      next: (msg) => {
        this.messages.update(msgs => [...msgs, msg]);
        this.newMessage = '';
        this.isSending.set(false);
      },
      error: () => this.isSending.set(false),
    });
  }
}
