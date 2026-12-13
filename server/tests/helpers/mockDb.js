/**
 * Isolated in-memory Mongoose store for backend Jest + Supertest suites.
 * Exercises real Mongoose schema validation, bcrypt hashing, and JWT signing/verification
 * without connecting to or mutating production MongoDB Atlas data.
 */

const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../../models/User");
const Donation = require("../../models/Donation");
const Notification = require("../../models/Notification");

const store = {
  users: [],
  donations: [],
  notifications: []
};

function matchesFilter(doc, filter = {}) {
  return Object.entries(filter).every(([key, expected]) => {
    if (expected === undefined) return true;
    const actual = doc[key];
    if (
      expected &&
      typeof expected === "object" &&
      !Array.isArray(expected) &&
      !(expected instanceof Date) &&
      Object.prototype.hasOwnProperty.call(expected, "$gt")
    ) {
      if (actual === null || actual === undefined) return false;
      const actualDate = actual instanceof Date ? actual : new Date(actual);
      const boundDate = expected.$gt instanceof Date ? expected.$gt : new Date(expected.$gt);
      if (Number.isNaN(actualDate.getTime()) || Number.isNaN(boundDate.getTime())) return false;
      return actualDate.getTime() > boundDate.getTime();
    }
    if (expected === null) return actual === null || actual === undefined;
    if (actual === null || actual === undefined) return false;
    if (typeof expected === "boolean" || typeof expected === "number") {
      return actual === expected;
    }
    return String(actual) === String(expected);
  });
}

function applySelect(doc, selectSpec) {
  if (!doc || !selectSpec || typeof selectSpec !== "string") return doc;
  const tokens = selectSpec.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return doc;

  const isExclusion = tokens.every((t) => t.startsWith("-"));
  if (isExclusion) {
    const excluded = new Set(tokens.map((t) => t.slice(1)));
    const copy = { ...doc };
    excluded.forEach((field) => delete copy[field]);
    return copy;
  }

  const included = new Set(tokens.filter((t) => !t.startsWith("-")));
  const projected = { _id: doc._id };
  included.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(doc, field)) {
      projected[field] = doc[field];
    }
  });
  return projected;
}

function applyPopulate(doc, populateField, selectSpec) {
  if (!doc) return doc;
  const refId = doc[populateField];
  if (!refId) return doc;

  const idStr = typeof refId === "object" && refId._id ? String(refId._id) : String(refId);
  const userDoc = store.users.find((u) => String(u._id) === idStr);
  if (!userDoc) return doc;

  return {
    ...doc,
    [populateField]: applySelect({ ...userDoc }, selectSpec)
  };
}

function sortRecords(list, sortSpec = {}) {
  const entries = Object.entries(sortSpec);
  if (entries.length === 0) return list;

  return [...list].sort((a, b) => {
    for (const [field, dir] of entries) {
      const valA = a[field] instanceof Date ? a[field].getTime() : a[field];
      const valB = b[field] instanceof Date ? b[field].getTime() : b[field];
      if (valA === valB) continue;
      if (valA === undefined || valA === null) return 1;
      if (valB === undefined || valB === null) return -1;
      return (valA < valB ? -1 : 1) * (dir >= 0 ? 1 : -1);
    }
    return 0;
  });
}

function createChainableQuery(initialRows, isSingle = false, rejectError = null) {
  const state = {
    selectSpec: null,
    sortSpec: null,
    populates: []
  };

  function resolveRows() {
    if (rejectError) {
      throw rejectError;
    }
    if (isSingle) {
      if (!initialRows) return null;
      let doc = { ...initialRows };
      state.populates.forEach(([field, sel]) => {
        doc = applyPopulate(doc, field, sel);
      });
      if (state.selectSpec) {
        doc = applySelect(doc, state.selectSpec);
      }
      return doc;
    }

    let rows = initialRows.map((row) => ({ ...row }));
    if (state.sortSpec) {
      rows = sortRecords(rows, state.sortSpec);
    }
    rows = rows.map((row) => {
      let current = row;
      state.populates.forEach(([field, sel]) => {
        current = applyPopulate(current, field, sel);
      });
      if (state.selectSpec) {
        current = applySelect(current, state.selectSpec);
      }
      return current;
    });
    return rows;
  }

  const query = {
    select(spec) {
      state.selectSpec = spec;
      return query;
    },
    sort(spec) {
      state.sortSpec = spec;
      return query;
    },
    populate(field, sel) {
      state.populates.push([field, sel]);
      return query;
    },
    then(resolve, reject) {
      return Promise.resolve().then(resolveRows).then(resolve, reject);
    },
    catch(reject) {
      return Promise.resolve().then(resolveRows).catch(reject);
    }
  };

  return query;
}

