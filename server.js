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
        browser = await puppeteer.launch({
            headless: "new",
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
        });
        const page = await browser.newPage();
        await page.setViewport({ width: 1280, height: 720 });
        
        const frames = [];
        const url = `https://www.youtube.com/embed/${videoId}?autoplay=0&controls=0&showinfo=0&rel=0&modestbranding=1`;
        
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
        await page.waitForSelector('.html5-video-player', { timeout: 10000 });

        for (const time of timestamps) {
            try {
                await page.evaluate((t) => {
                    const video = document.querySelector('video');
                    if (video) video.currentTime = t;
                }, time);
                
                await new Promise(r => setTimeout(r, 800));
                
                const screenshot = await page.screenshot({ type: 'jpeg', quality: 60, encoding: 'base64' });
                frames.push({ image: `data:image/jpeg;base64,${screenshot}`, timestamp: time });
            } catch (err) {
                frames.push({ error: err.message, timestamp: time });
            }
        }
        
        await browser.close();
        res.json({ frames });
    } catch (error) {
        if (browser) await browser.close();
        res.status(500).json({ error: error.message });
    }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`截圖伺服器已啟動，監聽 Port ${PORT}`));
