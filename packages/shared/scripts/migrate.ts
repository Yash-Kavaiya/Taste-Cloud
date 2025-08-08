#!/usr/bin/env node

import { runMigrationsFromCLI } from '../src/database/migrationRunner';

// Load environment variables
require('dotenv').config();

async function main() {
  try {
    console.log('Starting database migrations...');
    await runMigrationsFromCLI();
    console.log('Database migrations completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

main();