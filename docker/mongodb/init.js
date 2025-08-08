// MongoDB initialization script for restaurant analytics database

// Switch to the analytics database
db = db.getSiblingDB('restaurant_analytics');

// Create collections with validation schemas
db.createCollection('sales_analytics', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['restaurant_id', 'date', 'total_sales', 'order_count'],
      properties: {
        restaurant_id: {
          bsonType: 'string',
          description: 'Restaurant ID is required'
        },
        date: {
          bsonType: 'date',
          description: 'Date is required'
        },
        total_sales: {
          bsonType: 'number',
          minimum: 0,
          description: 'Total sales amount'
        },
        order_count: {
          bsonType: 'int',
          minimum: 0,
          description: 'Number of orders'
        },
        hourly_breakdown: {
          bsonType: 'array',
          description: 'Hourly sales breakdown'
        },
        top_items: {
          bsonType: 'array',
          description: 'Top selling items'
        }
      }
    }
  }
});

db.createCollection('customer_analytics', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['restaurant_id', 'customer_id', 'total_visits', 'total_spent'],
      properties: {
        restaurant_id: {
          bsonType: 'string',
          description: 'Restaurant ID is required'
        },
        customer_id: {
          bsonType: 'string',
          description: 'Customer ID is required'
        },
        total_visits: {
          bsonType: 'int',
          minimum: 0,
          description: 'Total number of visits'
        },
        total_spent: {
          bsonType: 'number',
          minimum: 0,
          description: 'Total amount spent'
        },
        last_visit: {
          bsonType: 'date',
          description: 'Last visit date'
        },
        preferences: {
          bsonType: 'array',
          description: 'Customer preferences'
        }
      }
    }
  }
});

db.createCollection('inventory_analytics', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['restaurant_id', 'item_id', 'date'],
      properties: {
        restaurant_id: {
          bsonType: 'string',
          description: 'Restaurant ID is required'
        },
        item_id: {
          bsonType: 'string',
          description: 'Inventory item ID is required'
        },
        date: {
          bsonType: 'date',
          description: 'Date is required'
        },
        usage_amount: {
          bsonType: 'number',
          minimum: 0,
          description: 'Amount used'
        },
        waste_amount: {
          bsonType: 'number',
          minimum: 0,
          description: 'Amount wasted'
        },
        cost_impact: {
          bsonType: 'number',
          description: 'Cost impact'
        }
      }
    }
  }
});

// Create indexes for better query performance
db.sales_analytics.createIndex({ 'restaurant_id': 1, 'date': -1 });
db.sales_analytics.createIndex({ 'restaurant_id': 1, 'date': -1, 'total_sales': -1 });

db.customer_analytics.createIndex({ 'restaurant_id': 1, 'customer_id': 1 });
db.customer_analytics.createIndex({ 'restaurant_id': 1, 'total_spent': -1 });
db.customer_analytics.createIndex({ 'restaurant_id': 1, 'last_visit': -1 });

db.inventory_analytics.createIndex({ 'restaurant_id': 1, 'item_id': 1, 'date': -1 });
db.inventory_analytics.createIndex({ 'restaurant_id': 1, 'date': -1 });

// Create user for the application
db.createUser({
  user: 'restaurant_app',
  pwd: 'restaurant_analytics_pass',
  roles: [
    {
      role: 'readWrite',
      db: 'restaurant_analytics'
    }
  ]
});

print('MongoDB initialization completed successfully');