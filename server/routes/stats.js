import express from 'express';
import { db } from '../db/db.js';

const router = express.Router();

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
// Groups considered rare for the purpose of the "rare blood group" highlight.
// AB- is the rarest in the Indian population generally, followed by B-/O-/A-.
const RARE_GROUPS = ['AB-', 'B-', 'A-', 'O-'];

// GET /api/stats/blood-counts
// Live count of registered, available donors per blood group.
router.get('/blood-counts', async (req, res) => {
  try {
    const donors = await db.User.find({ role: 'donor' });

    const counts = {};
    BLOOD_GROUPS.forEach(bg => { counts[bg] = { total: 0, available: 0 }; });

    donors.forEach(d => {
      if (!counts[d.bloodGroup]) counts[d.bloodGroup] = { total: 0, available: 0 };
      counts[d.bloodGroup].total += 1;
      if (d.isAvailable) counts[d.bloodGroup].available += 1;
    });

    const result = BLOOD_GROUPS.map(bg => ({
      bloodGroup: bg,
      total: counts[bg].total,
      available: counts[bg].available,
      isRare: RARE_GROUPS.includes(bg),
      // Flag as critically low if fewer than 3 available donors registered
      isCritical: counts[bg].available < 3
    }));

    res.json(result);
  } catch (error) {
    console.error('Error computing blood-group stats:', error);
    res.status(500).json({ error: 'Server error computing stats' });
  }
});

// GET /api/stats/overview
// Quick numbers for dashboard stat cards.
router.get('/overview', async (req, res) => {
  try {
    const [donors, requests, hospitals] = await Promise.all([
      db.User.find({ role: 'donor' }),
      db.EmergencyRequest.find({}),
      db.User.find({ role: 'hospital' })
    ]);

    const activeRequests = requests.filter(r => r.status === 'active' || r.status === 'pending').length;
    const fulfilledRequests = requests.filter(r => r.status === 'fulfilled').length;
    const totalUnitsDonated = requests
      .filter(r => r.status === 'fulfilled')
      .reduce((sum, r) => sum + (r.acceptedBy?.length || 0), 0);

    // Hospitals with any blood group below 5 units in stock
    const lowStockHospitals = hospitals.filter(h =>
      Object.values(h.bloodInventory || {}).some(units => units < 5)
    ).length;

    res.json({
      totalDonors: donors.length,
      availableDonors: donors.filter(d => d.isAvailable).length,
      activeRequests,
      fulfilledRequests,
      totalUnitsDonated,
      totalHospitals: hospitals.length,
      lowStockHospitals
    });
  } catch (error) {
    console.error('Error computing overview stats:', error);
    res.status(500).json({ error: 'Server error computing overview' });
  }
});

export default router;
