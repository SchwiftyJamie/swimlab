/* 泳姿教学内容。时间用"周期比例 frac"(0~1)，乘以场景的 duration 得到秒数。
 * 若 3D 场景返回 phases，则以场景的时间为准，文字仍取自这里。 */
(function (SC) {
  'use strict';

  SC.STROKES = [
    {
      id: 'freestyle',
      name: '自由泳',
      en: 'Freestyle',
      available: true,
      defaultDuration: 1.4,
      summary: '以右臂为主线拆解一个完整划臂周期（左臂相差半个周期）。六次打腿，每个周期向右侧换气一次。',
      phases: [
        {
          id: 'entry', frac: 0.00, name: '入水伸展',
          cue: '指尖先入水，手臂向前伸直，身体同侧转动。',
          tips: ['入水点在肩线延长线上，不越过身体中线', '指尖→手腕→手肘依次入水', '入水后继续向前伸，借转体延长划距'],
          errors: ['手越过中线交叉入水，导致身体左右摆', '手掌拍水，带入气泡', '入水后立刻下压，没有伸展']
        },
        {
          id: 'catch', frac: 0.18, name: '抱水',
          cue: '手腕微屈、手掌转向后方，开始抱住水。',
          tips: ['先屈腕再屈肘，前臂尽早垂直于水流', '肘部保持高位，不要先往下掉', '动作要慢而稳，感受水的阻力'],
          errors: ['直臂下压，把身体往上推而不是往前推', '掉肘：肘先于手往下沉', '抱水太急，手在水中打滑']
        },
        {
          id: 'pull', frac: 0.34, name: '划水',
          cue: '肘部高位，前臂和手掌像一支桨向后划。',
          tips: ['肘角约 90°~110°', '手在身体下方沿中线附近向后', '核心带动转体，力从背阔肌发出'],
          errors: ['手划到身体外侧，力量分散', '肘角过直或过弯', '只靠手臂力量，躯干不转']
        },
        {
          id: 'push', frac: 0.43, name: '推水吸气',
          cue: '手加速向后推至大腿旁；同时随身体转动顺势转头，一侧泳镜留在水中吸气。',
          tips: ['推水是全程最快的部分，手掌始终朝后，推到大腿侧', '同侧髋随推水向上转出，头跟着转体转出水面', '吸气时一只眼睛仍在水下；水下用鼻子持续呼气，出水只需吸'],
          errors: ['推水没推完就提前出水', '手掌朝上把水往上撩，或推水时减速', '抬头吸气导致下肢下沉', '转头过度，或在水下憋气、出水时来不及换气']
        },
        {
          id: 'exit', frac: 0.56, name: '出水',
          cue: '肘部先出水，手顺势从大腿旁提出。',
          tips: ['以肘带手，放松前臂', '出水时小指一侧先出', '借转体让肩自然离开水面'],
          errors: ['手掌向上把水挑起', '肩部僵硬，用力把手拔出']
        },
        {
          id: 'recovery', frac: 0.70, name: '移臂',
          cue: '高肘、放松，手贴近水面向前摆。',
          tips: ['肘部是最高点，前臂下垂放松', '手经过肩旁时贴近水面', '移臂轨迹在身体侧方，不要甩大圈'],
          errors: ['直臂大圈甩臂，带动身体左右扭', '移臂太高或太紧张', '手向身体中线摆过去']
        },
        {
          id: 'kick', frac: null, name: '打腿（全程）',
          cue: '六次打腿：每个划臂周期每条腿各打三次。',
          tips: ['从髋部发力，膝盖微屈后自然伸直', '脚踝放松，脚背绷直略内扣', '幅度约 30~40 厘米，不要超出身体投影'],
          errors: ['屈膝过大像"骑车"', '脚踝僵硬，脚背勾起', '幅度太大，增加阻力']
        }
      ]
    },
    { id: 'breaststroke', name: '蛙泳', en: 'Breaststroke', available: false },
    { id: 'backstroke', name: '仰泳', en: 'Backstroke', available: false },
    { id: 'butterfly', name: '蝶泳', en: 'Butterfly', available: false }
  ];

  SC.getStroke = function (id) {
    for (var i = 0; i < SC.STROKES.length; i++) if (SC.STROKES[i].id === id) return SC.STROKES[i];
    return null;
  };

  /* 视角、显示模式（与 INTERFACE.md 一致） */
  SC.VIEWS = [
    { id: 'side', name: '侧面' },
    { id: 'under', name: '水下' },
    { id: 'front', name: '正面' },
    { id: 'top', name: '俯视' },
    { id: 'free', name: '自由' }
  ];
  SC.DISPLAYS = [
    { id: 'full', name: '人偶+水面' },
    { id: 'body', name: '仅人偶' },
    { id: 'clay', name: '素模' }
  ];
  SC.SPEEDS = [0.125, 0.25, 0.5, 1];
})(window.SwimCoach);
