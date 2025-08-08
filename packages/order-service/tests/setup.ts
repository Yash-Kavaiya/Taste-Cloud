// Mock database connection for tests
jest.mock('@restaurant/shared', () => {
  const actual = jest.requireActual('@restaurant/shared');
  
  return {
    ...actual,
    DatabaseConnection: jest.fn().mockImplementation(() => ({
      query: jest.fn(),
      transaction: jest.fn(),
      getPool: jest.fn()
    }))
  };
});

// Global test timeout
jest.setTimeout(10000);

// Suppress console logs during tests unless explicitly needed
global.console = {
  ...console,
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
};