import React, { createContext, useState, useEffect, useContext } from 'react';
import { io } from 'socket.io-client';
import { API_BASE, SOCKET_URL } from '../config';

const AppContext = createContext();

export const AppProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('lifelink_token') || '');
  const [socket, setSocket] = useState(null);
  const [activeAlert, setActiveAlert] = useState(null);
  const [activeRequests, setActiveRequests] = useState([]);
  const [notificationMsg, setNotificationMsg] = useState(null);

  // Initialize Socket.io Connection
  useEffect(() => {
    const newSocket = io(SOCKET_URL);
    setSocket(newSocket);

    newSocket.on('connect', () => {
      console.log('[Socket] Connected to backend WS:', newSocket.id);
    });

    newSocket.on('disconnect', () => {
      console.log('[Socket] Disconnected from backend WS');
    });

    return () => {
      newSocket.close();
    };
  }, []);

  // Fetch current user details if token exists
  useEffect(() => {
    const fetchMe = async () => {
      if (!token) return;
      try {
        const res = await fetch(`${API_BASE}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const userData = await res.json();
          setUser(userData);
        } else {
          // Token expired or invalid
          logout();
        }
      } catch (err) {
        console.error('Error fetching user profile:', err);
      }
    };
    fetchMe();
  }, [token]);

  // Authenticate socket once user and socket are both loaded
  useEffect(() => {
    if (!socket || !user) return;

    console.log('[Socket] Authenticating user connection...', user._id);
    socket.emit('authenticate', { userId: user._id, role: user.role });

    const handleEmergencyAlert = (alertData) => {
      console.log('[Socket] RECEIVED EMERGENCY ALERT:', alertData);
      setActiveAlert(alertData);
      playAlertSound();
    };
    const handleListUpdated = () => {
      fetchActiveRequests();
    };

    // If user is donor, listen for real-time emergency alerts
    if (user.role === 'donor') {
      socket.on('emergency_alert', handleEmergencyAlert);
    }

    // Listen for general active list updates (both roles care about this)
    socket.on('emergency_list_updated', handleListUpdated);

    // IMPORTANT: remove these exact listeners on cleanup so re-runs of this
    // effect (role change, reconnect, StrictMode double-invoke) never stack
    // duplicate handlers on the same socket.
    return () => {
      socket.off('emergency_alert', handleEmergencyAlert);
      socket.off('emergency_list_updated', handleListUpdated);
    };
  }, [socket, user]);

  // Fetch donor alerts periodically/on login
  useEffect(() => {
    if (user && user.role === 'donor') {
      fetchDonorAlerts();
    }
  }, [user]);

  const playAlertSound = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      
      // Ring alert twice
      const playBeep = (delay) => {
        setTimeout(() => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(880, audioCtx.currentTime); // high tone
          
          // siren modulation
          osc.frequency.linearRampToValueAtTime(440, audioCtx.currentTime + 0.4);
          
          gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
          gain.gain.linearRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
          
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          
          osc.start();
          osc.stop(audioCtx.currentTime + 0.5);
        }, delay);
      };

      playBeep(0);
      playBeep(600);
      playBeep(1200);
    } catch (e) {
      console.warn('AudioContext blocked or unsupported:', e);
    }
  };

  const fetchDonorAlerts = async () => {
    if (!user || user.role !== 'donor') return;
    try {
      const res = await fetch(`${API_BASE}/emergency/my-alerts/${user._id}`);
      if (res.ok) {
        const alerts = await res.json();
        if (alerts.length > 0) {
          // Put the first active alert on screen
          setActiveAlert(alerts[0]);
        } else {
          setActiveAlert(null);
        }
      }
    } catch (err) {
      console.error('Error fetching donor alerts:', err);
    }
  };

  const fetchActiveRequests = async () => {
    try {
      const res = await fetch(`${API_BASE}/emergency/active`);
      if (res.ok) {
        const data = await res.json();
        setActiveRequests(data);
      }
    } catch (err) {
      console.error('Error fetching active requests:', err);
    }
  };

  const login = async (email, password) => {
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      
      localStorage.setItem('lifelink_token', data.token);
      setToken(data.token);
      setUser(data.user);
      showBannerNotification('Logged in successfully', 'success');
      return data.user;
    } catch (err) {
      showBannerNotification(err.message, 'error');
      throw err;
    }
  };

  const register = async (formData) => {
    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');

      localStorage.setItem('lifelink_token', data.token);
      setToken(data.token);
      setUser(data.user);
      showBannerNotification('Registered successfully', 'success');
      return data.user;
    } catch (err) {
      showBannerNotification(err.message, 'error');
      throw err;
    }
  };

  const logout = () => {
    localStorage.removeItem('lifelink_token');
    setToken('');
    setUser(null);
    setActiveAlert(null);
    if (socket) {
      socket.disconnect();
      socket.connect(); // reconnect as fresh guest socket
    }
    showBannerNotification('Logged out successfully', 'info');
  };

  const seedDatabase = async () => {
    try {
      const res = await fetch(`${SOCKET_URL}/api/seed`);
      const data = await res.json();
      showBannerNotification(data.message, 'success');
      if (user && user.role === 'donor') {
        // Refresh donor status
        fetchDonorAlerts();
      }
      fetchActiveRequests();
    } catch (err) {
      showBannerNotification('Failed to seed database', 'error');
    }
  };

  const adminListUsers = async () => {
    if (!token) return [];
    try {
      const res = await fetch(`${API_BASE}/auth/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load users');
      return data;
    } catch (err) {
      showBannerNotification(err.message, 'error');
      return [];
    }
  };

  const adminDeleteUser = async (userId) => {
    if (!token) return false;
    try {
      const res = await fetch(`${API_BASE}/auth/users/${userId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete user');
      showBannerNotification('User deleted', 'success');
      return true;
    } catch (err) {
      showBannerNotification(err.message, 'error');
      return false;
    }
  };

  const showBannerNotification = (msg, type = 'info') => {
    setNotificationMsg({ text: msg, type });
    setTimeout(() => setNotificationMsg(null), 4000);
  };

  const updateProfile = async (profileData) => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/auth/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(profileData)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update profile');
      setUser(data);
      showBannerNotification('Profile updated successfully', 'success');
      return data;
    } catch (err) {
      showBannerNotification(err.message, 'error');
      throw err;
    }
  };

  const toggleAvailability = async (isAvailable) => {
    return await updateProfile({ isAvailable });
  };

  return (
    <AppContext.Provider value={{
      user,
      setUser,
      token,
      socket,
      activeAlert,
      setActiveAlert,
      activeRequests,
      notificationMsg,
      login,
      register,
      logout,
      seedDatabase,
      fetchDonorAlerts,
      fetchActiveRequests,
      showBannerNotification,
      playAlertSound,
      updateProfile,
      toggleAvailability,
      adminListUsers,
      adminDeleteUser
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
