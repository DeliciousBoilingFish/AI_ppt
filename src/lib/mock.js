function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function outlineTitles(topic, audience, pageCount) {
  const who = audience || "听众";
  const templates = [
    topic,
    `为什么现在要讨论${topic}`,
    `${who}最关心的三个问题`,
    `${topic}的核心判断`,
    "可以马上推进的做法",
    "节奏、分工与资源",
    "风险、边界与应对",
    `给${who}的结论`,
    "下一步行动清单",
    "讨论时可以追问的问题",
  ];
  return templates.slice(0, pageCount);
}

function pageBullets(index, total, topic, audience, extra, title) {
  const who = audience || "听众";
  const focus = extra || `${topic}需要先对齐目标和约束`;

  if (index === 0) {
    return [`主题：${topic}`, `面向：${who}`, focus.slice(0, 36)];
  }

  const banks = [
    [
      `夜间和高峰之外，${topic}同样影响日常出行体验`,
      `${who}需要先看到问题规模，而不是直接进入方案`,
      `如果不处理，等待时间和换乘成本会继续上升`,
      `本次说明只覆盖可在现有条件下推进的范围`,
    ],
    [
      `${who}首先关心投入之后能不能被看见效果`,
      `其次关心对现有线路、人员和预算的冲击`,
      `还需要明确哪些承诺可以在本季度兑现`,
      `现场决策最好落到责任人和时间点`,
    ],
    [
      `${topic}应先补齐最痛的缺口，再谈全面铺开`,
      `优先保障刚需时段，而不是平均分配运力`,
      `${focus}`,
      `用可核对的指标判断是否值得继续加码`,
    ],
    [
      `先做小范围试点，验证客流和投诉变化`,
      `把班次、换乘和信息告知放在同一张时间表上`,
      `对一线人员给出可执行的操作说明`,
      `试点结束后再决定是否扩大覆盖`,
    ],
    [
      `第一个月完成现状核对和试点线路选择`,
      `第二个月上线调整，并固定每周复盘`,
      `运营、调度和对外沟通要指定接口人`,
      `预留应急运力，避免调整当天出现断档`,
    ],
    [
      `客流估计偏差可能导致班次过密或过疏`,
      `跨部门协同不畅会拖慢信息发布`,
      `对外承诺超出执行能力时，应主动收窄范围`,
      `出现异常时优先恢复基本服务，再解释原因`,
    ],
    [
      `${topic}的目标是让${who}看到稳定、可执行的改进`,
      `先解决最影响体验的时段和节点`,
      `用试点数据决定后续投入，而不是一次铺开`,
      `会后确认责任分工和下一次复盘时间`,
    ],
    [
      `确认试点范围、负责人和开始日期`,
      `列出需要其他部门配合的事项`,
      `约定两周后回看第一批运行数据`,
      `把未决问题单独记下来，避免散落在讨论里`,
    ],
    [
      `现有数据是否足够支撑这次判断`,
      `如果资源只能保一项，应该先保哪一项`,
      `哪些风险必须在上线前关闭`,
      `怎样向公众解释这次调整`,
    ],
  ];

  if (index === total - 1) {
    return banks[6];
  }
  return banks[Math.min(index - 1, banks.length - 1)];
}

function pageNotes(index, total, topic, audience, extra, title) {
  const who = audience || "听众";
  const extraText = extra.replace(/[。.!！？?]+$/u, "");
  const extraSentence = extraText ? `补充背景是：${extraText}。` : "";

  if (index === 0) {
    return `各位好。今天围绕「${topic}」做一次简短说明，对象是${who}。${extraSentence}我会先交代结构，再按页展开，最后留下需要当场确认的事项。`;
  }

  if (index === total - 1) {
    return `最后收束到「${title}」。请${who}记住三件事：先处理最痛的缺口，用试点验证效果，并明确下一步责任人。${extraSentence}如果没有异议，我们就按这个节奏推进。`;
  }

  return `这一页讲「${title}」。先给出本页结论，再按屏幕上的要点展开。面向${who}时，尽量用具体场景说明，不停留在口号。${extraSentence}讲完后稍作停顿，确认大家是否跟上。`;
}

function maybeFailOnce(kind) {
  if (!import.meta.env.DEV) return;
  const fail = new URLSearchParams(window.location.search).get("fail");
  if (fail !== kind && fail !== "1") return;
  const key = `ai-ppt-fail-${kind}`;
  if (sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, "1");
  throw new Error(kind === "outline" ? "大纲生成失败，请重试。" : "整份生成失败，请重试。");
}

export async function mockComplete({ kind, topic, audience, extra, pageCount, outline }) {
  await wait(kind === "outline" ? 900 : 1400);
  maybeFailOnce(kind);

  if (kind === "outline") {
    const titles = outlineTitles(topic, audience, pageCount);
    return {
      pages: titles.map((title, index) => ({
        title,
        intent:
          index === 0
            ? "开场，交代主题与对象"
            : index === titles.length - 1
              ? "收束观点并给出行动"
              : `展开第 ${index + 1} 个论述层次`,
      })),
    };
  }

  return {
    pages: outline.map((item, index) => ({
      title: item.title,
      bullets: pageBullets(index, outline.length, topic, audience, extra, item.title),
      notes: pageNotes(index, outline.length, topic, audience, extra, item.title),
    })),
  };
}
