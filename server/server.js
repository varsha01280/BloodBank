import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import authRouter from './routes/auth.js';
import emergencyRouter from './routes/emergency.js';
import seedRouter from './routes/seed.js';
import hospitalsRouter from './routes/hospitals.js';
import statsRouter from './routes/stats.js';
import campsRouter from './routes/camps.js';
import { onlineUsers, catchUpDonor } from './services/coordinationEngine.js';

dotenv.config();

const app = express();
const server = http.createServer(app);

// Configure Socket.IO with CORS
const io = new Server(server, {
  cors: {
    origin: '*', // Allow all origins for prototype development
    methods: ['GET', 'POST']
  }
});

// Make socket.io available to Express app
app.set('io', io);

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', authRouter);
app.use('/api/emergency', emergencyRouter);
app.use('/api/seed', seedRouter);
app.use('/api/hospitals', hospitalsRouter);
app.use('/api/stats', statsRouter);
app.use('/api/camps', campsRouter);

app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to LifeLink Emergency Blood Coordination API',
    status: 'Running',
    time: new Date().toISOString()
  });
});

// Socket.io Connection Logic
io.on('connection', (socket) => {
  console.log(`[Socket] Client connected: ${socket.id}`);

  // Authentication event to associate socket with user ID
  socket.on('authenticate', ({ userId, role }) => {
    if (userId) {
      onlineUsers.set(userId, socket.id);
      console.log(`[Socket] Authenticated user [${userId}] (${role}) on socket ${socket.id}`);
      socket.emit('authenticated', { success: true });

      if (role === 'donor') {
        catchUpDonor(userId, io);
      }
    }
  });

  // Manual disconnect event
  socket.on('disconnect', () => {
    let disconnectedUserId = null;
    
    // Find and remove user association
    for (const [userId, socketId] of onlineUsers.entries()) {
      if (socketId === socket.id) {
        disconnectedUserId = userId;
        onlineUsers.delete(userId);
        break;
      }
    }
    
    console.log(`[Socket] Client disconnected: ${socket.id} (User: ${disconnectedUserId || 'Unauthenticated'})`);
  });
});

// Start Server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`==================================================`);
  console.log(`  LIFELINK BACKEND SERVER RUNNING ON PORT ${PORT}  `);
  console.log(`  Endpoint: http://localhost:${PORT}             `);
  console.log(`==================================================`);
});
