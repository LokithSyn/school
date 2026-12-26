// Runs the app on a temporary in-memory MongoDB. All data is lost when it stops.
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const { randomBytes } = require('crypto');

(async () => {
  const mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 90000 } });
  process.env.MONGODB_URI = mongo.getUri('smartclass');
  process.env.ADMIN_EMAIL = 'admin@demo.local';
  process.env.ADMIN_PASSWORD = randomBytes(9).toString('base64url');
  console.log(`\nDemo login: ${process.env.ADMIN_EMAIL} / ${process.env.ADMIN_PASSWORD}`);
  console.log(`Open http://localhost:${process.env.PORT || 3000}\n`);
  require('../dist/main.js');
})();
