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
        name: 'Rahul Sharma (10km)',
        email: 'rahul@lifelink.org',
        phone: '+91 98765 43210',
        password: hashedPassword,
        bloodGroup: 'O-',
        age: 26,
        gender: 'Male',
        weight: 72,
        lastDonationDate: '', // Eligible (never donated)
        isAvailable: true,
        role: 'donor',
        location: { lat: 12.9554, lng: 77.5684 }
      },
      {
        name: 'Priya Patel (10km)',
        email: 'priya@lifelink.org',
        phone: '+91 87654 32109',
        password: hashedPassword,
        bloodGroup: 'O-',
        age: 23,
        gender: 'Female',
        weight: 54,
        lastDonationDate: '2026-01-10', // Eligible (>90 days ago)
        isAvailable: true,
        role: 'donor',
        location: { lat: 12.9123, lng: 77.6345 }
      },
      {
        name: 'Amit Verma (20km)',
        email: 'amit@lifelink.org',
        phone: '+91 76543 21098',
        password: hashedPassword,
        bloodGroup: 'O-',
        age: 31,
        gender: 'Male',
        weight: 80,
        lastDonationDate: '',
        isAvailable: true,
        role: 'donor',
        location: { lat: 12.8965, lng: 77.6498 }
      },
      {
        name: 'Sneha Nair (20km)',
        email: 'sneha@lifelink.org',
        phone: '+91 65432 10987',
        password: hashedPassword,
        bloodGroup: 'O-',
        age: 29,
        gender: 'Female',
        weight: 61,
        lastDonationDate: '',
        isAvailable: true,
        role: 'donor',
        location: { lat: 12.8341, lng: 77.5823 }
      },
      {
        name: 'Vikram Rathore (30km)',
        email: 'vikram@lifelink.org',
        phone: '+91 54321 09876',
        password: hashedPassword,
        bloodGroup: 'O-',
        age: 35,
        gender: 'Male',
        weight: 85,
        lastDonationDate: '',
        isAvailable: true,
        role: 'donor',
        location: { lat: 12.7841, lng: 77.4923 }
      },
      {
        name: 'John Doe (A+ Compatibility Test)',
        email: 'john@lifelink.org',
        phone: '+91 99999 88888',
        password: hashedPassword,
        bloodGroup: 'A+',
        age: 28,
        gender: 'Male',
        weight: 75,
        lastDonationDate: '',
        isAvailable: true,
        role: 'donor',
        location: { lat: 12.9610, lng: 77.5510 }
      }
    ];

    const seededUsers = [];
    for (const donor of mockDonors) {
      const u = await db.User.create(donor);
      seededUsers.push(u);
    }

    // Seed a mock hospital account as well
    const hospitalPassword = await bcrypt.hash('admin123', salt);
    await db.User.create({
      name: 'St. John\'s Emergency Hospital',
      email: 'stjohns@lifelink.org',
      phone: '+91 80 2206 5000',
      password: hospitalPassword,
      bloodGroup: 'N/A',
      age: 0,
      gender: 'N/A',
      weight: 0,
      isAvailable: false,
      role: 'hospital',
      location: { lat: 12.9716, lng: 77.5946 }
    });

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
        hospitalSeeded: 1,
        adminSeeded: 1,
        defaultPassword: 'password123 (donors) / admin123 (admin) / admin123 (hospital)'
      }
    });
  } catch (error) {
    console.error('Seeding error:', error);
    res.status(500).json({ error: 'Server error during seeding' });
  }
});

export default router;
