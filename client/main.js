

class CollaborativeCanvas {
    constructor() {
        this.canvas = null;
        this.ws = null;
        this.users = [];

        this.init();
    }

    async init() {

        this.canvas = new CanvasEngine('drawing-canvas', 'cursor-canvas');

        this.ws = new WebSocketClient();


        this.canvas.onStrokeComplete = (stroke) => this.handleLocalStroke(stroke);
        this.canvas.onCursorMove = (x, y, isDrawing) => this.ws.sendCursorPosition(x, y, isDrawing);


        this.setupWebSocketCallbacks();


        this.setupUIListeners();


        this.setupKeyboardShortcuts();


        try {
            await this.ws.connect();
            console.log('Connected to server');
        } catch (error) {
            console.error('Failed to connect:', error);
        }
    }

    setupWebSocketCallbacks() {
        this.ws.onRoomJoined = (data) => {
            console.log('Joined room:', data.roomId);
            console.log('Received operations:', data.operations ? data.operations.length : 0);

            document.getElementById('join-modal').classList.add('hidden');

            document.getElementById('room-info').textContent = `Room: ${data.roomId}`;

            this.canvas.setOperations(data.operations || []);

            this.users = data.users;
            this.updateUsersList();
        };

        this.ws.onUserJoined = (data) => {
            console.log('User joined:', data.userName);
            this.users = data.users;
            this.updateUsersList();
            this.showNotification(`${data.userName} joined`, 'info');
        };

        this.ws.onUserLeft = (data) => {
            console.log('User left:', data.userName);
            this.users = data.users;
            this.updateUsersList();
            this.canvas.removeRemoteCursor(data.userId);
            if (data.userName) {
                this.showNotification(`${data.userName} left`, 'info');
            }
        };

        this.ws.onStrokeReceived = (operation) => {

            this.canvas.addOperation(operation);
        };

        this.ws.onCursorUpdate = (data) => {

            this.canvas.updateRemoteCursor(
                data.userId,
                data.userName,
                data.userColor,
                data.x,
                data.y,
                data.isDrawing
            );
        };

        this.ws.onUndoPerformed = (data) => {
            this.canvas.setOperations(data.operations);
            this.showNotification('Undo', 'info');
        };

        this.ws.onRedoPerformed = (data) => {
            this.canvas.setOperations(data.operations);
            this.showNotification('Redo', 'info');
        };

        this.ws.onCanvasCleared = (data) => {
            this.canvas.clear();
            this.showNotification(`Canvas cleared by ${data.clearedBy}`, 'warning');
        };

        this.ws.onRoomSaved = (data) => {
            if (data.success) {
                this.showNotification('Room saved successfully!', 'success');
            } else {
                this.showNotification('Failed to save room', 'warning');
            }
        };
    }

