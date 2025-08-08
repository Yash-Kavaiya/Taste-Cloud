import { BaseRepository } from '../baseRepository';
import { DatabaseConnection } from '../config';
import { createTestDatabase, cleanupDatabase, setupTestData, mockRestaurant } from './setup';

// Create a concrete implementation for testing
class TestRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'restaurants');
  }
}

describe('BaseRepository', () => {
  let db: DatabaseConnection;
  let repository: TestRepository;

  beforeAll(async () => {
    db = createTestDatabase();
    await db.connect();
    repository = new TestRepository(db);
  });

  afterAll(async () => {
    await db.disconnect();
  });

  beforeEach(async () => {
    await cleanupDatabase(db);
    await setupTestData(db);
  });

  describe('findById', () => {
    it('should find entity by id', async () => {
      const restaurant = await repository.findById(mockRestaurant.id);
      
      expect(restaurant).toBeDefined();
      expect(restaurant.id).toBe(mockRestaurant.id);
      expect(restaurant.name).toBe(mockRestaurant.name);
    });

    it('should return null for non-existent id', async () => {
      const restaurant = await repository.findById('non-existent-id');
      expect(restaurant).toBeNull();
    });
  });

  describe('findAll', () => {
    it('should find all entities', async () => {
      const restaurants = await repository.findAll();
      
      expect(restaurants).toHaveLength(1);
      expect(restaurants[0].id).toBe(mockRestaurant.id);
    });

    it('should find entities with conditions', async () => {
      const restaurants = await repository.findAll({ name: mockRestaurant.name });
      
      expect(restaurants).toHaveLength(1);
      expect(restaurants[0].name).toBe(mockRestaurant.name);
    });

    it('should return empty array for non-matching conditions', async () => {
      const restaurants = await repository.findAll({ name: 'Non-existent Restaurant' });
      expect(restaurants).toHaveLength(0);
    });
  });

  describe('create', () => {
    it('should create new entity', async () => {
      const newRestaurantData = {
        name: 'New Restaurant',
        address: '456 New St',
        phone: '+1987654321',
        email: 'new@restaurant.com',
        tax_rate: 0.10,
        currency: 'EUR',
        timezone: 'Europe/London'
      };

      const restaurant = await repository.create(newRestaurantData);

      expect(restaurant).toBeDefined();
      expect(restaurant.name).toBe(newRestaurantData.name);
      expect(restaurant.address).toBe(newRestaurantData.address);
      expect(restaurant.id).toBeDefined();
    });
  });

  describe('update', () => {
    it('should update existing entity', async () => {
      const updateData = {
        name: 'Updated Restaurant Name',
        phone: '+1111111111'
      };

      const updatedRestaurant = await repository.update(mockRestaurant.id, updateData);

      expect(updatedRestaurant).toBeDefined();
      expect(updatedRestaurant?.name).toBe(updateData.name);
      expect(updatedRestaurant?.phone).toBe(updateData.phone);
      expect(updatedRestaurant?.email).toBe(mockRestaurant.email); // Should remain unchanged
    });

    it('should return null for non-existent id', async () => {
      const result = await repository.update('non-existent-id', { name: 'Test' });
      expect(result).toBeNull();
    });
  });

  describe('delete', () => {
    it('should delete existing entity', async () => {
      const deleted = await repository.delete(mockRestaurant.id);
      expect(deleted).toBe(true);

      const restaurant = await repository.findById(mockRestaurant.id);
      expect(restaurant).toBeNull();
    });

    it('should return false for non-existent id', async () => {
      const deleted = await repository.delete('non-existent-id');
      expect(deleted).toBe(false);
    });
  });

  describe('exists', () => {
    it('should return true for existing entity', async () => {
      const exists = await repository.exists({ id: mockRestaurant.id });
      expect(exists).toBe(true);
    });

    it('should return false for non-existent entity', async () => {
      const exists = await repository.exists({ id: 'non-existent-id' });
      expect(exists).toBe(false);
    });
  });

  describe('count', () => {
    it('should count all entities', async () => {
      const count = await repository.count();
      expect(count).toBe(1);
    });

    it('should count entities with conditions', async () => {
      const count = await repository.count({ name: mockRestaurant.name });
      expect(count).toBe(1);
    });

    it('should return 0 for non-matching conditions', async () => {
      const count = await repository.count({ name: 'Non-existent' });
      expect(count).toBe(0);
    });
  });

  describe('findWithPagination', () => {
    it('should return paginated results', async () => {
      // Create additional restaurants for pagination testing
      await repository.create({
        name: 'Restaurant 2',
        address: '789 Test Ave',
        email: 'test2@restaurant.com'
      });

      await repository.create({
        name: 'Restaurant 3',
        address: '101 Test Blvd',
        email: 'test3@restaurant.com'
      });

      const result = await repository.findWithPagination({}, { page: 1, limit: 2 });

      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(3);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(2);
      expect(result.totalPages).toBe(2);
    });

    it('should handle empty results', async () => {
      const result = await repository.findWithPagination({ name: 'Non-existent' });

      expect(result.data).toHaveLength(0);
      expect(result.total).toBe(0);
      expect(result.totalPages).toBe(0);
    });
  });

  describe('buildWhereClause', () => {
    it('should build where clause with single condition', async () => {
      const { whereClause, values } = (repository as any).buildWhereClause({ name: 'Test' });
      
      expect(whereClause).toBe('WHERE name = $1');
      expect(values).toEqual(['Test']);
    });

    it('should build where clause with multiple conditions', async () => {
      const { whereClause, values } = (repository as any).buildWhereClause({ 
        name: 'Test', 
        email: 'test@example.com' 
      });
      
      expect(whereClause).toBe('WHERE name = $1 AND email = $2');
      expect(values).toEqual(['Test', 'test@example.com']);
    });

    it('should handle array conditions (IN clause)', async () => {
      const { whereClause, values } = (repository as any).buildWhereClause({ 
        id: ['1', '2', '3'] 
      });
      
      expect(whereClause).toBe('WHERE id IN ($1, $2, $3)');
      expect(values).toEqual(['1', '2', '3']);
    });

    it('should return empty clause for no conditions', async () => {
      const { whereClause, values } = (repository as any).buildWhereClause({});
      
      expect(whereClause).toBe('');
      expect(values).toEqual([]);
    });
  });
});