/**
 * Fish Audio API 连通性测试脚本
 * 用法: node scripts/test-connection.js
 */
require('dotenv').config();
const axios = require('axios');
const { HttpsProxyAgent } = require('https-proxy-agent');

const API_KEY = process.env.FISH_AUDIO_API_KEY;
const proxy = process.env.HTTP_PROXY || process.env.HTTPS_PROXY;

console.log('========== Fish Audio 连通性测试 ==========');
console.log(`API Key: ${API_KEY ? API_KEY.slice(0, 8) + '...' : '❌ 未配置'}`);
console.log(`HTTP_PROXY: ${proxy || '❌ 未配置'}`);
console.log('');

if (!API_KEY) {
  console.error('请在 .env 中配置 FISH_AUDIO_API_KEY');
  process.exit(1);
}

async function testConnection() {
  const config = {
    headers: { 'Authorization': `Bearer ${API_KEY}` },
    timeout: 15000,
  };

  if (proxy) {
    const agent = new HttpsProxyAgent(proxy);
    config.httpAgent = agent;
    config.httpsAgent = agent;
    config.proxy = false;
    console.log(`✅ 检测到代理，将通过 ${proxy} 访问`);
  } else {
    console.log('⚠️  未配置代理，将直连（国内可能超时）');
    console.log('   请在 .env 中添加: HTTP_PROXY=http://127.0.0.1:你的代理端口');
  }

  console.log('');
  console.log('正在连接 https://api.fish.audio ...');

  try {
    const res = await axios.get('https://api.fish.audio/model', {
      ...config,
      params: { page_size: 1, page_number: 1 },
    });
    console.log('');
    console.log('🎉 连接成功！');
    console.log(`   状态码: ${res.status}`);
    console.log(`   返回数据: ${JSON.stringify(res.data).slice(0, 200)}...`);
  } catch (error) {
    console.log('');
    console.error('❌ 连接失败！');
    if (error.code === 'ETIMEDOUT' || error.code === 'ECONNREFUSED') {
      console.error(`   错误: ${error.code} - ${error.message}`);
      if (!proxy) {
        console.error('');
        console.error('   💡 解决方案: 在 .env 中配置 HTTP 代理');
        console.error('   HTTP_PROXY=http://127.0.0.1:7890');
        console.error('   （端口号取决于你的代理软件，常见: Clash=7890, V2Ray=10809）');
      } else {
        console.error('');
        console.error('   💡 代理已配置但仍超时，请检查:');
        console.error('   1. 代理软件是否正在运行');
        console.error(`   2. 代理端口 ${proxy} 是否正确`);
        console.error('   3. 代理是否能访问外网（试试浏览器能否打开 https://fish.audio）');
      }
    } else if (error.response) {
      console.error(`   HTTP ${error.response.status}: ${JSON.stringify(error.response.data)}`);
    } else {
      console.error(`   ${error.message}`);
    }
  }
}

testConnection();
