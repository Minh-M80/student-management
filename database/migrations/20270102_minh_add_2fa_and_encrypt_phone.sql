-- Step 4 security: encrypted phone storage and opt-in TOTP per user.
-- Existing accounts remain with two_factor_enabled = 0.
ALTER TABLE users
  MODIFY COLUMN phone VARCHAR(512) NULL,
  ADD COLUMN two_factor_enabled TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN two_factor_secret_encrypted VARCHAR(512) NULL;
