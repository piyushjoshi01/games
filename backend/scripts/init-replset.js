const { MongoClient } = require('mongodb');
const port = process.argv[2] || '27018';
(async () => {
  const c = new MongoClient(`mongodb://127.0.0.1:${port}/?directConnection=true`, { serverSelectionTimeoutMS: 15000 });
  await c.connect();
  try {
    await c.db('admin').command({ replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
    console.log('replica set initiated');
  } catch (e) {
    if (e.codeName !== 'AlreadyInitialized') throw e;
    console.log('replica set already initiated');
  }
  for (let i = 0; i < 30; i++) {
    const h = await c.db('admin').command({ hello: 1 });
    if (h.isWritablePrimary) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  await c.close();
})().catch((e) => { console.error(e); process.exit(1); });
