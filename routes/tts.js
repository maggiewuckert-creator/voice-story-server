const express = require('express');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { EdgeTTSService, PRESET_VOICES } = require('../services/edgeTTS');
const SiliconFlowService = require('../services/siliconflow');

const router = express.Router();

// 音频缓存目录
const audioCacheDir = path.join(__dirname, '..', process.env.UPLOAD_DIR || './uploads', 'tts');

function ensureCacheDir() {
  if (!fs.existsSync(audioCacheDir)) {
    fs.mkdirSync(audioCacheDir, { recursive: true });
  }
}

const edgeTTS = new EdgeTTSService();

// 本地自定义音色数据
const voiceDataPath = path.join(__dirname, '..', 'data', 'voices.json');
function loadCustomVoices() {
  if (fs.existsSync(voiceDataPath)) {
    return JSON.parse(fs.readFileSync(voiceDataPath, 'utf-8'));
  }
  return [];
}

// 合成记录
const ttsRecordsPath = path.join(__dirname, '..', 'data', 'tts_records.json');
function loadRecords() {
  if (fs.existsSync(ttsRecordsPath)) {
    return JSON.parse(fs.readFileSync(ttsRecordsPath, 'utf-8'));
  }
  return [];
}
function saveRecords(records) {
  const dir = path.dirname(ttsRecordsPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(ttsRecordsPath, JSON.stringify(records, null, 2), 'utf-8');
}

// 语音合成
router.post('/synthesize', async (req, res) => {
  try {
    const { text, voiceId, title = '未命名' } = req.body;

    console.log('[TTS] synthesize request:', {
      title,
      voiceId,
      textPreview: (text || '').slice(0, 120),
      textLength: (text || '').length,
    });

    if (!text || !voiceId) {
      return res.status(400).json({ code: -1, msg: '缺少文本或声音ID' });
    }

    // 查找声音（预设或自定义）
    const presetVoice = edgeTTS.getVoice(voiceId);
    const customVoices = loadCustomVoices();
    const customVoice = customVoices.find(v => v.id === voiceId);

    if (!presetVoice && !customVoice) {
      return res.status(404).json({ code: -1, msg: '声音不存在' });
    }

    const voiceName = presetVoice ? presetVoice.name : customVoice.name;
    const isCustom = !!customVoice;

    ensureCacheDir();

    const filename = `tts_${uuidv4()}.mp3`;
    const filePath = path.join(audioCacheDir, filename);

    if (isCustom) {
      // 自定义音色 → 硅基流动 TTS
      if (!customVoice.voiceUri) {
        return res.status(400).json({ code: -1, msg: '该音色为旧版本创建，请删除后重新录制' });
      }
      const sf = new SiliconFlowService(process.env.SILICONFLOW_API_KEY);
      const audioBuffers = await sf.textToSpeechChunked(text, customVoice.voiceUri);
      fs.writeFileSync(filePath, Buffer.concat(audioBuffers));
    } else {
      // 预设声音 → Edge TTS
      await edgeTTS.textToSpeechLong(text, voiceId, filePath);
    }

    // 保存合成记录
    const record = {
      id: uuidv4(),
      title,
      voiceId,
      voiceName,
      textLength: text.length,
      audioFile: filename,
      duration: null,
      createdAt: new Date().toISOString(),
    };
    const records = loadRecords();
    records.unshift(record);
    saveRecords(records);

    res.json({
      code: 0,
      msg: '合成成功',
      data: {
        ...record,
        audioUrl: `/audio/tts/${filename}`,
      },
    });
  } catch (error) {
    console.error('语音合成失败:', error.message);
    if (error.response) {
      console.error('API响应:', error.response.status, JSON.stringify(error.response.data));
    }
    if (error.stack) {
      console.error('堆栈:', error.stack);
    }
    res.status(500).json({
      code: -1,
      msg: '语音合成失败: ' + (error.response?.data?.message || error.message),
    });
  }
});

// 获取合成记录
router.get('/records', (req, res) => {
  try {
    const records = loadRecords();
    const list = records.map((r) => ({
      ...r,
      audioUrl: `/audio/tts/${r.audioFile}`,
    }));
    res.json({ code: 0, data: list });
  } catch (error) {
    res.status(500).json({ code: -1, msg: '获取记录失败' });
  }
});

// 删除合成记录
router.delete('/records/:id', (req, res) => {
  try {
    const records = loadRecords();
    const index = records.findIndex((r) => r.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ code: -1, msg: '记录不存在' });
    }

    const record = records[index];
    const filePath = path.join(audioCacheDir, record.audioFile);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    records.splice(index, 1);
    saveRecords(records);

    res.json({ code: 0, msg: '删除成功' });
  } catch (error) {
    res.status(500).json({ code: -1, msg: '删除失败' });
  }
});

module.exports = router;
