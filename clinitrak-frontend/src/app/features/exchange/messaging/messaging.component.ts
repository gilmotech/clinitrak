import { Component, inject, input, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SlicePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { CardModule } from 'primeng/card';
import { TagModule } from 'primeng/tag';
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
  imports: [FormsModule, SlicePipe, RouterLink, ButtonModule, InputTextareaModule, CardModule, TagModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="min-h-screen bg-gray-50 p-6">
      <div class="max-w-3xl mx-auto">

        <!-- En-tête -->
        <div class="mb-6">
          <a routerLink="/exchange/tracking" class="text-blue-600 hover:underline text-sm">
            &larr; Retour au suivi
          </a>
          <h1 class="text-2xl font-bold text-gray-900 mt-1">
            Messagerie — Demande #{{ requestId() | slice:0:8 }}
          </h1>
        </div>

        <!-- Zone de messages -->
        <div class="bg-white rounded-xl shadow flex flex-col" style="height: 70vh;">

          <!-- Liste des messages -->
          <div class="flex-1 overflow-y-auto p-6 space-y-4" #scrollContainer>

            @if (isLoading()) {
              <div class="text-center py-8 text-gray-400">
                <i class="pi pi-spin pi-spinner text-2xl"></i>
              </div>
            } @else if (messages().length === 0) {
              <div class="text-center py-12 text-gray-400">
                <i class="pi pi-comments text-5xl block mb-4"></i>
                <p>Aucun message pour le moment.</p>
                <p class="text-sm">Démarrez la conversation ci-dessous.</p>
              </div>
            } @else {
              @for (msg of messages(); track msg.id) {
                @if (msg.senderType === SenderType.INTERNAL) {
                  <!-- Message interne (gauche, fond bleu) -->
                  <div class="flex flex-col items-start mr-8">
                    <div class="bg-blue-50 border border-blue-100 rounded-xl rounded-tl-none px-4 py-3 max-w-lg">
                      <div class="flex items-center gap-2 mb-1">
                        <p-tag value="Équipe interne" severity="info" styleClass="text-xs" />
                      </div>
                      <p class="text-sm text-gray-800 whitespace-pre-wrap">{{ msg.content }}</p>
                    </div>
                    <span class="text-xs text-gray-400 mt-1 ml-1">
                      {{ msg.sentAt | slice:0:16 | slice:0:10 }} à {{ msg.sentAt | slice:11:16 }}
                    </span>
                  </div>
                } @else {
                  <!-- Message externe (droite, fond vert) -->
                  <div class="flex flex-col items-end ml-8">
                    <div class="bg-green-50 border border-green-100 rounded-xl rounded-tr-none px-4 py-3 max-w-lg">
                      <div class="flex items-center gap-2 mb-1 justify-end">
                        <p-tag value="Vous" severity="success" styleClass="text-xs" />
                      </div>
                      <p class="text-sm text-gray-800 whitespace-pre-wrap">{{ msg.content }}</p>
                    </div>
                    <span class="text-xs text-gray-400 mt-1 mr-1">
                      {{ msg.sentAt | slice:0:10 }} à {{ msg.sentAt | slice:11:16 }}
                    </span>
                  </div>
                }
              }
            }
          </div>

          <!-- Zone de saisie -->
          <div class="border-t border-gray-200 p-4">
            <div class="flex gap-3 items-end">
              <textarea
                pInputTextarea
                [(ngModel)]="newMessage"
                placeholder="Écrivez votre message..."
                rows="3"
                class="flex-1 resize-none"
                (keydown.ctrl.enter)="sendMessage()"
              ></textarea>
              <p-button
                icon="pi pi-send"
                label="Envoyer"
                (onClick)="sendMessage()"
                [loading]="isSending()"
                [disabled]="!newMessage.trim() || isSending()"
              />
            </div>
            <p class="text-xs text-gray-400 mt-1">Ctrl+Entrée pour envoyer rapidement</p>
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
