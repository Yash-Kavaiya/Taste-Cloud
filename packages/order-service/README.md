# Order Service

The Order Service handles order management and real-time order status tracking for the restaurant management system.

## Features

### Order Management
- Create, read, update, and delete orders
- Order item management (add, remove, update quantities)
- Order status transitions with validation
- Order cancellation with proper authorization
- Comprehensive validation and error handling

### Real-time Order Tracking
- WebSocket-based real-time updates
- Order status change notifications
- Kitchen display integration
- Estimated completion time updates
- Role-based notifications (staff, kitchen, managers)

## API Endpoints

### Order Operations
- `POST /api/orders` - Create a new order
- `GET /api/orders/:orderId` - Get order details
- `PUT /api/orders/:orderId` - Update order
- `PATCH /api/orders/:orderId/status` - Update order status
- `PATCH /api/orders/:orderId/cancel` - Cancel order

### Order Listing
- `GET /api/orders/restaurant/:restaurantId` - Get orders for restaurant
- `GET /api/orders/restaurant/:restaurantId/active` - Get active orders
- `GET /api/orders/table/:tableId` - Get orders for table
- `GET /api/orders/customer/:customerId/history` - Get customer order history

### Order Item Management
- `POST /api/orders/:orderId/items` - Add item to order
- `DELETE /api/orders/:orderId/items/:itemId` - Remove item from order
- `PATCH /api/orders/:orderId/items/:itemId/quantity` - Update item quantity

### WebSocket Management
- `GET /api/websocket/stats` - Get WebSocket connection statistics
- `GET /api/websocket/clients/:restaurantId` - Get connected clients for restaurant
- `POST /api/websocket/announcement` - Send system announcement
- `POST /api/websocket/estimated-time-update` - Manually trigger time update

## WebSocket Events

### Client Events (Sent to Server)
- `authenticate` - Authenticate client with restaurant and role
- `subscribe_table` - Subscribe to table-specific updates
- `subscribe_order` - Subscribe to order-specific updates

### Server Events (Sent to Client)
- `authenticated` - Authentication confirmation
- `order_status_update` - Real-time order status changes
- `order_notification` - Order-related notifications
- `kitchen_display_update` - Kitchen display updates
- `estimated_time_update` - Estimated completion time updates
- `system_announcement` - System-wide announcements

## WebSocket Client Roles

### Kitchen Staff
- Receives new order notifications
- Gets kitchen display updates
- Sees order status changes for preparation

### Restaurant Staff
- Receives all order notifications
- Gets table-specific updates
- Sees order status changes for service

### Managers
- Receives all notifications
- Gets system announcements
- Has access to all restaurant data

## Order Status Flow

```
PENDING → PREPARING → READY → SERVED
    ↓
CANCELLED (only from PENDING or PREPARING)
```

## Real-time Features

### Order Status Tracking
- Automatic notifications when orders change status
- Real-time updates to all connected clients
- Table-specific notifications for waitstaff
- Kitchen display integration for cooking staff

### Estimated Completion Times
- Automatic calculation based on menu item preparation times
- Real-time updates when times change
- Broadcast to relevant clients (table, staff, kitchen)

### Kitchen Display Integration
- Real-time order queue for kitchen staff
- Order details with special instructions
- Status updates for preparation workflow
- Priority order marking

## Environment Variables

```env
PORT=3003
DB_HOST=localhost
DB_PORT=5432
DB_NAME=restaurant_db
DB_USER=postgres
DB_PASSWORD=password
CORS_ORIGIN=*
LOG_LEVEL=info
```

## Development

### Running the Service
```bash
npm install
npm run dev
```

### Running Tests
```bash
npm test
```

### Building for Production
```bash
npm run build
npm start
```

## WebSocket Client Example

See `examples/websocket-client.js` for a complete example of connecting to the WebSocket server and handling real-time events.

```javascript
const client = new OrderWebSocketClient('http://localhost:3003');
```

## Testing WebSocket Functionality

1. Start the order service
2. Run the example client: `node examples/websocket-client.js`
3. Create orders via the REST API
4. Observe real-time updates in the client console

## Architecture

The service uses:
- Express.js for REST API
- Socket.IO for WebSocket communication
- Mock repositories for data persistence (to be replaced with actual database integration)
- Comprehensive error handling and validation
- Role-based access control for WebSocket events
- Room-based message broadcasting for efficient updates