function installMongooseMocks() {
  User.prototype.save = async function saveMockUser() {
    await this.validate();
    const emailNormalized = String(this.email).trim().toLowerCase();
    const duplicate = store.users.some((u) => String(u.email).toLowerCase() === emailNormalized);
    if (duplicate) {
      const err = new Error(`E11000 duplicate key error collection: users index: email_1 dup key: { email: "${emailNormalized}" }`);
      err.code = 11000;
      throw err;
    }

    const now = new Date();
    const plain = this.toObject();
    const record = {
      ...plain,
      _id: String(plain._id || new mongoose.Types.ObjectId()),
      createdAt: plain.createdAt || now,
      updatedAt: plain.updatedAt || now
    };
    store.users.push(record);
    this.createdAt = record.createdAt;
    this.updatedAt = record.updatedAt;
    return { ...record };
  };

  User.findOne = (filter = {}) => {
    const found = store.users.find((u) => matchesFilter(u, filter)) || null;
    return createChainableQuery(found, true);
  };

  User.findById = (id) => {
    if (id === null || id === undefined) {
      return createChainableQuery(null, true);
    }
    if (!mongoose.isValidObjectId(id)) {
      const castError = new mongoose.Error.CastError("ObjectId", id, "_id");
      return createChainableQuery(null, true, castError);
    }
    const found = store.users.find((u) => String(u._id) === String(id)) || null;
    return createChainableQuery(found, true);
  };

  User.find = (filter = {}) => {
    const rows = store.users.filter((u) => matchesFilter(u, filter));
    return createChainableQuery(rows, false);
  };

  User.countDocuments = async (filter = {}) => {
    return store.users.filter((u) => matchesFilter(u, filter)).length;
  };

  Donation.prototype.save = async function saveMockDonation() {
    await this.validate();
    const now = new Date();
    const plain = this.toObject();
    const record = {
      ...plain,
      _id: String(plain._id || new mongoose.Types.ObjectId()),
      donor: plain.donor ? String(plain.donor) : null,
      claimedBy: plain.claimedBy ? String(plain.claimedBy) : null,
      createdAt: plain.createdAt || now,
      updatedAt: plain.updatedAt || now
    };
    store.donations.push(record);
    this.createdAt = record.createdAt;
    this.updatedAt = record.updatedAt;
    return { ...record };
  };

  Donation.find = (filter = {}) => {
    const rows = store.donations.filter((d) => matchesFilter(d, filter));
    return createChainableQuery(rows, false);
  };

  Donation.findById = (id) => {
    const found = store.donations.find((d) => String(d._id) === String(id)) || null;
    return createChainableQuery(found, true);
  };

  Donation.findOneAndUpdate = (filter = {}, update = {}) => {
    const idx = store.donations.findIndex((d) => matchesFilter(d, filter));
    if (idx === -1) {
      return createChainableQuery(null, true);
    }
    const patch = update.$set ? { ...update.$set } : {};
    if (patch.claimedBy) patch.claimedBy = String(patch.claimedBy);
    if (patch.donor) patch.donor = String(patch.donor);

    const updated = {
      ...store.donations[idx],
      ...patch,
      updatedAt: new Date()
    };
    store.donations[idx] = updated;
    return createChainableQuery(updated, true);
  };

  Donation.countDocuments = async (filter = {}) => {
    return store.donations.filter((d) => matchesFilter(d, filter)).length;
  };

  Notification.findOne = (filter = {}) => {
    const found = store.notifications.find((n) => matchesFilter(n, filter)) || null;
    return createChainableQuery(found, true);
  };

  Notification.create = async (docData) => {
    const doc = new Notification(docData);
    await doc.validate();
    const plain = doc.toObject();

    if (plain.dedupeKey && store.notifications.some((n) => n.dedupeKey === plain.dedupeKey)) {
      const err = new Error("E11000 duplicate key error on dedupeKey");
      err.code = 11000;
      throw err;
    }

    const now = new Date();
    const record = {
      ...plain,
      _id: String(plain._id || new mongoose.Types.ObjectId()),
      recipient: String(plain.recipient),
      relatedDonation: plain.relatedDonation ? String(plain.relatedDonation) : null,
      createdAt: now,
      updatedAt: now
    };
    store.notifications.push(record);
    return { ...record };
  };

  Notification.find = (filter = {}) => {
    const rows = store.notifications.filter((n) => matchesFilter(n, filter));
    return createChainableQuery(rows, false);
  };

  Notification.findById = (id) => {
    const found = store.notifications.find((n) => String(n._id) === String(id)) || null;
    return createChainableQuery(found, true);
  };

  Notification.findOneAndUpdate = (filter = {}, update = {}) => {
    const idx = store.notifications.findIndex((n) => matchesFilter(n, filter));
    if (idx === -1) {
      return createChainableQuery(null, true);
    }
    const updated = {
      ...store.notifications[idx],
      ...(update.$set || {}),
      updatedAt: new Date()
    };
    store.notifications[idx] = updated;
    return createChainableQuery(updated, true);
  };

  Notification.countDocuments = async (filter = {}) => {
    return store.notifications.filter((n) => matchesFilter(n, filter)).length;
  };

  Notification.updateMany = async (filter = {}, update = {}) => {
    let modifiedCount = 0;
    store.notifications = store.notifications.map((n) => {
      if (matchesFilter(n, filter)) {
        modifiedCount += 1;
        return { ...n, ...(update.$set || {}), updatedAt: new Date() };
      }
      return n;
    });
    return { modifiedCount };
  };
}

