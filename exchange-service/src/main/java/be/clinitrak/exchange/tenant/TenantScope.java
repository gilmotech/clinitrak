package be.clinitrak.exchange.tenant;

import java.util.List;

/**
 * Tenant résolu d'une requête : identifiant canonique (UUID) et identifiants acceptés en lecture.
 *
 * <p>Toute écriture utilise {@link #canonicalId()}. Les lectures acceptent aussi {@link #acceptedIds()} : avant la
 * correction du rattachement, les demandes créées par un externe étaient stockées avec le <b>slug</b> du tenant ; ces
 * lignes restent lisibles (pour le seul tenant résolu) jusqu'à leur rattachement par l'administrateur.
 *
 * @param canonicalId UUID du tenant, sous forme de chaîne en minuscules
 * @param acceptedIds UUID puis, s'il est connu, slug du tenant ; jamais vide, sans doublon
 */
public record TenantScope(String canonicalId, List<String> acceptedIds) {

    /** @return les anciens identifiants (slug) à rattacher, c'est-à-dire les identifiants acceptés autres que l'UUID */
    public List<String> legacyIds() {
        return acceptedIds.stream().filter(id -> !id.equals(canonicalId)).toList();
    }
}
