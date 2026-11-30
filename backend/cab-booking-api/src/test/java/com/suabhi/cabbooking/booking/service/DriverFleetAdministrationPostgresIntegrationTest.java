package com.suabhi.cabbooking.booking.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.suabhi.cabbooking.booking.api.DriverAdministrationController.CreateDriverRequest;
import com.suabhi.cabbooking.fleet.api.FleetAdministrationController.CreateVehicleRequest;
import com.suabhi.cabbooking.fleet.service.FleetAdministrationService;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.parallel.Execution;
import org.junit.jupiter.api.parallel.ExecutionMode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * PostgreSQL-backed integration tests for admin driver and fleet provisioning.
 * Flyway applies the same V1-V6 schema used by the application to a disposable PostGIS database.
 */
@SpringBootTest(properties = "app.maps.google.enabled=false")
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
@Execution(ExecutionMode.SAME_THREAD)
@Transactional
class DriverFleetAdministrationPostgresIntegrationTest {

    private static final UUID SEDAN_CATEGORY_ID =
            UUID.fromString("20000000-0000-0000-0000-000000000001");
    private static final UUID SEDAN_MODEL_ID =
            UUID.fromString("30000000-0000-0000-0000-000000000001");
    private static final UUID SUV_CATEGORY_ID =
            UUID.fromString("20000000-0000-0000-0000-000000000002");

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer(
            DockerImageName.parse("postgis/postgis:18-3.6").asCompatibleSubstituteFor("postgres"))
            .withDatabaseName("suabhi_admin_it")
            .withUsername("suabhi_it")
            .withPassword("suabhi_it_test_password");

    @Autowired
    private DriverAdministrationService driverService;

    @Autowired
    private FleetAdministrationService fleetService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private UUID adminId;

