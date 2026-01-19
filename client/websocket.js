

class WebSocketClient {
    constructor() {
        this.socket = null;
        this.connected = false;
        this.userId = null;
        this.userName = null;
        this.userColor = null;
        this.roomId = null;


        this.onConnected = null;
        this.onDisconnected = null;
        this.onRoomJoined = null;
        this.onUserJoined = null;
        this.onUserLeft = null;
        this.onStrokeReceived = null;
        this.onCursorUpdate = null;
        this.onUndoPerformed = null;
        this.onRedoPerformed = null;
        this.onCanvasCleared = null;
        this.onRoomSaved = null;


        this.latency = 0;
        this.lastPingTime = 0;
    }

    connect() {
        return new Promise((resolve, reject) => {
            try {
                this.socket = io({
                    transports: ['websocket'],
                    upgrade: false
                });

                this.setupEventListeners();

                this.socket.on('connect', () => {
                    this.connected = true;
                    this.updateConnectionStatus('connected');
                    if (this.onConnected) this.onConnected();
                    resolve();
                });

                this.socket.on('connect_error', (error) => {
                    console.error('Connection error:', error);
                    this.updateConnectionStatus('disconnected');
                    reject(error);
                });

            } catch (error) {
                console.error('Failed to create socket:', error);
                reject(error);
            }
        });
    }

    setupEventListeners() {
        this.socket.on('disconnect', () => {
            this.connected = false;
            this.updateConnectionStatus('disconnected');
            if (this.onDisconnected) this.onDisconnected();
        });

        this.socket.on('reconnect', () => {
            this.connected = true;
            this.updateConnectionStatus('connected');

            if (this.roomId) {
                this.joinRoom(this.roomId, this.userName);
            }
        });


        this.socket.on('room-joined', (data) => {
            this.userId = data.userId;
            this.userColor = data.userColor;
            this.roomId = data.roomId;

            if (this.onRoomJoined) {
                this.onRoomJoined(data);
            }
        });

        this.socket.on('user-joined', (data) => {
            if (this.onUserJoined) this.onUserJoined(data);
        });

        this.socket.on('user-left', (data) => {
            if (this.onUserLeft) this.onUserLeft(data);
        });

        this.socket.on('stroke-received', (operation) => {
            if (this.onStrokeReceived) this.onStrokeReceived(operation);
        });

        this.socket.on('cursor-update', (data) => {
            if (this.onCursorUpdate) this.onCursorUpdate(data);
        });


        this.socket.on('undo-performed', (data) => {
            if (this.onUndoPerformed) this.onUndoPerformed(data);
        });


        this.socket.on('redo-performed', (data) => {
            if (this.onRedoPerformed) this.onRedoPerformed(data);
        });

        this.socket.on('canvas-cleared', (data) => {
            if (this.onCanvasCleared) this.onCanvasCleared(data);
        });

        // Room saved confirmation
        this.socket.on('room-saved', (data) => {
            if (this.onRoomSaved) this.onRoomSaved(data);
        });

        this.startLatencyTracking();
    }

    startLatencyTracking() {
        setInterval(() => {
            if (this.connected) {
                this.lastPingTime = performance.now();
                this.socket.emit('ping');
            }
        }, 2000);

        this.socket.on('pong', () => {
            this.latency = Math.round(performance.now() - this.lastPingTime);
            this.updateLatencyDisplay();
        });
    }

    updateLatencyDisplay() {
        const latencyElement = document.getElementById('latency-display');
        if (latencyElement) {
            latencyElement.textContent = `Latency: ${this.latency}ms`;
        }
    }

    updateConnectionStatus(status) {
        const statusElement = document.getElementById('connection-status');
        if (statusElement) {
            statusElement.className = `status-indicator ${status}`;
            const textElement = statusElement.querySelector('.status-text');
            if (textElement) {
                textElement.textContent = status.charAt(0).toUpperCase() + status.slice(1);
            }
        }
    }

    joinRoom(roomId, userName) {
        this.userName = userName;
        this.roomId = roomId || 'default';

        this.socket.emit('join-room', {
            roomId: this.roomId,
            userName: userName
        });
    }

    sendStroke(stroke) {
        if (!this.connected) return;

        const id = this.generateId();
        this.socket.emit('draw-stroke', {
            id: id,
            stroke: stroke
        });

        return id;
    }

    sendCursorPosition(x, y, isDrawing) {
        if (!this.connected) return;

        this.socket.emit('cursor-move', {
            x: x,
            y: y,
            isDrawing: isDrawing
        });
    }

    sendUndo() {
        if (!this.connected) return;
        this.socket.emit('undo');
    }

    sendRedo() {
        if (!this.connected) return;
        this.socket.emit('redo');
    }

    sendClearCanvas() {
        if (!this.connected) return;
        this.socket.emit('clear-canvas');
    }

    sendSaveRoom() {
        if (!this.connected) return;
        this.socket.emit('save-room');
    }

    generateId() {
        return 'op-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
    }

    disconnect() {
        if (this.socket) {
            this.socket.disconnect();
        }
    }
}

window.WebSocketClient = WebSocketClient;
