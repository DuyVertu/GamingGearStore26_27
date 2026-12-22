export default {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['**/tests/**/*.test.js'],
  collectCoverageFrom: [
    'src/app.js',
    'src/controllers/**/*.js',
    'src/middlewares/**/*.js',
    'src/models/**/*.js',
    'src/routes/**/*.js',
    'src/utils/**/*.js',
  ],
  coverageDirectory: 'coverage',
  coverageThreshold: {
    global: {
      lines: 70,
    },
  },
  testTimeout: 30000,
};
