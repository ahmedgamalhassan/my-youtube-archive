// server.js
// سيرفر بسيط بيستخدم yt-dlp عشان يجيب فيديو أو صوت من يوتيوب
// شغّله محليًا على جهازك (لاب توب) أو على سيرفر بتملكه انت.

const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
app.use(express.json());

// يسمح للواجهة (frontend) إنها تتكلم مع السيرفر ده من دومين/بورت مختلف
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

const DOWNLOAD_DIR = path.join(__dirname, 'downloads');
if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR);

// تأكيد بسيط إن اللينك من يوتيوب فعلاً
function isYoutubeUrl(url) {
  try {
    const u = new URL(url);
    return ['youtube.com', 'www.youtube.com', 'youtu.be', 'm.youtube.com'].includes(u.hostname);
  } catch {
    return false;
  }
}

app.post('/download', (req, res) => {
  const { url, format, quality } = req.body;

  if (!url || !isYoutubeUrl(url)) {
    return res.status(400).json({ error: 'اللينك مش صحيح أو مش لينك يوتيوب' });
  }

  const id = crypto.randomBytes(6).toString('hex');
  const outputTemplate = path.join(DOWNLOAD_DIR, `${id}.%(ext)s`);

  // بناء أوامر yt-dlp حسب الصيغة المطلوبة
  let args;
  if (format === 'audio') {
    args = [
      url,
      '-x', '--audio-format', 'mp3',
      '-o', outputTemplate,
      '--no-playlist',
    ];
  } else {
    // فيديو - اختيار الجودة
    let formatSelector = 'bestvideo+bestaudio/best';
    if (quality === '1080p') formatSelector = 'bestvideo[height<=1080]+bestaudio/best[height<=1080]';
    if (quality === '720p') formatSelector = 'bestvideo[height<=720]+bestaudio/best[height<=720]';
    if (quality === '480p') formatSelector = 'bestvideo[height<=480]+bestaudio/best[height<=480]';

    args = [
      url,
      '-f', formatSelector,
      '--merge-output-format', 'mp4',
      '-o', outputTemplate,
      '--no-playlist',
    ];
  }

  const proc = spawn('yt-dlp', args);

  let stderrOutput = '';
  proc.stderr.on('data', (data) => { stderrOutput += data.toString(); });

  proc.on('close', (code) => {
    if (code !== 0) {
      console.error(stderrOutput);
      return res.status(500).json({ error: 'حصل خطأ أثناء التحميل', details: stderrOutput.slice(-500) });
    }

    // البحث عن الملف الناتج (الامتداد بيتحدد تلقائيًا)
    const files = fs.readdirSync(DOWNLOAD_DIR).filter(f => f.startsWith(id));
    if (files.length === 0) {
      return res.status(500).json({ error: 'الملف اتعمل بس مش لاقيه' });
    }

    const finalFile = files[0];
    res.json({
      success: true,
      downloadUrl: `/files/${finalFile}`,
    });
  });
});

// السماح بتنزيل الملف الناتج
app.use('/files', express.static(DOWNLOAD_DIR));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`السيرفر شغال على http://localhost:${PORT}`);
});
