package com.suabhi.cabbooking.booking.service;

import com.suabhi.cabbooking.booking.api.DriverAdministrationController.CreateDriverRequest;
import com.suabhi.cabbooking.common.exception.ResourceNotFoundException;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.beans.factory.annotation.Autowired;

@Service
@Transactional
public class DriverAdministrationService {
    private static final ZoneId OPERATING_ZONE = ZoneId.of("Asia/Kolkata");
    private static final String PROFILE_SELECT = """
            SELECT dp.id AS driver_profile_id, dp.user_id, u.email, u.full_name,
                   dp.driver_code, dp.license_number, dp.license_expiry,
                   dp.operating_city, dp.verification_status, dp.availability_status,
                   u.account_status, u.email_verified, dp.created_at
            FROM driver_profiles dp
            JOIN app_users u ON u.id = dp.user_id
            """;

    private final JdbcTemplate jdbcTemplate;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    @Autowired
    public DriverAdministrationService(JdbcTemplate jdbcTemplate, PasswordEncoder passwordEncoder) {
        this(jdbcTemplate, passwordEncoder, Clock.systemUTC());
    }

    DriverAdministrationService(JdbcTemplate jdbcTemplate, PasswordEncoder passwordEncoder, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<DriverProfileResponse> findAll() {
        return jdbcTemplate.query(PROFILE_SELECT + """
                ORDER BY dp.created_at DESC, dp.driver_code ASC
                """, this::mapDriver);
    }

    @Transactional(readOnly = true)
    public DriverProfileResponse findOne(UUID driverProfileId) {
        return findById(driverProfileId);
    }

    public DriverProfileResponse createDriver(UUID actorId, CreateDriverRequest request) {
        requireActor(actorId);
        String email = request.email().strip().toLowerCase(Locale.ROOT);
        String fullName = request.fullName().strip();
        String phone = blankToNull(request.phoneE164());
        String licenseNumber = request.licenseNumber().strip().toUpperCase(Locale.ROOT);
        String operatingCity = request.operatingCity().strip().toUpperCase(Locale.ROOT);

        if (request.initialPassword().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Initial password must not exceed 72 UTF-8 bytes.");
        }
        if (request.licenseExpiry().isBefore(LocalDate.now(clock.withZone(OPERATING_ZONE)))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Driver licence expiry must be today or a future date.");
        }
        if (Boolean.TRUE.equals(jdbcTemplate.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM app_users WHERE lower(email) = ?)",
                Boolean.class, email))) {
            throw conflict("An account with this email already exists.");
        }
        if (phone != null && Boolean.TRUE.equals(jdbcTemplate.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM app_users WHERE phone_e164 = ?)",
                Boolean.class, phone))) {
            throw conflict("This phone number is already registered.");
        }

        UUID userId = UUID.randomUUID();
        UUID profileId = UUID.randomUUID();
        String driverCode = "DRV" + UUID.randomUUID().toString().replace("-", "")
                .substring(0, 12).toUpperCase(Locale.ROOT);
        String actor = actorId.toString();

        try {
            jdbcTemplate.update("""
                    INSERT INTO app_users
                    (id, email, phone_e164, password_hash, full_name, account_status,
                     email_verified, phone_verified, created_at, updated_at, created_by, updated_by)
                    VALUES (?, ?, ?, ?, ?, 'ACTIVE', FALSE, FALSE, now(), now(), ?, ?)
                    """, userId, email, phone, passwordEncoder.encode(request.initialPassword()),
                    fullName, actor, actor);

            int roleRows = jdbcTemplate.update("""
                    INSERT INTO user_roles (user_id, role_id)
                    SELECT ?, id FROM roles WHERE code = 'DRIVER'
                    """, userId);
            if (roleRows != 1) {
                throw new IllegalStateException("The DRIVER role is missing from the database.");
            }

            jdbcTemplate.update("""
                    INSERT INTO driver_profiles
                    (id, user_id, driver_code, license_number, license_expiry,
                     verification_status, availability_status, operating_city,
                     created_at, updated_at, created_by, updated_by)
                    VALUES (?, ?, ?, ?, ?, 'PENDING', 'OFFLINE', ?, now(), now(), ?, ?)
                    """, profileId, userId, driverCode, licenseNumber,
                    request.licenseExpiry(), operatingCity, actor, actor);

            writeAudit(actorId, "DRIVER_CREATED", profileId,
                    "userId", userId.toString(),
                    "email", email,
                    "driverCode", driverCode,
                    "operatingCity", operatingCity,
                    "verificationStatus", "PENDING",
                    "availabilityStatus", "OFFLINE");
        } catch (DataIntegrityViolationException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "A driver account with the supplied email, phone or driver details already exists.",
                    exception);
        }

        return findById(profileId);
    }

    public DriverProfileResponse changeVerification(UUID actorId, UUID driverProfileId, String statusInput) {
        requireActor(actorId);
        String target = statusInput.strip().toUpperCase(Locale.ROOT);
        DriverProfileResponse current = findForUpdate(driverProfileId);
        if (current.verificationStatus().equals(target)) {
            return current;
        }
        if ("ON_TRIP".equals(current.availabilityStatus())) {
            throw conflict("A driver on an active trip cannot have verification status changed.");
        }
        if (hasOpenAssignment(driverProfileId)) {
            throw conflict("A driver with an active or future assignment cannot have verification status changed.");
        }
        if (!"ACTIVE".equals(current.accountStatus()) && !"SUSPENDED".equals(current.accountStatus())) {
            throw conflict("A locked or closed driver account cannot have verification status changed.");
        }
        if (!isAllowedVerificationTransition(current.verificationStatus(), target)) {
            throw conflict("The requested driver verification transition is not allowed.");
        }
        if ("VERIFIED".equals(target)
                && current.licenseExpiry().isBefore(LocalDate.now(clock.withZone(OPERATING_ZONE)))) {
            throw conflict("A driver with an expired licence cannot be verified.");
        }

        jdbcTemplate.update("""
                UPDATE driver_profiles
                SET verification_status = ?,
                    availability_status = CASE WHEN ? = 'VERIFIED'
                                               THEN availability_status ELSE 'OFFLINE' END,
                    updated_at = now(), updated_by = ?
                WHERE id = ?
                """, target, target, actorId.toString(), driverProfileId);

        String accountStatus = "VERIFIED".equals(target) ? "ACTIVE" : "SUSPENDED";
        jdbcTemplate.update("""
                UPDATE app_users
                SET account_status = ?, updated_at = now(), updated_by = ?
                WHERE id = ?
                """, accountStatus, actorId.toString(), current.userId());

        writeAudit(actorId, "DRIVER_VERIFICATION_CHANGED", driverProfileId,
                "beforeVerificationStatus", current.verificationStatus(),
                "afterVerificationStatus", target,
                "beforeAccountStatus", current.accountStatus(),
                "afterAccountStatus", accountStatus);
        return findById(driverProfileId);
    }

    public DriverProfileResponse changeAvailability(UUID actorId, UUID driverProfileId, String statusInput) {
        requireActor(actorId);
        String target = statusInput.strip().toUpperCase(Locale.ROOT);
        DriverProfileResponse current = findForUpdate(driverProfileId);
        if (current.availabilityStatus().equals(target)) {
            return current;
        }
        if ("ON_TRIP".equals(current.availabilityStatus())) {
            throw conflict("Trip lifecycle controls ON_TRIP availability; it cannot be changed administratively.");
        }
        if (hasOpenAssignment(driverProfileId)) {
            throw conflict("A driver with an active or future assignment cannot change availability.");
        }
        if (!"OFFLINE".equals(target)) {
            if (!"VERIFIED".equals(current.verificationStatus())
                    || !"ACTIVE".equals(current.accountStatus())) {
                throw conflict("Only an active, verified driver can be made available or placed on break.");
            }
            if (current.licenseExpiry().isBefore(LocalDate.now(clock.withZone(OPERATING_ZONE)))) {
                throw conflict("A driver with an expired licence cannot be made available.");
            }
        }

        jdbcTemplate.update("""
                UPDATE driver_profiles
                SET availability_status = ?, updated_at = now(), updated_by = ?
                WHERE id = ?
                """, target, actorId.toString(), driverProfileId);

        writeAudit(actorId, "DRIVER_AVAILABILITY_CHANGED", driverProfileId,
                "beforeStatus", current.availabilityStatus(),
                "afterStatus", target);
        return findById(driverProfileId);
    }

    private boolean hasOpenAssignment(UUID driverProfileId) {
        return Boolean.TRUE.equals(jdbcTemplate.queryForObject("""
                SELECT EXISTS (
                    SELECT 1
                    FROM booking_driver_assignments
                    WHERE driver_profile_id = ?
                      AND trip_completed_at IS NULL
                      AND reserved_until_at > now()
                )
                """, Boolean.class, driverProfileId));
    }

    private DriverProfileResponse findById(UUID driverProfileId) {
        List<DriverProfileResponse> rows = jdbcTemplate.query(
                PROFILE_SELECT + " WHERE dp.id = ?", this::mapDriver, driverProfileId);
        return rows.stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Driver profile was not found."));
    }

    private DriverProfileResponse findForUpdate(UUID driverProfileId) {
        List<DriverProfileResponse> rows = jdbcTemplate.query(
                PROFILE_SELECT + " WHERE dp.id = ? FOR UPDATE OF dp, u",
                this::mapDriver, driverProfileId);
        return rows.stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Driver profile was not found."));
    }

    private DriverProfileResponse mapDriver(java.sql.ResultSet rs, int rowNum)
            throws java.sql.SQLException {
        Timestamp createdAt = rs.getTimestamp("created_at");
        return new DriverProfileResponse(
                rs.getObject("driver_profile_id", UUID.class),
                rs.getObject("user_id", UUID.class),
                rs.getString("email"),
                rs.getString("full_name"),
                rs.getString("driver_code"),
                rs.getString("license_number"),
                rs.getDate("license_expiry").toLocalDate(),
                rs.getString("operating_city"),
                rs.getString("verification_status"),
                rs.getString("availability_status"),
                rs.getString("account_status"),
                rs.getBoolean("email_verified"),
                createdAt == null ? null : createdAt.toInstant());
    }

    private void writeAudit(UUID actorId, String action, UUID profileId, String... keyValues) {
        if (keyValues.length % 2 != 0) {
            throw new IllegalArgumentException("Audit state must contain key/value pairs.");
        }
        StringBuilder json = new StringBuilder("jsonb_build_object(");
        for (int i = 0; i < keyValues.length; i += 2) {
            if (i > 0) {
                json.append(", ");
            }
            json.append("'").append(keyValues[i]).append("', ?");
        }
        json.append(")");

        Object[] values = new Object[4 + keyValues.length / 2];
        values[0] = UUID.randomUUID();
        values[1] = actorId;
        values[2] = action;
        values[3] = profileId.toString();
        for (int i = 0; i < keyValues.length / 2; i++) {
            values[i + 4] = keyValues[(i * 2) + 1];
        }
        jdbcTemplate.update("""
                INSERT INTO audit_logs
                (id, actor_user_id, action, aggregate_type, aggregate_id, after_state, occurred_at)
                VALUES (?, ?, ?, 'DRIVER_PROFILE', ?, %s, now())
                """.formatted(json), values);
    }

    private static boolean isAllowedVerificationTransition(String current, String target) {
        return switch (current) {
            case "PENDING" -> "VERIFIED".equals(target) || "REJECTED".equals(target);
            case "VERIFIED" -> "SUSPENDED".equals(target);
            case "SUSPENDED" -> "VERIFIED".equals(target) || "REJECTED".equals(target);
            case "REJECTED" -> false;
            default -> false;
        };
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private static void requireActor(UUID actorId) {
        if (actorId == null) {
            throw new IllegalArgumentException("An authenticated operations user is required.");
        }
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    public record DriverProfileResponse(
            UUID driverProfileId,
            UUID userId,
            String email,
            String fullName,
            String driverCode,
            String licenseNumber,
            LocalDate licenseExpiry,
            String operatingCity,
            String verificationStatus,
            String availabilityStatus,
            String accountStatus,
            boolean emailVerified,
            java.time.Instant createdAt) {
    }
}
