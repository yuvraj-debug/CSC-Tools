((CSC) => {
    'use strict';

    let originalImg = null;
    let mainCanvas = null;
    let mainCtx = null;
    let previewCanvas = null;

    let threshold = 180;
    let backgroundClean = true;
    let selectedPreset = 'htet-sig';

    const presets = {
        'htet-sig': { name: 'HTET Signature (10-20 KB)', targetSize: 15, width: 350, height: 150 },
        'cuet-sig': { name: 'CUET Signature (10-50 KB)', targetSize: 30, width: 350, height: 150 },
        'neet-sig': { name: 'NEET Signature (10-100 KB)', targetSize: 50, width: 350, height: 150 },
        'free': { name: 'Free Size (No compression target)', targetSize: null, width: null, height: null }
    };

    // Manual Crop Box (rel to original img)
    let cropX = 0, cropY = 0, cropW = 0, cropH = 0;
    let isDragging = false, isResizing = false;
    let activeHandle = null;
    let dragStartX = 0, dragStartY = 0;
    let cropStartX = 0, cropStartY = 0, cropStartW = 0, cropStartH = 0;
    let displayScale = 1;

    function render(container) {
        container.appendChild(CSC.createToolHeader('Signature Cropper'));

        const viewEl = document.createElement('div');
        viewEl.id = 'signature-cropper-view';
        container.appendChild(viewEl);

        showUploadState();
    }

    function showUploadState() {
        const viewEl = document.getElementById('signature-cropper-view');
        viewEl.innerHTML = '';

        const dropZone = CSC.createDropZone({
            accept: 'image/*',
            multiple: false,
            icon: '✍️',
            text: 'Upload Signature Image',
            hint: 'For signatures on plain white paper (processes completely in browser)',
            onFiles: (files) => {
                if (files.length > 0) {
                    handleFileSelect(files[0]);
                }
            }
        });
        viewEl.appendChild(dropZone);
    }

    async function handleFileSelect(file) {
        try {
            originalImg = await CSC.loadImage(file);
            showEditorState();
        } catch (err) {
            alert('Error loading signature image.');
            showUploadState();
        }
    }

    function showEditorState() {
        const viewEl = document.getElementById('signature-cropper-view');
        viewEl.innerHTML = '';

        const layout = document.createElement('div');
        layout.className = 'tool-layout';

        // Main Panel
        const mainPanel = document.createElement('div');
        mainPanel.className = 'tool-main';

        const canvasesFlex = document.createElement('div');
        canvasesFlex.style.display = 'flex';
        canvasesFlex.style.flexDirection = 'column';
        canvasesFlex.style.gap = '20px';

        // Source Box
        const sourceBox = document.createElement('div');
        sourceBox.className = 'preview-area';
        sourceBox.innerHTML = '<div class="preview-label">Adjust Bounding Area (Drag box or corners)</div>';
        const mainCanvasContainer = document.createElement('div');
        mainCanvasContainer.className = 'canvas-container';
        
        mainCanvas = document.createElement('canvas');
        mainCanvasContainer.appendChild(mainCanvas);
        sourceBox.appendChild(mainCanvasContainer);
        canvasesFlex.appendChild(sourceBox);

        // Preview Box
        const previewBox = document.createElement('div');
        previewBox.className = 'preview-area';
        previewBox.innerHTML = '<div class="preview-label">Signature Output Preview</div>';
        const previewCanvasContainer = document.createElement('div');
        previewCanvasContainer.className = 'canvas-container';
        
        previewCanvas = document.createElement('canvas');
        previewCanvasContainer.appendChild(previewCanvas);
        previewBox.appendChild(previewCanvasContainer);
        canvasesFlex.appendChild(previewBox);

        mainPanel.appendChild(canvasesFlex);
        layout.appendChild(mainPanel);

        // Sidebar
        const sidebar = document.createElement('div');
        sidebar.className = 'tool-sidebar';

        // Presets
        const pPreset = document.createElement('div');
        pPreset.className = 'tool-panel';
        pPreset.innerHTML = '<div class="tool-panel-title">1. Form Preset</div>';
        const presetSelect = document.createElement('select');
        presetSelect.className = 'form-select';
        Object.keys(presets).forEach(key => {
            const opt = document.createElement('option');
            opt.value = key;
            opt.textContent = presets[key].name;
            if (key === selectedPreset) opt.selected = true;
            presetSelect.appendChild(opt);
        });
        pPreset.appendChild(presetSelect);
        sidebar.appendChild(pPreset);

        // Threshold and cleanup settings
        const pSettings = document.createElement('div');
        pSettings.className = 'tool-panel';
        pSettings.innerHTML = `
            <div class="tool-panel-title">2. Cleanup Options</div>
            <div class="form-group">
                <label class="form-label">Ink Detection Threshold</label>
                <div class="range-group">
                    <input type="range" id="threshold-slider" min="50" max="240" value="${threshold}">
                    <span class="range-value" id="threshold-val">${threshold}</span>
                </div>
                <div class="form-hint">Increase if ink lines are faint. Decrease if paper has gray shadows.</div>
            </div>
            <div class="form-group" style="display:flex;align-items:center;gap:8px">
                <input type="checkbox" id="clean-bg-checkbox" ${backgroundClean ? 'checked' : ''} style="width:18px;height:18px">
                <label for="clean-bg-checkbox" class="form-label" style="margin-bottom:0;cursor:pointer">Make background pure white</label>
            </div>
            <button class="btn btn-secondary btn-block btn-sm" id="btn-autotrim">⚙️ Run Auto-Trim again</button>
        `;
        sidebar.appendChild(pSettings);

        // Export Info
        const pExport = document.createElement('div');
        pExport.className = 'tool-panel';
        pExport.innerHTML = `
            <div class="tool-panel-title">3. Export Info</div>
            <div class="info-bar mb-12">
                <div class="info-item"><strong>Dimensions:</strong> <span id="sig-dim">- px</span></div>
                <div class="info-item"><strong>Est Size:</strong> <span id="sig-size-badge" class="badge badge-success">- KB</span></div>
            </div>
            <button class="btn btn-primary btn-block" id="btn-download-sig">📥 Download Signature</button>
            <button class="btn btn-secondary btn-block mt-8" id="btn-reset-sig">Reset & Upload New</button>
        `;
        sidebar.appendChild(pExport);

        layout.appendChild(sidebar);
        viewEl.appendChild(layout);

        // Run auto-trim on start
        runAutoTrim();
        setupCanvasInteraction();
        redrawMainCanvas();
        updatePreview();

        // Bind events
        presetSelect.addEventListener('change', (e) => {
            selectedPreset = e.target.value;
            runAutoTrim();
            redrawMainCanvas();
            updatePreview();
        });

        const thresholdSlider = document.getElementById('threshold-slider');
        thresholdSlider.addEventListener('input', (e) => {
            threshold = parseInt(e.target.value);
            document.getElementById('threshold-val').textContent = threshold;
            updatePreview();
        });

        document.getElementById('clean-bg-checkbox').addEventListener('change', (e) => {
            backgroundClean = e.target.checked;
            updatePreview();
        });

        document.getElementById('btn-autotrim').addEventListener('click', () => {
            runAutoTrim();
            redrawMainCanvas();
            updatePreview();
        });

        document.getElementById('btn-download-sig').addEventListener('click', downloadSignature);
        document.getElementById('btn-reset-sig').addEventListener('click', showUploadState);
    }

    function runAutoTrim() {
        if (!originalImg) return;

        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = originalImg.width;
        tempCanvas.height = originalImg.height;
        const tempCtx = tempCanvas.getContext('2d');
        tempCtx.drawImage(originalImg, 0, 0);

        const imgData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
        const data = imgData.data;

        let minX = tempCanvas.width;
        let maxX = 0;
        let minY = tempCanvas.height;
        let maxY = 0;
        let foundInk = false;

        // Bounding box calculation based on pixel brightness
        for (let y = 0; y < tempCanvas.height; y++) {
            for (let x = 0; x < tempCanvas.width; x++) {
                const idx = (y * tempCanvas.width + x) * 4;
                const r = data[idx];
                const g = data[idx + 1];
                const b = data[idx + 2];
                // simple grayscale brightness
                const brightness = 0.299 * r + 0.587 * g + 0.114 * b;

                if (brightness < threshold) {
                    foundInk = true;
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }

        if (foundInk) {
            // Add padding
            const padding = 15;
            cropX = Math.max(0, minX - padding);
            cropY = Math.max(0, minY - padding);
            cropW = Math.min(tempCanvas.width - cropX, (maxX - minX) + padding * 2);
            cropH = Math.min(tempCanvas.height - cropY, (maxY - minY) + padding * 2);
        } else {
            // Default center if no ink detected
            cropW = Math.round(originalImg.width * 0.7);
            cropH = Math.round(originalImg.height * 0.4);
            cropX = Math.round((originalImg.width - cropW) / 2);
            cropY = Math.round((originalImg.height - cropH) / 2);
        }
    }

    function redrawMainCanvas() {
        if (!originalImg) return;

        const maxDisplayWidth = Math.min(600, window.innerWidth - 40);
        displayScale = maxDisplayWidth / originalImg.width;
        if (displayScale > 1) displayScale = 1;

        mainCanvas.width = originalImg.width * displayScale;
        mainCanvas.height = originalImg.height * displayScale;
        mainCtx = mainCanvas.getContext('2d');

        mainCtx.drawImage(originalImg, 0, 0, mainCanvas.width, mainCanvas.height);

        // draw overlay
        mainCtx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        const cx = cropX * displayScale;
        const cy = cropY * displayScale;
        const cw = cropW * displayScale;
        const ch = cropH * displayScale;

        mainCtx.fillRect(0, 0, mainCanvas.width, cy);
        mainCtx.fillRect(0, cy + ch, mainCanvas.width, mainCanvas.height - (cy + ch));
        mainCtx.fillRect(0, cy, cx, ch);
        mainCtx.fillRect(cx + cw, cy, mainCanvas.width - (cx + cw), ch);

        mainCtx.strokeStyle = 'var(--color-primary)';
        mainCtx.lineWidth = 2;
        mainCtx.strokeRect(cx, cy, cw, ch);

        // Draw simple drag handles
        mainCtx.fillStyle = 'var(--color-primary)';
        const hs = 8;
        mainCtx.fillRect(cx - hs/2, cy - hs/2, hs, hs);
        mainCtx.fillRect(cx + cw - hs/2, cy - hs/2, hs, hs);
        mainCtx.fillRect(cx + cw - hs/2, cy + ch - hs/2, hs, hs);
        mainCtx.fillRect(cx - hs/2, cy + ch - hs/2, hs, hs);
    }

    function setupCanvasInteraction() {
        const getMousePos = (e) => {
            const rect = mainCanvas.getBoundingClientRect();
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const clientY = e.touches ? e.touches[0].clientY : e.clientY;
            return {
                x: (clientX - rect.left) / displayScale,
                y: (clientY - rect.top) / displayScale
            };
        };

        const checkHandle = (pos) => {
            const tol = 15;
            const cx = cropX;
            const cy = cropY;
            const cw = cropW;
            const ch = cropH;

            if (Math.hypot(pos.x - cx, pos.y - cy) < tol) return 'nw';
            if (Math.hypot(pos.x - (cx + cw), pos.y - cy) < tol) return 'ne';
            if (Math.hypot(pos.x - (cx + cw), pos.y - (cy + ch)) < tol) return 'se';
            if (Math.hypot(pos.x - cx, pos.y - (cy + ch)) < tol) return 'sw';

            if (pos.x > cx && pos.x < cx + cw && pos.y > cy && pos.y < cy + ch) return 'move';
            return null;
        };

        const handleStart = (e) => {
            if (!originalImg) return;
            const pos = getMousePos(e);
            const action = checkHandle(pos);

            if (action) {
                e.preventDefault();
                if (action === 'move') {
                    isDragging = true;
                    dragStartX = pos.x;
                    dragStartY = pos.y;
                    cropStartX = cropX;
                    cropStartY = cropY;
                } else {
                    isResizing = true;
                    activeHandle = action;
                    dragStartX = pos.x;
                    dragStartY = pos.y;
                    cropStartX = cropX;
                    cropStartY = cropY;
                    cropStartW = cropW;
                    cropStartH = cropH;
                }
            }
        };

        const handleMove = (e) => {
            if (!originalImg) return;
            const pos = getMousePos(e);

            if (isDragging) {
                e.preventDefault();
                const dx = pos.x - dragStartX;
                const dy = pos.y - dragStartY;
                cropX = Math.max(0, Math.min(originalImg.width - cropW, cropStartX + dx));
                cropY = Math.max(0, Math.min(originalImg.height - cropH, cropStartY + dy));
                redrawMainCanvas();
                updatePreview();
            } else if (isResizing) {
                e.preventDefault();
                const dx = pos.x - dragStartX;
                const dy = pos.y - dragStartY;

                let newW = cropW;
                let newH = cropH;
                let newX = cropX;
                let newY = cropY;

                if (activeHandle === 'se') {
                    newW = Math.max(20, Math.min(originalImg.width - cropStartX, cropStartW + dx));
                    newH = Math.max(20, Math.min(originalImg.height - cropStartY, cropStartH + dy));
                } else if (activeHandle === 'sw') {
                    const targetW = cropStartW - dx;
                    if (targetW > 20 && cropStartX + dx >= 0) {
                        newW = targetW;
                        newX = cropStartX + dx;
                    }
                    newH = Math.max(20, Math.min(originalImg.height - cropStartY, cropStartH + dy));
                } else if (activeHandle === 'ne') {
                    newW = Math.max(20, Math.min(originalImg.width - cropStartX, cropStartW + dx));
                    const targetH = cropStartH - dy;
                    if (targetH > 20 && cropStartY + dy >= 0) {
                        newH = targetH;
                        newY = cropStartY + dy;
                    }
                } else if (activeHandle === 'nw') {
                    const targetW = cropStartW - dx;
                    if (targetW > 20 && cropStartX + dx >= 0) {
                        newW = targetW;
                        newX = cropStartX + dx;
                    }
                    const targetH = cropStartH - dy;
                    if (targetH > 20 && cropStartY + dy >= 0) {
                        newH = targetH;
                        newY = cropStartY + dy;
                    }
                }

                cropW = newW;
                cropH = newH;
                cropX = newX;
                cropY = newY;

                redrawMainCanvas();
                updatePreview();
            } else {
                const action = checkHandle(pos);
                if (action === 'move') {
                    mainCanvas.style.cursor = 'move';
                } else if (action === 'nw' || action === 'se') {
                    mainCanvas.style.cursor = 'nwse-resize';
                } else if (action === 'ne' || action === 'sw') {
                    mainCanvas.style.cursor = 'nesw-resize';
                } else {
                    mainCanvas.style.cursor = 'default';
                }
            }
        };

        const handleEnd = () => {
            isDragging = false;
            isResizing = false;
            activeHandle = null;
        };

        mainCanvas.addEventListener('mousedown', handleStart);
        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleEnd);

        mainCanvas.addEventListener('touchstart', handleStart);
        window.addEventListener('touchmove', handleMove);
        window.addEventListener('touchend', handleEnd);
    }

    async function updatePreview() {
        if (!originalImg) return;

        // Render signature snippet
        const preset = presets[selectedPreset];
        let width = Math.round(cropW);
        let height = Math.round(cropH);

        // If preset has specific output sizes, scale output canvas to match aspect or exact size
        if (preset.width && preset.height) {
            width = preset.width;
            height = preset.height;
        }

        previewCanvas.width = width;
        previewCanvas.height = height;
        const ctx = previewCanvas.getContext('2d');

        // Draw cropped signature segment
        ctx.drawImage(originalImg, cropX, cropY, cropW, cropH, 0, 0, width, height);

        // Apply background cleanup
        if (backgroundClean) {
            const imgData = ctx.getImageData(0, 0, width, height);
            const data = imgData.data;

            for (let i = 0; i < data.length; i += 4) {
                const r = data[i];
                const g = data[i+1];
                const b = data[i+2];
                const val = 0.299 * r + 0.587 * g + 0.114 * b;

                // If pixel brightness is higher than threshold, make it pure white background
                if (val >= threshold) {
                    data[i] = 255;
                    data[i+1] = 255;
                    data[i+2] = 255;
                } else {
                    // Optionally enhance contrast of the ink itself
                    const factor = 1.3;
                    data[i] = Math.max(0, Math.min(255, 128 + (r - 128) * factor));
                    data[i+1] = Math.max(0, Math.min(255, 128 + (g - 128) * factor));
                    data[i+2] = Math.max(0, Math.min(255, 128 + (b - 128) * factor));
                }
            }
            ctx.putImageData(imgData, 0, 0);
        }

        document.getElementById('sig-dim').textContent = `${width} × ${height} px`;

        // Check estimated file size
        let blob;
        if (preset.targetSize) {
            // Compress using target sizing helper
            const res = await CSC.compressToTargetSize(previewCanvas, preset.targetSize, 'image/jpeg');
            blob = res.blob;
        } else {
            blob = await CSC.canvasToBlob(previewCanvas, 'image/jpeg', 0.9);
        }

        const kb = blob.size / 1024;
        const sizeBadge = document.getElementById('sig-size-badge');
        sizeBadge.textContent = kb.toFixed(1) + ' KB';

        // Update badge color based on preset boundaries
        if (selectedPreset === 'htet-sig') {
            if (kb >= 10 && kb <= 20) {
                sizeBadge.className = 'badge badge-success';
            } else {
                sizeBadge.className = 'badge badge-danger';
            }
        } else if (selectedPreset === 'cuet-sig') {
            if (kb >= 10 && kb <= 50) {
                sizeBadge.className = 'badge badge-success';
            } else {
                sizeBadge.className = 'badge badge-danger';
            }
        } else if (selectedPreset === 'neet-sig') {
            if (kb >= 10 && kb <= 100) {
                sizeBadge.className = 'badge badge-success';
            } else {
                sizeBadge.className = 'badge badge-danger';
            }
        } else {
            sizeBadge.className = 'badge badge-success';
        }
    }

    async function downloadSignature() {
        if (!originalImg) return;

        const preset = presets[selectedPreset];
        let blob;
        if (preset.targetSize) {
            const res = await CSC.compressToTargetSize(previewCanvas, preset.targetSize, 'image/jpeg');
            blob = res.blob;
        } else {
            blob = await CSC.canvasToBlob(previewCanvas, 'image/jpeg', 0.9);
        }

        CSC.downloadBlob(blob, `signature_${Date.now()}.jpg`);
    }

    CSC.registerTool('signature-cropper', {
        title: 'Signature Cropper',
        render: render
    });

})(CSC);
