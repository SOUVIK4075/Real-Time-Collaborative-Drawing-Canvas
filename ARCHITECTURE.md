# Architecture Documentation

## Overview

This document explains the technical architecture of the Collaborative Canvas application, including data flow, WebSocket protocol, state management, and key design decisions.

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Client (Browser)                         │
├─────────────────┬─────────────────────┬─────────────────────────┤
│   canvas.js     │    websocket.js     │        main.js          │
│   (Drawing)     │    (Socket.io)      │    (Coordination)       │
└────────┬────────┴──────────┬──────────┴───────────┬─────────────┘
         │                   │                       │
         │         WebSocket │ Connection            │
         │                   │                       │
┌────────▼───────────────────▼───────────────────────▼─────────────┐
│                         Server (Node.js)                          │
├─────────────────┬─────────────────────┬─────────────────────────┤
│   server.js     │     rooms.js        │   drawing-state.js      │
│   (Express+WS)  │   (User Mgmt)       │   (Operation History)   │
└─────────────────┴─────────────────────┴─────────────────────────┘
```

## Data Flow Diagram

### Drawing Flow (User A draws, User B sees)

```
User A                    Server                    User B
  │                         │                         │
  │ mouse/touch event       │                         │
  ├──────────────────────►  │                         │
  │ canvas.draw()           │                         │
  │ (immediate local)       │                         │
  │                         │                         │
  │ draw-stroke event       │                         │
  ├────────────────────────►│                         │
  │                         │ addOperation()          │
  │                         │ (save to history)       │
  │                         │                         │
  │                         │ stroke-received         │
  │                         ├────────────────────────►│
  │                         │                         │ canvas.drawStroke()
  │                         │                         │
```

### Undo Flow (Global Undo)

```
User A                    Server                    User B
  │                         │                         │
  │ Ctrl+Z                  │                         │
  │ undo event              │                         │
  ├────────────────────────►│                         │
  │                         │ operations.pop()        │
  │                         │ redoStack.push()        │
  │                         │                         │
  │   undo-performed        │   undo-performed        │
  │◄────────────────────────┼────────────────────────►│
  │ canvas.setOperations()  │                         │ canvas.setOperations()
  │ (redraw all)            │                         │ (redraw all)
```

## WebSocket Protocol

### Events: Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `join-room` | `{roomId, userName}` | Join/create a room |
| `draw-stroke` | `{id, stroke}` | Send completed stroke |
| `cursor-move` | `{x, y, isDrawing}` | Update cursor position |
| `undo` | `(none)` | Request global undo |
| `redo` | `(none)` | Request global redo |
| `clear-canvas` | `(none)` | Clear entire canvas |

### Events: Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `room-joined` | `{userId, userColor, roomId, users, operations}` | Room join confirmation + state |
| `user-joined` | `{userId, userName, userColor, users}` | Another user joined |
| `user-left` | `{userId, users}` | User disconnected |
| `stroke-received` | `{id, userId, type, data, timestamp}` | Another user drew |
| `cursor-update` | `{userId, userName, userColor, x, y, isDrawing}` | Cursor position |
| `undo-performed` | `{operationId, operations}` | Undo happened |
| `redo-performed` | `{operation, operations}` | Redo happened |
| `canvas-cleared` | `{clearedBy}` | Canvas was cleared |

### Operation Object

```javascript
{
  id: "op-1705123456789-abc123def",  // Unique ID
  userId: "socket-id",                // Who drew it
  userName: "Alice",                  // Display name
  type: "stroke",                     // Operation type
  data: {
    points: [{x: 100, y: 100}, ...],  // Path points
    color: "#FF6B6B",                 // Stroke color
    width: 5,                         // Stroke width
    tool: "brush"                     // Tool used
  },
  timestamp: 1705123456789            // Server timestamp
}
```

## Undo/Redo Strategy

### Global Operations Stack

The server maintains a single source of truth:

```javascript
class DrawingState {
  operations = [];  // Active visible operations
  redoStack = [];   // Undone operations (for redo)
}
```

### Why Global Instead of Per-User?

1. **Simplicity** - Single operation stack is easier to reason about
2. **True Collaboration** - Any user can undo any operation
3. **Consistency** - All clients see the same undo/redo behavior
4. **Conflict-Free** - No merge conflicts between users' undo stacks

### Undo Algorithm

```
1. User sends 'undo' event
2. Server pops last operation from operations[]
3. Server pushes popped operation to redoStack[]
4. Server broadcasts 'undo-performed' with full operations[]
5. All clients completely redraw canvas from operations[]
```

### Trade-offs

| Approach | Pros | Cons |
|----------|------|------|
| Global Undo | Simple, consistent | Any user can undo anyone's work |
| Per-User Undo | Users only undo their own | Complex merge logic, potential conflicts |

We chose **global undo** for simplicity and true collaborative editing feel.

## Conflict Resolution

### Strategy: No Conflicts

Drawing strokes are **additive operations**. Multiple users can draw simultaneously because:

1. Each stroke is independent (no overlapping state)
2. Timestamps order operations on the server
3. Eraser is a "white stroke" - not a deletion of pixels

### Example: Simultaneous Drawing

```
Time    User A          Server              User B
────────────────────────────────────────────────────
t=0     draw stroke A   
t=1                     receive A, broadcast
t=2     see stroke A    
                                            draw stroke B
