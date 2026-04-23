# Courier Shipment Tracking System

A mini DBMS project demonstrating **multi-stage state transitions** in a courier/shipment tracking domain. Built with Node.js, MySQL, and a vanilla HTML/CSS/JS frontend.

## Features

- **Multi-Stage State Machine**: Shipments progress through controlled states (Pending -> Picked Up -> In Transit -> At Hub -> Out for Delivery -> Delivered/Returned/Failed Attempt). Only valid transitions are permitted.
- **Audit Trail**: Every state change is logged in `shipment_history` with timestamps, actor, and remarks.
- **Track Shipment**: Search by tracking number and view full timeline.
- **Update Status**: Admins can trigger only valid next states from the current state.
- **State Transition Visualization**: View the complete state machine rules.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend | Node.js, Express |
| Database | MySQL |
| Driver | mysql2 (promise-based) |

## Project Structure

```
.
├── database.sql          -- MySQL schema + seed data
├── package.json
├── README.md
├── server/
│   ├── server.js         -- Express server & routes
│   ├── db.js             -- MySQL connection pool
│   └── routes/
│       └── shipments.js  -- API endpoints
└── public/
    ├── index.html        -- UI markup
    ├── style.css         -- Styling
    └── app.js            -- Frontend logic
```

## Database Schema

### Tables

1. **customers** - Sender information
2. **shipment_statuses** - Lookup of valid shipment states
3. **state_transitions** - Defines allowed state transitions (the state machine rules)
4. **shipments** - Core shipment records with current status
5. **shipment_history** - Audit log for every status change

### State Machine

```
PENDING
  |--> PICKED_UP
  |--> CANCELLED

PICKED_UP
  |--> IN_TRANSIT
  |--> CANCELLED

IN_TRANSIT
  |--> AT_HUB
  |--> OUT_FOR_DELIVERY
  |--> RETURNED

AT_HUB
  |--> IN_TRANSIT
  |--> OUT_FOR_DELIVERY
  |--> RETURNED

OUT_FOR_DELIVERY
  |--> DELIVERED
  |--> FAILED_ATTEMPT
  |--> RETURNED

FAILED_ATTEMPT
  |--> OUT_FOR_DELIVERY
  |--> RETURNED
  |--> DELIVERED
```

## Setup Instructions

### 1. Install MySQL
Ensure MySQL is installed and running on your machine.

### 2. Create Database
Open MySQL shell or MySQL Workbench and run:

```sql
SOURCE d:/DBMS Project/database.sql;
```

Or copy-paste the contents of `database.sql` and execute.

### 3. Configure DB Credentials (optional)
If your MySQL credentials differ from `root` / empty password, edit `server/db.js`:

```js
const pool = mysql.createPool({
  host: 'localhost',
  user: 'your_username',
  password: 'your_password',
  database: 'courier_db',
  // ...
});
```

Or use environment variables:
```powershell
$env:DB_USER="your_username"; $env:DB_PASSWORD="your_password"; npm start
```

### 4. Install Dependencies

```powershell
cd "d:\DBMS Project"
npm install
```

### 5. Start the Server

```powershell
npm start
```

Server will run at: `http://localhost:3000`

### 6. Open the App
Open your browser and navigate to:

```
http://localhost:3000
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/shipments` | List all shipments |
| GET | `/api/shipments/:id` | Get shipment detail + history + valid transitions |
| GET | `/api/shipments/track/:trackingNumber` | Track by tracking number |
| POST | `/api/shipments` | Create new shipment |
| PUT | `/api/shipments/:id/status` | Update shipment status (validates transition) |
| GET | `/api/shipments/customers/list` | List customers for dropdown |
| GET | `/api/shipments/meta/transitions` | List all valid state transitions |

## Demo Data

The database comes pre-loaded with:
- 3 customers
- 5 shipments in various states
- Full history trails for each shipment

Example tracking numbers to try:
- `TRK100001` (Delivered)
- `TRK100002` (In Transit)
- `TRK100003` (Out for Delivery)
- `TRK100004` (Pending)
- `TRK100005` (At Hub)

## Screenshots / Usage

1. **Dashboard**: View all shipments with color-coded status badges.
2. **Track Shipment**: Enter a tracking number to see current status, details, and full timeline.
3. **Update Status**: Click any valid next-state button to transition the shipment. Invalid transitions are blocked by the API.
4. **Create Shipment**: Fill the form to register a new shipment (auto-Pending).
5. **State Transitions**: View the complete directed graph of allowed state changes.

## Author

Mini DBMS Project - Courier Shipment Tracking with Multi-Stage State Transitions.
