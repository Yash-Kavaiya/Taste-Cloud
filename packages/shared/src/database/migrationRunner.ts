import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';
import { DatabaseConnection } from './config';

export interface Migration {
  id: string;
  filename: string;
  sql: string;
  appliedAt?: Date;
}

export class MigrationRunner {
  private db: DatabaseConnection;
  private migrationsPath: string;

  constructor(db: DatabaseConnection, migrationsPath?: string) {
    this.db = db;
    this.migrationsPath = migrationsPath || path.join(__dirname, 'migrations');
  }

  private getPool(): Pool {
    return this.db.getPool();
  }

  async createMigrationsTable(): Promise<void> {
    const createTableSQL = `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id VARCHAR(255) PRIMARY KEY,
        filename VARCHAR(255) NOT NULL,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;
    
    await this.db.query(createTableSQL);
  }

  async getAppliedMigrations(): Promise<string[]> {
    const result = await this.db.query(
      'SELECT id FROM schema_migrations ORDER BY applied_at'
    );
    return result.rows.map(row => row.id);
  }

  async getMigrationFiles(): Promise<Migration[]> {
    const files = fs.readdirSync(this.migrationsPath)
      .filter(file => file.endsWith('.sql'))
      .sort();

    return files.map(filename => {
      const id = path.basename(filename, '.sql');
      const sql = fs.readFileSync(path.join(this.migrationsPath, filename), 'utf8');
      return { id, filename, sql };
    });
  }

  async runMigrations(): Promise<void> {
    await this.createMigrationsTable();
    
    const appliedMigrations = await this.getAppliedMigrations();
    const migrationFiles = await this.getMigrationFiles();
    
    const pendingMigrations = migrationFiles.filter(
      migration => !appliedMigrations.includes(migration.id)
    );

    if (pendingMigrations.length === 0) {
      console.log('No pending migrations');
      return;
    }

    console.log(`Running ${pendingMigrations.length} pending migrations...`);

    for (const migration of pendingMigrations) {
      console.log(`Applying migration: ${migration.filename}`);
      
      await this.db.transaction(async (client) => {
        // Execute the migration SQL
        await client.query(migration.sql);
        
        // Record the migration as applied
        await client.query(
          'INSERT INTO schema_migrations (id, filename) VALUES ($1, $2)',
          [migration.id, migration.filename]
        );
      });
      
      console.log(`✓ Applied migration: ${migration.filename}`);
    }

    console.log('All migrations completed successfully');
  }

  async rollbackMigration(migrationId: string): Promise<void> {
    // Note: This is a basic implementation. In production, you'd want
    // to have rollback scripts for each migration
    console.warn('Rollback functionality requires manual implementation of rollback scripts');
    
    await this.db.query(
      'DELETE FROM schema_migrations WHERE id = $1',
      [migrationId]
    );
    
    console.log(`Rolled back migration record: ${migrationId}`);
  }

  async getStatus(): Promise<{ applied: Migration[], pending: Migration[] }> {
    await this.createMigrationsTable();
    
    const appliedMigrations = await this.getAppliedMigrations();
    const migrationFiles = await this.getMigrationFiles();
    
    const applied = migrationFiles.filter(m => appliedMigrations.includes(m.id));
    const pending = migrationFiles.filter(m => !appliedMigrations.includes(m.id));
    
    return { applied, pending };
  }
}

// CLI utility function
export async function runMigrationsFromCLI(): Promise<void> {
  const db = new DatabaseConnection();
  
  try {
    await db.connect();
    const runner = new MigrationRunner(db);
    await runner.runMigrations();
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    await db.disconnect();
  }
}

// Run migrations if this file is executed directly
if (require.main === module) {
  runMigrationsFromCLI();
}