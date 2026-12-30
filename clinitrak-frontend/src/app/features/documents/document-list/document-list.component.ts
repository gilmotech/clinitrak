import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  GdsBadge, GdsBadgeVariant, GdsButton, GdsCard, GdsIcon, GdsIconName, GdsInput, GdsModal, GdsSelect, GdsToastService,
} from '@gilmotech/design-system';
import { GtConfirmDialog, GtPageHeader, GtTooltip } from '@gilmotech/design-system/app';
import { GdsFileDrop } from '@gilmotech/design-system/file-drop';
import { GdsTable, GdsTableCell, GdsTableColumn, GdsTableLazyEvent } from '@gilmotech/design-system/table';
import { catchError, throwError } from 'rxjs';
import { DocumentService } from '../../../core/services/document.service';
import { ExportService } from '../../../core/services/export.service';
import {
  DocumentModule,
  DocumentResponse,
  DocumentType,
  DocumentUploadMetadata,
} from '../../../core/models/document.model';

/** Option de liste déroulante générique. */
interface SelectOption {
  label: string;
  value: string;
}

/**
 * Composant de liste et gestion des documents (GED CliniTrak).
 *
 * <p>Fonctionnalités :
 * <ul>
 *   <li>Dépôt de fichier via gds-file-drop dans une modale (glisser-déposer)</li>
 *   <li>Liste paginée (serveur) avec filtres par type, module et recherche</li>
 *   <li>Téléchargement via URL pré-signée MinIO</li>
 *   <li>Suppression avec confirmation (gt-confirm-dialog)</li>
 *   <li>Export CSV</li>
 * </ul>
 */
