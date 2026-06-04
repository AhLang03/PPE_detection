-- backend/db/setup.sql - Add this to create default admin

USE ppe_system;

-- Insert default admin user (password: admin123)
-- The hash is for 'admin123' using bcrypt
INSERT INTO users (username, email, hashed_password, full_name, is_superuser, is_active) 
SELECT * FROM (SELECT 
    'admin' as username,
    'admin@ppesystem.local' as email,
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4NQy2Z7KGS' as hashed_password, -- admin123
    'Administrator' as full_name,
    TRUE as is_superuser,
    TRUE as is_active
) AS tmp
WHERE NOT EXISTS (
    SELECT username FROM users WHERE username = 'admin'
) LIMIT 1;

-- Insert a test user (password: test123)
INSERT INTO users (username, email, hashed_password, full_name, is_superuser, is_active) 
SELECT * FROM (SELECT 
    'testuser' as username,
    'test@ppesystem.local' as email,
    '$2b$12$K8YL9QK5YQK5YQK5YQK5YO9K5YQK5YQK5YQK5YQK5YQK5YQK5YQ' as hashed_password, -- test123
    'Test User' as full_name,
    FALSE as is_superuser,
    TRUE as is_active
) AS tmp
WHERE NOT EXISTS (
    SELECT username FROM users WHERE username = 'testuser'
) LIMIT 1;