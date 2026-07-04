((CSC) => {
    'use strict';

    let currentFile = null;
    let originalImg = null;
    let cropCanvas = null;
    let cropCtx = null;
    let previewCanvas = null;
    let previewCtx = null;

    // Crop box coordinates (relative to original image size)
    let cropX = 0;
    let cropY = 0;
    let cropW = 0;
    let cropH = 0;

    // Dragging state
    let isDragging = false;
    let isResizing = false;
    let activeHandle = null; // 'nw', 'ne', 'se', 'sw'
    let dragStartX = 0;
    let dragStartY = 0;
    let cropStartX = 0;
    let cropStartY = 0;
    let cropStartW = 0;
    let cropStartH = 0;

    // Display scale factor (original image size to crop canvas display size)
    let displayScale = 1;

    // Presets
    const presets = {
        'passport': { name: 'Passport (3.5 × 4.5 cm)', width: 413, height: 531, ratio: 3.5 / 4.5 },
        'cuet': { name: 'CUET (200 × 230 px)', width: 200, height: 230, ratio: 200 / 230 },
        'neet': { name: 'NEET (200 × 230 px)', width: 200, height: 230, ratio: 200 / 230 },
        'htet': { name: 'HTET Photo (3.5 × 4.5 cm)', width: 413, height: 531, ratio: 3.5 / 4.5 },
        'stamp': { name: 'Stamp Size (2 × 2.5 cm)', width: 236, height: 295, ratio: 2.0 / 2.5 }
    };

    let selectedPreset = 'passport';
    let textName = '';
    let textDateType = 'DOB';
    let textDate = '';
    let fontSize = 20;
    let exportFormat = 'image/jpeg';
    let exportQuality = 0.9;

    function render(container) {
        // Reset and clear all state on entering
        currentFile = null;
        originalImg = null;
        cropCanvas = null;
        cropCtx = null;
        previewCanvas = null;
        previewCtx = null;
        cropX = 0; cropY = 0; cropW = 0; cropH = 0;
        selectedPreset = 'passport';
        textName = '';
        textDateType = 'DOB';
        textDate = '';
        fontSize = 20;
        exportFormat = 'image/jpeg';
        exportQuality = 0.9;

        container.appendChild(CSC.createToolHeader('Photo Card Editor'));

        const viewEl = document.createElement('div');
        viewEl.id = 'photo-editor-view';
        container.appendChild(viewEl);

        showUploadState();
    }

    function showUploadState() {
        const viewEl = document.getElementById('photo-editor-view');
        viewEl.innerHTML = '';

        const dropZone = CSC.createDropZone({
            accept: 'image/*',
            multiple: false,
            icon: '📸',
            text: 'Drag & drop a photo here, or click to upload',
            hint: 'Supports JPG, PNG, WEBP (processes completely in browser)',
            onFiles: (files) => {
                if (files.length > 0) {
                    handleFileSelect(files[0]);
                }
            }
        });
        viewEl.appendChild(dropZone);
    }

    async function handleFileSelect(file) {
        currentFile = file;
        try {
            originalImg = await CSC.loadImage(file);
            showEditorState();
        } catch (err) {
            alert('Error loading image. Please try another file.');
            showUploadState();
        }
    }

    function showEditorState() {
        const viewEl = document.getElementById('photo-editor-view');
        viewEl.innerHTML = '';

        const layout = document.createElement('div');
        layout.className = 'tool-layout';

        // Main Panel (Canvases)
        const mainPanel = document.createElement('div');
        mainPanel.className = 'tool-main';

        const canvasesFlex = document.createElement('div');
        canvasesFlex.className = 'editor-preview-grid';

        // Crop Panel
        const cropBox = document.createElement('div');
        cropBox.className = 'preview-area';
        cropBox.innerHTML = `
            <div class="preview-label">Step 1: Crop your Photo</div>
            <p class="preview-help">Drag the frame to move it. Drag a corner to resize it.</p>
        `;
        const cropCanvasContainer = document.createElement('div');
        cropCanvasContainer.className = 'canvas-container';
        cropCanvasContainer.style.position = 'relative';
        
        cropCanvas = document.createElement('canvas');
        cropCanvasContainer.appendChild(cropCanvas);
        cropBox.appendChild(cropCanvasContainer);
        canvasesFlex.appendChild(cropBox);

        // Preview Panel
        const previewBox = document.createElement('div');
        previewBox.className = 'preview-area';
        previewBox.innerHTML = `
            <div class="preview-label">Live Output Card Preview</div>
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

        // Sidebar (Controls)
        const sidebar = document.createElement('div');
        sidebar.className = 'tool-sidebar';

        // Panel: Preset Size
        const pSize = document.createElement('div');
        pSize.className = 'tool-panel';
        pSize.innerHTML = '<div class="tool-panel-title">1. Form Preset / Dimensions</div>';
        
        const presetSelect = document.createElement('select');
        presetSelect.className = 'form-select';
        Object.keys(presets).forEach(key => {
            const opt = document.createElement('option');
            opt.value = key;
            opt.textContent = presets[key].name;
            if (key === selectedPreset) opt.selected = true;
            presetSelect.appendChild(opt);
        });
        pSize.appendChild(presetSelect);
        sidebar.appendChild(pSize);

        // Panel: Card Text Options
        const pText = document.createElement('div');
        pText.className = 'tool-panel';
        pText.innerHTML = `
            <div class="tool-panel-title">2. Add Name & Date</div>
            <div class="form-group">
                <label class="form-label">Candidate Name (Bold)</label>
                <input type="text" id="card-name" class="form-input" placeholder="e.g., RAM KUMAR" value="${textName}">
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label class="form-label">Label</label>
                    <select id="card-date-type" class="form-select">
                        <option value="DOB" ${textDateType === 'DOB' ? 'selected' : ''}>DOB (Birth)</option>
                        <option value="DOP" ${textDateType === 'DOP' ? 'selected' : ''}>DOP (Photo)</option>
                        <option value="DOM" ${textDateType === 'DOM' ? 'selected' : ''}>DOM (Taken)</option>
                        <option value="NONE" ${textDateType === 'NONE' ? 'selected' : ''}>No Label</option>
                    </select>
                </div>
                <div class="form-group">
                    <label class="form-label">Date (e.g., DD/MM/YYYY)</label>
                    <input type="text" id="card-date" class="form-input" placeholder="DD/MM/YYYY" value="${textDate}">
                </div>
            </div>
            <div class="form-group mt-12">
                <label class="form-label">Font Size</label>
                <div class="range-group">
                    <input type="range" id="font-size-slider" min="12" max="48" value="${fontSize}">
                    <span class="range-value" id="font-size-val">${fontSize}px</span>
                </div>
            </div>
        `;
        sidebar.appendChild(pText);

        // Panel: Export Settings
        const pExport = document.createElement('div');
        pExport.className = 'tool-panel';
        pExport.innerHTML = `
            <div class="tool-panel-title">3. Export Image</div>
            <div class="form-row">
                <div class="form-group">
                    <label class="form-label">Format</label>
                    <select id="export-format" class="form-select">
                        <option value="image/jpeg" ${exportFormat === 'image/jpeg' ? 'selected' : ''}>JPG (For Forms)</option>
                        <option value="image/png" ${exportFormat === 'image/png' ? 'selected' : ''}>PNG</option>
                    </select>
                </div>
            </div>
            <div class="form-group mt-8" id="jpeg-quality-group">
                <label class="form-label">JPG Quality</label>
                <div class="range-group">
                    <input type="range" id="quality-slider" min="50" max="100" value="${Math.round(exportQuality * 100)}">
                    <span class="range-value" id="quality-val">${Math.round(exportQuality * 100)}%</span>
                </div>
            </div>
            <button class="btn btn-primary btn-block mt-12" id="btn-download-card">📥 Download Photo Card</button>
            <button class="btn btn-secondary btn-block mt-8" id="btn-reset-editor">Reset & Upload New</button>
        `;
        sidebar.appendChild(pExport);

        layout.appendChild(sidebar);
        viewEl.appendChild(layout);

        // Canvas Setup & Initial Crop Box setup
        initCropBox();
        setupCanvasInteraction();
        redrawCropCanvas();
        updatePreview();

        // Control events
        presetSelect.addEventListener('change', (e) => {
            selectedPreset = e.target.value;
            initCropBox();
            redrawCropCanvas();
            updatePreview();
        });

        document.getElementById('card-name').addEventListener('input', (e) => {
            textName = e.target.value.toUpperCase();
            updatePreview();
        });

        document.getElementById('card-date-type').addEventListener('change', (e) => {
            textDateType = e.target.value;
            updatePreview();
        });

        document.getElementById('card-date').addEventListener('input', (e) => {
            textDate = e.target.value;
            updatePreview();
        });

        const fontSlider = document.getElementById('font-size-slider');
        fontSlider.addEventListener('input', (e) => {
            fontSize = parseInt(e.target.value);
            document.getElementById('font-size-val').textContent = fontSize + 'px';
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
        });

        const qualSlider = document.getElementById('quality-slider');
        qualSlider.addEventListener('input', (e) => {
            exportQuality = parseInt(e.target.value) / 100;
            document.getElementById('quality-val').textContent = e.target.value + '%';
        });

        document.getElementById('btn-download-card').addEventListener('click', downloadCard);
        document.getElementById('btn-reset-editor').addEventListener('click', showUploadState);
    }

    function initCropBox() {
        const imgW = originalImg.width;
        const imgH = originalImg.height;

        let aspect = getTargetAspectRatio();
        if (!aspect) {
            aspect = imgW / imgH;
        }

        // Initialize crop box to centered 80% of image width/height matching the aspect ratio
        if (imgW / imgH > aspect) {
            // Image is wider than target aspect ratio
            cropH = imgH * 0.8;
            cropW = cropH * aspect;
        } else {
            // Image is taller than target aspect ratio
            cropW = imgW * 0.8;
            cropH = cropW / aspect;
        }

        cropX = (imgW - cropW) / 2;
        cropY = (imgH - cropH) / 2;
    }

    function getTargetAspectRatio() {
        const preset = presets[selectedPreset];
        return preset.ratio || 1.0;
    }

    function getTargetDimensions() {
        const preset = presets[selectedPreset];
        return { width: preset.width, height: preset.height };
    }

    function redrawCropCanvas() {
        if (!originalImg) return;

        // Scale crop canvas to fit viewport max width 500px
        const maxDisplayWidth = Math.min(500, window.innerWidth - 40);
        displayScale = maxDisplayWidth / originalImg.width;
        if (displayScale > 1) displayScale = 1;

        cropCanvas.width = originalImg.width * displayScale;
        cropCanvas.height = originalImg.height * displayScale;
        cropCtx = cropCanvas.getContext('2d');

        // Draw original image
        cropCtx.drawImage(originalImg, 0, 0, cropCanvas.width, cropCanvas.height);

        // Draw semi-transparent mask
        cropCtx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        
        const cx = cropX * displayScale;
        const cy = cropY * displayScale;
        const cw = cropW * displayScale;
        const ch = cropH * displayScale;

        // Top mask
        cropCtx.fillRect(0, 0, cropCanvas.width, cy);
        // Bottom mask
        cropCtx.fillRect(0, cy + ch, cropCanvas.width, cropCanvas.height - (cy + ch));
        // Left mask
        cropCtx.fillRect(0, cy, cx, ch);
        // Right mask
        cropCtx.fillRect(cx + cw, cy, cropCanvas.width - (cx + cw), ch);

        // Draw crop border
        cropCtx.strokeStyle = 'var(--color-primary)';
        cropCtx.lineWidth = 2;
        cropCtx.strokeRect(cx, cy, cw, ch);

        // Draw handles at corners
        cropCtx.fillStyle = 'var(--color-primary)';
        const handleSize = 8;
        cropCtx.fillRect(cx - handleSize/2, cy - handleSize/2, handleSize, handleSize);
        cropCtx.fillRect(cx + cw - handleSize/2, cy - handleSize/2, handleSize, handleSize);
        cropCtx.fillRect(cx + cw - handleSize/2, cy + ch - handleSize/2, handleSize, handleSize);
        cropCtx.fillRect(cx - handleSize/2, cy + ch - handleSize/2, handleSize, handleSize);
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

            if (Math.hypot(pos.x - cx, pos.y - cy) < handleTolerance) return 'nw';
            if (Math.hypot(pos.x - (cx + cw), pos.y - cy) < handleTolerance) return 'ne';
            if (Math.hypot(pos.x - (cx + cw), pos.y - (cy + ch)) < handleTolerance) return 'se';
            if (Math.hypot(pos.x - cx, pos.y - (cy + ch)) < handleTolerance) return 'sw';
            
            // Inside crop region?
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
                const aspect = getTargetAspectRatio();
                
                let newW = cropStartW;
                let newH = cropStartH;
                let newX = cropStartX;
                let newY = cropStartY;

                // Adjust width and height based on which corner is dragged. Maintain aspect ratio.
                if (activeHandle === 'se') {
                    newW = Math.max(30, cropStartW + dx);
                    newH = newW / aspect;
                    // Check bounds
                    if (newX + newW > originalImg.width) {
                        newW = originalImg.width - newX;
                        newH = newW / aspect;
                    }
                    if (newY + newH > originalImg.height) {
                        newH = originalImg.height - newY;
                        newW = newH * aspect;
                    }
                } else if (activeHandle === 'sw') {
                    newW = Math.max(30, cropStartW - dx);
                    newH = newW / aspect;
                    newX = cropStartX + (cropStartW - newW);
                    if (newX < 0) {
                        newX = 0;
                        newW = cropStartX + cropStartW;
                        newH = newW / aspect;
                    }
                    if (newY + newH > originalImg.height) {
                        newH = originalImg.height - newY;
                        newW = newH * aspect;
                        newX = cropStartX + (cropStartW - newW);
                    }
                } else if (activeHandle === 'ne') {
                    newW = Math.max(30, cropStartW + dx);
                    newH = newW / aspect;
                    newY = cropStartY + (cropStartH - newH);
                    if (newY < 0) {
                        newY = 0;
                        newH = cropStartY + cropStartH;
                        newW = newH * aspect;
                    }
                    if (newX + newW > originalImg.width) {
                        newW = originalImg.width - newX;
                        newH = newW / aspect;
                        newY = cropStartY + (cropStartH - newH);
                    }
                } else if (activeHandle === 'nw') {
                    newW = Math.max(30, cropStartW - dx);
                    newH = newW / aspect;
                    newX = cropStartX + (cropStartW - newW);
                    newY = cropStartY + (cropStartH - newH);
                    if (newX < 0) {
                        newX = 0;
                        newW = cropStartX + cropStartW;
                        newH = newW / aspect;
                        newY = cropStartY + (cropStartH - newH);
                    }
                    if (newY < 0) {
                        newY = 0;
                        newH = cropStartY + cropStartH;
                        newW = newH * aspect;
                        newX = cropStartX + (cropStartW - newW);
                    }
                }

                cropW = newW;
                cropH = newH;
                cropX = newX;
                cropY = newY;

                redrawCropCanvas();
                updatePreview();
            } else {
                // Change cursor based on hover position
                const action = checkHandle(pos);
                if (action === 'move') {
                    cropCanvas.style.cursor = 'move';
                } else if (action === 'nw' || action === 'se') {
                    cropCanvas.style.cursor = 'nwse-resize';
                } else if (action === 'ne' || action === 'sw') {
                    cropCanvas.style.cursor = 'nesw-resize';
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

    function updatePreview() {
        if (!originalImg) return;

        const target = getTargetDimensions();
        previewCanvas.width = target.width;
        previewCanvas.height = target.height;
        previewCtx = previewCanvas.getContext('2d');

        // Draw clean white background
        previewCtx.fillStyle = '#FFFFFF';
        previewCtx.fillRect(0, 0, target.width, target.height);

        // Determine layout heights
        // If we have text, reserve bottom portion.
        const hasText = textName || (textDateType !== 'NONE' && textDate);
        const textSectionHeight = hasText ? (fontSize * 2 + 30) : 0;
        const photoSectionHeight = target.height - textSectionHeight;

        // Draw photo centered in the upper section
        const photoAreaW = target.width;
        const photoAreaH = photoSectionHeight;

        // Calculate aspect ratio scale to fit cropped photo inside photoArea
        const cropAspect = cropW / cropH;
        let drawW = photoAreaW;
        let drawH = photoAreaH;
        let drawX = 0;
        let drawY = 0;

        if (photoAreaW / photoAreaH > cropAspect) {
            drawW = photoAreaH * cropAspect;
            drawX = (photoAreaW - drawW) / 2;
        } else {
            drawH = photoAreaW / cropAspect;
            drawY = (photoAreaH - drawH) / 2;
        }

        // Draw cropped photo segment
        previewCtx.drawImage(
            originalImg,
            cropX, cropY, cropW, cropH,
            drawX, drawY, drawW, drawH
        );

        // Render card text if present
        if (hasText) {
            // Draw divider or background for text if desired, but request says "clean white canvas"
            // Render candidate name
            previewCtx.fillStyle = '#000000';
            previewCtx.textAlign = 'center';
            previewCtx.textBaseline = 'top';

            let currentY = photoAreaH + 10;

            if (textName) {
                previewCtx.font = `bold ${fontSize}px 'Inter', Arial, sans-serif`;
                // Text wrapping if too long
                const maxTextWidth = target.width - 16;
                const nameWords = textName.split(' ');
                let line = '';
                let lines = [];

                for (let n = 0; n < nameWords.length; n++) {
                    let testLine = line + nameWords[n] + ' ';
                    let metrics = previewCtx.measureText(testLine);
                    if (metrics.width > maxTextWidth && n > 0) {
                        lines.push(line.trim());
                        line = nameWords[n] + ' ';
                    } else {
                        line = testLine;
                    }
                }
                lines.push(line.trim());

                lines.forEach(nameLine => {
                    previewCtx.fillText(nameLine, target.width / 2, currentY);
                    currentY += fontSize + 4;
                });
            }

            if (textDateType !== 'NONE' && textDate) {
                previewCtx.font = `bold ${fontSize - 2}px 'Inter', Arial, sans-serif`;
                const fullDateText = `${textDateType}: ${textDate}`;
                previewCtx.fillText(fullDateText, target.width / 2, currentY);
            }
        }
    }

    async function downloadCard() {
        if (!originalImg) return;

        const format = exportFormat;
        const quality = exportQuality;
        const ext = format === 'image/png' ? 'png' : 'jpg';
        const namePart = textName ? textName.replace(/\s+/g, '_') : 'photo';
        const datePart = textDate ? '_' + textDate.replace(/[\/\-]/g, '') : '';
        const filename = `${namePart}${datePart}.${ext}`;

        const blob = await CSC.canvasToBlob(previewCanvas, format, quality);
        CSC.downloadBlob(blob, filename);
    }

    CSC.registerTool('photo-editor', {
        title: 'Photo Card Editor',
        render: render
    });

})(CSC);
