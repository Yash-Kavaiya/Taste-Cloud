import { BaseRepository } from '../baseRepository';
import { DatabaseConnection } from '../config';
import { User, UserRole } from '../../types/database';

export interface CreateUserData {
  restaurantId: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  phone?: string;
  isActive?: boolean;
}

export interface UpdateUserData {
  email?: string;
  firstName?: string;
  lastName?: string;
  role?: UserRole;
  phone?: string;
  isActive?: boolean;
  lastLogin?: Date;
}

export interface UserFilters {
  restaurantId?: string;
  role?: UserRole;
  isActive?: boolean;
  email?: string;
}

export class UserRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'users');
  }

  async create(data: CreateUserData): Promise<User> {
    const userData = {
      ...data,
      is_active: data.isActive ?? true,
      created_at: new Date(),
      updated_at: new Date()
    };
    
    return super.create<User>(userData);
  }

  async update(id: string, data: UpdateUserData): Promise<User | null> {
    const updateData = {
      ...data,
      is_active: data.isActive,
      last_login: data.lastLogin,
      updated_at: new Date()
    };
    
    return super.update<User>(id, updateData);
  }

  async findByEmail(email: string): Promise<User | null> {
    const query = 'SELECT * FROM users WHERE email = $1';
    const result = await this.query<User>(query, [email]);
    return result.rows[0] || null;
  }

  async findByRestaurant(restaurantId: string, filters: Omit<UserFilters, 'restaurantId'> = {}): Promise<User[]> {
    const conditions = { restaurant_id: restaurantId, ...filters };
    return this.findAll<User>(conditions);
  }

  async findActiveUsers(restaurantId: string): Promise<User[]> {
    return this.findByRestaurant(restaurantId, { isActive: true });
  }

  async findByRole(restaurantId: string, role: UserRole): Promise<User[]> {
    return this.findByRestaurant(restaurantId, { role });
  }

  async updateLastLogin(id: string): Promise<void> {
    await this.update(id, { lastLogin: new Date() });
  }

  async deactivateUser(id: string): Promise<User | null> {
    return this.update(id, { isActive: false });
  }

  async activateUser(id: string): Promise<User | null> {
    return this.update(id, { isActive: true });
  }

  async changePassword(id: string, passwordHash: string): Promise<User | null> {
    const query = `
      UPDATE users 
      SET password_hash = $1, updated_at = CURRENT_TIMESTAMP 
      WHERE id = $2 
      RETURNING *
    `;
    const result = await this.query<User>(query, [passwordHash, id]);
    return result.rows[0] || null;
  }

  async getUserStats(restaurantId: string): Promise<{
    total: number;
    active: number;
    byRole: Record<UserRole, number>;
  }> {
    const query = `
      SELECT 
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE is_active = true) as active,
        COUNT(*) FILTER (WHERE role = 'manager') as managers,
        COUNT(*) FILTER (WHERE role = 'staff') as staff,
        COUNT(*) FILTER (WHERE role = 'cashier') as cashiers,
        COUNT(*) FILTER (WHERE role = 'kitchen') as kitchen
      FROM users 
      WHERE restaurant_id = $1
    `;
    
    const result = await this.query(query, [restaurantId]);
    const row = result.rows[0];
    
    return {
      total: parseInt(row.total),
      active: parseInt(row.active),
      byRole: {
        [UserRole.MANAGER]: parseInt(row.managers),
        [UserRole.STAFF]: parseInt(row.staff),
        [UserRole.CASHIER]: parseInt(row.cashiers),
        [UserRole.KITCHEN]: parseInt(row.kitchen)
      }
    };
  }
}