import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db } from '../db/db.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'lifelink_secret_key_123';

// Verifies the JWT and attaches decoded { id, role } to req.auth
const requireAuth = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token, authorization denied' });
    }
    const token = authHeader.split(' ')[1];
    req.auth = jwt.verify(token, JWT_SECRET);
    next();
  } catch (error) {
    res.status(401).json({ error: 'Token is not valid' });
  }
};

// Requires requireAuth to have run first; blocks non-admins
const requireAdmin = (req, res, next) => {
  if (req.auth?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};

// Register Route
router.post('/register', async (req, res) => {
  try {
    const { name, email, phone, password, bloodGroup, age, gender, weight, lastDonationDate, location, role, eligibility } = req.body;

    if (!name || !email || !phone || !password || !bloodGroup) {
      return res.status(400).json({ error: 'Missing required registration fields' });
    }

    // Check if user already exists
    const existingUser = await db.User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // If the donor eligibility quiz was submitted and failed, don't surface
    // them as available to be matched until they update their profile —
    // but still create the account (this is a self-screen, not a hard block).
    const eligibilityPassed = eligibility ? !!eligibility.passed : true;

    // Create user
    const newUser = await db.User.create({
      name,
      email,
      phone,
      password: hashedPassword,
      bloodGroup,
      age: Number(age) || 25,
      gender: gender || 'Other',
      weight: Number(weight) || 70,
      lastDonationDate: lastDonationDate || '',
      isAvailable: role === 'donor' ? eligibilityPassed : true,
      role: role || 'donor',
      eligibility: eligibility || null,
      location: location || { lat: 12.9716, lng: 77.5946 } // Default Bengaluru coordinates
    });

    // Create token
    const token = jwt.sign({ id: newUser._id, role: newUser.role }, JWT_SECRET, { expiresIn: '7d' });

    // Exclude password from response
    const { password: _, ...userWithoutPassword } = newUser;

    res.status(201).json({
      message: 'Registration successful',
      token,
      user: userWithoutPassword
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Server error during registration' });
  }
});

// Login Route
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Please enter email and password' });
    }

    // Find user
    const user = await db.User.findOne({ email });
    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    // Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    // Create token
    const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

    // Exclude password from response
    const { password: _, ...userWithoutPassword } = user;

    res.status(200).json({
      message: 'Login successful',
      token,
      user: userWithoutPassword
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error during login' });
  }
});

// Get Current User Profile (using token verification)
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token, authorization denied' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    
    const user = await db.User.findById(decoded.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { password: _, ...userWithoutPassword } = user;
    res.json(userWithoutPassword);
  } catch (error) {
    console.error('Auth error:', error);
    res.status(401).json({ error: 'Token is not valid' });
  }
});

// Update User Profile (availability, location coordinates, last donation date)
router.put('/profile', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token, authorization denied' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    const { isAvailable, location, lastDonationDate } = req.body;

    const updateFields = {};
    if (isAvailable !== undefined) updateFields.isAvailable = isAvailable;
    if (location !== undefined) updateFields.location = location;
    if (lastDonationDate !== undefined) updateFields.lastDonationDate = lastDonationDate;

    const updatedUser = await db.User.findByIdAndUpdate(decoded.id, { $set: updateFields });
    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { password: _, ...userWithoutPassword } = updatedUser;
    res.json(userWithoutPassword);
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ error: 'Server error updating profile' });
  }
});

// Admin: list all users (donors, hospitals, admins) — passwords excluded
router.get('/users', requireAuth, requireAdmin, async (req, res) => {
  try {
    const allUsers = await db.User.find({});
    const sanitized = allUsers.map(({ password, ...rest }) => rest);
    res.json(sanitized);
  } catch (error) {
    console.error('Admin list users error:', error);
    res.status(500).json({ error: 'Server error listing users' });
  }
});

// Admin: delete a user by id
router.delete('/users/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const target = await db.User.findById(id);
    if (!target) return res.status(404).json({ error: 'User not found' });
    if (target.role === 'admin') {
      return res.status(400).json({ error: 'Cannot delete an admin account' });
    }
    await db.User.deleteMany({ _id: id });
    res.json({ message: 'User deleted successfully', id });
  } catch (error) {
    console.error('Admin delete user error:', error);
    res.status(500).json({ error: 'Server error deleting user' });
  }
});

// Admin: toggle verified badge on a hospital or donor
router.put('/users/:id/verify', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { verified } = req.body;
    const updated = await db.User.findByIdAndUpdate(id, { verified: !!verified });
    if (!updated) return res.status(404).json({ error: 'User not found' });
    const { password, ...rest } = updated;
    res.json(rest);
  } catch (error) {
    console.error('Admin verify user error:', error);
    res.status(500).json({ error: 'Server error verifying user' });
  }
});

export default router;
