// 寫入日誌到畫面
function addLog(message) {
    const logArea = document.getElementById('log');
    logArea.value += `[${new Date().toLocaleTimeString()}] ${message}\n`;
    logArea.scrollTop = logArea.scrollHeight;
}

// 清除作業系統不允許的檔名字元
function cleanFilename(name) {
    if (!name) return "未命名檔案";
    let cleaned = name.replace(/[\\/:*?"<>|\r\n]/g, '_').replace(/\s+/g, ' ').trim();
    return cleaned.substring(0, 150) || "未命名檔案"; 
}