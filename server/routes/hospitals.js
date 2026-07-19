import express from 'express';
import { db } from '../db/db.js';
import { getDistance } from '../services/coordinationEngine.js';

const router = express.Router();

// GET /api/hospitals?q=chennai&bloodGroup=O-&lat=..&lng=..
// Search/list hospitals. Optional text match on name/city, optional blood
// group filter (only returns hospitals that actually have that group in stock),
// optional lat/lng to compute + sort by distance.
router.get('/', async (req, res) => {
  try {
    const { q = '', bloodGroup = '', lat, lng } = req.query;
    const allUsers = await db.User.find({ role: 'hospital' });

    let results = allUsers;

    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      results = results.filter(h =>
        h.name.toLowerCase().includes(needle) ||
        (h.city || '').toLowerCase().includes(needle)
      );
    }

    if (bloodGroup) {
      results = results.filter(h => (h.bloodInventory?.[bloodGroup] || 0) > 0);
    }

    results = results.map(h => {
      const { password, ...rest } = h;
      if (lat && lng) {
        rest.distance = getDistance(Number(lat), Number(lng), h.location.lat, h.location.lng).toFixed(1);
      }
      return rest;
    });

    if (lat && lng) {
      results.sort((a, b) => Number(a.distance) - Number(b.distance));
    }

    res.json(results);
  } catch (error) {
    console.error('Error searching hospitals:', error);
    res.status(500).json({ error: 'Server error searching hospitals' });
  }
});

// PUT /api/hospitals/:id/inventory  { bloodInventory: { 'O-': 4, ... } }
// Lets a hospital update its own stock (or admin, in a pinch — no auth wall
// yet since Round 1 has no hospital-login flow; lock this down before real launch)
router.put('/:id/inventory', async (req, res) => {
  try {
    const { id } = req.params;
    const { bloodInventory } = req.body;
    if (!bloodInventory || typeof bloodInventory !== 'object') {
      return res.status(400).json({ error: 'bloodInventory object required' });
    }
    const updated = await db.User.findByIdAndUpdate(id, { bloodInventory });
    if (!updated) return res.status(404).json({ error: 'Hospital not found' });
    const { password, ...rest } = updated;
    res.json(rest);
  } catch (error) {
    console.error('Error updating inventory:', error);
    res.status(500).json({ error: 'Server error updating inventory' });
  }
});

export default router;
