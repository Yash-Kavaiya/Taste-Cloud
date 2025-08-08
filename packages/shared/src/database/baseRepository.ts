import { Pool, PoolClient } from 'pg';
import { DatabaseConnection } from './config';
import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'repository' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ],
});

export interface QueryResult<T = any> {
  rows: T[];
  rowCount: number;
}

export interface PaginationOptions {
  page?: number;
  limit?: number;
  offset?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export abstract class BaseRepository {
  protected db: DatabaseConnection;
  protected tableName: string;

  constructor(db: DatabaseConnection, tableName: string) {
    this.db = db;
    this.tableName = tableName;
  }

  protected getPool(): Pool {
    return this.db.getPool();
  }

  protected async query<T = any>(text: string, params?: any[]): Promise<QueryResult<T>> {
    try {
      const start = Date.now();
      const result = await this.db.query(text, params);
      const duration = Date.now() - start;
      
      logger.debug('Repository query executed', {
        table: this.tableName,
        text,
        duration,
        rows: result.rowCount
      });
      
      return {
        rows: result.rows,
        rowCount: result.rowCount || 0
      };
    } catch (error) {
      logger.error('Repository query failed', {
        table: this.tableName,
        text,
        params,
        error
      });
      throw error;
    }
  }

  protected async transaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
    return this.db.transaction(callback);
  }

  protected buildWhereClause(conditions: Record<string, any>): { whereClause: string; values: any[] } {
    const keys = Object.keys(conditions).filter(key => conditions[key] !== undefined);
    
    if (keys.length === 0) {
      return { whereClause: '', values: [] };
    }

    const whereConditions = keys.map((key, index) => {
      const value = conditions[key];
      if (Array.isArray(value)) {
        const placeholders = value.map((_, i) => `$${index + i + 1}`).join(', ');
        return `${key} IN (${placeholders})`;
      }
      return `${key} = $${index + 1}`;
    });

    const values = keys.reduce((acc: any[], key) => {
      const value = conditions[key];
      if (Array.isArray(value)) {
        return [...acc, ...value];
      }
      return [...acc, value];
    }, []);

    return {
      whereClause: `WHERE ${whereConditions.join(' AND ')}`,
      values
    };
  }

  protected buildUpdateClause(data: Record<string, any>): { setClause: string; values: any[] } {
    const keys = Object.keys(data).filter(key => data[key] !== undefined);
    
    if (keys.length === 0) {
      throw new Error('No data provided for update');
    }

    const setConditions = keys.map((key, index) => `${key} = $${index + 1}`);
    const values = keys.map(key => data[key]);

    return {
      setClause: `SET ${setConditions.join(', ')}`,
      values
    };
  }

  protected buildInsertClause(data: Record<string, any>): { 
    columns: string; 
    placeholders: string; 
    values: any[] 
  } {
    const keys = Object.keys(data).filter(key => data[key] !== undefined);
    
    if (keys.length === 0) {
      throw new Error('No data provided for insert');
    }

    const columns = keys.join(', ');
    const placeholders = keys.map((_, index) => `$${index + 1}`).join(', ');
    const values = keys.map(key => data[key]);

    return { columns, placeholders, values };
  }

  async findById<T = any>(id: string): Promise<T | null> {
    const query = `SELECT * FROM ${this.tableName} WHERE id = $1`;
    const result = await this.query<T>(query, [id]);
    return result.rows[0] || null;
  }

  async findAll<T = any>(conditions: Record<string, any> = {}): Promise<T[]> {
    const { whereClause, values } = this.buildWhereClause(conditions);
    const query = `SELECT * FROM ${this.tableName} ${whereClause} ORDER BY created_at DESC`;
    const result = await this.query<T>(query, values);
    return result.rows;
  }

  async findWithPagination<T = any>(
    conditions: Record<string, any> = {},
    pagination: PaginationOptions = {}
  ): Promise<PaginatedResult<T>> {
    const { page = 1, limit = 10 } = pagination;
    const offset = (page - 1) * limit;

    const { whereClause, values } = this.buildWhereClause(conditions);
    
    // Get total count
    const countQuery = `SELECT COUNT(*) as total FROM ${this.tableName} ${whereClause}`;
    const countResult = await this.query(countQuery, values);
    const total = parseInt(countResult.rows[0].total);

    // Get paginated data
    const dataQuery = `
      SELECT * FROM ${this.tableName} 
      ${whereClause} 
      ORDER BY created_at DESC 
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}
    `;
    const dataResult = await this.query<T>(dataQuery, [...values, limit, offset]);

    return {
      data: dataResult.rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    };
  }

  async create<T = any>(data: Record<string, any>): Promise<T> {
    const { columns, placeholders, values } = this.buildInsertClause(data);
    const query = `
      INSERT INTO ${this.tableName} (${columns}) 
      VALUES (${placeholders}) 
      RETURNING *
    `;
    const result = await this.query<T>(query, values);
    return result.rows[0];
  }

  async update<T = any>(id: string, data: Record<string, any>): Promise<T | null> {
    const { setClause, values } = this.buildUpdateClause(data);
    const query = `
      UPDATE ${this.tableName} 
      ${setClause} 
      WHERE id = $${values.length + 1} 
      RETURNING *
    `;
    const result = await this.query<T>(query, [...values, id]);
    return result.rows[0] || null;
  }

  async delete(id: string): Promise<boolean> {
    const query = `DELETE FROM ${this.tableName} WHERE id = $1`;
    const result = await this.query(query, [id]);
    return result.rowCount > 0;
  }

  async exists(conditions: Record<string, any>): Promise<boolean> {
    const { whereClause, values } = this.buildWhereClause(conditions);
    const query = `SELECT 1 FROM ${this.tableName} ${whereClause} LIMIT 1`;
    const result = await this.query(query, values);
    return result.rowCount > 0;
  }

  async count(conditions: Record<string, any> = {}): Promise<number> {
    const { whereClause, values } = this.buildWhereClause(conditions);
    const query = `SELECT COUNT(*) as total FROM ${this.tableName} ${whereClause}`;
    const result = await this.query(query, values);
    return parseInt(result.rows[0].total);
  }

  async bulkCreate<T = any>(dataArray: Record<string, any>[]): Promise<T[]> {
    if (dataArray.length === 0) {
      return [];
    }

    return this.transaction(async (client) => {
      const results: T[] = [];
      
      for (const data of dataArray) {
        const { columns, placeholders, values } = this.buildInsertClause(data);
        const query = `
          INSERT INTO ${this.tableName} (${columns}) 
          VALUES (${placeholders}) 
          RETURNING *
        `;
        const result = await client.query(query, values);
        results.push(result.rows[0]);
      }
      
      return results;
    });
  }

  async bulkUpdate(updates: Array<{ id: string; data: Record<string, any> }>): Promise<void> {
    if (updates.length === 0) {
      return;
    }

    return this.transaction(async (client) => {
      for (const { id, data } of updates) {
        const { setClause, values } = this.buildUpdateClause(data);
        const query = `
          UPDATE ${this.tableName} 
          ${setClause} 
          WHERE id = $${values.length + 1}
        `;
        await client.query(query, [...values, id]);
      }
    });
  }
}