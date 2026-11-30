package com.suabhi.cabbooking.fleet.service;

import com.suabhi.cabbooking.common.exception.ResourceNotFoundException;
import com.suabhi.cabbooking.fleet.api.FleetAdministrationController.CreateVehicleRequest;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class FleetAdministrationService {
    private static final String VEHICLE_SELECT = """
            SELECT v.id, v.vehicle_number, v.category_id, c.code AS category_code,
                   v.model_id, m.model_code, m.manufacturer, m.model_name,
                   v.passenger_capacity, v.luggage_capacity, v.manufacture_year,
                   v.colour, v.operational_city, v.status, v.created_at
            FROM vehicles v
            JOIN vehicle_categories c ON c.id = v.category_id
            JOIN vehicle_models m ON m.id = v.model_id
            """;

    private final JdbcTemplate jdbcTemplate;

    public FleetAdministrationService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public List<VehicleAdministrationResponse> findAll() {
        return jdbcTemplate.query(VEHICLE_SELECT + """
                ORDER BY v.created_at DESC, v.vehicle_number ASC
                """, this::mapVehicle);
    }

    @Transactional(readOnly = true)
    public VehicleAdministrationResponse findOne(UUID vehicleId) {
        return findById(vehicleId);
    }

    public VehicleAdministrationResponse createVehicle(UUID actorId, CreateVehicleRequest request) {
        requireActor(actorId);
        String number = request.vehicleNumber().strip().toUpperCase(Locale.ROOT);
        String city = request.operationalCity().strip().toUpperCase(Locale.ROOT);
        String colour = request.colour() == null || request.colour().isBlank()
                ? null : request.colour().strip();

        ModelCapacity model = jdbcTemplate.query("""
                SELECT c.active AS category_active,
                       c.min_passengers AS category_min_passengers,
                       c.max_passengers AS category_max_passengers,
                       c.luggage_pieces AS category_luggage_pieces,
                       m.active AS model_active,
                       m.min_passengers AS model_min_passengers,
                       m.max_passengers AS model_max_passengers,
                       m.luggage_pieces AS model_luggage_pieces
                FROM vehicle_categories c
                JOIN vehicle_models m ON m.category_id = c.id
                WHERE c.id = ? AND m.id = ?
                """, rs -> rs.next() ? new ModelCapacity(
                rs.getBoolean("category_active"),
                rs.getInt("category_min_passengers"),
                rs.getInt("category_max_passengers"),
                rs.getInt("category_luggage_pieces"),
                rs.getBoolean("model_active"),
                rs.getInt("model_min_passengers"),
                rs.getInt("model_max_passengers"),
                rs.getInt("model_luggage_pieces")) : null,
                request.categoryId(), request.modelId());

        if (model == null) {
            throw new ResourceNotFoundException("The requested vehicle category and model combination was not found.");
        }
        if (!model.categoryActive() || !model.modelActive()) {
            throw conflict("Only active vehicle categories and models can be registered.");
        }
        if (request.passengerCapacity() < model.categoryMinPassengers()
                || request.passengerCapacity() > model.categoryMaxPassengers()
                || request.passengerCapacity() < model.modelMinPassengers()
                || request.passengerCapacity() > model.modelMaxPassengers()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Passenger capacity must be within the selected category and model limits.");
        }
        if (request.luggageCapacity() > model.categoryLuggagePieces()
                || request.luggageCapacity() > model.modelLuggagePieces()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Luggage capacity exceeds the selected category or model limit.");
        }

        UUID vehicleId = UUID.randomUUID();
        try {
            jdbcTemplate.update("""
                    INSERT INTO vehicles
                    (id, vehicle_number, category_id, model_id, passenger_capacity,
                     luggage_capacity, manufacture_year, colour, operational_city,
                     status, created_at, updated_at, created_by, updated_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'INACTIVE', now(), now(), ?, ?)
                    """, vehicleId, number, request.categoryId(), request.modelId(),
                    request.passengerCapacity(), request.luggageCapacity(),
                    request.manufactureYear(), colour, city,
                    actorId.toString(), actorId.toString());

            jdbcTemplate.update("""
                    INSERT INTO audit_logs
                    (id, actor_user_id, action, aggregate_type, aggregate_id, after_state, occurred_at)
                    VALUES (?, ?, 'FLEET_VEHICLE_CREATED', 'FLEET_VEHICLE', ?,
                            jsonb_build_object(
                                'vehicleNumber', ?, 'categoryId', ?, 'modelId', ?,
                                'operationalCity', ?, 'status', 'INACTIVE'
                            ), now())
                    """, UUID.randomUUID(), actorId, vehicleId.toString(),
                    number, request.categoryId().toString(), request.modelId().toString(), city);
        } catch (DataIntegrityViolationException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "A vehicle with this registration number already exists or the vehicle data violates a database constraint.",
                    exception);
        }

        return findById(vehicleId);
    }

    public VehicleAdministrationResponse changeStatus(UUID actorId, UUID vehicleId, String statusInput) {
        requireActor(actorId);
        String target = statusInput.strip().toUpperCase(Locale.ROOT);
        VehicleAdministrationResponse current = findForUpdate(vehicleId);
        if (current.status().equals(target)) {
            return current;
        }
        if ("RETIRED".equals(current.status())) {
            throw conflict("A retired vehicle cannot be reactivated or changed.");
        }
        if ("RESERVED".equals(current.status()) || "ON_TRIP".equals(current.status())) {
            throw conflict("Vehicle status is controlled by booking operations while reserved or on trip.");
        }
        if ("AVAILABLE".equals(target) && !"INACTIVE".equals(current.status())
                && !"MAINTENANCE".equals(current.status())) {
            throw conflict("Only inactive or maintenance vehicles can be made available.");
        }

        Boolean hasFutureAllocation = jdbcTemplate.queryForObject("""
                SELECT EXISTS (
                    SELECT 1
                    FROM booking_vehicle_allocations
                    WHERE vehicle_id = ?
                      AND allocation_status = 'ACTIVE'
                      AND reserved_until_at > now()
                )
                """, Boolean.class, vehicleId);
        if (Boolean.TRUE.equals(hasFutureAllocation)) {
            throw conflict("A vehicle with an active future reservation cannot change operational status.");
        }

        jdbcTemplate.update("""
                UPDATE vehicles
                SET status = ?, updated_at = now(), updated_by = ?
                WHERE id = ?
                """, target, actorId.toString(), vehicleId);

        jdbcTemplate.update("""
                INSERT INTO audit_logs
                (id, actor_user_id, action, aggregate_type, aggregate_id,
                 before_state, after_state, occurred_at)
                VALUES (?, ?, 'FLEET_VEHICLE_STATUS_CHANGED', 'FLEET_VEHICLE', ?,
                        jsonb_build_object('status', ?),
                        jsonb_build_object('status', ?), now())
                """, UUID.randomUUID(), actorId, vehicleId.toString(), current.status(), target);

        return findById(vehicleId);
    }

    private VehicleAdministrationResponse findById(UUID vehicleId) {
        List<VehicleAdministrationResponse> rows = jdbcTemplate.query(
                VEHICLE_SELECT + " WHERE v.id = ?", this::mapVehicle, vehicleId);
        return rows.stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Fleet vehicle was not found."));
    }

    private VehicleAdministrationResponse findForUpdate(UUID vehicleId) {
        List<VehicleAdministrationResponse> rows = jdbcTemplate.query(
                VEHICLE_SELECT + " WHERE v.id = ? FOR UPDATE OF v",
                this::mapVehicle, vehicleId);
        return rows.stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Fleet vehicle was not found."));
    }

    private VehicleAdministrationResponse mapVehicle(java.sql.ResultSet rs, int rowNum)
            throws java.sql.SQLException {
        Timestamp createdAt = rs.getTimestamp("created_at");
        int manufactureYear = rs.getInt("manufacture_year");
        Integer year = rs.wasNull() ? null : manufactureYear;
        return new VehicleAdministrationResponse(
                rs.getObject("id", UUID.class),
                rs.getString("vehicle_number"),
                rs.getObject("category_id", UUID.class),
                rs.getString("category_code"),
                rs.getObject("model_id", UUID.class),
                rs.getString("model_code"),
                rs.getString("manufacturer"),
                rs.getString("model_name"),
                rs.getInt("passenger_capacity"),
                rs.getInt("luggage_capacity"),
                year,
                rs.getString("colour"),
                rs.getString("operational_city"),
                rs.getString("status"),
                createdAt == null ? null : createdAt.toInstant());
    }

    private static void requireActor(UUID actorId) {
        if (actorId == null) {
            throw new IllegalArgumentException("An authenticated operations user is required.");
        }
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    private record ModelCapacity(
            boolean categoryActive,
            int categoryMinPassengers,
            int categoryMaxPassengers,
            int categoryLuggagePieces,
            boolean modelActive,
            int modelMinPassengers,
            int modelMaxPassengers,
            int modelLuggagePieces) {
    }

    public record VehicleAdministrationResponse(
            UUID vehicleId,
            String vehicleNumber,
            UUID categoryId,
            String categoryCode,
            UUID modelId,
            String modelCode,
            String manufacturer,
            String modelName,
            int passengerCapacity,
            int luggageCapacity,
            Integer manufactureYear,
            String colour,
            String operationalCity,
            String status,
            Instant createdAt) {
    }
}