@Component({
  selector: 'app-document-list',
  standalone: true,
  imports: [
    FormsModule,
    DatePipe,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsFileDrop,
    GdsIcon,
    GdsInput,
    GdsModal,
    GdsSelect,
    GdsTable,
    GdsTableCell,
    GtConfirmDialog,
    GtPageHeader,
    GtTooltip,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Documents" subtitle="Gestion électronique des documents de la recherche clinique">
        <gds-button variant="secondary" [disabled]="documents().length === 0" (click)="onExportCsv()">
          <gds-icon gdsIconLeading name="file-text" [size]="18" />
          Exporter CSV
        </gds-button>
        <gds-button (click)="openUpload()">
          <gds-icon gdsIconLeading name="upload" [size]="18" />
          Déposer un document
        </gds-button>
      </gt-page-header>

      <!-- Filtres -->
      <div class="flex flex-wrap items-end gap-3">
        <gds-input
          class="w-64"
          label="Recherche"
          type="search"
          leadingIcon="search"
          placeholder="Rechercher un document…"
          [(ngModel)]="searchQuery"
          (ngModelChange)="onSearch()"
        />
        <gds-select
          class="min-w-[200px]"
          label="Type"
          [options]="documentTypeOptions"
          optionLabel="label"
          optionValue="value"
          placeholder="Tous les types"
          clearable
          clearLabel="Effacer le filtre"
          [(ngModel)]="filterType"
          (ngModelChange)="loadDocuments()"
        />
        <gds-select
          class="min-w-[200px]"
          label="Module"
          [options]="moduleOptions"
          optionLabel="label"
          optionValue="value"
          placeholder="Tous les modules"
          clearable
          clearLabel="Effacer le filtre"
          [(ngModel)]="filterModule"
          (ngModelChange)="loadDocuments()"
        />
        <span class="ml-auto text-sm text-ink-soft">{{ totalRecords() }} document(s)</span>
      </div>

      <!-- Tableau des documents -->
      <gds-card variant="outlined" padding="p-0 overflow-x-auto">
        <gds-table
          [value]="documents()"
          [columns]="columns"
          [loading]="isLoading()"
          dataKey="id"
          lazy
          paginator
          [rows]="pageSize"
          [rowsPerPageOptions]="[10, 25, 50]"
          [totalRecords]="totalRecords()"
          [sortable]="false"
          size="sm"
          striped
          ariaLabel="Liste des documents"
          emptyMessage="Aucun document trouvé. Déposez votre premier document avec le bouton « Déposer un document »."
          rowsPerPageLabel="Lignes par page"
          paginationLabel="Pagination"
          firstPageLabel="Première page"
          previousPageLabel="Page précédente"
          nextPageLabel="Page suivante"
          lastPageLabel="Dernière page"
          pageLinkLabel="Page {page}"
          currentPageReportTemplate="{first} – {last} sur {totalRecords}"
          (lazyLoad)="onLazyLoad($event)"
        >
          <ng-template gdsCell="originalFileName" let-doc="row">
            <div class="flex items-center gap-2">
              <gds-icon [name]="getFileIcon(doc.mimeType)" [size]="18" class="text-ink-faint" />
              <div class="min-w-0">
                <span class="block max-w-[180px] truncate text-sm font-medium text-ink" [gtTooltip]="doc.originalFileName">
                  {{ doc.originalFileName }}
                </span>
                @if (doc.description) {
                  <span class="block text-xs text-ink-faint">{{ doc.description }}</span>
                }
              </div>
            </div>
          </ng-template>

          <ng-template gdsCell="documentType" let-doc="row">
            <gds-badge variant="info">{{ documentService.getDocumentTypeLabel(doc.documentType) }}</gds-badge>
          </ng-template>

          <ng-template gdsCell="module" let-doc="row">
            <gds-badge [variant]="getModuleVariant(doc.module)">{{ documentService.getModuleLabel(doc.module) }}</gds-badge>
          </ng-template>

          <ng-template gdsCell="version" let-doc="row">
            <span class="text-sm text-ink-soft">v{{ doc.version }}</span>
          </ng-template>

          <ng-template gdsCell="fileSize" let-doc="row">
            <span class="whitespace-nowrap text-sm text-ink-soft">{{ documentService.formatFileSize(doc.fileSize) }}</span>
          </ng-template>

          <ng-template gdsCell="uploadedAt" let-doc="row">
            <span class="whitespace-nowrap text-sm text-ink-soft">{{ doc.uploadedAt | date:'dd/MM/yy HH:mm' }}</span>
          </ng-template>

          <ng-template gdsCell="actions" let-doc="row">
            <div class="flex justify-end gap-0.5">
              <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Télécharger" gtTooltip="Télécharger" (click)="onDownload(doc)">
                <gds-icon name="upload" [size]="18" />
              </gds-button>
              <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Historique des versions" gtTooltip="Historique des versions" (click)="onViewVersions(doc)">
                <gds-icon name="clock" [size]="18" />
              </gds-button>
              <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Supprimer" gtTooltip="Supprimer" (click)="onDelete(doc)">
                <gds-icon name="trash-2" [size]="18" class="text-danger" />
              </gds-button>
            </div>
          </ng-template>
        </gds-table>
      </gds-card>
    </div>

    <!-- Modale de dépôt -->
    <gds-modal [open]="uploadOpen()" heading="Déposer un document" size="lg" closeLabel="Fermer" (dismiss)="closeUpload()">
      <div class="flex flex-col gap-4">
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <gds-select
            label="Type de document"
            [options]="documentTypeOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner un type"
            [(ngModel)]="uploadMetadata.documentType"
          />
          <gds-select
            label="Module"
            [options]="moduleOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner un module"
            [(ngModel)]="uploadMetadata.module"
          />
        </div>
        <gds-input
          label="Description (optionnel)"
          placeholder="Description du document"
          [(ngModel)]="uploadMetadata.description"
        />
        <gds-file-drop
          accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png"
          [maxSize]="50000000"
          [loading]="isUploading()"
          label="Glisser-déposer un fichier ici"
          dropLabel="Déposer pour ajouter"
          browseLabel="Choisir un fichier"
          loadingLabel="Envoi en cours…"
          hint="PDF, Word, Excel, images — max 50 Mo"
          wrongTypeMessage="{name} : ce type de fichier n'est pas accepté."
          tooLargeMessage="{name} : dépasse {max}."
          (files)="onFileSelect($event)"
        />
        @if (selectedFile(); as file) {
          <p class="m-0 flex items-center gap-2 text-sm text-ink">
            <gds-icon name="file-check" [size]="18" class="text-success" />
            <span class="font-medium">{{ file.name }}</span>
            <span class="text-ink-faint">({{ documentService.formatFileSize(file.size) }})</span>
          </p>
        }
      </div>
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="closeUpload()">Annuler</gds-button>
        <gds-button [disabled]="!selectedFile()" [loading]="isUploading()" (click)="onUpload()">Déposer</gds-button>
      </div>
    </gds-modal>

    <!-- Confirmation de suppression -->
    <gt-confirm-dialog
      [open]="documentToDelete() !== null"
      heading="Confirmation de suppression"
      [message]="'Supprimer définitivement « ' + (documentToDelete()?.originalFileName ?? '') + ' » ?'"
      confirmLabel="Supprimer"
      cancelLabel="Annuler"
      (confirmed)="confirmDelete()"
      (cancelled)="documentToDelete.set(null)"
    />
  `,
})
export class DocumentListComponent implements OnInit {

  protected readonly documentService = inject(DocumentService);
  private readonly exportService = inject(ExportService);
  private readonly toasts = inject(GdsToastService);

  /** Liste des documents affiches. */
  protected readonly documents = signal<DocumentResponse[]>([]);

  /** Nombre total de documents (pour la pagination). */
  protected readonly totalRecords = signal<number>(0);

  /** Indicateur de chargement. */
  protected readonly isLoading = signal<boolean>(false);

  /** Colonnes du tableau (cellules rendues par les gdsCell du gabarit). */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'originalFileName', header: 'Nom du fichier' },
    { field: 'documentType', header: 'Type' },
    { field: 'module', header: 'Module' },
    { field: 'version', header: 'Version', align: 'center' },
    { field: 'fileSize', header: 'Taille' },
    { field: 'uploadedAt', header: 'Date' },
    { field: 'uploadedBy', header: 'Déposé par' },
    { field: 'actions', header: '', align: 'end' },
  ];

  /** Document en attente de confirmation de suppression (null = dialogue fermé). */
  protected readonly documentToDelete = signal<DocumentResponse | null>(null);

  /** Modale de dépôt ouverte. */
  protected readonly uploadOpen = signal<boolean>(false);

  /** Envoi du fichier en cours. */
  protected readonly isUploading = signal<boolean>(false);

  /** Fichier choisi pour le dépôt. */
  protected readonly selectedFile = signal<File | null>(null);

  /** Taille de page par defaut. */
  protected readonly pageSize = 25;

  /** Requete de recherche textuelle. */
  protected searchQuery = '';

  /** Filtre actif par type. */
  protected filterType: string | null = null;

  /** Filtre actif par module. */
  protected filterModule: string | null = null;

  /** Metadonnees pour le prochain upload. */
  protected uploadMetadata: DocumentUploadMetadata = {
    documentType: DocumentType.OTHER,
    module: DocumentModule.OTHER,
  };

  /** Options de liste déroulante pour les types de documents. */
  protected readonly documentTypeOptions: SelectOption[] = [
    { label: 'Protocole',             value: DocumentType.PROTOCOL },
    { label: 'Consentement éclairé',  value: DocumentType.INFORMED_CONSENT },
    { label: 'Soumission CE',         value: DocumentType.ETHICS_SUBMISSION },
    { label: 'Décision CE',           value: DocumentType.ETHICS_DECISION },
    { label: 'CRF',                   value: DocumentType.CRF },
    { label: 'Brochure investigateur',value: DocumentType.INVESTIGATOR_BROCHURE },
    { label: 'Réglementaire',         value: DocumentType.REGULATORY },
    { label: 'Contrat',               value: DocumentType.CONTRACT },
    { label: 'Rapport',               value: DocumentType.REPORT },
    { label: 'Correspondance',        value: DocumentType.CORRESPONDENCE },
    { label: 'Autre',                 value: DocumentType.OTHER },
  ];

  /** Options de liste déroulante pour les modules. */
  protected readonly moduleOptions: SelectOption[] = [
    { label: 'Études',       value: DocumentModule.STUDY },
    { label: 'Éthique',      value: DocumentModule.ETHICS },
    { label: 'CTC',          value: DocumentModule.CTC },
    { label: 'Pharmacie',    value: DocumentModule.PHARMACY },
    { label: 'Facturation',  value: DocumentModule.BILLING },
    { label: 'Administration', value: DocumentModule.ADMIN },
    { label: 'Autre',        value: DocumentModule.OTHER },
  ];

  /** Charge les documents au démarrage. */
  ngOnInit(): void {
    this.loadDocuments();
  }

  /** Charge (ou recharge) la liste des documents avec les filtres courants. */
  protected loadDocuments(page = 0): void {
    this.isLoading.set(true);
    this.documentService.getDocuments({
      page,
      size: this.pageSize,
      search: this.searchQuery || undefined,
      documentType: (this.filterType as DocumentType) || undefined,
      module: (this.filterModule as DocumentModule) || undefined,
    }).pipe(
      catchError(err => {
        this.isLoading.set(false);
        this.toasts.error(err.error?.detail ?? 'Impossible de charger les documents');
        return throwError(() => err);
      })
    ).subscribe(pageResult => {
      this.documents.set(pageResult.content);
      this.totalRecords.set(pageResult.totalElements);
      this.isLoading.set(false);
    });
  }

  /** Gère l'événement de chargement lazy de gds-table (pagination serveur). */
  protected onLazyLoad(event: GdsTableLazyEvent): void {
    const page = Math.floor(event.first / (event.rows || this.pageSize));
    this.loadDocuments(page);
  }

  /** Déclenche la recherche textuelle. */
  protected onSearch(): void {
    this.loadDocuments(0);
  }

  /** Ouvre la modale de dépôt avec un formulaire vierge. */
  protected openUpload(): void {
    this.resetUploadForm();
    this.uploadOpen.set(true);
  }

  /** Ferme la modale de dépôt (sans effet pendant l'envoi). */
  protected closeUpload(): void {
    if (this.isUploading()) return;
    this.uploadOpen.set(false);
  }

  /** Mémorise le fichier choisi pour le dépôt. */
  protected onFileSelect(files: File[]): void {
    if (files.length > 0) {
      this.selectedFile.set(files[0]);
    }
  }

  /** Dépose le fichier choisi avec ses métadonnées. */
  protected onUpload(): void {
    const file = this.selectedFile();
    if (!file) return;

    if (!this.uploadMetadata.documentType) {
      this.toasts.warning('Veuillez sélectionner un type de document avant de déposer le fichier');
      return;
    }

    this.isUploading.set(true);
    this.documentService.uploadDocument(file, this.uploadMetadata).pipe(
      catchError(err => {
        this.isUploading.set(false);
        this.toasts.error(err.error?.detail ?? 'Le dépôt du fichier a échoué');
        return throwError(() => err);
      })
    ).subscribe(doc => {
      this.isUploading.set(false);
      this.toasts.success(`« ${doc.originalFileName} » a été déposé avec succès`);
      this.uploadOpen.set(false);
      this.loadDocuments(0);
      this.resetUploadForm();
    });
  }

  /** Déclenche le téléchargement d'un document. */
  protected onDownload(doc: DocumentResponse): void {
    this.documentService.downloadDocument(doc.id).pipe(
      catchError(err => {
        this.toasts.error(err.error?.detail ?? 'Impossible de générer le lien de téléchargement');
        return throwError(() => err);
      })
    ).subscribe(response => {
      window.open(response.downloadUrl, '_blank', 'noopener,noreferrer');
    });
  }

  /** Affiche l'historique des versions d'un document. */
  protected onViewVersions(doc: DocumentResponse): void {
    // TODO : ouvrir un dialog avec l'historique des versions
    this.toasts.info(`Historique des versions de « ${doc.originalFileName} » (à implémenter)`);
  }

  /** Demande de confirmation avant suppression. */
  protected onDelete(doc: DocumentResponse): void {
    this.documentToDelete.set(doc);
  }

  /** Supprime le document en attente de confirmation. */
  protected confirmDelete(): void {
    const doc = this.documentToDelete();
    this.documentToDelete.set(null);
    if (doc) this.deleteDocument(doc);
  }

  /** Exporte la liste courante en CSV. */
  protected onExportCsv(): void {
    const data = this.documents().map(doc => ({
      Fichier: doc.originalFileName,
      Type: this.documentService.getDocumentTypeLabel(doc.documentType),
      Module: this.documentService.getModuleLabel(doc.module),
      Version: `v${doc.version}`,
      Taille: this.documentService.formatFileSize(doc.fileSize),
      'Depose par': doc.uploadedBy,
      'Date upload': doc.uploadedAt,
      Description: doc.description ?? '',
    }));
    this.exportService.exportToCsv(data, 'clinitrak-documents');
  }

  /**
   * Retourne l'icône du design system correspondant au type MIME d'un fichier.
   *
   * @param mimeType Type MIME du fichier
   * @returns Nom d'icône du registre
   */
  protected getFileIcon(mimeType: string): GdsIconName {
    return mimeType.includes('image') ? 'image' : 'file-text';
  }

  /**
   * Retourne la variante de badge correspondant à un module.
   *
   * @param module Module du document
   * @returns Variante de gds-badge
   */
  protected getModuleVariant(module: DocumentModule): GdsBadgeVariant {
    const variants: Record<DocumentModule, GdsBadgeVariant> = {
      [DocumentModule.STUDY]:    'info',
      [DocumentModule.ETHICS]:   'warning',
      [DocumentModule.CTC]:      'success',
      [DocumentModule.PHARMACY]: 'danger',
      [DocumentModule.BILLING]:  'neutral',
      [DocumentModule.ADMIN]:    'neutral',
      [DocumentModule.OTHER]:    'neutral',
    };
    return variants[module] ?? 'neutral';
  }

  /** Supprime un document apres confirmation. */
  private deleteDocument(doc: DocumentResponse): void {
    this.documentService.deleteDocument(doc.id).pipe(
      catchError(err => {
        this.toasts.error(err.error?.detail ?? 'Impossible de supprimer le document');
        return throwError(() => err);
      })
    ).subscribe(() => {
      this.toasts.success(`« ${doc.originalFileName} » a été supprimé`);
      this.loadDocuments(0);
    });
  }

  /** Remet a zero le formulaire d'upload. */
  private resetUploadForm(): void {
    this.uploadMetadata = {
      documentType: DocumentType.OTHER,
      module: DocumentModule.OTHER,
    };
    this.selectedFile.set(null);
  }
}
