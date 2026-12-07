package vn.edu.uth.scentstation.domain.maintenance;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.common.contract.DiagnosticDispatcher;
import vn.edu.uth.scentstation.domain.alert.repository.AlertRepository;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;
import vn.edu.uth.scentstation.domain.maintenance.entity.MaintenanceTicket;
import vn.edu.uth.scentstation.domain.maintenance.dto.CreateTicketRequest;
import vn.edu.uth.scentstation.domain.maintenance.repository.MaintenanceTaskRepository;
import vn.edu.uth.scentstation.domain.maintenance.repository.MaintenanceTicketRepository;
import vn.edu.uth.scentstation.domain.maintenance.service.MaintenanceService;
import vn.edu.uth.scentstation.domain.order.entity.DispenseCommand;
import vn.edu.uth.scentstation.domain.order.repository.DispenseCommandRepository;
import vn.edu.uth.scentstation.domain.user.repository.UserRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.Roles;
import vn.edu.uth.scentstation.security.TenantContext;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MaintenanceServiceTest {

    private static final Instant REPAIRED_AT = Instant.parse("2026-12-01T10:00:00Z");

    @Mock
    private MaintenanceTicketRepository ticketRepository;

    @Mock
    private MaintenanceTaskRepository taskRepository;

    @Mock
    private MachineRepository machineRepository;

    @Mock
    private MachineSlotRepository machineSlotRepository;

    @Mock
    private AlertRepository alertRepository;

    @Mock
    private DispenseCommandRepository dispenseCommandRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private ObjectProvider<DiagnosticDispatcher> diagnosticDispatcherProvider;

    @Mock
    private AuditWriter auditWriter;

    private MaintenanceService maintenanceService;

    @BeforeEach
    void setUp() {
        maintenanceService = new MaintenanceService(
                ticketRepository,
                taskRepository,
                machineRepository,
                machineSlotRepository,
                alertRepository,
                dispenseCommandRepository,
                userRepository,
                diagnosticDispatcherProvider,
                auditWriter,
                Clock.fixed(REPAIRED_AT.plusSeconds(60), ZoneOffset.UTC)
        );
        TenantContext.set(new AuthenticatedUser(
                7L,
                1L,
                "tech@brand.local",
                "Technician",
                0,
                Set.of(Roles.TECHNICIAN)
        ));
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void cannotCloseTicketWithoutDiagnosticCommand() {
        MaintenanceTicket ticket = repairedTicket();
        when(ticketRepository.findById(22L)).thenReturn(Optional.of(ticket));

        ApiException error = assertThrows(ApiException.class,
                () -> maintenanceService.closeTicket(22L, null));

        assertEquals(HttpStatus.CONFLICT, error.getStatus());
        assertEquals("DIAGNOSTIC_TEST_REQUIRED", error.getCode());
        verify(dispenseCommandRepository, never()).findById(any());
    }

    @Test
    void cannotCloseTicketWhileDiagnosticIsUnconfirmed() {
        MaintenanceTicket ticket = repairedTicket();
        ticket.setTestCommandId(81L);
        DispenseCommand command = diagnosticCommand("ISSUED", false,
                REPAIRED_AT.plusSeconds(1), null);
        when(ticketRepository.findById(22L)).thenReturn(Optional.of(ticket));
        when(dispenseCommandRepository.findById(81L)).thenReturn(Optional.of(command));

        ApiException error = assertThrows(ApiException.class,
                () -> maintenanceService.closeTicket(22L, null));

        assertEquals(HttpStatus.CONFLICT, error.getStatus());
        assertEquals("DIAGNOSTIC_TEST_NOT_PASSED", error.getCode());
        verify(ticketRepository, never()).save(any(MaintenanceTicket.class));
    }

    @Test
    void cannotCloseTicketWithDiagnosticCompletedBeforeLatestRepair() {
        MaintenanceTicket ticket = repairedTicket();
        ticket.setTestCommandId(81L);
        DispenseCommand command = diagnosticCommand("SUCCEEDED", true,
                REPAIRED_AT.minusSeconds(2), REPAIRED_AT.minusSeconds(1));
        when(ticketRepository.findById(22L)).thenReturn(Optional.of(ticket));
        when(dispenseCommandRepository.findById(81L)).thenReturn(Optional.of(command));

        ApiException error = assertThrows(ApiException.class,
                () -> maintenanceService.closeTicket(22L, null));

        assertEquals(HttpStatus.CONFLICT, error.getStatus());
        assertEquals("DIAGNOSTIC_TEST_NOT_PASSED", error.getCode());
        verify(ticketRepository, never()).save(any(MaintenanceTicket.class));
    }

    @Test
    void diagnosticCannotBeRequestedBeforeRepairIsRecorded() {
        MaintenanceTicket ticket = new MaintenanceTicket();
        ticket.setTicketId(22L);
        ticket.setBrandId(1L);
        ticket.setMachineId(5L);
        ticket.setStatus(MaintenanceService.STATUS_IN_PROGRESS);
        when(ticketRepository.findById(22L)).thenReturn(Optional.of(ticket));

        ApiException error = assertThrows(ApiException.class,
                () -> maintenanceService.triggerDiagnosticTest(22L, 9L));

        assertEquals(HttpStatus.CONFLICT, error.getStatus());
        assertEquals("REPAIR_NOT_RECORDED", error.getCode());
        verify(diagnosticDispatcherProvider, never()).getIfAvailable();
    }

    @Test
    void criticalTicketImmediatelyPlacesMachineIntoMaintenance() {
        Machine machine = new Machine();
        machine.setMachineId(5L);
        machine.setBrandId(1L);
        machine.setOperatingStatus("ACTIVE");
        when(machineRepository.findById(5L)).thenReturn(Optional.of(machine));
        when(ticketRepository.save(any(MaintenanceTicket.class))).thenAnswer(invocation -> {
            MaintenanceTicket ticket = invocation.getArgument(0);
            ticket.setTicketId(23L);
            return ticket;
        });

        maintenanceService.createTicket(new CreateTicketRequest(
                5L, null, null, "Actuator failure", "REPAIR", "CRITICAL", "CRITICAL",
                "Machine cannot dispense", null, List.of()
        ));

        assertEquals("MAINTENANCE", machine.getOperatingStatus());
        verify(machineRepository).save(machine);
    }

    @Test
    void successfulDiagnosticAfterRepairAllowsTicketClosure() {
        MaintenanceTicket ticket = repairedTicket();
        ticket.setTestCommandId(81L);
        DispenseCommand command = diagnosticCommand("SUCCEEDED", true,
                REPAIRED_AT.plusSeconds(1), REPAIRED_AT.plusSeconds(2));
        Machine machine = new Machine();
        machine.setMachineId(5L);
        machine.setBrandId(1L);
        machine.setOperatingStatus("MAINTENANCE");

        when(ticketRepository.findById(22L)).thenReturn(Optional.of(ticket));
        when(dispenseCommandRepository.findById(81L)).thenReturn(Optional.of(command));
        when(ticketRepository.save(any(MaintenanceTicket.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(machineRepository.findById(5L)).thenReturn(Optional.of(machine));
        when(ticketRepository.findByMachineIdAndStatusNot(5L, MaintenanceService.STATUS_CLOSED))
                .thenReturn(java.util.List.of());
        when(machineRepository.save(any(Machine.class))).thenAnswer(invocation -> invocation.getArgument(0));

        maintenanceService.closeTicket(22L, null);

        assertEquals(MaintenanceService.STATUS_CLOSED, ticket.getStatus());
        assertEquals("ACTIVE", machine.getOperatingStatus());
        verify(auditWriter).write(any());
    }

    private static MaintenanceTicket repairedTicket() {
        MaintenanceTicket ticket = new MaintenanceTicket();
        ticket.setTicketId(22L);
        ticket.setBrandId(1L);
        ticket.setMachineId(5L);
        ticket.setStatus(MaintenanceService.STATUS_TESTING);
        ticket.setRepairResult("Replaced damaged seal");
        ticket.setRepairedAt(REPAIRED_AT);
        ticket.setPreviousOperatingStatus("ACTIVE");
        return ticket;
    }

    private static DispenseCommand diagnosticCommand(
            String status,
            boolean inventoryApplied,
            Instant issuedAt,
            Instant completedAt
    ) {
        DispenseCommand command = new DispenseCommand();
        command.setCommandId(81L);
        command.setPurpose("DIAGNOSTIC");
        command.setStatus(status);
        command.setInventoryApplied(inventoryApplied);
        command.setIssuedAt(issuedAt);
        command.setCompletedAt(completedAt);
        return command;
    }
}
