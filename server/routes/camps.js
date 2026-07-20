import express from 'express';
import { db } from '../db/db.js';
import { getDistance } from '../services/coordinationEngine.js';

const router = express.Router();

// GET /api/camps?lat=..&lng=..
router.get('/', async (req, res) => {
  try {
    const { lat, lng } = req.query;
    let camps = await db.Camp.find({});

    if (lat && lng) {
      camps = camps.map(c => ({
        ...c,
        distance: getDistance(Number(lat), Number(lng), c.location.lat, c.location.lng).toFixed(1)
      })).sort((a, b) => Number(a.distance) - Number(b.distance));
    }

    res.json(camps);
  } catch (error) {
    console.error('Error fetching camps:', error);
    res.status(500).json({ error: 'Server error fetching camps' });
  }
});

// POST /api/camps — schedule a new donation camp
router.post('/', async (req, res) => {
  try {
    const { name, city, date, organizer, location } = req.body;
    if (!name || !city || !date || !location) {
      return res.status(400).json({ error: 'name, city, date and location are required' });
    }
    const camp = await db.Camp.create({ name, city, date, organizer: organizer || '', location, registeredDonors: [] });
    res.status(201).json(camp);
  } catch (error) {
    console.error('Error creating camp:', error);
    res.status(500).json({ error: 'Server error creating camp' });
  }
});

// POST /api/camps/:id/register — a donor registers to attend a camp
router.post('/:id/register', async (req, res) => {
  try {
    const { id } = req.params;
    const { donorId } = req.body;
    if (!donorId) return res.status(400).json({ error: 'donorId required' });

    const camp = await db.Camp.findById(id);
    if (!camp) return res.status(404).json({ error: 'Camp not found' });

    const already = (camp.registeredDonors || []).includes(donorId);
    if (already) return res.status(400).json({ error: 'Already registered for this camp' });

    const updated = await db.Camp.findByIdAndUpdate(id, {
      registeredDonors: [...(camp.registeredDonors || []), donorId]
    });
    res.json(updated);
  } catch (error) {
    console.error('Error registering for camp:', error);
    res.status(500).json({ error: 'Server error registering for camp' });
  }
});

export default router;
