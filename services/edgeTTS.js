const { EdgeTTS } = require('node-edge-tts');
const path = require('path');

// 预设中文声音列表
const PRESET_VOICES = [
  { id: 'zh-CN-XiaoxiaoNeural', name: '晓晓', gender: 'female', description: '温暖亲切的女声，适合讲故事' },
  { id: 'zh-CN-YunxiNeural', name: '云希', gender: 'male', description: '阳光开朗的男声' },
  { id: 'zh-CN-XiaoyiNeural', name: '晓伊', gender: 'female', description: '活泼可爱的女声' },
  { id: 'zh-CN-YunjianNeural', name: '云健', gender: 'male', description: '沉稳有力的男声' },
  { id: 'zh-CN-XiaochenNeural', name: '晓辰', gender: 'female', description: '知性优雅的女声' },
  { id: 'zh-CN-YunxiaNeural', name: '云夏', gender: 'male', description: '少年感男声，适合儿童故事' },
  { id: 'zh-CN-XiaohanNeural', name: '晓涵', gender: 'female', description: '甜美柔和的女声' },
  { id: 'zh-CN-YunyangNeural', name: '云扬', gender: 'male', description: '专业播音男声' },
];

class EdgeTTSService {
  constructor() {
    this.voices = PRESET_VOICES;
  }

  /**
   * 获取预设声音列表
   * @returns {Array} 声音列表
   */
  getVoiceList() {
    return this.voices;
  }

  /**
   * 根据 ID 获取声音信息
   * @param {string} voiceId
   * @returns {object|null}
   */
  getVoice(voiceId) {
    return this.voices.find(v => v.id === voiceId) || null;
  }

  /**
   * 语音合成
   * @param {string} text - 要合成的文本
   * @param {string} voiceId - 声音ID
   * @param {string} outputPath - 输出文件路径
   * @param {object} options - 可选参数
   * @returns {Promise<string>} - 输出文件路径
   */
  async textToSpeech(text, voiceId, outputPath, options = {}) {
    const tts = new EdgeTTS({
      voice: voiceId,
      lang: 'zh-CN',
      outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
      rate: options.rate || 'default',
      pitch: options.pitch || 'default',
      volume: options.volume || 'default',
      timeout: 30000,
    });

    await tts.ttsPromise(text, outputPath);
    return outputPath;
  }

  /**
   * 长文本分段合成并合并
   * @param {string} text - 长文本
   * @param {string} voiceId - 声音ID
   * @param {string} outputPath - 最终输出路径
   * @param {number} maxChunkLength - 每段最大字符数
   * @returns {Promise<string>} - 输出文件路径
   */
  async textToSpeechLong(text, voiceId, outputPath, maxChunkLength = 500) {
    // Edge TTS 本身支持较长文本，但超长文本仍需分段
    if (text.length <= maxChunkLength) {
      return this.textToSpeech(text, voiceId, outputPath);
    }

    const fs = require('fs');
    const chunks = this.splitText(text, maxChunkLength);
    const tempFiles = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i].trim();
      if (!chunk) continue;
      const tempPath = outputPath.replace('.mp3', `_part${i}.mp3`);
      await this.textToSpeech(chunk, voiceId, tempPath);
      tempFiles.push(tempPath);
    }

    // 合并音频文件
    const buffers = tempFiles.map(f => fs.readFileSync(f));
    fs.writeFileSync(outputPath, Buffer.concat(buffers));

    // 清理临时文件
    tempFiles.forEach(f => {
      try { fs.unlinkSync(f); } catch (e) { /* ignore */ }
    });

    return outputPath;
  }

  /**
   * 将长文本按句子边界分段
   * @param {string} text
   * @param {number} maxLength
   * @returns {string[]}
   */
  splitText(text, maxLength = 500) {
    const separators = ['。', '！', '？', '；', '\n', '.', '!', '?', ';'];
    const chunks = [];
    let current = '';

    for (let i = 0; i < text.length; i++) {
      current += text[i];
      if (current.length >= maxLength || (separators.includes(text[i]) && current.length > 100)) {
        chunks.push(current.trim());
        current = '';
      }
    }

    if (current.trim()) {
      chunks.push(current.trim());
    }

    return chunks;
  }
}

module.exports = { EdgeTTSService, PRESET_VOICES };
