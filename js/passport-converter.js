((CSC) => {
    'use strict';

    let originalImg = null;
    let mainCanvas = null;
    let mainCtx = null;
    let previewCanvas = null;

    let cropX = 0;
    let cropY = 0;
    let cropW = 0;
    let cropH = 0;

    let isDragging = false;
    let dragStartX = 0, dragStartY = 0;
    let cropStartX = 0, cropStartY = 0;
    let displayScale = 1;

    let selectedPreset = 'passport';
    let addBorder = false;
    let borderWidth = 10; // pixels
    let targetKB = null;

    const presets = {
        'passport': { name: 'Standard Passport (3.5 × 4.5 cm)', width: 413, height: 531, ratio: 3.5 / 4.5 },
        'stamp': { name: 'Stamp Size (2.0 × 2.5 cm)', width: 236, height: 295, ratio: 2.0 / 2.5 },
        'cuet': { name: 'CUET Photo (200 × 230 px)', width: 200, height: 230, ratio: 200 / 230 },
        'neet': { name: 'NEET Photo (200 × 230 px)', width: 200, height: 230, ratio: 200 / 230 },
        'htet': { name: 'HTET Photo (3.5 × 4.5 cm)', width: 413, height: 531, ratio: 3.5 / 4.5 },
        'custom': { name: 'Custom Size', width: 400, height: 500, ratio: null }
    };

    function render(container) {
        container.appendChild(CSC.createToolHeader('Passport Photo Converter'));

        const viewEl = document.createElement('div');
        viewEl.id = 'passport-converter-view';
        container.appendChild(viewEl);

        showUploadState();
    }

    function showUploadState() {
        const viewEl = document.getElementById('passport-converter-view');
        viewEl.innerHTML = '';

        const dropZone = CSC.createDropZone({
            accept: 'image/*',
            multiple: false,
            icon: '📷',
            text: 'Upload photo to convert',
            hint: 'Converts photo to exact passport/stamp/exam dimensions',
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
        const viewEl = document.getElementById('passport-converter-view');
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
            <div class="preview-label">Adjust Photo Positioning</div>
            <p class="preview-help">Drag inside the frame to choose the exact photo area.</p>
        `;
        const canvasContainer = document.createElement('div');
        canvasContainer.className = 'canvas-container';
        
        mainCanvas = document.createElement('canvas');
        canvasContainer.appendChild(mainCanvas);
        cropBox.appendChild(canvasContainer);
        canvasesFlex.appendChild(cropBox);

        // Preview Panel
        const previewBox = document.createElement('div');
        previewBox.className = 'preview-area';
        previewBox.innerHTML = `
            <div class="preview-label">Passport Photo Output Preview</div>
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

        // Sidebar Controls
        const sidebar = document.createElement('div');
        sidebar.className = 'tool-sidebar';

        // Panel: Target Preset Size
        const pPreset = document.createElement('div');
        pPreset.className = 'tool-panel';
        pPreset.innerHTML = '<div class="tool-panel-title">1. Target Size</div>';
        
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

        const customDimRow = document.createElement('div');
        customDimRow.className = 'form-row mt-8' + (selectedPreset === 'custom' ? '' : ' hidden');
        customDimRow.innerHTML = `
            <div class="form-group">
                <label class="form-label">Width (px)</label>
                <input type="number" id="custom-w" class="form-input form-input-sm" value="400">
            </div>
            <div class="form-group">
                <label class="form-label">Height (px)</label>
                <input type="number" id="custom-h" class="form-input form-input-sm" value="500">
            </div>
        `;
        pPreset.appendChild(customDimRow);
        sidebar.appendChild(pPreset);

        // Panel: Frame Border Settings
        const pBorder = document.createElement('div');
        pBorder.className = 'tool-panel';
        pBorder.innerHTML = `
            <div class="tool-panel-title">2. White Frame Border</div>
            <div class="form-group" style="display:flex;align-items:center;gap:8px">
                <input type="checkbox" id="border-checkbox" ${addBorder ? 'checked' : ''} style="width:18px;height:18px">
                <label for="border-checkbox" class="form-label" style="margin-bottom:0;cursor:pointer">Add White Outer Border</label>
            </div>
            <div class="form-group mt-8 ${addBorder ? '' : 'hidden'}" id="border-width-group">
                <label class="form-label">Border Width (px)</label>
                <input type="number" id="border-width-input" class="form-input form-input-sm" value="${borderWidth}" min="2" max="50">
            </div>
        `;
        sidebar.appendChild(pBorder);

        // Panel: Target File Size
        const pSize = document.createElement('div');
        pSize.className = 'tool-panel';
        pSize.innerHTML = `
            <div class="tool-panel-title">3. Compress Size Limit (Optional)</div>
            <div class="form-group">
                <label class="form-label">Target Max File Size (KB)</label>
                <input type="number" id="target-kb-input" class="form-input" placeholder="e.g. 50 (leave empty for max quality)">
            </div>
        `;
        sidebar.appendChild(pSize);

        // Panel: Action info
        const pAction = document.createElement('div');
        pAction.className = 'tool-panel';
        pAction.innerHTML = `
            <div class="tool-panel-title">4. Save Output</div>
            <div class="info-bar mb-12">
                <div class="info-item"><strong>Dimensions:</strong> <span id="out-dim">- px</span></div>
                <div class="info-item"><strong>File Size:</strong> <span id="out-size-badge" class="badge badge-success">- KB</span></div>
            </div>
            <button class="btn btn-primary btn-block" id="btn-download-passport">📥 Download Passport Photo</button>
            <button class="btn btn-secondary btn-block mt-8" id="btn-reset-passport">Reset & Upload New</button>
        `;
        sidebar.appendChild(pAction);

        layout.appendChild(sidebar);
        viewEl.appendChild(layout);

        initCropBox();
        setupCanvasInteraction();
        redrawMainCanvas();
        updatePreview();

        // Event binding
        presetSelect.addEventListener('change', (e) => {
            selectedPreset = e.target.value;
            if (selectedPreset === 'custom') {
                customDimRow.classList.remove('hidden');
            } else {
                customDimRow.classList.add('hidden');
            }
            initCropBox();
            redrawMainCanvas();
            updatePreview();
        });

        const customW = document.getElementById('custom-w');
        const customH = document.getElementById('custom-h');
        const updateCustom = () => {
            if (selectedPreset === 'custom') {
                presets.custom.width = parseInt(customW.value) || 400;
                presets.custom.height = parseInt(customH.value) || 500;
                initCropBox();
                redrawMainCanvas();
                updatePreview();
            }
        };
        customW.addEventListener('input', updateCustom);
        customH.addEventListener('input', updateCustom);

        const borderCheckbox = document.getElementById('border-checkbox');
        const borderWidthGroup = document.getElementById('border-width-group');
        borderCheckbox.addEventListener('change', (e) => {
            addBorder = e.target.checked;
            if (addBorder) {
                borderWidthGroup.classList.remove('hidden');
            } else {
                borderWidthGroup.classList.add('hidden');
            }
            updatePreview();
        });

        document.getElementById('border-width-input').addEventListener('input', (e) => {
            borderWidth = parseInt(e.target.value) || 10;
            updatePreview();
        });

        document.getElementById('target-kb-input').addEventListener('input', (e) => {
            const val = parseInt(e.target.value);
            targetKB = val > 0 ? val : null;
            updatePreview();
        });

        document.getElementById('btn-download-passport').addEventListener('click', downloadPassport);
        document.getElementById('btn-reset-passport').addEventListener('click', showUploadState);
    }

    function initCropBox() {
        const imgW = originalImg.width;
        const imgH = originalImg.height;
        let aspect = getTargetAspectRatio();
        if (!aspect) aspect = imgW / imgH;

        // Auto crop: size is determined by target ratio centered
        if (imgW / imgH > aspect) {
            cropH = imgH;
            cropW = cropH * aspect;
        } else {
            cropW = imgW;
            cropH = cropW / aspect;
        }

        cropX = (imgW - cropW) / 2;
        cropY = (imgH - cropH) / 2;
    }

    function getTargetAspectRatio() {
        const preset = presets[selectedPreset];
        if (preset.ratio) return preset.ratio;
        const customW = parseInt(document.getElementById('custom-w')?.value) || 400;
        const customH = parseInt(document.getElementById('custom-h')?.value) || 500;
        return customW / customH;
    }

    function getTargetDimensions() {
        const preset = presets[selectedPreset];
        if (selectedPreset !== 'custom') {
            return { width: preset.width, height: preset.height };
        }
        const customW = parseInt(document.getElementById('custom-w')?.value) || 400;
        const customH = parseInt(document.getElementById('custom-h')?.value) || 500;
        return { width: customW, height: customH };
    }

    function redrawMainCanvas() {
        if (!originalImg) return;

        const maxDisplayWidth = Math.min(500, window.innerWidth - 40);
        displayScale = maxDisplayWidth / originalImg.width;
        if (displayScale > 1) displayScale = 1;

        mainCanvas.width = originalImg.width * displayScale;
        mainCanvas.height = originalImg.height * displayScale;
        mainCtx = mainCanvas.getContext('2d');

        mainCtx.drawImage(originalImg, 0, 0, mainCanvas.width, mainCanvas.height);

        // draw overlay matching the crop box
        mainCtx.fillStyle = 'rgba(0,0,0,0.5)';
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
    }

    function setupCanvasInteraction() {
        const getMousePos = (e) => {
            const rect = mainCanvas.getBoundingClientRect();
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const clientY = e.touches ? e.touches[0].clientY : e.clientY;
            return {
                x: (clientX - rect.left) * (originalImg.width / rect.width),
                y: (clientY - rect.top) * (originalImg.height / rect.height)
            };
        };

        const insideCrop = (pos) => {
            return pos.x > cropX && pos.x < cropX + cropW && pos.y > cropY && pos.y < cropY + cropH;
        };

        const handleStart = (e) => {
            if (!originalImg) return;
            const pos = getMousePos(e);
            if (insideCrop(pos)) {
                e.preventDefault();
                isDragging = true;
                dragStartX = pos.x;
                dragStartY = pos.y;
                cropStartX = cropX;
                cropStartY = cropY;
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
            } else {
                mainCanvas.style.cursor = insideCrop(pos) ? 'move' : 'default';
            }
        };

        const handleEnd = () => {
            isDragging = false;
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

        const target = getTargetDimensions();
        previewCanvas.width = target.width;
        previewCanvas.height = target.height;
        const ctx = previewCanvas.getContext('2d');

        // Draw crop area scaled to target size
        if (addBorder) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, target.width, target.height);
            ctx.drawImage(
                originalImg,
                cropX, cropY, cropW, cropH,
                borderWidth, borderWidth, target.width - borderWidth*2, target.height - borderWidth*2
            );
        } else {
            ctx.drawImage(
                originalImg,
                cropX, cropY, cropW, cropH,
                0, 0, target.width, target.height
            );
        }

        document.getElementById('out-dim').textContent = `${target.width} × ${target.height} px`;

        // Check file size
        let blob;
        if (targetKB) {
            const res = await CSC.compressToTargetSize(previewCanvas, targetKB, 'image/jpeg');
            blob = res.blob;
        } else {
            blob = await CSC.canvasToBlob(previewCanvas, 'image/jpeg', 0.9);
        }

        document.getElementById('out-size-badge').textContent = CSC.formatFileSize(blob.size);
    }

    async function downloadPassport() {
        if (!originalImg) return;

        let blob;
        if (targetKB) {
            const res = await CSC.compressToTargetSize(previewCanvas, targetKB, 'image/jpeg');
            blob = res.blob;
        } else {
            blob = await CSC.canvasToBlob(previewCanvas, 'image/jpeg', 0.9);
        }

        CSC.downloadBlob(blob, `passport_${Date.now()}.jpg`);
    }

    CSC.registerTool('passport-converter', {
        title: 'Passport Photo',
        render: render
    });

})(CSC);
