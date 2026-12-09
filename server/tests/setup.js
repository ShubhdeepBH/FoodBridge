/**
 * Jest setupFilesAfterEnv hook: installs isolated Mongoose mocks before tests run
 * and resets all in-memory test data before and after every test case.
 */

const mongoose = require("mongoose");
const { installMongooseMocks, resetMockDb } = require("./helpers/mockDb");

mongoose.connect = () => {
  throw new Error("Tests must not connect to MongoDB Atlas.");
};

installMongooseMocks();

beforeEach(() => {
  resetMockDb();
});

afterEach(() => {
  resetMockDb();
});
