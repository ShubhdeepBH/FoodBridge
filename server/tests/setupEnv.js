/**
 * Environment setup executed by Jest before any application module is loaded.
 * Ensures tests never read production .env files or connect to production MongoDB Atlas.
 */
process.env.NODE_ENV = "test";
delete process.env.MONGODB_URI;
process.env.JWT_SECRET = "foodbridge-jest-isolated-test-secret";
process.env.JWT_EXPIRES_IN = "1h";
