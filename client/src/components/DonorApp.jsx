import React, { useState, useEffect, useRef } from 'react';
import { API_BASE } from '../config';
import { useApp } from '../context/AppContext';

const DonorApp = () => {
  const {
    user,
    activeAlert,
    setActiveAlert,
    login,
    register,
    logout,
    updateProfile,
    toggleAvailability,
    showBannerNotification,
    fetchDonorAlerts
  } = useApp();

  const [authTab, setAuthTab] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O-');
  const [age, setAge] = useState(25);
  const [gender, setGender] = useState('Male');
  const [weight, setWeight] = useState(70);
  const [lastDonationDate, setLastDonationDate] = useState('');
  const [loading, setLoading] = useState(false);

  const [countdown, setCountdown] = useState(30);
  const timerRef = useRef(null);
  const [navigationRequest, setNavigationRequest] = useState(null);
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'profile'

  // Poll for alerts every 5 seconds once logged in
  useEffect(() => {
    if (user && user.role === 'donor') {
      fetchDonorAlerts();
      const pollInterval = setInterval(fetchDonorAlerts, 5000);
      return () => clearInterval(pollInterval);
    }
  }, [user]);

  // Countdown timer for active alert
  useEffect(() => {
    if (activeAlert) {
      setCountdown(30);
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            handleDecline();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [activeAlert]);

  const handleQuickLogin = (roleMail) => {
    setEmail(roleMail);
    setPassword('password123');
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try { await login(email, password); } catch (err) {}
    setLoading(false);
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      // Use Bengaluru hospital area as default location for new registrations
      await register({
        name, email, phone, password, bloodGroup,
        age: Number(age), gender, weight: Number(weight),
        lastDonationDate,
        location: { lat: 12.9554, lng: 77.5684 },
        role: 'donor'
      });
    } catch (err) {}
    setLoading(false);
  };

  const handleAccept = async () => {
    if (!activeAlert || !user) return;
    try {
      const res = await fetch(`${API_BASE}/emergency/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: activeAlert.requestId || activeAlert._id, donorId: user._id })
      });
      if (res.ok) {
        setNavigationRequest(activeAlert);
        setActiveAlert(null);
        showBannerNotification('Emergency accepted! En route to hospital.', 'success');
      } else {
        const err = await res.json();
        showBannerNotification(err.error || 'Failed to accept', 'error');
        setActiveAlert(null);
      }
    } catch (error) { console.error(error); }
  };

  const handleDecline = async () => {
    if (!activeAlert || !user) return;
    try {
      await fetch(`${API_BASE}/emergency/decline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: activeAlert.requestId || activeAlert._id, donorId: user._id })
      });
    } catch (error) { console.error(error); }
    setActiveAlert(null);
    showBannerNotification('Alert declined', 'info');
  };

  const getCooldownDays = () => {
    if (!user?.lastDonationDate) return 0;
    const lastDate = new Date(user.lastDonationDate);
    const ninetyDaysLater = new Date(lastDate.getTime() + 90 * 24 * 60 * 60 * 1000);
    const now = new Date();
    if (now > ninetyDaysLater) return 0;
    return Math.ceil((ninetyDaysLater - now) / (1000 * 60 * 60 * 24));
  };

  const cooldownDays = getCooldownDays();
  const isEligible = cooldownDays === 0;

  // ─── ALERT OVERLAY ──────────────────────────────────────────────────────────
  if (activeAlert) {
    return (
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
        background: 'linear-gradient(160deg, #C62828 0%, #E53935 40%, #B71C1C 100%)',
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        padding: '2rem 1.5rem 2.5rem', color: '#fff', zIndex: 999,
        animation: 'alertPulse 2s ease-in-out infinite'
      }}>
        <style>{`
          @keyframes alertPulse { 0%,100% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } }
          @keyframes ripple { 0% { transform: scale(0.9); box-shadow: 0 0 0 0 rgba(255,255,255,0.5); } 70% { transform: scale(1.05); box-shadow: 0 0 0 25px rgba(255,255,255,0); } 100% { transform: scale(0.9); box-shadow: 0 0 0 0 rgba(255,255,255,0); } }
        `}</style>

        {/* Header */}
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '2px', opacity: 0.8, marginBottom: '0.5rem', textTransform: 'uppercase' }}>
            🚨 CRITICAL BLOOD REQUEST
          </div>
          <div style={{
            width: 80, height: 80, borderRadius: '50%', background: 'rgba(255,255,255,0.15)',
            margin: '0 auto 0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '2.5rem', animation: 'ripple 1.8s ease-in-out infinite'
          }}>🩸</div>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 800, lineHeight: 1.2 }}>EMERGENCY BLOOD REQUEST</h2>
        </div>

        {/* Info Card */}
        <div style={{ background: 'rgba(255,255,255,0.12)', borderRadius: 16, padding: '1.25rem', backdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.2)' }}>
          {[
            ['Hospital', activeAlert.hospitalName],
            ['Blood Group', activeAlert.bloodGroup],
            ['Units Needed', `${activeAlert.unitsRequired} unit(s)`],
            ['Your Distance', `${activeAlert.distance} km away`],
          ].map(([label, value]) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
              <span style={{ fontSize: '0.8rem', opacity: 0.75 }}>{label}</span>
              <span style={{ fontWeight: 700, fontSize: label === 'Blood Group' ? '1.3rem' : '0.95rem' }}>{value}</span>
            </div>
          ))}
        </div>

        {/* Timer */}
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '3rem', fontWeight: 900, lineHeight: 1 }}>
            {String(Math.floor(countdown / 60)).padStart(2,'0')}:{String(countdown % 60).padStart(2,'0')}
          </div>
          <div style={{ fontSize: '0.72rem', opacity: 0.7, marginTop: 4, textTransform: 'uppercase', letterSpacing: 1 }}>seconds to respond</div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <button onClick={handleAccept} style={{
            background: '#fff', color: '#C62828', fontWeight: 800,
            fontSize: '1.05rem', padding: '0.9rem', borderRadius: 14,
            border: 'none', cursor: 'pointer', boxShadow: '0 8px 20px rgba(0,0,0,0.2)'
          }}>
            ✓ ACCEPT & NAVIGATE
          </button>
          <button onClick={handleDecline} style={{
            background: 'rgba(255,255,255,0.15)', color: '#fff',
            fontWeight: 600, padding: '0.8rem', borderRadius: 14,
            border: '1px solid rgba(255,255,255,0.3)', cursor: 'pointer'
          }}>
            Decline
          </button>
        </div>
      </div>
    );
  }

  // ─── NAVIGATION SCREEN ──────────────────────────────────────────────────────
  if (navigationRequest) {
    const eta = Math.ceil(parseFloat(navigationRequest.distance || 5) * 2 + 3);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#fff' }}>
        <div style={{ background: 'linear-gradient(135deg, #1B5E20, #2E7D32)', color: '#fff', padding: '1.25rem 1.25rem 2rem', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '0.4rem' }}>🏥</div>
          <h3 style={{ fontWeight: 800, fontSize: '1.1rem', color: '#fff', margin: 0 }}>En Route to Hospital</h3>
          <p style={{ fontSize: '0.8rem', opacity: 0.8, marginTop: 4 }}>Hospital has been notified</p>
        </div>

        <div style={{ flex: 1, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Destination Card */}
          <div style={{ border: '1px solid #E2E8F0', borderRadius: 14, padding: '1rem', background: '#F8FAFC' }}>
            <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>Destination</div>
            <div style={{ fontWeight: 700, fontSize: '1rem' }}>{navigationRequest.hospitalName}</div>
            <div style={{ fontSize: '0.8rem', color: '#64748B', marginTop: 2 }}>{navigationRequest.bloodGroup} · {navigationRequest.unitsRequired} units needed</div>
          </div>

          {/* ETA Card */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            {[
              { label: 'Distance', value: `${navigationRequest.distance} km`, icon: '📍' },
              { label: 'Est. ETA', value: `~${eta} min`, icon: '⏱️' },
            ].map(({ label, value, icon }) => (
              <div key={label} style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 12, padding: '0.75rem', textAlign: 'center' }}>
                <div style={{ fontSize: '1.4rem' }}>{icon}</div>
                <div style={{ fontWeight: 800, color: '#15803D', fontSize: '1.1rem' }}>{value}</div>
                <div style={{ fontSize: '0.7rem', color: '#4ADE80' }}>{label}</div>
              </div>
            ))}
          </div>

          {/* Mock Map */}
          <div style={{ height: 140, background: 'linear-gradient(135deg, #E2E8F0, #CBD5E1)', borderRadius: 14, position: 'relative', overflow: 'hidden', border: '1px solid #E2E8F0' }}>
            <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', fontSize: '1.75rem' }}>🏥</div>
            <div style={{ position: 'absolute', top: '20%', left: '20%', fontSize: '1.25rem' }}>📍</div>
            <div style={{ position: 'absolute', top: '33%', left: '30%', width: '32%', height: 2, background: '#64748B', transform: 'rotate(-30deg)', borderTop: '2px dashed #94A3B8' }}></div>
            <div style={{ position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)', background: 'rgba(255,255,255,0.85)', padding: '3px 10px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 600 }}>Live Route</div>
          </div>

          <button
            onClick={() => {
              setNavigationRequest(null);
              showBannerNotification('Thank you! Your donation will save a life 🙏', 'success');
            }}
            style={{ background: 'linear-gradient(135deg, #15803D, #16A34A)', color: '#fff', fontWeight: 700, padding: '0.9rem', borderRadius: 14, border: 'none', cursor: 'pointer', marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            ✓ ARRIVED & DONATED
          </button>
        </div>
      </div>
    );
  }

  // ─── AUTH SCREEN ─────────────────────────────────────────────────────────────
  if (!user) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#fff' }}>
        {/* Header */}
        <div style={{ background: 'linear-gradient(160deg, #C62828, #E53935)', padding: '2rem 1.5rem 2.5rem', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '0.4rem' }}>🩸</div>
          <h1 style={{ color: '#fff', fontWeight: 900, fontSize: '1.8rem', margin: 0, letterSpacing: -1 }}>LifeLink</h1>
          <p style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.8rem', marginTop: 4 }}>Emergency Blood Response Network</p>
        </div>

        <div style={{ flex: 1, padding: '0 1.5rem', overflowY: 'auto', paddingTop: '1.5rem' }}>
          {/* Tabs */}
          <div style={{ display: 'flex', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden', marginBottom: '1.25rem' }}>
            {['login', 'register'].map(tab => (
              <button key={tab} onClick={() => setAuthTab(tab)} style={{
                flex: 1, padding: '0.6rem', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: '0.85rem',
                textTransform: 'uppercase', letterSpacing: 0.5,
                background: authTab === tab ? '#E53935' : 'transparent',
                color: authTab === tab ? '#fff' : '#64748B',
                transition: 'all 0.2s'
              }}>{tab}</button>
            ))}
          </div>

          {authTab === 'login' ? (
            <form onSubmit={handleLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B', display: 'block', marginBottom: 4 }}>EMAIL ADDRESS</label>
                <input style={{ width: '100%', padding: '0.7rem 0.9rem', border: '1.5px solid #E2E8F0', borderRadius: 10, fontSize: '0.95rem', background: '#F8FAFC', boxSizing: 'border-box' }}
                  type="email" placeholder="donor@lifelink.org" value={email} onChange={e => setEmail(e.target.value)} required />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B', display: 'block', marginBottom: 4 }}>PASSWORD</label>
                <input style={{ width: '100%', padding: '0.7rem 0.9rem', border: '1.5px solid #E2E8F0', borderRadius: 10, fontSize: '0.95rem', background: '#F8FAFC', boxSizing: 'border-box' }}
                  type="password" placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} required />
              </div>
              <button type="submit" disabled={loading} style={{
                background: loading ? '#94A3B8' : 'linear-gradient(135deg, #C62828, #E53935)',
                color: '#fff', fontWeight: 700, padding: '0.85rem', borderRadius: 12,
                border: 'none', cursor: loading ? 'not-allowed' : 'pointer', fontSize: '0.95rem', marginTop: 4
              }}>{loading ? 'Logging in...' : 'LOG IN'}</button>

              {/* Quick Demo Logins */}
              <div style={{ marginTop: '1rem', borderTop: '1px solid #E2E8F0', paddingTop: '1rem' }}>
                <p style={{ fontSize: '0.72rem', fontWeight: 700, color: '#94A3B8', textAlign: 'center', marginBottom: '0.6rem', textTransform: 'uppercase', letterSpacing: 0.5 }}>Demo Quick Login</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {[
                    { label: '🩸 Rahul Sharma — O⁻ (Near)', email: 'rahul@lifelink.org' },
                    { label: '🩸 Amit Verma — O⁻ (Mid)', email: 'amit@lifelink.org' },
                  ].map(({ label, email: em }) => (
                    <button key={em} type="button" onClick={() => handleQuickLogin(em)} style={{
                      background: '#FFF5F5', border: '1px solid #FECACA', color: '#991B1B',
                      fontWeight: 600, padding: '0.55rem 0.8rem', borderRadius: 8, cursor: 'pointer', fontSize: '0.82rem', textAlign: 'left'
                    }}>{label}</button>
                  ))}
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingBottom: '1.5rem' }}>
              {[
                { label: 'Full Name', type: 'text', value: name, onChange: e => setName(e.target.value), placeholder: 'Rahul Sharma' },
                { label: 'Email', type: 'email', value: email, onChange: e => setEmail(e.target.value), placeholder: 'donor@lifelink.org' },
                { label: 'Phone', type: 'tel', value: phone, onChange: e => setPhone(e.target.value), placeholder: '+91 98765 43210' },
                { label: 'Password', type: 'password', value: password, onChange: e => setPassword(e.target.value), placeholder: '••••••••' },
              ].map(({ label, ...props }) => (
                <div key={label}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B', display: 'block', marginBottom: 4 }}>{label.toUpperCase()}</label>
                  <input style={{ width: '100%', padding: '0.65rem 0.9rem', border: '1.5px solid #E2E8F0', borderRadius: 10, fontSize: '0.9rem', background: '#F8FAFC', boxSizing: 'border-box' }} {...props} required />
                </div>
              ))}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B', display: 'block', marginBottom: 4 }}>BLOOD GROUP</label>
                  <select style={{ width: '100%', padding: '0.65rem 0.5rem', border: '1.5px solid #E2E8F0', borderRadius: 10, background: '#F8FAFC', boxSizing: 'border-box' }}
                    value={bloodGroup} onChange={e => setBloodGroup(e.target.value)}>
                    {['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(bg => <option key={bg}>{bg}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B', display: 'block', marginBottom: 4 }}>AGE</label>
                  <input style={{ width: '100%', padding: '0.65rem 0.5rem', border: '1.5px solid #E2E8F0', borderRadius: 10, background: '#F8FAFC', boxSizing: 'border-box' }}
                    type="number" min="18" max="65" value={age} onChange={e => setAge(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B', display: 'block', marginBottom: 4 }}>GENDER</label>
                  <select style={{ width: '100%', padding: '0.65rem 0.5rem', border: '1.5px solid #E2E8F0', borderRadius: 10, background: '#F8FAFC', boxSizing: 'border-box' }}
                    value={gender} onChange={e => setGender(e.target.value)}>
                    <option>Male</option><option>Female</option><option>Other</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B', display: 'block', marginBottom: 4 }}>WEIGHT (kg)</label>
                  <input style={{ width: '100%', padding: '0.65rem 0.5rem', border: '1.5px solid #E2E8F0', borderRadius: 10, background: '#F8FAFC', boxSizing: 'border-box' }}
                    type="number" min="45" value={weight} onChange={e => setWeight(e.target.value)} required />
                </div>
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B', display: 'block', marginBottom: 4 }}>LAST DONATION DATE (optional)</label>
                <input style={{ width: '100%', padding: '0.65rem 0.9rem', border: '1.5px solid #E2E8F0', borderRadius: 10, background: '#F8FAFC', boxSizing: 'border-box' }}
                  type="date" value={lastDonationDate} onChange={e => setLastDonationDate(e.target.value)} />
              </div>
              <button type="submit" disabled={loading} style={{
                background: loading ? '#94A3B8' : 'linear-gradient(135deg, #C62828, #E53935)',
                color: '#fff', fontWeight: 700, padding: '0.85rem', borderRadius: 12,
                border: 'none', cursor: loading ? 'not-allowed' : 'pointer', fontSize: '0.95rem', marginTop: 4
              }}>{loading ? 'Registering...' : 'CREATE ACCOUNT'}</button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ─── MAIN DONOR DASHBOARD ────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#F8FAFC' }}>
      {/* Top gradient header */}
      <div style={{ background: 'linear-gradient(160deg, #C62828, #E53935)', padding: '1.25rem 1.25rem 2.5rem', position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: '0.75rem', fontWeight: 600 }}>Welcome back,</div>
            <div style={{ color: '#fff', fontWeight: 800, fontSize: '1.1rem' }}>{user.name.split(' (')[0]}</div>
            <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.75rem', marginTop: 2 }}>{user.phone}</div>
          </div>
          <button onClick={logout} style={{ background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.3)', color: '#fff', fontSize: '0.75rem', fontWeight: 600, padding: '0.4rem 0.8rem', borderRadius: 8, cursor: 'pointer' }}>
            Logout
          </button>
        </div>
      </div>

      {/* Bottom nav tabs */}
      <div style={{ display: 'flex', background: '#fff', borderBottom: '1px solid #E2E8F0', position: 'sticky', top: 0, zIndex: 10 }}>
        {[{ id: 'home', label: '🏠 Home' }, { id: 'profile', label: '👤 Profile' }].map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
            flex: 1, padding: '0.7rem', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: '0.8rem',
            borderBottom: activeTab === tab.id ? '2px solid #E53935' : '2px solid transparent',
            color: activeTab === tab.id ? '#E53935' : '#94A3B8', background: 'transparent'
          }}>{tab.label}</button>
        ))}
      </div>

      {/* Scrollable content area */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '1.25rem', marginTop: '-1.5rem' }}>
        {activeTab === 'home' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Stats card */}
            <div style={{ background: '#fff', borderRadius: 16, boxShadow: '0 4px 12px rgba(0,0,0,0.06)', padding: '1.25rem', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', textAlign: 'center' }}>
              {[
                { value: user.bloodGroup, label: 'Blood Type', color: '#E53935' },
                { value: `${user.weight}kg`, label: 'Weight', color: '#1E40AF' },
                { value: user.age, label: 'Age', color: '#6D28D9' },
              ].map(({ value, label, color }) => (
                <div key={label}>
                  <div style={{ fontWeight: 800, fontSize: '1.4rem', color }}>{value}</div>
                  <div style={{ fontSize: '0.7rem', color: '#94A3B8', fontWeight: 600, marginTop: 2 }}>{label}</div>
                </div>
              ))}
            </div>

            {/* Eligibility */}
            <div style={{
              background: isEligible ? '#F0FDF4' : '#FFFBEB',
              border: `1px solid ${isEligible ? '#BBF7D0' : '#FDE68A'}`,
              borderRadius: 12, padding: '0.85rem 1rem',
              display: 'flex', alignItems: 'center', gap: '0.75rem'
            }}>
              <span style={{ fontSize: '1.5rem' }}>{isEligible ? '✅' : '⏳'}</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.9rem', color: isEligible ? '#15803D' : '#92400E' }}>
                  {isEligible ? 'Eligible to Donate Now' : `Cooldown: ${cooldownDays} days remaining`}
                </div>
                <div style={{ fontSize: '0.72rem', color: isEligible ? '#4ADE80' : '#F59E0B' }}>
                  {isEligible ? '90-day waiting period complete' : 'Must wait 90 days between donations'}
                </div>
              </div>
            </div>

            {/* Availability toggle */}
            <div style={{ background: '#fff', borderRadius: 16, padding: '1rem 1.25rem', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid #E2E8F0' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Emergency Ready</div>
                <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: 2 }}>Receive emergency blood alerts</div>
              </div>
              <label style={{ position: 'relative', display: 'inline-block', width: 50, height: 26 }}>
                <input type="checkbox" checked={!!user.isAvailable}
                  onChange={async e => await toggleAvailability(e.target.checked)}
                  style={{ opacity: 0, width: 0, height: 0 }} />
                <span style={{
                  position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: user.isAvailable ? '#10B981' : '#CBD5E1',
                  borderRadius: 34, transition: '0.3s'
                }}>
                  <span style={{
                    position: 'absolute', height: 18, width: 18,
                    left: user.isAvailable ? 28 : 4, bottom: 4,
                    backgroundColor: '#fff', borderRadius: '50%', transition: '0.3s',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.2)'
                  }} />
                </span>
              </label>
            </div>

            {/* Location quick-set */}
            <div style={{ background: '#fff', borderRadius: 16, padding: '1rem 1.25rem', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', border: '1px solid #E2E8F0' }}>
              <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem', color: '#475569' }}>📍 Simulate Location</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
                {[
                  { label: 'At Hospital (0km)', coords: { lat: 12.9716, lng: 77.5946 } },
                  { label: 'Priya (4km)', coords: { lat: 12.9123, lng: 77.6345 } },
                  { label: 'Amit (10km)', coords: { lat: 12.8965, lng: 77.6498 } },
                  { label: 'Vikram (28km)', coords: { lat: 12.7841, lng: 77.4923 } },
                ].map(({ label, coords }) => (
                  <button key={label} onClick={async () => { await updateProfile({ location: coords }); showBannerNotification('Location updated', 'success'); }}
                    style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '0.4rem 0.5rem', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 600, color: '#475569' }}>
                    {label}
                  </button>
                ))}
              </div>
              <div style={{ marginTop: '0.4rem', fontSize: '0.7rem', color: '#94A3B8' }}>
                Current: {user.location?.lat?.toFixed(4)}, {user.location?.lng?.toFixed(4)}
              </div>
            </div>

            {/* Waiting notice */}
            <div style={{ background: 'linear-gradient(135deg, #FFF5F5, #FEE2E2)', border: '1px solid #FECACA', borderRadius: 12, padding: '0.85rem 1rem', textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '1rem' }}>⏳</span>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#991B1B' }}>Monitoring for emergency alerts near you...</span>
            </div>
          </div>
        )}

        {activeTab === 'profile' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Profile card */}
            <div style={{ background: '#fff', borderRadius: 16, padding: '1.25rem', boxShadow: '0 4px 12px rgba(0,0,0,0.06)' }}>
              <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid #F1F5F9' }}>
                <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'linear-gradient(135deg, #E53935, #C62828)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontSize: '1.2rem' }}>
                  {user.name.split(' ').map(n => n[0]).join('').slice(0,2)}
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1rem' }}>{user.name.split(' (')[0]}</div>
                  <div style={{ fontSize: '0.78rem', color: '#94A3B8' }}>{user.email}</div>
                </div>
              </div>
              {[
                ['Blood Group', user.bloodGroup],
                ['Age', `${user.age} years`],
                ['Gender', user.gender],
                ['Weight', `${user.weight} kg`],
                ['Phone', user.phone],
                ['Last Donation', user.lastDonationDate || 'Never'],
                ['Eligibility', isEligible ? '✅ Eligible' : `⏳ ${cooldownDays} days left`],
                ['Status', user.isAvailable ? '🟢 Available' : '🔴 Unavailable'],
              ].map(([label, value]) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid #F8FAFC', fontSize: '0.85rem' }}>
                  <span style={{ color: '#94A3B8', fontWeight: 600 }}>{label}</span>
                  <span style={{ fontWeight: 700, color: '#1E293B' }}>{value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DonorApp;
