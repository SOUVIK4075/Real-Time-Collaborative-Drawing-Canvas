/**
 * Room Management Module
 * Handles user sessions and room state
 */

// Predefined colors for users
const USER_COLORS = [
    '#FF6B6B', // Coral Red
    '#4ECDC4', // Teal
    '#45B7D1', // Sky Blue
    '#96CEB4', // Sage Green
    '#FFEAA7', // Soft Yellow
    '#DDA0DD', // Plum
    '#98D8C8', // Mint
    '#F7DC6F', // Sunflower
    '#BB8FCE', // Lavender
    '#85C1E9', // Light Blue
    '#F8B500', // Golden
    '#00D4AA', // Turquoise
];

class RoomManager {
    constructor() {
        this.rooms = new Map(); // roomId -> Map of userId -> userInfo
        this.colorIndex = new Map(); // roomId -> next color index
    }

    /**
     * Add user to a room
     * @param {string} roomId 
     * @param {string} userId 
     * @param {string} userName 
     * @returns {string} Assigned color
     */
    joinRoom(roomId, userId, userName) {
        if (!this.rooms.has(roomId)) {
            this.rooms.set(roomId, new Map());
            this.colorIndex.set(roomId, 0);
        }

        const room = this.rooms.get(roomId);
        const colorIdx = this.colorIndex.get(roomId);
        const color = USER_COLORS[colorIdx % USER_COLORS.length];

        room.set(userId, {
            id: userId,
            name: userName,
            color: color,
            joinedAt: Date.now()
        });

        this.colorIndex.set(roomId, colorIdx + 1);
        return color;
    }

    /**
     * Remove user from a room
     * @param {string} roomId 
     * @param {string} userId 
     */
    leaveRoom(roomId, userId) {
        const room = this.rooms.get(roomId);
        if (room) {
            room.delete(userId);

            // Clean up empty rooms
            if (room.size === 0) {
                this.rooms.delete(roomId);
                this.colorIndex.delete(roomId);
            }
        }
    }

    /**
     * Get all users in a room
     * @param {string} roomId 
     * @returns {Array} List of user info objects
     */
    getRoomUsers(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) return [];
        return Array.from(room.values());
    }

    /**
     * Get specific user info
     * @param {string} roomId 
     * @param {string} userId 
     * @returns {Object|null} User info or null
     */
    getUser(roomId, userId) {
        const room = this.rooms.get(roomId);
        if (!room) return null;
        return room.get(userId) || null;
    }

    /**
     * Get room count
     * @returns {number}
     */
    getRoomCount() {
        return this.rooms.size;
    }

    /**
     * Get total user count across all rooms
     * @returns {number}
     */
    getTotalUsers() {
        let count = 0;
        for (const room of this.rooms.values()) {
            count += room.size;
        }
        return count;
    }
}

module.exports = { RoomManager };
