import { BaseRepository } from '../baseRepository';
import { DatabaseConnection } from '../config';
import { Restaurant } from '../../types/database';

export interface CreateRestaurantData {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  taxRate?: number;
  currency?: string;
  timezone?: string;
}

export interface UpdateRestaurantData {
  name?: string;
  address?: string;
  phone?: string;
  email?: string;
  taxRate?: number;
  currency?: string;
  timezone?: string;
}

export class RestaurantRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'restaurants');
  }

  async create(data: CreateRestaurantData): Promise<Restaurant> {
    const restaurantData = {
      ...data,
      tax_rate: data.taxRate ?? 0.0000,
      currency: data.currency ?? 'USD',
      timezone: data.timezone ?? 'UTC',
      created_at: new Date(),
      updated_at: new Date()
    };
    
    return super.create<Restaurant>(restaurantData);
  }

  async update(id: string, data: UpdateRestaurantData): Promise<Restaurant | null> {
    const updateData = {
      ...data,
      tax_rate: data.taxRate,
      updated_at: new Date()
    };
    
    return super.update<Restaurant>(id, updateData);
  }

  async findByName(name: string): Promise<Restaurant | null> {
    const query = 'SELECT * FROM restaurants WHERE name = $1';
    const result = await this.query<Restaurant>(query, [name]);
    return result.rows[0] || null;
  }

  async findByEmail(email: string): Promise<Restaurant | null> {
    const query = 'SELECT * FROM restaurants WHERE email = $1';
    const result = await this.query<Restaurant>(query, [email]);
    return result.rows[0] || null;
  }

  async searchByName(searchTerm: string): Promise<Restaurant[]> {
    const query = 'SELECT * FROM restaurants WHERE name ILIKE $1 ORDER BY name';
    const result = await this.query<Restaurant>(query, [`%${searchTerm}%`]);
    return result.rows;
  }
}