"use strict";
/* 小黑书 BlackBook — 纯静态 PWA
   数据: GitHub 公开 API(免登录) + 内置种子(data/seed.js, 同样来自公开 API)
   本地: 收藏/快照/实验只存 localStorage, 不上传, 不执行任何外部仓库代码 */
const CATEGORIES = ["全部", "免费平替", "赛博玩具", "打工人外挂", "黑科技AI", "电商与数据"];
const CAT_QUERIES = {
  "免费平替": "topic:self-hosted stars:>8000",
  "赛博玩具": "topic:creative-coding stars:>3000",
  "打工人外挂": "topic:automation stars:>8000",
  "黑科技AI": "topic:llm stars:>10000",
  "电商与数据": "topic:ecommerce stars:>3000"
};
const TOPIC_ZH = {ai:"AI",llm:"大模型",chatgpt:"AI 对话","image-generation":"AI 生图",pdf:"PDF 处理",
  automation:"自动化",ecommerce:"电商",crm:"客户管理",database:"数据库",dashboard:"数据看板",
  analytics:"数据分析",notes:"笔记",photo:"照片管理",video:"视频处理",music:"音乐",selfhosted:"自建服务",
  "self-hosted":"自建服务",productivity:"效率工具",backup:"备份",password:"密码管理",finance:"记账理财",
  "creative-coding":"创意编程","3d":"3D 创作",game:"小游戏",downloader:"下载",ocr:"文字识别",
  rag:"知识库问答",agent:"AI 智能体",workflow:"工作流",spreadsheet:"表格",calendar:"日历",email:"邮件"};
