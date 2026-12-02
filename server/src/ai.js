export class AIError extends Error {
  constructor(message, status = 502, code = 'ai_error') {
    super(message);
    this.name = 'AIError';
    this.status = status;
    this.code = code;
  }
}

const MOCK_STRINGS = {
  zh: {
    askPlan: '很值得一去，这里有独特的风景和当地氛围，慢慢走能感受到它的故事。需要我帮你规划这趟旅程吗？',
    unknownPlace: '这个地方',
    declined: '好的，有需要随时告诉我，我可以帮你规划路线、时间和行程安排。',
    planning: '好的，我们来规划这趟旅程。请告诉我你的出发地址。',
  },
  en: {
    askPlan: 'is worth visiting — it has its own scenery and atmosphere, and slow walking reveals its story. Would you like me to plan this trip?',
    unknownPlace: 'this place',
    declined: 'Sure — just tell me when you need help planning routes, timing, or itineraries.',
    planning: "Sure, let's plan this trip. Tell me your departure address.",
  },
  de: {
    askPlan: 'lohnt sich – hier gibt es eigene Landschaft und Atmosphäre, und in Ruhe erkennt man die Geschichte. Soll ich diese Reise planen?',
    unknownPlace: 'dieser Ort',
    declined: 'Kein Problem – sag mir einfach Bescheid, wenn ich Route, Zeiten oder Reiseplan helfen soll.',
    planning: 'Gut, wir planen diese Reise. Nenne mir deine Abreiseadresse.',
  },
};

function mockReply(messages, locale = 'zh') {
  const lang = locale === 'en' || locale === 'de' ? locale : 'zh';
  const strings = MOCK_STRINGS[lang];
  const last = String(messages.at(-1)?.content ?? '');
  const userTexts = messages
    .filter((message) => message?.role === 'user')
    .map((message) => String(message.content ?? ''));
  const askedDepart = userTexts.some((text) => /出发地址|Departure address|Abreiseadresse/.test(text));
  const askedReturn = userTexts.some((text) => /返回地址|Return address|Rückkehradresse/.test(text));
  const askedPlan = userTexts.some((text) => /帮我规划旅程|Help me plan this trip|Hilf mir, die Reise zu planen|暂时不用，先看看|Not now, just looking|Jetzt nicht, ich schaue erst mal/.test(text));
  const declinedPlan = /暂时不用，先看看|Not now, just looking|Jetzt nicht, ich schaue erst mal/.test(last);

  if (!askedPlan) {
    const place = last.replace(/[。！？!?]/g, '').trim().slice(0, 20) || strings.unknownPlace;
    const sep = lang === 'en' ? ' ' : lang === 'de' ? ' ' : '';
    const head = lang === 'zh' ? `${place}` : `${place}${sep}`;
    const tail = lang === 'zh' ? strings.askPlan : strings.askPlan;
    return `${head}${tail} [[ASK_PLAN]]`;
  }
  if (declinedPlan) {
    return strings.declined;
  }

  const marker = !askedDepart ? ' [[ASK_DEPART]]' : !askedReturn ? ' [[ASK_RETURN]]' : '';
  return `${strings.planning}${marker}`;
}

/**
 * Send a Chat Completions request to OpenAI (or any compatible endpoint).
 * Returns { content, model, usage, mock }.
 */
