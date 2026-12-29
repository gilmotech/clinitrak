package be.clinitrak.exchange.service;

import java.util.Map;
import java.util.Set;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Service de destinations factice : les quatre destinations par défaut, toutes résolues. */
final class TestDestinations {

    static final Map<String, Set<String>> QUEUES = Map.of(
        "CTC", Set.of("ROLE_CTC_MANAGER", "ROLE_CTC_COORDINATOR"),
        "ETHICS_COMMITTEE", Set.of("ROLE_CE_SECRETARY", "ROLE_CE_COORDINATOR"),
        "PHARMACY", Set.of("ROLE_PHARMACIST"),
        "BILLING", Set.of("ROLE_CTC_COFI"));

    private TestDestinations() {
    }

    static ExchangeDestinationService service() {
        ExchangeDestinationService s = mock(ExchangeDestinationService.class, org.mockito.Mockito.withSettings().strictness(org.mockito.quality.Strictness.LENIENT));
        when(s.resolveForCreate(any(), anyString())).thenAnswer(i -> i.getArgument(0) == null ? "CTC" : i.getArgument(0));
        when(s.labelOf(anyString(), any())).thenAnswer(i -> i.getArgument(1));
        when(s.rolesByCode(anyString())).thenReturn(QUEUES);
        when(s.recipientRoles(anyString(), any())).thenAnswer(i -> QUEUES.getOrDefault(i.getArgument(1), Set.of()));
        return s;
    }
}
