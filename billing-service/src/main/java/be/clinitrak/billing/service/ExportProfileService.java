package be.clinitrak.billing.service;

import be.clinitrak.billing.domain.ExportProfile;
import be.clinitrak.billing.domain.ExportProfileRepository;
import be.clinitrak.billing.domain.Invoice;
import be.clinitrak.billing.dto.ExportColumnInfo;
import be.clinitrak.billing.dto.ExportProfileRequest;
import be.clinitrak.billing.dto.ExportProfileResponse;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.export.ExportColumn;
import be.clinitrak.billing.export.ProfileExporter;
import be.clinitrak.billing.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Profils d'export comptable : le métier choisit les colonnes (ordre, en-têtes), le format et les séparateurs, sauvegarde le
 * profil sous un nom, puis le rejoue sur une période. Les profils sont propres à l'établissement.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ExportProfileService {

    private static final Set<String> FORMATS = Set.of("csv", "json");
    private static final Set<String> GRANULARITIES = Set.of("LINE", "DOCUMENT");
    private static final Set<String> DELIMITERS = Set.of(";", ",", "\t", "|");
    private static final Set<String> DECIMALS = Set.of(".", ",");
    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    private final ExportProfileRepository profiles;
    private final InvoiceExportService exports;
    private final InvoiceCustomColumns customColumns;

    /** @return le catalogue des colonnes exportables, suivies des champs configurables de facture lisibles par l'appelant */
    public List<ExportColumnInfo> columns() {
        List<ExportColumnInfo> out = new ArrayList<>(Arrays.stream(ExportColumn.values()).map(ExportColumnInfo::of).toList());
        customColumns.readableDefinitions().forEach(d -> out.add(ExportColumnInfo.ofCustom(d)));
        return out;
    }

    /** @return les profils de l'établissement, par nom */
    @Transactional(readOnly = true)
    public List<ExportProfileResponse> list() {
        return profiles.findAllForTenant(tenant()).stream().map(ExportProfileService::view).toList();
    }

    /**
     * @param request profil à créer
     * @return le profil enregistré
     * @throws BillingException 400 si une valeur n'est pas admise, 409 si le nom existe déjà
     */
    @Transactional
    public ExportProfileResponse create(ExportProfileRequest request) {
        ExportProfile p = new ExportProfile();
        p.setTenantId(tenant());
        apply(p, request, null);
        return view(profiles.save(p));
    }

    /**
     * @param id      profil
     * @param request nouvelles valeurs
     * @return le profil modifié
     */
    @Transactional
    public ExportProfileResponse update(UUID id, ExportProfileRequest request) {
        ExportProfile p = find(id);
        apply(p, request, id);
        return view(profiles.save(p));
    }

    /** @param id profil à supprimer (suppression logique) */
    @Transactional
    public void delete(UUID id) {
        ExportProfile p = find(id);
        p.softDelete();
        profiles.save(p);
    }

    /** Fichier produit. */
    public record ProfileFile(String filename, String contentType, byte[] content) {
    }

    /**
     * Rejoue un profil sur une période.
     *
     * @param id   profil
     * @param from première date d'émission incluse
     * @param to   dernière date d'émission incluse
     * @return le fichier
     */
    @Transactional(readOnly = true)
    public ProfileFile run(UUID id, LocalDate from, LocalDate to) {
        return run(id, from, to, false);
    }

    /**
     * Rejoue un profil sur une période.
     *
     * @param id               profil
     * @param from             première date d'émission incluse
     * @param to               dernière date d'émission incluse
     * @param excludeSensitive vrai pour un envoi automatique (webhook, envoi planifié) : les champs configurables
     *                         {@code sensitive} ne sont jamais exportés (colonne vide) ; faux : les valeurs sont filtrées par
     *                         les rôles de lecture de l'appelant
     * @return le fichier
     */
    @Transactional(readOnly = true)
    public ProfileFile run(UUID id, LocalDate from, LocalDate to, boolean excludeSensitive) {
        ExportProfile p = find(id);
        List<Invoice> documents = exports.documents(from, to);
        boolean json = "json".equals(p.getFormat());
        ProfileExporter.Spec spec = spec(p);
        Set<String> keys = spec.columns().stream().filter(ProfileExporter.Col::custom).map(ProfileExporter.Col::customKey)
            .collect(java.util.stream.Collectors.toSet());
        var custom = customColumns.load(documents.stream().map(Invoice::getId).toList(), keys, excludeSensitive);
        byte[] content = ProfileExporter.render(spec, documents, custom);
        String safe = p.getName().replaceAll("[^A-Za-z0-9._-]+", "_");
        log.info("Export « {} » ({} document(s)) du {} au {}", p.getName(), documents.size(), from, to);
        return new ProfileFile(safe + "_" + from + "_" + to + "." + p.getFormat(),
            json ? "application/json" : "text/csv; charset=UTF-8", content);
    }

    /** @return les réglages d'export d'un profil sauvegardé */
    public static ProfileExporter.Spec spec(ExportProfile p) {
        List<ExportProfileRequest.Column> cols = columnsOf(p);
        List<ProfileExporter.Col> resolved = new ArrayList<>();
        for (ExportProfileRequest.Column c : cols) {
            if (isCustom(c.code())) {
                String key = c.code().substring(ProfileExporter.CUSTOM_PREFIX.length());
                resolved.add(new ProfileExporter.Col(null, key, c.header() == null || c.header().isBlank() ? key : c.header()));
                continue;
            }
            ExportColumn column = ExportColumn.byCode(c.code());
            if (column == null) {
                throw new BillingException("Le profil référence une colonne inconnue : " + c.code(), HttpStatus.CONFLICT);
            }
            resolved.add(new ProfileExporter.Col(column, c.header() == null || c.header().isBlank() ? column.label() : c.header()));
        }
        return new ProfileExporter.Spec("json".equals(p.getFormat()), "LINE".equals(p.getGranularity()), p.getDelimiter(),
            p.getDecimalSeparator(), p.isCreditNoteNegative(), resolved);
    }

    // ── interne ──────────────────────────────────────────────────────────────

    private void apply(ExportProfile p, ExportProfileRequest r, UUID selfId) {
        String name = r.name().trim();
        String format = r.format().toLowerCase(Locale.ROOT);
        String granularity = r.granularity().toUpperCase(Locale.ROOT);
        require(!name.isEmpty(), "Nom obligatoire");
        require(FORMATS.contains(format), "Format inconnu : " + r.format() + " (csv ou json)");
        require(GRANULARITIES.contains(granularity), "Granularité inconnue : " + r.granularity() + " (LINE ou DOCUMENT)");
        require(DELIMITERS.contains(r.delimiter()), "Séparateur de colonnes non admis (; , tabulation |)");
        require(DECIMALS.contains(r.decimalSeparator()), "Séparateur décimal non admis (. ou ,)");
        require(!"csv".equals(format) || !r.delimiter().equals(r.decimalSeparator()),
            "Le séparateur de colonnes et le séparateur décimal doivent différer");
        Set<String> codes = new HashSet<>();
        Set<String> headers = new HashSet<>();
        List<ExportProfileRequest.Column> cleaned = new ArrayList<>();
        for (ExportProfileRequest.Column c : r.columns()) {
            if (isCustom(c.code())) {
                String key = c.code().substring(ProfileExporter.CUSTOM_PREFIX.length());
                var def = customColumns.definition(key);
                require(def.isPresent(), "Champ personnalisé inconnu ou non disponible : " + key);
                require(codes.add(c.code()), "Colonne en double : " + c.code());
                String header = c.header() == null || c.header().isBlank() ? null : c.header().trim();
                String effective = header == null ? def.get().label() : header;
                require(headers.add(effective.toLowerCase(Locale.ROOT)), "En-tête en double : " + effective);
                cleaned.add(new ExportProfileRequest.Column(c.code(), effective));
                continue;
            }
            ExportColumn column = ExportColumn.byCode(c.code());
            require(column != null, "Colonne inconnue : " + c.code());
            require(codes.add(column.code()), "Colonne en double : " + column.code());
            require(!"DOCUMENT".equals(granularity) || column.level() == ExportColumn.Level.DOCUMENT,
                "La colonne « " + column.label() + " » est au niveau ligne : choisissez la granularité LINE");
            String header = c.header() == null || c.header().isBlank() ? null : c.header().trim();
            require(headers.add((header == null ? column.label() : header).toLowerCase(Locale.ROOT)),
                "En-tête en double : " + (header == null ? column.label() : header));
            cleaned.add(new ExportProfileRequest.Column(column.code(), header));
        }
        profiles.findByName(tenant(), name).ifPresent(other -> {
            if (selfId == null || !selfId.equals(other.getId())) {
                throw new BillingException("Un profil nommé « " + name + " » existe déjà", HttpStatus.CONFLICT);
            }
        });
        p.setName(name);
        p.setDescription(r.description() == null || r.description().isBlank() ? null : r.description().trim());
        p.setFormat(format);
        p.setGranularity(granularity);
        p.setDelimiter(r.delimiter());
        p.setDecimalSeparator(r.decimalSeparator());
        p.setCreditNoteNegative(r.creditNoteNegative());
        p.setColumnsJson(MAPPER.writeValueAsString(cleaned));
    }

    private static boolean isCustom(String code) {
        return code != null && code.startsWith(ProfileExporter.CUSTOM_PREFIX) && code.length() > ProfileExporter.CUSTOM_PREFIX.length();
    }

    private static List<ExportProfileRequest.Column> columnsOf(ExportProfile p) {
        return MAPPER.readValue(p.getColumnsJson(), new TypeReference<List<ExportProfileRequest.Column>>() { });
    }

    private static ExportProfileResponse view(ExportProfile p) {
        return new ExportProfileResponse(p.getId(), p.getName(), p.getDescription(), p.getFormat(), p.getGranularity(),
            p.getDelimiter(), p.getDecimalSeparator(), p.isCreditNoteNegative(), columnsOf(p));
    }

    private ExportProfile find(UUID id) {
        return profiles.findActive(id, tenant()).orElseThrow(() -> new BillingException("Profil d'export introuvable", HttpStatus.NOT_FOUND));
    }

    private static void require(boolean ok, String message) {
        if (!ok) {
            throw new BillingException(message, HttpStatus.BAD_REQUEST);
        }
    }

    private static String tenant() {
        String tenant = TenantContext.get();
        if (tenant == null || tenant.isBlank()) {
            throw new BillingException("Tenant non résolu", HttpStatus.FORBIDDEN);
        }
        return tenant;
    }
}
