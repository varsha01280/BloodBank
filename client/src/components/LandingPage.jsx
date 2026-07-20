import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import EligibilityQuiz from './EligibilityQuiz';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const LandingPage = ({ onEnterApp, onGuestPortal }) => {
  const { login, register } = useApp();
  const [mode, setMode] = useState('landing'); // 'landing' | 'login' | 'signup' | 'quiz'
  const [role, setRole] = useState('donor');
  const [form, setForm] = useState({
    name: '', email: '', phone: '', password: '',
    bloodGroup: 'O+', age: '', gender: 'Male', weight: '', lat: '', lng: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));

  const useMyLocation = () => {
    if (!navigator.geolocation) return setError('Geolocation not supported on this browser.');
    navigator.geolocation.getCurrentPosition(
      (pos) => setForm(f => ({ ...f, lat: pos.coords.latitude, lng: pos.coords.longitude })),
      (err) => setError('Could not get location: ' + err.message)
    );
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(form.email, form.password);
      onEnterApp();
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (role === 'donor') {
      setMode('quiz');
      return;
    }
    await doRegister(null);
  };

  const doRegister = async (eligibility) => {
    setLoading(true);
    setError('');
    try {
      await register({
        name: form.name, email: form.email, phone: form.phone, password: form.password,
        bloodGroup: form.bloodGroup, age: form.age, gender: form.gender, weight: form.weight,
        role,
        location: form.lat && form.lng ? { lat: Number(form.lat), lng: Number(form.lng) } : undefined,
        eligibility
      });
      onEnterApp();
    } catch (err) {
      setError(err.message);
      setMode('signup');
    }
    setLoading(false);
  };

  if (mode === 'quiz') {
    return (
      <div className="landing-shell">
        <div className="landing-card">
          {error && <div style={{ color: 'var(--error)', fontSize: '0.82rem', marginBottom: '0.75rem' }}>{error}</div>}
          <EligibilityQuiz
            age={form.age}
            weight={form.weight}
            onBack={() => setMode('signup')}
            onComplete={(result) => doRegister(result)}
          />
        </div>
      </div>
    );
  }

  if (mode === 'login' || mode === 'signup') {
    return (
      <div className="landing-shell">
        <div className="landing-card">
          <button className="landing-back" onClick={() => setMode('landing')}>← Back</button>
          <div className="landing-card-title">{mode === 'login' ? 'Welcome back' : 'Create your account'}</div>

          {mode === 'signup' && (
            <div className="role-toggle">
              {['donor', 'hospital'].map(r => (
                <button key={r} type="button" onClick={() => setRole(r)} className={role === r ? 'active' : ''}>
                  {r === 'donor' ? 'I want to donate' : 'I represent a hospital'}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={mode === 'login' ? handleLogin : handleSignupSubmit} className="landing-form">
            {mode === 'signup' && (
              <input className="form-control" placeholder="Full name" value={form.name} onChange={set('name')} required />
            )}
            <input className="form-control" type="email" placeholder="Email" value={form.email} onChange={set('email')} required />
            <input className="form-control" type="password" placeholder="Password" value={form.password} onChange={set('password')} required />

            {mode === 'signup' && (
              <>
                <input className="form-control" placeholder="Phone" value={form.phone} onChange={set('phone')} required />
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <select className="form-control" value={form.bloodGroup} onChange={set('bloodGroup')}>
                    {BLOOD_GROUPS.map(bg => <option key={bg} value={bg}>{bg}</option>)}
                  </select>
                  {role === 'donor' && (
                    <>
                      <input className="form-control" type="number" placeholder="Age" value={form.age} onChange={set('age')} required />
                      <input className="form-control" type="number" placeholder="Weight (kg)" value={form.weight} onChange={set('weight')} required />
                    </>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input className="form-control" type="number" step="any" placeholder="Lat" value={form.lat} onChange={set('lat')} />
                  <input className="form-control" type="number" step="any" placeholder="Lng" value={form.lng} onChange={set('lng')} />
                  <button type="button" className="btn-demo-action" onClick={useMyLocation} style={{ color: 'var(--text-main)', whiteSpace: 'nowrap' }}>📍 My location</button>
                </div>
              </>
            )}

            {error && <div style={{ color: 'var(--error)', fontSize: '0.82rem' }}>{error}</div>}

            <button className="btn-submit-emergency" type="submit" disabled={loading}>
              {loading ? 'Please wait...' : mode === 'login' ? 'Log In' : role === 'donor' ? 'Continue to Eligibility Check' : 'Create Hospital Account'}
            </button>
          </form>

          <div className="landing-switch">
            {mode === 'login' ? (
              <>New here? <button onClick={() => setMode('signup')}>Create an account</button></>
            ) : (
              <>Already registered? <button onClick={() => setMode('login')}>Log in</button></>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="landing-shell hero">
      <div className="landing-hero-content">
        <div className="landing-brand">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
          </svg>
          LifeLink
        </div>
        <h1>Every second counts<br />when blood runs short.</h1>
        <p>
          LifeLink connects hospitals, donors, and families in real time — matching compatible blood
          donors within minutes of an emergency, tracking live hospital stock, and letting anyone
          request blood for someone in need, no hospital account required.
        </p>

        <div className="landing-cta-row">
          <button className="btn-submit-emergency" onClick={() => setMode('signup')}>Sign Up / Log In</button>
          <button className="landing-ghost-btn" onClick={onGuestPortal}>🩸 I need blood urgently</button>
          <button className="landing-ghost-btn" onClick={onEnterApp}>🏥 Hospital / Admin Demo</button>
        </div>

        <div className="landing-stats-row">
          <div><strong>7</strong><span>Blood groups matched</span></div>
          <div><strong>&lt;15s</strong><span>First donor wave</span></div>
          <div><strong>24/7</strong><span>Emergency monitoring</span></div>
        </div>
      </div>
    </div>
  );
};

export default LandingPage;
