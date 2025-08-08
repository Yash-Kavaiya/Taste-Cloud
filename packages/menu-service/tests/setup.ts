import { DatabaseConnection } from '@restaurant/shared';

// Mock database connection for tests
jest.mock('@restaurant/shared', () => {
  const originalModule = jest.requireActual('@restaurant/shared');
  
  return {
    ...originalModule,
    DatabaseConnection: jest.fn().mockImplementation(() => ({
      connect: jest.fn().mockResolvedValue(undefined),
      disconnect: jest.fn().mockResolvedValue(undefined),
      query: jest.fn(),
      transaction: jest.fn(),
      getPool: jest.fn().mockReturnValue({
        query: jest.fn()
      })
    }))
  };
});

// Global test setup
beforeAll(async () => {
  // Setup test environment
});

afterAll(async () => {
  // Cleanup test environment
});

beforeEach(() => {
  // Reset mocks before each test
  jest.clearAllMocks();
});

afterEach(() => {
  // Cleanup after each test
});