// Seeds Grainger's 11 group rooms and the demo accounts from README.md.
//
//   npm run seed              insert missing rooms/users (safe to re-run; keeps existing data)
//   npm run seed -- --history add historical samples to an initialized development database
//   npm run seed -- --reset   DROP the whole database first, then seed
//
// Room numbers, floors and features are placeholders (PROGRESS.md Q3): check them against LibCal.
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { env, assertEnv } from './config/env.js';
import { connectDB, disconnectDB } from './db.js';
import { User, Room, Booking, WaitlistEntry, Notification, Settings } from './models/index.js';
import { seedBookingHistory } from './seedBookingHistory.js';
import { randomRoomCode } from './utils/codes.js';

const BUILDING = 'Grainger Engineering Library';

// 7 × 4-person, 4 × 8-person (SPEC §3.2)
const ROOMS = [
  { name: 'Room 201', floor: 2, capacity: 4, features: ['Whiteboard', 'Display'] },
  { name: 'Room 202', floor: 2, capacity: 4, features: ['Whiteboard', 'Power outlets'] },
  { name: 'Room 203', floor: 2, capacity: 8, features: ['Whiteboard', 'Display', 'Power outlets'] },
  { name: 'Room 204', floor: 2, capacity: 4, features: ['Display', 'Power outlets'] },
  { name: 'Room 301', floor: 3, capacity: 4, features: ['Whiteboard', 'Power outlets'] },
  { name: 'Room 302', floor: 3, capacity: 4, features: ['Whiteboard', 'Display'] },
  { name: 'Room 305', floor: 3, capacity: 8, features: ['Display', 'Whiteboard'] },
  { name: 'Room 307', floor: 3, capacity: 8, features: ['Whiteboard', 'Display', 'Power outlets'] },
  { name: 'Room 401', floor: 4, capacity: 4, features: ['Whiteboard'] },
  { name: 'Room 402', floor: 4, capacity: 4, features: ['Whiteboard', 'Power outlets'] },
  { name: 'Room 404', floor: 4, capacity: 8, features: ['Display', 'Power outlets'] },
];

const DEMO_PASSWORD = 'openroom-demo';
const DEMO_USERS = [
  { name: 'Demo Student 1', email: 'demo.student1@illinois.edu', role: 'student' },
  { name: 'Demo Student 2', email: 'demo.student2@illinois.edu', role: 'student' },
  { name: 'Demo Student 3', email: 'demo.student3@illinois.edu', role: 'student' },
  { name: 'Demo Staff', email: 'demo.staff@illinois.edu', role: 'staff' },
];

async function seedRooms() {
  const usedCodes = new Set((await Room.find({}, 'checkinCode').lean()).map((r) => r.checkinCode));
  const newCode = () => {
    let c;
    do c = randomRoomCode();
    while (usedCodes.has(c));
    usedCodes.add(c);
    return c;
  };

  let created = 0;
  for (const r of ROOMS) {
    const res = await Room.updateOne(
      { building: BUILDING, name: r.name },
      {
        $set: { floor: r.floor, capacity: r.capacity, features: r.features, active: true },
        // Never change an existing room's code: it is printed on the door.
        $setOnInsert: { building: BUILDING, name: r.name, checkinCode: newCode(), openHour: 8, closeHour: 22 },
      },
      { upsert: true, runValidators: true },
    );
    created += res.upsertedCount;
  }
  return created;
}

async function seedUsers() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  let created = 0;
  for (const u of DEMO_USERS) {
    const email = u.email.toLowerCase();
    const role = u.role === 'staff' || env.STAFF_EMAILS.includes(email) ? 'staff' : 'student';
    const res = await User.updateOne(
      { email },
      {
        $set: { name: u.name, role, emailVerified: true, isDemo: true },
        $setOnInsert: { email, netid: email.split('@')[0], passwordHash },
      },
      { upsert: true, runValidators: true },
    );
    created += res.upsertedCount;
  }
  return created;
}

async function main() {
  const reset = process.argv.includes('--reset');
  const history = process.argv.includes('--history');
  if (history && reset) throw new Error('Run --history separately from --reset.');
  assertEnv(['MONGODB_URI']);
  await connectDB();

  if (history) {
    if (env.isProd || mongoose.connection.name === 'openroom') {
      throw new Error('Historical samples are for development databases.');
    }
    const inserted = await seedBookingHistory();
    console.log(`[seed] historical bookings: ${inserted} new`);
    return;
  }

  if (reset) {
    console.log(`[seed] --reset: dropping database "${mongoose.connection.name}"`);
    await mongoose.connection.dropDatabase();
  }

  // Build every index declared in the schemas (incl. the partial unique booking index) before inserting.
  for (const Model of [User, Room, Booking, WaitlistEntry, Notification, Settings]) {
    await Model.createCollection().catch(() => {});
    await Model.syncIndexes();
  }

  const rooms = await seedRooms();
  const users = await seedUsers();
  await Settings.getGlobal();

  const [roomCount, userCount] = await Promise.all([Room.countDocuments(), User.countDocuments({ isDemo: true })]);
  console.log(`[seed] rooms: ${roomCount} total (${rooms} new) · demo users: ${userCount} total (${users} new)`);
  console.log(`[seed] demo password: ${DEMO_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error('[seed] failed:', err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
