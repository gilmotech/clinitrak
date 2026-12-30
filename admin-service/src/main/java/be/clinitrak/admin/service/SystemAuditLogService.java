package be.clinitrak.admin.service;

import be.clinitrak.admin.domain.entity.SystemAuditLog;
import be.clinitrak.admin.domain.repository.SystemAuditLogRepository;
import be.clinitrak.admin.dto.AuditLogResponse;
import be.clinitrak.admin.dto.SystemHealthResponse;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Service métier pour les journaux d'audit système et la santé de la plateforme.
 *
 * <p>Responsabilités :
 * <ul>
 *   <li>Recherche paginée des logs d'audit avec filtres multiples via JPA Specification</li>
 *   <li>Vérification de la connectivité à la base de données</li>
 *   <li>Rapport de santé global de la plateforme</li>
 * </ul>
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SystemAuditLogService {

    private final SystemAuditLogRepository auditLogRepository;
    private final EntityManager entityManager;
    private final be.clinitrak.admin.config.HealthProperties healthProperties;

    /**
     * Recherche paginée des logs d'audit avec filtres optionnels.
     *
     * <p>Tous les filtres sont cumulatifs (AND). Un filtre {@code null} est ignoré.
     *
     * @param tenantId identifiant du tenant à filtrer (null = tous)
     * @param userId   identifiant de l'utilisateur à filtrer (null = tous)
     * @param action   action à filtrer (null = toutes)
     * @param from     date de début (null = pas de borne inférieure)
     * @param to       date de fin (null = pas de borne supérieure)
     * @param pageable paramètres de pagination et tri
     * @return page de logs d'audit correspondant aux critères
     */
    public Page<AuditLogResponse> findAll(
        String tenantId,
        String userId,
        String action,
        LocalDateTime from,
        LocalDateTime to,
        Pageable pageable
    ) {
        Specification<SystemAuditLog> spec = buildSpecification(tenantId, userId, action, from, to);
        return auditLogRepository.findAll(spec, pageable)
            .map(this::toResponse);
    }

    /**
     * Santé réelle de la plateforme : base de données locale puis {@code GET <service>/actuator/health} de chaque
     * service configuré (en parallèle, 3 s maximum chacun). Un service injoignable ou qui ne répond pas {@code UP}
     * est {@code DOWN} ; rien n'est déduit de la base locale.
     *
     * @return statut global ({@code UP} si tout est UP, sinon {@code DEGRADED}) et statut par service
     */
    public SystemHealthResponse getSystemHealth() {
        Map<String, String> services = new LinkedHashMap<>();
        services.put("database", checkDatabaseConnectivity() ? "UP" : "DOWN");
        services.put("admin-service", "UP");
        Map<String, java.util.concurrent.CompletableFuture<String>> checks = new LinkedHashMap<>();
        healthProperties.getServices().forEach((name, url) ->
            checks.put(name, java.util.concurrent.CompletableFuture.supplyAsync(() -> checkService(url))));
        checks.forEach((name, future) -> services.put(name, future.join()));
        String overall = services.values().stream().allMatch("UP"::equals) ? "UP" : "DEGRADED";
        return new SystemHealthResponse(overall, services, LocalDateTime.now());
    }

    private String checkService(String baseUrl) {
        try {
            java.net.http.HttpClient http = java.net.http.HttpClient.newBuilder()
                .connectTimeout(java.time.Duration.ofSeconds(3)).build();
            java.net.http.HttpResponse<String> response = http.send(
                java.net.http.HttpRequest.newBuilder(java.net.URI.create(baseUrl.replaceAll("/+$", "") + "/actuator/health"))
                    .timeout(java.time.Duration.ofSeconds(3)).GET().build(),
                java.net.http.HttpResponse.BodyHandlers.ofString());
            return response.statusCode() == 200 && response.body().replace(" ", "").contains("\"status\":\"UP\"") ? "UP" : "DOWN";
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return "DOWN";
        } catch (Exception e) {
            return "DOWN";
        }
    }

    /** Nombre maximal de lignes d'un export, pour borner la mémoire. */
    public static final int EXPORT_MAX_ROWS = 50_000;

    /**
     * Exporte le journal d'audit filtré au format Excel (plus récent d'abord, {@value #EXPORT_MAX_ROWS} lignes au
     * plus). Les cellules commençant par {@code = + - @} sont préfixées pour ne pas être interprétées comme des formules.
     *
     * @param tenantId filtre tenant
     * @param userId   filtre utilisateur
     * @param action   filtre action
     * @param from     début
     * @param to       fin
     * @return contenu du classeur .xlsx
     */
    public byte[] exportExcel(String tenantId, String userId, String action, LocalDateTime from, LocalDateTime to) {
        Specification<SystemAuditLog> spec = buildSpecification(tenantId, userId, action, from, to);
        List<SystemAuditLog> rows = auditLogRepository.findAll(spec,
            org.springframework.data.domain.PageRequest.of(0, EXPORT_MAX_ROWS,
                org.springframework.data.domain.Sort.by(org.springframework.data.domain.Sort.Direction.DESC, "timestamp"))).getContent();
        try (org.apache.poi.xssf.usermodel.XSSFWorkbook wb = new org.apache.poi.xssf.usermodel.XSSFWorkbook();
             java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream()) {
            var sheet = wb.createSheet("Audit");
            String[] headers = {"Date", "Tenant", "Utilisateur", "Action", "Type", "Entité", "Ancienne valeur", "Nouvelle valeur", "IP"};
            var head = sheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                head.createCell(i).setCellValue(headers[i]);
            }
            int r = 1;
            for (SystemAuditLog l : rows) {
                var row = sheet.createRow(r++);
                String[] values = {String.valueOf(l.getTimestamp()), l.getTenantId(), l.getUserId(), l.getAction(),
                    l.getEntityType(), l.getEntityId(), l.getOldValue(), l.getNewValue(), l.getIpAddress()};
                for (int i = 0; i < values.length; i++) {
                    row.createCell(i).setCellValue(safeCell(values[i]));
                }
            }
            wb.write(out);
            return out.toByteArray();
        } catch (java.io.IOException e) {
            throw new IllegalStateException("Export Excel impossible", e);
        }
    }

    /** Neutralise l'injection de formule (CSV/Excel injection) et borne la longueur d'une cellule. */
    static String safeCell(String value) {
        if (value == null) {
            return "";
        }
        String v = value.length() > 32_000 ? value.substring(0, 32_000) : value;
        return !v.isEmpty() && "=+-@\t\r".indexOf(v.charAt(0)) >= 0 ? "'" + v : v;
    }

    // ===== Méthodes privées =====

    /**
     * Construit une spécification JPA combinant tous les filtres fournis.
     *
     * @param tenantId identifiant du tenant (null = ignoré)
     * @param userId   identifiant de l'utilisateur (null = ignoré)
     * @param action   action (null = ignorée)
     * @param from     date de début (null = ignorée)
     * @param to       date de fin (null = ignorée)
     * @return spécification composite (AND de tous les filtres non null)
     */
    private Specification<SystemAuditLog> buildSpecification(
        String tenantId, String userId, String action,
        LocalDateTime from, LocalDateTime to
    ) {
        Specification<SystemAuditLog> spec = Specification.unrestricted();

        if (tenantId != null && !tenantId.isBlank()) {
            spec = spec.and((root, query, cb) ->
                cb.equal(root.get("tenantId"), tenantId));
        }

        if (userId != null && !userId.isBlank()) {
            spec = spec.and((root, query, cb) ->
                cb.equal(root.get("userId"), userId));
        }

        if (action != null && !action.isBlank()) {
            spec = spec.and((root, query, cb) ->
                cb.equal(root.get("action"), action));
        }

        if (from != null) {
            spec = spec.and((root, query, cb) ->
                cb.greaterThanOrEqualTo(root.get("timestamp"), from));
        }

        if (to != null) {
            spec = spec.and((root, query, cb) ->
                cb.lessThanOrEqualTo(root.get("timestamp"), to));
        }

        return spec;
    }

    /**
     * Vérifie la connectivité à la base de données via une requête SQL simple.
     *
     * @return {@code true} si la base est accessible, {@code false} sinon
     */
    private boolean checkDatabaseConnectivity() {
        try {
            entityManager.createNativeQuery("SELECT 1").getSingleResult();
            return true;
        } catch (Exception e) {
            log.error("Erreur de connectivité à la base de données : {}", e.getMessage());
            return false;
        }
    }

    /**
     * Convertit une entité {@link SystemAuditLog} en DTO {@link AuditLogResponse}.
     *
     * @param logEntry entité à convertir
     * @return DTO de réponse
     */
    private AuditLogResponse toResponse(SystemAuditLog logEntry) {
        return new AuditLogResponse(
            logEntry.getId(),
            logEntry.getTenantId(),
            logEntry.getUserId(),
            logEntry.getAction(),
            logEntry.getEntityType(),
            logEntry.getEntityId(),
            logEntry.getOldValue(),
            logEntry.getNewValue(),
            logEntry.getIpAddress(),
            logEntry.getTimestamp()
        );
    }
}
