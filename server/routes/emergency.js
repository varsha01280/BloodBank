import express from 'express';
import { db } from '../db/db.js';
import { startCoordination, clearCoordinationTimers, getDistance } from '../services/coordinationEngine.js';

const router = express.Router();

// Raise Emergency Request
router.post('/raise', async (req, res) => {
  try {
    const {
      hospitalName, bloodGroup, unitsRequired, emergencyLevel, location,
      raisedBy = 'hospital', requesterName = '', requesterPhone = '', patientName = '', reason = ''
    } = req.body;

    if (!hospitalName || !bloodGroup || !unitsRequired || !emergencyLevel || !location) {
      return res.status(400).json({ error: 'Missing required emergency fields' });
    }

    // Guest (family/individual) requests need a name + phone so donors can be reached
    if (raisedBy === 'guest' && (!requesterName || !requesterPhone)) {
      return res.status(400).json({ error: 'Requester name and phone are required for a personal request' });
    }

    const request = await db.EmergencyRequest.create({
      hospitalName,
      bloodGroup,
      unitsRequired: Number(unitsRequired),
      emergencyLevel,
      location,
      status: 'pending',
      acceptedBy: [],
      notifiedDonors: [],
      currentRadius: 10,
      raisedBy,
      requesterName,
      requesterPhone,
      patientName,
      reason
    });

    // Start coordinating immediately in background
    const io = req.app.get('io');
    startCoordination(request._id, io);

    // Let every connected dashboard (hospital ops view) know a new request exists —
    // previously only /accept and /close broadcast this, so freshly raised requests
    // (especially guest/public-portal ones) never appeared until a manual refresh.
    io.emit('emergency_list_updated');

    res.status(201).json({
      message: 'Emergency request registered successfully. Alert sequence initiated.',
      request
    });
  } catch (error) {
    console.error('Error raising emergency:', error);
    res.status(500).json({ error: 'Server error while raising emergency' });
  }
});

// Get all active emergency requests
router.get('/active', async (req, res) => {
  try {
    // Fetch all and filter in JS to avoid matchesQuery $in limitation
    // NOTE: we keep 'fulfilled' requests visible here too (only hide 'closed' ones).
    // Otherwise the moment a donor accepts and the request auto-fulfills, the card
    // vanishes from the dashboard before the "Accepted / Fulfilled" state is ever seen.
    const allRequests = await db.EmergencyRequest.find({});
    const activeRequests = allRequests.filter(r => r.status !== 'closed');
    // Sort so active/pending show first, fulfilled ones float to the bottom
    activeRequests.sort((a, b) => {
      const rank = (s) => (s === 'fulfilled' ? 1 : 0);
      return rank(a.status) - rank(b.status);
    });
    res.json(activeRequests);
  } catch (error) {
    console.error('Error fetching active requests:', error);
    res.status(500).json({ error: 'Server error fetching active requests' });
  }
});

// Get alerts specifically targeted to a donor
router.get('/my-alerts/:donorId', async (req, res) => {
  try {
    const { donorId } = req.params;
    
    // Find donor to get coordinates & blood type
    const donor = await db.User.findById(donorId);
    if (!donor) return res.status(404).json({ error: 'Donor not found' });

    // Find all active requests, then filter those that notified this donor (array-contains check in JS)
    const allRequests = await db.EmergencyRequest.find({});
    const notifiedRequests = allRequests.filter(r =>
      r.status === 'active' &&
      Array.isArray(r.notifiedDonors) &&
      r.notifiedDonors.includes(donorId)
    );

    // Filter out requests already accepted or declined by this donor
    const alerts = [];
    for (const reqObj of notifiedRequests) {
      // Check if donor already responded
      const alreadyAccepted = Array.isArray(reqObj.acceptedBy) && reqObj.acceptedBy.includes(donorId);
      if (alreadyAccepted) continue;

      const log = await db.NotificationLog.findOne({ requestId: reqObj._id, donorId });

      // Show alert only if no action taken (status is 'sent') or no log yet
      if (!log || log.status === 'sent') {
        const dist = getDistance(
          donor.location.lat, donor.location.lng,
          reqObj.location.lat, reqObj.location.lng
        );
        alerts.push({
          ...reqObj,
          requestId: reqObj._id,  // always include requestId explicitly
          distance: dist.toFixed(1)
        });
      }
    }

    res.json(alerts);
  } catch (error) {
    console.error('Error fetching donor alerts:', error);
    res.status(500).json({ error: 'Server error fetching alerts' });
  }
});

