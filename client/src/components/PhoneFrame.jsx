import React, { useState, useEffect } from 'react';

const PhoneFrame = ({ children }) => {
  const [time, setTime] = useState('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      let hours = now.getHours();
      let minutes = now.getMinutes();
      minutes = minutes < 10 ? '0' + minutes : minutes;
      setTime(`${hours}:${minutes}`);
    };
    
    updateTime();
    const timer = setInterval(updateTime, 60000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="phone-frame">
      {/* Notch */}
      <div className="phone-notch">
        <div className="phone-notch-camera"></div>
        <div className="phone-notch-speaker"></div>
      </div>

      {/* Status Bar */}
      <div className="phone-status-bar">
        <span className="phone-time">{time}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {/* Signal */}
          <svg width="14" height="10" viewBox="0 0 24 24" fill="currentColor">
            <path d="M2 22h20V2L2 22z" />
          </svg>
          {/* Wifi */}
          <svg width="14" height="10" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 21l-12-12c4.4-4.4 11.6-4.4 16 0l-4 4c-2.2-2.2-5.8-2.2-8 0l8 8z" />
          </svg>
          {/* Battery */}
          <div style={{
            width: '20px',
            height: '10px',
            border: '1px solid currentColor',
            borderRadius: '2px',
            position: 'relative',
            padding: '1px'
          }}>
            <div style={{ width: '85%', height: '100%', backgroundColor: 'currentColor', borderRadius: '1px' }}></div>
            <div style={{
              width: '1px',
              height: '4px',
              backgroundColor: 'currentColor',
              position: 'absolute',
              right: '-3px',
              top: '2px'
            }}></div>
          </div>
        </div>
      </div>

      {/* Screen contents */}
      <div className="phone-screen">
        {children}
      </div>

      {/* Home Indicator */}
      <div className="phone-home-indicator"></div>
    </div>
  );
};

export default PhoneFrame;
