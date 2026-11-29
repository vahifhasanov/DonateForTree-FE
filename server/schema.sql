CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(128) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  -- Lowercasing a 254-character address can expand some Unicode characters.
  email VARCHAR(508) NOT NULL,
  password_hash VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  salt VARCHAR(255) NULL,
  CONSTRAINT uq_users_email UNIQUE (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS regions (
  id VARCHAR(32) PRIMARY KEY
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

INSERT INTO regions (id) VALUES ('zakarpattia'), ('lviv'), ('kyiv'), ('ivano-frankivsk')
ON DUPLICATE KEY UPDATE id = regions.id;

CREATE TABLE IF NOT EXISTS trees (
  id VARCHAR(128) PRIMARY KEY,
  sequence_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id VARCHAR(128) NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL,
  species VARCHAR(32) NOT NULL,
  region VARCHAR(32) NOT NULL,
  location VARCHAR(255) NOT NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  total INT UNSIGNED NOT NULL,
  planted_at DATE NOT NULL,
  request_key VARCHAR(100) NULL,
  CONSTRAINT uq_trees_sequence UNIQUE (sequence_id),
  CONSTRAINT uq_trees_user_request UNIQUE (user_id, request_key),
  CONSTRAINT fk_trees_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_trees_region FOREIGN KEY (region) REFERENCES regions (id),
  CONSTRAINT chk_trees_quantity CHECK (quantity BETWEEN 1 AND 100),
  CONSTRAINT chk_trees_species CHECK (species IN ('Oak', 'Maple', 'Pine', 'Other')),
  CONSTRAINT chk_trees_latitude CHECK (latitude BETWEEN -90 AND 90),
  CONSTRAINT chk_trees_longitude CHECK (longitude BETWEEN -180 AND 180),
  KEY ix_trees_user_sequence (user_id, sequence_id),
  KEY ix_trees_region (region)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS json_imports (
  source_sha256 BINARY(32) PRIMARY KEY,
  imported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
