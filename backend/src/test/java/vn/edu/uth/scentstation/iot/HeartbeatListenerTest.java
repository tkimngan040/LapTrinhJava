package vn.edu.uth.scentstation.iot;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.config.AppProperties;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.repository.LocationRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.ProductRepository;
import vn.edu.uth.scentstation.domain.catalog.service.MachineService;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class HeartbeatListenerTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-12-06T12:00:00Z");

    @Mock
    private MachineRepository machineRepository;
    @Mock
    private MachineSlotRepository machineSlotRepository;
    @Mock
    private LocationRepository locationRepository;
    @Mock
    private ProductRepository productRepository;
    @Mock
    private AuditWriter auditWriter;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Clock fixedClock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);

    private MachineService machineService;
    private HeartbeatListener heartbeatListener;

    @BeforeEach
    void setUp() {
        AppProperties appProperties = new AppProperties(
                null, null, null, null, null,
                new AppProperties.Mqtt("tcp://localhost:1883", "test-client", "secret", 45)
        );
        machineService = new MachineService(
                machineRepository,
                machineSlotRepository,
                locationRepository,
                productRepository,
                auditWriter,
                fixedClock,
                appProperties
        );
        heartbeatListener = new HeartbeatListener(machineService);
    }

    @Test
    void validHeartbeatMarksMachineOnlineAndUpdatesLastSeenAt() throws Exception {
        Machine machine = new Machine();
        machine.setMachineId(1L);
        machine.setBrandId(100L);
        machine.setDeviceId("kiosk-001");
        machine.setSerialNumber("SN-001");
        machine.setConnectivityStatus("OFFLINE");
        machine.setOperatingStatus("ACTIVE");
        machine.setLastSeenAt(null);

        when(machineRepository.findByDeviceId("kiosk-001")).thenReturn(Optional.of(machine));
        when(machineRepository.save(any(Machine.class))).thenAnswer(inv -> inv.getArgument(0));

        JsonNode payload = objectMapper.readTree("{\"status\":\"OK\",\"uptimeSec\":120}");

        assertThat(heartbeatListener.leaf()).isEqualTo(Topics.HEARTBEAT);
        heartbeatListener.handle("kiosk-001", payload);

        assertThat(machine.getConnectivityStatus()).isEqualTo("ONLINE");
        assertThat(machine.getLastSeenAt()).isEqualTo(FIXED_NOW);
        verify(machineRepository).save(machine);
    }

    @Test
    void unknownDeviceIdDoesNotAlterStateOrThrow() throws Exception {
        when(machineRepository.findByDeviceId("unknown-device")).thenReturn(Optional.empty());
        JsonNode payload = objectMapper.readTree("{\"status\":\"OK\"}");

        assertThatCode(() -> heartbeatListener.handle("unknown-device", payload))
                .doesNotThrowAnyException();

        verify(machineRepository, never()).save(any(Machine.class));
    }

    @Test
    void malformedOrNullPayloadDoesNotAlterStateOrCrash() throws Exception {
        JsonNode arrayPayload = objectMapper.readTree("[1, 2, 3]");
        JsonNode scalarPayload = objectMapper.readTree("\"not-an-object\"");

        assertThatCode(() -> heartbeatListener.handle("kiosk-001", null)).doesNotThrowAnyException();
        assertThatCode(() -> heartbeatListener.handle("kiosk-001", arrayPayload)).doesNotThrowAnyException();
        assertThatCode(() -> heartbeatListener.handle("kiosk-001", scalarPayload)).doesNotThrowAnyException();
        assertThatCode(() -> heartbeatListener.handle("   ", objectMapper.readTree("{}")))
                .doesNotThrowAnyException();

        verify(machineRepository, never()).findByDeviceId(any());
        verify(machineRepository, never()).save(any(Machine.class));
    }
}