export async function chat(config, messages, options = {}) {
  const ai = config.ai;
  if (ai.mock) {
    return { content: mockReply(messages, options.locale || 'zh'), model: 'mock', usage: null, mock: true };
  }
  if (!ai.apiKey) {
    throw new AIError(
      'AI 尚未配置：请在服务端设置 OPENAI_API_KEY 后重启服务。',
      503,
      'ai_not_configured',
    );
  }

  const payload = {
    model: ai.model,
    messages,
  };
  if (options.maxTokens) payload.max_tokens = options.maxTokens;
  if (typeof options.temperature === 'number') payload.temperature = options.temperature;

  let response;
  try {
    response = await fetch(`${ai.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ai.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(options.timeoutMs ?? 60_000),
    });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new AIError('AI 请求超时，请稍后重试。', 504, 'ai_timeout');
    }
    throw new AIError('无法连接 AI 服务，请检查服务器网络。', 502, 'ai_unreachable');
  }

  const raw = await response.text();
  let data = null;
  try {
    data = JSON.parse(raw);
  } catch {
    // handled below
  }

  if (!response.ok) {
    const upstream = data?.error?.message;
    throw new AIError(
      upstream ? `AI 服务错误：${upstream}` : `AI 服务返回 HTTP ${response.status}`,
      502,
      'ai_upstream_error',
    );
  }

  const message = data?.choices?.[0]?.message;
  let content = message?.content;
  // Thinking models (GLM / DeepSeek reasoner) may answer inside reasoning_content
  // and leave content empty when the token budget is small.
  if ((typeof content !== 'string' || content.trim() === '') && typeof message?.reasoning_content === 'string') {
    content = message.reasoning_content;
  }
  if (typeof content !== 'string' || content.trim() === '') {
    throw new AIError('AI 返回了空内容。', 502, 'ai_empty');
  }

  return {
    content: content.trim(),
    model: data?.model ?? ai.model,
    usage: data?.usage ?? null,
    mock: false,
  };
}

/**
 * Offline stand-in for the journey plan: derive a single stop from the prompt.
 * Returns { items: [{ destination, departTime, returnTime }] }.
 */
export function mockPlan(input) {
  const text = String(input ?? '').trim();
  const first = text.split(/[,，。！!?、\s]+/).map((part) => part.trim()).find(Boolean) || '未定之地';
  const destination = first.replace(/^(?:我)?(?:想要|想去|要去|打算去|计划去|准备去)/, '').trim() || first;
  return {
    items: [
      {
        destination: destination.slice(0, 80) || '未定之地',
        departTime: '',
        returnTime: '',
      },
    ],
  };
}

/**
 * Offline stand-in for the travel memory: turn the photos, videos and notes
 * of one journey into a short recap.
 */
export function mockRecap(context = {}, locale = 'zh') {
  const defaultName = locale === 'de' ? 'Diese Reise' : locale === 'en' ? 'This journey' : '这趟旅行';
  const name = context.journeyName || defaultName;
  const photos = Number(context.photos || 0);
  const videos = Number(context.videos || 0);
  const notes = Array.isArray(context.notes) ? context.notes : [];
  const pieces = [];
  if (photos) {
    pieces.push(locale === 'zh' ? `${photos} 张照片` : locale === 'de' ? `${photos} Fotos` : `${photos} photos`);
  }
  if (videos) {
    pieces.push(locale === 'zh' ? `${videos} 段影像` : locale === 'de' ? `${videos} Videos` : `${videos} clips`);
  }
  if (notes.length) {
    pieces.push(
      locale === 'zh'
        ? `${notes.length} 句写给这趟行程的话`
        : locale === 'de'
          ? `${notes.length} Notizen`
          : `${notes.length} notes`,
    );
  }
  const list = pieces.length
    ? pieces.join(locale === 'zh' ? '、' : ', ')
    : locale === 'zh'
      ? '一些还没写下来的片段'
      : locale === 'de'
        ? 'ein paar ungeschriebene Augenblicke'
        : 'a few unwritten moments';
  if (locale === 'zh') {
    return (
      `「${name}」这一路，你留下了${list}。` +
      '风从目的地吹过来，把没说完的话也一起收好；' +
      '等下一个季节再翻出来，仍然是当时的光。'
    );
  }
  if (locale === 'de') {
    return (
      `Auf „${name}“ hast du ${list} festgehalten. ` +
      'Der Wind jenes Ortes bewahrt auch die unausgesprochenen Worte, ' +
      'und wenn du sie in einer anderen Jahreszeit wieder öffnest, leuchtet dasselbe Licht.'
    );
  }
  return (
    `On "${name}" you kept ${list}. ` +
    'The wind from that place carries the words you never finished, ' +
    'and every season you open it again, the light is still the same.'
  );
}

export function aiStatus(config) {
  return {
    configured: config.ai.mock || Boolean(config.ai.apiKey),
    mock: config.ai.mock,
    model: config.ai.model,
    baseUrl: config.ai.baseUrl,
  };
}
