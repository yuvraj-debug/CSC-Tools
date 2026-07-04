((CSC) => {
    'use strict';

    let originalImg = null;
    let cropCanvas = null;
    let cropCtx = null;
    let previewCanvas = null;

    let cropX = 0;
    let cropY = 0;
    let cropW = 0;
    let cropH = 0;

    let isDragging = false;
    let isResizing = false;
    let activeHandle = null; // 'nw', 'ne', 'se', 'sw', 'n', 'e', 's', 'w'
    let dragStartX = 0;
    let dragStartY = 0;
    let cropStartX = 0;
    let cropStartY = 0;
    let cropStartW = 0;
    let cropStartH = 0;

    let displayScale = 1;
    let selectedRatio = 'free'; // 'free', '1:1', '3:4', '4:3', 'passport', 'signature'
    let exportFormat = 'image/jpeg';
    let exportQuality = 0.9;

    const aspectRatios = {
        'free': null,
        '1:1': 1.0,
        '3:4': 0.75,
        '4:3': 1.3333,
        'passport': 3.5 / 4.5,
        'signature': 3.5 / 1.5
    };

    function render(container) {
        container.appendChild(CSC.createToolHeader('Photo Cropper'));

        const viewEl = document.createElement('div');
        viewEl.id = 'photo-cropper-view';
        container.appendChild(viewEl);

        showUploadState();
    }

    function showUploadState() {
        const viewEl = document.getElementById('photo-cropper-view');
        viewEl.innerHTML = '';

        const dropZone = CSC.createDropZone({
            accept: 'image/*',
            multiple: false,
            icon: '✂️',
            text: 'Upload an image to crop',
            hint: 'Drag & drop image or click to select',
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
            alert('Error loading image.');
            showUploadState();
        }
    }

    function showEditorState() {
        const viewEl = document.getElementById('photo-cropper-view');
        viewEl.innerHTML = '';

        const layout = document.createElement('div');
        layout.className = 'tool-layout';

        // Main Panel
        const mainPanel = document.createElement('div');
        mainPanel.className = 'tool-main';

        const canvasesFlex = document.createElement('div');
        canvasesFlex.className = 'editor-preview-grid';

        // Crop Panel
        const cropBox = document.createElement('div');
        cropBox.className = 'preview-area';
        cropBox.innerHTML = `
            <div class="preview-label">Crop Image Area</div>
            <p class="preview-help">Drag the frame to move it. Drag its handles to resize it.</p>
        `;
        const cropCanvasContainer = document.createElement('div');
        cropCanvasContainer.className = 'canvas-container';
        
        cropCanvas = document.createElement('canvas');
        cropCanvasContainer.appendChild(cropCanvas);
        cropBox.appendChild(cropCanvasContainer);
        canvasesFlex.appendChild(cropBox);

        // Preview Panel
        const previewBox = document.createElement('div');
        previewBox.className = 'preview-area';
        previewBox.innerHTML = `
            <div class="preview-label">Cropped Preview</div>
            <p class="preview-help">Updates immediately while you edit.</p>
        `;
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

        // Panel: Aspect Ratio
        const pRatio = document.createElement('div');
        pRatio.className = 'tool-panel';
        pRatio.innerHTML = '<div class="tool-panel-title">Aspect Ratio</div>';
        
        const ratioSelect = document.createElement('select');
        ratioSelect.className = 'form-select';
        Object.keys(aspectRatios).forEach(key => {
            const opt = document.createElement('option');
            opt.value = key;
            opt.textContent = key.charAt(0).toUpperCase() + key.slice(1);
            if (key === selectedRatio) opt.selected = true;
            ratioSelect.appendChild(opt);
        });
        pRatio.appendChild(ratioSelect);
        sidebar.appendChild(pRatio);

        // Panel: Info Details
        const pInfo = document.createElement('div');
        pInfo.className = 'tool-panel';
        pInfo.innerHTML = `
            <div class="tool-panel-title">Output Info</div>
            <div class="info-bar" style="border:none;padding:0;background:none">
                <div class="info-item"><strong>Dimensions:</strong> <span id="crop-dim">0 × 0 px</span></div>
                <div class="info-item"><strong>File Size (Est):</strong> <span id="crop-size">- KB</span></div>
            </div>
        `;
        sidebar.appendChild(pInfo);

        // Panel: Export Settings
        const pExport = document.createElement('div');
        pExport.className = 'tool-panel';
        pExport.innerHTML = `
            <div class="tool-panel-title">Export Options</div>
            <div class="form-group">
                <label class="form-label">Format</label>
                <select id="export-format" class="form-select">
                    <option value="image/jpeg" ${exportFormat === 'image/jpeg' ? 'selected' : ''}>JPG</option>
                    <option value="image/png" ${exportFormat === 'image/png' ? 'selected' : ''}>PNG</option>
                </select>
            </div>
            <div class="form-group mt-8" id="jpeg-quality-group">
                <label class="form-label">Quality</label>
                <div class="range-group">
                    <input type="range" id="quality-slider" min="50" max="100" value="${Math.round(exportQuality * 100)}">
                    <span class="range-value" id="quality-val">${Math.round(exportQuality * 100)}%</span>
                </div>
            </div>
            <button class="btn btn-primary btn-block mt-12" id="btn-download-crop">📥 Download Crop</button>
            <button class="btn btn-secondary btn-block mt-8" id="btn-reset-cropper">Reset & Upload New</button>
        `;
        sidebar.appendChild(pExport);

        layout.appendChild(sidebar);
        viewEl.appendChild(layout);

        initCropBox();
        setupCanvasInteraction();
        redrawCropCanvas();
        updatePreview();

        ratioSelect.addEventListener('change', (e) => {
            selectedRatio = e.target.value;
            initCropBox();
            redrawCropCanvas();
            updatePreview();
        });

        const expFormat = document.getElementById('export-format');
        expFormat.addEventListener('change', (e) => {
            exportFormat = e.target.value;
            const qualityGroup = document.getElementById('jpeg-quality-group');
            if (exportFormat === 'image/png') {
                qualityGroup.classList.add('hidden');
            } else {
                qualityGroup.classList.remove('hidden');
            }
            updatePreview();
        });

        const qualSlider = document.getElementById('quality-slider');
        qualSlider.addEventListener('input', (e) => {
            exportQuality = parseInt(e.target.value) / 100;
            document.getElementById('quality-val').textContent = e.target.value + '%';
            updatePreview();
        });

        document.getElementById('btn-download-crop').addEventListener('click', downloadCrop);
        document.getElementById('btn-reset-cropper').addEventListener('click', showUploadState);
    }

    function initCropBox() {
        const imgW = originalImg.width;
        const imgH = originalImg.height;
        const ratio = aspectRatios[selectedRatio];

        if (ratio) {
            if (imgW / imgH > ratio) {
                cropH = imgH * 0.8;
                cropW = cropH * ratio;
            } else {
                cropW = imgW * 0.8;
                cropH = cropW / ratio;
            }
        } else {
            cropW = imgW * 0.8;
            cropH = imgH * 0.8;
        }

        cropX = (imgW - cropW) / 2;
        cropY = (imgH - cropH) / 2;
    }

    function redrawCropCanvas() {
        if (!originalImg) return;

        const maxDisplayWidth = Math.min(600, window.innerWidth - 40);
        displayScale = maxDisplayWidth / originalImg.width;
        if (displayScale > 1) displayScale = 1;

        cropCanvas.width = originalImg.width * displayScale;
        cropCanvas.height = originalImg.height * displayScale;
        cropCtx = cropCanvas.getContext('2d');

        cropCtx.drawImage(originalImg, 0, 0, cropCanvas.width, cropCanvas.height);

        // Draw overlay
        cropCtx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        const cx = cropX * displayScale;
        const cy = cropY * displayScale;
        const cw = cropW * displayScale;
        const ch = cropH * displayScale;

        cropCtx.fillRect(0, 0, cropCanvas.width, cy);
        cropCtx.fillRect(0, cy + ch, cropCanvas.width, cropCanvas.height - (cy + ch));
        cropCtx.fillRect(0, cy, cx, ch);
        cropCtx.fillRect(cx + cw, cy, cropCanvas.width - (cx + cw), ch);

        cropCtx.strokeStyle = 'var(--color-primary)';
        cropCtx.lineWidth = 2;
        cropCtx.strokeRect(cx, cy, cw, ch);

        // Handles
        cropCtx.fillStyle = 'var(--color-primary)';
        const handleSize = 8;
        // Corners
        cropCtx.fillRect(cx - handleSize/2, cy - handleSize/2, handleSize, handleSize);
        cropCtx.fillRect(cx + cw - handleSize/2, cy - handleSize/2, handleSize, handleSize);
        cropCtx.fillRect(cx + cw - handleSize/2, cy + ch - handleSize/2, handleSize, handleSize);
        cropCtx.fillRect(cx - handleSize/2, cy + ch - handleSize/2, handleSize, handleSize);

        if (!aspectRatios[selectedRatio]) {
            // Edges (only for free crop)
            cropCtx.fillRect(cx + cw/2 - handleSize/2, cy - handleSize/2, handleSize, handleSize);
            cropCtx.fillRect(cx + cw - handleSize/2, cy + ch/2 - handleSize/2, handleSize, handleSize);
            cropCtx.fillRect(cx + cw/2 - handleSize/2, cy + ch - handleSize/2, handleSize, handleSize);
            cropCtx.fillRect(cx - handleSize/2, cy + ch/2 - handleSize/2, handleSize, handleSize);
        }
    }

    function setupCanvasInteraction() {
        const getMousePos = (e) => {
            const rect = cropCanvas.getBoundingClientRect();
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const clientY = e.touches ? e.touches[0].clientY : e.clientY;
            return {
                x: (clientX - rect.left) * (originalImg.width / rect.width),
                y: (clientY - rect.top) * (originalImg.height / rect.height)
            };
        };

        const checkHandle = (pos) => {
            const visibleScale = cropCanvas.getBoundingClientRect().width / originalImg.width;
            const handleTolerance = 14 / visibleScale;
            const cx = cropX;
            const cy = cropY;
            const cw = cropW;
            const ch = cropH;

            // Corners
            if (Math.hypot(pos.x - cx, pos.y - cy) < handleTolerance) return 'nw';
            if (Math.hypot(pos.x - (cx + cw), pos.y - cy) < handleTolerance) return 'ne';
            if (Math.hypot(pos.x - (cx + cw), pos.y - (cy + ch)) < handleTolerance) return 'se';
            if (Math.hypot(pos.x - cx, pos.y - (cy + ch)) < handleTolerance) return 'sw';

            if (!aspectRatios[selectedRatio]) {
                // Edges
                if (Math.hypot(pos.x - (cx + cw/2), pos.y - cy) < handleTolerance) return 'n';
                if (Math.hypot(pos.x - (cx + cw), pos.y - (cy + ch/2)) < handleTolerance) return 'e';
                if (Math.hypot(pos.x - (cx + cw/2), pos.y - (cy + ch)) < handleTolerance) return 's';
                if (Math.hypot(pos.x - cx, pos.y - (cy + ch/2)) < handleTolerance) return 'w';
            }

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
                redrawCropCanvas();
                updatePreview();
            } else if (isResizing) {
                e.preventDefault();
                const dx = pos.x - dragStartX;
                const dy = pos.y - dragStartY;
                const ratio = aspectRatios[selectedRatio];

                let newW = cropW;
                let newH = cropH;
                let newX = cropX;
                let newY = cropY;

                if (ratio) {
                    // Locked aspect ratio resizing (corner handles only)
                    if (activeHandle === 'se') {
                        newW = Math.max(30, cropStartW + dx);
                        newH = newW / ratio;
                        if (newX + newW > originalImg.width) {
                            newW = originalImg.width - newX;
                            newH = newW / ratio;
                        }
                        if (newY + newH > originalImg.height) {
                            newH = originalImg.height - newY;
                            newW = newH * ratio;
                        }
                    } else if (activeHandle === 'sw') {
                        newW = Math.max(30, cropStartW - dx);
                        newH = newW / ratio;
                        newX = cropStartX + (cropStartW - newW);
                        if (newX < 0) {
                            newX = 0;
                            newW = cropStartX + cropStartW;
                            newH = newW / ratio;
                        }
                        if (newY + newH > originalImg.height) {
                            newH = originalImg.height - newY;
                            newW = newH * ratio;
                            newX = cropStartX + (cropStartW - newW);
                        }
                    } else if (activeHandle === 'ne') {
                        newW = Math.max(30, cropStartW + dx);
                        newH = newW / ratio;
                        newY = cropStartY + (cropStartH - newH);
                        if (newY < 0) {
                            newY = 0;
                            newH = cropStartY + cropStartH;
                            newW = newH * ratio;
                        }
                        if (newX + newW > originalImg.width) {
                            newW = originalImg.width - newX;
                            newH = newW / ratio;
                            newY = cropStartY + (cropStartH - newH);
                        }
                    } else if (activeHandle === 'nw') {
                        newW = Math.max(30, cropStartW - dx);
                        newH = newW / ratio;
                        newX = cropStartX + (cropStartW - newW);
                        newY = cropStartY + (cropStartH - newH);
                        if (newX < 0) {
                            newX = 0;
                            newW = cropStartX + cropStartW;
                            newH = newW / ratio;
                            newY = cropStartY + (cropStartH - newH);
                        }
                        if (newY < 0) {
                            newY = 0;
                            newH = cropStartY + cropStartH;
                            newW = newH * ratio;
                            newX = cropStartX + (cropStartW - newW);
                        }
                    }
                } else {
                    // Free-form resizing (corners + edges)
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
                    } else if (activeHandle === 'n') {
                        const targetH = cropStartH - dy;
                        if (targetH > 20 && cropStartY + dy >= 0) {
                            newH = targetH;
                            newY = cropStartY + dy;
                        }
                    } else if (activeHandle === 's') {
                        newH = Math.max(20, Math.min(originalImg.height - cropStartY, cropStartH + dy));
                    } else if (activeHandle === 'e') {
                        newW = Math.max(20, Math.min(originalImg.width - cropStartX, cropStartW + dx));
                    } else if (activeHandle === 'w') {
                        const targetW = cropStartW - dx;
                        if (targetW > 20 && cropStartX + dx >= 0) {
                            newW = targetW;
                            newX = cropStartX + dx;
                        }
                    }
                }

                cropW = newW;
                cropH = newH;
                cropX = newX;
                cropY = newY;

                redrawCropCanvas();
                updatePreview();
            } else {
                const action = checkHandle(pos);
                if (action === 'move') {
                    cropCanvas.style.cursor = 'move';
                } else if (action === 'nw' || action === 'se') {
                    cropCanvas.style.cursor = 'nwse-resize';
                } else if (action === 'ne' || action === 'sw') {
                    cropCanvas.style.cursor = 'nesw-resize';
                } else if (action === 'n' || action === 's') {
                    cropCanvas.style.cursor = 'ns-resize';
                } else if (action === 'e' || action === 'w') {
                    cropCanvas.style.cursor = 'ew-resize';
                } else {
                    cropCanvas.style.cursor = 'default';
                }
            }
        };

        const handleEnd = () => {
            isDragging = false;
            isResizing = false;
            activeHandle = null;
        };

        cropCanvas.addEventListener('mousedown', handleStart);
        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleEnd);

        cropCanvas.addEventListener('touchstart', handleStart);
        window.addEventListener('touchmove', handleMove);
        window.addEventListener('touchend', handleEnd);
    }

    async function updatePreview() {
        if (!originalImg) return;

        previewCanvas.width = Math.round(cropW);
        previewCanvas.height = Math.round(cropH);
        const ctx = previewCanvas.getContext('2d');

        ctx.drawImage(
            originalImg,
            cropX, cropY, cropW, cropH,
            0, 0, cropW, cropH
        );

        // Update output info displays
        document.getElementById('crop-dim').textContent = `${Math.round(cropW)} × ${Math.round(cropH)} px`;
        
        const blob = await CSC.canvasToBlob(previewCanvas, exportFormat, exportQuality);
        document.getElementById('crop-size').textContent = CSC.formatFileSize(blob.size);
    }

    async function downloadCrop() {
        if (!originalImg) return;
        const format = exportFormat;
        const quality = exportQuality;
        const ext = format === 'image/png' ? 'png' : 'jpg';
        const filename = `cropped_image_${Date.now()}.${ext}`;

        const blob = await CSC.canvasToBlob(previewCanvas, format, quality);
        CSC.downloadBlob(blob, filename);
    }

    CSC.registerTool('photo-cropper', {
        title: 'Photo Cropper',
        render: render
    });

})(CSC);
