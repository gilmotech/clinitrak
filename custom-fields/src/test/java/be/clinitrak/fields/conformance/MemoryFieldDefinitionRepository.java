package be.clinitrak.fields.conformance;

import be.clinitrak.fields.FieldDefinition;
import be.clinitrak.fields.FieldDefinitionRepository;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Dépôt de définitions en mémoire (tests sans base) ; reproduit l'incrément de version du dépôt JDBC. */
public class MemoryFieldDefinitionRepository implements FieldDefinitionRepository {

    /** Lignes stockées. */
    public final List<FieldDefinition> rows = new ArrayList<>();

    @Override
    public List<FieldDefinition> findAll(String tenantId, String objectType) {
        return rows.stream().filter(d -> d.tenantId().equals(tenantId) && d.objectType().equals(objectType))
            .sorted(Comparator.comparingInt(FieldDefinition::displayOrder).thenComparing(FieldDefinition::fieldKey)).toList();
    }

    @Override
    public Optional<FieldDefinition> findById(String tenantId, UUID id) {
        return rows.stream().filter(d -> d.tenantId().equals(tenantId) && d.id().equals(id)).findFirst();
    }

    @Override
    public Optional<FieldDefinition> findByKey(String tenantId, String objectType, String fieldKey) {
        return rows.stream().filter(d -> d.tenantId().equals(tenantId) && d.objectType().equals(objectType)
            && d.fieldKey().equals(fieldKey)).findFirst();
    }

    @Override
    public FieldDefinition insert(FieldDefinition d) {
        var n = new FieldDefinition(d.id() != null ? d.id() : UUID.randomUUID(), d.tenantId(), d.objectType(), d.fieldKey(),
            d.label(), d.helpText(), d.type(), d.required(), d.choices(), d.rules(), d.displayOrder(), d.systemField(),
            d.active(), d.readRoles(), d.writeRoles(), d.sensitive(), d.printable(), 1, null);
        rows.add(n);
        return n;
    }

    @Override
    public FieldDefinition update(FieldDefinition d) {
        var old = findById(d.tenantId(), d.id()).orElseThrow();
        rows.remove(old);
        var n = new FieldDefinition(d.id(), d.tenantId(), d.objectType(), d.fieldKey(), d.label(), d.helpText(), d.type(),
            d.required(), d.choices(), d.rules(), d.displayOrder(), d.systemField(), d.active(), d.readRoles(),
            d.writeRoles(), d.sensitive(), d.printable(), old.version() + 1, null);
        rows.add(n);
        return n;
    }
}
