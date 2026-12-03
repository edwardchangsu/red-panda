import assert from 'node:assert/strict';
import { test } from 'node:test';

import { chat } from '../src/ai.js';

const config = { ai: { mock: true } };

async function mockChat(messages, locale = 'zh') {
  const result = await chat(config, messages, { locale });
  return result.content;
}

test('用户明确不需要帮忙规划时，不进入出发地/返回地流程，但保留目的地介绍', async () => {
  const reply = await mockChat([
    { role: 'user', content: '我想去京都，不需要帮我规划旅程' },
  ]);

  // 不再询问出发地/返回地，也不再附加任何规划标记
  assert.ok(!reply.includes('[[ASK_DEPART]]'), `不应询问出发地: ${reply}`);
  assert.ok(!reply.includes('[[ASK_RETURN]]'), `不应询问返回地: ${reply}`);
  assert.ok(!reply.includes('[[ASK_PLAN]]'), `不应再问是否规划: ${reply}`);
  assert.ok(!reply.includes('出发地址'), `不应询问出发地址: ${reply}`);
  assert.ok(!reply.includes('请告诉我你的出发地址'), `不应询问出发地址: ${reply}`);
  // 目的地介绍仍然保留
  assert.ok(reply.includes('京都'), `应保留目的地简介: ${reply}`);
});

test('「不需要帮我规划旅程」不被「帮我规划旅程」子串误判为要规划', async () => {
  const reply = await mockChat([
    { role: 'user', content: '我想去京都' },
    { role: 'assistant', content: '京都很值得一去。需要我帮你规划这趟旅程吗？ [[ASK_PLAN]]' },
    { role: 'user', content: '不需要帮我规划旅程' },
  ]);

  assert.ok(!reply.includes('[[ASK_DEPART]]'), `不应询问出发地: ${reply}`);
  assert.ok(!reply.includes('[[ASK_RETURN]]'), `不应询问返回地: ${reply}`);
  assert.ok(!reply.includes('[[ASK_PLAN]]'), `不应再问是否规划: ${reply}`);
});

test('暂时不用等明确拒绝规划的回答不进入地址流程', async () => {
  const zh = await mockChat([
    { role: 'user', content: '我想去京都' },
    { role: 'assistant', content: 'x [[ASK_PLAN]]' },
    { role: 'user', content: '暂时不用，先看看' },
  ], 'zh');
  assert.ok(!zh.includes('[[ASK_DEPART]]') && !zh.includes('[[ASK_RETURN]]') && !zh.includes('[[ASK_PLAN]]'));

  const en = await mockChat([
    { role: 'user', content: 'I want to see Kyoto' },
    { role: 'assistant', content: 'x [[ASK_PLAN]]' },
    { role: 'user', content: 'Not now, just looking' },
  ], 'en');
  assert.ok(!en.includes('[[ASK_DEPART]]') && !en.includes('[[ASK_RETURN]]') && !en.includes('[[ASK_PLAN]]'));

  const de = await mockChat([
    { role: 'user', content: 'Ich möchte Kyoto sehen' },
    { role: 'assistant', content: 'x [[ASK_PLAN]]' },
    { role: 'user', content: 'Jetzt nicht, ich schaue erst mal' },
  ], 'de');
  assert.ok(!de.includes('[[ASK_DEPART]]') && !de.includes('[[ASK_RETURN]]') && !de.includes('[[ASK_PLAN]]'));
});

test('用户之后明确要求规划时，仍可进入出发地流程', async () => {
  const reply = await mockChat([
    { role: 'user', content: '不需要帮我规划旅程' },
    { role: 'user', content: '帮我规划旅程' },
  ]);

  assert.ok(reply.includes('[[ASK_DEPART]]'), `明确要求规划后应询问出发地: ${reply}`);
});

test('默认流程不受影响：未表态时先介绍目的地并询问是否规划', async () => {
  const reply = await mockChat([{ role: 'user', content: '我想去京都' }]);
  assert.ok(reply.includes('[[ASK_PLAN]]'), `默认应先问是否规划: ${reply}`);
});
