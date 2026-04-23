const express = require('express');
const path = require('path');
const cors = require('cors');
const shipmentRoutes = require('./routes/shipments');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Prevent favicon 404
app.get('/favicon.ico', (req, res) => res.status(204).end());

// API Routes
app.use('/api/shipments', shipmentRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Serve frontend
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Courier Tracking Server running at http://localhost:${PORT}`);
});
