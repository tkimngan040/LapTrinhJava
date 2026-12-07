package vn.edu.uth.scentstation.iot;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.uth.scentstation.domain.alert.entity.TelemetryReading;
import vn.edu.uth.scentstation.domain.alert.repository.TelemetryReadingRepository;
import vn.edu.uth.scentstation.domain.alert.service.AlertService;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TelemetryListenerTest {

    @Mock
    private MachineRepository machineRepository;

    @Mock
    private MachineSlotRepository machineSlotRepository;

    @Mock
    private TelemetryReadingRepository telemetryReadingRepository;

    @Mock
    private AlertService alertService;

    @Test
    void persistedSlotTelemetryIsForwardedForInventoryComparison() throws Exception {
        Machine machine = new Machine();
        machine.setMachineId(5L);
        machine.setBrandId(2L);
        machine.setDeviceId("DEVICE-5");
        when(machineRepository.findByDeviceId("DEVICE-5")).thenReturn(Optional.of(machine));
        when(telemetryReadingRepository.findByMachineIdAndReadingReference(5L, "reading-1"))
                .thenReturn(Optional.empty());

        TelemetryListener listener = new TelemetryListener(
                machineRepository,
                machineSlotRepository,
                telemetryReadingRepository,
                alertService,
                Clock.fixed(Instant.parse("2026-12-01T10:00:00Z"), ZoneOffset.UTC)
        );

        listener.handle("DEVICE-5", new ObjectMapper().readTree("""
                {
                  "readingReference": "reading-1",
                  "slotId": 9,
                  "estimatedRemaining": 115
                }
                """));

        ArgumentCaptor<TelemetryReading> readingCaptor = ArgumentCaptor.forClass(TelemetryReading.class);
        verify(telemetryReadingRepository).save(readingCaptor.capture());
        assertEquals(9L, readingCaptor.getValue().getSlotId());
        assertEquals(115, readingCaptor.getValue().getEstimatedRemaining().intValue());
        verify(alertService).evaluateInventoryMismatch(5L, 9L);
    }
}
