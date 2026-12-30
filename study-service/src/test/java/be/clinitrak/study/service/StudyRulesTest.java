package be.clinitrak.study.service;

import be.clinitrak.study.domain.entity.ClinicalStudy;
import be.clinitrak.study.domain.entity.Patient;
import be.clinitrak.study.domain.enums.PatientStatus;
import be.clinitrak.study.domain.enums.StudyStatus;
import be.clinitrak.study.domain.repository.ClinicalStudyRepository;
import be.clinitrak.study.domain.repository.PatientRepository;
import be.clinitrak.study.domain.repository.StudyContactRepository;
import be.clinitrak.study.domain.repository.StudyStatusHistoryRepository;
import be.clinitrak.study.domain.repository.SubmissionRepository;
import be.clinitrak.study.dto.PatientRequest;
import be.clinitrak.study.dto.StatusUpdateRequest;
import be.clinitrak.study.exception.StudyException;
import be.clinitrak.study.mapper.StudyMapper;
import be.clinitrak.study.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@DisplayName("Study — transitions et inclusion")
class StudyRulesTest {

    ClinicalStudyRepository studies = mock(ClinicalStudyRepository.class);
    PatientRepository patients = mock(PatientRepository.class);
    StudyMapper mapper = mock(StudyMapper.class);
    StudyService service;
    UUID tenant = UUID.randomUUID();
    ClinicalStudy study = new ClinicalStudy();

    @BeforeEach
    void setUp() {
        service = new StudyService(studies, mock(StudyStatusHistoryRepository.class), mock(StudyContactRepository.class),
            mock(SubmissionRepository.class), patients, mapper, mock(be.clinitrak.fields.CustomFields.class),
            mock(be.clinitrak.fields.CustomValuesService.class));
        TenantContext.setTenantId(tenant.toString());
        var response = mock(be.clinitrak.study.dto.StudyResponse.class);
        lenient().when(response.withCustomFields(any())).thenReturn(response);
        lenient().when(mapper.toResponse(any())).thenReturn(response);
        study.setId(UUID.randomUUID());
        study.setCurrentStatus(StudyStatus.DRAFT);
        when(studies.findByIdAndTenantIdAndDeletedFalse(study.getId(), tenant)).thenReturn(Optional.of(study));
        lenient().when(studies.save(any())).thenAnswer(i -> i.getArgument(0));
        lenient().when(patients.save(any())).thenAnswer(i -> i.getArgument(0));
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private StatusUpdateRequest to(StudyStatus s) {
        return new StatusUpdateRequest(s, LocalDate.now(), null);
    }

    @Test
    @DisplayName("Étude : parcours valide, puis retour impossible depuis un statut final (409)")
    void studyTransitions() {
        for (StudyStatus s : new StudyStatus[]{StudyStatus.SUBMITTED, StudyStatus.APPROVED, StudyStatus.ONGOING,
            StudyStatus.SUSPENDED, StudyStatus.ONGOING, StudyStatus.CLOSED}) {
            service.updateStatus(study.getId(), to(s));
        }
        assertThat(study.getCurrentStatus()).isEqualTo(StudyStatus.CLOSED);
        assertThatThrownBy(() -> service.updateStatus(study.getId(), to(StudyStatus.ONGOING)))
            .isInstanceOf(StudyException.class).satisfies(e -> assertThat(((StudyException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT));
    }

    @Test
    @DisplayName("Étude : on ne saute pas d'étape (DRAFT → ONGOING refusé)")
    void noSkipping() {
        assertThatThrownBy(() -> service.updateStatus(study.getId(), to(StudyStatus.ONGOING))).isInstanceOf(StudyException.class);
        assertThat(study.getCurrentStatus()).isEqualTo(StudyStatus.DRAFT);
    }

    @Test
    @DisplayName("Patient : l'inclusion ne compte que les patients inclus ; échec de sélection et statuts finaux")
    void patientStatus() {
        Patient p = new Patient();
        p.setStatus(PatientStatus.SCREENED);
        UUID pid = UUID.randomUUID();
        when(patients.findByIdAndStudyIdAndTenantId(pid, study.getId(), tenant)).thenReturn(Optional.of(p));
        when(patients.countByStudyIdAndTenantIdAndStatusIn(eq(study.getId()), eq(tenant), any())).thenReturn(1L);

        service.updatePatientStatus(study.getId(), pid, PatientStatus.ENROLLED);
        assertThat(p.getInclusionDate()).isNotNull();
        assertThat(study.getCurrentEnrollment()).isEqualTo(1);

        assertThatThrownBy(() -> service.updatePatientStatus(study.getId(), pid, PatientStatus.SCREENED)).isInstanceOf(StudyException.class);
        service.updatePatientStatus(study.getId(), pid, PatientStatus.ONGOING);
        service.updatePatientStatus(study.getId(), pid, PatientStatus.COMPLETED);
        assertThatThrownBy(() -> service.updatePatientStatus(study.getId(), pid, PatientStatus.ONGOING)).isInstanceOf(StudyException.class);
    }

    @Test
    @DisplayName("Pas d'ajout de patient dans une étude clôturée")
    void closedStudyRefusesPatients() {
        study.setCurrentStatus(StudyStatus.CLOSED);
        assertThatThrownBy(() -> service.addPatient(study.getId(), new PatientRequest("P-001", null, null, null, null)))
            .isInstanceOf(StudyException.class);
        verify(patients, never()).save(any());
    }
}
