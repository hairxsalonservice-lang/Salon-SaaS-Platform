const mongoose = require('mongoose');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const dayjs = require('dayjs');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { app } = require('../src/app');
const BookingIntent = require('../src/models/bookingIntent.model');
const Notification = require('../src/models/notification.model');
const Appointment = require('../src/models/appointment.model');
const User = require('../src/models/user.model');
const Role = require('../src/models/role.model');
const Permission = require('../src/models/permission.model');
const Salon = require('../src/models/salon.model');
const Branch = require('../src/models/branch.model');
const Service = require('../src/models/service.model');
const Slot = require('../src/models/slot.model');
const {
  runBookingReminderSweep,
} = require('../src/services/bookingIntent.service');

jest.setTimeout(180000);

let mongoServer;

let roles = {};
let salon;
let otherSalon;
let branch;
let staff;
let customer;
let service;
let slot;
let date;

const tokenFor = (user, role) =>
  jwt.sign(
    {
      userId: String(user._id),
      role,
      tokenVersion: user.tokenVersion ?? 0,
    },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: '15m' },
  );

const asCustomer = () => tokenFor(customer, 'customer');
const asStaff = () => tokenFor(staff, 'staff');
const auth = (token) => ({ Authorization: `Bearer ${token}` });

const saveIntent = (body, token = asCustomer()) =>
  request(app)
    .post('/api/v1/appointments/intent')
    .set(auth(token))
    .send(body);

const makeAppointment = (overrides = {}) =>
  Appointment.create({
    salonId: salon._id,
    branchId: branch._id,
    customerId: customer._id,
    staffId: staff._id,
    serviceId: service._id,
    services: [service._id],
    slotId: new mongoose.Types.ObjectId(),
    date: dayjs(date).subtract(1, 'day').format('YYYY-MM-DD'),
    startTime: '10:00',
    endTime: '11:00',
    pricePaid: service.price,
    status: 'CONFIRMED',
    source: 'APP',
    ...overrides,
  });

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({ binary: { version: '6.0.6' } });
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  await Promise.all([
    BookingIntent.deleteMany({}),
    Notification.deleteMany({}),
    Appointment.deleteMany({}),
    Slot.deleteMany({}),
    Service.deleteMany({}),
    Branch.deleteMany({}),
    Salon.deleteMany({}),
    User.deleteMany({}),
    Role.deleteMany({}),
    Permission.deleteMany({}),
  ]);

  const permissions = await Permission.insertMany([
    { resource: 'appointment', action: 'create', description: 'Book' },
    { resource: 'appointment', action: 'read', description: 'Read' },
  ]);
  const permissionIds = permissions.map((p) => p._id);

  const [ownerRole, staffRole, customerRole] = await Promise.all([
    Role.create({ name: 'owner', permissions: permissionIds }),
    Role.create({ name: 'staff', permissions: permissionIds }),
    Role.create({ name: 'customer', permissions: permissionIds }),
  ]);
  roles = { ownerRole, staffRole, customerRole };

  const owner = await User.create({
    name: 'Owner',
    email: 'owner@example.com',
    phone: '+91-9000000101',
    role: ownerRole._id,
    isActive: true,
  });

  salon = await Salon.create({
    name: 'Intent Salon',
    owner: owner._id,
    contactEmail: 'salon@example.com',
  });
  otherSalon = await Salon.create({
    name: 'Other Intent Salon',
    owner: owner._id,
  });

  branch = await Branch.create({
    salonId: salon._id,
    name: 'Main Branch',
    address: {
      street: '1 Main Road',
      city: 'Bhubaneswar',
      state: 'Odisha',
      pincode: '751001',
    },
    contactPhone: '+91-9000000102',
  });

  staff = await User.create({
    name: 'Staff',
    email: 'staff@example.com',
    phone: '+91-9000000103',
    role: staffRole._id,
    salonId: salon._id,
    branchId: branch._id,
    isActive: true,
  });
  customer = await User.create({
    name: 'Intent Customer',
    email: 'customer@example.com',
    phone: '+91-9876500100',
    role: customerRole._id,
    isActive: true,
    isEmailVerified: true,
  });

  service = await Service.create({
    branchId: branch._id,
    salonId: salon._id,
    name: 'Haircut',
    category: 'hair',
    price: 50000,
    durationMinutes: 60,
    eligibleStaff: [staff._id],
    isActive: true,
  });

  date = dayjs().add(3, 'day').format('YYYY-MM-DD');

  slot = await Slot.create({
    salonId: salon._id,
    branchId: branch._id,
    staffId: staff._id,
    date,
    startTime: '10:00',
    endTime: '11:00',
    status: 'AVAILABLE',
  });
});

