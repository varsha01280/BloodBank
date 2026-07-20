import React, { useState } from 'react';
import { API_BASE } from '../config';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const GuestRequestForm = ({ onClose, onSuccess }) => {
  const [form, setForm] = useState({
    patientName: '', requesterName: '', requesterPhone: '',
    bloodGroup: 'O+', unitsRequired: 1, reason: 'Accident',
    hospitalName: '', lat: '', lng: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation not supported on this device/browser');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setForm(f => ({ ...f, lat: pos.coords.latitude, lng: pos.coords.longitude })),
      (err) => setError('Could not get location: ' + err.message)
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.requesterName || !form.requesterPhone || !form.hospitalName || !form.lat || !form.lng) {
      setError('Please fill in all fields and set a location.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/emergency/raise`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalName: form.hospitalName,
          bloodGroup: form.bloodGroup,
          unitsRequired: Number(form.unitsRequired),
          emergencyLevel: 'Critical',
          location: { lat: Number(form.lat), lng: Number(form.lng) },
          raisedBy: 'guest',
          requesterName: form.requesterName,
          requesterPhone: form.requesterPhone,
          patientName: form.patientName,
          reason: form.reason
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit request');
      setSuccess(true);
      onSuccess && onSuccess(data.request);
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  if (success) {
    return (
      <div className="panel-card" style={{ textAlign: 'center', padding: '2rem' }}>
        <div style={{ fontSize: '2.5rem' }}>✅</div>
        <h3 style={{ margin: '0.5rem 0' }}>Request sent</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Nearby compatible donors are being alerted right now. We'll notify you the moment someone accepts.
        </p>
        <button className="btn-demo-action" style={{ marginTop: '1rem' }} onClick={onClose}>Close</button>
      </div>
    );
  }

  return (
    <div className="panel-card">
      <div className="panel-title">
        🩸 Request Blood for Someone
      </div>
      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
        Use this if a family member, friend, or accident victim needs blood urgently — you don't need a donor or hospital account.
      </p>
      <form onSubmit={handleSubmit} className="form-grid">
        <div className="form-group" style={{ gridColumn: 'span 2' }}>
          <label>Your Name (Requester)</label>
          <input className="form-control" value={form.requesterName} onChange={set('requesterName')} required />
        </div>
        <div className="form-group">
          <label>Your Phone</label>
          <input className="form-control" value={form.requesterPhone} onChange={set('requesterPhone')} required />
        </div>
        <div className="form-group">
          <label>Patient Name (optional)</label>
          <input className="form-control" value={form.patientName} onChange={set('patientName')} />
        </div>
        <div className="form-group">
          <label>Blood Group Needed</label>
          <select className="form-control" value={form.bloodGroup} onChange={set('bloodGroup')}>
            {BLOOD_GROUPS.map(bg => <option key={bg} value={bg}>{bg}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label>Units Needed</label>
          <input className="form-control" type="number" min="1" max="10" value={form.unitsRequired} onChange={set('unitsRequired')} required />
        </div>
        <div className="form-group">
          <label>Reason</label>
          <select className="form-control" value={form.reason} onChange={set('reason')}>
            <option>Accident</option>
            <option>Surgery</option>
            <option>Childbirth</option>
            <option>Illness</option>
            <option>Other</option>
          </select>
        </div>
        <div className="form-group">
          <label>Nearest Hospital Name</label>
          <input className="form-control" value={form.hospitalName} onChange={set('hospitalName')} placeholder="e.g. Apollo Hospital, Chennai" required />
        </div>
        <div className="form-group" style={{ gridColumn: 'span 2' }}>
          <label>Location</label>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input className="form-control" type="number" step="any" placeholder="Lat" value={form.lat} onChange={set('lat')} style={{ width: '35%' }} required />
            <input className="form-control" type="number" step="any" placeholder="Lng" value={form.lng} onChange={set('lng')} style={{ width: '35%' }} required />
            <button type="button" className="btn-demo-action" onClick={useMyLocation} style={{ width: '30%' }}>📍 Use my location</button>
          </div>
        </div>
        {error && <div style={{ gridColumn: 'span 2', color: 'var(--error)', fontSize: '0.85rem' }}>{error}</div>}
        <div style={{ gridColumn: 'span 2', display: 'flex', gap: '0.5rem' }}>
          <button className="btn-submit-emergency" type="submit" disabled={loading} style={{ flex: 1 }}>
            {loading ? 'Sending...' : 'Send Blood Request'}
          </button>
          {onClose && <button type="button" className="btn-demo-action" onClick={onClose}>Cancel</button>}
        </div>
      </form>
    </div>
  );
};

export default GuestRequestForm;
