const express = require('express');
const router = express.Router();
const db = require('../db');

// GET all shipments with sender info
router.get('/', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT s.*, c.full_name AS sender_name, c.email AS sender_email, c.phone AS sender_phone,
             ss.status_name, ss.description AS status_description
      FROM shipments s
      JOIN customers c ON s.sender_id = c.customer_id
      JOIN shipment_statuses ss ON s.status = ss.status_code
      ORDER BY s.created_at DESC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET all customers (MUST be before /:id to avoid route collision)
router.get('/customers/list', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT customer_id, full_name, email FROM customers ORDER BY full_name');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET all valid state transitions (MUST be before /:id)
router.get('/meta/transitions', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT t.from_status, t.to_status, fs.status_name AS from_name, ts.status_name AS to_name
      FROM state_transitions t
      JOIN shipment_statuses fs ON t.from_status = fs.status_code
      JOIN shipment_statuses ts ON t.to_status = ts.status_code
      ORDER BY t.from_status
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET single shipment by tracking number
router.get('/track/:trackingNumber', async (req, res) => {
  try {
    const [shipments] = await db.query(`
      SELECT s.*, c.full_name AS sender_name, c.email AS sender_email, c.phone AS sender_phone,
             ss.status_name, ss.description AS status_description
      FROM shipments s
      JOIN customers c ON s.sender_id = c.customer_id
      JOIN shipment_statuses ss ON s.status = ss.status_code
      WHERE s.tracking_number = ?
    `, [req.params.trackingNumber]);

    if (shipments.length === 0) {
      return res.status(404).json({ success: false, message: 'Shipment not found' });
    }

    const shipment = shipments[0];

    const [history] = await db.query(`
      SELECT h.*, fs.status_name AS from_status_name, ts.status_name AS to_status_name
      FROM shipment_history h
      LEFT JOIN shipment_statuses fs ON h.from_status = fs.status_code
      JOIN shipment_statuses ts ON h.to_status = ts.status_code
      WHERE h.shipment_id = ?
      ORDER BY h.changed_at ASC
    `, [shipment.shipment_id]);

    const [validNext] = await db.query(`
      SELECT t.to_status, ss.status_name, ss.description
      FROM state_transitions t
      JOIN shipment_statuses ss ON t.to_status = ss.status_code
      WHERE t.from_status = ?
    `, [shipment.status]);

    res.json({ success: true, data: { shipment, history, validNextTransitions: validNext } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET shipment by ID (with history and valid transitions)
router.get('/:id', async (req, res) => {
  try {
    const [shipments] = await db.query(`
      SELECT s.*, c.full_name AS sender_name, c.email AS sender_email, c.phone AS sender_phone,
             ss.status_name, ss.description AS status_description
      FROM shipments s
      JOIN customers c ON s.sender_id = c.customer_id
      JOIN shipment_statuses ss ON s.status = ss.status_code
      WHERE s.shipment_id = ?
    `, [req.params.id]);

    if (shipments.length === 0) {
      return res.status(404).json({ success: false, message: 'Shipment not found' });
    }

    const shipment = shipments[0];

    const [history] = await db.query(`
      SELECT h.*, fs.status_name AS from_status_name, ts.status_name AS to_status_name
      FROM shipment_history h
      LEFT JOIN shipment_statuses fs ON h.from_status = fs.status_code
      JOIN shipment_statuses ts ON h.to_status = ts.status_code
      WHERE h.shipment_id = ?
      ORDER BY h.changed_at ASC
    `, [shipment.shipment_id]);

    const [validNext] = await db.query(`
      SELECT t.to_status, ss.status_name, ss.description
      FROM state_transitions t
      JOIN shipment_statuses ss ON t.to_status = ss.status_code
      WHERE t.from_status = ?
    `, [shipment.status]);

    res.json({ success: true, data: { shipment, history, validNextTransitions: validNext } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST create new shipment
router.post('/', async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const {
      tracking_number,
      sender_id,
      receiver_name,
      receiver_phone,
      receiver_address,
      weight_kg
    } = req.body;

    const [result] = await conn.query(
      `INSERT INTO shipments (tracking_number, sender_id, receiver_name, receiver_phone, receiver_address, weight_kg)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [tracking_number, sender_id, receiver_name, receiver_phone, receiver_address, weight_kg]
    );

    await conn.query(
      `INSERT INTO shipment_history (shipment_id, from_status, to_status, changed_by, remarks)
       VALUES (?, NULL, 'PENDING', 'System', 'Shipment created')`,
      [result.insertId]
    );

    await conn.commit();
    res.status(201).json({ success: true, message: 'Shipment created', shipment_id: result.insertId });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, error: err.message });
  } finally {
    conn.release();
  }
});

// PUT update shipment status (state transition)
router.put('/:id/status', async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const { new_status, changed_by, remarks } = req.body;
    const shipmentId = req.params.id;

    // Get current status
    const [current] = await conn.query('SELECT status FROM shipments WHERE shipment_id = ?', [shipmentId]);
    if (current.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Shipment not found' });
    }

    const currentStatus = current[0].status;

    // Validate transition
    const [valid] = await conn.query(
      'SELECT * FROM state_transitions WHERE from_status = ? AND to_status = ?',
      [currentStatus, new_status]
    );

    if (valid.length === 0) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: `Invalid state transition from "${currentStatus}" to "${new_status}"`
      });
    }

    // Update shipment
    await conn.query(
      'UPDATE shipments SET status = ? WHERE shipment_id = ?',
      [new_status, shipmentId]
    );

    // Log history
    await conn.query(
      `INSERT INTO shipment_history (shipment_id, from_status, to_status, changed_by, remarks)
       VALUES (?, ?, ?, ?, ?)`,
      [shipmentId, currentStatus, new_status, changed_by || 'System', remarks || 'Status updated']
    );

    await conn.commit();
    res.json({ success: true, message: `Status updated to ${new_status}` });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, error: err.message });
  } finally {
    conn.release();
  }
});

module.exports = router;
