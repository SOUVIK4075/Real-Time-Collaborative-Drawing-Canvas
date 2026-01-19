/**
 * Drawing State Management
 * Handles operation history for undo/redo and state synchronization
 */

class DrawingState {
    constructor() {
        // Active operations (currently visible on canvas)
        this.operations = [];

        // Stack for redo (operations that were undone)
        this.redoStack = [];

        // Maximum operations to keep in history
        this.maxOperations = 1000;
    }

    /**
     * Add a new drawing operation
     * @param {Object} operation - The operation to add
     * @returns {Object} The added operation
     */
    addOperation(operation) {
        // Clear redo stack when new operation is added
        this.redoStack = [];

        this.operations.push(operation);

        // Trim old operations if exceeding max
        if (this.operations.length > this.maxOperations) {
            this.operations = this.operations.slice(-this.maxOperations);
        }

        return operation;
    }

    /**
     * Undo the last operation (global undo)
     * @returns {Object|null} The undone operation or null if nothing to undo
     */
    undo() {
        if (this.operations.length === 0) {
            return null;
        }

        const operation = this.operations.pop();
        this.redoStack.push(operation);

        return operation;
    }

    /**
     * Redo the last undone operation
     * @returns {Object|null} The redone operation or null if nothing to redo
     */
    redo() {
        if (this.redoStack.length === 0) {
            return null;
        }

        const operation = this.redoStack.pop();
        this.operations.push(operation);

        return operation;
    }

    /**
     * Get all current operations
     * @returns {Array} List of operations
     */
    getOperations() {
        return this.operations;
    }

    /**
     * Get info about undo/redo stacks
     * @returns {Object} Stack sizes
     */
    getUndoStackInfo() {
        return {
            canUndo: this.operations.length > 0,
            canRedo: this.redoStack.length > 0,
            undoCount: this.operations.length,
            redoCount: this.redoStack.length
        };
    }

    /**
     * Clear all operations (new canvas)
     */
    clear() {
        // Store current state for potential undo of clear
        this.operations = [];
        this.redoStack = [];
    }

    /**
     * Get operation by ID
     * @param {string} operationId 
     * @returns {Object|null}
     */
    getOperationById(operationId) {
        return this.operations.find(op => op.id === operationId) || null;
    }

    /**
     * Get operations by user
     * @param {string} userId 
     * @returns {Array}
     */
    getOperationsByUser(userId) {
        return this.operations.filter(op => op.userId === userId);
    }

    /**
     * Get total number of points across all operations
     * (useful for performance monitoring)
     * @returns {number}
     */
    getTotalPoints() {
        return this.operations.reduce((total, op) => {
            if (op.data && op.data.points) {
                return total + op.data.points.length;
            }
            return total;
        }, 0);
    }
}

module.exports = { DrawingState };
