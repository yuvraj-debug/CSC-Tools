((CSC) => {
    'use strict';

    let filesList = [];
    let targetKB = 50;
    let compressedResults = []; // stores { originalName, originalSize, compressedBlob, url }

    function render(container) {
        // Auto clear files and results when entering this tool
        filesList = [];
        compressedResults = [];

        container.appendChild(CSC.createToolHeader('Image Compressor'));

        const viewEl = document.createElement('div');
        viewEl.id = 'image-compressor-view';
        container.appendChild(viewEl);

        showEditorState();
    }

    function showEditorState() {
        const viewEl = document.getElementById('image-compressor-view');
        viewEl.innerHTML = '';

        const dropZone = CSC.createDropZone({
            accept: 'image/*',
            multiple: true,
            icon: '📦',
            text: 'Drop images here or click to upload',
            hint: 'Upload multiple files to compress in batch',
            onFiles: (files) => {
                filesList = filesList.concat(files);
                renderFilesList();
            }
        });
        viewEl.appendChild(dropZone);

        // Control Panel
        const panel = document.createElement('div');
        panel.className = 'tool-panel mt-16';
        panel.innerHTML = `
            <div class="tool-panel-title">Compression Options</div>
            <div class="form-group">
                <label class="form-label">Target File Size (KB)</label>
                <div class="form-row">
                    <input type="number" id="compress-target-kb" class="form-input" value="${targetKB}" min="5">
                    <button class="btn btn-secondary btn-sm preset-kb-btn" data-kb="20">20 KB</button>
                    <button class="btn btn-secondary btn-sm preset-kb-btn" data-kb="50">50 KB</button>
                    <button class="btn btn-secondary btn-sm preset-kb-btn" data-kb="100">100 KB</button>
                    <button class="btn btn-secondary btn-sm preset-kb-btn" data-kb="200">200 KB</button>
                </div>
            </div>
            <div class="actions-bar">
                <button class="btn btn-primary" id="btn-run-compress" disabled>⚡ Compress All Images</button>
                <button class="btn btn-secondary" id="btn-clear-compress">Clear All</button>
            </div>
        `;
        viewEl.appendChild(panel);

        // Files/Results List Container
        const listContainer = document.createElement('div');
        listContainer.className = 'mt-16';
        listContainer.id = 'compressor-list-container';
        viewEl.appendChild(listContainer);

        // Bind events
        document.getElementById('compress-target-kb').addEventListener('input', (e) => {
            targetKB = parseInt(e.target.value) || 50;
        });

        document.querySelectorAll('.preset-kb-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                targetKB = parseInt(e.target.dataset.kb);
                document.getElementById('compress-target-kb').value = targetKB;
            });
        });

        document.getElementById('btn-run-compress').addEventListener('click', runBatchCompression);
        document.getElementById('btn-clear-compress').addEventListener('click', () => {
            filesList = [];
            compressedResults = [];
            renderFilesList();
        });
    }

    function renderFilesList() {
        const container = document.getElementById('compressor-list-container');
        if (!container) return;

        container.innerHTML = '';

        if (filesList.length === 0) {
            document.getElementById('btn-run-compress').disabled = true;
            return;
        }

        document.getElementById('btn-run-compress').disabled = false;

        const heading = document.createElement('h3');
        heading.className = 'form-label mb-8';
        heading.textContent = `Uploaded Files (${filesList.length})`;
        container.appendChild(heading);

        const ul = document.createElement('ul');
        ul.className = 'file-list';
        filesList.forEach((file, index) => {
            ul.appendChild(CSC.createFileItem(file, index, removeFile));
        });
        container.appendChild(ul);
    }

    function removeFile(index) {
        filesList.splice(index, 1);
        renderFilesList();
    }

    async function runBatchCompression() {
        if (filesList.length === 0) return;

        const runBtn = document.getElementById('btn-run-compress');
        runBtn.disabled = true;
        runBtn.textContent = 'Processing...';

        compressedResults = [];

        for (let i = 0; i < filesList.length; i++) {
            const file = filesList[i];
            try {
                const img = await CSC.loadImage(file);
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, img.width, img.height);

                // Run binary compression
                const compressResult = await CSC.compressToTargetSize(canvas, targetKB, 'image/jpeg');
                
                compressedResults.push({
                    originalName: file.name,
                    originalSize: file.size,
                    compressedBlob: compressResult.blob,
                    quality: compressResult.quality
                });
            } catch (err) {
                console.error('Error compressing file:', file.name, err);
            }
        }

        runBtn.disabled = false;
        runBtn.textContent = '⚡ Compress All Images';

        renderResults();
    }

    function renderResults() {
        const container = document.getElementById('compressor-list-container');
        if (!container) return;

        container.innerHTML = '';

        const heading = document.createElement('h3');
        heading.className = 'form-label mb-8';
        heading.textContent = 'Compression Results';
        container.appendChild(heading);

        const tableContainer = document.createElement('div');
        tableContainer.style.overflowX = 'auto';
        tableContainer.className = 'tool-panel';

        const table = document.createElement('table');
        table.style.width = '100%';
        table.style.borderCollapse = 'collapse';
        table.style.fontSize = '14px';

        table.innerHTML = `
            <thead>
                <tr style="border-bottom: 2px solid var(--color-border); text-align: left">
                    <th style="padding: 8px">File Name</th>
                    <th style="padding: 8px">Original</th>
                    <th style="padding: 8px">Compressed</th>
                    <th style="padding: 8px">Saved</th>
                    <th style="padding: 8px">Action</th>
                </tr>
            </thead>
            <tbody>
            </tbody>
        `;

        const tbody = table.querySelector('tbody');

        compressedResults.forEach((res, index) => {
            const savedPct = ((res.originalSize - res.compressedBlob.size) / res.originalSize * 100).toFixed(0);
            const tr = document.createElement('tr');
            tr.style.borderBottom = '1px solid var(--color-border)';
            tr.innerHTML = `
                <td style="padding: 8px; max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap" title="${res.originalName}">${res.originalName}</td>
                <td style="padding: 8px; color: var(--color-text-secondary)">${CSC.formatFileSize(res.originalSize)}</td>
                <td style="padding: 8px"><strong>${CSC.formatFileSize(res.compressedBlob.size)}</strong></td>
                <td style="padding: 8px"><span class="badge badge-success">${savedPct}% Saved</span></td>
                <td style="padding: 8px"><button class="btn btn-secondary btn-sm dl-single-btn" data-index="${index}">Download</button></td>
            `;
            tbody.appendChild(tr);
        });

        tableContainer.appendChild(table);
        container.appendChild(tableContainer);

        // Add download all button
        if (compressedResults.length > 1) {
            const dlAllBtn = document.createElement('button');
            dlAllBtn.className = 'btn btn-success mt-12';
            dlAllBtn.textContent = '📥 Download All Compressed Images';
            dlAllBtn.addEventListener('click', downloadAll);
            container.appendChild(dlAllBtn);
        }

        // Bind single download buttons
        table.querySelectorAll('.dl-single-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const idx = parseInt(e.target.dataset.index);
                const res = compressedResults[idx];
                CSC.downloadBlob(res.compressedBlob, `compressed_${res.originalName}`);
            });
        });
    }

    async function downloadAll() {
        for (let i = 0; i < compressedResults.length; i++) {
            const res = compressedResults[i];
            CSC.downloadBlob(res.compressedBlob, `compressed_${res.originalName}`);
            // Wait 150ms to prevent browser blocking simultaneous downloads
            await new Promise(r => setTimeout(r, 150));
        }
    }

    CSC.registerTool('image-compressor', {
        title: 'Image Compressor',
        render: render
    });

})(CSC);