// Accept Emergency Request
router.post('/accept', async (req, res) => {
  try {
    const { requestId, donorId } = req.body;
    const io = req.app.get('io');

    if (!requestId || !donorId) {
      return res.status(400).json({ error: 'Missing requestId or donorId' });
    }

    const request = await db.EmergencyRequest.findById(requestId);
    if (!request) return res.status(404).json({ error: 'Request not found' });

    if (request.status === 'fulfilled' || request.status === 'closed') {
      return res.status(400).json({ error: 'Emergency request is no longer active' });
    }

    // Check if donor already accepted
    if (request.acceptedBy && request.acceptedBy.includes(donorId)) {
      return res.status(400).json({ error: 'Donor has already accepted this request' });
    }

    // Update Notification Log
    await db.NotificationLog.updateOne(
      { requestId, donorId },
      { status: 'accepted' }
    );

    // Get donor details
    const donor = await db.User.findById(donorId);
    const dist = getDistance(
      donor.location.lat,
      donor.location.lng,
      request.location.lat,
      request.location.lng
    );

    // Add to acceptedBy list
    const updatedAccepted = [...(request.acceptedBy || []), donorId];
    let newStatus = request.status;

    // Check if we hit required donor count
    if (updatedAccepted.length >= request.unitsRequired) {
      newStatus = 'fulfilled';
      clearCoordinationTimers(requestId);
      console.log(`[Coordination] Request ${requestId} is now fulfilled!`);
    }

    const updatedRequest = await db.EmergencyRequest.findByIdAndUpdate(requestId, {
      acceptedBy: updatedAccepted,
      status: newStatus
    });

    // Notify Hospital dashboard via Socket.io
    io.emit(`hospital_update_${requestId}`, {
      type: 'donor_accepted',
      donor: {
        id: donor._id,
        name: donor.name,
        phone: donor.phone,
        bloodGroup: donor.bloodGroup,
        distance: dist.toFixed(1),
        status: 'Accepted'
      },
      acceptedCount: updatedAccepted.length,
      isFulfilled: newStatus === 'fulfilled'
    });

    // Broadcast globally to update all active lists
    io.emit('emergency_list_updated');

    res.json({
      message: newStatus === 'fulfilled' ? 'Emergency fulfilled!' : 'Response logged. Thank you!',
      request: { ...updatedRequest, acceptedBy: updatedAccepted, status: newStatus }
    });

  } catch (error) {
    console.error('Error accepting emergency:', error);
    res.status(500).json({ error: 'Server error while accepting emergency' });
  }
});

// Decline Emergency Request
router.post('/decline', async (req, res) => {
  try {
    const { requestId, donorId } = req.body;
    const io = req.app.get('io');

    if (!requestId || !donorId) {
      return res.status(400).json({ error: 'Missing requestId or donorId' });
    }

    // Update Notification Log
    await db.NotificationLog.updateOne(
      { requestId, donorId },
      { status: 'declined' }
    );

    const donor = await db.User.findById(donorId);
    
    // Notify Hospital dashboard
    io.emit(`hospital_update_${requestId}`, {
      type: 'donor_declined',
      donorId,
      donorName: donor ? donor.name : 'A Donor'
    });

    res.json({ message: 'Request declined' });
  } catch (error) {
    console.error('Error declining emergency:', error);
    res.status(500).json({ error: 'Server error while declining emergency' });
  }
});

// Get status details for a specific request (for the Hospital Dashboard)
router.get('/status/:requestId', async (req, res) => {
  try {
    const { requestId } = req.params;
    const request = await db.EmergencyRequest.findById(requestId);
    if (!request) return res.status(404).json({ error: 'Request not found' });

    // Fetch all notification logs for this request
    const logs = await db.NotificationLog.find({ requestId });
    
    // Enrich logs with donor details
    const enrichedDonors = [];
    for (const log of logs) {
      const donor = await db.User.findById(log.donorId);
      if (donor) {
        const dist = getDistance(
          donor.location.lat,
          donor.location.lng,
          request.location.lat,
          request.location.lng
        );
        enrichedDonors.push({
          id: donor._id,
          name: donor.name,
          phone: donor.phone,
          bloodGroup: donor.bloodGroup,
          distance: dist.toFixed(1),
          status: log.status.charAt(0).toUpperCase() + log.status.slice(1) // Capitalize: Sent, Accepted, Declined
        });
      }
    }

    res.json({
      request,
      donors: enrichedDonors
    });
  } catch (error) {
    console.error('Error fetching emergency status:', error);
    res.status(500).json({ error: 'Server error fetching emergency status' });
  }
});

// Close Emergency Request (Manual stop by Hospital)
router.post('/close', async (req, res) => {
  try {
    const { requestId } = req.body;
    const io = req.app.get('io');

    if (!requestId) return res.status(400).json({ error: 'Missing requestId' });

    const request = await db.EmergencyRequest.findById(requestId);
    if (!request) return res.status(404).json({ error: 'Request not found' });

    // Clear timers
    clearCoordinationTimers(requestId);

    const updated = await db.EmergencyRequest.findByIdAndUpdate(requestId, { status: 'closed' });

    // Emit to hospital socket
    io.emit(`hospital_update_${requestId}`, {
      type: 'request_closed',
      message: 'Request closed by hospital.'
    });

    // Broadcast globally
    io.emit('emergency_list_updated');

    res.json({ message: 'Request closed successfully', request: updated });
  } catch (error) {
    console.error('Error closing request:', error);
    res.status(500).json({ error: 'Server error while closing request' });
  }
});

export default router;
