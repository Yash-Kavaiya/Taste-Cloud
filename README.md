# Restaurant Bill Management System

A comprehensive restaurant management system built with modern web technologies, featuring real-time order tracking, integrated billing, inventory management, and analytics.

## Features

- **Real-time Order Management**: Live order tracking with kitchen display integration
- **Integrated Billing System**: Multi-payment method support with split billing
- **Dynamic Menu Management**: Real-time menu updates and pricing
- **Inventory Monitoring**: Automated stock tracking and alerts
- **Customer Relationship Management**: Loyalty programs and feedback system
- **Staff Management**: Scheduling, attendance, and performance tracking
- **Analytics & Reporting**: Comprehensive business insights and financial reports
- **Mobile Responsive**: Works seamlessly on all devices

## Architecture

This is a monorepo containing:

- **Frontend**: React.js web dashboard with Material-UI
- **Backend Services**: Microservices architecture with Node.js/Express
- **Databases**: PostgreSQL, Redis, and MongoDB
- **Real-time Communication**: Socket.io for live updates

## Quick Start

### Prerequisites

- Node.js 18+ and npm 9+
- Docker and Docker Compose
- Git

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd restaurant-bill-management
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your configuration
```

4. Start development databases:
```bash
npm run docker:dev
```

5. Start the development servers:
```bash
npm run dev
```

The application will be available at:
- Frontend: http://localhost:3000
- API Gateway: http://localhost:3001

## Development

### Project Structure

```
packages/
├── shared/              # Shared types and utilities
├── api-gateway/         # API Gateway service
├── auth-service/        # Authentication service
├── order-service/       # Order management service
├── billing-service/     # Billing and payment service
├── menu-service/        # Menu management service
├── inventory-service/   # Inventory tracking service
├── customer-service/    # Customer management service
├── staff-service/       # Staff management service
├── analytics-service/   # Analytics and reporting service
├── notification-service/# Notification service
└── web-dashboard/       # React frontend application
```

### Available Scripts

- `npm run dev` - Start all services in development mode
- `npm run build` - Build all packages
- `npm run test` - Run tests for all packages
- `npm run lint` - Lint all packages
- `npm run format` - Format code with Prettier
- `npm run docker:dev` - Start development databases
- `npm run docker:down` - Stop development databases

### Database Setup

The development databases are automatically set up with Docker Compose:

- **PostgreSQL**: Main transactional database
- **Redis**: Caching and session storage
- **MongoDB**: Analytics and reporting data

### Testing

Run tests for all packages:
```bash
npm run test
```

Run tests for a specific package:
```bash
npm run test --workspace=@restaurant/auth-service
```

## Deployment

### Production Build

```bash
npm run build
```

### Docker Deployment

Production Docker configurations will be added in future iterations.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## License

This project is licensed under the MIT License.