const axios = require('axios');
const fs = require('fs');
const FormData = require('form-data');

const TTS_MODEL = 'FunAudioLLM/CosyVoice2-0.5B';

class SiliconFlowService {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.baseURL = 'https://api.siliconflow.cn/v1';
    this.client = axios.create({
      baseURL: this.baseURL,
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });
  }

  /**
   * 上传参考音频（声音克隆）
   * @param {string} audioFilePath - 音频文件路径
   * @param {string} name - 声音名称
   * @param {string} text - 音频对应的文本内容
   * @returns {Promise<object>} - { uri: "speech:name:xxx:xxx" }
   */
  async uploadVoice(audioFilePath, name, text = '') {
    // customName 只支持字母数字_-，自动生成英文标识符
    const safeName = 'voice_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

    const form = new FormData();
    form.append('file', fs.createReadStream(audioFilePath));
    form.append('model', TTS_MODEL);
    form.append('customName', safeName);
    if (text) {
      form.append('text', text);
    }

    const response = await this.client.post('/uploads/audio/voice', form, {
      headers: {
        ...form.getHeaders(),
      },
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
    });

    return response.data;
  }

  /**
   * 获取已上传的参考音频列表
   * @returns {Promise<Array>}
   */
  async listVoices() {
    const response = await this.client.get('/audio/voice/list');
    return response.data.results || [];
  }

  /**
   * 删除参考音频
   * @param {string} uri - 音频 URI
   */
  async deleteVoice(uri) {
    await this.client.post('/audio/voice/deletions', { uri });
  }

  /**
   * 语音合成（TTS）
   * @param {string} text - 要合成的文本
   * @param {string} voiceUri - 声音 URI（如 speech:name:xxx:xxx）
   * @param {object} options - 可选参数
   * @returns {Promise<Buffer>} - 音频数据
   */
  async textToSpeech(text, voiceUri, options = {}) {
    const requestBody = {
      model: TTS_MODEL,
      input: text,
      voice: voiceUri,
      response_format: options.format || 'mp3',
      speed: options.speed || 1.0,
    };

    try {
      const response = await this.client.post('/audio/speech', requestBody, {
        responseType: 'arraybuffer',
        timeout: 60000,
      });
      return Buffer.from(response.data);
    } catch (error) {
      if (error.response && error.response.data) {
        // 错误响应可能是 Buffer (当设置了 responseType: 'arraybuffer')
        const errorData = Buffer.isBuffer(error.response.data)
          ? JSON.parse(error.response.data.toString('utf-8'))
          : error.response.data;
        
        if (errorData.code === 30001 || errorData.message?.includes('balance')) {
          throw new Error('硅基流动账户余额不足，请充值或切换到预设声音');
        }
        if (errorData.code === 50507) {
          throw new Error('语音合成失败，可能是上传的参考音频格式不支持，请重新录制');
        }
        throw new Error(errorData.message || '语音合成失败');
      }
      throw error;
    }
  }

  /**
   * 长文本分段合成
   * @param {string} text - 长文本
   * @param {string} voiceUri - 声音 URI
   * @param {number} maxChunkLength - 每段最大字符数
   * @returns {Promise<Buffer[]>} - 音频数据数组
   */
  async textToSpeechChunked(text, voiceUri, maxChunkLength = 500) {
    // 优先尝试一次性合成，避免 mp3 分段拼接导致播放错乱
    // 经验上 1500 字以内通常可一次性合成
    if ((text || '').length <= 1500) {
      const audio = await this.textToSpeech(text, voiceUri);
      return [audio];
    }

    const chunks = this.splitText(text, maxChunkLength);
    const audioBuffers = [];

    for (const chunk of chunks) {
      if (chunk.trim()) {
        const audio = await this.textToSpeech(chunk, voiceUri);
        audioBuffers.push(audio);
      }
    }

    return audioBuffers;
  }

  /**
   * 将长文本按句子边界分段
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

module.exports = SiliconFlowService;
