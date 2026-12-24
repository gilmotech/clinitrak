package be.clinitrak.ctc.module;

import java.util.Set;

/**
 * Modules vendables actifs du tenant courant (claim JWT {@code modules}), par thread.
 *
 * <p>Alimenté par le filtre JWT, nettoyé en fin de requête. Aucun module positionné = aucun droit
 * sur les modules vendables (ancien token sans claim). Sert aux réponses qui agrègent plusieurs
 * sous-modules (tableau de bord) : le gateway ne filtre que par chemin.
 */
public final class ModuleContext {

    /** Sous-module : demandes Trial desk. */
    public static final String TRIALDESK = "CTC_TRIALDESK";
    /** Sous-module : monitoring. */
    public static final String MONITORING = "CTC_MONITORING";
    /** Sous-module : qualité. */
    public static final String QUALITY = "CTC_QUALITY";
    /** Sous-module : finances. */
    public static final String FINANCE = "CTC_FINANCE";
    /** Sous-module : statistiques. */
    public static final String STATISTICS = "CTC_STATISTICS";

    private static final ThreadLocal<Set<String>> CURRENT = new ThreadLocal<>();

    private ModuleContext() {
    }

    /** @param modules codes des modules actifs */
    public static void set(Set<String> modules) {
        CURRENT.set(Set.copyOf(modules));
    }

    /**
     * @param code code du module
     * @return true si le module est actif pour le tenant courant
     */
    public static boolean isActive(String code) {
        Set<String> modules = CURRENT.get();
        return modules != null && modules.contains(code);
    }

    /** Supprime le contexte du thread. */
    public static void clear() {
        CURRENT.remove();
    }
}
