/** DEMO_MODE：内置模板 + 关键词匹配，生成完整可交互、localStorage 持久化的多文件产物。 */

import type { ArtifactFile } from './types.ts';
import { bundleFiles, inferTechStack } from './bundle.ts';

interface Template {
  id: string;
  keywords: string[];
  title: string;
  render: () => ArtifactFile[];
}

const COMMON_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"IBM Plex Sans",sans-serif;background:#f8f8f6;color:#141418;line-height:1.5;padding:28px 20px 60px}
.wrap{max-width:880px;margin:0 auto}
h1{font-size:26px;font-weight:700;letter-spacing:-.02em;margin-bottom:6px}
.sub{color:#6b6b76;font-size:14px;margin-bottom:22px}
.card{background:#fff;border:1px solid #e8e8e4;border-radius:14px;padding:20px;box-shadow:0 1px 2px rgba(12,12,12,.03);margin-bottom:16px}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
input,select,textarea{font:inherit;padding:10px 12px;border:1px solid #dcdcd6;border-radius:9px;background:#fff;color:#141418;outline:none}
input:focus,select:focus,textarea:focus{border-color:#425ce1;box-shadow:0 0 0 3px rgba(66,92,225,.12)}
button{font:inherit;cursor:pointer;border:1px solid #dcdcd6;background:#fff;color:#141418;border-radius:9px;padding:9px 14px;transition:.15s}
button:hover{border-color:#425ce1;color:#425ce1}
.btn-primary{background:#425ce1;border-color:#425ce1;color:#fff}
.btn-primary:hover{background:#3149c9;color:#fff}
.btn-danger:hover{border-color:#c9444a;color:#c9444a}
.badge{font-size:12px;padding:2px 8px;border-radius:999px;background:#ecf1ff;color:#425ce1}
.muted{color:#8a8a94;font-size:13px}
.empty{text-align:center;color:#9a9aa4;padding:32px 0;font-size:14px}
.list{list-style:none;margin-top:14px}
.list li{display:flex;align-items:center;gap:10px;padding:11px 4px;border-bottom:1px solid #f0f0ec}
.list li:last-child{border-bottom:none}
.spacer{flex:1}
.stat{display:flex;gap:18px;margin-bottom:18px;flex-wrap:wrap}
.stat .box{background:#fff;border:1px solid #e8e8e4;border-radius:12px;padding:12px 18px;min-width:110px}
.stat .num{font-size:24px;font-weight:700;color:#425ce1}
.stat .lbl{font-size:12px;color:#8a8a94}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}
.col{background:#f1f1ee;border-radius:12px;padding:12px;min-height:220px}
.col h3{font-size:13px;color:#55555f;margin-bottom:10px;padding:0 4px}
.item{background:#fff;border:1px solid #e8e8e4;border-radius:9px;padding:10px;margin-bottom:8px;font-size:14px}
.done{text-decoration:line-through;color:#9a9aa4}
`;

const LOGO_DATA_URL =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2NCIgaGVpZ2h0PSI2NCIgdmlld0JveD0iMCAwIDY0IDY0Ij48cmVjdCB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHJ4PSIxNiIgZmlsbD0iIzQyNWNlMSIvPjx0ZXh0IHg9IjMyIiB5PSI0NCIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMzQiIGZvbnQtd2VpZ2h0PSI3MDAiIGZpbGw9IiNmZmYiPkE8L3RleHQ+PC9zdmc+';

const BRAND_CSS = `
.brand{display:flex;align-items:center;gap:10px;margin-bottom:18px}
.brand img{width:26px;height:26px;border-radius:7px}
.brand span{font-size:13px;font-weight:600;color:#6b6b76}
`;

/** 将模板组装成浏览器可直接执行的多文件集合（index.html + css + js + image + README）。 */
function wrapFiles(title: string, body: string, script: string, description = ''): ArtifactFile[] {
  const indexHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeAttr(title)}</title>
<link rel="stylesheet" href="styles/main.css">
</head>
<body>
<div class="wrap">
<div class="brand"><img src="assets/logo.svg" alt="logo"><span>Mini Atoms</span></div>
${body}
</div>
<script src="js/app.js"></script>
</body>
</html>`;
  const mainCss = `${COMMON_CSS}\n${BRAND_CSS}`;
  const appJs = `(function(){
  function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
  function load(k,d){try{var s=localStorage.getItem(k);return s?JSON.parse(s):d}catch(e){return d}}
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  ${script}
})();`;
  const readme = `# ${title}

${description || `${title} — 由 Mini Atoms 生成的可交互应用，所有数据保存在浏览器本地。`}

## 技术栈
${inferTechStack([{ path: 'index.html', type: 'text', content: '' }, { path: 'styles/main.css', type: 'text', content: '' }, { path: 'js/app.js', type: 'text', content: '' }, { path: 'assets/logo.svg', type: 'image', content: LOGO_DATA_URL }]).map((t) => `- ${t}`).join('\n')}

## 文件结构
- \`index.html\` — 页面骨架与结构
- \`styles/main.css\` — 样式与响应式布局
- \`js/app.js\` — 交互逻辑与 localStorage 持久化
- \`assets/logo.svg\` — 品牌图标（data URL）
- \`README.md\` — 项目说明

## 运行
浏览器直接打开 \`index.html\` 即可，无需构建步骤。
`;
  return [
    { path: 'index.html', content: indexHtml, type: 'text' },
    { path: 'styles/main.css', content: mainCss, type: 'text' },
    { path: 'js/app.js', content: appJs, type: 'text' },
    { path: 'assets/logo.svg', content: LOGO_DATA_URL, type: 'image' },
    { path: 'README.md', content: readme, type: 'text' },
  ];
}

function escapeAttr(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

const todoTemplate = (): ArtifactFile[] => wrapFiles('任务清单', `
  <h1>任务清单</h1><p class="sub">添加、完成、筛选任务，数据自动保存在本地浏览器</p>
  <div class="stat"><div class="box"><div class="num" id="s-total">0</div><div class="lbl">全部</div></div>
  <div class="box"><div class="num" id="s-open">0</div><div class="lbl">进行中</div></div>
  <div class="box"><div class="num" id="s-done">0</div><div class="lbl">已完成</div></div></div>
  <div class="card"><div class="row"><input id="inp" placeholder="输入新任务，回车添加" style="flex:1;min-width:180px">
  <button class="btn-primary" id="add">添加</button></div>
  <div class="row" style="margin-top:12px"><button data-filter="all">全部</button><button data-filter="open">进行中</button><button data-filter="done">已完成</button><span class="spacer"></span><button class="btn-danger" id="clear">清除已完成</button></div>
  <ul class="list" id="list"></ul></div>`, `
  var KEY='mini_atoms_todos', items=load(KEY,[]), filter='all';
  var inp=document.getElementById('inp'), list=document.getElementById('list');
  function render(){
    save(KEY,items);
    document.getElementById('s-total').textContent=items.length;
    document.getElementById('s-open').textContent=items.filter(function(i){return !i.done}).length;
    document.getElementById('s-done').textContent=items.filter(function(i){return i.done}).length;
    var shown=items.filter(function(i){return filter==='all'||(filter==='done'?i.done:!i.done)});
    list.innerHTML = shown.length? shown.map(function(i){
      return '<li><input type="checkbox" data-toggle="'+i.id+'"'+(i.done?' checked':'')+'><span class="'+(i.done?'done':'')+'" style="flex:1">'+esc(i.text)+'</span><button class="btn-danger" data-del="'+i.id+'">删除</button></li>';
    }).join('') : '<li class="empty">暂无任务，添加一个吧</li>';
  }
  function add(){var t=inp.value.trim();if(!t)return;items.unshift({id:Date.now()+Math.random(),text:t,done:false});inp.value='';render();}
  document.getElementById('add').onclick=add;
  inp.onkeydown=function(e){if(e.key==='Enter')add()};
  list.onclick=function(e){
    var t=e.target, tg=t.getAttribute('data-toggle'), dl=t.getAttribute('data-del');
    if(tg){items.forEach(function(i){if(String(i.id)===tg)i.done=!i.done});render()}
    if(dl){items=items.filter(function(i){return String(i.id)!==dl});render()}
  };
  document.querySelectorAll('[data-filter]').forEach(function(b){b.onclick=function(){filter=b.getAttribute('data-filter');render()}});
  document.getElementById('clear').onclick=function(){items=items.filter(function(i){return !i.done});render()};
  render();
`);

const ledgerTemplate = (): ArtifactFile[] => wrapFiles('记账本', `
  <h1>记账本</h1><p class="sub">记录收支，自动汇总余额，数据保存在本地</p>
  <div class="stat"><div class="box"><div class="num" id="s-bal">¥0</div><div class="lbl">结余</div></div>
  <div class="box"><div class="num" id="s-in">¥0</div><div class="lbl">收入</div></div>
  <div class="box"><div class="num" id="s-out">¥0</div><div class="lbl">支出</div></div></div>
  <div class="card"><div class="row"><input id="desc" placeholder="备注" style="flex:2;min-width:140px">
  <input id="amt" type="number" placeholder="金额" style="width:120px">
  <select id="type"><option value="out">支出</option><option value="in">收入</option></select>
  <button class="btn-primary" id="add">记一笔</button></div>
  <ul class="list" id="list"></ul></div>`, `
  var KEY='mini_atoms_ledger', items=load(KEY,[]);
  function fmt(n){return '¥'+Number(n).toFixed(2)}
  function render(){
    save(KEY,items);
    var inc=0,out=0;items.forEach(function(i){if(i.type==='in')inc+=i.amount;else out+=i.amount});
    document.getElementById('s-in').textContent=fmt(inc);
    document.getElementById('s-out').textContent=fmt(out);
    document.getElementById('s-bal').textContent=fmt(inc-out);
    document.getElementById('list').innerHTML=items.length?items.map(function(i){
      return '<li><span class="badge">'+(i.type==='in'?'收入':'支出')+'</span><span style="flex:1">'+esc(i.desc)+'</span><strong style="color:'+(i.type==='in'?'#41a35d':'#c9444a')+'">'+(i.type==='in'?'+':'-')+fmt(i.amount)+'</strong><button class="btn-danger" data-del="'+i.id+'">删除</button></li>';
    }).join(''):'<li class="empty">还没有记录</li>';
  }
  document.getElementById('add').onclick=function(){
    var d=document.getElementById('desc').value.trim(), a=parseFloat(document.getElementById('amt').value);
    if(!d||!(a>0))return;
    items.unshift({id:Date.now()+Math.random(),desc:d,amount:a,type:document.getElementById('type').value});
    document.getElementById('desc').value='';document.getElementById('amt').value='';render();
  };
  document.getElementById('list').onclick=function(e){var dl=e.target.getAttribute('data-del');if(dl){items=items.filter(function(i){return String(i.id)!==dl});render()}};
  render();
`);

const pomodoroTemplate = (): ArtifactFile[] => wrapFiles('专注番茄钟', `
  <h1>专注番茄钟</h1><p class="sub">25 分钟专注 / 5 分钟休息，完成次数自动记录</p>
  <div class="card" style="text-align:center;padding:36px 20px">
  <div class="row" style="justify-content:center;margin-bottom:18px"><button data-mode="focus">专注 25m</button><button data-mode="break">休息 5m</button></div>
  <div id="clock" style="font-size:72px;font-weight:700;color:#425ce1;letter-spacing:-.03em;font-variant-numeric:tabular-nums">25:00</div>
  <p class="sub" id="status" style="margin:10px 0 22px">准备开始</p>
  <div class="row" style="justify-content:center"><button class="btn-primary" id="toggle">开始</button><button id="reset">重置</button></div></div>
  <div class="card"><div class="row"><span>今日完成番茄</span><span class="spacer"></span><span class="badge" id="count">0</span></div></div>`, `
  var KEY='mini_atoms_pomo', state=load(KEY,{count:0,date:new Date().toDateString()});
  if(state.date!==new Date().toDateString()){state={count:0,date:new Date().toDateString()}}
  var mode='focus', left=25*60, timer=null;
  function fmt(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
  function show(){document.getElementById('clock').textContent=fmt(left);document.getElementById('count').textContent=state.count}
  function stop(){clearInterval(timer);timer=null;document.getElementById('toggle').textContent='开始';document.getElementById('status').textContent='已暂停'}
  function start(){
    document.getElementById('toggle').textContent='暂停';document.getElementById('status').textContent=mode==='focus'?'专注中…':'休息中…';
    timer=setInterval(function(){
      left--;show();
      if(left<=0){stop();if(mode==='focus'){state.count++;save(KEY,state);document.getElementById('status').textContent='完成一个番茄！'}show()}
    },1000);
  }
  document.getElementById('toggle').onclick=function(){timer?stop():start()};
  document.getElementById('reset').onclick=function(){stop();left=mode==='focus'?25*60:5*60;show();document.getElementById('status').textContent='准备开始'};
  document.querySelectorAll('[data-mode]').forEach(function(b){b.onclick=function(){stop();mode=b.getAttribute('data-mode');left=mode==='focus'?25*60:5*60;show();document.getElementById('status').textContent='准备开始'}});
  show();
`);

const calculatorTemplate = (): ArtifactFile[] => wrapFiles('计算器', `
  <h1>计算器</h1><p class="sub">支持四则运算与键盘输入，历史记录保存在本地</p>
  <div class="card" style="max-width:360px"><div id="display" style="font-size:40px;font-weight:700;text-align:right;padding:16px 8px;color:#141418;overflow:hidden">0</div>
  <div class="grid" style="grid-template-columns:repeat(4,1fr)">${['C', '(', ')', '/', '7', '8', '9', '*', '4', '5', '6', '-', '1', '2', '3', '+', '0', '.', '=', '⌫'].map((k) => `<button data-k="${k}" class="${k === '=' ? 'btn-primary' : ''}">${k}</button>`).join('')}</div></div>
  <div class="card"><div class="row"><strong>历史</strong><span class="spacer"></span><button class="btn-danger" id="ch">清空</button></div><ul class="list" id="hist"></ul></div>`, `
  var KEY='mini_atoms_calc', hist=load(KEY,[]), expr='';
  var disp=document.getElementById('display');
  function show(){disp.textContent=expr||'0'}
  function renderHist(){document.getElementById('hist').innerHTML=hist.length?hist.map(function(h){return '<li style="justify-content:space-between"><span>'+esc(h.e)+'</span><strong>= '+esc(h.r)+'</strong></li>'}).join(''):'<li class="empty">暂无历史</li>'}
  function press(k){
    if(k==='C'){expr=''}
    else if(k==='⌫'){expr=expr.slice(0,-1)}
    else if(k==='='){try{var r=Function('"use strict";return ('+expr+')')();if(r===Infinity||r===-Infinity||isNaN(r))throw new Error();var res=String(Math.round(r*1e8)/1e8);hist.unshift({e:expr,r:res});hist=hist.slice(0,20);save(KEY,hist);expr=res;renderHist()}catch(err){expr='';disp.textContent='错误';return}}
    else{expr+=k}
    show();
  }
  document.querySelectorAll('[data-k]').forEach(function(b){b.onclick=function(){press(b.getAttribute('data-k'))}});
  document.addEventListener('keydown',function(e){var k=e.key;if(/^[0-9.+\\-*/()]$/.test(k)||k==='Enter'||k==='Backspace'){e.preventDefault();press(k==='Enter'?'=':k==='Backspace'?'⌫':k)}});
  document.getElementById('ch').onclick=function(){hist=[];save(KEY,hist);renderHist()};
  show();renderHist();
`);

const kanbanTemplate = (): ArtifactFile[] => wrapFiles('任务看板', `
  <h1>任务看板</h1><p class="sub">点击卡片在「待办 / 进行中 / 已完成」间流转，数据保存在本地</p>
  <div class="card"><div class="row"><input id="inp" placeholder="输入新卡片，回车添加" style="flex:1;min-width:180px"><button class="btn-primary" id="add">添加</button></div></div>
  <div class="grid" id="board"></div>`, `
  var KEY='mini_atoms_kanban', cols=['待办','进行中','已完成'], items=load(KEY,[]);
  function render(){
    save(KEY,items);
    document.getElementById('board').innerHTML=cols.map(function(c,ci){
      var cards=items.filter(function(i){return i.col===ci});
      return '<div class="col"><h3>'+c+' ('+cards.length+')</h3>'+cards.map(function(i){
        return '<div class="item"><div>'+esc(i.text)+'</div><div class="row" style="margin-top:8px"><button data-next="'+i.id+'">'+(ci<2?'推进 →':'重新打开')+'</button><button class="btn-danger" data-del="'+i.id+'">删除</button></div></div>';
      }).join('')+'</div>';
    }).join('');
  }
  function add(){var v=document.getElementById('inp').value.trim();if(!v)return;items.push({id:Date.now()+Math.random(),text:v,col:0});document.getElementById('inp').value='';render()}
  document.getElementById('add').onclick=add;
  document.getElementById('inp').onkeydown=function(e){if(e.key==='Enter')add()};
  document.getElementById('board').onclick=function(e){
    var nx=e.target.getAttribute('data-next'), dl=e.target.getAttribute('data-del');
    if(nx)items.forEach(function(i){if(String(i.id)===nx)i.col=(i.col+1)%3});
    if(dl)items=items.filter(function(i){return String(i.id)!==dl});
    render();
  };
  render();
`);

const landingTemplate = (): ArtifactFile[] => wrapFiles('产品落地页', `
  <h1>Nova Studio</h1><p class="sub">让每个想法快速成为可用的产品 · 一个可交互的落地页示例</p>
  <div class="card" style="background:linear-gradient(135deg,#425ce1,#7d9aff);color:#fff;border:none;padding:36px">
  <span class="badge" style="background:rgba(255,255,255,.2);color:#fff">新版本上线</span>
  <h2 style="font-size:32px;margin:14px 0 10px">Ideas in. Products out.</h2>
  <p style="opacity:.9;max-width:520px">从一句描述到可运行的应用，内置主题切换、预约表单与本地保存，试试下面的交互。</p>
  <div class="row" style="margin-top:22px"><button id="theme" style="border-color:#fff">切换主题</button><a href="#join" style="text-decoration:none"><button class="btn-primary" style="background:#fff;color:#425ce1;border-color:#fff">立即预约</button></a></div></div>
  <div class="grid" style="margin-bottom:16px"><div class="card"><h3>⚡ 极速生成</h3><p class="muted" style="margin-top:6px">一句话描述需求，即刻得到可交互原型。</p></div>
  <div class="card"><h3>🔒 本地优先</h3><p class="muted" style="margin-top:6px">你的每一次操作都自动保存在浏览器中。</p></div>
  <div class="card"><h3>🚀 一键分享</h3><p class="muted" style="margin-top:6px">生成即可发布为公开链接，随时展示。</p></div></div>
  <div class="card" id="join"><h2 style="font-size:20px;margin-bottom:12px">预约体验</h2>
  <div class="row"><input id="email" type="email" placeholder="your@email.com" style="flex:1;min-width:180px"><button class="btn-primary" id="sub">提交</button></div>
  <p class="muted" id="msg" style="margin-top:10px"></p><ul class="list" id="leads"></ul></div>`, `
  var KEY='mini_atoms_leads', leads=load(KEY,[]), dark=false;
  document.getElementById('theme').onclick=function(){dark=!dark;document.body.style.background=dark?'#141418':'#f8f8f6';document.body.style.color=dark?'#f5f5f2':'#141418';save('mini_atoms_theme',dark)};
  dark=load('mini_atoms_theme',false);if(dark)document.getElementById('theme').click();
  function render(){document.getElementById('leads').innerHTML=leads.map(function(l){return '<li><span>'+esc(l)+'</span><span class="badge">已预约</span></li>'}).join('')}
  document.getElementById('sub').onclick=function(){var e=document.getElementById('email').value.trim();if(!e||!/.+@.+\\..+/.test(e)){document.getElementById('msg').textContent='请输入有效邮箱';return}leads.unshift(e);save(KEY,leads);document.getElementById('email').value='';document.getElementById('msg').textContent='预约成功，已保存到本地';render()};
  render();
`);

const genericTemplate = (title: string): ArtifactFile[] => wrapFiles(title, `
  <h1 id="title"></h1><p class="sub">由迷你 Atoms 生成的可交互应用 · 数据自动保存在本地</p>
  <div class="card"><div class="row"><input id="inp" placeholder="输入内容，回车保存" style="flex:1;min-width:180px"><button class="btn-primary" id="add">保存</button></div>
  <ul class="list" id="list"></ul></div>`, `
  var KEY='mini_atoms_notes', notes=load(KEY,[]);
  document.getElementById('title').textContent=${JSON.stringify(title)};
  function render(){document.getElementById('list').innerHTML=notes.length?notes.map(function(n){return '<li><span style="flex:1">'+esc(n.text)+'</span><span class="muted">'+esc(n.time)+'</span><button class="btn-danger" data-del="'+n.id+'">删除</button></li>'}).join(''):'<li class="empty">还没有内容，添加第一条吧</li>'}
  function add(){var v=document.getElementById('inp').value.trim();if(!v)return;notes.unshift({id:Date.now()+Math.random(),text:v,time:new Date().toLocaleTimeString()});save(KEY,notes);document.getElementById('inp').value='';render()}
  document.getElementById('add').onclick=add;
  document.getElementById('inp').onkeydown=function(e){if(e.key==='Enter')add()};
  document.getElementById('list').onclick=function(e){var dl=e.target.getAttribute('data-del');if(dl){notes=notes.filter(function(n){return String(n.id)!==dl});save(KEY,notes);render()}};
  render();
`);

const TEMPLATES: Template[] = [
  // 顺序即同分时的优先级：特异词模板（看板/番茄/计算器）在前，泛词模板（待办/清单）在后，
  // 避免「做一个看板，卡片可以在待办…」这类 prompt 被泛词抢先。
  { id: 'kanban', keywords: ['看板', 'kanban', '任务板', 'trello'], title: '任务看板', render: kanbanTemplate },
  { id: 'pomodoro', keywords: ['番茄', '计时', '专注', '倒计时', 'pomodoro', 'timer'], title: '专注番茄钟', render: pomodoroTemplate },
  { id: 'calculator', keywords: ['计算器', '换算', '算数', 'calculator'], title: '计算器', render: calculatorTemplate },
  { id: 'ledger', keywords: ['记账', '账单', '预算', '收支', '费用', '财务', 'ledger', 'expense'], title: '记账本', render: ledgerTemplate },
  { id: 'landing', keywords: ['落地页', '官网', 'landing', '首页', '作品集', 'portfolio', '宣传', '介绍页'], title: '产品落地页', render: landingTemplate },
  { id: 'todo', keywords: ['待办', '任务清单', 'todo', '清单', 'to-do', '日程'], title: '任务清单', render: todoTemplate },
];

export function matchTemplateId(prompt: string): string {
  const p = (prompt || '').toLowerCase();
  // 按命中关键词数取最多者：避免「做一个看板，卡片可以在待办…之间流转」
  // 这类同时命中多个模板的 prompt 被数组顺序靠前的 todo 抢先匹配。
  let best: { id: string; hits: number } | null = null;
  for (const t of TEMPLATES) {
    const hits = t.keywords.filter((k) => p.includes(k.toLowerCase())).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { id: t.id, hits };
  }
  return best ? best.id : 'generic';
}

export function generateDemoFiles(prompt: string): { files: ArtifactFile[]; templateId: string } {
  const id = matchTemplateId(prompt);
  const tpl = TEMPLATES.find((t) => t.id === id);
  const title = tpl ? tpl.title : '我的应用';
  return { files: tpl ? tpl.render() : genericTemplate(title), templateId: id };
}

/** 兼容入口：返回多文件产物的运行时快照。 */
export function generateDemoHtml(prompt: string): { html: string; templateId: string } {
  const { files, templateId } = generateDemoFiles(prompt);
  return { html: bundleFiles(files), templateId };
}
