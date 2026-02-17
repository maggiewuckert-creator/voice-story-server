const express = require('express');
const fs = require('fs');
const path = require('path');

const router = express.Router();

const storiesPath = path.join(__dirname, '..', 'data', 'stories.json');

function loadStories() {
  if (fs.existsSync(storiesPath)) {
    return JSON.parse(fs.readFileSync(storiesPath, 'utf-8'));
  }
  return { categories: [], stories: [] };
}

// 获取故事分类列表
router.get('/categories', (req, res) => {
  try {
    const data = loadStories();
    res.json({ code: 0, data: data.categories });
  } catch (error) {
    console.error('获取分类失败:', error);
    res.status(500).json({ code: -1, msg: '获取分类失败' });
  }
});

// 获取故事列表（可按分类筛选）
router.get('/list', (req, res) => {
  try {
    const { category, page = 1, pageSize = 20 } = req.query;
    const data = loadStories();
    let stories = data.stories;

    if (category) {
      stories = stories.filter((s) => s.category === category);
    }

    const start = (page - 1) * pageSize;
    const end = start + parseInt(pageSize);
    const paged = stories.slice(start, end);

    // 列表不返回全文内容，节省流量
    const list = paged.map(({ content, ...rest }) => ({
      ...rest,
      contentLength: content.length,
    }));

    res.json({
      code: 0,
      data: {
        list,
        total: stories.length,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
      },
    });
  } catch (error) {
    res.status(500).json({ code: -1, msg: '获取故事列表失败' });
  }
});

// 获取故事详情
router.get('/:id', (req, res) => {
  try {
    const data = loadStories();
    const story = data.stories.find((s) => s.id === req.params.id);

    if (!story) {
      return res.status(404).json({ code: -1, msg: '故事不存在' });
    }

    res.json({ code: 0, data: story });
  } catch (error) {
    res.status(500).json({ code: -1, msg: '获取故事详情失败' });
  }
});

module.exports = router;
