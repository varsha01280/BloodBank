// Single source of truth for where the backend lives.
// - Locally: leave .env empty, it falls back to localhost:5000
// - On your laptop's WiFi demo: set VITE_API_URL=http://<your-laptop-LAN-IP>:5000
// - Deployed: set VITE_API_URL=https://your-backend.onrender.com
const RAW_BASE = import.meta.env.VITE_API_URL || 'https://bloodbank-d5zr.onrender.com/';

// Strip any trailing slash so we don't get double slashes when concatenating
export const SOCKET_URL = RAW_BASE.replace(/\/$/, '');
export const API_BASE = `${SOCKET_URL}/api`;