describe('Abandoned booking intents', () => {
  test('selecting a slot holds it and creates an active intent', async () => {
    const res = await saveIntent({
      slotId: slot._id,
      serviceIds: [service._id],
    });

    expect(res.status).toBe(200);
    const intent = res.body.data.intent;
    expect(intent).toBeTruthy();
    expect(String(intent.customerId)).toBe(String(customer._id));
    expect(String(intent.slotId)).toBe(String(slot._id));
    expect(intent.status).toBe('ACTIVE');

    const held = await Slot.findById(slot._id);
    expect(held.status).toBe('RESERVED');
    expect(String(held.reservedBy)).toBe(String(customer._id));
  });

  test('the active intent can be fetched and cleared', async () => {
    await saveIntent({ slotId: slot._id, serviceIds: [service._id] });

    const fetched = await request(app)
      .get('/api/v1/appointments/intent')
      .set(auth(asCustomer()));

    expect(fetched.status).toBe(200);
    expect(fetched.body.data.intent).toBeTruthy();

    const cleared = await request(app)
      .delete('/api/v1/appointments/intent')
      .set(auth(asCustomer()));

    expect(cleared.status).toBe(200);
    expect(cleared.body.data.cleared).toBe(true);

    const released = await Slot.findById(slot._id);
    expect(released.status).toBe('AVAILABLE');
    expect(released.reservedBy).toBeNull();

    const intent = await BookingIntent.findOne({ customerId: customer._id });
    expect(intent.status).toBe('CANCELLED');
  });

  test('staff cannot use the customer intent endpoint', async () => {
    const res = await saveIntent(
      { slotId: slot._id, serviceIds: [service._id] },
      asStaff(),
    );

    expect(res.status).toBe(403);
    expect(await BookingIntent.countDocuments()).toBe(0);
  });

  test('the sweep sends one reminder after the delay', async () => {
    await saveIntent({ slotId: slot._id, serviceIds: [service._id] });
    await BookingIntent.updateOne(
      { customerId: customer._id },
      { $set: { remindAt: dayjs().subtract(1, 'minute').toDate() } },
    );

    const stats = await runBookingReminderSweep();

    expect(stats.reminded).toBe(1);
    const intent = await BookingIntent.findOne({ customerId: customer._id });
    expect(intent.status).toBe('REMINDED');
    expect(intent.remindedAt).toBeTruthy();

    const held = await Slot.findById(slot._id);
    expect(held.status).toBe('RESERVED');

    const notifications = await Notification.find({
      recipientId: customer._id,
      type: 'booking.reminder',
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0].data.type).toBe('booking.reminder');
    expect(notifications[0].data.slotId).toBe(String(slot._id));

    const second = await runBookingReminderSweep();
    expect(second.reminded).toBe(0);
  });

  test('a booking made elsewhere suppresses the reminder and releases the hold', async () => {
    await saveIntent({ slotId: slot._id, serviceIds: [service._id] });
    await BookingIntent.updateOne(
      { customerId: customer._id },
      { $set: { remindAt: dayjs().subtract(1, 'minute').toDate() } },
    );

    await makeAppointment({ salonId: otherSalon._id });

    const stats = await runBookingReminderSweep();

    expect(stats.suppressed).toBe(1);
    const intent = await BookingIntent.findOne({ customerId: customer._id });
    expect(intent.status).toBe('SUPPRESSED');
    expect(intent.suppressionReason).toBe('already_booked');

    const released = await Slot.findById(slot._id);
    expect(released.status).toBe('AVAILABLE');
  });

  test('booking the held slot converts the intent', async () => {
    await saveIntent({ slotId: slot._id, serviceIds: [service._id] });

    const res = await request(app)
      .post('/api/v1/appointments')
      .set(auth(asCustomer()))
      .send({ slotId: slot._id, serviceIds: [service._id] });

    expect(res.status).toBe(201);

    const intent = await BookingIntent.findOne({ customerId: customer._id });
    expect(intent.status).toBe('CONVERTED');
    expect(String(intent.convertedAppointmentId)).toBe(
      String(res.body.data.appointment._id),
    );

    const booked = await Slot.findById(slot._id);
    expect(booked.status).toBe('BOOKED');
  });

  test('a slot held by another customer is rejected', async () => {
    await saveIntent({ slotId: slot._id, serviceIds: [service._id] });

    const otherCustomer = await User.create({
      name: 'Other Customer',
      email: 'other@example.com',
      phone: '+91-9876500101',
      role: roles.customerRole._id,
      isActive: true,
      isEmailVerified: true,
    });

    const res = await saveIntent(
      { slotId: slot._id, serviceIds: [service._id] },
      tokenFor(otherCustomer, 'customer'),
    );

    expect(res.status).toBe(409);
    expect(await BookingIntent.countDocuments()).toBe(1);
  });
});
