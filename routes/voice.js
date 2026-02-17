const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { PRESET_VOICES } = require('../services/edgeTTS');
const SiliconFlowService = require('../services/siliconflow');

const router = express.Router();

// 配置文件上传
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '..', process.env.UPLOAD_DIR || './uploads', 'voice');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.mp3';
    cb(null, `voice_${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.silk'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedTypes.includes(ext) || file.mimetype.startsWith('audio/')) {
      cb(null, true);
    } else {
      cb(new Error('不支持的音频格式'));
    }
  },
});

// 本地自定义音色数据
const voiceDataPath = path.join(__dirname, '..', 'data', 'voices.json');

function loadCustomVoices() {
  if (fs.existsSync(voiceDataPath)) {
    return JSON.parse(fs.readFileSync(voiceDataPath, 'utf-8'));
  }
  return [];
}

function saveCustomVoices(voices) {
  const dir = path.dirname(voiceDataPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(voiceDataPath, JSON.stringify(voices, null, 2), 'utf-8');
}

// 获取全部声音列表（预设 + 自定义）
router.get('/list', (req, res) => {
  try {
    const presetList = PRESET_VOICES.map(v => ({
      id: v.id,
      name: v.name,
      gender: v.gender,
      description: v.description,
      type: 'preset',
      status: 'ready',
    }));

    const customList = loadCustomVoices().map(v => ({
      ...v,
      type: 'custom',
    }));

    res.json({ code: 0, data: [...customList, ...presetList] });
  } catch (error) {
    res.status(500).json({ code: -1, msg: '获取声音列表失败' });
  }
});

// 上传音频并创建自定义音色（硅基流动声音克隆）
router.post('/create', upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ code: -1, msg: '请上传音频文件' });
    }

    const { name = '我的音色', referenceText = '' } = req.body;
    const sf = new SiliconFlowService(process.env.SILICONFLOW_API_KEY);

    const result = await sf.uploadVoice(req.file.path, name, referenceText);

    const voices = loadCustomVoices();
    const voiceRecord = {
      id: uuidv4(),
      voiceUri: result.uri,
      name,
      audioFile: req.file.filename,
      type: 'custom',
      createdAt: new Date().toISOString(),
      status: 'ready',
    };
    voices.push(voiceRecord);
    saveCustomVoices(voices);

    res.json({ code: 0, msg: '音色创建成功', data: voiceRecord });
  } catch (error) {
    console.error('创建音色失败:', error.message);
    if (error.response) {
      console.error('硅基流动响应:', error.response.status, JSON.stringify(error.response.data));
    }
    const errMsg = error.response?.data?.message || error.message;
    res.status(500).json({ code: -1, msg: '创建音色失败: ' + errMsg });
  }
});

// 删除自定义音色
router.delete('/:id', async (req, res) => {
  try {
    const voices = loadCustomVoices();
    const index = voices.findIndex(v => v.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ code: -1, msg: '音色不存在' });
    }

    const voice = voices[index];

    try {
      if (voice.voiceUri) {
        const sf = new SiliconFlowService(process.env.SILICONFLOW_API_KEY);
        await sf.deleteVoice(voice.voiceUri);
      }
    } catch (e) {
      console.warn('从硅基流动删除音色失败:', e.message);
    }

    const audioPath = path.join(__dirname, '..', process.env.UPLOAD_DIR || './uploads', 'voice', voice.audioFile);
    if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);

    voices.splice(index, 1);
    saveCustomVoices(voices);

    res.json({ code: 0, msg: '删除成功' });
  } catch (error) {
    res.status(500).json({ code: -1, msg: '删除音色失败' });
  }
});

module.exports = router;
