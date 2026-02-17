require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const voiceRoutes = require('./routes/voice');
const storyRoutes = require('./routes/story');
const ttsRoutes = require('./routes/tts');

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// 静态文件 - 音频文件访问
const uploadDir = path.join(__dirname, process.env.UPLOAD_DIR || './uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
app.use('/audio', express.static(uploadDir));

// 路由
app.use('/api/voice', voiceRoutes);
app.use('/api/story', storyRoutes);
app.use('/api/tts', ttsRoutes);

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ code: 0, msg: '服务正常', time: new Date().toISOString() });
});

// 错误处理
app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  if (err instanceof require('multer').MulterError) {
    return res.status(400).json({ code: -1, msg: '文件上传错误: ' + err.message });
  }
  res.status(500).json({ code: -1, msg: '服务器内部错误' });
});

app.listen(PORT, () => {
  console.log(`🎙️ 用你的声音讲故事 - 服务已启动: http://localhost:${PORT}`);
});
