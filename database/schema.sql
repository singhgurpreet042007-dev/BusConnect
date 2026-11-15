-- ============================================================================
-- BusConnect – Private Bus Information & Tracking System
-- Complete MySQL 8.0 Relational Database Schema
--
-- Documentation References:
-- - docs/database-design.md
-- - docs/entity-relationship-diagram.md
--
-- Engine: InnoDB
-- Character Set: utf8mb4
-- Collation: utf8mb4_0900_ai_ci
-- Target Version: MySQL 8.0.16+ (Required for enforced CHECK constraints)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `busconnect`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_0900_ai_ci;

USE `busconnect`;

-- Disable foreign key checks during clean teardown (if re-running script)
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `favourites`;
DROP TABLE IF EXISTS `notification_recipients`;
DROP TABLE IF EXISTS `notifications`;
DROP TABLE IF EXISTS `passenger_reports`;
DROP TABLE IF EXISTS `gps_locations`;
DROP TABLE IF EXISTS `trip_staff_assignments`;
DROP TABLE IF EXISTS `trips`;
DROP TABLE IF EXISTS `schedules`;
DROP TABLE IF EXISTS `route_stops`;
DROP TABLE IF EXISTS `bus_stops`;
DROP TABLE IF EXISTS `routes`;
DROP TABLE IF EXISTS `buses`;
DROP TABLE IF EXISTS `users`;
DROP TABLE IF EXISTS `operators`;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- 1. OPERATORS
-- Independent parent entity representing transport operating companies.
-- ============================================================================
CREATE TABLE `operators` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(150) NOT NULL,
  `contact_email` VARCHAR(100) NOT NULL,
  `contact_phone` VARCHAR(20) NOT NULL,
  `registration_number` VARCHAR(50) NOT NULL,
  `operator_code` VARCHAR(30) NOT NULL,
  `address` TEXT NULL DEFAULT NULL,
  `status` ENUM('pending', 'approved', 'rejected', 'suspended') NOT NULL DEFAULT 'pending',
  `approved_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_operators_email` (`contact_email`),
  UNIQUE KEY `uq_operators_registration` (`registration_number`),
  UNIQUE KEY `uq_operators_code` (`operator_code`),
  INDEX `idx_operators_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 2. USERS
-- Accounts for passengers, staff (drivers/conductors), and system administrators.
-- ============================================================================
CREATE TABLE `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `operator_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(20) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('passenger', 'staff', 'admin') NOT NULL DEFAULT 'passenger',
  `staff_title` ENUM('driver', 'conductor') NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_id_operator` (`id`, `operator_id`),
  INDEX `idx_users_operator_role` (`operator_id`, `role`),
  INDEX `idx_users_phone` (`phone`),
  CONSTRAINT `fk_users_operator`
    FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `chk_user_role_attributes`
    CHECK (
      ((`role` = 'staff') AND (`operator_id` IS NOT NULL) AND (`staff_title` IS NOT NULL) AND (`staff_title` IN ('driver', 'conductor')))
      OR
      ((`role` IN ('passenger', 'admin')) AND (`operator_id` IS NULL) AND (`staff_title` IS NULL))
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 3. BUSES
-- Physical bus vehicle inventory registered to operators.
-- ============================================================================
CREATE TABLE `buses` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `operator_id` BIGINT UNSIGNED NOT NULL,
  `registration_number` VARCHAR(30) NOT NULL,
  `bus_type` VARCHAR(50) NOT NULL,
  `manufacturer` VARCHAR(50) NULL DEFAULT NULL,
  `model` VARCHAR(50) NULL DEFAULT NULL,
  `total_seats` INT UNSIGNED NOT NULL,
  `manufacturing_year` YEAR NULL DEFAULT NULL,
  `chassis_number` VARCHAR(50) NULL DEFAULT NULL,
  `fitness_expiry` DATE NULL DEFAULT NULL,
  `insurance_expiry` DATE NULL DEFAULT NULL,
  `permit_expiry` DATE NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_buses_registration` (`registration_number`),
  UNIQUE KEY `uq_buses_chassis` (`chassis_number`),
  UNIQUE KEY `uq_buses_id_operator` (`id`, `operator_id`),
  INDEX `idx_buses_operator` (`operator_id`),
  INDEX `idx_buses_type_active` (`bus_type`, `is_active`),
  CONSTRAINT `fk_buses_operator`
    FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 4. ROUTES
-- Origin-to-destination transit corridors maintained by operators.
-- ============================================================================
CREATE TABLE `routes` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `operator_id` BIGINT UNSIGNED NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `code` VARCHAR(30) NULL DEFAULT NULL,
  `origin_city` VARCHAR(100) NOT NULL,
  `destination_city` VARCHAR(100) NOT NULL,
  `total_distance_km` DECIMAL(6, 2) NULL DEFAULT NULL,
  `estimated_duration_minutes` INT UNSIGNED NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_routes_id_operator` (`id`, `operator_id`),
  INDEX `idx_routes_operator` (`operator_id`),
  INDEX `idx_routes_cities` (`origin_city`, `destination_city`),
  INDEX `idx_routes_active` (`is_active`),
  CONSTRAINT `fk_routes_operator`
    FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_route_distance`
    CHECK (`total_distance_km` IS NULL OR `total_distance_km` >= 0.00)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 5. BUS_STOPS
-- Shared geographic boarding and alighting locations.
-- ============================================================================
CREATE TABLE `bus_stops` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(150) NOT NULL,
  `city` VARCHAR(100) NOT NULL,
  `landmark` VARCHAR(150) NULL DEFAULT NULL,
  `latitude` DECIMAL(10, 8) NOT NULL,
  `longitude` DECIMAL(11, 8) NOT NULL,
  `location` POINT SRID 4326 NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_bus_stops_city` (`city`),
  INDEX `idx_bus_stops_name` (`name`),
  INDEX `idx_bus_stops_coords` (`latitude`, `longitude`),
  CONSTRAINT `chk_stop_latitude`
    CHECK (`latitude` BETWEEN -90.00000000 AND 90.00000000),
  CONSTRAINT `chk_stop_longitude`
    CHECK (`longitude` BETWEEN -180.00000000 AND 180.00000000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 6. ROUTE_STOPS (Junction)
-- Ordered sequence of bus stops belonging to a route.
-- ============================================================================
CREATE TABLE `route_stops` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `route_id` BIGINT UNSIGNED NOT NULL,
  `stop_id` BIGINT UNSIGNED NOT NULL,
  `stop_order` INT UNSIGNED NOT NULL,
  `distance_from_origin_km` DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  `estimated_minutes_from_origin` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_route_stops_order` (`route_id`, `stop_order`),
  UNIQUE KEY `uq_route_stops_presence` (`route_id`, `stop_id`),
  INDEX `idx_route_stops_stop` (`stop_id`),
  CONSTRAINT `fk_route_stops_route`
    FOREIGN KEY (`route_id`) REFERENCES `routes` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_route_stops_stop`
    FOREIGN KEY (`stop_id`) REFERENCES `bus_stops` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 7. SCHEDULES
-- Recurring timetable templates linking an operator's bus, route, and hours.
-- ============================================================================
CREATE TABLE `schedules` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `operator_id` BIGINT UNSIGNED NOT NULL,
  `route_id` BIGINT UNSIGNED NOT NULL,
  `bus_id` BIGINT UNSIGNED NOT NULL,
  `departure_time` TIME NOT NULL,
  `expected_arrival_time` TIME NOT NULL,
  `operating_days` SET('mon','tue','wed','thu','fri','sat','sun') NOT NULL,
  `valid_from` DATE NOT NULL,
  `valid_until` DATE NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_schedules_id_operator` (`id`, `operator_id`),
  INDEX `idx_schedules_operator` (`operator_id`),
  INDEX `idx_schedules_route` (`route_id`),
  INDEX `idx_schedules_bus` (`bus_id`),
  INDEX `idx_schedules_departure` (`departure_time`),
  CONSTRAINT `fk_schedules_operator`
    FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_schedules_route_operator`
    FOREIGN KEY (`route_id`, `operator_id`) REFERENCES `routes` (`id`, `operator_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_schedules_bus_operator`
    FOREIGN KEY (`bus_id`, `operator_id`) REFERENCES `buses` (`id`, `operator_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 8. TRIPS
-- Concrete execution of a journey on a specific calendar date.
-- ============================================================================
CREATE TABLE `trips` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `schedule_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `operator_id` BIGINT UNSIGNED NOT NULL,
  `route_id` BIGINT UNSIGNED NOT NULL,
  `bus_id` BIGINT UNSIGNED NOT NULL,
  `trip_date` DATE NOT NULL,
  `status` ENUM('scheduled', 'in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'scheduled',
  `scheduled_departure` DATETIME NOT NULL,
  `actual_departure` DATETIME NULL DEFAULT NULL,
  `scheduled_arrival` DATETIME NOT NULL,
  `actual_arrival` DATETIME NULL DEFAULT NULL,
  `current_stop_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `delay_minutes` INT NOT NULL DEFAULT 0,
  `cancellation_reason` VARCHAR(255) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_trips_schedule_date` (`schedule_id`, `trip_date`),
  UNIQUE KEY `uq_trips_id_operator` (`id`, `operator_id`),
  INDEX `idx_trips_status_date` (`status`, `trip_date`),
  INDEX `idx_trips_route_status` (`route_id`, `status`),
  INDEX `idx_trips_bus_date` (`bus_id`, `trip_date`),
  INDEX `idx_trips_operator` (`operator_id`),
  CONSTRAINT `fk_trips_operator`
    FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_trips_route_operator`
    FOREIGN KEY (`route_id`, `operator_id`) REFERENCES `routes` (`id`, `operator_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_trips_bus_operator`
    FOREIGN KEY (`bus_id`, `operator_id`) REFERENCES `buses` (`id`, `operator_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_trips_schedule_operator`
    FOREIGN KEY (`schedule_id`, `operator_id`) REFERENCES `schedules` (`id`, `operator_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_trips_stop`
    FOREIGN KEY (`current_stop_id`) REFERENCES `bus_stops` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 9. TRIP_STAFF_ASSIGNMENTS (Junction)
-- Multiple staff accounts (drivers, conductors) assigned to a trip.
-- ============================================================================
CREATE TABLE `trip_staff_assignments` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `trip_id` BIGINT UNSIGNED NOT NULL,
  `staff_user_id` BIGINT UNSIGNED NOT NULL,
  `operator_id` BIGINT UNSIGNED NOT NULL,
  `assigned_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_trip_staff` (`trip_id`, `staff_user_id`),
  INDEX `idx_tsa_staff` (`staff_user_id`),
  INDEX `idx_tsa_trip` (`trip_id`),
  INDEX `idx_tsa_operator` (`operator_id`),
  CONSTRAINT `fk_tsa_trip_operator`
    FOREIGN KEY (`trip_id`, `operator_id`) REFERENCES `trips` (`id`, `operator_id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_tsa_staff_operator`
    FOREIGN KEY (`staff_user_id`, `operator_id`) REFERENCES `users` (`id`, `operator_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 10. GPS_LOCATIONS
-- High-frequency telemetry stream recorded from staff devices during an active trip.
-- ============================================================================
CREATE TABLE `gps_locations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `trip_id` BIGINT UNSIGNED NOT NULL,
  `latitude` DECIMAL(10, 8) NOT NULL,
  `longitude` DECIMAL(11, 8) NOT NULL,
  `location` POINT SRID 4326 NULL DEFAULT NULL,
  `speed_kmh` DECIMAL(5, 2) NULL DEFAULT NULL,
  `heading_degrees` DECIMAL(5, 2) NULL DEFAULT NULL,
  `accuracy_meters` DECIMAL(6, 2) NULL DEFAULT NULL,
  `recorded_at` DATETIME(6) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_gps_trip_recorded` (`trip_id`, `recorded_at` DESC),
  INDEX `idx_gps_recorded` (`recorded_at`),
  CONSTRAINT `fk_gps_trip`
    FOREIGN KEY (`trip_id`) REFERENCES `trips` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_gps_speed`
    CHECK (`speed_kmh` IS NULL OR `speed_kmh` >= 0.00),
  CONSTRAINT `chk_gps_latitude`
    CHECK (`latitude` BETWEEN -90.00000000 AND 90.00000000),
  CONSTRAINT `chk_gps_longitude`
    CHECK (`longitude` BETWEEN -180.00000000 AND 180.00000000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 11. PASSENGER_REPORTS
-- Incidents, delays, maintenance, or behavior complaints filed by passengers.
-- ============================================================================
CREATE TABLE `passenger_reports` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `passenger_id` BIGINT UNSIGNED NOT NULL,
  `trip_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `bus_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `route_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `report_type` ENUM('delay', 'breakdown', 'reckless_driving', 'cleanliness', 'route_deviation', 'staff_behavior', 'other') NOT NULL,
  `title` VARCHAR(150) NOT NULL,
  `description` TEXT NOT NULL,
  `status` ENUM('submitted', 'under_review', 'resolved', 'dismissed') NOT NULL DEFAULT 'submitted',
  `admin_notes` TEXT NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_reports_passenger` (`passenger_id`),
  INDEX `idx_reports_trip` (`trip_id`),
  INDEX `idx_reports_bus` (`bus_id`),
  INDEX `idx_reports_status` (`status`),
  CONSTRAINT `fk_reports_passenger`
    FOREIGN KEY (`passenger_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_reports_trip`
    FOREIGN KEY (`trip_id`) REFERENCES `trips` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_reports_bus`
    FOREIGN KEY (`bus_id`) REFERENCES `buses` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_reports_route`
    FOREIGN KEY (`route_id`) REFERENCES `routes` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 12. NOTIFICATIONS (Event Content)
-- Operational trip notifications and operator announcements.
-- ============================================================================
CREATE TABLE `notifications` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `trip_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `operator_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `type` ENUM('delay', 'cancellation', 'departure', 'arrival', 'announcement', 'general') NOT NULL DEFAULT 'general',
  `title` VARCHAR(150) NOT NULL,
  `message` TEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_notifications_trip` (`trip_id`),
  INDEX `idx_notifications_operator` (`operator_id`),
  INDEX `idx_notifications_created` (`created_at`),
  CONSTRAINT `fk_notifications_trip`
    FOREIGN KEY (`trip_id`) REFERENCES `trips` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_notifications_operator`
    FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 13. NOTIFICATION_RECIPIENTS (Delivery & Read State)
-- Decoupled table tracking per-user delivery and read receipts.
-- ============================================================================
CREATE TABLE `notification_recipients` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `notification_id` BIGINT UNSIGNED NOT NULL,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `read_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notif_recipient` (`notification_id`, `user_id`),
  INDEX `idx_recipients_user_read` (`user_id`, `is_read`),
  INDEX `idx_recipients_notification` (`notification_id`),
  CONSTRAINT `fk_notif_recipients_notification`
    FOREIGN KEY (`notification_id`) REFERENCES `notifications` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_notif_recipients_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================================
-- 14. FAVOURITES
-- Bookmarks saved by passengers for buses and routes.
-- ============================================================================
CREATE TABLE `favourites` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `target_type` ENUM('bus', 'route') NOT NULL,
  `bus_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `route_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_fav_user_bus` (`user_id`, `bus_id`),
  UNIQUE KEY `uq_fav_user_route` (`user_id`, `route_id`),
  INDEX `idx_fav_user` (`user_id`),
  CONSTRAINT `fk_fav_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_fav_bus`
    FOREIGN KEY (`bus_id`) REFERENCES `buses` (`id`)
    ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT `fk_fav_route`
    FOREIGN KEY (`route_id`) REFERENCES `routes` (`id`)
    ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT `chk_fav_target_match`
    CHECK (
      ((`target_type` = 'bus') AND (`bus_id` IS NOT NULL) AND (`route_id` IS NULL))
      OR
      ((`target_type` = 'route') AND (`route_id` IS NOT NULL) AND (`bus_id` IS NULL))
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