t=3                     receive B, broadcast
t=4     see stroke B                        see stroke A
```

Both strokes appear on both canvases - no conflict.

## Performance Optimizations

### 1. Client-Side Prediction

User sees their own strokes **immediately** before server confirmation:

```javascript
canvas.onStrokeComplete = (stroke) => {
  // Draw locally first (already done during mouse move)
  ws.sendStroke(stroke);  // Then send to server
};
```

### 2. Cursor Throttling

Cursor updates are throttled to ~60fps to reduce network traffic:

```javascript
if (now - this.lastCursorUpdate > 16) {  // 16ms = ~60fps
  this.lastCursorUpdate = now;
  this.onCursorMove(x, y, isDrawing);
}
```

### 3. Smooth Path Rendering

Using quadratic bezier curves instead of straight line segments:

```javascript
ctx.quadraticCurveTo(p1.x, p1.y, midX, midY);
```

This creates smooth curves even with limited point sampling.

### 4. Full Redraw on Undo

While redrawing all operations on undo may seem expensive, it:
- Ensures 100% consistency between clients
- Avoids complex incremental update logic
- Is fast enough for typical workloads (<1000 operations)

### 5. Retina Display Support

Canvas is scaled for device pixel ratio:

```javascript
const dpr = window.devicePixelRatio || 1;
canvas.width = rect.width * dpr;
ctx.scale(dpr, dpr);
```

## Scaling Considerations

### Current Limitations

- Single Node.js server
- In-memory state (no persistence)
- ~50 concurrent users per room before degradation

### Scaling to 1000+ Users

Would require:

1. **Redis Pub/Sub** - Distribute events across server instances
2. **Database Persistence** - Store operations in MongoDB/PostgreSQL
3. **Operation Batching** - Send fewer, larger packets
4. **Canvas Chunking** - Divide canvas into tiles
5. **State Snapshots** - Periodic snapshots to avoid replaying all operations

### Proposed Scaled Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Client 1   │     │  Client 2   │     │  Client N   │
└──────┬──────┘     └──────┬──────┘     └──────┬──────┘
       │                   │                   │
       ▼                   ▼                   ▼
┌─────────────────────────────────────────────────────┐
│                   Load Balancer                      │
└──────────────────────────┬──────────────────────────┘
                           │
        ┌──────────────────┼──────────────────┐
        ▼                  ▼                  ▼
┌──────────────┐   ┌──────────────┐   ┌──────────────┐
│   Server 1   │   │   Server 2   │   │   Server N   │
└──────┬───────┘   └──────┬───────┘   └──────┬───────┘
       │                  │                  │
       └─────────────────┬┘──────────────────┘
                         │
                         ▼
              ┌─────────────────────┐
              │     Redis Pub/Sub    │
              └──────────┬──────────┘
                         │
                         ▼
              ┌─────────────────────┐
              │      MongoDB        │
              │   (Persistence)     │
              └─────────────────────┘
```

## Browser Compatibility

Tested on:
- ✅ Chrome 90+
- ✅ Firefox 88+
- ✅ Safari 14+
- ✅ Edge 90+

Uses:
- Canvas 2D API
- WebSocket (via Socket.io)
- CSS Grid/Flexbox
- Modern JavaScript (ES6+)
