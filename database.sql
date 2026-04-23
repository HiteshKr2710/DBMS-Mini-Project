-- ============================================================
-- Courier Shipment Tracking DB
-- Focus: Multi-Stage State Transitions
-- ============================================================

CREATE DATABASE IF NOT EXISTS courier_db;
USE courier_db;

-- ------------------------------------------------------------
-- 1. Customers Table
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
    customer_id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20),
    address TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- 2. Shipment Status Lookup (Valid States)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shipment_statuses (
    status_code VARCHAR(30) PRIMARY KEY,
    status_name VARCHAR(50) NOT NULL,
    description VARCHAR(200)
);

INSERT INTO shipment_statuses (status_code, status_name, description) VALUES
('PENDING',         'Pending',           'Shipment created, awaiting pickup'),
('PICKED_UP',       'Picked Up',         'Courier has collected the package'),
('IN_TRANSIT',      'In Transit',        'Package is moving through network'),
('AT_HUB',          'At Sorting Hub',    'Package at regional sorting facility'),
('OUT_FOR_DELIVERY','Out for Delivery',  'Package on delivery vehicle'),
('DELIVERED',       'Delivered',         'Successfully delivered to recipient'),
('FAILED_ATTEMPT',  'Failed Attempt',    'Delivery attempted but failed'),
('RETURNED',        'Returned to Sender','Package returned to origin'),
('CANCELLED',       'Cancelled',         'Shipment cancelled');

-- ------------------------------------------------------------
-- 3. Valid State Transitions (State Machine Rules)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS state_transitions (
    transition_id INT AUTO_INCREMENT PRIMARY KEY,
    from_status VARCHAR(30) NOT NULL,
    to_status VARCHAR(30) NOT NULL,
    FOREIGN KEY (from_status) REFERENCES shipment_statuses(status_code),
    FOREIGN KEY (to_status) REFERENCES shipment_statuses(status_code),
    UNIQUE KEY unique_transition (from_status, to_status)
);

-- Define allowed transitions
INSERT INTO state_transitions (from_status, to_status) VALUES
-- From PENDING
('PENDING', 'PICKED_UP'),
('PENDING', 'CANCELLED'),
-- From PICKED_UP
('PICKED_UP', 'IN_TRANSIT'),
('PICKED_UP', 'CANCELLED'),
-- From IN_TRANSIT
('IN_TRANSIT', 'AT_HUB'),
('IN_TRANSIT', 'OUT_FOR_DELIVERY'),
('IN_TRANSIT', 'RETURNED'),
-- From AT_HUB
('AT_HUB', 'IN_TRANSIT'),
('AT_HUB', 'OUT_FOR_DELIVERY'),
('AT_HUB', 'RETURNED'),
-- From OUT_FOR_DELIVERY
('OUT_FOR_DELIVERY', 'DELIVERED'),
('OUT_FOR_DELIVERY', 'FAILED_ATTEMPT'),
('OUT_FOR_DELIVERY', 'RETURNED'),
-- From FAILED_ATTEMPT
('FAILED_ATTEMPT', 'OUT_FOR_DELIVERY'),
('FAILED_ATTEMPT', 'RETURNED'),
('FAILED_ATTEMPT', 'DELIVERED');

-- ------------------------------------------------------------
-- 4. Shipments Table
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shipments (
    shipment_id INT AUTO_INCREMENT PRIMARY KEY,
    tracking_number VARCHAR(20) UNIQUE NOT NULL,
    sender_id INT NOT NULL,
    receiver_name VARCHAR(100) NOT NULL,
    receiver_phone VARCHAR(20),
    receiver_address TEXT NOT NULL,
    weight_kg DECIMAL(8,2),
    status VARCHAR(30) DEFAULT 'PENDING',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (sender_id) REFERENCES customers(customer_id),
    FOREIGN KEY (status) REFERENCES shipment_statuses(status_code)
);

-- ------------------------------------------------------------
-- 5. Shipment History / Audit Log (Tracks Every State Change)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shipment_history (
    history_id INT AUTO_INCREMENT PRIMARY KEY,
    shipment_id INT NOT NULL,
    from_status VARCHAR(30),
    to_status VARCHAR(30) NOT NULL,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    changed_by VARCHAR(100),
    remarks TEXT,
    FOREIGN KEY (shipment_id) REFERENCES shipments(shipment_id) ON DELETE CASCADE,
    FOREIGN KEY (from_status) REFERENCES shipment_statuses(status_code),
    FOREIGN KEY (to_status) REFERENCES shipment_statuses(status_code)
);

