# 🎨 Collaborative Canvas

A real-time collaborative drawing application where multiple users can draw simultaneously on a shared canvas with WebSocket synchronization.

![Demo](https://img.shields.io/badge/demo-live-brightgreen) ![Node.js](https://img.shields.io/badge/node-%3E%3D14-green) ![Socket.io](https://img.shields.io/badge/socket.io-4.7-blue)

## ✨ Features

- **Real-time Drawing** - See other users' strokes as they draw
- **Multiple Tools** - Brush and eraser with customizable size/color
- **User Cursors** - Live cursor positions of all users
- **Global Undo/Redo** - Works across all users (Ctrl+Z / Ctrl+Y)
- **Room System** - Create isolated drawing spaces
- **User Presence** - See who's online with assigned colors
- **Performance Metrics** - FPS counter and latency display
- **Mobile Support** - Touch drawing on mobile devices

## 🚀 Quick Start

```bash
# Clone and navigate
cd collaborative-canvas

# Install dependencies
npm install

# Start the server
npm start

# Open in browser
# http://localhost:3000
```

## 🧪 Testing Multi-User

1. Open `http://localhost:3000` in **Chrome**
2. Enter a name and click "Join Canvas"
3. Open another tab or a **different browser** to `http://localhost:3000`
4. Enter a different name and join the same room
5. Draw in one tab - see it appear in the other instantly!

### Test Cases
- ✅ Draw in Tab 1 → appears in Tab 2 immediately
- ✅ Both draw simultaneously → both strokes render
- ✅ Undo in any tab → removes last stroke globally
- ✅ Refresh a tab → canvas state is restored

## ⌨️ Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `B` | Brush tool |
| `E` | Eraser tool |
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `[` | Decrease brush size |
| `]` | Increase brush size |

## 📁 Project Structure

```
collaborative-canvas/
├── client/
│   ├── index.html      # Main HTML structure
│   ├── style.css       # Premium dark theme
│   ├── canvas.js       # Canvas drawing engine
│   ├── websocket.js    # Socket.io client
│   └── main.js         # App initialization
├── server/
│   ├── server.js       # Express + Socket.io server
│   ├── rooms.js        # Room/user management
│   └── drawing-state.js # Operation history
├── package.json
├── README.md
└── ARCHITECTURE.md
```

## 🔧 Tech Stack

- **Frontend**: Vanilla HTML/CSS/JavaScript (no frameworks)
- **Backend**: Node.js + Express
- **WebSockets**: Socket.io
- **Canvas**: Native Canvas API (no libraries)

## ⚠️ Known Limitations

1. **No persistence** - Canvas clears when server restarts
2. **No authentication** - Users are identified by session only
3. **Single server** - Doesn't scale horizontally without Redis
4. **Max operations** - History limited to 1000 strokes per room

## ⏱️ Time Spent

- Planning & Architecture: ~1 hour
- Backend Implementation: ~2 hours
- Frontend Canvas Engine: ~3 hours
- UI/UX & Styling: ~2 hours
- Testing & Debugging: ~1 hour
- **Total: ~9 hours**

## 🔮 Future Improvements

- [ ] Drawing persistence with MongoDB
- [ ] Shape tools (rectangle, circle, line)
- [ ] Text tool
- [ ] Layer management
- [ ] Export canvas as image
- [ ] User authentication
- [ ] Redis for horizontal scaling

## 📄 License

MIT
