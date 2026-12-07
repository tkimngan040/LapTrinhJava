package vn.edu.uth.scentstation.domain.alert;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.alert.entity.Alert;
import vn.edu.uth.scentstation.domain.alert.entity.TelemetryReading;
import vn.edu.uth.scentstation.domain.alert.repository.AlertRepository;
import vn.edu.uth.scentstation.domain.alert.repository.DeviceEventRepository;
import vn.edu.uth.scentstation.domain.alert.repository.IncidentRepository;
import vn.edu.uth.scentstation.domain.alert.repository.NotificationRepository;
import vn.edu.uth.scentstation.domain.alert.repository.TelemetryReadingRepository;
import vn.edu.uth.scentstation.domain.alert.service.AlertService;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.inventory.entity.InventoryBottle;
import vn.edu.uth.scentstation.domain.inventory.repository.InventoryBottleRepository;
import vn.edu.uth.scentstation.domain.maintenance.entity.MaintenanceTicket;
import vn.edu.uth.scentstation.domain.maintenance.repository.MaintenanceTicketRepository;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;
import vn.edu.uth.scentstation.domain.user.repository.UserRepository;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AlertServiceTest {

    @Mock
    private AlertRepository alertRepository;

    @Mock
    private DeviceEventRepository deviceEventRepository;

    @Mock
    private IncidentRepository incidentRepository;

    @Mock
    private NotificationRepository notificationRepository;

    @Mock
    private MachineRepository machineRepository;

    @Mock
    private InventoryBottleRepository bottleRepository;

    @Mock
    private TelemetryReadingRepository telemetryReadingRepository;

    @Mock
    private MaintenanceTicketRepository ticketRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private AuditWriter auditWriter;

    private AlertService alertService;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-01T10:00:00Z"), ZoneOffset.UTC);
        alertService = new AlertService(
                alertRepository,
                deviceEventRepository,
                incidentRepository,
                notificationRepository,
                machineRepository,
                bottleRepository,
                telemetryReadingRepository,
                ticketRepository,
                userRepository,
                auditWriter,
                clock
        );
    }

    @Test
    void inventoryMismatchRequiresTwoConsecutiveReadings() {
        InventoryBottle bottle = buildBottle(11L, 200, 100);
        when(telemetryReadingRepository.findTop2ByMachineIdAndSlotIdOrderByOccurredAtDescReadingIdDesc(5L, 9L))
                .thenReturn(List.of(reading("115"), reading("100")));
        when(bottleRepository.findBySlotId(9L)).thenReturn(Optional.of(bottle));

        alertService.evaluateInventoryMismatch(5L, 9L);

        verify(alertRepository, never()).save(any(Alert.class));
    }

    @Test
    void inventoryMismatchCreatesWarningAfterTwoReadingsExceedingEitherTolerance() {
        InventoryBottle bottle = buildBottle(11L, 200, 100);
        when(telemetryReadingRepository.findTop2ByMachineIdAndSlotIdOrderByOccurredAtDescReadingIdDesc(5L, 9L))
                .thenReturn(List.of(reading("115"), reading("112")));
        when(bottleRepository.findBySlotId(9L)).thenReturn(Optional.of(bottle));
        when(alertRepository.findByIncidentKeyAndStatusNot("INVENTORY_MISMATCH:SLOT:9", "RESOLVED"))
                .thenReturn(Optional.empty());
        when(alertRepository.save(any(Alert.class))).thenAnswer(invocation -> invocation.getArgument(0));

        alertService.evaluateInventoryMismatch(5L, 9L);

        ArgumentCaptor<Alert> alertCaptor = ArgumentCaptor.forClass(Alert.class);
        verify(alertRepository).save(alertCaptor.capture());
        Alert alert = alertCaptor.getValue();
        assertEquals(AlertService.TYPE_INVENTORY_MISMATCH, alert.getAlertType());
        assertEquals(AlertService.SEVERITY_WARNING, alert.getSeverity());
        assertEquals("OPEN", alert.getStatus());
        assertEquals(100, alert.getRemainingQuantityMl());
        verify(auditWriter).write(any(AuditEntry.class));
    }

    @Test
    void inventoryMismatchUsesTenPercentToleranceForSmallBottles() {
        InventoryBottle bottle = buildBottle(11L, 50, 20);
        when(telemetryReadingRepository.findTop2ByMachineIdAndSlotIdOrderByOccurredAtDescReadingIdDesc(5L, 9L))
                .thenReturn(List.of(reading("27"), reading("26")));
        when(bottleRepository.findBySlotId(9L)).thenReturn(Optional.of(bottle));
        when(alertRepository.findByIncidentKeyAndStatusNot("INVENTORY_MISMATCH:SLOT:9", "RESOLVED"))
                .thenReturn(Optional.empty());
        when(alertRepository.save(any(Alert.class))).thenAnswer(invocation -> invocation.getArgument(0));

        alertService.evaluateInventoryMismatch(5L, 9L);

        verify(alertRepository).save(any(Alert.class));
    }

    @Test
    void unresolvedAcknowledgedWarningEscalatesAfterFifteenMinutes() {
        Alert alert = new Alert();
        alert.setAlertId(31L);
        alert.setBrandId(2L);
        alert.setMachineId(5L);
        alert.setAlertType(AlertService.TYPE_DOOR_OPEN);
        alert.setSeverity(AlertService.SEVERITY_WARNING);
        alert.setStatus(AlertService.STATUS_ACKNOWLEDGED);
        alert.setConditionActive(true);
        alert.setCreatedAt(Instant.parse("2026-12-01T09:44:59Z"));
        when(alertRepository.findBySeverityAndStatusNotAndConditionActiveTrueAndCreatedAtBefore(
                eq(AlertService.SEVERITY_WARNING), eq(AlertService.STATUS_RESOLVED),
                eq(Instant.parse("2026-12-01T09:45:00Z"))))
                .thenReturn(List.of(alert));
        when(alertRepository.save(alert)).thenReturn(alert);

        alertService.escalateStaleWarnings();

        assertEquals(AlertService.SEVERITY_CRITICAL, alert.getSeverity());
        verify(alertRepository).save(alert);
        verify(auditWriter).write(any(AuditEntry.class));
    }

    @Test
    void criticalLeakEventCreatesMaintenanceTicketAndBlocksMachine() throws Exception {
        Machine machine = new Machine();
        machine.setMachineId(5L);
        machine.setBrandId(2L);
        machine.setDeviceId("device-5");
        machine.setSerialNumber("SCENT-5");
        machine.setOperatingStatus("ACTIVE");
        when(machineRepository.findByDeviceId("device-5")).thenReturn(Optional.of(machine));
        when(deviceEventRepository.findByEventReference("event-1")).thenReturn(Optional.empty());
        when(alertRepository.findByIncidentKeyAndStatusNot("LEAK:MACHINE:5", AlertService.STATUS_RESOLVED))
                .thenReturn(Optional.empty());
        when(alertRepository.save(any(Alert.class))).thenAnswer(invocation -> {
            Alert alert = invocation.getArgument(0);
            if (alert.getAlertId() == null) {
                alert.setAlertId(31L);
            }
            return alert;
        });
        when(ticketRepository.findByMachineIdAndStatusNot(5L, "CLOSED")).thenReturn(List.of());
        when(ticketRepository.save(any(MaintenanceTicket.class))).thenAnswer(invocation -> {
            MaintenanceTicket ticket = invocation.getArgument(0);
            ticket.setTicketId(71L);
            return ticket;
        });
        when(machineRepository.save(machine)).thenReturn(machine);

        alertService.handle("device-5",
                new ObjectMapper().readTree("{\"eventType\":\"LEAK\",\"eventReference\":\"event-1\"}"));

        ArgumentCaptor<Alert> alertCaptor = ArgumentCaptor.forClass(Alert.class);
        verify(alertRepository, times(2)).save(alertCaptor.capture());
        Alert savedAlert = alertCaptor.getAllValues().get(1);
        assertEquals(71L, savedAlert.getMaintenanceTicketId());
        assertEquals(AlertService.SEVERITY_CRITICAL, savedAlert.getSeverity());

        ArgumentCaptor<MaintenanceTicket> ticketCaptor = ArgumentCaptor.forClass(MaintenanceTicket.class);
        verify(ticketRepository).save(ticketCaptor.capture());
        assertEquals("CRITICAL", ticketCaptor.getValue().getPriority());
        assertEquals("LEAK", ticketCaptor.getValue().getCategory());
        assertEquals("MAINTENANCE", machine.getOperatingStatus());
        verify(machineRepository).save(machine);
    }

    @Test
    void offlineEventDefaultsToWarningWithoutCreatingMaintenanceTicket() throws Exception {
        Machine machine = new Machine();
        machine.setMachineId(5L);
        machine.setBrandId(2L);
        machine.setDeviceId("device-5");
        when(machineRepository.findByDeviceId("device-5")).thenReturn(Optional.of(machine));
        when(deviceEventRepository.findByEventReference("event-2")).thenReturn(Optional.empty());
        when(alertRepository.findByIncidentKeyAndStatusNot("OFFLINE:MACHINE:5", AlertService.STATUS_RESOLVED))
                .thenReturn(Optional.empty());
        when(alertRepository.save(any(Alert.class))).thenAnswer(invocation -> {
            Alert alert = invocation.getArgument(0);
            alert.setAlertId(32L);
            return alert;
        });

        alertService.handle("device-5",
                new ObjectMapper().readTree("{\"eventType\":\"OFFLINE\",\"eventReference\":\"event-2\"}"));

        ArgumentCaptor<Alert> alertCaptor = ArgumentCaptor.forClass(Alert.class);
        verify(alertRepository).save(alertCaptor.capture());
        assertEquals(AlertService.SEVERITY_WARNING, alertCaptor.getValue().getSeverity());
        verify(ticketRepository, never()).save(any(MaintenanceTicket.class));
    }

    @Test
    void criticalAlertCannotBeResolvedBeforeItsTicketIsClosed() {
        Alert alert = new Alert();
        alert.setAlertId(31L);
        alert.setBrandId(2L);
        alert.setMachineId(5L);
        alert.setAlertType(AlertService.TYPE_LEAK);
        alert.setSeverity(AlertService.SEVERITY_CRITICAL);
        alert.setStatus(AlertService.STATUS_OPEN);
        alert.setMaintenanceTicketId(71L);
        when(alertRepository.findById(31L)).thenReturn(Optional.of(alert));
        when(ticketRepository.findById(71L)).thenReturn(Optional.empty());
        TenantContext.set(new AuthenticatedUser(7L, 2L, "operator@example.com", "Operator", 0, Set.of()));

        try {
            assertThrows(ApiException.class, () -> alertService.resolve(31L, "Resolved"));
        } finally {
            TenantContext.clear();
        }

        verify(alertRepository, never()).save(alert);
    }

    private static InventoryBottle buildBottle(Long bottleId, int initialMl, int remainingMl) {
        InventoryBottle bottle = new InventoryBottle();
        bottle.setBottleId(bottleId);
        bottle.setBrandId(2L);
        bottle.setSlotId(9L);
        bottle.setInitialQuantityMl(initialMl);
        bottle.setRemainingQuantityMl(remainingMl);
        return bottle;
    }

    private static TelemetryReading reading(String estimatedRemaining) {
        TelemetryReading reading = new TelemetryReading();
        reading.setEstimatedRemaining(new BigDecimal(estimatedRemaining));
        return reading;
    }
}
