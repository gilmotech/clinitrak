package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.dto.TenantLinksDto;
import be.clinitrak.auth.exception.InvalidRequestException;
import be.clinitrak.auth.exception.ResourceNotFoundException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.util.Locale;
import java.util.UUID;

/**
 * Liens externes d'un établissement (DataCollect). Ils sont stockés dans la colonne jsonb {@code Tenant.settings}, déjà propriété
 * d'auth-service et par tenant, sous la clé {@code dataCollectUrl} : aucune table ni migration, les autres clés éventuelles sont
 * conservées et jamais exposées.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TenantLinksService {

    /** Clé du lien DataCollect dans {@code settings}. */
    static final String DATA_COLLECT_KEY = "dataCollectUrl";
    /** Longueur maximale d'un lien. */
    public static final int MAX_URL_LENGTH = 500;

    private final TenantRepository tenants;
    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    /**
     * @param tenantId tenant
     * @return ses liens (jamais d'autre réglage)
     * @throws ResourceNotFoundException si le tenant n'existe pas
     */
    @Transactional(readOnly = true)
    public TenantLinksDto get(UUID tenantId) {
        Tenant tenant = tenants.findById(tenantId).orElseThrow(() -> new ResourceNotFoundException("Tenant introuvable : " + tenantId));
        JsonNode url = read(tenant).get(DATA_COLLECT_KEY);
        return new TenantLinksDto(url != null && url.isTextual() ? url.textValue() : null);
    }

    /**
     * Enregistre les liens du tenant (les autres clés de {@code settings} sont conservées).
     *
     * @param tenantId tenant
     * @param links    liens ; {@code dataCollectUrl} nul ou vide supprime le lien
     * @return les liens enregistrés
     * @throws InvalidRequestException si l'adresse n'est pas http(s) valide (http seulement vers localhost)
     */
    @Transactional
    public TenantLinksDto replace(UUID tenantId, TenantLinksDto links) {
        Tenant tenant = tenants.findById(tenantId).orElseThrow(() -> new ResourceNotFoundException("Tenant introuvable : " + tenantId));
        String url = normalize(links == null ? null : links.dataCollectUrl());
        ObjectNode settings = read(tenant);
        if (url == null) {
            settings.remove(DATA_COLLECT_KEY);
        } else {
            settings.put(DATA_COLLECT_KEY, url);
        }
        tenant.setSettings(settings.toString());
        tenants.save(tenant);
        return new TenantLinksDto(url);
    }

    /**
     * Valide une adresse : {@code https}, ou {@code http} uniquement vers localhost (développement) ; ni identifiants dans l'adresse,
     * ni espace ou caractère de contrôle ; 500 caractères au plus. Vide : pas de lien ({@code null}).
     *
     * @param raw adresse saisie
     * @return adresse nettoyée, ou {@code null}
     * @throws InvalidRequestException si elle est refusée
     */
    static String normalize(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String url = raw.strip();
        if (url.length() > MAX_URL_LENGTH) {
            throw new InvalidRequestException("Lien trop long (" + MAX_URL_LENGTH + " caractères au plus)");
        }
        if (url.chars().anyMatch(c -> Character.isISOControl(c) || Character.isWhitespace(c))) {
            throw new InvalidRequestException("Lien invalide : espaces et caractères de contrôle interdits");
        }
        URI uri;
        try {
            uri = new URI(url);
        } catch (java.net.URISyntaxException e) {
            throw new InvalidRequestException("Lien invalide");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        String host = uri.getHost();
        if (host == null || uri.getUserInfo() != null) {
            throw new InvalidRequestException("Lien invalide : adresse absolue sans identifiants attendue");
        }
        boolean local = isLocal(host);
        if (!(scheme.equals("https") || (scheme.equals("http") && local))) {
            throw new InvalidRequestException("Lien invalide : https requis (http accepté seulement vers localhost)");
        }
        return url;
    }

    private static boolean isLocal(String host) {
        String h = host.toLowerCase(Locale.ROOT);
        return h.equals("localhost") || h.endsWith(".localhost") || h.equals("127.0.0.1") || h.equals("[::1]");
    }

    private ObjectNode read(Tenant tenant) {
        String json = tenant.getSettings();
        if (json == null || json.isBlank()) {
            return MAPPER.createObjectNode();
        }
        try {
            JsonNode node = MAPPER.readTree(json);
            if (node instanceof ObjectNode object) {
                return object;
            }
        } catch (JacksonException e) {
            log.warn("Réglages du tenant illisibles : repartis d'un objet vide");
        }
        return MAPPER.createObjectNode();
    }
}
