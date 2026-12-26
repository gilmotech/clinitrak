package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.SponsorCUSLStudy;
import be.clinitrak.ctc.domain.repository.SponsorCUSLStudyRepository;
import be.clinitrak.ctc.dto.SponsorStudyResponse;
import be.clinitrak.ctc.dto.SponsorStudyUpdateRequest;
import be.clinitrak.ctc.mapper.CtcMapper;
import be.clinitrak.fields.CustomFields;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Tests unitaires des champs configurables de {@link SponsorStudyService}. */
@ExtendWith(MockitoExtension.class)
class SponsorStudyServiceTest {

    private static final String TENANT = "tenant-1";

    @Mock private SponsorCUSLStudyRepository repository;
    @Mock private CtcMapper mapper;
    @Mock private CustomFields customFields;
    @InjectMocks private SponsorStudyService service;

    private static SponsorStudyResponse response() {
        return new SponsorStudyResponse(UUID.randomUUID(), "s1", null, List.of(), null, null, null, null, null, null, null);
    }

    @Test
    @DisplayName("getAll — n'expose que les champs configurables lisibles")
    void getAll_exposesOnlyReadableCustomFields() {
        SponsorCUSLStudy entity = new SponsorCUSLStudy();
        entity.setCustomFields(new HashMap<>(Map.of("budget_ref", 10, "secret", "x")));
        when(repository.findByTenantIdAndDeletedFalse(TENANT)).thenReturn(List.of(entity));
        when(mapper.toResponse(entity)).thenReturn(response());
        when(customFields.read(SponsorStudyService.OBJECT_TYPE, entity.getCustomFields()))
            .thenReturn(Map.of("budget_ref", 10));

        List<SponsorStudyResponse> result = service.getAll(TENANT);

        assertThat(result).hasSize(1);
        assertThat(result.get(0).customFields()).containsOnlyKeys("budget_ref");
    }

    @Test
    @DisplayName("update — sans customFields dans la requête, les valeurs stockées sont conservées")
    void update_keepsStoredCustomFields_whenNotSubmitted() {
        UUID id = UUID.randomUUID();
        SponsorCUSLStudy entity = new SponsorCUSLStudy();
        entity.setCustomFields(new HashMap<>(Map.of("budget_ref", 10)));
        when(repository.findByIdAndTenantIdAndDeletedFalse(id, TENANT)).thenReturn(Optional.of(entity));
        when(repository.save(any(SponsorCUSLStudy.class))).thenAnswer(inv -> inv.getArgument(0));
        when(mapper.toResponse(any(SponsorCUSLStudy.class))).thenReturn(response());
        when(customFields.read(anyString(), any())).thenAnswer(inv -> inv.getArgument(1));

        service.update(id, new SponsorStudyUpdateRequest("pm", null, null), TENANT);

        assertThat(entity.getCustomFields()).containsEntry("budget_ref", 10);
        verify(customFields, never()).write(anyString(), any(), any());
    }
}
