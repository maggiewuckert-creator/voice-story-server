const axios = require('axios');
const fs = require('fs');
const FormData = require('form-data');
const { HttpsProxyAgent } = require('https-proxy-agent');

class FishAudioService {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.baseURL = 'https://api.fish.audio';
    const config = {
      baseURL: this.baseURL,
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    };

    // 代理支持
    const proxy = process.env.HTTP_PROXY || process.env.HTTPS_PROXY;
    if (proxy) {
      console.log(`[FishAudio] 使用代理: ${proxy}`);
      const agent = new HttpsProxyAgent(proxy);
      config.httpAgent = agent;
      config.httpsAgent = agent;
      config.proxy = false; // 禁用 axios 内置代理，使用 agent
    } else {
      console.warn('[FishAudio] 未检测到代理配置 (HTTP_PROXY / HTTPS_PROXY)，将直连 Fish Audio API');
    }

    this.client = axios.create(config);
  }

  /**
   * 创建音色模型（声音克隆）
   * @param {string} audioFilePath - 音频文件路径
   * @param {string} name - 音色名称
   * @param {string} description - 音色描述
   * @returns {Promise<object>} - 模型信息
   */
  async createVoiceModel(audioFilePath, name, description = '') {
    const form = new FormData();
    form.append('voices', fs.createReadStream(audioFilePath));
    form.append('visibility', 'private');
    form.append('type', 'tts');
    form.append('train_mode', 'fast');
    form.append('title', name);
    if (description) {
      form.append('description', description);
    }

    const response = await this.client.post('/model', form, {
      headers: {
        ...form.getHeaders(),
      },
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
    });

    return response.data;
  }

  /**
   * 获取音色模型列表
   * @returns {Promise<Array>} - 模型列表
   */
  async listVoiceModels() {
    const response = await this.client.get('/model', {
      params: {
        page_size: 100,
        page_number: 1,
      },
    });
    return response.data;
  }

  /**
   * 删除音色模型
   * @param {string} modelId - 模型ID
   */
  async deleteVoiceModel(modelId) {
    await this.client.delete(`/model/${modelId}`);
  }

  /**
   * 获取音色模型详情
   * @param {string} modelId - 模型ID
   * @returns {Promise<object>}
   */
  async getVoiceModel(modelId) {
    const response = await this.client.get(`/model/${modelId}`);
    return response.data;
  }

  /**
   * 语音合成（TTS）
   * @param {string} text - 要合成的文本
   * @param {string} modelId - 音色模型ID
   * @param {object} options - 可选参数
   * @returns {Promise<Buffer>} - 音频数据
   */
  async textToSpeech(text, modelId, options = {}) {
    const requestBody = {
      text: text,
      reference_id: modelId,
      format: options.format || 'mp3',
      latency: options.latency || 'normal',
    };

    const response = await this.client.post('/v1/tts', requestBody, {
      headers: {
        'Content-Type': 'application/json',
      },
      responseType: 'arraybuffer',
      timeout: 60000,
    });

    return Buffer.from(response.data);
  }

  /**
   * 长文本分段合成
   * @param {string} text - 长文本
   * @param {string} modelId - 音色模型ID
   * @param {number} maxChunkLength - 每段最大字符数
   * @returns {Promise<Buffer[]>} - 音频数据数组
   */
  async textToSpeechChunked(text, modelId, maxChunkLength = 500) {
    const chunks = this.splitText(text, maxChunkLength);
    const audioBuffers = [];

    for (const chunk of chunks) {
      if (chunk.trim()) {
        const audio = await this.textToSpeech(chunk, modelId);
        audioBuffers.push(audio);
      }
    }

    return audioBuffers;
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

module.exports = FishAudioService;
