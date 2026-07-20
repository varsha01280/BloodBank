import express from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db/db.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    // Clear existing data
    await db.User.deleteMany({});
    await db.EmergencyRequest.deleteMany({});
    await db.NotificationLog.deleteMany({});
    await db.Camp.deleteMany({});

    // Hash password for all mock donors
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash('password123', salt);

    // Default hospital coords: 12.9716, 77.5946 (Central Bengaluru)
    // 1. Rahul Sharma (O-) - ~4.1 km away
    // 2. Priya Patel (O-) - ~7.8 km away
    // 3. Amit Verma (O-) - ~10.6 km away (Falls in 20km wave)
    // 4. Sneha Nair (O-) - ~17.5 km away (Falls in 20km wave)
    // 5. Vikram Rathore (O-) - ~28.3 km away (Falls in 30km wave)
    // 6. John Doe (A+) - ~4.8 km away (Blood group mismatch for O-)
    
    const mockDonors = [
      {
        name: 'Rahul Sharma (Chennai)', email: 'rahul@lifelink.org', phone: '+91 98765 43210',
        password: hashedPassword, bloodGroup: 'O-', age: 26, gender: 'Male', weight: 72,
        lastDonationDate: '', isAvailable: true, role: 'donor',
        location: { lat: 13.0604, lng: 80.2496 } // ~near Apollo Chennai
      },
      {
        name: 'Priya Patel (Chennai)', email: 'priya@lifelink.org', phone: '+91 87654 32109',
        password: hashedPassword, bloodGroup: 'O-', age: 23, gender: 'Female', weight: 54,
        lastDonationDate: '2026-01-10', isAvailable: true, role: 'donor',
        location: { lat: 13.0827, lng: 80.2707 }
      },
      {
        name: 'Amit Verma (Coimbatore)', email: 'amit@lifelink.org', phone: '+91 76543 21098',
        password: hashedPassword, bloodGroup: 'O-', age: 31, gender: 'Male', weight: 80,
        lastDonationDate: '', isAvailable: true, role: 'donor',
        location: { lat: 11.0168, lng: 76.9558 }
      },
      {
        name: 'Sneha Nair (Madurai)', email: 'sneha@lifelink.org', phone: '+91 65432 10987',
        password: hashedPassword, bloodGroup: 'O-', age: 29, gender: 'Female', weight: 61,
        lastDonationDate: '', isAvailable: true, role: 'donor',
        location: { lat: 9.9252, lng: 78.1198 }
      },
      {
        name: 'Vikram Rathore (Trichy)', email: 'vikram@lifelink.org', phone: '+91 54321 09876',
        password: hashedPassword, bloodGroup: 'O-', age: 35, gender: 'Male', weight: 85,
        lastDonationDate: '', isAvailable: true, role: 'donor',
        location: { lat: 10.7905, lng: 78.7047 }
      },
      {
        name: 'John Doe (Salem, A+ Compatibility Test)', email: 'john@lifelink.org', phone: '+91 99999 88888',
        password: hashedPassword, bloodGroup: 'A+', age: 28, gender: 'Male', weight: 75,
        lastDonationDate: '', isAvailable: true, role: 'donor',
        location: { lat: 11.6643, lng: 78.1460 }
      },
      // A 7th donor placed centrally (near Trichy/Villupuram belt) specifically so
      // real-GPS testing from most of Tamil Nadu finds SOMEONE within 30km.
      {
        name: 'Karthik Raja (Central TN)', email: 'karthik@lifelink.org', phone: '+91 90000 11111',
        password: hashedPassword, bloodGroup: 'O+', age: 27, gender: 'Male', weight: 68,
        lastDonationDate: '', isAvailable: true, role: 'donor',
        location: { lat: 11.9401, lng: 79.4861 } // Villupuram
      }
    ];

    const seededUsers = [];
    for (const donor of mockDonors) {
      const u = await db.User.create(donor);
      seededUsers.push(u);
    }

    // Seed a multi-city Tamil Nadu hospital dataset (simulated — Round 1 uses
    // realistic sample data; Round 2 swaps this for a real government feed)
    const hospitalPassword = await bcrypt.hash('admin123', salt);
    const mockHospitals = [
      {
        name: "St. John's Emergency Hospital", city: 'Chennai',
        email: 'stjohns@lifelink.org', location: { lat: 12.9716, lng: 77.5946 },
        bloodInventory: { 'O-': 2, 'O+': 8, 'A+': 6, 'A-': 1, 'B+': 5, 'B-': 2, 'AB+': 3, 'AB-': 0 }
      },
      {
        name: 'Apollo Speciality Hospital', city: 'Chennai',
        email: 'apollo.chennai@lifelink.org', location: { lat: 13.0604, lng: 80.2496 },
        bloodInventory: { 'O-': 5, 'O+': 12, 'A+': 9, 'A-': 4, 'B+': 7, 'B-': 3, 'AB+': 2, 'AB-': 1 }
      },
      {
        name: 'Government General Hospital', city: 'Coimbatore',
        email: 'ggh.coimbatore@lifelink.org', location: { lat: 11.0168, lng: 76.9558 },
        bloodInventory: { 'O-': 1, 'O+': 4, 'A+': 3, 'A-': 0, 'B+': 6, 'B-': 1, 'AB+': 1, 'AB-': 0 }
      },
      {
        name: 'Meenakshi Mission Hospital', city: 'Madurai',
        email: 'meenakshi.madurai@lifelink.org', location: { lat: 9.9252, lng: 78.1198 },
        bloodInventory: { 'O-': 3, 'O+': 10, 'A+': 5, 'A-': 2, 'B+': 4, 'B-': 2, 'AB+': 2, 'AB-': 1 }
      },
      {
        name: 'Kauvery Hospital', city: 'Trichy',
        email: 'kauvery.trichy@lifelink.org', location: { lat: 10.7905, lng: 78.7047 },
        bloodInventory: { 'O-': 0, 'O+': 3, 'A+': 2, 'A-': 0, 'B+': 3, 'B-': 0, 'AB+': 1, 'AB-': 0 }
      },
      {
        name: 'Vinayaka Mission Hospital', city: 'Salem',
        email: 'vmh.salem@lifelink.org', location: { lat: 11.6643, lng: 78.1460 },
        bloodInventory: { 'O-': 4, 'O+': 7, 'A+': 6, 'A-': 3, 'B+': 5, 'B-': 2, 'AB+': 3, 'AB-': 2 }
      }
    ];

    for (const h of mockHospitals) {
      await db.User.create({
        name: h.name, email: h.email, phone: '+91 80 2206 5000', password: hospitalPassword,
        bloodGroup: 'N/A', age: 0, gender: 'N/A', weight: 0, isAvailable: false,
        role: 'hospital', city: h.city, verified: true,
        bloodInventory: h.bloodInventory, location: h.location
      });
    }

    // Seed a few upcoming donation camps across the same cities
    const mockCamps = [
      { name: 'Chennai Central Blood Drive', city: 'Chennai', date: '2026-08-02', organizer: 'Red Cross TN', location: { lat: 13.0827, lng: 80.2707 }, registeredDonors: [] },
      { name: 'Coimbatore College Camp', city: 'Coimbatore', date: '2026-08-05', organizer: 'PSG College', location: { lat: 11.0245, lng: 76.9974 }, registeredDonors: [] },
      { name: 'Madurai Temple Grounds Camp', city: 'Madurai', date: '2026-08-09', organizer: 'Lions Club Madurai', location: { lat: 9.9195, lng: 78.1193 }, registeredDonors: [] }
    ];
    for (const c of mockCamps) {
      await db.Camp.create(c);
    }

    // Seed an admin account
    const adminPassword = await bcrypt.hash('admin123', salt);
    await db.User.create({
      name: 'LifeLink Admin',
      email: 'admin@lifelink.org',
      phone: '+91 00000 00000',
      password: adminPassword,
      bloodGroup: 'N/A',
      age: 0,
      gender: 'N/A',
      weight: 0,
      isAvailable: false,
      role: 'admin',
      location: { lat: 12.9716, lng: 77.5946 }
    });

    res.status(200).json({
      message: 'Seeding completed successfully.',
      details: {
        donorsSeeded: seededUsers.length,
        hospitalsSeeded: mockHospitals.length,
        campsSeeded: mockCamps.length,
        adminSeeded: 1,
        defaultPassword: 'password123 (donors) / admin123 (hospitals & admin)'
      }
    });
  } catch (error) {
    console.error('Seeding error:', error);
    res.status(500).json({ error: 'Server error during seeding' });
  }
});

export default router;
