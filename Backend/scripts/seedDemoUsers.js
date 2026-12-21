import mongoose from 'mongoose';
import { assertEnv } from '../config/env.js';
import { connectDB } from '../config/db.js';
import Admin from '../models/Admin.js';
import PA from '../models/PA.js';

const DEMO_ADMIN = {
  name: 'Demo Admin',
  email: 'demo.admin@kmmcollege.com',
  password: 'DemoAdmin@123',
};

const DEMO_PA = {
  name: 'Demo PA',
  username: 'demo.pa',
  password: 'DemoPA123',
};

try {
  assertEnv();
  await connectDB();

  let admin = await Admin.findOne({ email: DEMO_ADMIN.email });
  if (!admin) {
    admin = await Admin.create({ ...DEMO_ADMIN, isActive: true });
    console.log(`Demo Admin created: ${admin.email}`);
  } else {
    admin.isActive = true;
    admin.password = DEMO_ADMIN.password;
    await admin.save();
    console.log(`Demo Admin updated: ${admin.email}`);
  }

  let pa = await PA.findOne({ username: DEMO_PA.username });
  if (!pa) {
    pa = await PA.create({ ...DEMO_PA, isActive: true });
    console.log(`Demo PA created: ${pa.username}`);
  } else {
    pa.isActive = true;
    pa.password = DEMO_PA.password;
    await pa.save();
    console.log(`Demo PA updated: ${pa.username}`);
  }
} catch (err) {
  console.error('Failed to seed demo users:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
