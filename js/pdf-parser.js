// 處理 PDF 標題與作者的核心邏輯
async function getPdfTitleAndAuthor(file) {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const page = await pdf.getPage(1);
        const textContent = await page.getTextContent();
        
        let items = textContent.items
            .map(item => ({
                // 移除 PDF 排版常出現的零寬度空白與隱形字元
                str: item.str.replace(/[\u200B-\u200D\uFEFF]/g, '').trim(),
                fontSize: Math.round(Math.abs(item.transform[3]) * 10) / 10
            }))
            .filter(item => item.str.length > 0);

        if (items.length === 0) return "空白PDF-未知作者";

        // ==========================================
        // 1. 抓取標題與副標題 (括號修復邏輯)
        // ==========================================
        let maxFontSize = 0;
        const ignoreWords = ['智匯觀點', '知識庫', '作者文獻', '月旦知識庫', '裁判時報', 'DOI:', '引註格式', 'www.lawdata.com.tw', '實務法學', '法律大數據', '法學理論'];

        items.forEach(i => {
            if (!ignoreWords.some(w => i.str.includes(w)) && i.fontSize > maxFontSize) {
                maxFontSize = i.fontSize;
            }
        });

        let titleParts = [];
        let lastTitleIndex = -1;

        for (let i = 0; i < items.length; i++) {
            if (!ignoreWords.some(w => items[i].str.includes(w)) && items[i].fontSize >= maxFontSize - 1) {
                titleParts.push(items[i].str);
                lastTitleIndex = i;
            }
        }
        
        let title = titleParts.join('');

        let hasUnclosedParen = () => {
            let o1 = (title.match(/\(/g) || []).length;
            let c1 = (title.match(/\)/g) || []).length;
            let o2 = (title.match(/（/g) || []).length;
            let c2 = (title.match(/）/g) || []).length;
            return (o1 > c1) || (o2 > c2);
        };

        let checkIdx = lastTitleIndex + 1;
        let lookaheadLimit = 0;
        while (checkIdx < items.length && hasUnclosedParen() && lookaheadLimit < 5) {
            title += items[checkIdx].str;
            lastTitleIndex = checkIdx;
            checkIdx++;
            lookaheadLimit++;
        }

        if (lastTitleIndex !== -1 && lastTitleIndex + 1 < items.length) {
            let nextItem = items[lastTitleIndex + 1];
            if (/^[—–\-─_]+/.test(nextItem.str)) {
                let subTitleStr = nextItem.str.replace(/^[—–\-─_]+/, '—');
                let subFontSize = nextItem.fontSize;
                let j = lastTitleIndex + 2;
                while (j < items.length && Math.abs(items[j].fontSize - subFontSize) < 1) {
                    subTitleStr += items[j].str;
                    j++;
                }
                title += subTitleStr;
                
                let subCheckIdx = j;
                let subLookaheadLimit = 0;
                while (subCheckIdx < items.length && hasUnclosedParen() && subLookaheadLimit < 5) {
                    title += items[subCheckIdx].str;
                    subCheckIdx++;
                    subLookaheadLimit++;
                }
            } else if (/^[（(][上下中一二三四五12345][)）]$/.test(nextItem.str.trim())) {
                title += nextItem.str.trim();
            }
        }
        if (!title) title = "未命名標題";

        // ==========================================
        // 2. 抓取多名作者 (超長系所邏輯 + 空白包容)
        // ==========================================
        let authors = new Set(); 
        const invalidNames = /^(前言|結論|摘要|傳統|醫療|因為|所以|關於|對於|本文|裁判|法院|最高|高等|地方|規定|行政|問題|國家|本案|爭點|判決|解釋|情形|情況|行為|部分|期間|台灣|臺灣|中華|民國|公司|社會|法律|制度|發展|影響|分析|探討|研究|構成|要件|適用|具有|目的|其他|人員|機關|條文|修正|草案|事實|認定|理由|法理|原則|意義|功能|效果|效力|訴訟|程序|實體|基本|法學|理論|實務|作者|文獻|智匯|觀點|知識庫|編輯|委員會|月旦|裁判時報|法學雜誌|最高行|聯名|發表|得以|參考|論文|改寫|感謝|獲益|良多|平台|許多|禿頭|前往|童丙|侯先生|丁依法|中正|中興|中山|東吳|成功|政治|清華|交通|銘傳|輔仁|世新|文化|靜宜|真理|玄奘|陽明|中央|長庚|慈濟|臺北|台北|臺中|台中|臺南|台南|高雄)$/;

        let addAuthor = (rawName) => {
            let cleanName = rawName.replace(/[\s　\u200B]/g, '');
            if (cleanName.length >= 2 && cleanName.length <= 4 && !invalidNames.test(cleanName)) {
                if (cleanName.length > 2 && /[大臺台法高]$/.test(cleanName)) {
                    cleanName = cleanName.replace(/[大臺台法高]+$/, '');
                }
                if (cleanName.length >= 2) {
                    authors.add(cleanName);
                }
            }
        };

        const namePattern = "([\\u4e00-\\u9fa5](?:[\\s　]*[\\u4e00-\\u9fa5]){1,3}?)"; 
        const instPattern = "(?:國立|私立|市立|財團法人|社團法人)?[\\u4e00-\\u9fa5]{2,30}(?:大學|學院|法院|分院|地院|高院|事務所|醫院|系|所|中心|部|學會)";
        const titlePattern = "(?:教授|副教授|助理教授|大?法官|律師|檢察官|研究員|碩士|博士|庭長|醫師|醫生|主任|學生|碩士班|博士班|大學部)";

        for (let i = 0; i < items.length; i++) {
            let str = items[i].str;
            if(!str) continue;

            if (str.includes('、')) {
                if (/^(?:■|▲|●|◆|◎|作者)/.test(str) || new RegExp(instPattern).test(str) || new RegExp(titlePattern).test(str)) {
                    str.split('、').forEach(part => {
                        let m = part.trim().match(new RegExp(`^(?:■|▲|●|◆|◎|\\[作者\\]|【作者】|作者:|作者：|作者)*[\\s　]*${namePattern}(?:[\\s　]*${instPattern})?`));
                        if (m) addAuthor(m[1]);
                    });
                    continue; 
                }
            }

            let m1 = str.match(new RegExp(`^(?:■|▲|●|◆|◎|\\[作者\\]|【作者】)+[\\s　]*${namePattern}(?=[\\s　]*(?:律師|法官|教授|副教授|助理教授|研究員|醫師|醫生|主任|、|，|$))`));
            if (m1) { addAuthor(m1[1]); continue; }

            let m2 = str.match(new RegExp(`^${namePattern}[\\s　]*${instPattern}`));
            if (m2) { addAuthor(m2[1]); continue; }

            let m3 = str.match(new RegExp(`^${namePattern}[\\s　]*${titlePattern}$`));
            if (m3) { addAuthor(m3[1]); continue; }

            let m4 = str.match(new RegExp(`^(?:作者:|作者：|作者|作者文獻)[\\s　]*${namePattern}(?=[\\s　]*($|，|,|。))`));
            if (m4 && m4[1].replace(/[\s　]/g, '') !== "文獻") { addAuthor(m4[1]); continue; }
            
            if (new RegExp(`^${namePattern}$`).test(str)) {
                if (i + 1 < items.length) {
                    let nextStr = items[i+1].str.trim();
                    if (new RegExp(`^${instPattern}`).test(nextStr) || new RegExp(`^${titlePattern}`).test(nextStr)) {
                        addAuthor(str);
                    }
                }
            }
        }

        let fullText = items.map(i => i.str).join(' ');
        let regexGlobal = new RegExp(`${namePattern}[\\s　]*${instPattern}(?:[\\u4e00-\\u9fa5\\s]{0,20})?${titlePattern}`, 'g');
        let matchGlobal;
        while ((matchGlobal = regexGlobal.exec(fullText)) !== null) {
            addAuthor(matchGlobal[1]);
        }

        let authorStr = Array.from(authors).join('、');
        if (!authorStr) authorStr = "未知作者";
        
        return `${title}-${authorStr}`;
        
    } catch (e) {
        return "讀取失敗的PDF-未知作者";
    }
}