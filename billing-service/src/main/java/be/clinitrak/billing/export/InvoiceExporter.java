package be.clinitrak.billing.export;

import be.clinitrak.billing.domain.Invoice;

import java.util.List;

/**
 * Format d'export comptable des factures et notes de crédit. Chaque format est un bean Spring : en ajouter un (fichier plat
 * SAP, IDoc, UBL/Peppol, export vers un autre logiciel comptable…) revient à écrire une classe qui implémente cette interface,
 * sans toucher au reste du service. Le nom de {@link #format()} sert dans l'URL ({@code /exports/{format}}).
 */
public interface InvoiceExporter {

    /** @return nom du format dans l'URL, en minuscules (ex. {@code csv}) */
    String format();

    /** @return type MIME du fichier produit */
    String contentType();

    /** @return extension du fichier, sans point */
    String extension();

    /**
     * @param documents documents numérotés (émis, payés ou annulés après émission), triés par date puis numéro
     * @return le contenu du fichier
     */
    byte[] export(List<Invoice> documents);
}
