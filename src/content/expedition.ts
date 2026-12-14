export const levels = [
  { id:'plain', name:'平原 · 麦田新镇', medal:'沃野守护者', reserve:'基本农田', color:'#d6ad50',
    tip:'金黄麦田禁止建设。沿已有街道两侧填充住宅，减少新增路面。先在西岸为居民建学校和商铺。' },
  { id:'ridge', name:'山地 · 峡谷双城', medal:'山谷筑桥师', reserve:'陡坡岩壁', color:'#796f67',
    tip:'灰色山脊不能施工。先建市心桥，再让东岸居民通过桥梁共享西岸的岗位和学校。' },
  { id:'snow', name:'雪原 · 暖冬街坊', medal:'暖冬设计师', reserve:'冰裂带', color:'#6697b6',
    tip:'避开蓝灰冰裂带。在住宅附近集中设置商铺和学校，所有入住家庭沿路到两者都要在 7 步内。' },
  { id:'rain', name:'多雨 · 云泽水城', medal:'海绵城市规划师', reserve:'蓄洪湿地', color:'#368d80',
    tip:'青绿湿地留给洪水。两岸各建一座公园，至少一格紧贴河岸缓冲带，给雨水留出渗透空间。' },
] as const;
export type Level = typeof levels[number];
export const FIELD_SIZE = 52;
export let expedition: Level | undefined;
export function selectField(level: Level) { expedition = level; }

export function protectedZone(x:number,y:number,level:Level) {
  // Keep the three surveyed bridge approaches and the starter village clear.
  if ((y===8 || y===20 || y===30) && x>=16 && x<=21) return false;
  if (x>=6 && x<=16 && y>=16 && y<=24) return false;
  if (x>=21 && x<=33 && y>=16 && y<=24) return false;
  switch(level.id) {
    case 'plain': return (x%15<6 && y%16<8) || (x>=10 && x<=15 && y>=11 && y<15);
    case 'ridge': return Math.abs(x-6-4*Math.sin(y*.24))<2.6 ||
      Math.abs(x-29-6*Math.sin(y*.21))<3 || Math.abs(x-45+4*Math.sin(y*.27))<3;
    case 'snow': return Math.abs(y-12-3*Math.cos(x*.34))<1.6 ||
      Math.abs(y-31-5*Math.sin(x*.27))<2 || Math.abs(x-42+5*Math.sin(y*.3))<1.8;
    case 'rain': return Math.sin(x*.43+y*.16)+Math.cos(y*.49-x*.14)>1.16 ||
      (y>34 && Math.abs(x-20)<10);
  }
}
