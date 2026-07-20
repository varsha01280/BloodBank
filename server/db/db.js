import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const useMongo = !!process.env.MONGODB_URI;

// Define schemas in case we are using MongoDB
let UserModel;
let EmergencyRequestModel;
let NotificationLogModel;
let CampModel;

if (useMongo) {
  console.log('Database: MongoDB detected in environment. Initializing Mongoose...');
  
  const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    phone: { type: String, required: true },
    password: { type: String, required: true },
    bloodGroup: { type: String, required: true },
    age: { type: Number, required: true },
    gender: { type: String, required: true },
    weight: { type: Number, required: true },
    lastDonationDate: { type: String, default: '' },
    isAvailable: { type: Boolean, default: true },
    role: { type: String, default: 'donor' }, // 'donor', 'hospital', or 'admin'
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true }
    },
    city: { type: String, default: '' },               // hospitals: city name for search
    verified: { type: Boolean, default: false },        // hospitals/donors: admin-verified badge
    bloodInventory: { type: mongoose.Schema.Types.Mixed, default: {} }, // hospitals: { 'O-': 4, 'A+': 12, ... }
    eligibility: { type: mongoose.Schema.Types.Mixed, default: null }  // donors: { answers, passed, reasons }
  }, { timestamps: true });

  const emergencyRequestSchema = new mongoose.Schema({
    hospitalName: { type: String, required: true },
    bloodGroup: { type: String, required: true },
    unitsRequired: { type: Number, required: true },
    emergencyLevel: { type: String, required: true }, // 'Low', 'Medium', 'Critical'
    status: { type: String, default: 'pending' }, // 'pending', 'active', 'fulfilled', 'closed'
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true }
    },
    acceptedBy: [{ type: String }], // Array of User IDs
    notifiedDonors: [{ type: String }], // Array of User IDs notified
    currentRadius: { type: Number, default: 10 }, // current search radius in km
    timerStartedAt: { type: Date, default: Date.now },
    raisedBy: { type: String, default: 'hospital' }, // 'hospital' or 'guest'
    requesterName: { type: String, default: '' },     // guest requests: who is asking
    requesterPhone: { type: String, default: '' },
    patientName: { type: String, default: '' },
    reason: { type: String, default: '' }              // e.g. 'Accident', 'Surgery'
  }, { timestamps: true });

  const campSchema = new mongoose.Schema({
    name: { type: String, required: true },
    city: { type: String, required: true },
    date: { type: String, required: true },
    organizer: { type: String, default: '' },
    registeredDonors: [{ type: String }],
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true }
    }
  }, { timestamps: true });

  const notificationLogSchema = new mongoose.Schema({
    requestId: { type: String, required: true },
    donorId: { type: String, required: true },
    status: { type: String, default: 'sent' }, // 'sent', 'accepted', 'declined', 'expired'
    sentAt: { type: Date, default: Date.now }
  }, { timestamps: true });

  UserModel = mongoose.models.User || mongoose.model('User', userSchema);
  EmergencyRequestModel = mongoose.models.EmergencyRequest || mongoose.model('EmergencyRequest', emergencyRequestSchema);
  NotificationLogModel = mongoose.models.NotificationLog || mongoose.model('NotificationLog', notificationLogSchema);
  CampModel = mongoose.models.Camp || mongoose.model('Camp', campSchema);

  mongoose.connect(process.env.MONGODB_URI)
    .then(() => console.log('Database: Successfully connected to MongoDB.'))
    .catch(err => {
      console.error('Database: MONGODB_URI connection error! Falling back to File Store.', err.message);
      // We will override useMongo for this session if connection fails
      process.env.MONGODB_URI = '';
    });
}

// File-based Storage fallback
const storePath = path.resolve('db_store.json');

const emptyStore = () => ({ users: [], emergencyRequests: [], notificationLogs: [], camps: [] });

const readStore = () => {
  try {
    if (!fs.existsSync(storePath)) {
      const initialData = emptyStore();
      fs.writeFileSync(storePath, JSON.stringify(initialData, null, 2));
      return initialData;
    }
    const data = fs.readFileSync(storePath, 'utf-8');
    const parsed = JSON.parse(data || '{}');
    // Backfill any collections missing from an older db_store.json (e.g. 'camps')
    return { ...emptyStore(), ...parsed };
  } catch (error) {
    console.error('Error reading JSON DB store:', error);
    return emptyStore();
  }
};

const writeStore = (data) => {
  try {
    fs.writeFileSync(storePath, JSON.stringify(data, null, 2));
  } catch (error) {
    console.error('Error writing JSON DB store:', error);
  }
};

// Generate simple 24-character hex ID similar to Mongo ObjectID
const generateId = () => {
  return [...Array(24)].map(() => Math.floor(Math.random() * 16).toString(16)).join('');
};

// Check if query matches target document
const matchesQuery = (doc, query) => {
  for (const key in query) {
    const queryVal = query[key];
    if (queryVal !== null && typeof queryVal === 'object' && !Array.isArray(queryVal)) {
      // Handle Mongo-style operators
      if ('$in' in queryVal) {
        if (!queryVal.$in.includes(doc[key])) return false;
        continue;
      }
      // Handle nested structures like location
      for (const subKey in queryVal) {
        if (doc[key]?.[subKey] !== queryVal[subKey]) return false;
      }
    } else if (queryVal !== undefined) {
      // Strict equality — coerce both sides to same type for boolean safety
      // eslint-disable-next-line eqeqeq
      if (doc[key] != queryVal) return false;
    }
  }
  return true;
};

