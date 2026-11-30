package com.suabhi.cabbooking.booking.api;

import com.suabhi.cabbooking.booking.service.DriverAdministrationService;
import com.suabhi.cabbooking.identity.domain.AppUserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.FutureOrPresent;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Validated
@RequestMapping("/api/v1/admin/drivers")
public class DriverAdministrationController {
    private final DriverAdministrationService service;

    public DriverAdministrationController(DriverAdministrationService service) {
        this.service = service;
    }

    @GetMapping
    public List<DriverAdministrationService.DriverProfileResponse> list() {
        return service.findAll();
    }

    @GetMapping("/{driverProfileId}")
    public DriverAdministrationService.DriverProfileResponse get(
            @PathVariable UUID driverProfileId) {
        return service.findOne(driverProfileId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public DriverAdministrationService.DriverProfileResponse create(
            @AuthenticationPrincipal AppUserPrincipal principal,
            @Valid @RequestBody CreateDriverRequest request) {
        return service.createDriver(principal.getId(), request);
    }

    @PostMapping("/{driverProfileId}/verification")
    public DriverAdministrationService.DriverProfileResponse updateVerification(
            @AuthenticationPrincipal AppUserPrincipal principal,
            @PathVariable UUID driverProfileId,
            @Valid @RequestBody DriverVerificationRequest request) {
        return service.changeVerification(principal.getId(), driverProfileId, request.status());
    }

    @PostMapping("/{driverProfileId}/availability")
    public DriverAdministrationService.DriverProfileResponse updateAvailability(
            @AuthenticationPrincipal AppUserPrincipal principal,
            @PathVariable UUID driverProfileId,
            @Valid @RequestBody DriverAvailabilityRequest request) {
        return service.changeAvailability(principal.getId(), driverProfileId, request.status());
    }

    public record CreateDriverRequest(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(min = 2, max = 160) String fullName,
            @Pattern(regexp = "^\\+91[6-9][0-9]{9}$",
                    message = "Enter a valid 10-digit Indian mobile number with +91 country code.")
            String phoneE164,
            @NotBlank @Size(min = 12, max = 72) String initialPassword,
            @NotBlank @Size(max = 60) String licenseNumber,
            @NotNull @FutureOrPresent LocalDate licenseExpiry,
            @NotBlank @Pattern(regexp = "(?i)PUNE|MUMBAI") String operatingCity) {
    }

    public record DriverVerificationRequest(
            @NotBlank @Pattern(regexp = "VERIFIED|REJECTED|SUSPENDED") String status) {
    }

    public record DriverAvailabilityRequest(
            @NotBlank @Pattern(regexp = "AVAILABLE|OFFLINE|ON_BREAK") String status) {
    }
}