-- ------------------------------------------------------------
-- 6. Indexes for Performance
-- ------------------------------------------------------------
CREATE INDEX idx_tracking ON shipments(tracking_number);
CREATE INDEX idx_status ON shipments(status);
CREATE INDEX idx_shipment_history ON shipment_history(shipment_id);

-- ------------------------------------------------------------
-- 7. Sample Data
-- ------------------------------------------------------------
INSERT INTO customers (full_name, email, phone, address) VALUES
('Rahul Sharma', 'rahul.sharma@email.com', '9876543210', '12 MG Road, Bangalore, Karnataka'),
('Priya Patel', 'priya.patel@email.com', '9123456789', '45 Park Street, Mumbai, Maharashtra'),
('Amit Kumar', 'amit.kumar@email.com', '9988776655', '78 Nehru Nagar, Delhi');

INSERT INTO shipments (tracking_number, sender_id, receiver_name, receiver_phone, receiver_address, weight_kg, status) VALUES
('TRK100001', 1, 'Neha Gupta', '9876512345', '88 Residency Road, Bangalore', 2.50, 'DELIVERED'),
('TRK100002', 2, 'Vikram Rao', '9123409876', '22 Marine Drive, Mumbai', 1.20, 'IN_TRANSIT'),
('TRK100003', 3, 'Sunita Devi', '9988701234', '55 Rajpath, Delhi', 5.00, 'OUT_FOR_DELIVERY'),
('TRK100004', 1, 'Arun Mehta', '9876500000', '33 Civil Lines, Jaipur', 0.80, 'PENDING'),
('TRK100005', 2, 'Kavita Iyer', '9123411111', '66 T Nagar, Chennai', 3.40, 'AT_HUB');

-- Seed history for delivered shipment
INSERT INTO shipment_history (shipment_id, from_status, to_status, changed_by, remarks) VALUES
(1, NULL, 'PENDING', 'System', 'Shipment created'),
(1, 'PENDING', 'PICKED_UP', 'Agent_Ravi', 'Package collected from sender'),
(1, 'PICKED_UP', 'IN_TRANSIT', 'System', 'Departed from origin facility'),
(1, 'IN_TRANSIT', 'AT_HUB', 'System', 'Arrived at Bangalore Hub'),
(1, 'AT_HUB', 'OUT_FOR_DELIVERY', 'System', 'Assigned to delivery executive'),
(1, 'OUT_FOR_DELIVERY', 'DELIVERED', 'Exec_Suresh', 'Delivered to recipient - OTP verified');

-- Seed history for in-transit shipment
INSERT INTO shipment_history (shipment_id, from_status, to_status, changed_by, remarks) VALUES
(2, NULL, 'PENDING', 'System', 'Shipment created'),
(2, 'PENDING', 'PICKED_UP', 'Agent_Pooja', 'Package collected'),
(2, 'PICKED_UP', 'IN_TRANSIT', 'System', 'In transit to Delhi hub');

-- Seed history for out-for-delivery
INSERT INTO shipment_history (shipment_id, from_status, to_status, changed_by, remarks) VALUES
(3, NULL, 'PENDING', 'System', 'Shipment created'),
(3, 'PENDING', 'PICKED_UP', 'Agent_Ravi', 'Collected'),
(3, 'PICKED_UP', 'IN_TRANSIT', 'System', 'In transit'),
(3, 'IN_TRANSIT', 'AT_HUB', 'System', 'Arrived at Delhi Hub'),
(3, 'AT_HUB', 'OUT_FOR_DELIVERY', 'System', 'Out for delivery today');

-- Seed history for pending
INSERT INTO shipment_history (shipment_id, from_status, to_status, changed_by, remarks) VALUES
(4, NULL, 'PENDING', 'System', 'Shipment created');

-- Seed history for at-hub
INSERT INTO shipment_history (shipment_id, from_status, to_status, changed_by, remarks) VALUES
(5, NULL, 'PENDING', 'System', 'Shipment created'),
(5, 'PENDING', 'PICKED_UP', 'Agent_Pooja', 'Collected from sender'),
(5, 'PICKED_UP', 'IN_TRANSIT', 'System', 'Departed origin'),
(5, 'IN_TRANSIT', 'AT_HUB', 'System', 'Arrived at Chennai Hub');
