/* 分解练习：分组 + 讲解内容。fixes 是它纠正的常见错误（js/data/errors.js 的 id），两边互相链接。
 * view 选中时切换的视角 / purpose 目的 / steps 做法要点 / mistakes 练的时候常见的问题 / watch 看 3D 演示时注意什么。
 * 3D 动作在 js/scene3d/freestyle-drills.js（同一个 id）；没有 3D 动作的练习只显示文字。 */
(function (SC) {
  'use strict';
  SC.DRILLS = {
    freestyle: {
      groups: [
        { id: 'body', name: '腿和身体位置' },
        { id: 'breath', name: '换气' },
        { id: 'arm', name: '移臂' },
        { id: 'pull', name: '划水' }
      ],
      items: [
        {
          id: 'kickboard', group: 'body', name: '抓板打腿', views: ['side', 'under'], fixes: ['sinking-legs'],
          purpose: '练从髋发力、小幅快速的打腿，让下半身浮起来。',
          steps: ['双手扶板前伸，手臂放松伸直，脸入水呼气，头和脊柱一条线', '从髋发力，大腿带小腿，膝盖只微屈，脚背放松内扣', '幅度大约一个脚掌高，脚跟刚好打破水面，频率快而连续'],
          mistakes: ['抬头看前方：髋和腿马上下沉', '屈膝蹬水像骑自行车：小腿推水，没有推进', '幅度太大：脚打出水面太多，阻力变大'],
          watch: '侧面看脚跟：一直在水面附近上下，膝盖弯曲很小；身体从头到脚接近水平。',
          // 错误示范：variant = js/scene3d/freestyle-drills.js 里的 id
          // kind: 'focus' = 正确动作的特写（不是错误），speed = 切换时自动设的播放速度
          demos: [
            { id: 'whip', variant: 'kickboard:whip', kind: 'focus', name: '腿部特写 · 慢动作', view: 'legs', speed: 0.25,
              note: '鞭状打腿的顺序：大腿先往下压，这时膝盖还微屈，小腿和脚背落在后面；接着小腿和脚背像鞭梢一样甩下去，膝盖伸直；然后整条腿伸直往上抬。',
              legend: [['knee', '膝盖的轨迹'], ['toe', '脚尖的轨迹']],
              watch: '看下压阶段：前半段紫线（膝盖）先往下走，黄线（脚尖）几乎停着；后半段脚尖加速甩下去追上膝盖。整个上抬阶段膝盖都是直的。' },
            { id: 'relax', variant: 'kickboard:relax', name: '膝盖最弯时大腿放松', view: 'legs', speed: 0.25,
              bad: '膝盖弯到最大时大腿放松、不再往下压，膝盖反而往上走把腿伸直，小腿和脚背只往下带了一点，打腿浅、没有鞭打',
              good: '膝盖弯到最大时大腿继续往下压，小腿和脚背像鞭梢一样甩下去，膝盖在往下的过程中伸直',
              legend: [['knee', '膝盖的轨迹'], ['toe', '脚尖的轨迹']],
              watch: '下压一开始大腿就快速压下去，小腿停在上面，膝盖很快弯到 30° 以上；膝盖最弯之后：紫线（膝盖）往上折回，黄线（脚尖）只再往下走约 7 厘米，最深到水下约 27 厘米，正确动作约 40 厘米。大腿摆得不小，但力量没有传到脚上。和「腿部特写 · 慢动作」来回切换对比。' },
            { id: 'press', variant: 'kickboard:press', name: '压板含胸', view: 'side',
              bad: '肩膀紧、手臂往下压浮板，含胸，头和肩被顶起来，髋和腿往下沉，身体斜着',
              good: '肩膀放松，手只是轻轻扶在板上，胸口微微往下压，身体从头到脚接近水平',
              watch: '侧面看浮板和身体的连线：压板时浮板被压到水下，肩高髋低，腿斜着拖在后面。' },
            { id: 'knee', variant: 'kickboard:knee', name: '屈膝打腿', view: 'side',
              bad: '大腿几乎不动，膝盖往下掉、弯得很大，像骑自行车一样只用小腿往下踢',
              good: '从髋发力，大腿先往下带，膝盖只微屈，小腿和脚像鞭梢一样跟着甩下去',
              watch: '侧面看膝盖：错误动作膝盖弯到 60° 左右，大腿基本停住；正确动作膝盖弯曲很小，大腿一直在上下摆。' }
          ]
        },
        {
          id: 'side-kick', group: 'body', name: '侧身打腿', views: ['side', 'front'], fixes: ['low-rotation', 'head-lift', 'sinking-legs'],
          purpose: '练侧身时身体的平衡，以及只转头、不抬头的换气。',
          steps: ['一臂前伸，另一臂贴体侧，肩和髋一起侧转大约 75° 到 90°', '脸朝下呼气，需要吸气时只转头，嘴在水面吸气，一只泳镜留在水里', '吸完先把脸转回水里，身体保持侧着、不跟着翻', '前伸手掌心朝下，放在水面下 15 到 20 厘米，不往下压'],
          mistakes: ['转头吸气时抬头：前伸手往下压水撑头，腿跟着沉', '只转肩不转髋：身体扭着，髋和腿还平趴着', '身体侧不住，一换气就翻回平趴'],
          watch: '侧面看：肩和髋一起侧着，上侧的手贴在大腿上；转头吸气时身体不跟着翻，嘴刚好出水，下侧泳镜还在水里。切到正面看转头的幅度。'
        },
        {
          id: 'six-three-six', group: 'body', name: '6-3-6 换边打腿', views: ['front', 'top'], fixes: ['twist-rotation', 'low-rotation'],
          purpose: '练整体转体的节奏：肩和髋同时转，不扭腰。',
          steps: ['侧身打腿 6 次', '划 3 下换到另一侧，每一划肩和髋一起转', '另一侧侧身打腿 6 次，再划 3 下换回来'],
          mistakes: ['划水时上身先转、髋跟不上', '换边后身体停在平趴，没有转到侧面'],
          watch: '3D 演示制作中。'
        },
        {
          id: 'breathing', group: 'breath', name: '单侧换气（一镜一水）', views: ['front', 'side'], fixes: ['head-lift', 'press-down'],
          purpose: '练头跟着转体侧转换气，不抬头。',
          steps: ['换气侧的手推水时，头跟着身体转体侧转', '一只泳镜留在水里，眼睛看侧面，嘴在头部前方形成的波谷里吸气', '吸完先转头回水里，再让移臂的手入水', '前手保持向前伸，等头转回来再抱水'],
          mistakes: ['下巴往前抬：两只泳镜都出水，腿下沉', '转头过多，脸朝向天花板或脚的方向', '换气时前手往下压水撑头'],
          watch: '正面看泳镜：吸气时上侧泳镜出水、下侧泳镜贴着水面或在水里，头没有抬起来。'
        },
        {
          id: 'fingertip-drag', group: 'arm', name: '指尖拖水（拉链式）', views: ['top', 'front'], fixes: ['shoulder-strain', 'cross-over'],
          purpose: '练放松的高肘移臂，手沿身体侧面往前，不越过中线。',
          steps: ['出水后肘先走，肘带着前臂和手往前', '指尖贴着水面，沿身体侧面往前拖', '手在肩的延长线上入水'],
          mistakes: ['手臂伸直从侧面大幅度抡过来', '肘先掉下去，手比肘高', '入水点跑到头前方的中线上'],
          watch: '3D 演示制作中。'
        },
        {
          id: 'catch-up', group: 'arm', name: '追赶式', views: ['side', 'top'], fixes: ['press-down', 'cross-over'],
          purpose: '练入水后先向前延伸、不急着压水，也让入水点对准肩线。',
          steps: ['前手伸直等着，后手入水到前手旁边，前手才开始划', '入水后手往前送，掌心朝下但不发力', '两手入水点都在各自肩的延长线上'],
          mistakes: ['前手等的时候往下沉、压水', '后手入水交叉到另一侧'],
          watch: '3D 演示制作中。'
        },
        {
          id: 'single-arm', group: 'pull', name: '单臂划', views: ['side', 'under'], fixes: ['dropped-elbow', 'short-pull', 'press-down'],
          purpose: '练高肘抓水，并且一直推到大腿旁才出水。',
          steps: ['另一臂前伸不动，只用一只手划', '向划水的一侧换气', '入水后先伸展，再屈腕、高肘抱水，一直推到大腿旁才出水'],
          mistakes: ['肘先往后拉，手和前臂没有对着水（拖肘）', '推到腰就出水'],
          watch: '3D 演示制作中。'
        },
        {
          id: 'fist', group: 'pull', name: '握拳游', views: ['under', 'side'], fixes: ['dropped-elbow'],
          purpose: '没有手掌，逼着用前臂抓水；再张开手游，感受抓水的面积。',
          steps: ['握拳正常游 25 米', '抱水时前臂尽早竖起来对着水', '张开手再游 25 米，对比感觉'],
          mistakes: ['握拳后划得更快、更乱，前臂还是没有对着水'],
          watch: '3D 演示制作中。'
        },
        {
          id: 'thumb-thigh', group: 'pull', name: '摸大腿', views: ['side', 'under'], fixes: ['short-pull'],
          purpose: '练推水做完整，不提前出水。',
          steps: ['每一划都推到拇指擦过大腿再出水', '推水时手加速往后，不往上撩'],
          mistakes: ['为了摸大腿把手往上抬，掌心朝上撩水'],
          watch: '3D 演示制作中。'
        }
      ]
    }
  };
})(window.SwimCoach);
