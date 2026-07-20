import React, { useState } from 'react';
import { API_BASE } from '../config';

const AdminPanel = ({ onClose }) => {
  const [adminToken, setAdminToken] = useState('');
  const [email, setEmail] = useState('admin@lifelink.org');
  const [password, setPassword] = useState('');
  const [users, setUsers] = useState([]);
  const [tab, setTab] = useState('donors'); // 'donors' | 'hospitals'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadUsers = async (token) => {
    const res = await fetch(`${API_BASE}/auth/users`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load users');
    setUsers(data);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      if (data.user.role !== 'admin') {
        throw new Error('This account is not an admin account');
      }
      setAdminToken(data.token);
      await loadUsers(data.token);
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete user "${name}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(`${API_BASE}/auth/users/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      setUsers(prev => prev.filter(u => u._id !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleVerify = async (id, currentValue) => {
    try {
      const res = await fetch(`${API_BASE}/auth/users/${id}/verify`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ verified: !currentValue })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');
      setUsers(prev => prev.map(u => (u._id === id ? { ...u, verified: data.verified } : u)));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleNotifyLowStock = async (id, name) => {
    try {
      const res = await fetch(`${API_BASE}/hospitals/${id}/notify-low-stock`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to notify');
      window.alert(data.message);
    } catch (err) {
      setError(err.message);
    }
  };

  const visibleUsers = users.filter(u => (tab === 'hospitals' ? u.role === 'hospital' : u.role !== 'hospital'));

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{
        background: '#fff', borderRadius: 16, width: 'min(560px, 92vw)',
        maxHeight: '85vh', overflow: 'hidden', display: 'flex', flexDirection: 'column',
        boxShadow: '0 20px 50px rgba(0,0,0,0.3)'
      }}>
        <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: '1rem' }}>🛡️ Admin Panel</strong>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#64748B' }}>✕</button>
        </div>

        <div style={{ padding: '1.25rem', overflowY: 'auto' }}>
          {!adminToken ? (
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B' }}>ADMIN EMAIL</label>
                <input value={email} onChange={e => setEmail(e.target.value)} type="email" required
                  style={{ width: '100%', padding: '0.6rem 0.8rem', border: '1.5px solid #E2E8F0', borderRadius: 8, marginTop: 4 }} />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B' }}>PASSWORD</label>
                <input value={password} onChange={e => setPassword(e.target.value)} type="password" required
                  style={{ width: '100%', padding: '0.6rem 0.8rem', border: '1.5px solid #E2E8F0', borderRadius: 8, marginTop: 4 }} />
              </div>
              {error && <div style={{ color: '#991B1B', fontSize: '0.8rem' }}>{error}</div>}
              <button type="submit" disabled={loading} style={{
                background: '#1E293B', color: '#fff', fontWeight: 700, padding: '0.7rem', borderRadius: 8, marginTop: 4
              }}>{loading ? 'Logging in...' : 'Log in as Admin'}</button>
              <div style={{ fontSize: '0.72rem', color: '#94A3B8', textAlign: 'center' }}>
                Demo admin: admin@lifelink.org / admin123 (after seeding)
              </div>
            </form>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {error && <div style={{ color: '#991B1B', fontSize: '0.8rem' }}>{error}</div>}

              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button onClick={() => setTab('donors')} style={{
                  flex: 1, padding: '0.5rem', borderRadius: 8, fontWeight: 700, fontSize: '0.8rem',
                  background: tab === 'donors' ? '#1E293B' : '#F1F5F9', color: tab === 'donors' ? '#fff' : '#334155'
                }}>Donors & Admins</button>
                <button onClick={() => setTab('hospitals')} style={{
                  flex: 1, padding: '0.5rem', borderRadius: 8, fontWeight: 700, fontSize: '0.8rem',
                  background: tab === 'hospitals' ? '#1E293B' : '#F1F5F9', color: tab === 'hospitals' ? '#fff' : '#334155'
                }}>Hospitals</button>
              </div>

              <div style={{ fontSize: '0.78rem', color: '#64748B', fontWeight: 700 }}>{visibleUsers.length} shown</div>
              {visibleUsers.map(u => {
                const lowGroups = u.role === 'hospital'
                  ? Object.entries(u.bloodInventory || {}).filter(([, units]) => units < 5)
                  : [];
                return (
                <div key={u._id} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  border: '1px solid #E2E8F0', borderRadius: 10, padding: '0.6rem 0.85rem'
                }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                      {u.name} <span style={{ fontWeight: 500, color: '#94A3B8', fontSize: '0.72rem' }}>({u.role})</span>
                      {u.verified && <span title="Verified" style={{ marginLeft: 4 }}>✅</span>}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
                      {u.email} · {u.role === 'hospital' ? (u.city || 'no city set') : u.bloodGroup}
                    </div>
                    {lowGroups.length > 0 && (
                      <div style={{ fontSize: '0.7rem', color: '#991B1B', fontWeight: 700, marginTop: 3 }}>
                        🔴 Low stock: {lowGroups.map(([bg, units]) => `${bg} (${units})`).join(', ')}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    {lowGroups.length > 0 && (
                      <button onClick={() => handleNotifyLowStock(u._id, u.name)} style={{
                        background: '#FEF2F2', color: '#991B1B', border: '1px solid #FECACA',
                        borderRadius: 8, padding: '0.4rem 0.6rem', fontSize: '0.72rem', fontWeight: 700
                      }}>🔔 Notify</button>
                    )}
                    {u.role !== 'admin' && (
                      <button onClick={() => handleToggleVerify(u._id, u.verified)} style={{
                        background: u.verified ? '#FEF3C7' : '#F0FDF4',
                        color: u.verified ? '#92400E' : '#15803D',
                        border: '1px solid ' + (u.verified ? '#FDE68A' : '#BBF7D0'),
                        borderRadius: 8, padding: '0.4rem 0.6rem', fontSize: '0.72rem', fontWeight: 700
                      }}>{u.verified ? 'Unverify' : 'Verify'}</button>
                    )}
                    {u.role !== 'admin' && (
                      <button onClick={() => handleDelete(u._id, u.name)} style={{
                        background: '#FEF2F2', color: '#991B1B', border: '1px solid #FECACA',
                        borderRadius: 8, padding: '0.4rem 0.7rem', fontSize: '0.75rem', fontWeight: 700
                      }}>Delete</button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminPanel;
