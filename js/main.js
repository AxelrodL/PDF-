// 設定 PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// 主要執行流程
async function processFolder() {
    if (!window.showDirectoryPicker) {
        alert("您的瀏覽器不支援此功能，請使用最新版的 Google Chrome 或 Microsoft Edge。");
        return;
    }

    const startBtn = document.getElementById('startBtn');
    startBtn.disabled = true;

    try {
        const dirHandle = await window.showDirectoryPicker();
        addLog(`已選擇資料夾: ${dirHandle.name}`);
        
        const outDirName = "自動改名完成";
        const outDirHandle = await dirHandle.getDirectoryHandle(outDirName, { create: true });
        addLog(`📁 已建立輸出資料夾: ${outDirName}`);

        const usedFilenames = {};
        let fileCount = 0;

        for await (const entry of dirHandle.values()) {
            if (entry.kind === 'file') {
                const file = await entry.getFile();
                const extension = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
                
                if (['.pdf', '.png', '.jpg', '.jpeg'].includes(extension)) {
                    fileCount++;
                    addLog(`\n正在處理: ${file.name}`);
                    let titleAndAuthor = "";

                    // 呼叫模組化的解析器
                    if (extension === '.pdf') {
                        titleAndAuthor = await getPdfTitleAndAuthor(file);
                    } else {
                        titleAndAuthor = await getImageTitle(file);
                    }

                    let safeName = cleanFilename(titleAndAuthor);
                    let newFilename = safeName + extension;

                    // 處理檔名重複
                    if (usedFilenames[newFilename]) {
                        usedFilenames[newFilename]++;
                        let parts = safeName.lastIndexOf('-');
                        if(parts !== -1) {
                            let t = safeName.substring(0, parts);
                            let a = safeName.substring(parts + 1);
                            newFilename = `${t}-${a}_${usedFilenames[newFilename]}${extension}`;
                        } else {
                            newFilename = `${safeName}_${usedFilenames[newFilename]}${extension}`;
                        }
                    } else {
                        usedFilenames[newFilename] = 1;
                    }

                    // 寫入新檔案
                    try {
                        const newFileHandle = await outDirHandle.getFileHandle(newFilename, { create: true });
                        const writable = await newFileHandle.createWritable();
                        const fileBuffer = await file.arrayBuffer();
                        await writable.write(fileBuffer);
                        await writable.close();
                        
                        addLog(`  ✅ 成功產出: ${newFilename}`);
                    } catch (writeErr) {
                        addLog(`  ❌ 寫入失敗: 可能缺少權限或檔案被佔用`);
                    }
                }
            }
        }

        if (fileCount === 0) {
            addLog("⚠️ 找不到支援的檔案 (PDF, PNG, JPG)");
        } else {
            addLog(`\n🎉 處理完成！共處理 ${fileCount} 個檔案。`);
        }

    } catch (err) {
        if (err.name === 'AbortError') {
            addLog("操作已取消。");
        } else {
            addLog(`發生錯誤: ${err.message}`);
        }
    } finally {
        startBtn.disabled = false;
    }
}