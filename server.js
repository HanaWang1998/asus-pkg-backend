const express = require('express');
const cors = require('cors');
const puppeteer = require('puppeteer');

const app = express();
app.use(cors());
app.use(express.json());

app.post('/api/extract-frames', async (req, res) => {
    const { videoId, timestamps } = req.body;
    if (!videoId || !timestamps) return res.status(400).json({ error: 'Invalid payload' });

    let browser;
    try {
        console.log(`[啟動] 準備截圖，影片: ${videoId}`);
        
        // 🚨 低記憶體專用模式 (針對免費 512MB 伺服器進行極致優化)
        browser = await puppeteer.launch({
            headless: "new",
            args: [
                '--no-sandbox', 
                '--disable-setuid-sandbox', 
                '--disable-dev-shm-usage',
                '--disable-accelerated-2d-canvas',
                '--no-first-run',
                '--no-zygote',
                '--single-process', // 關鍵：強制單一處理程序，大幅省下記憶體
                '--disable-gpu',
                '--window-size=1280,720'
            ]
        });
        
        const page = await browser.newPage();
        await page.setViewport({ width: 1280, height: 720 });
        
        // 攔截不必要的資源 (阻擋 YouTube 載入多餘圖片、廣告和 CSS)
        await page.setRequestInterception(true);
        page.on('request', (req) => {
            const type = req.resourceType();
            if (['image', 'stylesheet', 'font', 'other'].includes(type) && !req.url().includes('googlevideo.com') && !req.url().includes('youtube.com')) {
                req.abort();
            } else {
                req.continue();
            }
        });

        const frames = [];
        const url = `https://www.youtube.com/embed/${videoId}?autoplay=0&controls=0&showinfo=0&rel=0&modestbranding=1`;
        
        console.log(`[載入] 正在前往網址...`);
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForSelector('.html5-video-player', { timeout: 15000 });

        for (const time of timestamps) {
            try {
                await page.evaluate((t) => {
                    const video = document.querySelector('video');
                    if (video) video.currentTime = t;
                }, time);
                
                // 給予一點緩衝時間讓破圖恢復
                await new Promise(r => setTimeout(r, 1000));
                
                // 稍微降低截圖畫質以節省緩衝區資源
                const screenshot = await page.screenshot({ type: 'jpeg', quality: 50, encoding: 'base64' });
                frames.push({ image: `data:image/jpeg;base64,${screenshot}`, timestamp: time });
            } catch (err) {
                console.error(`截圖失敗 (${time}s):`, err.message);
                frames.push({ error: err.message, timestamp: time });
            }
        }
        
        await browser.close();
        console.log(`[完成] 成功截取 ${frames.length} 張圖`);
        res.json({ frames });
    } catch (error) {
        console.error('[伺服器崩潰]', error);
        if (browser) await browser.close();
        res.status(500).json({ error: error.message });
    }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`🚀 截圖伺服器已啟動，監聽 Port ${PORT} (極致低記憶體模式)`));
