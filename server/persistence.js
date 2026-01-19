/**
 * Drawing Persistence Module
 * Handles saving and loading room drawings to/from JSON files
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '../data');
const ROOMS_FILE = path.join(DATA_DIR, 'rooms.json');

class DrawingPersistence {
    constructor() {
        this.ensureDataDir();
        this.rooms = this.loadRoomsIndex();
    }

    /**
     * Ensure the data directory exists
     */
    ensureDataDir() {
        if (!fs.existsSync(DATA_DIR)) {
            fs.mkdirSync(DATA_DIR, { recursive: true });
            console.log('Created data directory:', DATA_DIR);
        }
    }

    /**
     * Load rooms index file
     * @returns {Object} Rooms metadata
     */
    loadRoomsIndex() {
        try {
            if (fs.existsSync(ROOMS_FILE)) {
                const data = fs.readFileSync(ROOMS_FILE, 'utf8');
                return JSON.parse(data);
            }
        } catch (error) {
            console.error('Error loading rooms index:', error.message);
        }
        return {};
    }

    /**
     * Save rooms index file
     */
    saveRoomsIndex() {
        try {
            fs.writeFileSync(ROOMS_FILE, JSON.stringify(this.rooms, null, 2));
        } catch (error) {
            console.error('Error saving rooms index:', error.message);
        }
    }

    /**
     * Get file path for a room's drawing data
     * @param {string} roomId 
     * @returns {string}
     */
    getRoomFilePath(roomId) {
        // Sanitize room ID for filename
        const safeRoomId = roomId.replace(/[^a-zA-Z0-9_-]/g, '_');
        return path.join(DATA_DIR, `room_${safeRoomId}.json`);
    }

    /**
     * Save room drawing data
     * @param {string} roomId 
     * @param {Object} drawingState 
     */
    saveRoom(roomId, drawingState) {
        try {
            const filePath = this.getRoomFilePath(roomId);
            const data = {
                roomId: roomId,
                operations: drawingState.getOperations(),
                savedAt: new Date().toISOString(),
                operationCount: drawingState.getOperations().length
            };

            fs.writeFileSync(filePath, JSON.stringify(data, null, 2));

            // Update rooms index
            this.rooms[roomId] = {
                roomId: roomId,
                lastSaved: data.savedAt,
                operationCount: data.operationCount
            };
            this.saveRoomsIndex();

            console.log(`Saved room "${roomId}" with ${data.operationCount} operations`);
            return true;
        } catch (error) {
            console.error(`Error saving room "${roomId}":`, error.message);
            return false;
        }
    }

    /**
     * Load room drawing data
     * @param {string} roomId 
     * @returns {Object|null} Drawing data or null if not found
     */
    loadRoom(roomId) {
        try {
            const filePath = this.getRoomFilePath(roomId);
            if (fs.existsSync(filePath)) {
                const data = fs.readFileSync(filePath, 'utf8');
                const parsed = JSON.parse(data);
                console.log(`Loaded room "${roomId}" with ${parsed.operations?.length || 0} operations`);
                return parsed;
            }
        } catch (error) {
            console.error(`Error loading room "${roomId}":`, error.message);
        }
        return null;
    }

    /**
     * Delete room drawing data
     * @param {string} roomId 
     */
    deleteRoom(roomId) {
        try {
            const filePath = this.getRoomFilePath(roomId);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
            delete this.rooms[roomId];
            this.saveRoomsIndex();
            console.log(`Deleted room "${roomId}"`);
            return true;
        } catch (error) {
            console.error(`Error deleting room "${roomId}":`, error.message);
            return false;
        }
    }

    /**
     * Get list of all saved rooms
     * @returns {Array}
     */
    listRooms() {
        return Object.values(this.rooms);
    }

    /**
     * Check if a room has saved data
     * @param {string} roomId 
     * @returns {boolean}
     */
    roomExists(roomId) {
        return roomId in this.rooms;
    }

    /**
     * Auto-save all active rooms
     * @param {Map} drawingStates - Map of roomId -> DrawingState
     */
    autoSaveAll(drawingStates) {
        let savedCount = 0;
        for (const [roomId, state] of drawingStates) {
            if (state.getOperations().length > 0) {
                this.saveRoom(roomId, state);
                savedCount++;
            }
        }
        if (savedCount > 0) {
            console.log(`Auto-saved ${savedCount} rooms`);
        }
    }
}

module.exports = { DrawingPersistence, DATA_DIR };
