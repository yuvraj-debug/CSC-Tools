/* ============================================
   CSC Tools — Core App Module
   Routing, navigation, shared utilities
   ============================================ */

const CSC = (() => {
    'use strict';

    const tools = {};
    let currentTool = null;

    // --- Navigation ---

    function showHome() {
        document.getElementById('home-screen').classList.remove('hidden');
        document.getElementById('tool-container').classList.add('hidden');
        document.getElementById('tool-container').innerHTML = '';
        currentTool = null;
        window.location.hash = '';
        document.title = 'CSC Tools — Photo Editor & Document Utilities';
    }

    function showTool(name) {
        if (!tools[name]) {
            console.warn('Tool not found:', name);
            return;
        }
        document.getElementById('home-screen').classList.add('hidden');
        const container = document.getElementById('tool-container');
        container.classList.remove('hidden');
        container.innerHTML = '';
        currentTool = name;
        window.location.hash = name;
        tools[name].render(container);
        document.title = `${tools[name].title || name} — CSC Tools`;
    }

    function registerTool(name, config) {
        tools[name] = config;
    }

    // Handle browser back/forward
    window.addEventListener('hashchange', () => {
        const hash = window.location.hash.slice(1);
        if (!hash) {
            showHome();
        } else if (tools[hash] && currentTool !== hash) {
            showTool(hash);
        }
    });

    // Initial route
    window.addEventListener('DOMContentLoaded', () => {
        const hash = window.location.hash.slice(1);
        if (hash && tools[hash]) {
            showTool(hash);
        }
    });

    // --- Shared Utilities ---

    /**
     * Load an image from a File object
     * @param {File} file
     * @returns {Promise<HTMLImageElement>}
     */
    function loadImage(file) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            const url = URL.createObjectURL(file);
            img.onload = () => {
                URL.revokeObjectURL(url);
                resolve(img);
            };
            img.onerror = () => {
                URL.revokeObjectURL(url);
                reject(new Error('Failed to load image'));
            };
            img.src = url;
        });
    }

    /**
     * Convert canvas to blob
     * @param {HTMLCanvasElement} canvas
     * @param {string} format - 'image/jpeg' or 'image/png'
     * @param {number} quality - 0 to 1
     * @returns {Promise<Blob>}
     */
    function canvasToBlob(canvas, format = 'image/png', quality = 0.92) {
        return new Promise((resolve) => {
            canvas.toBlob((blob) => resolve(blob), format, quality);
        });
    }

    /**
     * Download a blob as a file
     * @param {Blob} blob
     * @param {string} filename
     */
    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    /**
     * Format bytes to human-readable string
     * @param {number} bytes
     * @returns {string}
     */
    function formatFileSize(bytes) {
        if (bytes === 0) return '0 B';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    }

    /**
     * Create a drop zone element with drag-and-drop + click-to-upload
     * @param {Object} options
     * @param {string} options.accept - File accept attribute
     * @param {boolean} options.multiple - Allow multiple files
     * @param {string} options.icon - Emoji icon
     * @param {string} options.text - Main text
     * @param {string} options.hint - Hint text
     * @param {function} options.onFiles - Callback when files are selected
     * @returns {HTMLElement}
     */
    function createDropZone(options) {
        const zone = document.createElement('div');
        zone.className = 'drop-zone';
        zone.id = options.id || '';
        zone.innerHTML = `
            <span class="drop-zone-icon">${options.icon || '📁'}</span>
            <div class="drop-zone-text">${options.text || 'Drop files here or click to upload'}</div>
            <div class="drop-zone-hint">${options.hint || ''}</div>
            <input type="file" ${options.accept ? `accept="${options.accept}"` : ''} ${options.multiple ? 'multiple' : ''}>
        `;
        const input = zone.querySelector('input[type="file"]');

        zone.addEventListener('click', (e) => {
            if (e.target !== input) input.click();
        });

        input.addEventListener('change', () => {
            if (input.files.length > 0) {
                options.onFiles(Array.from(input.files));
                input.value = '';
            }
        });

        zone.addEventListener('dragover', (e) => {
            e.preventDefault();
            zone.classList.add('drag-over');
        });

        zone.addEventListener('dragleave', () => {
            zone.classList.remove('drag-over');
        });

        zone.addEventListener('drop', (e) => {
            e.preventDefault();
            zone.classList.remove('drag-over');
            const files = Array.from(e.dataTransfer.files);
            if (files.length > 0) {
                // Filter by accept type if specified
                if (options.accept) {
                    const acceptTypes = options.accept.split(',').map(t => t.trim().toLowerCase());
                    const filtered = files.filter(f => {
                        return acceptTypes.some(type => {
                            if (type.startsWith('.')) return f.name.toLowerCase().endsWith(type);
                            if (type.endsWith('/*')) return f.type.startsWith(type.replace('/*', '/'));
                            return f.type === type;
                        });
                    });
                    if (filtered.length > 0) options.onFiles(filtered);
                } else {
                    options.onFiles(files);
                }
            }
        });

        return zone;
    }

    /**
     * Create a tool header with back button and title
     * @param {string} title
     * @returns {HTMLElement}
     */
    function createToolHeader(title) {
        const header = document.createElement('div');
        header.className = 'tool-header';
        header.innerHTML = `
            <button class="tool-back-btn" onclick="CSC.showHome()">← Back</button>
            <h2>${title}</h2>
        `;
        return header;
    }

    /**
     * Create a file list item
     * @param {File} file
     * @param {number} index
     * @param {function} onRemove
     * @param {boolean} draggable
     * @returns {HTMLElement}
     */
    function createFileItem(file, index, onRemove, draggable = false) {
        const item = document.createElement('li');
        item.className = 'file-item' + (draggable ? ' drag-item' : '');
        if (draggable) {
            item.draggable = true;
            item.dataset.index = index;
        }
        item.innerHTML = `
            ${draggable ? '<span style="cursor:grab;color:var(--color-text-secondary)">☰</span>' : ''}
            <span class="file-item-name" title="${file.name}">${file.name}</span>
            <span class="file-item-size">${formatFileSize(file.size)}</span>
            <button class="file-item-remove" title="Remove">×</button>
        `;
        item.querySelector('.file-item-remove').addEventListener('click', () => onRemove(index));
        return item;
    }

    /**
     * Setup drag-to-reorder on a file list
     * @param {HTMLElement} listEl - The ul/ol element
     * @param {function} onReorder - Callback with (fromIndex, toIndex)
     */
    function setupDragReorder(listEl, onReorder) {
        let dragSrcIndex = null;

        listEl.addEventListener('dragstart', (e) => {
            const item = e.target.closest('.drag-item');
            if (!item) return;
            dragSrcIndex = parseInt(item.dataset.index);
            item.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
        });

        listEl.addEventListener('dragover', (e) => {
            e.preventDefault();
            const item = e.target.closest('.drag-item');
            if (!item) return;
            // Remove previous highlights
            listEl.querySelectorAll('.drag-over-item').forEach(el => el.classList.remove('drag-over-item'));
            item.classList.add('drag-over-item');
        });

        listEl.addEventListener('dragleave', (e) => {
            const item = e.target.closest('.drag-item');
            if (item) item.classList.remove('drag-over-item');
        });

        listEl.addEventListener('drop', (e) => {
            e.preventDefault();
            listEl.querySelectorAll('.drag-over-item').forEach(el => el.classList.remove('drag-over-item'));
            listEl.querySelectorAll('.dragging').forEach(el => el.classList.remove('dragging'));
            const item = e.target.closest('.drag-item');
            if (!item || dragSrcIndex === null) return;
            const dropIndex = parseInt(item.dataset.index);
            if (dragSrcIndex !== dropIndex) {
                onReorder(dragSrcIndex, dropIndex);
            }
            dragSrcIndex = null;
        });

        listEl.addEventListener('dragend', () => {
            listEl.querySelectorAll('.dragging').forEach(el => el.classList.remove('dragging'));
            listEl.querySelectorAll('.drag-over-item').forEach(el => el.classList.remove('drag-over-item'));
            dragSrcIndex = null;
        });
    }

    /**
     * Compress image to target size using binary search on quality
     * @param {HTMLCanvasElement} canvas
     * @param {number} targetKB
     * @param {string} format
     * @returns {Promise<{blob: Blob, quality: number}>}
     */
    async function compressToTargetSize(canvas, targetKB, format = 'image/jpeg') {
        const targetBytes = targetKB * 1024;
        let lo = 0.01, hi = 1.0, bestBlob = null, bestQuality = 0.5;
        
        for (let i = 0; i < 15; i++) {
            const mid = (lo + hi) / 2;
            const blob = await canvasToBlob(canvas, format, mid);
            if (blob.size <= targetBytes) {
                bestBlob = blob;
                bestQuality = mid;
                lo = mid;
            } else {
                hi = mid;
            }
        }

        if (!bestBlob) {
            bestBlob = await canvasToBlob(canvas, format, 0.01);
            bestQuality = 0.01;
        }

        return { blob: bestBlob, quality: bestQuality };
    }

    // Public API
    return {
        showHome,
        showTool,
        registerTool,
        loadImage,
        canvasToBlob,
        downloadBlob,
        formatFileSize,
        createDropZone,
        createToolHeader,
        createFileItem,
        setupDragReorder,
        compressToTargetSize
    };
})();
