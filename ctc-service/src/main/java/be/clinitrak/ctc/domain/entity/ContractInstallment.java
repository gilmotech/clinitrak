package be.clinitrak.ctc.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Échéance de facturation d'un contrat : date à partir de laquelle elle est due et montant hors TVA. */
@Embeddable
@Getter
@Setter
@NoArgsConstructor
public class ContractInstallment {

    /** Rang (à partir de 1) : référence stable, l'échéancier n'étant plus modifiable après activation. */
    @Column(name = "position", nullable = false)
    private int position;

    @Column(name = "label", length = 255)
    private String label;

    @Column(name = "due_date", nullable = false)
    private LocalDate dueDate;

    @Column(name = "amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;
}