    @DynamicPropertySource
    static void registerDatasourceProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.enabled", () -> true);
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        registry.add("app.maps.google.enabled", () -> false);
    }

    @BeforeEach
    void createAdminActor() {
        adminId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO app_users
                (id, email, full_name, account_status, email_verified)
                VALUES (?, ?, 'Phase 3.9 Operations Admin', 'ACTIVE', TRUE)
                """, adminId, "admin-" + adminId + "@phase39.suabhi.test");
        int assigned = jdbcTemplate.update("""
                INSERT INTO user_roles (user_id, role_id)
                SELECT ?, id FROM roles WHERE code = 'ADMIN'
                """, adminId);
        assertThat(assigned).isEqualTo(1);
    }

    @Test
    void createsDriverPendingAndOfflineThenAllowsVerificationAndAvailability() {
        String email = "driver-" + UUID.randomUUID() + "@phase39.suabhi.test";
        String initialPassword = "Strong-Initial-Password-39!";
        CreateDriverRequest request = new CreateDriverRequest(
                email,
                "Phase 3.9 QA Driver",
                null,
                initialPassword,
                "MH-TEST-" + UUID.randomUUID().toString().substring(0, 8),
                LocalDate.now(ZoneId.of("Asia/Kolkata")).plusYears(2),
                "PUNE");

        var created = driverService.createDriver(adminId, request);

        assertThat(created.email()).isEqualTo(email);
        assertThat(created.verificationStatus()).isEqualTo("PENDING");
        assertThat(created.availabilityStatus()).isEqualTo("OFFLINE");
        assertThat(created.accountStatus()).isEqualTo("ACTIVE");
        assertThat(created.emailVerified()).isFalse();

        String storedHash = jdbcTemplate.queryForObject(
                "SELECT password_hash FROM app_users WHERE id = ?",
                String.class, created.userId());
        assertThat(passwordEncoder.matches(initialPassword, storedHash)).isTrue();
        assertThat(jdbcTemplate.queryForObject("""
                SELECT count(*) FROM user_roles ur
                JOIN roles r ON r.id = ur.role_id
                WHERE ur.user_id = ? AND r.code = 'DRIVER'
                """, Long.class, created.userId())).isEqualTo(1L);

        var verified = driverService.changeVerification(
                adminId, created.driverProfileId(), "VERIFIED");
        assertThat(verified.verificationStatus()).isEqualTo("VERIFIED");

        var available = driverService.changeAvailability(
                adminId, created.driverProfileId(), "AVAILABLE");
        assertThat(available.availabilityStatus()).isEqualTo("AVAILABLE");

        var suspended = driverService.changeVerification(
                adminId, created.driverProfileId(), "SUSPENDED");
        assertThat(suspended.verificationStatus()).isEqualTo("SUSPENDED");
        assertThat(suspended.accountStatus()).isEqualTo("SUSPENDED");
        assertThat(suspended.availabilityStatus()).isEqualTo("OFFLINE");

        var reinstated = driverService.changeVerification(
                adminId, created.driverProfileId(), "VERIFIED");
        assertThat(reinstated.verificationStatus()).isEqualTo("VERIFIED");
        assertThat(reinstated.accountStatus()).isEqualTo("ACTIVE");

        assertThat(jdbcTemplate.queryForObject("""
                SELECT count(*) FROM audit_logs
                WHERE aggregate_type = 'DRIVER_PROFILE'
                  AND aggregate_id = ?
                  AND action IN (
                      'DRIVER_CREATED',
                      'DRIVER_VERIFICATION_CHANGED',
                      'DRIVER_AVAILABILITY_CHANGED'
                  )
                """, Long.class, created.driverProfileId().toString())).isEqualTo(5L);
    }

    @Test
    void pendingDriverCannotBeMadeAvailable() {
        String email = "pending-" + UUID.randomUUID() + "@phase39.suabhi.test";
        var created = driverService.createDriver(adminId, new CreateDriverRequest(
                email,
                "Pending QA Driver",
                null,
                "Another-Strong-Password-39!",
                "MH-PENDING-" + UUID.randomUUID().toString().substring(0, 8),
                LocalDate.now(ZoneId.of("Asia/Kolkata")).plusYears(1),
                "MUMBAI"));

        assertThatThrownBy(() -> driverService.changeAvailability(
                adminId, created.driverProfileId(), "AVAILABLE"))
                .isInstanceOf(ResponseStatusException.class);

        assertThat(driverService.findOne(created.driverProfileId()).availabilityStatus())
                .isEqualTo("OFFLINE");
    }

    @Test
    void createsVehicleInactiveAndAuditsOperationalStatusChanges() {
        String vehicleNumber = "MH12QA" + UUID.randomUUID().toString()
                .replace("-", "").substring(0, 4).toUpperCase();

        var created = fleetService.createVehicle(adminId, new CreateVehicleRequest(
                vehicleNumber,
                SEDAN_CATEGORY_ID,
                SEDAN_MODEL_ID,
                4,
                2,
                2023,
                "White",
                "PUNE"));

        assertThat(created.status()).isEqualTo("INACTIVE");
        assertThat(created.vehicleNumber()).isEqualTo(vehicleNumber);

        var available = fleetService.changeStatus(adminId, created.vehicleId(), "AVAILABLE");
        assertThat(available.status()).isEqualTo("AVAILABLE");

        var maintenance = fleetService.changeStatus(adminId, created.vehicleId(), "MAINTENANCE");
        assertThat(maintenance.status()).isEqualTo("MAINTENANCE");

        assertThat(jdbcTemplate.queryForObject("""
                SELECT count(*) FROM audit_logs
                WHERE aggregate_type = 'FLEET_VEHICLE'
                  AND aggregate_id = ?
                  AND action IN ('FLEET_VEHICLE_CREATED', 'FLEET_VEHICLE_STATUS_CHANGED')
                """, Long.class, created.vehicleId().toString())).isEqualTo(3L);
    }

    @Test
    void rejectsVehicleModelThatDoesNotBelongToSelectedCategory() {
        String vehicleNumber = "MH12XX" + UUID.randomUUID().toString()
                .replace("-", "").substring(0, 4).toUpperCase();

        assertThatThrownBy(() -> fleetService.createVehicle(adminId, new CreateVehicleRequest(
                vehicleNumber,
                SUV_CATEGORY_ID,
                SEDAN_MODEL_ID,
                4,
                2,
                2023,
                "White",
                "PUNE")))
                .hasMessageContaining("vehicle category and model combination");
    }
}
