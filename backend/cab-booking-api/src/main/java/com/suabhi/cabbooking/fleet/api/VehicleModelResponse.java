package com.suabhi.cabbooking.fleet.api;

import com.suabhi.cabbooking.fleet.domain.VehicleModel;
import java.util.UUID;

public record VehicleModelResponse(UUID id, UUID categoryId, String modelCode, String manufacturer, String modelName,
        String fuelType, int minPassengers, int maxPassengers, int luggagePieces,
        String luggageDescription, boolean hybrid) {
    public static VehicleModelResponse from(VehicleModel model) {
        return new VehicleModelResponse(model.getId(), model.getCategoryId(), model.getModelCode(),
                model.getManufacturer(), model.getModelName(), model.getFuelType(),
                model.getMinPassengers(), model.getMaxPassengers(), model.getLuggagePieces(),
                model.getLuggageDescription(), model.isHybrid());
    }
}
