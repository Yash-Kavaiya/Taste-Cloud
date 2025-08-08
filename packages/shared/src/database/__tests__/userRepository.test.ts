import { UserRepository } from '../repositories/userRepository';
import { DatabaseConnection } from '../config';
import { UserRole } from '../../types/database';
import { createTestDatabase, cleanupDatabase, setupTestData, mockRestaurant, mockUser } from './setup';

describe('UserRepository', () => {
  let db: DatabaseConnection;
  let userRepository: UserRepository;

  beforeAll(async () => {
    db = createTestDatabase();
    await db.connect();
    userRepository = new UserRepository(db);
  });

  afterAll(async () => {
    await db.disconnect();
  });

  beforeEach(async () => {
    await cleanupDatabase(db);
    await setupTestData(db);
  });

  describe('create', () => {
    it('should create a new user', async () => {
      const userData = {
        restaurantId: mockRestaurant.id,
        email: 'newuser@example.com',
        passwordHash: 'hashedpassword',
        firstName: 'Jane',
        lastName: 'Smith',
        role: UserRole.STAFF,
        phone: '+1987654321'
      };

      const user = await userRepository.create(userData);

      expect(user).toBeDefined();
      expect(user.email).toBe(userData.email);
      expect(user.firstName).toBe(userData.firstName);
      expect(user.lastName).toBe(userData.lastName);
      expect(user.role).toBe(userData.role);
      expect(user.isActive).toBe(true);
      expect(user.id).toBeDefined();
    });

    it('should create user with default isActive true', async () => {
      const userData = {
        restaurantId: mockRestaurant.id,
        email: 'defaultuser@example.com',
        passwordHash: 'hashedpassword',
        firstName: 'Default',
        lastName: 'User',
        role: UserRole.CASHIER
      };

      const user = await userRepository.create(userData);
      expect(user.isActive).toBe(true);
    });
  });

  describe('findByEmail', () => {
    it('should find user by email', async () => {
      const user = await userRepository.findByEmail(mockUser.email);
      
      expect(user).toBeDefined();
      expect(user?.email).toBe(mockUser.email);
      expect(user?.firstName).toBe(mockUser.firstName);
    });

    it('should return null for non-existent email', async () => {
      const user = await userRepository.findByEmail('nonexistent@example.com');
      expect(user).toBeNull();
    });
  });

  describe('findByRestaurant', () => {
    it('should find users by restaurant', async () => {
      const users = await userRepository.findByRestaurant(mockRestaurant.id);
      
      expect(users).toHaveLength(1);
      expect(users[0].restaurantId).toBe(mockRestaurant.id);
    });

    it('should filter by role', async () => {
      // Create another user with different role
      await userRepository.create({
        restaurantId: mockRestaurant.id,
        email: 'staff@example.com',
        passwordHash: 'hashedpassword',
        firstName: 'Staff',
        lastName: 'Member',
        role: UserRole.STAFF
      });

      const managers = await userRepository.findByRole(mockRestaurant.id, UserRole.MANAGER);
      const staff = await userRepository.findByRole(mockRestaurant.id, UserRole.STAFF);

      expect(managers).toHaveLength(1);
      expect(staff).toHaveLength(1);
      expect(managers[0].role).toBe(UserRole.MANAGER);
      expect(staff[0].role).toBe(UserRole.STAFF);
    });
  });

  describe('update', () => {
    it('should update user data', async () => {
      const updateData = {
        firstName: 'Updated',
        lastName: 'Name',
        phone: '+1111111111'
      };

      const updatedUser = await userRepository.update(mockUser.id, updateData);

      expect(updatedUser).toBeDefined();
      expect(updatedUser?.firstName).toBe(updateData.firstName);
      expect(updatedUser?.lastName).toBe(updateData.lastName);
      expect(updatedUser?.phone).toBe(updateData.phone);
      expect(updatedUser?.email).toBe(mockUser.email); // Should remain unchanged
    });
  });

  describe('deactivateUser', () => {
    it('should deactivate user', async () => {
      const deactivatedUser = await userRepository.deactivateUser(mockUser.id);
      
      expect(deactivatedUser).toBeDefined();
      expect(deactivatedUser?.isActive).toBe(false);
    });
  });

  describe('activateUser', () => {
    it('should activate user', async () => {
      // First deactivate
      await userRepository.deactivateUser(mockUser.id);
      
      // Then activate
      const activatedUser = await userRepository.activateUser(mockUser.id);
      
      expect(activatedUser).toBeDefined();
      expect(activatedUser?.isActive).toBe(true);
    });
  });

  describe('changePassword', () => {
    it('should change user password', async () => {
      const newPasswordHash = 'newhashedpassword';
      
      const updatedUser = await userRepository.changePassword(mockUser.id, newPasswordHash);
      
      expect(updatedUser).toBeDefined();
      expect(updatedUser?.passwordHash).toBe(newPasswordHash);
    });
  });

  describe('getUserStats', () => {
    it('should return user statistics', async () => {
      // Create users with different roles
      await userRepository.create({
        restaurantId: mockRestaurant.id,
        email: 'staff1@example.com',
        passwordHash: 'hash',
        firstName: 'Staff',
        lastName: 'One',
        role: UserRole.STAFF
      });

      await userRepository.create({
        restaurantId: mockRestaurant.id,
        email: 'staff2@example.com',
        passwordHash: 'hash',
        firstName: 'Staff',
        lastName: 'Two',
        role: UserRole.STAFF,
        isActive: false
      });

      const stats = await userRepository.getUserStats(mockRestaurant.id);

      expect(stats.total).toBe(3);
      expect(stats.active).toBe(2);
      expect(stats.byRole[UserRole.MANAGER]).toBe(1);
      expect(stats.byRole[UserRole.STAFF]).toBe(2);
      expect(stats.byRole[UserRole.CASHIER]).toBe(0);
      expect(stats.byRole[UserRole.KITCHEN]).toBe(0);
    });
  });

  describe('updateLastLogin', () => {
    it('should update last login timestamp', async () => {
      const beforeUpdate = new Date();
      
      await userRepository.updateLastLogin(mockUser.id);
      
      const updatedUser = await userRepository.findById(mockUser.id);
      expect(updatedUser?.lastLogin).toBeDefined();
      expect(updatedUser?.lastLogin!.getTime()).toBeGreaterThanOrEqual(beforeUpdate.getTime());
    });
  });
});