function resetMockDb() {
  store.users.length = 0;
  store.donations.length = 0;
  store.notifications.length = 0;
}

async function seedUser(overrides = {}) {
  const id = String(overrides._id || new mongoose.Types.ObjectId());
  const rawPassword = overrides.rawPassword || "Pass@1234";
  const hashedPassword = overrides.password || (await bcrypt.hash(rawPassword, 4));
  const now = new Date();

  const user = {
    _id: id,
    name: overrides.name || "Test User",
    email: String(overrides.email || `user_${id.slice(-6)}@example.com`).toLowerCase(),
    password: hashedPassword,
    role: overrides.role || "donor",
    phone: overrides.phone || "9876543210",
    address: overrides.address || "123 Food Rescue Way",
    createdAt: overrides.createdAt || now,
    updatedAt: overrides.updatedAt || now
  };
  store.users.push(user);
  return { ...user, rawPassword };
}

function seedDonation(overrides = {}) {
  const id = String(overrides._id || new mongoose.Types.ObjectId());
  const now = new Date();
  const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const donation = {
    _id: id,
    title: overrides.title || "Surplus Bakery Pack",
    category: overrides.category || "bakery",
    quantity: overrides.quantity || "10 Boxes",
    expiry: Object.prototype.hasOwnProperty.call(overrides, "expiry") ? overrides.expiry : futureExpiry,
    description: overrides.description || "Freshly baked bread boxes ready for pickup.",
    pickupLocation: overrides.pickupLocation || "45 Baker Street",
    pickupInstructions: overrides.pickupInstructions || "Ask at the front counter.",
    status: overrides.status || "available",
    donor: overrides.donor ? String(overrides.donor) : String(new mongoose.Types.ObjectId()),
    donorName: overrides.donorName || "Seed Donor",
    claimedBy: overrides.claimedBy ? String(overrides.claimedBy) : null,
    claimedByName: overrides.claimedByName || "",
    claimedAt: overrides.claimedAt || null,
    completedAt: overrides.completedAt || null,
    cancelledAt: overrides.cancelledAt || null,
    imageUrl: overrides.imageUrl || "",
    createdAt: overrides.createdAt || now,
    updatedAt: overrides.updatedAt || now
  };
  store.donations.push(donation);
  return { ...donation };
}

function issueTestToken(user) {
  return jwt.sign(
    { id: String(user._id), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );
}

function getDbSnapshot() {
  return {
    users: store.users.map((u) => ({ ...u })),
    donations: store.donations.map((d) => ({ ...d })),
    notifications: store.notifications.map((n) => ({ ...n }))
  };
}

module.exports = {
  installMongooseMocks,
  resetMockDb,
  seedUser,
  seedDonation,
  issueTestToken,
  getDbSnapshot
};
