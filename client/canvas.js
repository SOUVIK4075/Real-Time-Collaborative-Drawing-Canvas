
class CanvasEngine {
    constructor(canvasId, cursorCanvasId) {

        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');


        this.cursorCanvas = document.getElementById(cursorCanvasId);
        this.cursorCtx = this.cursorCanvas.getContext('2d');


        this.isDrawing = false;
        this.currentPath = [];
        this.currentTool = 'brush';
        this.currentColor = '#ffffff';
        this.strokeWidth = 5;

        // Shape drawing state
        this.shapeStartPos = null;
        this.textContent = '';
        this.fontSize = 24;


        this.operations = [];


        this.remoteCursors = new Map();


        this.lastFrameTime = performance.now();
        this.frameCount = 0;
        this.fps = 0;

        this.onStrokeComplete = null;
        this.onCursorMove = null;


        this.lastCursorUpdate = 0;
        this.cursorUpdateInterval = 16;

        this.init();
    }

    init() {
        this.resize();
        window.addEventListener('resize', () => this.resize());


        this.canvas.addEventListener('mousedown', (e) => this.startDrawing(e));
        this.canvas.addEventListener('mousemove', (e) => this.draw(e));
        this.canvas.addEventListener('mouseup', () => this.stopDrawing());
        this.canvas.addEventListener('mouseleave', () => this.stopDrawing());

        // Touch events for mobile - use passive: false to allow preventDefault
        this.canvas.addEventListener('touchstart', (e) => this.handleTouchStart(e), { passive: false });
        this.canvas.addEventListener('touchmove', (e) => this.handleTouchMove(e), { passive: false });
        this.canvas.addEventListener('touchend', (e) => this.handleTouchEnd(e), { passive: false });
        this.canvas.addEventListener('touchcancel', () => this.stopDrawing());

        // Prevent context menu and enable touch drawing
        this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
        this.canvas.style.touchAction = 'none'; // Disable browser gestures on canvas
        this.canvas.style.userSelect = 'none';
        this.canvas.style.webkitUserSelect = 'none';
        this.canvas.style.webkitTouchCallout = 'none';

        // Detect touch device
        this.isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
        if (this.isTouchDevice) {
            console.log('Touch device detected - touch drawing enabled');
        }

        this.updateFPS();
    }

    resize() {
        const dpr = window.devicePixelRatio || 1;
        const rect = this.canvas.parentElement.getBoundingClientRect();

        this.canvas.style.width = rect.width + 'px';
        this.canvas.style.height = rect.height + 'px';
        this.cursorCanvas.style.width = rect.width + 'px';
        this.cursorCanvas.style.height = rect.height + 'px';

        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;
        this.cursorCanvas.width = rect.width * dpr;
        this.cursorCanvas.height = rect.height * dpr;

        this.ctx.scale(dpr, dpr);
        this.cursorCtx.scale(dpr, dpr);

        this.width = rect.width;
        this.height = rect.height;

        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';


        this.redrawAll();
    }

    // Enhanced touch event handlers for mobile
    handleTouchStart(e) {
        e.preventDefault();

        // Only handle single touch for drawing
        if (e.touches.length !== 1) return;

        const touch = e.touches[0];
        const rect = this.canvas.getBoundingClientRect();

        // Create synthetic mouse event with touch data
        const touchEvent = {
            clientX: touch.clientX,
            clientY: touch.clientY,
            pressure: touch.force || 0.5, // Use pressure if available
            radiusX: touch.radiusX || 10,
            radiusY: touch.radiusY || 10
        };

        this.startDrawing(touchEvent);
    }

    handleTouchMove(e) {
        e.preventDefault();

        // Only handle single touch
        if (e.touches.length !== 1) return;

        const touch = e.touches[0];

        const touchEvent = {
            clientX: touch.clientX,
            clientY: touch.clientY,
            pressure: touch.force || 0.5,
            radiusX: touch.radiusX || 10,
            radiusY: touch.radiusY || 10
        };

        this.draw(touchEvent);
    }

    handleTouchEnd(e) {
        e.preventDefault();
        this.stopDrawing();
    }

