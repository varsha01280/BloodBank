import { db } from '../db/db.js';

// Blood compatibility map
// Key: Patient Blood Group, Value: List of Compatible Donor Blood Groups
export const isCompatible = (donorBlood, patientBlood) => {
  const map = {
    'O-': ['O-'],
    'O+': ['O-', 'O+'],
    'A-': ['O-', 'A-'],
    'A+': ['O-', 'O+', 'A-', 'A+'],
    'B-': ['O-', 'B-'],
    'B+': ['O-', 'O+', 'B-', 'B+'],
    'AB-': ['O-', 'A-', 'B-', 'AB-'],
    'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+']
  };
  
  const compatible = map[patientBlood] || [];
  return compatible.includes(donorBlood);
};

// Haversine formula to calculate distance in km
export const getDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2); 
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a)); 
  return R * c;
};

// Check if donor is eligible (last donation date is >= 90 days ago or empty)
export const isEligible = (lastDonationStr) => {
  if (!lastDonationStr) return true;
  
  const lastDate = new Date(lastDonationStr);
  if (isNaN(lastDate.getTime())) return true; // Invalid date = eligible by default
  
  const now = new Date();
  const diffTime = Math.abs(now - lastDate);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  return diffDays >= 90;
};

// Active timers for radius expansion, keyed by request ID
const activeTimers = new Map();

// Map of online user ID -> Socket ID
export const onlineUsers = new Map();

export const startCoordination = async (requestId, io) => {
  try {
    const request = await db.EmergencyRequest.findById(requestId);
    if (!request || request.status !== 'pending') return;

    console.log(`[Coordination] Starting coordination for Request: ${requestId} (Hospital: ${request.hospitalName}, Blood: ${request.bloodGroup}, Units: ${request.unitsRequired})`);
    
    // Set status to active
    await db.EmergencyRequest.findByIdAndUpdate(requestId, { status: 'active', currentRadius: 10, timerStartedAt: new Date().toISOString() });
    
    // Process first wave (10km radius)
    await processCoordinationWave(requestId, 10, io);
    
    // Schedule expansion to 20km after 15 seconds (for demo visibility, normally 10-15 mins)
    const timer1 = setTimeout(async () => {
      await expandCoordinationRadius(requestId, 20, io);
    }, 15000);
    
    activeTimers.set(`${requestId}_20`, timer1);
  } catch (error) {
    console.error('[Coordination] Error starting coordination:', error);
  }
};

export const expandCoordinationRadius = async (requestId, nextRadius, io) => {
  try {
    const request = await db.EmergencyRequest.findById(requestId);
    if (!request || (request.status !== 'active' && request.status !== 'pending')) return;
    
    console.log(`[Coordination] Expanding radius for Request: ${requestId} to ${nextRadius}km`);
    
    await db.EmergencyRequest.findByIdAndUpdate(requestId, { currentRadius: nextRadius });
    
    await processCoordinationWave(requestId, nextRadius, io);
    
    // If expanding to 20km, schedule 30km expansion after another 15 seconds
    if (nextRadius === 20) {
      const timer2 = setTimeout(async () => {
        await expandCoordinationRadius(requestId, 30, io);
      }, 15000);
      activeTimers.set(`${requestId}_30`, timer2);
    }
  } catch (error) {
    console.error('[Coordination] Error expanding radius:', error);
  }
};

export const clearCoordinationTimers = (requestId) => {
  const t20 = activeTimers.get(`${requestId}_20`);
  const t30 = activeTimers.get(`${requestId}_30`);
  
  if (t20) {
    clearTimeout(t20);
    activeTimers.delete(`${requestId}_20`);
  }
  if (t30) {
    clearTimeout(t30);
    activeTimers.delete(`${requestId}_30`);
  }
  console.log(`[Coordination] Cleared timers for Request: ${requestId}`);
};

const processCoordinationWave = async (requestId, radius, io) => {
  try {
    const request = await db.EmergencyRequest.findById(requestId);
    if (!request) return;

    const hospitalLat = request.location.lat;
    const hospitalLng = request.location.lng;

    // 1. Find ALL donors in JS (avoid boolean/array issues in matchesQuery)
    const allDonors = await db.User.find({ role: 'donor' });
    
    // 2. Filter by availability, blood type, eligibility, and distance — all in JS
    const notifiedAlready = request.notifiedDonors || [];
    const acceptedAlready = request.acceptedBy || [];

    const eligibleDonors = allDonors.filter(donor => {
      // Must be available (JS-level boolean coerce)
      if (!donor.isAvailable) return false;

      // Check blood compatibility
      if (!isCompatible(donor.bloodGroup, request.bloodGroup)) return false;
      
      // Check last donation interval (90-day rule)
      if (!isEligible(donor.lastDonationDate)) return false;
      
      // Check if already notified or accepted (JS array includes)
      if (notifiedAlready.includes(donor._id)) return false;
      if (acceptedAlready.includes(donor._id)) return false;
      
      // Calculate distance
      const distance = getDistance(donor.location.lat, donor.location.lng, hospitalLat, hospitalLng);
      donor.calculatedDistance = distance;
      
      // Filter by current radius
      return distance <= radius;
    });

    console.log(`[Coordination] Found ${eligibleDonors.length} eligible donors in ${radius}km radius`);

    if (eligibleDonors.length === 0) {
      // Notify hospital that no new donors were found in this wave
      io.emit(`hospital_update_${requestId}`, {
        type: 'wave_no_donors',
        radius,
        message: `No new compatible donors found within ${radius}km.`
      });
      return;
    }

    // Sort donors by priority: distance ascending
    eligibleDonors.sort((a, b) => a.calculatedDistance - b.calculatedDistance);

    // Save newly notified donors to the request
    const newNotifiedIds = eligibleDonors.map(d => d._id);
    const updatedNotified = [...(request.notifiedDonors || []), ...newNotifiedIds];
    await db.EmergencyRequest.findByIdAndUpdate(requestId, { notifiedDonors: updatedNotified });

    // 3. Send alerts via Socket.IO and log notifications
    for (const donor of eligibleDonors) {
      // Log notification
      await db.NotificationLog.create({
        requestId,
        donorId: donor._id,
        status: 'sent',
        sentAt: new Date().toISOString()
      });

      // Send real-time socket alert if donor is online
      const socketId = onlineUsers.get(donor._id);
      if (socketId) {
        console.log(`[Coordination] Dispatching socket alert to online donor ${donor.name} (${donor._id})`);
        io.to(socketId).emit('emergency_alert', {
          requestId,
          hospitalName: request.hospitalName,
          bloodGroup: request.bloodGroup,
          unitsRequired: request.unitsRequired,
          emergencyLevel: request.emergencyLevel,
          distance: donor.calculatedDistance.toFixed(1),
          location: request.location
        });
      }
    }

    // Notify the hospital dashboard that wave was processed
    io.emit(`hospital_update_${requestId}`, {
      type: 'wave_processed',
      radius,
      notifiedCount: eligibleDonors.length,
      donors: eligibleDonors.map(d => ({
        id: d._id,
        name: d.name,
        phone: d.phone,
        bloodGroup: d.bloodGroup,
        distance: d.calculatedDistance.toFixed(1),
        status: 'Sent'
      }))
    });

  } catch (error) {
    console.error('[Coordination] Error processing coordination wave:', error);
  }
};
