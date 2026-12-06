package vn.edu.uth.scentstation.common;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.Map;

public record ApiErrorResponse(
        Instant timestamp,
        int status,
        String code,
        String message,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        Map<String, String> fieldErrors
) {

    public static ApiErrorResponse of(Instant timestamp, int status, String code, String message) {
        return new ApiErrorResponse(timestamp, status, code, message, null);
    }

    public static ApiErrorResponse of(
            Instant timestamp,
            int status,
            String code,
            String message,
            Map<String, String> fieldErrors
    ) {
        return new ApiErrorResponse(timestamp, status, code, message, fieldErrors);
    }
}
