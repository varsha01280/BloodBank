import React, { useEffect, useState } from 'react';
import { API_BASE } from '../config';

const BloodStatsPanel = () => {
  const [counts, setCounts] = useState([]);
  const [overview, setOverview] = useState(null);

  const load = async () => {
    try {
      const [countsRes, overviewRes] = await Promise.all([
        fetch(`${API_BASE}/stats/blood-counts`),
        fetch(`${API_BASE}/stats/overview`)
      ]);
      setCounts(await countsRes.json());
      setOverview(await overviewRes.json());
    } catch (err) {
      console.error('Error loading stats:', err);
    }
  };

  useEffect(() => {
    load();
    const interval = setInterval(load, 15000); // refresh every 15s
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="panel-card">
      <div className="panel-title">📊 Live Blood Availability</div>

      {overview && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.6rem', marginBottom: '1rem' }}>
          {[
            { label: 'Total Donors', value: overview.totalDonors, color: 'var(--primary)' },
            { label: 'Available Now', value: overview.availableDonors, color: 'var(--success)' },
            { label: 'Active Requests', value: overview.activeRequests, color: 'var(--warning)' },
            { label: 'Fulfilled', value: overview.fulfilledRequests, color: 'var(--success)' },
            { label: 'Hospitals', value: overview.totalHospitals, color: 'var(--primary)' },
            { label: 'Low Stock Hospitals', value: overview.lowStockHospitals, color: 'var(--error)' }
          ].map(card => (
            <div key={card.label} style={{
              border: '1px solid var(--border-color)', borderRadius: 10, padding: '0.6rem 0.75rem', background: '#fff'
            }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: card.color }}>{card.value}</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>{card.label}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
        DONOR COUNT BY BLOOD GROUP (🔴 = rare / critically low)
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: '0.5rem' }}>
        {counts.map(c => (
          <div key={c.bloodGroup} style={{
            border: `1.5px solid ${c.isCritical ? '#FECACA' : 'var(--border-color)'}`,
            background: c.isCritical ? '#FEF2F2' : '#fff',
            borderRadius: 10, padding: '0.5rem', textAlign: 'center'
          }}>
            <div style={{ fontWeight: 800, fontSize: '1.1rem', color: c.isCritical ? 'var(--error)' : 'var(--text-main)' }}>
              {c.bloodGroup} {c.isRare && '🔴'}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{c.available} available</div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default BloodStatsPanel;
