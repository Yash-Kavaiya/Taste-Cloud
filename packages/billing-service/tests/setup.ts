// Mock database connection for tests
jest.mock('@restaurant/shared', () => ({
  ...jest.requireActual('@restaurant/shared'),
  DatabaseConnection: jest.fn().mockImplementation(() => ({
    connect: jest.fn(),
    disconnect: jest.fn(),
    query: jest.fn(),
    transaction: jest.fn(),
    healthCheck: jest.fn().mockResolvedValue(true)
  }))
}));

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