import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { API_BASE } from '../config';

// Leaflet's default marker icons reference image paths that break under
// bundlers like Vite — rebuild them from the installed package's assets.
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png'
});

const hospitalIcon = new L.Icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41], iconAnchor: [12, 41]
});

const campIcon = new L.Icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x-green.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41], iconAnchor: [12, 41]
});

const DEFAULT_CENTER = [11.1271, 78.6569]; // roughly central Tamil Nadu

const NearbyMap = () => {
  const [query, setQuery] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [hospitals, setHospitals] = useState([]);
  const [camps, setCamps] = useState([]);
  const [loading, setLoading] = useState(false);

  const search = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set('q', query);
      if (bloodGroup) params.set('bloodGroup', bloodGroup);
      const [hRes, cRes] = await Promise.all([
        fetch(`${API_BASE}/hospitals?${params.toString()}`),
        fetch(`${API_BASE}/camps`)
      ]);
      setHospitals(await hRes.json());
      setCamps(await cRes.json());
    } catch (err) {
      console.error('Error loading map data:', err);
    }
    setLoading(false);
  };

  useEffect(() => { search(); }, []);

  return (
    <div className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div className="panel-title" style={{ marginBottom: 0 }}>🗺️ Nearby Hospitals & Camps</div>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <input
          className="form-control" style={{ flex: 2, minWidth: 160 }}
          placeholder="Search hospital name or city..."
          value={query} onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && search()}
        />
        <select className="form-control" style={{ flex: 1, minWidth: 110 }} value={bloodGroup} onChange={e => setBloodGroup(e.target.value)}>
          <option value="">Any blood group</option>
          {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => <option key={bg} value={bg}>{bg}</option>)}
        </select>
        <button className="btn-demo-action" onClick={search}>{loading ? '...' : 'Search'}</button>
      </div>

      <div style={{ height: 320, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border-color)' }}>
        <MapContainer center={DEFAULT_CENTER} zoom={7} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {hospitals.map(h => (
            <Marker key={h._id} position={[h.location.lat, h.location.lng]} icon={hospitalIcon}>
              <Popup>
                <strong>{h.name}</strong> {h.verified && '✅'}<br />
                {h.city}<br />
                {h.bloodInventory && Object.entries(h.bloodInventory).map(([bg, units]) => (
                  <span key={bg} style={{ marginRight: 6, color: units < 3 ? 'red' : 'inherit' }}>{bg}: {units}</span>
                ))}
              </Popup>
            </Marker>
          ))}
          {camps.map(c => (
            <Marker key={c._id} position={[c.location.lat, c.location.lng]} icon={campIcon}>
              <Popup>
                <strong>🏕️ {c.name}</strong><br />
                {c.city} — {c.date}<br />
                Organizer: {c.organizer || 'N/A'}<br />
                {c.registeredDonors?.length || 0} donors registered
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>

      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
        📍 {hospitals.length} hospitals · 🏕️ {camps.length} camps shown
      </div>

      {hospitals.some(h => h.lowGroups?.length > 0) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--error)' }}>🔴 LOW STOCK ALERTS</div>
          {hospitals.filter(h => h.lowGroups?.length > 0).map(h => (
            <div key={h._id} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '0.45rem 0.7rem'
            }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{h.name} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>({h.city})</span></span>
              <span style={{ fontSize: '0.72rem', color: 'var(--error)', fontWeight: 700 }}>
                {h.lowGroups.map(g => `${g.bloodGroup}:${g.units}`).join(' · ')}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default NearbyMap;