// Mongoose's .lean() returns _id as an ObjectId object, not a string. The rest
// of this app (donor accept/decline matching, acceptedBy.includes(), socket
// event names like `hospital_update_${requestId}`) assumes plain strings.
// This normalizes every Mongo doc so _id (and any nested doc._id) is always
// a string, regardless of whether we're backed by Mongo or the JSON file store.
const normalizeId = (doc) => {
  if (!doc) return doc;
  if (Array.isArray(doc)) return doc.map(normalizeId);
  if (doc._id !== undefined && doc._id !== null) {
    doc._id = doc._id.toString();
  }
  return doc;
};


// Resolves the correct Mongoose model for a given collection name
const getModel = (collectionName) => {
  switch (collectionName) {
    case 'users': return UserModel;
    case 'emergencyRequests': return EmergencyRequestModel;
    case 'camps': return CampModel;
    default: return NotificationLogModel;
  }
};

// Local JSON DB Operations wrapper
const createCollectionWrapper = (collectionName) => {
  return {
    find: async (query = {}) => {
      if (useMongo && process.env.MONGODB_URI) {
        let model = getModel(collectionName);
        return normalizeId(await model.find(query).lean());
      }
      const store = readStore();
      const docs = store[collectionName] || [];
      return docs.filter(doc => matchesQuery(doc, query));
    },

    findOne: async (query = {}) => {
      if (useMongo && process.env.MONGODB_URI) {
        let model = getModel(collectionName);
        return normalizeId(await model.findOne(query).lean());
      }
      const store = readStore();
      const docs = store[collectionName] || [];
      const matched = docs.find(doc => matchesQuery(doc, query));
      return matched || null;
    },

    findById: async (id) => {
      if (useMongo && process.env.MONGODB_URI) {
        let model = getModel(collectionName);
        return normalizeId(await model.findById(id).lean());
      }
      const store = readStore();
      const docs = store[collectionName] || [];
      const matched = docs.find(doc => doc._id === id || doc.id === id);
      return matched || null;
    },

    create: async (data) => {
      if (useMongo && process.env.MONGODB_URI) {
        let model = getModel(collectionName);
        const newDoc = new model(data);
        const saved = await newDoc.save();
        return normalizeId(saved.toObject());
      }
      const store = readStore();
      const newDoc = {
        _id: generateId(),
        ...data,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      store[collectionName].push(newDoc);
      writeStore(store);
      return newDoc;
    },

    findByIdAndUpdate: async (id, update = {}, options = {}) => {
      if (useMongo && process.env.MONGODB_URI) {
        let model = getModel(collectionName);
        return normalizeId(await model.findByIdAndUpdate(id, update, { new: true, ...options }).lean());
      }
      const store = readStore();
      const docs = store[collectionName] || [];
      const index = docs.findIndex(doc => doc._id === id);
      if (index === -1) return null;

      // Simple update logic (handles $push, $set, or direct values)
      let doc = docs[index];
      if (update.$push) {
        for (const key in update.$push) {
          if (!doc[key]) doc[key] = [];
          // If value is object, handle $each or raw
          if (update.$push[key].$each) {
            doc[key].push(...update.$push[key].$each);
          } else {
            doc[key].push(update.$push[key]);
          }
        }
      }
      
      const setFields = update.$set || update;
      for (const key in setFields) {
        if (key !== '$push' && key !== '$set') {
          doc[key] = setFields[key];
        }
      }
      
      doc.updatedAt = new Date().toISOString();
      store[collectionName][index] = doc;
      writeStore(store);
      return doc;
    },

    updateOne: async (query, update = {}) => {
      if (useMongo && process.env.MONGODB_URI) {
        let model = getModel(collectionName);
        return await model.updateOne(query, update);
      }
      const store = readStore();
      const docs = store[collectionName] || [];
      const index = docs.findIndex(doc => matchesQuery(doc, query));
      if (index === -1) return { nModified: 0 };

      let doc = docs[index];
      const setFields = update.$set || update;
      for (const key in setFields) {
        if (key !== '$push' && key !== '$set') {
          doc[key] = setFields[key];
        }
      }
      doc.updatedAt = new Date().toISOString();
      store[collectionName][index] = doc;
      writeStore(store);
      return { nModified: 1 };
    },

    deleteMany: async (query = {}) => {
      if (useMongo && process.env.MONGODB_URI) {
        let model = getModel(collectionName);
        return await model.deleteMany(query);
      }
      const store = readStore();
      store[collectionName] = store[collectionName].filter(doc => !matchesQuery(doc, query));
      writeStore(store);
      return { deletedCount: 1 };
    }
  };
};

export const db = {
  User: createCollectionWrapper('users'),
  EmergencyRequest: createCollectionWrapper('emergencyRequests'),
  NotificationLog: createCollectionWrapper('notificationLogs'),
  Camp: createCollectionWrapper('camps')
};
