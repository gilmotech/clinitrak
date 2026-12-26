package be.clinitrak.pharmacy.service;

import be.clinitrak.pharmacy.domain.enums.CatalogKind;
import be.clinitrak.pharmacy.domain.enums.DrugForm;

import java.util.List;

/**
 * Connecteur vers une base officielle de médicaments (ex : SAM v2). Chaque implémentation, déclarée comme
 * bean Spring, fournit un <b>instantané complet</b> de la source ; {@link CatalogSyncService} se charge
 * de comparer avec le catalogue et de créer, mettre à jour ou désactiver les entrées.
 */
public interface CatalogSourceConnector {

    /**
     * @return nom court de la source, pour les journaux et la réponse de synchronisation
     */
    String name();

    /**
     * Lit la source officielle.
     *
     * @return toutes les entrées actuellement publiées par la source
     * @throws RuntimeException si la source est inaccessible ou illisible (la synchronisation est alors abandonnée sans rien modifier)
     */
    List<Entry> fetch();

    /**
     * Entrée publiée par la source officielle.
     *
     * @param sourceId          identifiant stable dans la source (obligatoire, unique)
     * @param name              nom
     * @param inn               dénomination commune internationale
     * @param atcCode           code ATC
     * @param dosage            dosage
     * @param form              forme galénique
     * @param manufacturer      fabricant ou titulaire
     * @param storageConditions conditions de conservation
     * @param kind              nature
     */
    record Entry(String sourceId, String name, String inn, String atcCode, String dosage, DrugForm form,
                 String manufacturer, String storageConditions, CatalogKind kind) {}
}