    setupUIListeners() {
        document.getElementById('join-btn').addEventListener('click', () => this.joinRoom());

        document.getElementById('username-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.joinRoom();
        });
        document.getElementById('room-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.joinRoom();
        });

        document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.tool-btn[data-tool]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.canvas.setTool(btn.dataset.tool);
            });
        });

        const colorPicker = document.getElementById('color-picker');
        const colorPreview = document.getElementById('color-preview');

        colorPicker.addEventListener('input', (e) => {
            const color = e.target.value;
            this.canvas.setColor(color);
            colorPreview.style.background = color;
        });

        document.querySelectorAll('.color-preset').forEach(btn => {
            btn.addEventListener('click', () => {
                const color = btn.dataset.color;
                this.canvas.setColor(color);
                colorPicker.value = color;
                colorPreview.style.background = color;
            });
        });


        const strokeSlider = document.getElementById('stroke-width');
        const sizeValue = document.getElementById('size-value');

        strokeSlider.addEventListener('input', (e) => {
            const width = parseInt(e.target.value);
            this.canvas.setStrokeWidth(width);
            sizeValue.textContent = width;
        });

        document.getElementById('undo-btn').addEventListener('click', () => {
            this.ws.sendUndo();
        });

        document.getElementById('redo-btn').addEventListener('click', () => {
            this.ws.sendRedo();
        });

        // Save button
        document.getElementById('save-btn').addEventListener('click', () => {
            this.ws.sendSaveRoom();
        });

        document.getElementById('clear-btn').addEventListener('click', () => {
            if (confirm('Clear the entire canvas? This affects all users.')) {
                this.ws.sendClearCanvas();
            }
        });

        // Room browser
        document.getElementById('browse-rooms-btn').addEventListener('click', () => {
            this.loadRoomsList();
            document.getElementById('room-browser').classList.remove('hidden');
        });

        document.getElementById('close-browser-btn').addEventListener('click', () => {
            document.getElementById('room-browser').classList.add('hidden');
        });
    }

    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {

            if (e.target.tagName === 'INPUT') return;


            if (e.ctrlKey && e.key === 'z') {
                e.preventDefault();
                this.ws.sendUndo();
            }


            if ((e.ctrlKey && e.key === 'y') || (e.ctrlKey && e.shiftKey && e.key === 'z')) {
                e.preventDefault();
                this.ws.sendRedo();
            }


            if (e.key === 'b' || e.key === 'B') {
                document.querySelector('.tool-btn[data-tool="brush"]').click();
            }


            if (e.key === 'e' || e.key === 'E') {
                document.querySelector('.tool-btn[data-tool="eraser"]').click();
            }

            // Shape tool shortcuts
            if (e.key === 'l' || e.key === 'L') {
                document.querySelector('.tool-btn[data-tool="line"]').click();
            }

            if (e.key === 'r' || e.key === 'R') {
                document.querySelector('.tool-btn[data-tool="rectangle"]').click();
            }

            if (e.key === 'c' || e.key === 'C') {
                document.querySelector('.tool-btn[data-tool="circle"]').click();
            }

            if (e.key === 't' || e.key === 'T') {
                document.querySelector('.tool-btn[data-tool="text"]').click();
            }

            if (e.key === '[') {
                const slider = document.getElementById('stroke-width');
                slider.value = Math.max(1, parseInt(slider.value) - 5);
                slider.dispatchEvent(new Event('input'));
            }


            if (e.key === ']') {
                const slider = document.getElementById('stroke-width');
                slider.value = Math.min(50, parseInt(slider.value) + 5);
                slider.dispatchEvent(new Event('input'));
            }
        });
    }

    joinRoom() {
        const userName = document.getElementById('username-input').value.trim() ||
            `User-${Math.random().toString(36).substr(2, 4)}`;
        const roomId = document.getElementById('room-input').value.trim() || 'default';

        this.ws.joinRoom(roomId, userName);
    }

    handleLocalStroke(stroke) {

        const operationId = this.ws.sendStroke(stroke);


        const operation = {
            id: operationId,
            userId: this.ws.userId,
            userName: this.ws.userName,
            type: 'stroke',
            data: stroke,
            timestamp: Date.now()
        };


        this.canvas.operations.push(operation);
    }

    updateUsersList() {
        const container = document.getElementById('users-list');
        const countElement = document.getElementById('user-count');

        countElement.textContent = this.users.length;

        container.innerHTML = this.users.map(user => `
      <div class="user-item">
        <div class="user-avatar" style="background: ${user.color}">
          ${user.name.charAt(0).toUpperCase()}
        </div>
        <span class="user-name">${user.name}</span>
        ${user.id === this.ws.userId ? '<span class="user-you">(you)</span>' : ''}
      </div>
    `).join('');
    }

    showNotification(message, type = 'info') {

        const notification = document.createElement('div');
        notification.style.cssText = `
      position: fixed;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      padding: 10px 20px;
      background: ${type === 'warning' ? '#f59e0b' : '#6366f1'};
      color: white;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 500;
      z-index: 2000;
      animation: slideDown 0.3s ease;
      box-shadow: 0 4px 20px rgba(0,0,0,0.3);
    `;
        notification.textContent = message;


        if (!document.getElementById('notification-styles')) {
            const style = document.createElement('style');
            style.id = 'notification-styles';
            style.textContent = `
        @keyframes slideDown {
          from { opacity: 0; transform: translate(-50%, -20px); }
          to { opacity: 1; transform: translate(-50%, 0); }
        }
      `;
            document.head.appendChild(style);
        }

        document.body.appendChild(notification);


        setTimeout(() => {
            notification.style.opacity = '0';
            notification.style.transform = 'translate(-50%, -20px)';
            notification.style.transition = 'all 0.3s ease';
            setTimeout(() => notification.remove(), 300);
        }, 2000);
    }

    // Load and display list of saved rooms
    async loadRoomsList() {
        const container = document.getElementById('rooms-list');
        container.innerHTML = '<p class="loading">Loading rooms...</p>';

        try {
            const response = await fetch('/api/rooms');
            const rooms = await response.json();

            if (rooms.length === 0) {
                container.innerHTML = '<p class="no-rooms">No saved rooms yet. Create one!</p>';
                return;
            }

            container.innerHTML = rooms.map(room => `
                <div class="room-item" data-room-id="${room.roomId}">
                    <div>
                        ${room.userCount > 0 ? '<span class="room-active"></span>' : ''}
                        <span class="room-name">${room.roomId}</span>
                    </div>
                    <div class="room-info">
                        ${room.userCount > 0 ? `${room.userCount} online` : `${room.operationCount} strokes`}
                    </div>
                </div>
            `).join('');

            // Add click handlers to room items
            container.querySelectorAll('.room-item').forEach(item => {
                item.addEventListener('click', () => {
                    const roomId = item.dataset.roomId;
                    document.getElementById('room-input').value = roomId;
                    document.getElementById('room-browser').classList.add('hidden');
                });
            });
        } catch (error) {
            console.error('Failed to load rooms:', error);
            container.innerHTML = '<p class="no-rooms">Failed to load rooms</p>';
        }
    }
}


document.addEventListener('DOMContentLoaded', () => {
    window.app = new CollaborativeCanvas();
});
