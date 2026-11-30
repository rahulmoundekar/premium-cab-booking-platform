package com.suabhi.cabbooking.fleet.api;

import com.suabhi.cabbooking.fleet.service.FleetAdministrationService;
import com.suabhi.cabbooking.identity.domain.AppUserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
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
@RequestMapping("/api/v1/admin/fleet/vehicles")
public class FleetAdministrationController {
    private final FleetAdministrationService service;

    public FleetAdministrationController(FleetAdministrationService service) {
        this.service = service;
    }

    @GetMapping
    public List<FleetAdministrationService.VehicleAdministrationResponse> list() {
        return service.findAll();
    }

    @GetMapping("/{vehicleId}")
    public FleetAdministrationService.VehicleAdministrationResponse get(@PathVariable UUID vehicleId) {
        return service.findOne(vehicleId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public FleetAdministrationService.VehicleAdministrationResponse create(
            @AuthenticationPrincipal AppUserPrincipal principal,
            @Valid @RequestBody CreateVehicleRequest request) {
        return service.createVehicle(principal.getId(), request);
    }

    @PostMapping("/{vehicleId}/status")
    public FleetAdministrationService.VehicleAdministrationResponse updateStatus(
            @AuthenticationPrincipal AppUserPrincipal principal,
            @PathVariable UUID vehicleId,
            @Valid @RequestBody VehicleStatusRequest request) {
        return service.changeStatus(principal.getId(), vehicleId, request.status());
    }

    public record CreateVehicleRequest(
            @NotBlank @Size(max = 20) @Pattern(regexp = "[A-Za-z0-9 -]{4,20}") String vehicleNumber,
            @NotNull UUID categoryId,
            @NotNull UUID modelId,
            @Positive int passengerCapacity,
            @Min(0) int luggageCapacity,
            @Min(1990) @Max(2100) Integer manufactureYear,
            @Size(max = 40) String colour,
            @NotBlank @Pattern(regexp = "(?i)PUNE|MUMBAI") String operationalCity) {
    }

    public record VehicleStatusRequest(
            @NotBlank @Pattern(regexp = "AVAILABLE|INACTIVE|MAINTENANCE|RETIRED") String status) {
    }
}
