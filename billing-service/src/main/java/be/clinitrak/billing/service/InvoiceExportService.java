package be.clinitrak.billing.service;

import be.clinitrak.billing.domain.Invoice;
import be.clinitrak.billing.domain.InvoiceRepository;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.export.InvoiceExporter;
import be.clinitrak.billing.tenant.TenantContext;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Export comptable des documents numérotés d'une période. Les formats sont des beans {@link InvoiceExporter} : l'ajout d'un
 * format ne demande aucun changement ici. Période limitée à un an pour borner la taille de la réponse.
 */
@Service
public class InvoiceExportService {

    /** Période maximale exportable en un appel, en jours. */
    public static final long MAX_DAYS = 366;

    private final InvoiceRepository invoices;
    private final Map<String, InvoiceExporter> exporters;

    /**
     * @param invoices  accès aux factures
     * @param exporters formats disponibles
     */
    public InvoiceExportService(InvoiceRepository invoices, List<InvoiceExporter> exporters) {
        this.invoices = invoices;
        this.exporters = exporters.stream().collect(Collectors.toMap(InvoiceExporter::format, Function.identity()));
    }

    /** @return noms des formats disponibles, triés */
    public List<String> formats() {
        return exporters.keySet().stream().sorted().toList();
    }

    /** Fichier d'export prêt à être servi. */
    public record ExportFile(String filename, String contentType, byte[] content) {
    }

    /**
     * @param format format demandé
     * @param from   première date d'émission incluse
     * @param to     dernière date d'émission incluse
     * @return le fichier
     */
    @Transactional(readOnly = true)
    public ExportFile export(String format, LocalDate from, LocalDate to) {
        InvoiceExporter exporter = exporters.get(format == null ? "" : format.toLowerCase());
        if (exporter == null) {
            throw new BillingException("Format d'export inconnu : " + format + " (disponibles : " + String.join(", ", formats()) + ")",
                HttpStatus.NOT_FOUND);
        }
        List<Invoice> documents = documents(from, to);
        String name = "export-facturation-" + from + "_" + to + "." + exporter.extension();
        return new ExportFile(name, exporter.contentType(), exporter.export(documents));
    }

    /**
     * Documents numérotés du tenant courant dont la date d'émission est dans la période, avec le numéro de la facture corrigée
     * renseigné pour les notes de crédit. Partagé par les exports de format fixe et par les profils.
     *
     * @param from première date d'émission incluse
     * @param to   dernière date d'émission incluse
     * @return documents triés par date puis numéro
     * @throws BillingException 400 si la période est invalide ou dépasse {@link #MAX_DAYS} jours, 403 sans tenant
     */
    @Transactional(readOnly = true)
    public List<Invoice> documents(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from)) {
            throw new BillingException("Période invalide : « from » et « to » sont obligatoires et « to » ne précède pas « from »", HttpStatus.BAD_REQUEST);
        }
        if (ChronoUnit.DAYS.between(from, to) > MAX_DAYS) {
            throw new BillingException("Période trop longue (" + MAX_DAYS + " jours maximum)", HttpStatus.BAD_REQUEST);
        }
        String tenant = TenantContext.get();
        if (tenant == null || tenant.isBlank()) {
            throw new BillingException("Tenant non résolu", HttpStatus.FORBIDDEN);
        }
        List<Invoice> documents = invoices.findNumberedBetween(tenant, from, to);
        Map<UUID, String> numbers = new HashMap<>();
        for (Invoice d : documents) {
            if (d.getCreditedInvoiceId() != null) {
                d.setCreditedInvoiceNumber(numbers.computeIfAbsent(d.getCreditedInvoiceId(),
                    id -> invoices.findActive(id, tenant).map(Invoice::getInvoiceNumber).orElse(null)));
            }
        }
        return documents;
    }
}
