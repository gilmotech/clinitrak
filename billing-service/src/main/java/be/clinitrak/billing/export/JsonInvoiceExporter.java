package be.clinitrak.billing.export;

import be.clinitrak.billing.domain.Invoice;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Export JSON structuré (un objet par document, lignes imbriquées) pour une intégration par programme. Contrairement au CSV,
 * les montants sont <b>positifs</b> et le sens est porté par {@code docType} ({@code CREDIT_NOTE}) : le consommateur applique le signe.
 */
@Component
public class JsonInvoiceExporter implements InvoiceExporter {

    private final JsonMapper mapper = JsonMapper.builder().build();

    @Override
    public String format() {
        return "json";
    }

    @Override
    public String contentType() {
        return "application/json";
    }

    @Override
    public String extension() {
        return "json";
    }

    @Override
    public byte[] export(List<Invoice> documents) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Invoice d : documents) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("docType", d.getDocType().name());
            m.put("number", d.getInvoiceNumber());
            m.put("status", d.getStatus().name());
            m.put("issueDate", d.getIssueDate());
            m.put("dueDate", d.getDueDate());
            m.put("paidAt", d.getPaidAt());
            m.put("customer", Map.of("name", d.getCustomerName(), "vat", String.valueOf(d.getCustomerVat() == null ? "" : d.getCustomerVat()),
                "address", String.valueOf(d.getCustomerAddress() == null ? "" : d.getCustomerAddress())));
            m.put("studyId", d.getStudyId());
            m.put("contractId", d.getContractId());
            m.put("creditedInvoiceId", d.getCreditedInvoiceId());
            m.put("creditedInvoiceNumber", d.getCreditedInvoiceNumber());
            m.put("currency", d.getCurrency());
            m.put("totalExclVat", d.getTotalExclVat());
            m.put("totalVat", d.getTotalVat());
            m.put("totalInclVat", d.getTotalInclVat());
            m.put("lines", d.getLines().stream().map(l -> {
                Map<String, Object> lm = new LinkedHashMap<>();
                lm.put("position", l.getPosition());
                lm.put("description", l.getDescription());
                lm.put("quantity", l.getQuantity());
                lm.put("unitPrice", l.getUnitPrice());
                lm.put("vatRate", l.getVatRate());
                lm.put("lineExclVat", l.getLineExcl());
                lm.put("lineVat", l.getLineVat());
                return lm;
            }).toList());
            out.add(m);
        }
        return mapper.writeValueAsBytes(Map.of("documents", out));
    }
}
