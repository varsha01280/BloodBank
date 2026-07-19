import React, { useState, useEffect, useRef } from 'react';
import { API_BASE } from '../config';
import { useApp } from '../context/AppContext';

// Individual Request Card with Socket Subscription
const ActiveRequestMonitor = ({ request, onCancel }) => {
  const { socket, showBannerNotification } = useApp();
  const [logs, setLogs] = useState([]);
  const [notifiedDonors, setNotifiedDonors] = useState([]);
  const [reqState, setReqState] = useState(request);
  const consoleBottomRef = useRef(null);

  // Initialize initial console logs and donors
  useEffect(() => {
    const timeStr = new Date(request.createdAt).toLocaleTimeString();
    const initialLogs = [
      `[${timeStr}] Initializing Emergency Response Engine...`,
      `[${timeStr}] Target Blood Type: ${request.bloodGroup} | Units needed: ${request.unitsRequired}`,
      `[${timeStr}] Hospital coordinates: Lat ${request.location.lat}, Lng ${request.location.lng}`,
      `[${timeStr}] Activating search wave 1: 10km radius.`
    ];
    setLogs(initialLogs);
    
    // Fetch initial status details
    fetchRequestDetails();
  }, [request]);

  // Fetch initial details
  const fetchRequestDetails = async () => {
    try {
      const res = await fetch(`${API_BASE}/emergency/status/${request._id}`);
      if (res.ok) {
        const data = await res.json();
        setReqState(data.request);
        setNotifiedDonors(data.donors || []);

        // Populate logs with historical actions if any (functional update so we
        // never clobber log lines that arrived via socket between renders)
        setLogs(prevLogs => {
          const newLogs = [...prevLogs];
          data.donors.forEach(donor => {
            if (donor.status === 'Accepted') {
              newLogs.push(`[System] Donor ${donor.name} accepted. ETA: ${Math.ceil(donor.distance * 2 + 3)} min.`);
            } else if (donor.status === 'Declined') {
              newLogs.push(`[System] Donor ${donor.name} declined alert.`);
            }
          });
          return [...new Set(newLogs)];
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Scroll to bottom of console
  useEffect(() => {
    if (consoleBottomRef.current) {
      consoleBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  // Subscribe to real-time socket events for this specific request
  useEffect(() => {
    if (!socket) return;

    const eventName = `hospital_update_${request._id}`;
    
    console.log(`[Socket] Subscribing to: ${eventName}`);

    socket.on(eventName, (data) => {
      const timeStr = new Date().toLocaleTimeString();
      console.log(`[Socket] Received event [${eventName}]:`, data);

      if (data.type === 'wave_processed') {
        setLogs(prev => [
          ...prev,
          `[${timeStr}] Wave ${data.radius}km processed: notified ${data.notifiedCount} compatible donor(s).`
        ]);
        // Merge donors
        setNotifiedDonors(prev => {
          const existingIds = prev.map(d => d.id);
          const newDonors = data.donors.filter(d => !existingIds.includes(d.id));
          return [...prev, ...newDonors];
        });
      }

      else if (data.type === 'wave_no_donors') {
        setLogs(prev => [
          ...prev,
          `[${timeStr}] Wave ${data.radius}km processed: 0 compatible donors found in boundary.`
        ]);
      }

      else if (data.type === 'donor_accepted') {
        setLogs(prev => [
          ...prev,
          `[${timeStr}] DONOR RESPONSE: ${data.donor.name} (${data.donor.distance} km away) ACCEPTED. ETA: ${Math.ceil(data.donor.distance * 2 + 3)} mins.`
        ]);

        // Update list status
        setNotifiedDonors(prev => prev.map(d => d.id === data.donor.id ? { ...d, status: 'Accepted' } : d));
        
        // Update request status
        setReqState(prev => ({
          ...prev,
          acceptedBy: [...(prev.acceptedBy || []), data.donor.id],
          status: data.isFulfilled ? 'fulfilled' : prev.status
        }));

        if (data.isFulfilled) {
          setLogs(prev => [
            ...prev,
            `[${timeStr}] SUCCESS: Emergency request fulfilled (Required donor count met). halting expansion.`
          ]);
          showBannerNotification(`Request fulfilled! Donors are en-route.`, 'success');
        }
      }

      else if (data.type === 'donor_declined') {
        setLogs(prev => [
          ...prev,
          `[${timeStr}] DONOR RESPONSE: ${data.donorName} DECLINED request.`
        ]);
        setNotifiedDonors(prev => prev.map(d => d.id === data.donorId ? { ...d, status: 'Declined' } : d));
      }

      else if (data.type === 'request_closed') {
        setLogs(prev => [
          ...prev,
          `[${timeStr}] Request closed by hospital.`
        ]);
        setReqState(prev => ({ ...prev, status: 'closed' }));
      }
    });

    return () => {
      console.log(`[Socket] Unsubscribing from: ${eventName}`);
      socket.off(eventName);
    };
  }, [socket, request._id]);

  return (
    <div className="active-request-card" style={{ borderLeft: reqState.status === 'fulfilled' ? '5px solid var(--success)' : reqState.status === 'closed' ? '5px solid var(--text-muted)' : '5px solid var(--primary)' }}>
      <div className="card-header-row">
        <div>
          <span className="level-badge critical" style={{
            backgroundColor: reqState.emergencyLevel === 'Critical' ? '#FEE2E2' : reqState.emergencyLevel === 'Medium' ? '#FEF3C7' : '#E0F2FE',
            color: reqState.emergencyLevel === 'Critical' ? '#991B1B' : reqState.emergencyLevel === 'Medium' ? '#92400E' : '#075985'
          }}>
            {reqState.emergencyLevel}
          </span>
          <h4 style={{ margin: '0.25rem 0' }}>Request Group: <span style={{ color: 'var(--primary)', fontSize: '1.2rem' }}>{reqState.bloodGroup}</span></h4>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Hospital: {reqState.hospitalName}</p>
        </div>
        
        <div style={{ textAlign: 'right' }}>
          <div className="status-indicator">
            <span className={`status-dot ${reqState.status}`} />
            <span style={{ textTransform: 'capitalize', color: 'var(--text-main)' }}>{reqState.status === 'fulfilled' ? 'Fulfilled' : reqState.status === 'closed' ? 'Closed' : `Active (${reqState.currentRadius}km)`}</span>
          </div>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            Accepted: {reqState.acceptedBy?.length || 0} / {reqState.unitsRequired} unit(s)
          </p>
        </div>
      </div>

      {/* Real-time Socket Console Logger */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>LIVE COORDINATION STREAM</span>
        <div className="donor-console">
          {logs.map((log, index) => {
            let lineClass = 'console-line';
            if (log.includes('SUCCESS') || log.includes('accepted')) lineClass += ' console-success';
            else if (log.includes('DECLINED') || log.includes('declined')) lineClass += ' console-error';
            else if (log.includes('expanding') || log.includes('Wave')) lineClass += ' console-warning';
            else if (log.includes('notified')) lineClass += ' console-info';
            
            return (
              <div key={index} className={lineClass}>
                {log}
              </div>
            );
          })}
          <div ref={consoleBottomRef} />
        </div>
      </div>

      {/* En-route confirmation banner */}
      {notifiedDonors.some(d => d.status === 'Accepted') && (
        <div style={{
          display: 'flex', flexDirection: 'column', gap: '0.35rem',
          background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 10,
          padding: '0.65rem 0.85rem', marginTop: '0.25rem'
        }}>
          {notifiedDonors.filter(d => d.status === 'Accepted').map(d => (
            <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: '#15803D', fontWeight: 700 }}>
              <span>🚗</span>
              <span>{d.name.split(' (')[0]} is en route — ETA {Math.ceil(d.distance * 2 + 3)} min ({d.distance} km away)</span>
            </div>
          ))}
        </div>
      )}

      {/* Notified Donor Status Grid */}
      {notifiedDonors.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginTop: '0.25rem' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>TARGETED RESPONDERS</span>
          <div className="donor-grid-visualizer">
            {notifiedDonors.map((donor) => (
              <div key={donor.id} className={`visual-donor-card ${donor.status.toLowerCase()}`}>
                <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{donor.name.split(' (')[0]}</div>
                <div style={{ fontSize: '0.75rem', opacity: 0.85 }}>{donor.distance} km ({donor.bloodGroup})</div>
                <div className="visual-donor-status">{donor.status}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Controls */}
      {reqState.status === 'active' && (
        <button
          onClick={() => onCancel(reqState._id)}
          className="btn-demo-action"
          style={{ alignSelf: 'flex-end', marginTop: '0.5rem', color: 'var(--error)', borderColor: '#FECACA', backgroundColor: '#FEF2F2' }}
        >
          Cancel Request
        </button>
      )}
    </div>
  );
};

const HospitalTrigger = () => {
  const { activeRequests, fetchActiveRequests, showBannerNotification } = useApp();

  // Form State
  const [bloodGroup, setBloodGroup] = useState('O-');
  const [unitsRequired, setUnitsRequired] = useState(2);
  const [emergencyLevel, setEmergencyLevel] = useState('Critical');
  const [hospitalName, setHospitalName] = useState("St. John's Emergency Hospital");
  const [lat, setLat] = useState(12.9716); // Hospital default coordinates
  const [lng, setLng] = useState(77.5946);

  useEffect(() => {
    fetchActiveRequests();
  }, []);

  const handleRaiseEmergency = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/emergency/raise`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalName,
          bloodGroup,
          unitsRequired: Number(unitsRequired),
          emergencyLevel,
          location: { lat, lng }
        })
      });

      if (res.ok) {
        showBannerNotification('Emergency alert triggered successfully!', 'success');
        fetchActiveRequests();
      } else {
        const data = await res.json();
        showBannerNotification(data.error || 'Failed to trigger emergency', 'error');
      }
    } catch (err) {
      console.error(err);
      showBannerNotification('Error submitting request', 'error');
    }
  };

  const handleCancelRequest = async (requestId) => {
    try {
      const res = await fetch(`${API_BASE}/emergency/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId })
      });
      if (res.ok) {
        showBannerNotification('Emergency request closed', 'info');
        fetchActiveRequests();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="hospital-section">
      {/* 1. Trigger Panel Form */}
      <div className="panel-card">
        <div className="panel-title">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ color: 'var(--primary)' }}>
            <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
          </svg>
          Hospital Dispatch Center
        </div>
        
        <form onSubmit={handleRaiseEmergency} className="form-grid">
          <div className="form-group" style={{ gridColumn: 'span 2' }}>
            <label>Hospital Name</label>
            <input className="form-control" type="text" value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} required />
          </div>

          <div className="form-group">
            <label>Blood Group Required</label>
            <select className="form-control" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
              {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => <option key={bg} value={bg}>{bg}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label>Units Needed</label>
            <input className="form-control" type="number" min="1" max="10" value={unitsRequired} onChange={(e) => setUnitsRequired(e.target.value)} required />
          </div>

          <div className="form-group">
            <label>Emergency Priority</label>
            <select className="form-control" value={emergencyLevel} onChange={(e) => setEmergencyLevel(e.target.value)}>
              <option value="Low">Low (General Stock)</option>
              <option value="Medium">Medium (Scheduled Surgery)</option>
              <option value="Critical">Critical (Active Emergency)</option>
            </select>
          </div>

          <div className="form-group">
            <label>Location Coordinates (Hospital)</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input className="form-control" type="number" step="any" placeholder="Lat" value={lat} onChange={(e) => setLat(parseFloat(e.target.value))} style={{ width: '50%' }} required />
              <input className="form-control" type="number" step="any" placeholder="Lng" value={lng} onChange={(e) => setLng(parseFloat(e.target.value))} style={{ width: '50%' }} required />
            </div>
          </div>

          <div style={{ gridColumn: 'span 2' }}>
            <button className="btn-submit-emergency" type="submit">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>
              </svg>
              INTRUDE & COORDINATE DONORS
            </button>
          </div>
        </form>
      </div>

      {/* 2. Active Requests Panel */}
      <div className="panel-card" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem', minHeight: '380px' }}>
        <div className="panel-title" style={{ marginBottom: 0 }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ color: 'var(--primary)' }}>
            <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
          </svg>
          Active Emergency Alerts ({activeRequests.length})
        </div>

        {activeRequests.length === 0 ? (
          <div style={{
            margin: 'auto',
            textAlign: 'center',
            color: 'var(--text-muted)',
            fontSize: '0.9rem',
            padding: '2rem'
          }}>
            No active emergencies. Fill out the form above to dispatch alerts.
          </div>
        ) : (
          <div className="emergency-list" style={{ overflowY: 'auto', flex: 1, maxHeight: '420px' }}>
            {activeRequests.map((request) => (
              <ActiveRequestMonitor
                key={request._id}
                request={request}
                onCancel={handleCancelRequest}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default HospitalTrigger;
