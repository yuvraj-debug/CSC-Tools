((CSC) => {
    'use strict';

    let originalImg = null;
    let mainCanvas = null; // A4 canvas (high-res 2480 × 3508)
    let displayCanvas = null; // scaled down canvas for showing in browser

    let copyCount = 8;
    let showCuttingGuides = true;
    let photoGap = 15; // gap in pixels (relative to A4 scale)
    let photoPositions = [];
    let selectedPhotoIndex = -1;
    let draggedPhotoIndex = -1;
    let dragOffsetX = 0;
    let dragOffsetY = 0;

    // Constants for A4 at 300 DPI
    const A4_WIDTH = 2480;
    const A4_HEIGHT = 3508;
    const MARGIN = 120; // Margin around the A4 page

    // Standard Passport photo size in 300 DPI: 3.5 × 4.5 cm -> 413 × 531 pixels
    const PHOTO_W = 413;
    const PHOTO_H = 531;

    function render(container) {
        container.appendChild(CSC.createToolHeader('Print Layout Generator'));

        const viewEl = document.createElement('div');
        viewEl.id = 'print-layout-view';
        container.appendChild(viewEl);

        showUploadState();
    }

    function showUploadState() {
        const viewEl = document.getElementById('print-layout-view');
        viewEl.innerHTML = '';
        originalImg = null;
        photoPositions = [];
        selectedPhotoIndex = -1;
        draggedPhotoIndex = -1;

        const dropZone = CSC.createDropZone({
            accept: 'image/*',
            multiple: false,
            icon: '🖨️',
            text: 'Upload passport photo to tile',
            hint: 'Prepares a printable A4 sheet tiled with multiple copies of the photo',
            onFiles: (files) => {
                if (files.length > 0) handleFileSelect(files[0]);
            }
        });
        viewEl.appendChild(dropZone);
    }

    async function handleFileSelect(file) {
        try {
            originalImg = await CSC.loadImage(file);
            photoPositions = [];
            selectedPhotoIndex = -1;
            showEditorState();
        } catch (err) {
            alert('Failed to load image.');
            showUploadState();
        }
    }

    function showEditorState() {
        const viewEl = document.getElementById('print-layout-view');
        viewEl.innerHTML = '';

        const layout = document.createElement('div');
        layout.className = 'tool-layout';

        // Main Panel (preview A4)
        const mainPanel = document.createElement('div');
        mainPanel.className = 'tool-main';

        const previewBox = document.createElement('div');
        previewBox.className = 'preview-area';
        previewBox.innerHTML = `
            <div class="preview-label">A4 Print Page Preview (Scale Mockup)</div>
            <p class="preview-help">Drag any photo to place it anywhere on the page. Select a photo and use the arrow keys for precise movement.</p>
        `;
        
        const canvasContainer = document.createElement('div');
        canvasContainer.className = 'canvas-container';
        canvasContainer.style.background = '#e5e7eb';
        canvasContainer.style.padding = '12px';
        canvasContainer.style.display = 'flex';
        canvasContainer.style.justifyContent = 'center';
        canvasContainer.style.transition = 'outline var(--transition)';
        
        // Add direct drag-and-drop upload onto the preview mockup
        canvasContainer.addEventListener('dragover', (e) => {
            e.preventDefault();
            canvasContainer.style.outline = '3px dashed var(--color-primary)';
            canvasContainer.style.outlineOffset = '-4px';
        });
        canvasContainer.addEventListener('dragleave', () => {
            canvasContainer.style.outline = 'none';
        });
        canvasContainer.addEventListener('drop', (e) => {
            e.preventDefault();
            canvasContainer.style.outline = 'none';
            const files = Array.from(e.dataTransfer.files);
            if (files.length > 0 && files[0].type.startsWith('image/')) {
                handleFileSelect(files[0]);
            }
        });
        
        displayCanvas = document.createElement('canvas');
        displayCanvas.className = 'interactive-print-canvas';
        displayCanvas.tabIndex = 0;
        displayCanvas.setAttribute('role', 'application');
        displayCanvas.setAttribute('aria-label', 'A4 photo layout. Drag a photo to reposition it, or select one and use the arrow keys.');
        canvasContainer.appendChild(displayCanvas);
        previewBox.appendChild(canvasContainer);
        mainPanel.appendChild(previewBox);
        layout.appendChild(mainPanel);

        // Sidebar controls
        const sidebar = document.createElement('div');
        sidebar.className = 'tool-sidebar';

        // Settings panel
        const pSettings = document.createElement('div');
        pSettings.className = 'tool-panel';
        pSettings.innerHTML = `
            <div class="tool-panel-title">1. Layout Settings</div>
            <div class="form-group">
                <label class="form-label">Number of Copies</label>
                <select id="select-copies" class="form-select">
                    <option value="2" ${copyCount === 2 ? 'selected' : ''}>2 Copies</option>
                    <option value="4" ${copyCount === 4 ? 'selected' : ''}>4 Copies</option>
                    <option value="6" ${copyCount === 6 ? 'selected' : ''}>6 Copies</option>
                    <option value="8" ${copyCount === 8 ? 'selected' : ''}>8 Copies (Recommended)</option>
                    <option value="12" ${copyCount === 12 ? 'selected' : ''}>12 Copies</option>
                    <option value="16" ${copyCount === 16 ? 'selected' : ''}>16 Copies</option>
                    <option value="20" ${copyCount === 20 ? 'selected' : ''}>20 Copies</option>
                    <option value="24" ${copyCount === 24 ? 'selected' : ''}>24 Copies</option>
                    <option value="30" ${copyCount === 30 ? 'selected' : ''}>30 Copies (Max A4 Grid)</option>
                </select>
            </div>
            <div class="form-group mt-12">
                <label class="form-label">Spacing Gap (px)</label>
                <div class="range-group">
                    <input type="range" id="slider-photo-gap" min="5" max="40" value="${photoGap}">
                    <span class="range-value" id="val-photo-gap">${photoGap}px</span>
                </div>
            </div>
            <div class="form-group mt-8" style="display:flex;align-items:center;gap:8px">
                <input type="checkbox" id="check-guides" ${showCuttingGuides ? 'checked' : ''} style="width:18px;height:18px;cursor:pointer">
                <label for="check-guides" class="form-label" style="margin-bottom:0;cursor:pointer">Show dashed cutting guides</label>
            </div>
            <button class="btn btn-secondary btn-block mt-12" id="btn-reset-positions">Reset Photo Positions</button>
        `;
        sidebar.appendChild(pSettings);

        // Actions panel
        const pActions = document.createElement('div');
        pActions.className = 'tool-panel';
        pActions.innerHTML = `
            <div class="tool-panel-title">2. Export Sheet</div>
            <button class="btn btn-primary btn-block" id="btn-print-sheet">🖨️ Print Sheet (Browser Dialog)</button>
            <button class="btn btn-secondary btn-block mt-8" id="btn-download-sheet">📥 Download High-Res JPG</button>
            <button class="btn btn-secondary btn-block mt-8" id="btn-reset-print">Upload New Photo</button>
        `;
        sidebar.appendChild(pActions);

        layout.appendChild(sidebar);
        viewEl.appendChild(layout);

        // Create high-res offscreen canvas
        mainCanvas = document.createElement('canvas');
        mainCanvas.width = A4_WIDTH;
        mainCanvas.height = A4_HEIGHT;

        setupPhotoDragging();
        renderPrintLayout();

        // Bind control listeners
        document.getElementById('select-copies').addEventListener('change', (e) => {
            copyCount = parseInt(e.target.value);
            if (selectedPhotoIndex >= copyCount) selectedPhotoIndex = -1;
            renderPrintLayout();
        });

        const gapSlider = document.getElementById('slider-photo-gap');
        gapSlider.addEventListener('input', (e) => {
            photoGap = parseInt(e.target.value);
            document.getElementById('val-photo-gap').textContent = photoGap + 'px';
            renderPrintLayout();
        });

        document.getElementById('check-guides').addEventListener('change', (e) => {
            showCuttingGuides = e.target.checked;
            renderPrintLayout();
        });

        document.getElementById('btn-reset-positions').addEventListener('click', () => {
            selectedPhotoIndex = -1;
            syncPhotoPositions(true);
            renderPrintLayout();
        });
        document.getElementById('btn-print-sheet').addEventListener('click', printSheet);
        document.getElementById('btn-download-sheet').addEventListener('click', downloadSheet);
        document.getElementById('btn-reset-print').addEventListener('click', showUploadState);
    }

    function renderPrintLayout() {
        if (!originalImg) return;

        syncPhotoPositions();
        const ctx = mainCanvas.getContext('2d');
        drawLayout(ctx, 1);
        renderDisplayLayout();
    }

    function drawLayout(ctx, scale) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, A4_WIDTH * scale, A4_HEIGHT * scale);

        photoPositions.forEach((position) => {
            const x = position.x * scale;
            const y = position.y * scale;
            const width = PHOTO_W * scale;
            const height = PHOTO_H * scale;

            ctx.drawImage(originalImg, x, y, width, height);

            if (showCuttingGuides) {
                ctx.save();
                ctx.strokeStyle = '#9ca3af';
                ctx.lineWidth = Math.max(1, 2 * scale);
                ctx.setLineDash([Math.max(2, 8 * scale), Math.max(2, 8 * scale)]);
                ctx.strokeRect(x, y, width, height);
                ctx.restore();
            }
        });
    }

    function renderDisplayLayout() {
        if (!displayCanvas) return;

        const maxDisplayWidth = Math.min(450, window.innerWidth - 60);
        const displayScale = maxDisplayWidth / A4_WIDTH;

        displayCanvas.width = Math.round(A4_WIDTH * displayScale);
        displayCanvas.height = Math.round(A4_HEIGHT * displayScale);
        const dCtx = displayCanvas.getContext('2d');
        drawLayout(dCtx, displayScale);

        if (selectedPhotoIndex >= 0 && photoPositions[selectedPhotoIndex]) {
            const position = photoPositions[selectedPhotoIndex];
            const x = position.x * displayScale;
            const y = position.y * displayScale;
            const width = PHOTO_W * displayScale;
            const height = PHOTO_H * displayScale;

            dCtx.save();
            dCtx.strokeStyle = '#2563eb';
            dCtx.lineWidth = 3;
            dCtx.setLineDash([]);
            dCtx.strokeRect(x, y, width, height);
            dCtx.fillStyle = '#2563eb';
            dCtx.beginPath();
            dCtx.arc(x + width / 2, y + height / 2, 11, 0, Math.PI * 2);
            dCtx.fill();
            dCtx.fillStyle = '#ffffff';
            dCtx.font = 'bold 12px sans-serif';
            dCtx.textAlign = 'center';
            dCtx.textBaseline = 'middle';
            dCtx.fillText(String(selectedPhotoIndex + 1), x + width / 2, y + height / 2);
            dCtx.restore();
        }
    }

    function syncPhotoPositions(resetAll = false) {
        const maxCols = Math.floor((A4_WIDTH - MARGIN * 2 + photoGap) / (PHOTO_W + photoGap));
        const nextPositions = [];

        for (let i = 0; i < copyCount; i++) {
            const defaultPosition = {
                x: MARGIN + (i % maxCols) * (PHOTO_W + photoGap),
                y: MARGIN + Math.floor(i / maxCols) * (PHOTO_H + photoGap),
                custom: false
            };
            const current = photoPositions[i];

            if (!resetAll && current && current.custom) {
                nextPositions.push({
                    x: Math.max(0, Math.min(A4_WIDTH - PHOTO_W, current.x)),
                    y: Math.max(0, Math.min(A4_HEIGHT - PHOTO_H, current.y)),
                    custom: true
                });
            } else {
                nextPositions.push(defaultPosition);
            }
        }

        photoPositions = nextPositions;
    }

    function getPagePoint(event) {
        const rect = displayCanvas.getBoundingClientRect();
        return {
            x: (event.clientX - rect.left) * (A4_WIDTH / rect.width),
            y: (event.clientY - rect.top) * (A4_HEIGHT / rect.height)
        };
    }

    function findPhotoAt(point) {
        for (let i = photoPositions.length - 1; i >= 0; i--) {
            const position = photoPositions[i];
            if (
                point.x >= position.x &&
                point.x <= position.x + PHOTO_W &&
                point.y >= position.y &&
                point.y <= position.y + PHOTO_H
            ) {
                return i;
            }
        }
        return -1;
    }

    function setupPhotoDragging() {
        displayCanvas.addEventListener('pointerdown', (event) => {
            const point = getPagePoint(event);
            selectedPhotoIndex = findPhotoAt(point);
            draggedPhotoIndex = selectedPhotoIndex;

            if (draggedPhotoIndex >= 0) {
                const position = photoPositions[draggedPhotoIndex];
                dragOffsetX = point.x - position.x;
                dragOffsetY = point.y - position.y;
                displayCanvas.setPointerCapture(event.pointerId);
                displayCanvas.classList.add('is-dragging');
                event.preventDefault();
            }

            renderDisplayLayout();
            displayCanvas.focus({ preventScroll: true });
        });

        displayCanvas.addEventListener('pointermove', (event) => {
            if (draggedPhotoIndex < 0) {
                displayCanvas.style.cursor = findPhotoAt(getPagePoint(event)) >= 0 ? 'grab' : 'default';
                return;
            }

            const point = getPagePoint(event);
            const position = photoPositions[draggedPhotoIndex];
            position.x = Math.max(0, Math.min(A4_WIDTH - PHOTO_W, point.x - dragOffsetX));
            position.y = Math.max(0, Math.min(A4_HEIGHT - PHOTO_H, point.y - dragOffsetY));
            position.custom = true;
            renderDisplayLayout();
            event.preventDefault();
        });

        const finishDragging = (event) => {
            if (draggedPhotoIndex < 0) return;
            draggedPhotoIndex = -1;
            displayCanvas.classList.remove('is-dragging');
            if (displayCanvas.hasPointerCapture(event.pointerId)) {
                displayCanvas.releasePointerCapture(event.pointerId);
            }
            renderPrintLayout();
        };

        displayCanvas.addEventListener('pointerup', finishDragging);
        displayCanvas.addEventListener('pointercancel', finishDragging);

        displayCanvas.addEventListener('keydown', (event) => {
            if (selectedPhotoIndex < 0 || !photoPositions[selectedPhotoIndex]) return;

            const movement = event.shiftKey ? 50 : 10;
            const delta = {
                ArrowLeft: [-movement, 0],
                ArrowRight: [movement, 0],
                ArrowUp: [0, -movement],
                ArrowDown: [0, movement]
            }[event.key];

            if (!delta) return;
            const position = photoPositions[selectedPhotoIndex];
            position.x = Math.max(0, Math.min(A4_WIDTH - PHOTO_W, position.x + delta[0]));
            position.y = Math.max(0, Math.min(A4_HEIGHT - PHOTO_H, position.y + delta[1]));
            position.custom = true;
            renderPrintLayout();
            event.preventDefault();
        });
    }

    async function downloadSheet() {
        if (!originalImg) return;
        const blob = await CSC.canvasToBlob(mainCanvas, 'image/jpeg', 0.95);
        CSC.downloadBlob(blob, `a4_print_layout_${Date.now()}.jpg`);
    }

    function printSheet() {
        if (!originalImg) return;

        // Render printable sheet by opening print preview focusing exactly on A4 canvas
        const printWindow = window.open('', '_blank');
        const dataUrl = mainCanvas.toDataURL('image/jpeg', 0.95);

        printWindow.document.write(`
            <html>
            <head>
                <title>Print Layout Sheet</title>
                <style>
                    body {
                        margin: 0;
                        padding: 0;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                    }
                    img {
                        width: 100vw;
                        height: auto;
                        max-height: 100vh;
                        object-fit: contain;
                    }
                    @page {
                        size: A4 portrait;
                        margin: 0;
                    }
                    @media print {
                        img {
                            width: 100%;
                            height: 100%;
                        }
                    }
                </style>
            </head>
            <body onload="window.print(); window.close();">
                <img src="${dataUrl}">
            </body>
            </html>
        `);
        printWindow.document.close();
    }

    CSC.registerTool('print-layout', {
        title: 'Print Layout',
        render: render
    });

})(CSC);
