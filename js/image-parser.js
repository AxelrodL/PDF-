// 處理圖片 OCR 的邏輯
async function getImageTitle(file) {
    try {
        const result = await Tesseract.recognize(file, 'chi_tra', {
            logger: m => { 
                if(m.status === 'recognizing text' && m.progress === 0) {
                    addLog(`  => 正在載入 OCR 引擎...`); 
                }
            }
        });
        const lines = result.data.lines.map(line => line.text.trim()).filter(str => str.length > 0);
        let title = lines.length > 0 ? lines[0] : "空白圖片";
        return `${title}-未知作者`; 
    } catch (e) {
        return "辨識失敗的圖片-未知作者";
    }
}