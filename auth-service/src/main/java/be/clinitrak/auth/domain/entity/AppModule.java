package be.clinitrak.auth.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Module vendable du catalogue CliniTrak (CTC et ses sous-modules, ETHICS, PHARMACY...).
 *
 * <p>Le socle (auth, tenants, administration, notifications, batch) n'est pas un module
 * vendable et n'apparaît jamais dans cette table.
 *
 * <p>Un module peut avoir un parent (un seul niveau) : un sous-module n'est effectif que si
 * son parent l'est.
 */
@Entity
@Table(name = "modules", uniqueConstraints = {
    @UniqueConstraint(name = "uk_module_code", columnNames = "code")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AppModule extends BaseEntity {

    /** Code stable du module (ex : {@code ETHICS}) — valeur de la claim JWT {@code modules}. */
    @Column(name = "code", nullable = false, length = 30)
    private String code;

    /** Nom d'affichage. */
    @Column(name = "name", nullable = false, length = 100)
    private String name;

    /** Description commerciale / fonctionnelle. */
    @Column(name = "description", length = 500)
    private String description;

    /** Code du module parent ({@code null} pour un module de premier niveau). */
    @Column(name = "parent_code", length = 30)
    private String parentCode;

    /** Ordre d'affichage dans le catalogue. */
    @Builder.Default
    @Column(name = "display_order", nullable = false)
    private int displayOrder = 0;

    /** {@code false} = module retiré de la vente (non activable, ignoré dans la claim JWT). */
    @Builder.Default
    @Column(name = "active", nullable = false)
    private boolean active = true;
}
