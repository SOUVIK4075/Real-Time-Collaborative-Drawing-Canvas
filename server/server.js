/**
 * Main Express + Socket.io Server
 * Handles WebSocket connections and coordinates real-time drawing
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { RoomManager } = require('./rooms');
const { DrawingState } = require('./drawing-state');
const { DrawingPersistence } = require('./persistence');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3000;

// Serve static files from client directory
app.use(express.static(path.join(__dirname, '../client')));
app.use(express.json());

// Room and drawing state managers
const roomManager = new RoomManager();
const drawingStates = new Map(); // roomId -> DrawingState
const persistence = new DrawingPersistence();

// Load saved rooms on startup
function loadSavedRooms() {
  const savedRooms = persistence.listRooms();
  for (const roomInfo of savedRooms) {
    const roomData = persistence.loadRoom(roomInfo.roomId);
    if (roomData && roomData.operations) {
      const state = new DrawingState();
      for (const op of roomData.operations) {
        state.addOperation(op);
      }
      drawingStates.set(roomInfo.roomId, state);
    }
  }
  console.log(`Loaded ${savedRooms.length} saved rooms from disk`);
}

// Get or create drawing state for a room
function getDrawingState(roomId) {
  if (!drawingStates.has(roomId)) {
    // Try to load from disk first
    const savedData = persistence.loadRoom(roomId);
    const state = new DrawingState();
    if (savedData && savedData.operations) {
      for (const op of savedData.operations) {
        state.addOperation(op);
      }
    }
    drawingStates.set(roomId, state);
  }
  return drawingStates.get(roomId);
}

// ============================================
// REST API Endpoints for Room Management
// ============================================

// Get list of all rooms (both active and saved)
app.get('/api/rooms', (req, res) => {
  const activeRooms = [];
  const savedRooms = persistence.listRooms();

  // Get active rooms with user counts
  for (const [roomId, state] of drawingStates) {
    const users = roomManager.getRoomUsers(roomId);
    activeRooms.push({
      roomId: roomId,
      userCount: users.length,
      operationCount: state.getOperations().length,
      isActive: users.length > 0
    });
  }

  // Merge with saved rooms
  const roomMap = new Map();
  for (const room of activeRooms) {
    roomMap.set(room.roomId, room);
  }
  for (const saved of savedRooms) {
    if (!roomMap.has(saved.roomId)) {
      roomMap.set(saved.roomId, {
        roomId: saved.roomId,
        userCount: 0,
        operationCount: saved.operationCount || 0,
        isActive: false,
        lastSaved: saved.lastSaved
      });
    } else {
      roomMap.get(saved.roomId).lastSaved = saved.lastSaved;
    }
  }

  res.json(Array.from(roomMap.values()));
});

// Get room info
app.get('/api/rooms/:roomId', (req, res) => {
  const roomId = req.params.roomId;
  const state = drawingStates.get(roomId);
  const users = roomManager.getRoomUsers(roomId);
  const savedInfo = persistence.rooms[roomId];

  res.json({
    roomId: roomId,
    exists: !!state || !!savedInfo,
    userCount: users.length,
    operationCount: state ? state.getOperations().length : (savedInfo?.operationCount || 0),
    lastSaved: savedInfo?.lastSaved || null
  });
});

// Save room manually
app.post('/api/rooms/:roomId/save', (req, res) => {
  const roomId = req.params.roomId;
  const state = drawingStates.get(roomId);

  if (!state) {
    return res.status(404).json({ error: 'Room not found' });
  }

  const success = persistence.saveRoom(roomId, state);
  res.json({ success, roomId });
});

// Delete room
app.delete('/api/rooms/:roomId', (req, res) => {
  const roomId = req.params.roomId;

  // Clear from memory
  drawingStates.delete(roomId);

  // Delete saved file
  persistence.deleteRoom(roomId);

  // Notify users in room
  io.to(roomId).emit('room-deleted', { roomId });

  res.json({ success: true, roomId });
});

// ============================================
// WebSocket Connection Handling
// ============================================

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  let currentRoom = null;
  let userName = null;

  // User joins a room
  socket.on('join-room', (data) => {
    const roomId = data.roomId || 'default';
    userName = data.userName || `User-${socket.id.slice(0, 4)}`;

    // Leave previous room if any
    if (currentRoom) {
      socket.leave(currentRoom);
      roomManager.leaveRoom(currentRoom, socket.id);
      io.to(currentRoom).emit('user-left', {
        userId: socket.id,
        users: roomManager.getRoomUsers(currentRoom)
      });
    }

    // Join new room
    socket.join(roomId);
    currentRoom = roomId;
    const userColor = roomManager.joinRoom(roomId, socket.id, userName);

    const drawingState = getDrawingState(roomId);

    // Send current state to new user
    socket.emit('room-joined', {
      userId: socket.id,
      userName: userName,
      userColor: userColor,
      roomId: roomId,
      users: roomManager.getRoomUsers(roomId),
      operations: drawingState.getOperations(),
      undoStack: drawingState.getUndoStackInfo()
    });

    // Notify others in the room
    socket.to(roomId).emit('user-joined', {
      userId: socket.id,
      userName: userName,
      userColor: userColor,
      users: roomManager.getRoomUsers(roomId)
    });

    console.log(`${userName} (${socket.id}) joined room: ${roomId}`);
  });

  // Handle drawing stroke
  socket.on('draw-stroke', (data) => {
    if (!currentRoom) return;

    const operation = {
      id: data.id,
      userId: socket.id,
      userName: userName,
      type: 'stroke',
      data: data.stroke,
      timestamp: Date.now()
    };

    const drawingState = getDrawingState(currentRoom);
    drawingState.addOperation(operation);

    // Broadcast to all other users in the room
    socket.to(currentRoom).emit('stroke-received', operation);
  });

  // Handle cursor movement
  socket.on('cursor-move', (data) => {
    if (!currentRoom) return;

    const user = roomManager.getUser(currentRoom, socket.id);
    socket.to(currentRoom).emit('cursor-update', {
      userId: socket.id,
      userName: userName,
      userColor: user?.color || '#ffffff',
      x: data.x,
      y: data.y,
      isDrawing: data.isDrawing
    });
  });

  // Handle undo request
  socket.on('undo', () => {
    if (!currentRoom) return;

    const drawingState = getDrawingState(currentRoom);
    const undoneOp = drawingState.undo();

    if (undoneOp) {
      // Broadcast undo to all users in room (including sender)
      io.to(currentRoom).emit('undo-performed', {
        operationId: undoneOp.id,
        operations: drawingState.getOperations()
      });
      console.log(`Undo performed in room ${currentRoom} by ${userName}`);
    }
  });

  // Handle redo request
  socket.on('redo', () => {
    if (!currentRoom) return;

    const drawingState = getDrawingState(currentRoom);
    const redoneOp = drawingState.redo();

    if (redoneOp) {
      // Broadcast redo to all users in room (including sender)
      io.to(currentRoom).emit('redo-performed', {
        operation: redoneOp,
        operations: drawingState.getOperations()
      });
      console.log(`Redo performed in room ${currentRoom} by ${userName}`);
    }
  });

  // Handle save room request
  socket.on('save-room', () => {
    if (!currentRoom) return;

    const drawingState = getDrawingState(currentRoom);
    const success = persistence.saveRoom(currentRoom, drawingState);

    socket.emit('room-saved', {
      success: success,
      roomId: currentRoom,
      savedAt: new Date().toISOString()
    });

    if (success) {
      console.log(`Room ${currentRoom} saved by ${userName}`);
    }
  });

  // Handle clear canvas request
  socket.on('clear-canvas', () => {
    if (!currentRoom) return;

    const drawingState = getDrawingState(currentRoom);
    drawingState.clear();

    io.to(currentRoom).emit('canvas-cleared', {
      clearedBy: userName
    });
    console.log(`Canvas cleared in room ${currentRoom} by ${userName}`);
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);

    if (currentRoom) {
      roomManager.leaveRoom(currentRoom, socket.id);
      io.to(currentRoom).emit('user-left', {
        userId: socket.id,
        userName: userName,
        users: roomManager.getRoomUsers(currentRoom)
      });

      // Auto-save room when last user leaves
      const remainingUsers = roomManager.getRoomUsers(currentRoom);
      if (remainingUsers.length === 0) {
        const drawingState = drawingStates.get(currentRoom);
        if (drawingState && drawingState.getOperations().length > 0) {
          persistence.saveRoom(currentRoom, drawingState);
          console.log(`Auto-saved room ${currentRoom} on last user leaving`);
        }
      }
    }
  });
});

// Auto-save all rooms periodically (every 5 minutes)
setInterval(() => {
  persistence.autoSaveAll(drawingStates);
}, 5 * 60 * 1000);

// Graceful shutdown - save all rooms
process.on('SIGINT', () => {
  console.log('\nShutting down, saving all rooms...');
  persistence.autoSaveAll(drawingStates);
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\nShutting down, saving all rooms...');
  persistence.autoSaveAll(drawingStates);
  process.exit(0);
});

// Load saved rooms and start server
loadSavedRooms();

server.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║     Collaborative Canvas Server Running                    ║
║     http://localhost:${PORT}                                  ║
║                                                            ║
║     Features:                                              ║
║     - Multiple rooms (isolated canvases)                   ║
║     - Auto-save on user disconnect                         ║
║     - Persistent drawing storage                           ║
╚════════════════════════════════════════════════════════════╝
  `);
});
