import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import HospitalTrigger from './components/HospitalTrigger';
import PhoneFrame from './components/PhoneFrame';
import DonorApp from './components/DonorApp';
import AdminPanel from './components/AdminPanel';
import './styles/app.css';

const MainLayout = () => {
  const { seedDatabase, notificationMsg, socket } = useApp();
  const [showAdmin, setShowAdmin] = useState(false);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100vw', overflow: 'hidden' }}>
      
      {/* Root Application Header */}
      <header className="root-header">
        <div className="root-logo">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" style={{ color: 'var(--primary)' }}>
            <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
          </svg>
          LifeLink
          <span className="root-logo-sub">Intelligent Emergency Blood Response Network</span>
        </div>

        <div className="demo-controls">
          {/* Socket status */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 600 }}>
            <span style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: socket?.connected ? 'var(--success)' : '#94A3B8',
              boxShadow: socket?.connected ? '0 0 8px var(--success)' : 'none'
            }}></span>
            {socket?.connected ? 'Socket Connected' : 'Connecting WebSocket...'}
          </div>

          <button className="btn-demo-action seed" onClick={seedDatabase}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ marginRight: '4px', verticalAlign: 'middle' }}>
              <path d="M12 5v14M5 12h14"/>
            </svg>
            Seed Demo Data
          </button>

          <button className="btn-demo-action" onClick={() => setShowAdmin(true)}>
            🛡️ Admin
          </button>
        </div>
      </header>

      {showAdmin && <AdminPanel onClose={() => setShowAdmin(false)} />}

      {/* Split Screen Layout */}
      <main className="demo-container">
        <HospitalTrigger />
        <section className="phone-section">
          <PhoneFrame>
            <DonorApp />
          </PhoneFrame>
        </section>
      </main>

      {/* Toast Banner Notifications */}
      {notificationMsg && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          left: '24px',
          backgroundColor: notificationMsg.type === 'success' ? '#065F46' : notificationMsg.type === 'error' ? '#991B1B' : '#1E293B',
          color: '#FFFFFF',
          padding: '12px 24px',
          borderRadius: '8px',
          boxShadow: '0 10px 25px rgba(0, 0, 0, 0.25)',
          zIndex: 9999,
          fontSize: '0.9rem',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          animation: 'slideIn 0.3s ease-out'
        }}>
          {notificationMsg.type === 'success' && (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/></svg>
          )}
          {notificationMsg.type === 'error' && (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>
          )}
          <span>{notificationMsg.text}</span>
        </div>
      )}

      {/* Slide in animation for toast */}
      <style>{`
        @keyframes slideIn {
          from { transform: translateY(100px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
      `}</style>
    </div>
  );
};

function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  );
}

export default App;
