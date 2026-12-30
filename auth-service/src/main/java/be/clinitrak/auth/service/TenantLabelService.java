package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.TenantLabel;
import be.clinitrak.auth.domain.repository.TenantLabelRepository;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.exception.InvalidRequestException;
import be.clinitrak.auth.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Libellés d'écran personnalisés par tenant. Le serveur ne connaît pas le catalogue des clés (il appartient au frontend) : il
 * valide la forme, pas l'existence. Une clé inconnue est donc stockée mais sans effet.
 */
@Service
@RequiredArgsConstructor
public class TenantLabelService {

    /** Nombre maximal de libellés personnalisés par tenant. */
    public static final int MAX_LABELS = 500;
    /** Longueur maximale d'un libellé. */
    public static final int MAX_TEXT_LENGTH = 80;
    private static final Pattern KEY = Pattern.compile("^[a-z][A-Za-z0-9]{0,29}(\\.[A-Za-z0-9_]{1,40}){1,4}$");

    private final TenantLabelRepository labels;
    private final TenantRepository tenants;

    /**
     * @param tenantId tenant
     * @return ses libellés personnalisés (clé → texte), triés par clé
     */
    @Transactional(readOnly = true)
    public Map<String, String> get(UUID tenantId) {
        Map<String, String> out = new TreeMap<>();
        for (TenantLabel l : labels.findByTenantId(tenantId)) {
            out.put(l.getLabelKey(), l.getLabelText());
        }
        return out;
    }

    /**
     * Remplace tous les libellés personnalisés du tenant.
     *
     * @param tenantId tenant
     * @param request  nouveaux libellés (clés au format {@code module.objet.champ}, texte 1 à 80 caractères sans caractère de contrôle)
     * @param actor    auteur de la modification
     * @return les libellés enregistrés
     */
    @Transactional
    public Map<String, String> replace(UUID tenantId, Map<String, String> request, String actor) {
        tenants.findById(tenantId).orElseThrow(() -> new ResourceNotFoundException("Tenant introuvable : " + tenantId));
        if (request.size() > MAX_LABELS) {
            throw new InvalidRequestException("Trop de libellés personnalisés (" + MAX_LABELS + " maximum)");
        }
        Map<String, String> clean = new TreeMap<>();
        for (Map.Entry<String, String> e : request.entrySet()) {
            String key = e.getKey() == null ? "" : e.getKey().trim();
            String text = e.getValue() == null ? "" : e.getValue().strip();
            if (!KEY.matcher(key).matches()) {
                throw new InvalidRequestException("Clé de libellé invalide : " + abbreviate(key));
            }
            if (text.isEmpty() || text.length() > MAX_TEXT_LENGTH || text.chars().anyMatch(Character::isISOControl)) {
                throw new InvalidRequestException("Libellé invalide pour « " + key + " » (1 à " + MAX_TEXT_LENGTH + " caractères, sans caractère de contrôle)");
            }
            clean.put(key, text);
        }
        labels.deleteByTenantId(tenantId);
        labels.flush();
        List<TenantLabel> rows = clean.entrySet().stream().map(e -> {
            TenantLabel l = TenantLabel.builder().tenantId(tenantId).labelKey(e.getKey()).labelText(e.getValue()).build();
            l.setCreatedBy(actor);
            l.setUpdatedBy(actor);
            return l;
        }).toList();
        labels.saveAll(rows);
        return clean;
    }

    private static String abbreviate(String s) {
        return s.length() > 40 ? s.substring(0, 40) + "…" : s;
    }
}
