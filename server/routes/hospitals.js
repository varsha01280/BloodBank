import express from 'express';
import { db } from '../db/db.js';
import { getDistance } from '../services/coordinationEngine.js';
import { sendSmsAlert } from '../services/notifications.js';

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
      rest.lowGroups = getLowStockGroups(h.bloodInventory);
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

const LOW_STOCK_THRESHOLD = 5;

const getLowStockGroups = (bloodInventory = {}) =>
  Object.entries(bloodInventory)
    .filter(([, units]) => units < LOW_STOCK_THRESHOLD)
    .map(([bg, units]) => ({ bloodGroup: bg, units }));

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

    const lowGroups = getLowStockGroups(updated.bloodInventory);
    if (lowGroups.length > 0) {
      const io = req.app.get('io');
      io.emit(`hospital_low_stock_${id}`, { hospitalId: id, hospitalName: updated.name, lowGroups });
      io.emit('low_stock_alert', { hospitalId: id, hospitalName: updated.name, lowGroups });
    }

    const { password, ...rest } = updated;
    res.json({ ...rest, lowGroups });
  } catch (error) {
    console.error('Error updating inventory:', error);
    res.status(500).json({ error: 'Server error updating inventory' });
  }
});

// POST /api/hospitals/:id/notify-low-stock — used by the admin panel's
// "Notify Hospital" button when browsing/searching hospitals. Broadcasts a
// socket alert (and falls back to SMS via notifications.js, safe no-op
// unless Twilio is configured) so the hospital is told it's running low.
router.post('/:id/notify-low-stock', async (req, res) => {
  try {
    const { id } = req.params;
    const hospital = await db.User.findById(id);
    if (!hospital) return res.status(404).json({ error: 'Hospital not found' });

    const lowGroups = getLowStockGroups(hospital.bloodInventory);
    if (lowGroups.length === 0) {
      return res.json({ message: 'This hospital has no critically low blood groups right now.', lowGroups: [] });
    }

    const io = req.app.get('io');
    io.emit(`hospital_low_stock_${id}`, { hospitalId: id, hospitalName: hospital.name, lowGroups, manual: true });

    const summary = lowGroups.map(g => `${g.bloodGroup}: ${g.units} units`).join(', ');
    await sendSmsAlert(hospital.phone, `LifeLink Admin Alert: ${hospital.name} is low on stock — ${summary}. Please restock or coordinate a donor drive.`);

    res.json({ message: `Low-stock alert sent to ${hospital.name}`, lowGroups });
  } catch (error) {
    console.error('Error notifying low stock:', error);
    res.status(500).json({ error: 'Server error notifying hospital' });
  }
});

export default router;
