import { Pool } from 'pg';
import { User, UserRole } from '@restaurant/shared';
import { getPool } from '../config/database';
import { logger } from '../utils/logger';

export interface CreateUserData {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  restaurantId: string;
}

export interface UpdateUserData {
  firstName?: string;
  lastName?: string;
  role?: UserRole;
  isActive?: boolean;
}

export class UserRepository {
  private pool: Pool;

  constructor() {
    this.pool = getPool();
  }

  async createUser(userData: CreateUserData): Promise<User> {
    const client = await this.pool.connect();
    try {
      const query = `
        INSERT INTO users (email, password_hash, first_name, last_name, role, restaurant_id)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id, restaurant_id, email, first_name, last_name, role, is_active, created_at, updated_at
      `;
      
      const values = [
        userData.email,
        userData.passwordHash,
        userData.firstName,
        userData.lastName,
        userData.role,
        userData.restaurantId,
      ];

      const result = await client.query(query, values);
      const row = result.rows[0];

      return {
        id: row.id,
        restaurantId: row.restaurant_id,
        email: row.email,
        firstName: row.first_name,
        lastName: row.last_name,
        role: row.role,
        isActive: row.is_active,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    } catch (error) {
      logger.error('Error creating user:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  async findByEmail(email: string): Promise<(User & { passwordHash: string }) | null> {
    const client = await this.pool.connect();
    try {
      const query = `
        SELECT id, restaurant_id, email, password_hash, first_name, last_name, role, is_active, created_at, updated_at
        FROM users
        WHERE email = $1 AND is_active = true
      `;
      
      const result = await client.query(query, [email]);
      
      if (result.rows.length === 0) {
        return null;
      }

      const row = result.rows[0];
      return {
        id: row.id,
        restaurantId: row.restaurant_id,
        email: row.email,
        passwordHash: row.password_hash,
        firstName: row.first_name,
        lastName: row.last_name,
        role: row.role,
        isActive: row.is_active,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    } catch (error) {
      logger.error('Error finding user by email:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  async findById(id: string): Promise<User | null> {
    const client = await this.pool.connect();
    try {
      const query = `
        SELECT id, restaurant_id, email, first_name, last_name, role, is_active, created_at, updated_at
        FROM users
        WHERE id = $1 AND is_active = true
      `;
      
      const result = await client.query(query, [id]);
      
      if (result.rows.length === 0) {
        return null;
      }

      const row = result.rows[0];
      return {
        id: row.id,
        restaurantId: row.restaurant_id,
        email: row.email,
        firstName: row.first_name,
        lastName: row.last_name,
        role: row.role,
        isActive: row.is_active,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    } catch (error) {
      logger.error('Error finding user by ID:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  async updateUser(id: string, updateData: UpdateUserData): Promise<User | null> {
    const client = await this.pool.connect();
    try {
      const setClause = [];
      const values = [];
      let paramIndex = 1;

      if (updateData.firstName !== undefined) {
        setClause.push(`first_name = $${paramIndex++}`);
        values.push(updateData.firstName);
      }
      if (updateData.lastName !== undefined) {
        setClause.push(`last_name = $${paramIndex++}`);
        values.push(updateData.lastName);
      }
      if (updateData.role !== undefined) {
        setClause.push(`role = $${paramIndex++}`);
        values.push(updateData.role);
      }
      if (updateData.isActive !== undefined) {
        setClause.push(`is_active = $${paramIndex++}`);
        values.push(updateData.isActive);
      }

      if (setClause.length === 0) {
        return this.findById(id);
      }

      setClause.push(`updated_at = CURRENT_TIMESTAMP`);
      values.push(id);

      const query = `
        UPDATE users
        SET ${setClause.join(', ')}
        WHERE id = $${paramIndex}
        RETURNING id, restaurant_id, email, first_name, last_name, role, is_active, created_at, updated_at
      `;

      const result = await client.query(query, values);
      
      if (result.rows.length === 0) {
        return null;
      }

      const row = result.rows[0];
      return {
        id: row.id,
        restaurantId: row.restaurant_id,
        email: row.email,
        firstName: row.first_name,
        lastName: row.last_name,
        role: row.role,
        isActive: row.is_active,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    } catch (error) {
      logger.error('Error updating user:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  async emailExists(email: string): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      const query = 'SELECT 1 FROM users WHERE email = $1';
      const result = await client.query(query, [email]);
      return result.rows.length > 0;
    } catch (error) {
      logger.error('Error checking email existence:', error);
      throw error;
    } finally {
      client.release();
    }
  }
}