    getPosition(e) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        };
    }

    startDrawing(e) {
        const pos = this.getPosition(e);

        // Handle text tool differently
        if (this.currentTool === 'text') {
            this.handleTextClick(pos);
            return;
        }

        this.isDrawing = true;
        this.currentPath = [pos];
        this.shapeStartPos = pos;

        // Only draw initial dot for brush/eraser
        if (this.currentTool === 'brush' || this.currentTool === 'eraser') {
            this.ctx.beginPath();
            this.ctx.arc(pos.x, pos.y, this.strokeWidth / 2, 0, Math.PI * 2);
            this.ctx.fillStyle = this.currentTool === 'eraser' ? '#12121a' : this.currentColor;
            this.ctx.fill();
        }
    }

    draw(e) {
        const pos = this.getPosition(e);

        const now = performance.now();
        if (now - this.lastCursorUpdate > this.cursorUpdateInterval) {
            this.lastCursorUpdate = now;
            if (this.onCursorMove) {
                this.onCursorMove(pos.x, pos.y, this.isDrawing);
            }
        }

        if (!this.isDrawing) return;

        this.currentPath.push(pos);

        // For brush/eraser, draw continuously
        if (this.currentTool === 'brush' || this.currentTool === 'eraser') {
            if (this.currentPath.length >= 2) {
                const len = this.currentPath.length;
                const p1 = this.currentPath[len - 2];
                const p2 = this.currentPath[len - 1];
                this.drawSmoothLine(p1, p2);
            }
        }
        // For shapes, we'll draw the final shape in stopDrawing
    }

    drawSmoothLine(p1, p2) {
        const color = this.currentTool === 'eraser' ? '#12121a' : this.currentColor;

        this.ctx.beginPath();
        this.ctx.moveTo(p1.x, p1.y);

        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        this.ctx.quadraticCurveTo(p1.x, p1.y, midX, midY);
        this.ctx.lineTo(p2.x, p2.y);

        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = this.strokeWidth;
        this.ctx.stroke();
    }

    stopDrawing() {
        if (!this.isDrawing) return;

        this.isDrawing = false;

        if (this.currentPath.length > 0 && this.onStrokeComplete) {
            const endPos = this.currentPath[this.currentPath.length - 1];

            // Draw shape on canvas for tools that use start/end positions
            if (this.currentTool === 'line' || this.currentTool === 'rectangle' || this.currentTool === 'circle') {
                this.drawShape(this.currentTool, this.shapeStartPos, endPos);
            }

            const stroke = {
                points: [...this.currentPath],
                color: this.currentTool === 'eraser' ? '#12121a' : this.currentColor,
                width: this.strokeWidth,
                tool: this.currentTool,
                startPos: this.shapeStartPos,
                endPos: endPos
            };
            this.onStrokeComplete(stroke);
        }

        this.currentPath = [];
        this.shapeStartPos = null;
    }

    // Draw a shape on canvas
    drawShape(tool, startPos, endPos) {
        if (!startPos || !endPos) return;

        this.ctx.strokeStyle = this.currentColor;
        this.ctx.lineWidth = this.strokeWidth;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';

        this.ctx.beginPath();

        switch (tool) {
            case 'line':
                this.ctx.moveTo(startPos.x, startPos.y);
                this.ctx.lineTo(endPos.x, endPos.y);
                this.ctx.stroke();
                break;

            case 'rectangle':
                const width = endPos.x - startPos.x;
                const height = endPos.y - startPos.y;
                this.ctx.strokeRect(startPos.x, startPos.y, width, height);
                break;

            case 'circle':
                const radiusX = Math.abs(endPos.x - startPos.x) / 2;
                const radiusY = Math.abs(endPos.y - startPos.y) / 2;
                const centerX = startPos.x + (endPos.x - startPos.x) / 2;
                const centerY = startPos.y + (endPos.y - startPos.y) / 2;
                this.ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, Math.PI * 2);
                this.ctx.stroke();
                break;
        }
    }

    // Handle text tool click
    handleTextClick(pos) {
        const text = prompt('Enter text:');
        if (!text) return;

        this.drawText(text, pos);

        if (this.onStrokeComplete) {
            const stroke = {
                points: [pos],
                color: this.currentColor,
                width: this.strokeWidth,
                tool: 'text',
                text: text,
                fontSize: this.fontSize
            };
            this.onStrokeComplete(stroke);
        }
    }

    // Draw text on canvas
    drawText(text, pos) {
        this.ctx.font = `${this.fontSize}px Inter, sans-serif`;
        this.ctx.fillStyle = this.currentColor;
        this.ctx.fillText(text, pos.x, pos.y);
    }


    drawStroke(stroke) {
        if (!stroke.points || stroke.points.length === 0) return;

        this.ctx.strokeStyle = stroke.color;
        this.ctx.fillStyle = stroke.color;
        this.ctx.lineWidth = stroke.width;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';

        // Handle shape tools
        if (stroke.tool === 'line' && stroke.startPos && stroke.endPos) {
            this.ctx.beginPath();
            this.ctx.moveTo(stroke.startPos.x, stroke.startPos.y);
            this.ctx.lineTo(stroke.endPos.x, stroke.endPos.y);
            this.ctx.stroke();
            return;
        }

        if (stroke.tool === 'rectangle' && stroke.startPos && stroke.endPos) {
            const width = stroke.endPos.x - stroke.startPos.x;
            const height = stroke.endPos.y - stroke.startPos.y;
            this.ctx.strokeRect(stroke.startPos.x, stroke.startPos.y, width, height);
            return;
        }

        if (stroke.tool === 'circle' && stroke.startPos && stroke.endPos) {
            const radiusX = Math.abs(stroke.endPos.x - stroke.startPos.x) / 2;
            const radiusY = Math.abs(stroke.endPos.y - stroke.startPos.y) / 2;
            const centerX = stroke.startPos.x + (stroke.endPos.x - stroke.startPos.x) / 2;
            const centerY = stroke.startPos.y + (stroke.endPos.y - stroke.startPos.y) / 2;
            this.ctx.beginPath();
            this.ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, Math.PI * 2);
            this.ctx.stroke();
            return;
        }

        if (stroke.tool === 'text' && stroke.text) {
            const fontSize = stroke.fontSize || 24;
            this.ctx.font = `${fontSize}px Inter, sans-serif`;
            this.ctx.fillText(stroke.text, stroke.points[0].x, stroke.points[0].y);
            return;
        }

        // Handle brush/eraser (default path drawing)
        if (stroke.points.length === 1) {
            this.ctx.beginPath();
            this.ctx.arc(stroke.points[0].x, stroke.points[0].y, stroke.width / 2, 0, Math.PI * 2);
            this.ctx.fill();
            return;
        }

        this.ctx.beginPath();
        this.ctx.moveTo(stroke.points[0].x, stroke.points[0].y);

        for (let i = 1; i < stroke.points.length - 1; i++) {
            const p1 = stroke.points[i];
            const p2 = stroke.points[i + 1];
            const midX = (p1.x + p2.x) / 2;
            const midY = (p1.y + p2.y) / 2;
            this.ctx.quadraticCurveTo(p1.x, p1.y, midX, midY);
        }

        const lastPoint = stroke.points[stroke.points.length - 1];
        this.ctx.lineTo(lastPoint.x, lastPoint.y);
        this.ctx.stroke();
    }


    addOperation(operation) {
        this.operations.push(operation);
        if (operation.type === 'stroke') {
            this.drawStroke(operation.data);
        }
    }

    setOperations(operations) {

        this.operations = JSON.parse(JSON.stringify(operations));
        console.log(`Setting ${this.operations.length} operations, redrawing canvas`);
        this.redrawAll();
    }

    redrawAll() {

        this.ctx.fillStyle = '#12121a';
        this.ctx.fillRect(0, 0, this.width, this.height);


        for (const operation of this.operations) {
            if (operation.type === 'stroke') {
                this.drawStroke(operation.data);
            }
        }
    }


    clear() {
        this.operations = [];
        this.ctx.fillStyle = '#12121a';
        this.ctx.fillRect(0, 0, this.width, this.height);
    }


    updateRemoteCursor(userId, userName, color, x, y, isDrawing) {
        this.remoteCursors.set(userId, { userName, color, x, y, isDrawing });
        this.drawRemoteCursors();
    }

    removeRemoteCursor(userId) {
        this.remoteCursors.delete(userId);
        this.drawRemoteCursors();
    }


    drawRemoteCursors() {

        this.cursorCtx.clearRect(0, 0, this.width, this.height);

        for (const [userId, cursor] of this.remoteCursors) {
            this.drawCursor(cursor);
        }
    }

    drawCursor(cursor) {
        const { userName, color, x, y, isDrawing } = cursor;

        this.cursorCtx.save();
        this.cursorCtx.translate(x, y);

        this.cursorCtx.beginPath();
        this.cursorCtx.moveTo(0, 0);
        this.cursorCtx.lineTo(0, 16);
        this.cursorCtx.lineTo(4, 12);
        this.cursorCtx.lineTo(8, 20);
        this.cursorCtx.lineTo(11, 19);
        this.cursorCtx.lineTo(7, 11);
        this.cursorCtx.lineTo(12, 11);
        this.cursorCtx.closePath();

        this.cursorCtx.fillStyle = color;
        this.cursorCtx.strokeStyle = 'rgba(0,0,0,0.5)';
        this.cursorCtx.lineWidth = 1;
        this.cursorCtx.fill();
        this.cursorCtx.stroke();


        this.cursorCtx.font = '11px Inter, sans-serif';
        const textWidth = this.cursorCtx.measureText(userName).width;


        this.cursorCtx.fillStyle = color;
        this.cursorCtx.beginPath();
        this.cursorCtx.roundRect(14, 10, textWidth + 8, 18, 4);
        this.cursorCtx.fill();


        this.cursorCtx.fillStyle = '#ffffff';
        this.cursorCtx.fillText(userName, 18, 23);


        if (isDrawing) {
            this.cursorCtx.beginPath();
            this.cursorCtx.arc(0, 0, 4, 0, Math.PI * 2);
            this.cursorCtx.fillStyle = '#ffffff';
            this.cursorCtx.fill();
        }

        this.cursorCtx.restore();
    }


    updateFPS() {
        this.frameCount++;
        const now = performance.now();
        const delta = now - this.lastFrameTime;

        if (delta >= 1000) {
            this.fps = Math.round(this.frameCount * 1000 / delta);
            this.frameCount = 0;
            this.lastFrameTime = now;


            const fpsElement = document.getElementById('fps-counter');
            if (fpsElement) {
                fpsElement.textContent = `FPS: ${this.fps}`;
            }
        }

        requestAnimationFrame(() => this.updateFPS());
    }


    setTool(tool) {
        this.currentTool = tool;
    }

    setColor(color) {
        this.currentColor = color;
    }

    setStrokeWidth(width) {
        this.strokeWidth = width;
    }
}


window.CanvasEngine = CanvasEngine;
