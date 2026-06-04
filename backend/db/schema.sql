-- ==================== PPE MONITORING SYSTEM DATABASE (UPDATED) ====================
CREATE DATABASE IF NOT EXISTS ppe_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ppe_db;

-- ==================== USERS TABLE ====================
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    hashed_password VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    is_active BOOLEAN DEFAULT TRUE,
    is_superuser BOOLEAN DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_username (username)
) ENGINE=InnoDB;

-- ==================== STATIONS TABLE (with JSON requirements) ====================
CREATE TABLE IF NOT EXISTS stations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(50) NOT NULL UNIQUE,
    location VARCHAR(255),
    description TEXT,
    requirements JSON NOT NULL COMMENT 'List of required PPE class names',
    is_active BOOLEAN DEFAULT TRUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_code (code)
) ENGINE=InnoDB;

-- ==================== INSPECTIONS TABLE (formerly detections) ====================
CREATE TABLE IF NOT EXISTS inspections (
    id INT AUTO_INCREMENT PRIMARY KEY,
    station_id INT NOT NULL,
    inspector_id INT NULL,
    source VARCHAR(50) DEFAULT 'camera',
    detected_items JSON NOT NULL,
    missing_items JSON NOT NULL,
    people_count INT DEFAULT 0,
    is_compliant BOOLEAN DEFAULT FALSE,
    image_path VARCHAR(255),
    video_path VARCHAR(255),
    screenshot_path VARCHAR(255),
    confidence FLOAT,
    processing_time FLOAT,
    alert_sent BOOLEAN DEFAULT FALSE,
    alert_time DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_inspection_station FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE,
    CONSTRAINT fk_inspection_inspector FOREIGN KEY (inspector_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_station (station_id),
    INDEX idx_compliant (is_compliant),
    INDEX idx_created (created_at)
) ENGINE=InnoDB;

-- -- ==================== ALERTS TABLE ====================
-- CREATE TABLE IF NOT EXISTS alerts (
--     id INT AUTO_INCREMENT PRIMARY KEY,
--     inspection_id INT NOT NULL,
--     station_id INT NOT NULL,
--     message TEXT,
--     missing_items JSON NOT NULL,
--     screenshot_path VARCHAR(255),
--     telegram_message_id VARCHAR(100),
--     is_sent BOOLEAN DEFAULT FALSE,
--     created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
--     sent_at DATETIME,
--     CONSTRAINT fk_alert_inspection FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE,
--     CONSTRAINT fk_alert_station FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE,
--     INDEX idx_inspection (inspection_id)
-- ) ENGINE=InnoDB;

-- -- ==================== DAILY SUMMARY ====================
-- CREATE TABLE IF NOT EXISTS daily_summary (
--     id INT AUTO_INCREMENT PRIMARY KEY,
--     summary_date DATE NOT NULL UNIQUE,
--     total_inspections INT DEFAULT 0,
--     total_violations INT DEFAULT 0,
--     total_compliant INT DEFAULT 0,
--     compliance_rate DECIMAL(5,2) DEFAULT 0,
--     people_detected INT DEFAULT 0,
--     alerts_sent INT DEFAULT 0,
--     summary_data JSON NOT NULL,
--     created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
--     updated_at DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
--     INDEX idx_date (summary_date)
-- ) ENGINE=InnoDB;

-- -- ==================== SYSTEM LOGS ====================
-- CREATE TABLE IF NOT EXISTS system_logs (
--     id INT AUTO_INCREMENT PRIMARY KEY,
--     log_level ENUM('DEBUG','INFO','WARNING','ERROR','CRITICAL') DEFAULT 'INFO',
--     module VARCHAR(100),
--     message TEXT,
--     details JSON,
--     ip_address VARCHAR(45),
--     user_id INT NULL,
--     created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
--     INDEX idx_level (log_level),
--     CONSTRAINT fk_log_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
-- ) ENGINE=InnoDB;

-- -- ==================== USER SESSIONS ====================
-- CREATE TABLE IF NOT EXISTS user_sessions (
--     id INT AUTO_INCREMENT PRIMARY KEY,
--     user_id INT NOT NULL,
--     session_token VARCHAR(255) NOT NULL UNIQUE,
--     ip_address VARCHAR(45),
--     user_agent TEXT,
--     expires_at DATETIME NOT NULL,
--     created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
--     INDEX idx_token (session_token),
--     CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
-- ) ENGINE=InnoDB;

-- ==================== INITIAL DATA ====================

-- Admin user (password: admin123)
INSERT INTO users (username, hashed_password, full_name, is_superuser) VALUES
('admin', '$2b$12$mWkpDxpDcG0tPoPFbQAYc.GOOK1/EoQZj/F6QShseMKEIi/DjR6.m', 'Administrator', TRUE)
ON DUPLICATE KEY UPDATE username = username;

-- Test user (password: test123) – placeholder hash
INSERT INTO users (username, hashed_password, full_name) VALUES
('testuser', '$2b$12$UwOtkwYuqC7xpWA93dr5SePew1qsY0utLUy50TerQEIaOo5zJnqga', 'Test User')
ON DUPLICATE KEY UPDATE username = username;

-- ==================== STATIONS (with correct PPE requirements) ====================
-- No 'person' in the requirements! Person is handled separately by the logic.
INSERT INTO stations (name, code, location, description, requirements) VALUES
(
    'Site Entrance',
    'ENT',
    'Main Building Entrance',
    'Base PPE: safety_helmet, good_strap, safety_boots. If motorcycle_helmets is worn, only safety_boots required.',
    '["safety_helmet", "good_strap", "safety_boots"]'
)
ON DUPLICATE KEY UPDATE requirements = VALUES(requirements);

INSERT INTO stations (name, code, location, description, requirements) VALUES
(
    'Cleaning Station',
    'CLN',
    'Building B - Level 2',
    'Chemical handling area. Respiratory protection mandatory.',
    '["safety_helmet", "good_strap", "safety_boots", "face_mask"]'
)
ON DUPLICATE KEY UPDATE requirements = VALUES(requirements);

INSERT INTO stations (name, code, location, description, requirements) VALUES
(
    'Cutting Station',
    'CUT',
    'Building A - Level 1',
    'Metal fabrication and welding. Full protective gear required.',
    '["denim_jacket", "safety_helmet", "good_strap", "safety_boots", "safety_gloves", "weld_helmet"]'
)
ON DUPLICATE KEY UPDATE requirements = VALUES(requirements);

INSERT INTO stations (name, code, location, description, requirements) VALUES
(
    'Working at Height',
    'HGT',
    'Building A - Level 3',
    'Elevated work platforms. Fall arrest mandatory.',
    '["safety_helmet", "good_strap", "safety_boots", "safety_belt"]'
)
ON DUPLICATE KEY UPDATE requirements = VALUES(requirements);

-- ==================== VERIFICATION ====================
SELECT '✅ Schema updated successfully!' AS message;
SELECT 'Stations with requirements:' AS info;
SELECT name, code, requirements FROM stations;