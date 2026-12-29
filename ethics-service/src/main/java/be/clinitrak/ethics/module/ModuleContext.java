package be.clinitrak.ethics.module;

import java.util.Set;

/**
 * Modules vendables actifs du tenant courant (claim JWT {@code modules}), par thread.
 *
 * <p>Alimenté par le filtre JWT, nettoyé en fin de requête. Aucun module positionné = aucun droit
 * sur les modules vendables (ancien token sans claim).
 */
public final class ModuleContext {

    /** Code du module Clinical Trial Center (gestion des études). */
    public static final String CTC = "CTC";

    private static final ThreadLocal<Set<String>> CURRENT = new ThreadLocal<>();

    private ModuleContext() {
    }

    /**
     * @param modules codes des modules actifs
     */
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