const STORE_KEY = "blackbook:v1";
const $ = (s, el=document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const todayStr = (d=new Date()) => d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const fmtNum = n => n >= 10000 ? (n/10000).toFixed(1).replace(/\.0$/,"")+"万" : String(n);
const fmtDate = iso => iso ? iso.slice(0,10) : "—";

/* ---------------- 本地存储 ---------------- */
let store = loadStore();
function loadStore(){
  try{ const s = JSON.parse(localStorage.getItem(STORE_KEY)); if(s && s.v===1) return s; }catch(e){}
  return {v:1, favorites:[], favRepos:{}, snapshots:{}, firstSeen:{}, experiments:{}, cache:null, batch:0};
}
function saveStore(){ try{ localStorage.setItem(STORE_KEY, JSON.stringify(store)); }catch(e){ toast("本地存储空间不足，备份导出后清理一下"); } }

/* ---------------- 仓库池: 种子 + API 缓存, 按 id 去重 ---------------- */
let pool = new Map();
function mergeRepo(r, sourceDate){
  const old = pool.get(r.id);
  if(old){
    const keep = old.curated ? old : r;                 // 人工解读优先保留
    pool.set(r.id, {...r, ...pickCurated(keep), stars:r.stars, forks:r.forks, pushedAt:r.pushedAt,
      description:r.description||old.description, homepage:r.homepage||old.homepage,
      categories:[...new Set([...(old.categories||[]), ...(r.categories||[])])]});
  } else pool.set(r.id, r);
  if(!store.firstSeen[r.id]) store.firstSeen[r.id] = sourceDate || todayStr();
  recordSnapshot(r.id, r.stars, sourceDate || todayStr());
}
function pickCurated(r){ return r.curated ? {curated:true,title:r.title,pitch:r.pitch,barrier:r.barrier,limit:r.limit} : {}; }
function recordSnapshot(id, stars, date){
  const arr = store.snapshots[id] || (store.snapshots[id]=[]);
  const ex = arr.find(s=>s.date===date);
  if(ex) ex.stars = stars; else arr.push({date, stars});
  arr.sort((a,b)=>a.date<b.date?-1:1);
  if(arr.length>90) store.snapshots[id]=arr.slice(-90);
}
/* 只有存在不同日期的两个快照才有涨星依据 */
function growthOf(id){
  const arr = store.snapshots[id]||[];
  if(arr.length<2) return null;
  const last = arr[arr.length-1];
  const prev = [...arr].reverse().find(s=>s.date<last.date);
  if(!prev) return null;
  return {delta:last.stars-prev.stars, from:prev.date, to:last.date};
}
function initPool(){
  pool = new Map();
  const seed = window.BLACKBOOK_SEED || {repos:[], fetchedAt:null};
  const seedDate = seed.fetchedAt ? seed.fetchedAt.slice(0,10) : todayStr();
  seed.repos.forEach(r=>mergeRepo(r, seedDate));
  if(store.cache && store.cache.repos){
    const d = (store.cache.fetchedAt||"").slice(0,10) || todayStr();
    store.cache.repos.forEach(r=>mergeRepo(r, d));
  }
  Object.values(store.favRepos).forEach(r=>{ if(!pool.has(r.id)) mergeRepo(r, store.firstSeen[r.id]); });
  saveStore();
}

/* ---------------- 自动初筛解读(非人工精选时, 明确标注) ---------------- */
function autoInterpret(r){
  const topics = (r.topics||[]).map(t=>TOPIC_ZH[t]).filter(Boolean);
  const what = topics.length ? topics.slice(0,2).join("与") : (r.categories||["开源工具"])[0];
  const pitch = `它能替我把「${what}」这件事搬到自己手里，先免费试再决定要不要为同类服务花钱。`;
  const barrier = r.homepage ? "低-中 · 有官网/演示可先看" :
    ["JavaScript","TypeScript","Python"].includes(r.language) ? "中 · 多半要装环境跑起来" : "中-高 · 先读 README 确认安装方式";
  const limit = r.archived ? "仓库已被作者归档，不再更新，慎入。" :
    r.license==="未标注" ? "仓库未标注许可证，商用前必须先向作者确认授权。" :
    !r.homepage ? "没有官网或在线演示，只能看 README 和截图判断是否适合自己。" :
    "这是自动初筛卡片，真实短板要看 Issues 和最近提交再判断。";
  return {title:r.name, pitch, barrier, limit, auto:true};
}
function view(r){ return r.curated ? r : {...r, ...autoInterpret(r)}; }

/* ---------------- GitHub 公开 API ---------------- */
function apiRepo(d, category){
  return {id:d.id, fullName:d.full_name, name:d.name, owner:d.owner.login, avatar:d.owner.avatar_url,
    url:d.html_url, description:d.description||"", stars:d.stargazers_count, forks:d.forks_count,
    language:d.language||"—", license:(d.license&&d.license.spdx_id)||"未标注", topics:d.topics||[],
    createdAt:d.created_at, pushedAt:d.pushed_at, homepage:d.homepage||"", archived:!!d.archived,
    categories:category?[category]:[]};
}
async function ghSearch(q, perPage=12){
  const url = "https://api.github.com/search/repositories?q="+encodeURIComponent(q)+
    "&sort=stars&order=desc&per_page="+perPage;
  const resp = await fetch(url, {headers:{"Accept":"application/vnd.github+json"}});
  if(resp.status===403 || resp.status===429) throw new Error("rate");
  if(!resp.ok) throw new Error("http"+resp.status);
  const data = await resp.json();
  return data.items||[];
}
let refreshing = false;
async function refreshFromGitHub(manual){
  if(refreshing) return;
  const cacheAge = store.cache ? Date.now()-new Date(store.cache.fetchedAt).getTime() : Infinity;
  if(!manual && cacheAge < 6*3600*1000) return;               // 6 小时内不重复拉, 省配额
  refreshing = true; setStatus("正在从 GitHub 拉最新仓库…");
  const fetched = [];
  try{
    for(const cat of Object.keys(CAT_QUERIES)){
      const items = await ghSearch(CAT_QUERIES[cat]);
      items.forEach(d=>fetched.push(apiRepo(d, cat)));
    }
    const dedup = [...new Map(fetched.map(r=>[r.id,r])).values()];
    dedup.forEach(r=>mergeRepo(r, todayStr()));
    store.cache = {fetchedAt:new Date().toISOString(), repos:dedup};
    saveStore(); renderFeed();
    setStatus(`已更新 · GitHub 公开 API · ${new Date().toLocaleString("zh-CN",{hour12:false})} · 共 ${pool.size} 个去重仓库`);
    if(manual) toast("刷新完成");
  }catch(e){
    const msg = e.message==="rate"
      ? "GitHub 免登录配额暂时用完了（每小时有限额），先看本地已有卡片，稍后再刷新。"
      : "拉取失败（网络或 GitHub 异常），先看本地已有卡片。";
    setStatus(msg, true); if(manual) toast(msg);
  }finally{ refreshing=false; }
}

/* ---------------- 首页: 分类 / 排序 / 换一批 ---------------- */
let curCat = "全部", curSort = "smart";
function hashSeed(id, batch){ let h = id*2654435761 + batch*40503; h ^= h>>13; return (h>>>0)/4294967295; }
function smartScore(r){
  const favCats = new Set([...store.favorites].flatMap(id=>(pool.get(id)||{}).categories||[]));
  let s = Math.log10(r.stars+10)*22;
  const pushDays = (Date.now()-new Date(r.pushedAt).getTime())/86400000;
  s += Math.max(0, 18 - pushDays/12);                          // 最近还在更新的加分
  if((r.categories||[]).some(c=>favCats.has(c))) s += 14;     // 和收藏兴趣相关
  if(String(view(r).barrier).startsWith("低")) s += 8;
  const g = growthOf(r.id); if(g && g.delta>0) s += Math.min(15, Math.log10(g.delta+1)*6);
  s += hashSeed(r.id, store.batch)*26;                         // 换一批 = 换随机种子
  return s;
}
function sortedRepos(){
  let list = [...pool.values()].filter(r=>curCat==="全部" || (r.categories||[]).includes(curCat));
  const by = {
    smart:(a,b)=>smartScore(b)-smartScore(a),
    new:(a,b)=>(store.firstSeen[b.id]||"").localeCompare(store.firstSeen[a.id]||"") || b.stars-a.stars,
    pushed:(a,b)=>String(b.pushedAt).localeCompare(String(a.pushedAt)),
    stars:(a,b)=>b.stars-a.stars,
    growth:(a,b)=>{ const ga=growthOf(a.id), gb=growthOf(b.id);
      if(ga&&gb) return gb.delta-ga.delta; if(ga) return -1; if(gb) return 1; return b.stars-a.stars; }
  };
  return list.sort(by[curSort]||by.smart);
}
function cardHTML(r){
  const v = view(r), g = growthOf(r.id), fav = store.favorites.includes(r.id);
  const variant = "v"+(r.id%3);
  return `<article class="card" data-open="${r.id}" tabindex="0" role="button" aria-label="${esc(v.title)}">
    <div class="cover ${variant}">
      <div class="kicker">${esc((r.categories||[])[0]||"开源发现")} · ${esc(r.language)}</div>
      <div class="cover-title">${esc(v.title)}</div>
      <div class="cover-repo">${esc(r.fullName)}</div>
    </div>
    <div class="card-body">
      <p class="pitch">${esc(v.pitch)}</p>
      <div class="meta-row">
        <img src="${esc(r.avatar)}" alt="" loading="lazy" onerror="this.remove()">
        <span>${esc(r.owner)}</span>
        <span class="star">★ ${fmtNum(r.stars)}</span>
        ${g?`<span class="growth">快照净增 ${g.delta>=0?"+":""}${g.delta}</span>`:""}
        <span>推送 ${fmtDate(r.pushedAt)}</span>
      </div>
      <div class="tags">${(r.categories||[]).map(c=>`<span class="tag cat">${esc(c)}</span>`).join("")}
        ${(r.topics||[]).slice(0,2).map(t=>`<span class="tag">#${esc(t)}</span>`).join("")}</div>
      <p class="barrier"><b>门槛</b> ${esc(v.barrier)}</p>
      <p class="limit">局限：${esc(v.limit)}</p>
      ${v.auto?`<p class="auto-note">自动初筛卡片，未经人工核实，先看详情再决定。</p>`:""}
      <div class="card-foot"><button type="button" class="fav-btn ${fav?"on":""}" data-fav="${r.id}"
        aria-label="${fav?"取消收藏":"收藏"}">${fav?"♥":"♡"}</button></div>
    </div></article>`;
}
function renderInto(el, list){
  const cols = [[],[]];
  list.forEach((r,i)=>cols[i%2].push(cardHTML(r)));
  el.innerHTML = cols.map(c=>`<div class="col">${c.join("")}</div>`).join("");
}
function renderFeed(){
  const list = sortedRepos();
  renderInto($("#feed"), list);
  $("#feedEmpty").hidden = list.length>0;
  updateFavBadge();
}
function setStatus(msg, isErr){
  const el = $("#statusLine"); el.textContent = msg; el.classList.toggle("err", !!isErr);
}

/* ---------------- 详情(返回保留滚动位置) ---------------- */
let savedScroll = 0, detailId = null;
function openDetail(id){
  const r = pool.get(id); if(!r) return;
  detailId = id; savedScroll = window.scrollY;
  const v = view(r), g = growthOf(id), fav = store.favorites.includes(id);
  const snaps = store.snapshots[id]||[];
  $("#detailInner").innerHTML = `
    <div class="detail-top"><button type="button" class="back-btn" data-close>‹ 返回</button>
      <button type="button" class="fav-btn ${fav?"on":""}" data-fav="${id}" aria-label="收藏">${fav?"♥":"♡"}</button></div>
    <div class="cover v${id%3}" style="min-height:130px">
      <div class="kicker">${esc((r.categories||[]).join(" / ")||"开源发现")} · ${esc(r.language)}</div>
      <div class="cover-title" style="font-size:27px">${esc(v.title)}</div>
      <div class="cover-repo">${esc(r.fullName)}</div>
    </div>
    <div class="detail-body">
      <p class="pitch">${esc(v.pitch)}</p>
      ${r.description?`<p style="color:var(--gray)">${esc(r.description)}</p>`:""}
      <div class="stat-grid">
        <div class="stat"><div class="num">★ ${fmtNum(r.stars)}</div><div class="lbl">星标总数</div></div>
        <div class="stat"><div class="num">${fmtNum(r.forks)}</div><div class="lbl">Fork</div></div>
        <div class="stat"><div class="num">${g?((g.delta>=0?"+":"")+g.delta):"—"}</div>
          <div class="lbl">${g?`快照净增 ${g.from.slice(5)}→${g.to.slice(5)}`:"暂无对比快照"}</div></div>
      </div>
      <p class="kv"><b>上手门槛</b>${esc(v.barrier)}</p>
      <p class="kv"><b>真实局限</b>${esc(v.limit)}</p>
      <p class="kv"><b>许可证</b>${esc(r.license)}${r.archived?" · 已归档":""}</p>
      <p class="kv"><b>最近推送</b>${fmtDate(r.pushedAt)}　<b style="min-width:auto">创建</b>${fmtDate(r.createdAt)}</p>
      <p class="kv"><b>收录日期</b>${esc(store.firstSeen[id]||"—")}</p>
      ${v.auto?`<p class="auto-note">这张是自动初筛卡片：中文解读由话题标签生成，局限来自许可证/官网等公开字段，未经人工核实。</p>`:""}
      <h3 class="section-title">星标快照(本机记录)</h3>
      ${snaps.length?`<ul class="snap-list">${snaps.map(s=>`<li>${s.date}：★ ${s.stars.toLocaleString()}</li>`).join("")}</ul>
        <p style="font-size:12.5px;color:var(--gray)">${g?`区间净增 ${g.delta>=0?"+":""}${g.delta}（${g.from} → ${g.to}），由以上两个真实快照相减得到。`:"只有一个日期的快照，暂无对比依据，不显示涨星。"}</p>`
        :`<p style="color:var(--gray)">暂无快照。</p>`}
      ${(r.topics||[]).length?`<div class="tags">${r.topics.map(t=>`<span class="tag">#${esc(t)}</span>`).join("")}</div>`:""}
      <div class="link-row">
        <a class="link-btn primary" href="${esc(r.url)}" target="_blank" rel="noopener">去 GitHub 看仓库</a>
        ${r.homepage?`<a class="link-btn" href="${esc(r.homepage)}" target="_blank" rel="noopener">官网/演示</a>`:""}
        <button type="button" class="link-btn" data-fav="${id}">${fav?"取消收藏":"收藏它"}</button>
      </div>
      <div class="safety">安全提醒：小黑书只展示公开信息，<b>不会自动下载或运行</b>这个仓库的任何代码。决定试用前，请先看 README、许可证与最近提交；安装与否由你本人决定。</div>
    </div>`;
  $("#detail").hidden = false;
  $("#detail").scrollTop = 0;
  document.body.style.overflow = "hidden";
}
function closeDetail(){
  $("#detail").hidden = true; detailId = null;
  document.body.style.overflow = "";
  window.scrollTo(0, savedScroll);                              // 回到刷到的位置
}

/* ---------------- 收藏 ---------------- */
function toggleFav(id){
  const i = store.favorites.indexOf(id);
  if(i>=0){ store.favorites.splice(i,1); delete store.favRepos[id]; toast("已取消收藏"); }
  else{
    store.favorites.push(id);
    const r = pool.get(id); if(r) store.favRepos[id] = r;      // 存一份, 池子刷新也不丢
    toast("已收藏，去收藏页看你的小实验");
  }
  saveStore(); renderFeed(); renderFav();
  if(detailId===id) openDetailKeepScroll(id);
}
function openDetailKeepScroll(id){ const st=$("#detail").scrollTop; openDetail(id); $("#detail").scrollTop=st; }
function updateFavBadge(){
  const b = $("#favBadge"); b.hidden = store.favorites.length===0;
  b.textContent = store.favorites.length;
}
function interestSummary(){
  const favs = store.favorites.map(id=>pool.get(id)).filter(Boolean);
  if(!favs.length) return `<div class="box"><p>还没有收藏。刷到心动的项目点卡片右下角的 ♡，这里会总结你的兴趣方向，并每次只给你 1 个 10 分钟小实验。</p></div>`;
  const count = (arr,key)=>{ const m={}; arr.forEach(r=>{ (Array.isArray(r[key])?r[key]:[r[key]]).forEach(k=>{ if(k) m[k]=(m[k]||0)+1; }); }); return Object.entries(m).sort((a,b)=>b[1]-a[1]); };
  const cats = count(favs,"categories"), langs = count(favs,"language");
  const low = favs.filter(r=>String(view(r).barrier).startsWith("低")).length;
  const max = cats[0][1];
  return `<div class="box">
    <p>你收藏了 <b>${favs.length}</b> 个项目，最偏爱 <b>${esc(cats[0][0])}</b>${cats[1]?`，其次是 <b>${esc(cats[1][0])}</b>`:""}；其中 ${low} 个是低门槛、今天就能试的。</p>
    ${cats.map(([c,n])=>`<div class="bar-row"><span class="bar-label">${esc(c)}</span>
      <div class="bar-track"><div class="bar-fill ${c===cats[0][0]?"red":""}" style="width:${Math.round(n/max*100)}%"></div></div>
      <span>${n}</span></div>`).join("")}
    <p style="color:var(--gray);font-size:13px">语言偏好：${langs.slice(0,3).map(([l,n])=>`${esc(l)}×${n}`).join(" · ")}</p>
  </div>`;
}

/* ---------------- 10 分钟小实验(每次只推 1 个) ---------------- */
function pickExperimentRepo(){
  const favs = store.favorites.map(id=>pool.get(id)).filter(Boolean);
  if(!favs.length) return null;
  const current = favs.find(r=>r.id===store.currentExpId);   // 已完成的先停留展示, 点「换下一个」才换
  if(current) return current;
  const pending = favs.filter(r=>!(store.experiments[r.id]&&store.experiments[r.id].done));
  const cand = pending.length?pending:favs;
  cand.sort((a,b)=>{
    const la = String(view(a).barrier).startsWith("低")?0:1, lb = String(view(b).barrier).startsWith("低")?0:1;
    return la-lb || hashSeed(a.id, store.batch)-hashSeed(b.id, store.batch);
  });
  store.currentExpId = cand[0].id; saveStore();
  return cand[0];
}
function experimentFor(r){
  const v = view(r);
  return {
    materials:["手机或电脑一台（只看页面也行）","这个仓库的 GitHub 页面与 README","一份无敏感信息的测试材料（如一张普通照片/一份示例文档）","10 分钟计时"],
    copyInput:`【小黑书实验记录】${v.title}（${r.fullName}）\n我想验证：${v.pitch}\n已知门槛：${v.barrier}\n已知局限：${v.limit}\n我的问题：它到底能不能替我省下现在那一步？安装/试用成本值不值？`,
    steps:["打开仓库页，只读 README、截图和最近提交，不运行任何代码（2 分钟）",
      "找到官方演示/客户端/安装方式，确认你的设备能不能装、要不要付费（3 分钟）",
      "若决定试用，只用无敏感测试材料完成最小功能；不决定试用就写下卡点（4 分钟）",
      "把真实结果写进下面的「我的实测结果」，再决定收藏保留还是取消（1 分钟）"],
    expected:`预期（尚未实测）：10 分钟内能判断「${v.title}」是否值得装上长期用，并能说清它替你省了哪一步、卡在哪一步。`
  };
}
function renderExperiment(){
  const box = $("#experimentBox");
  const r = pickExperimentRepo();
  if(!r){ box.innerHTML = ""; return; }
  const v = view(r), ex = experimentFor(r);
  const rec = store.experiments[r.id] || {};
  box.innerHTML = `<h3 class="section-title">今日小实验 · 只推 1 个</h3>
  <div class="box">
    <div class="exp-head"><h3>10 分钟验证：${esc(v.title)}</h3><span class="exp-tag">10 分钟</span></div>
    <p style="color:var(--gray);font-size:13px">${esc(r.fullName)} · ★ ${fmtNum(r.stars)} · 门槛 ${esc(v.barrier)}</p>
    <div class="exp-sec"><h4>材料</h4><ul>${ex.materials.map(m=>`<li>${esc(m)}</li>`).join("")}</ul></div>
    <div class="exp-sec"><h4>可复制输入</h4>
      <textarea class="copy-box" id="expCopy" readonly>${esc(ex.copyInput)}</textarea>
      <div class="btn-row"><button type="button" class="ghost-btn" id="copyBtn">复制这段</button>
      <a class="ghost-btn" href="${esc(r.url)}" target="_blank" rel="noopener">打开仓库页</a></div></div>
    <div class="exp-sec"><h4>步骤</h4><ol>${ex.steps.map(s=>`<li>${esc(s)}</li>`).join("")}</ol></div>
    <div class="exp-sec expect"><h4>预期结果（预测，未实测）</h4><p>${esc(ex.expected)}</p></div>
    <div class="exp-sec actual"><h4>我的实测结果（只有你能填）</h4>
      ${rec.done
        ? `<p>${esc(rec.actual||"")}</p><p><span class="done-stamp">本人已确认完成</span>
           <span style="color:var(--gray);font-size:12.5px"> ${esc(rec.doneAt||"")}</span></p>
           <div class="btn-row"><button type="button" class="red-btn" id="nextExpBtn">换下一个实验</button></div>`
        : `<textarea class="actual-input" id="expActual" placeholder="真的试过之后，把实际发生了什么写在这里（和上面的预期分开写）">${esc(rec.actual||"")}</textarea>
           <div class="btn-row">
             <button type="button" class="ghost-btn" id="saveActualBtn">保存实测记录</button>
             <button type="button" class="red-btn" id="doneExpBtn" ${rec.actual?"":"disabled"}>我本人已实测，确认完成</button>
           </div>
           <p style="font-size:12.5px;color:var(--gray)">没填实测结果前不能确认完成——预期和实测严格分开，小黑书不会替你打勾。</p>`}
    </div>
  </div>`;
  const copyBtn = $("#copyBtn");
  if(copyBtn) copyBtn.onclick = async ()=>{
    try{ await navigator.clipboard.writeText($("#expCopy").value); toast("已复制"); }
    catch(e){ $("#expCopy").select(); toast("长按文本手动复制"); }
  };
  const actualEl = $("#expActual");
  if(actualEl) actualEl.oninput = ()=>{ $("#doneExpBtn").disabled = !actualEl.value.trim(); };
  const saveBtn = $("#saveActualBtn");
  if(saveBtn) saveBtn.onclick = ()=>{
    store.experiments[r.id] = {...rec, actual:actualEl.value.trim()};
    saveStore(); toast("实测记录已保存在本机");
  };
  const doneBtn = $("#doneExpBtn");
  if(doneBtn) doneBtn.onclick = ()=>{
    const actual = actualEl.value.trim(); if(!actual) return;
    store.experiments[r.id] = {actual, done:true, doneAt:todayStr()};
    saveStore(); renderExperiment(); toast("已确认完成，干得漂亮");
  };
  const nextBtn = $("#nextExpBtn");
  if(nextBtn) nextBtn.onclick = ()=>{ store.currentExpId=null; store.batch++; saveStore(); renderExperiment(); renderFeed(); };
}
function renderFav(){
  $("#interestBox").innerHTML = interestSummary();
  renderExperiment();
  const favs = store.favorites.map(id=>pool.get(id)).filter(Boolean);
  $("#favList").innerHTML = favs.length ? favs.map(r=>{ const v=view(r); return `
    <button type="button" class="fav-item" data-open="${r.id}">
      <span class="fi-main"><span class="fi-title">${esc(v.title)}</span>
      <span class="fi-sub" style="display:block">${esc(r.fullName)} · ★ ${fmtNum(r.stars)} · ${esc((r.categories||[]).join("/"))}</span></span>
      <span style="color:var(--red);font-size:18px">♥</span></button>`; }).join("")
    : `<p class="empty">收藏夹是空的，去首页刷一刷吧。</p>`;
  updateFavBadge();
}

/* ---------------- 搜索 ---------------- */
function renderSearchHistory(){
  const hist = store.searchHistory||[];
  $("#searchHistory").innerHTML = hist.length ? `
    <p class="search-label">最近搜过</p>
    <div class="hist-row">${hist.map(h=>`<button type="button" class="cat-chip" data-hot="${esc(h)}">${esc(h)}</button>`).join("")}
    <button type="button" class="hist-clear" id="clearHistBtn">清空</button></div>` : "";
  const clear = $("#clearHistBtn");
  if(clear) clear.onclick = ()=>{ store.searchHistory=[]; saveStore(); renderSearchHistory(); };
}
async function doSearch(q){
  q = q.trim(); if(!q) return;
  store.searchHistory = [q, ...(store.searchHistory||[]).filter(h=>h!==q)].slice(0,8);
  saveStore(); renderSearchHistory();
  const local = [...pool.values()].filter(r=>{
    const v = view(r);
    return (r.fullName+" "+v.title+" "+v.pitch+" "+(r.description||"")+" "+(r.topics||[]).join(" "))
      .toLowerCase().includes(q.toLowerCase());
  });
  renderInto($("#searchResults"), local);
  $("#searchStatus").textContent = local.length?`本地已有 ${local.length} 个匹配，正在问 GitHub 要更多…`:"本地没有匹配，正在问 GitHub…";
  try{
    const items = await ghSearch(q+" stars:>100", 20);
    const fresh = items.map(d=>{
      const r = apiRepo(d, guessCategory(d));
      mergeRepo(r, todayStr()); return pool.get(r.id);
    });
    saveStore();
    const all = [...new Map([...local, ...fresh].map(r=>[r.id,r])).values()]
      .sort((a,b)=>b.stars-a.stars);
    renderInto($("#searchResults"), all);
    $("#searchStatus").textContent = `共 ${all.length} 个结果（已去重），新发现的会自动收录进首页池子。`;
    renderFeed();
  }catch(e){
    $("#searchStatus").textContent = e.message==="rate"
      ? "GitHub 免登录配额暂时用完了，先看本地匹配结果，稍后再搜。"
      : "GitHub 搜索失败，先看本地匹配结果。";
  }
}
function guessCategory(d){
  const t = ((d.topics||[]).join(" ")+" "+(d.description||"")).toLowerCase();
  if(/llm|ai|gpt|diffusion|whisper|rag|agent/.test(t)) return "黑科技AI";
  if(/ecommerce|shop|crm|erp|analytics|dashboard|database/.test(t)) return "电商与数据";
  if(/automation|workflow|productivity|pdf|ocr/.test(t)) return "打工人外挂";
  if(/self-hosted|selfhosted|alternative/.test(t)) return "免费平替";
  return "赛博玩具";
}

/* ---------------- 备份导出/导入 ---------------- */
function exportBackup(){
  const blob = new Blob([JSON.stringify({app:"BlackBook", exportedAt:new Date().toISOString(), store}, null, 2)],
    {type:"application/json"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "blackbook-backup-"+todayStr().replace(/-/g,"")+".json";
  a.click(); setTimeout(()=>URL.revokeObjectURL(a.href), 3000);
  toast("备份已导出，妥善保存（里面有你的收藏与实测记录）");
}
function importBackup(file){
  file.text().then(txt=>{
    try{
      const data = JSON.parse(txt);
      const s = data.store || data;
      if(!s || s.v!==1 || !Array.isArray(s.favorites)) throw new Error("bad");
      store = s; saveStore(); initPool(); renderFeed(); renderFav();
      toast("备份导入成功");
    }catch(e){ toast("这个文件不是小黑书备份，导入取消"); }
  });
}

/* ---------------- 导航 / 事件 ---------------- */
let curTab = "home";
function switchTab(tab){
  curTab = tab;
  ["home","fav","search"].forEach(t=>{ $("#view-"+t).hidden = t!==tab; });
  $("#homeTools").style.display = tab==="home" ? "" : "none";
  document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active", b.dataset.tab===tab));
  if(tab==="fav") renderFav();
  window.scrollTo(0,0);
}
let toastTimer = null;
function toast(msg){
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>{ t.hidden = true; }, 2600);
}
function init(){
  if(init.done) return; init.done = true;
  initPool();
  $("#catBar").innerHTML = CATEGORIES.map(c=>
    `<button type="button" class="cat-chip ${c===curCat?"active":""}" data-cat="${c}">${c}</button>`).join("");
  $("#hotWords").innerHTML = ["PDF","记账","本地大模型","自动化","相册","电商","白板","下载"]
    .map(w=>`<button type="button" class="cat-chip" data-hot="${w}">${w}</button>`).join("");
  const seedDate = (window.BLACKBOOK_SEED||{}).fetchedAt;
  setStatus(`本地种子 ${pool.size} 个去重仓库${seedDate?` · 种子数据 ${seedDate.slice(0,10)} 拉自 GitHub`:""} · 点底部刷新拉最新`);
  renderFeed(); renderFav();

  $("#catBar").addEventListener("click", e=>{
    const b = e.target.closest("[data-cat]"); if(!b) return;
    curCat = b.dataset.cat;
    document.querySelectorAll(".cat-chip[data-cat]").forEach(x=>x.classList.toggle("active", x===b));
    renderFeed(); window.scrollTo(0,0);
  });
  $("#sortSel").addEventListener("change", e=>{ curSort = e.target.value; renderFeed(); });
  $("#shuffleBtn").addEventListener("click", ()=>{
    store.batch++; saveStore();
    if(curSort!=="smart"){ curSort="smart"; $("#sortSel").value="smart"; }
    renderFeed(); window.scrollTo(0,0); toast("换了一批");
  });
  document.addEventListener("click", e=>{
    const favBtn = e.target.closest("[data-fav]");
    if(favBtn){ e.stopPropagation(); toggleFav(Number(favBtn.dataset.fav)); return; }
    if(e.target.closest("[data-close]")){ closeDetail(); return; }
    const card = e.target.closest("[data-open]");
    if(card) openDetail(Number(card.dataset.open));
  });
  document.addEventListener("keydown", e=>{
    if(e.key==="Escape" && detailId!==null) closeDetail();
    if(e.key==="Enter" && e.target.matches && e.target.matches("[data-open]")) openDetail(Number(e.target.dataset.open));
  });
  $("#tabBar").addEventListener("click", e=>{
    const b = e.target.closest("[data-tab]"); if(!b) return;
    if(b.dataset.tab==="refresh"){ switchTab("home"); refreshFromGitHub(true); }
    else switchTab(b.dataset.tab);
  });
  $("#homeSearchBar").addEventListener("click", ()=>{
    switchTab("search");
    setTimeout(()=>$("#searchInput").focus(), 60);
  });
  renderSearchHistory();
  $("#searchForm").addEventListener("submit", e=>{ e.preventDefault(); doSearch($("#searchInput").value); });
  document.addEventListener("click", e=>{
    const b = e.target.closest("[data-hot]"); if(!b) return;
    $("#searchInput").value = b.dataset.hot; doSearch(b.dataset.hot);
  });
  $("#exportBtn").addEventListener("click", exportBackup);
  $("#importFile").addEventListener("change", e=>{ if(e.target.files[0]) importBackup(e.target.files[0]); });

  /* PWA 安装 */
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", e=>{ e.preventDefault(); deferredPrompt = e; });
  $("#installBtn").addEventListener("click", async ()=>{
    if(deferredPrompt){ deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; }
    else if(/iphone|ipad/i.test(navigator.userAgent)) toast("iPhone：用 Safari 打开，点分享按钮 →「添加到主屏幕」");
    else toast("安卓：用 Chrome 打开，点右上角菜单 →「添加到主屏幕/安装应用」（需 HTTPS 或本机预览）");
  });
  if("serviceWorker" in navigator && location.protocol.startsWith("http")){
    navigator.serviceWorker.register("./sw.js").catch(()=>{});
  }
  refreshFromGitHub(false);   // 缓存过期才自动拉, 失败静默保留本地
}
document.addEventListener("DOMContentLoaded", init);
