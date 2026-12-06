package vn.edu.uth.scentstation.common;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.Instant;

@RestController
@RequestMapping("/api/foundation")
public class FoundationController {

    private final Clock clock;

    public FoundationController(Clock clock) {
        this.clock = clock;
    }

    @GetMapping("/info")
    public FoundationInfo info() {
        return new FoundationInfo(
                "scentstation-backend",
                "rewrite-main",
                "V1..V7",
                "UP",
                Instant.now(clock)
        );
    }

    public record FoundationInfo(
            String service,
            String branch,
            String schemaBaseline,
            String status,
            Instant timestamp
    ) {
    }
}
