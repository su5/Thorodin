import { useState, useEffect, useRef } from "react";

// ─── Storage helpers (localStorage for PWA deployment) ────────────────────────
const KEYS = { users:"wt-users", workoutLogs:"wt-wl", weightLogs:"wt-wgl", routines:"wt-routines" };

function load(key) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; }
  catch { return null; }
}
function store(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

// ─── Constants ────────────────────────────────────────────────────────────────
const DEFAULT_USERS = [{ id:"u1", name:"Clay", avatar:"🏋️" }];
const EMPTY_SET = { reps:"", weight:"", failure:"", notes:"", duration:"", rest:"", rir:"" };
const AVATARS = ["🏋️","🤸","🧘","🚴","🏃","⚽","🎾","🥊","🏊","🧗","🦁","🐺","⚡","🔥","💪","🎯"];

// ─── Utils ────────────────────────────────────────────────────────────────────
const uid   = () => Math.random().toString(36).slice(2,10);
const fmt   = (iso) => new Date(iso).toLocaleDateString("en-US",{month:"short",day:"numeric"});
const fmtT  = (iso) => new Date(iso).toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit"});
const clone = (v) => JSON.parse(JSON.stringify(v));

// ─── CSV helpers ──────────────────────────────────────────────────────────────
function escCsv(v) {
  const s = (v == null ? "" : String(v)).replace(/"/g, '""');
  return /[,"\n\r]/.test(s) ? `"${s}"` : s;
}
function rowToCsv(fields, obj) {
  return fields.map(f => escCsv(obj[f])).join(",");
}
function parseCsvLine(line) {
  const result = []; let cur = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c==='"' && line[i+1]==='"') { cur+='"'; i++; }
      else if (c==='"') inQ = false;
      else cur += c;
    } else {
      if (c==='"') inQ = true;
      else if (c===',') { result.push(cur); cur=""; }
      else cur += c;
    }
  }
  result.push(cur); return result;
}
function parseCsv(text) {
  const lines = text.replace(/\r\n/g,"\n").replace(/\r/g,"\n").split("\n").filter(l=>l.trim());
  if (lines.length < 2) return { headers:[], rows:[] };
  const headers = parseCsvLine(lines[0]);
  const rows = lines.slice(1).map(l => {
    const vals = parseCsvLine(l); const obj = {};
    headers.forEach((h,i) => obj[h] = vals[i] ?? ""); return obj;
  });
  return { headers, rows };
}
function downloadCsv(filename, csvString) {
  const blob = new Blob([csvString], { type:"text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href=url; a.download=filename; a.click();
  URL.revokeObjectURL(url);
}

const WO_FIELDS = ["id","userId","createdAt","routineName","location","duration","notes",
                   "setIndex","reps","weight","failure","setDuration","rest","rir","setNotes"];
function workoutLogsToRows(logs) {
  const rows = [];
  for (const w of logs) {
    const sets = w.sets && w.sets.length > 0 ? w.sets : [{}];
    sets.forEach((s,i) => rows.push({
      id:w.id, userId:w.userId, createdAt:w.createdAt,
      routineName:w.routineName, location:w.location||"", duration:w.duration||"", notes:w.notes||"",
      setIndex:i, reps:s.reps||"", weight:s.weight||"", failure:s.failure||"",
      setDuration:s.duration||"", rest:s.rest||"", rir:s.rir||"", setNotes:s.notes||""
    }));
  }
  return rows;
}
function rowsToWorkoutLogs(rows) {
  const map = new Map();
  for (const r of rows) {
    if (!r.id) continue;
    if (!map.has(r.id)) map.set(r.id, { id:r.id, userId:r.userId, createdAt:r.createdAt, routineName:r.routineName, location:r.location, duration:r.duration, notes:r.notes, sets:[] });
    const entry = map.get(r.id);
    if (r.setIndex !== "" && r.setIndex != null)
      entry.sets[parseInt(r.setIndex)] = { reps:r.reps, weight:r.weight, failure:r.failure, duration:r.setDuration, rest:r.rest, rir:r.rir, notes:r.setNotes };
  }
  return [...map.values()];
}
const WT_FIELDS = ["id","userId","createdAt","weight","location","notes"];
function weightLogsToRows(logs) {
  return logs.map(w=>({ id:w.id, userId:w.userId, createdAt:w.createdAt, weight:w.weight, location:w.location||"", notes:w.notes||"" }));
}
function rowsToWeightLogs(rows) {
  return rows.filter(r=>r.id).map(r=>({ id:r.id, userId:r.userId, createdAt:r.createdAt, weight:r.weight, location:r.location, notes:r.notes }));
}

// ─── CSS ──────────────────────────────────────────────────────────────────────
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@300;400;600;700&display=swap');
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
  :root{
    --bg:#0a0a0f;--surface:#13131a;--surface2:#1c1c26;--border:#2a2a38;
    --accent:#7c6bff;--accent2:#ff6b9d;--green:#4ade80;--red:#ff4d4d;
    --text:#e8e8f0;--muted:#6b6b85;--radius:16px;--tab-h:68px;
  }
  html,body,#root{height:100%;height:100dvh;}
  body{font-family:'DM Sans',sans-serif;background:var(--bg);color:var(--text);-webkit-font-smoothing:antialiased;overscroll-behavior:none;}
  .phone{max-width:390px;height:100dvh;margin:0 auto;display:flex;flex-direction:column;background:var(--bg);overflow:hidden;position:relative;}
  .user-bar{background:var(--surface);border-bottom:1px solid var(--border);padding:10px 16px 0;flex-shrink:0;}
  .user-tabs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;}
  .user-tabs::-webkit-scrollbar{display:none;}
  .user-chip{display:flex;align-items:center;gap:6px;padding:8px 14px;border-radius:999px 999px 0 0;cursor:pointer;white-space:nowrap;font-family:inherit;font-size:13px;font-weight:600;transition:all .2s;background:var(--surface2);color:var(--muted);border:1px solid var(--border);border-bottom:none;}
  .user-chip.active{background:var(--bg);color:var(--text);}
  .user-chip.add-btn{color:var(--accent);background:transparent;}
  .screen{flex:1;overflow-y:auto;scrollbar-width:none;padding:0 0 calc(var(--tab-h) + 16px);}
  .screen::-webkit-scrollbar{display:none;}
  .header{position:sticky;top:0;z-index:10;background:var(--bg);padding:14px 20px 12px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;}
  .header h1{font-size:20px;font-weight:700;letter-spacing:-.5px;}
  .header-sub{font-size:11px;color:var(--muted);font-family:'DM Mono',monospace;margin-top:2px;}
  .bottom-nav{position:absolute;bottom:0;left:0;right:0;height:var(--tab-h);background:var(--surface);border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-around;padding:0 8px 8px;}
  .nav-btn{display:flex;flex-direction:column;align-items:center;gap:3px;background:none;border:none;cursor:pointer;padding:8px 12px;border-radius:12px;transition:background .15s;font-family:inherit;}
  .nav-btn:hover{background:var(--surface2);}
  .nav-btn .icon{font-size:22px;}
  .nav-btn .label{font-size:10px;font-weight:600;color:var(--muted);}
  .nav-btn.active .label{color:var(--accent);}
  .nav-btn.active .icon{filter:drop-shadow(0 0 6px var(--accent));}
  .card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:16px;margin:12px 16px 0;}
  .card-title{font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted);margin-bottom:12px;font-family:'DM Mono',monospace;}
  .workout-row{display:flex;align-items:flex-start;gap:10px;padding:10px 0;border-bottom:1px solid var(--border);}
  .workout-row:last-child{border-bottom:none;padding-bottom:0;}
  .workout-dot{width:8px;height:8px;border-radius:50%;background:var(--accent);margin-top:6px;flex-shrink:0;}
  .workout-date{font-size:11px;color:var(--muted);font-family:'DM Mono',monospace;}
  .workout-name{font-size:14px;font-weight:600;}
  .badge{display:inline-block;background:var(--surface2);border:1px solid var(--border);border-radius:6px;padding:2px 7px;font-size:11px;font-family:'DM Mono',monospace;margin-right:4px;}
  .badge.green{color:var(--green);border-color:#4ade8033;background:#4ade8011;}
  .weight-row{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);}
  .weight-row:last-child{border-bottom:none;}
  .weight-val{font-size:22px;font-weight:700;font-family:'DM Mono',monospace;color:var(--accent2);}
  .weight-unit{font-size:13px;color:var(--muted);}
  .btn{display:flex;align-items:center;justify-content:center;gap:7px;padding:14px 0;border-radius:var(--radius);border:none;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer;transition:all .15s;}
  .btn:active{transform:scale(.97);}
  .btn:disabled{opacity:.38;pointer-events:none;}
  .btn-primary{background:var(--accent);color:#fff;}
  .btn-secondary{background:var(--accent2);color:#fff;}
  .btn-outline{background:var(--surface);border:1px solid var(--border);color:var(--text);}
  .btn-ghost{background:transparent;border:none;color:var(--muted);font-family:inherit;cursor:pointer;font-size:18px;padding:4px 8px;border-radius:8px;}
  .btn-ghost:hover{background:var(--surface2);}
  .btn-sm{padding:8px 14px;border-radius:10px;font-size:13px;}
  .btn-icon{padding:6px 10px;border-radius:10px;font-size:15px;background:var(--surface2);border:1px solid var(--border);cursor:pointer;transition:all .15s;font-family:inherit;}
  .btn-icon:hover{border-color:var(--accent);}
  .action-row{display:flex;gap:10px;margin:12px 16px 0;}
  .sheet-overlay{position:absolute;inset:0;background:rgba(0,0,0,.78);z-index:100;display:flex;flex-direction:column;justify-content:flex-end;}
  .sheet{background:var(--surface);border-radius:20px 20px 0 0;padding:20px;max-height:93dvh;overflow-y:auto;scrollbar-width:none;}
  .sheet::-webkit-scrollbar{display:none;}
  .sheet-handle{width:40px;height:4px;border-radius:2px;background:var(--border);margin:0 auto 20px;}
  .sheet-title{font-size:18px;font-weight:700;margin-bottom:20px;letter-spacing:-.3px;}
  .field{margin-bottom:14px;}
  .field label{display:block;font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.8px;margin-bottom:6px;font-family:'DM Mono',monospace;}
  .field input,.field textarea,.field select{width:100%;background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:11px 13px;color:var(--text);font-family:inherit;font-size:15px;outline:none;transition:border-color .15s;}
  .field input:focus,.field textarea:focus,.field select:focus{border-color:var(--accent);}
  .field select option{background:var(--surface);}
  .field textarea{resize:vertical;min-height:70px;}
  .set-card{background:var(--bg);border:1px solid var(--border);border-radius:12px;padding:14px;margin-bottom:10px;}
  .set-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;}
  .set-num{font-size:12px;font-weight:700;font-family:'DM Mono',monospace;color:var(--accent);background:rgba(124,107,255,.12);padding:3px 9px;border-radius:6px;}
  .set-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
  .set-grid .field{margin-bottom:0;}
  .toggle-link{color:var(--muted);font-size:12px;text-decoration:underline;cursor:pointer;background:none;border:none;font-family:inherit;margin-top:8px;display:block;}
  .optionals{margin-top:10px;}
  .log-item{margin:10px 16px 0;background:var(--surface);border:1px solid var(--border);border-radius:14px;overflow:hidden;}
  .log-item-header{padding:14px 16px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;}
  .log-item-body{padding:0 16px 14px;border-top:1px solid var(--border);}
  .log-item-actions{display:flex;gap:8px;margin-top:12px;}
  .routine-list{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;}
  .routine-chip{padding:8px 14px;border-radius:999px;border:1px solid var(--border);background:var(--surface2);color:var(--text);font-family:inherit;font-size:13px;cursor:pointer;transition:all .15s;}
  .routine-chip.sel,.routine-chip:hover{border-color:var(--accent);color:var(--accent);background:rgba(124,107,255,.12);}
  .empty{text-align:center;padding:48px 20px;color:var(--muted);}
  .empty .icon{font-size:48px;margin-bottom:12px;}
  .settings-section{margin:20px 16px 0;}
  .settings-section-title{font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted);font-family:'DM Mono',monospace;margin-bottom:10px;}
  .settings-row{display:flex;align-items:center;justify-content:space-between;background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px;margin-bottom:8px;cursor:pointer;transition:border-color .15s;}
  .settings-row:hover{border-color:var(--accent);}
  .settings-row-left{display:flex;align-items:center;gap:14px;}
  .settings-row-icon{font-size:22px;width:36px;height:36px;display:flex;align-items:center;justify-content:center;background:var(--surface2);border-radius:10px;}
  .settings-row-label{font-size:15px;font-weight:600;}
  .settings-row-sub{font-size:12px;color:var(--muted);margin-top:2px;}
  .settings-chevron{color:var(--muted);font-size:14px;}
  .toast{position:absolute;bottom:calc(var(--tab-h) + 16px);left:50%;transform:translateX(-50%);background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:12px 20px;font-size:14px;font-weight:600;white-space:nowrap;z-index:200;display:flex;align-items:center;gap:8px;box-shadow:0 8px 32px rgba(0,0,0,.5);animation:toastIn .2s ease;}
  .toast.success{border-color:var(--green);color:var(--green);}
  .toast.error{border-color:var(--red);color:var(--red);}
  .toast.info{border-color:var(--accent);color:var(--accent);}
  @keyframes toastIn{from{opacity:0;transform:translateX(-50%) translateY(10px);}to{opacity:1;transform:translateX(-50%) translateY(0);}}
  .import-result{background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:14px;margin-bottom:14px;font-size:13px;line-height:1.7;}
  .import-result.ok{border-color:var(--green);}
  .import-result.err{border-color:var(--red);}
  .stat-row{display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid var(--border);}
  .stat-row:last-child{border-bottom:none;}
  .stat-label{color:var(--muted);}
  .stat-val{font-weight:700;font-family:'DM Mono',monospace;}
`;

// ─── App ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [users, setUsers]               = useState(null);
  const [activeId, setActiveId]         = useState(null);
  const [workoutLogs, setWorkoutLogs]   = useState([]);
  const [weightLogs, setWeightLogs]     = useState([]);
  const [routines, setRoutines]         = useState([]);
  const [screen, setScreen]             = useState("home");
  const [sheet, setSheet]               = useState(null);
  const [toast, setToast]               = useState(null);

  // localStorage is synchronous so we can load in useEffect without async
  useEffect(() => {
    const u   = load(KEYS.users)       || DEFAULT_USERS;
    const wl  = load(KEYS.workoutLogs) || [];
    const wgl = load(KEYS.weightLogs)  || [];
    const r   = load(KEYS.routines)    || [];
    setUsers(u); setActiveId(u[0]?.id);
    setWorkoutLogs(wl); setWeightLogs(wgl); setRoutines(r);
  }, []);

  if (!users) return <Loader />;

  const showToast = (msg, kind="success") => {
    setToast({msg,kind}); setTimeout(()=>setToast(null),3000);
  };

  const user         = users.find(u=>u.id===activeId);
  const userWorkouts = workoutLogs.filter(w=>w.userId===activeId);
  const userWeights  = weightLogs.filter(w=>w.userId===activeId);
  const sevenAgo     = new Date(Date.now()-7*86400*1000).toISOString();
  const recentWorkouts = userWorkouts.filter(w=>w.createdAt>sevenAgo);
  const lastWoLoc    = userWorkouts.find(w=>w.location)?.location || "";
  const lastWtLoc    = userWeights.find(w=>w.location)?.location  || "";

  // ── Mutators ──────────────────────────────────────────────────────────────
  const saveUsers = (u)   => { setUsers(u);        store(KEYS.users, u); };
  const saveWL    = (wl)  => { setWorkoutLogs(wl); store(KEYS.workoutLogs, wl); };
  const saveWGL   = (wgl) => { setWeightLogs(wgl); store(KEYS.weightLogs, wgl); };
  const saveR     = (r)   => { setRoutines(r);     store(KEYS.routines, r); };

  const addUser    = (name,avatar) => { const nu=[...users,{id:uid(),name,avatar}]; saveUsers(nu); setActiveId(nu[nu.length-1].id); };
  const editUser   = (id,name,avatar) => saveUsers(users.map(u=>u.id===id?{...u,name,avatar}:u));

  const addWorkoutLog  = (data) => { const e={...data,id:uid(),userId:activeId,createdAt:new Date().toISOString()}; saveWL([e,...workoutLogs]); if(data.routineName&&!routines.includes(data.routineName)) saveR([...routines,data.routineName]); };
  const editWorkoutLog = (id,data) => { saveWL(workoutLogs.map(w=>w.id===id?{...w,...data}:w)); if(data.routineName&&!routines.includes(data.routineName)) saveR([...routines,data.routineName]); };
  const delWorkoutLog  = (id) => saveWL(workoutLogs.filter(w=>w.id!==id));

  const addWeightLog   = (data) => { const e={...data,id:uid(),userId:activeId,createdAt:new Date().toISOString()}; saveWGL([e,...weightLogs]); };
  const editWeightLog  = (id,data) => saveWGL(weightLogs.map(w=>w.id===id?{...w,...data}:w));
  const delWeightLog   = (id) => saveWGL(weightLogs.filter(w=>w.id!==id));

  // ── Export ─────────────────────────────────────────────────────────────────
  const exportWorkouts = () => {
    if (!userWorkouts.length) { showToast("No workout logs to export","info"); return; }
    const rows = workoutLogsToRows(userWorkouts);
    const csv  = [WO_FIELDS.join(","),...rows.map(r=>rowToCsv(WO_FIELDS,r))].join("\n");
    downloadCsv(`${user.name}_workouts_${new Date().toISOString().slice(0,10)}.csv`, csv);
    showToast(`Exported ${userWorkouts.length} workouts ✓`);
  };
  const exportWeights = () => {
    if (!userWeights.length) { showToast("No weight logs to export","info"); return; }
    const rows = weightLogsToRows(userWeights);
    const csv  = [WT_FIELDS.join(","),...rows.map(r=>rowToCsv(WT_FIELDS,r))].join("\n");
    downloadCsv(`${user.name}_weights_${new Date().toISOString().slice(0,10)}.csv`, csv);
    showToast(`Exported ${userWeights.length} entries ✓`);
  };

  // ── Import ─────────────────────────────────────────────────────────────────
  const importWorkouts = (text) => {
    try {
      const { rows } = parseCsv(text);
      if (!rows.length) throw new Error("No data rows found");
      const stamped  = rows.map(r=>({...r,userId:r.userId||activeId,id:r.id||uid()}));
      const imported = rowsToWorkoutLogs(stamped);
      if (!imported.length) throw new Error("Could not parse any workout entries");
      const existingIds = new Set(workoutLogs.map(w=>w.id));
      const newOnes  = imported.filter(w=>!existingIds.has(w.id));
      const merged   = [...newOnes,...workoutLogs].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
      saveWL(merged);
      const newR = [...new Set([...routines,...imported.map(w=>w.routineName).filter(Boolean)])];
      saveR(newR);
      return { ok:true, added:newOnes.length, skipped:imported.length-newOnes.length };
    } catch(e) { return { ok:false, error:e.message }; }
  };
  const importWeights = (text) => {
    try {
      const { rows } = parseCsv(text);
      if (!rows.length) throw new Error("No data rows found");
      const stamped  = rows.map(r=>({...r,userId:r.userId||activeId,id:r.id||uid()}));
      const imported = rowsToWeightLogs(stamped);
      if (!imported.length) throw new Error("Could not parse any weight entries");
      const existingIds = new Set(weightLogs.map(w=>w.id));
      const newOnes  = imported.filter(w=>!existingIds.has(w.id));
      const merged   = [...newOnes,...weightLogs].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
      saveWGL(merged);
      return { ok:true, added:newOnes.length, skipped:imported.length-newOnes.length };
    } catch(e) { return { ok:false, error:e.message }; }
  };

  const close = () => setSheet(null);

  return (
    <>
      <style>{CSS}</style>
      <div className="phone">

        {/* User Tab Bar */}
        <div className="user-bar">
          <div className="user-tabs">
            {users.map(u=>(
              <button key={u.id} className={`user-chip ${u.id===activeId?"active":""}`} onClick={()=>setActiveId(u.id)}>
                {u.avatar} {u.name}
              </button>
            ))}
            <button className="user-chip add-btn" onClick={()=>setSheet({type:"new-user"})}>＋</button>
          </div>
        </div>

        {/* ── Home ───────────────────────────────────────────────────────── */}
        {screen==="home" && (
          <div className="screen">
            <div className="header">
              <div>
                <h1>{user?.avatar} {user?.name}</h1>
                <div className="header-sub">{new Date().toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"})}</div>
              </div>
              <button className="btn-icon" onClick={()=>setSheet({type:"edit-user"})}>✏️</button>
            </div>
            <div className="action-row">
              <button className="btn btn-primary" style={{flex:1}} onClick={()=>setSheet({type:"log-workout"})}>🏋️ Log Workout</button>
              <button className="btn btn-secondary" style={{flex:1}} onClick={()=>setSheet({type:"log-weight"})}>⚖️ Log Weight</button>
            </div>
            <div className="card">
              <div className="card-title">Last 7 Days · Workouts</div>
              {recentWorkouts.length===0 ? <EmptyMsg>No workouts this week — let's go! 💪</EmptyMsg>
                : recentWorkouts.map(w=>{
                    const maxW=Math.max(...(w.sets||[]).map(s=>parseFloat(s.weight)||0));
                    return (
                      <div className="workout-row" key={w.id}>
                        <div className="workout-dot"/>
                        <div style={{flex:1}}>
                          <div className="workout-name">{w.routineName}</div>
                          <div className="workout-date">{fmt(w.createdAt)} · {fmtT(w.createdAt)}</div>
                          <div style={{marginTop:5}}>
                            {(w.sets||[]).length>0&&<span className="badge">{w.sets.length} sets</span>}
                            {maxW>0&&<span className="badge green">{maxW} lbs</span>}
                            {w.location&&<span className="badge">📍 {w.location}</span>}
                          </div>
                        </div>
                      </div>
                    );
                  })
              }
            </div>
            <div className="card" style={{marginBottom:8}}>
              <div className="card-title">Weight Log · Recent</div>
              {userWeights.length===0 ? <EmptyMsg>No weight entries yet.</EmptyMsg>
                : userWeights.slice(0,5).map(w=>(
                    <div className="weight-row" key={w.id}>
                      <div>
                        <div className="workout-date">{fmt(w.createdAt)} · {fmtT(w.createdAt)}</div>
                        {w.location&&<div style={{fontSize:12,color:"var(--muted)"}}>📍 {w.location}</div>}
                        {w.notes&&<div style={{fontSize:12,color:"var(--muted)",marginTop:2}}>{w.notes}</div>}
                      </div>
                      <div><span className="weight-val">{w.weight}</span><span className="weight-unit"> lbs</span></div>
                    </div>
                  ))
              }
            </div>
          </div>
        )}

        {/* ── Workout History ─────────────────────────────────────────────── */}
        {screen==="history" && (
          <div className="screen">
            <div className="header"><h1>Workout History</h1></div>
            {userWorkouts.length===0
              ? <div className="empty"><div className="icon">🏋️</div><p>No workouts logged yet.</p></div>
              : userWorkouts.map(w=>(
                  <WorkoutLogItem key={w.id} log={w}
                    onEdit={()=>setSheet({type:"edit-workout",log:w})}
                    onDelete={()=>delWorkoutLog(w.id)} />
                ))
            }
          </div>
        )}

        {/* ── Weight History ───────────────────────────────────────────────── */}
        {screen==="weight-history" && (
          <div className="screen">
            <div className="header"><h1>Weight History</h1></div>
            {userWeights.length===0
              ? <div className="empty"><div className="icon">⚖️</div><p>No weight entries yet.</p></div>
              : <div className="card">
                  {userWeights.map(w=>(
                    <div className="weight-row" key={w.id}>
                      <div>
                        <div className="workout-date">{fmt(w.createdAt)} · {fmtT(w.createdAt)}</div>
                        {w.location&&<div style={{fontSize:12,color:"var(--muted)"}}>📍 {w.location}</div>}
                        {w.notes&&<div style={{fontSize:12,color:"var(--muted)",marginTop:2}}>{w.notes}</div>}
                      </div>
                      <div style={{display:"flex",alignItems:"center",gap:10}}>
                        <div style={{textAlign:"right"}}><span className="weight-val">{w.weight}</span><span className="weight-unit"> lbs</span></div>
                        <div style={{display:"flex",flexDirection:"column",gap:4}}>
                          <button className="btn-icon btn-sm" style={{fontSize:13,padding:"4px 8px"}} onClick={()=>setSheet({type:"edit-weight",log:w})}>✏️</button>
                          <DeleteBtn onDelete={()=>delWeightLog(w.id)} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
            }
          </div>
        )}

        {/* ── Settings ────────────────────────────────────────────────────── */}
        {screen==="settings" && (
          <div className="screen">
            <div className="header">
              <div><h1>Settings</h1><div className="header-sub">{user?.avatar} {user?.name}</div></div>
            </div>
            <div className="settings-section">
              <div className="settings-section-title">Export Data</div>
              <p style={{fontSize:13,color:"var(--muted)",marginBottom:12,lineHeight:1.6}}>
                Downloads a CSV file to your device. On iPhone, files go to your Downloads folder in the Files app and can sync to iCloud automatically.
              </p>
              <div className="settings-row" onClick={exportWorkouts}>
                <div className="settings-row-left">
                  <div className="settings-row-icon">📤</div>
                  <div><div className="settings-row-label">Export Workout Logs</div><div className="settings-row-sub">{userWorkouts.length} entries · {user?.name}</div></div>
                </div>
                <span className="settings-chevron">›</span>
              </div>
              <div className="settings-row" onClick={exportWeights}>
                <div className="settings-row-left">
                  <div className="settings-row-icon">📤</div>
                  <div><div className="settings-row-label">Export Weight Log</div><div className="settings-row-sub">{userWeights.length} entries · {user?.name}</div></div>
                </div>
                <span className="settings-chevron">›</span>
              </div>
            </div>
            <div className="settings-section">
              <div className="settings-section-title">Import Data</div>
              <p style={{fontSize:13,color:"var(--muted)",marginBottom:12,lineHeight:1.6}}>
                Import a previously exported CSV. Duplicate entries are automatically skipped. New entries are merged with existing data.
              </p>
              <div className="settings-row" onClick={()=>setSheet({type:"import-workout"})}>
                <div className="settings-row-left">
                  <div className="settings-row-icon">📥</div>
                  <div><div className="settings-row-label">Import Workout Logs</div><div className="settings-row-sub">From a workout CSV file</div></div>
                </div>
                <span className="settings-chevron">›</span>
              </div>
              <div className="settings-row" onClick={()=>setSheet({type:"import-weight"})}>
                <div className="settings-row-left">
                  <div className="settings-row-icon">📥</div>
                  <div><div className="settings-row-label">Import Weight Log</div><div className="settings-row-sub">From a weight CSV file</div></div>
                </div>
                <span className="settings-chevron">›</span>
              </div>
            </div>
            <div className="settings-section" style={{marginBottom:24}}>
              <div className="settings-section-title">CSV Format Reference</div>
              <div className="card" style={{margin:0}}>
                <div style={{fontSize:12,color:"var(--muted)",marginBottom:8,fontWeight:600}}>Workout CSV columns:</div>
                <div style={{fontSize:11,fontFamily:"DM Mono,monospace",color:"var(--muted)",wordBreak:"break-all",lineHeight:1.8}}>{WO_FIELDS.join(", ")}</div>
                <div style={{fontSize:12,color:"var(--muted)",marginTop:12,marginBottom:8,fontWeight:600}}>Weight CSV columns:</div>
                <div style={{fontSize:11,fontFamily:"DM Mono,monospace",color:"var(--muted)",wordBreak:"break-all",lineHeight:1.8}}>{WT_FIELDS.join(", ")}</div>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Nav */}
        <div className="bottom-nav">
          {[["home","🏠","Home"],["history","📋","Workouts"],["weight-history","⚖️","Weight"],["settings","⚙️","Settings"]].map(([s,ic,lb])=>(
            <button key={s} className={`nav-btn ${screen===s?"active":""}`} onClick={()=>setScreen(s)}>
              <span className="icon">{ic}</span><span className="label">{lb}</span>
            </button>
          ))}
        </div>

        {toast && <div className={`toast ${toast.kind}`}>{toast.kind==="success"?"✓":toast.kind==="error"?"✗":"ℹ"} {toast.msg}</div>}

        {/* Sheets */}
        {sheet?.type==="new-user"       && <UserSheet    title="New User"          onClose={close} onSave={(n,a)=>{addUser(n,a);close();}} />}
        {sheet?.type==="edit-user"      && user && <UserSheet title="Edit Profile" initial={user} onClose={close} onSave={(n,a)=>{editUser(user.id,n,a);close();}} />}
        {sheet?.type==="log-workout"    && <WorkoutSheet title="Log Workout"       routines={routines} lastLocation={lastWoLoc} onClose={close} onSave={(d)=>{addWorkoutLog(d);close();}} />}
        {sheet?.type==="edit-workout"   && <WorkoutSheet title="Edit Workout"      routines={routines} lastLocation={lastWoLoc} initial={sheet.log} onClose={close} onSave={(d)=>{editWorkoutLog(sheet.log.id,d);close();}} />}
        {sheet?.type==="log-weight"     && <WeightSheet  title="Log Weight"        lastLocation={lastWtLoc} onClose={close} onSave={(d)=>{addWeightLog(d);close();}} />}
        {sheet?.type==="edit-weight"    && <WeightSheet  title="Edit Weight Entry" lastLocation={lastWtLoc} initial={sheet.log} onClose={close} onSave={(d)=>{editWeightLog(sheet.log.id,d);close();}} />}
        {sheet?.type==="import-workout" && <ImportSheet  title="Import Workout Logs" onClose={close} onImport={(t)=>{ const r=importWorkouts(t); return r; }} onDone={(r)=>{close();showToast(r.ok?`Imported ${r.added} new workouts${r.skipped?` (${r.skipped} skipped)`:""}`:`Error: ${r.error}`,r.ok?"success":"error");}} />}
        {sheet?.type==="import-weight"  && <ImportSheet  title="Import Weight Log"   onClose={close} onImport={(t)=>{ const r=importWeights(t); return r; }} onDone={(r)=>{close();showToast(r.ok?`Imported ${r.added} new entries${r.skipped?` (${r.skipped} skipped)`:""}`:`Error: ${r.error}`,r.ok?"success":"error");}} />}
      </div>
    </>
  );
}

// ─── Import Sheet ─────────────────────────────────────────────────────────────
function ImportSheet({ title, onClose, onImport, onDone }) {
  const [result, setResult]   = useState(null);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef();
  const handleFile = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setLoading(true); setResult(null);
    const text = await file.text();
    const r = onImport(text);
    setResult(r); setLoading(false);
  };
  return (
    <Sheet onClose={onClose} title={title}>
      {!result ? (
        <>
          <p style={{fontSize:14,color:"var(--muted)",marginBottom:20,lineHeight:1.6}}>Select a CSV file previously exported from this app. Duplicates are skipped automatically.</p>
          <input ref={fileRef} type="file" accept=".csv" onChange={handleFile} style={{display:"none"}} />
          <button className="btn btn-primary" style={{width:"100%"}} disabled={loading} onClick={()=>fileRef.current.click()}>
            {loading?"Reading file…":"📂 Choose CSV File"}
          </button>
          <button className="btn btn-outline" style={{width:"100%",marginTop:10}} onClick={onClose}>Cancel</button>
        </>
      ) : result.ok ? (
        <>
          <div className="import-result ok">
            <div style={{fontWeight:700,color:"var(--green)",marginBottom:10,fontSize:15}}>✓ Import successful</div>
            <div className="stat-row"><span className="stat-label">New entries added</span><span className="stat-val" style={{color:"var(--green)"}}>{result.added}</span></div>
            <div className="stat-row"><span className="stat-label">Duplicates skipped</span><span className="stat-val">{result.skipped}</span></div>
          </div>
          <button className="btn btn-primary" style={{width:"100%"}} onClick={()=>onDone(result)}>Done</button>
        </>
      ) : (
        <>
          <div className="import-result err">
            <div style={{fontWeight:700,color:"var(--red)",marginBottom:8,fontSize:15}}>✗ Import failed</div>
            <div style={{fontSize:13,color:"var(--muted)"}}>{result.error}</div>
          </div>
          <div style={{display:"flex",gap:10}}>
            <button className="btn btn-outline" style={{flex:1}} onClick={()=>setResult(null)}>Try Again</button>
            <button className="btn btn-outline" style={{flex:1}} onClick={onClose}>Cancel</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

// ─── Sheet wrapper ────────────────────────────────────────────────────────────
function Sheet({ onClose, title, children }) {
  return (
    <div className="sheet-overlay" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="sheet">
        <div className="sheet-handle"/>
        <div className="sheet-title">{title}</div>
        {children}
      </div>
    </div>
  );
}

// ─── User Sheet ───────────────────────────────────────────────────────────────
function UserSheet({ title, initial, onClose, onSave }) {
  const [name, setName]     = useState(initial?.name   || "");
  const [avatar, setAvatar] = useState(initial?.avatar || "🏋️");
  return (
    <Sheet onClose={onClose} title={title}>
      <div className="field"><label>Name</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="Your name" autoFocus /></div>
      <div className="field">
        <label>Avatar</label>
        <div style={{display:"flex",flexWrap:"wrap",gap:8,marginTop:4}}>
          {AVATARS.map(a=>(
            <button key={a} onClick={()=>setAvatar(a)}
              style={{fontSize:24,background:avatar===a?"rgba(124,107,255,.18)":"var(--bg)",border:`2px solid ${avatar===a?"var(--accent)":"var(--border)"}`,borderRadius:10,padding:"6px 10px",cursor:"pointer",transition:"all .15s"}}>
              {a}
            </button>
          ))}
        </div>
      </div>
      <div style={{display:"flex",gap:10,marginTop:8}}>
        <button className="btn btn-outline" style={{flex:1}} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" style={{flex:1}} disabled={!name.trim()} onClick={()=>onSave(name.trim(),avatar)}>
          {initial?"Save Changes":"Create User"}
        </button>
      </div>
    </Sheet>
  );
}

// ─── Weight Sheet ─────────────────────────────────────────────────────────────
function WeightSheet({ title, initial, lastLocation, onClose, onSave }) {
  const [weight, setWeight]     = useState(initial?.weight   || "");
  const [location, setLocation] = useState(initial?.location || lastLocation);
  const [notes, setNotes]       = useState(initial?.notes    || "");
  return (
    <Sheet onClose={onClose} title={title+" ⚖️"}>
      <div className="field"><label>Weight (lbs) *</label><input type="number" value={weight} onChange={e=>setWeight(e.target.value)} placeholder="e.g. 175" autoFocus /></div>
      <div className="field"><label>Location</label><input value={location} onChange={e=>setLocation(e.target.value)} placeholder="Home, Gym…" /></div>
      <div className="field"><label>Notes</label><textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Optional notes" /></div>
      <div style={{display:"flex",gap:10}}>
        <button className="btn btn-outline" style={{flex:1}} onClick={onClose}>Cancel</button>
        <button className="btn btn-secondary" style={{flex:1}} disabled={!weight} onClick={()=>onSave({weight,location,notes})}>
          {initial?"Save Changes":"Save"}
        </button>
      </div>
    </Sheet>
  );
}

// ─── Workout Sheet ────────────────────────────────────────────────────────────
function WorkoutSheet({ title, initial, routines, lastLocation, onClose, onSave }) {
  const initRoutine = initial?.routineName || "";
  const isKnown = initRoutine && routines.includes(initRoutine);
  const [routineName, setRoutineName]     = useState(isKnown ? initRoutine : "");
  const [customRoutine, setCustomRoutine] = useState(!isKnown ? initRoutine : "");
  const [usingCustom, setUsingCustom]     = useState(!isKnown && !!initRoutine || routines.length===0);
  const [location, setLocation]           = useState(initial?.location || lastLocation);
  const [notes, setNotes]                 = useState(initial?.notes    || "");
  const [duration, setDuration]           = useState(initial?.duration || "");
  const [sets, setSets]                   = useState(initial?.sets?.length ? clone(initial.sets) : [{...EMPTY_SET}]);
  const [showOpts, setShowOpts]           = useState(!!(initial?.location||initial?.notes||initial?.duration));
  const finalRoutine = usingCustom ? customRoutine : routineName;
  const valid = finalRoutine.trim().length > 0 && sets.length > 0;
  return (
    <Sheet onClose={onClose} title={title+" 🏋️"}>
      <div className="field">
        <label>Routine *</label>
        {routines.length>0&&!usingCustom&&(
          <div className="routine-list">
            {routines.map(r=><button key={r} className={`routine-chip ${routineName===r?"sel":""}`} onClick={()=>setRoutineName(r)}>{r}</button>)}
            <button className="routine-chip" onClick={()=>{setUsingCustom(true);setRoutineName("");}}>＋ New</button>
          </div>
        )}
        {usingCustom&&(
          <div style={{display:"flex",gap:8}}>
            <input value={customRoutine} onChange={e=>setCustomRoutine(e.target.value)} placeholder="e.g. Push Day, Leg Day…"
              style={{flex:1,background:"var(--bg)",border:"1px solid var(--border)",borderRadius:10,padding:"11px 13px",color:"var(--text)",fontFamily:"inherit",fontSize:15,outline:"none"}} autoFocus />
            {routines.length>0&&<button className="btn btn-outline btn-sm" onClick={()=>{setUsingCustom(false);setCustomRoutine("");}}>← Back</button>}
          </div>
        )}
      </div>
      <div style={{marginBottom:4}}>
        <div className="card-title" style={{margin:"0 0 8px"}}>Workout Sets</div>
        {sets.map((s,i)=>(
          <SetCard key={i} set={s} idx={i}
            onChange={v=>setSets(prev=>prev.map((x,j)=>j===i?v:x))}
            onRemove={()=>setSets(prev=>prev.filter((_,j)=>j!==i))} />
        ))}
        <button className="btn btn-outline" style={{width:"100%",marginTop:4}} onClick={()=>setSets(prev=>[...prev,{...EMPTY_SET}])}>＋ Add Set</button>
      </div>
      <button className="toggle-link" style={{marginBottom:10}} onClick={()=>setShowOpts(!showOpts)}>
        {showOpts?"− Hide workout options":"+ Workout options (location, duration, notes)"}
      </button>
      {showOpts&&<>
        <div className="field"><label>Location</label><input value={location} onChange={e=>setLocation(e.target.value)} placeholder="Gym, Home…" /></div>
        <div className="field"><label>Duration (min)</label><input type="number" value={duration} onChange={e=>setDuration(e.target.value)} placeholder="60" /></div>
        <div className="field"><label>Notes</label><textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="How did it go?" /></div>
      </>}
      <div style={{display:"flex",gap:10,marginTop:8}}>
        <button className="btn btn-outline" style={{flex:1}} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" style={{flex:2}} disabled={!valid} onClick={()=>onSave({routineName:finalRoutine.trim(),sets,location,notes,duration})}>
          {initial?"Save Changes":"Save Workout"}
        </button>
      </div>
    </Sheet>
  );
}

// ─── Set Card ─────────────────────────────────────────────────────────────────
function SetCard({ set, idx, onChange, onRemove }) {
  const [showOpt,setShowOpt] = useState(!!(set.failure||set.duration||set.rest||set.rir||set.notes));
  const f = (k,v) => onChange({...set,[k]:v});
  return (
    <div className="set-card">
      <div className="set-header"><span className="set-num">Set {idx+1}</span><button className="btn-ghost" onClick={onRemove}>🗑</button></div>
      <div className="set-grid">
        <div className="field"><label>Reps</label><input type="number" value={set.reps} onChange={e=>f("reps",e.target.value)} placeholder="12" /></div>
        <div className="field"><label>Weight (lbs)</label><input type="number" value={set.weight} onChange={e=>f("weight",e.target.value)} placeholder="135" /></div>
      </div>
      <button className="toggle-link" onClick={()=>setShowOpt(!showOpt)}>
        {showOpt?"− Hide optionals":"+ Optionals (RIR, rest, failure…)"}
      </button>
      {showOpt&&<div className="optionals">
        <div className="set-grid">
          <div className="field"><label>Duration (s)</label><input type="number" value={set.duration} onChange={e=>f("duration",e.target.value)} placeholder="30" /></div>
          <div className="field"><label>Rest (s)</label><input type="number" value={set.rest} onChange={e=>f("rest",e.target.value)} placeholder="60" /></div>
          <div className="field"><label>RIR</label><input type="number" value={set.rir} onChange={e=>f("rir",e.target.value)} placeholder="2" /></div>
          <div className="field"><label>Failure</label>
            <select value={set.failure} onChange={e=>f("failure",e.target.value)}>
              <option value="">—</option><option value="0">0 – No</option><option value="1">1 – Yes</option>
            </select>
          </div>
        </div>
        <div className="field"><label>Notes</label><input value={set.notes} onChange={e=>f("notes",e.target.value)} placeholder="Optional" /></div>
      </div>}
    </div>
  );
}

// ─── Workout Log Item ─────────────────────────────────────────────────────────
function WorkoutLogItem({ log, onEdit, onDelete }) {
  const [open,setOpen] = useState(false);
  return (
    <div className="log-item">
      <div className="log-item-header" onClick={()=>setOpen(!open)}>
        <div>
          <div style={{fontWeight:700,fontSize:15}}>{log.routineName}</div>
          <div style={{fontSize:11,color:"var(--muted)",fontFamily:"DM Mono,monospace",marginTop:2}}>{fmt(log.createdAt)} · {fmtT(log.createdAt)}</div>
          <div style={{marginTop:6}}>
            {(log.sets||[]).length>0&&<span className="badge">{log.sets.length} sets</span>}
            {log.location&&<span className="badge">📍 {log.location}</span>}
            {log.duration&&<span className="badge">⏱ {log.duration}m</span>}
          </div>
        </div>
        <span style={{color:"var(--muted)",fontSize:16,flexShrink:0}}>{open?"▲":"▼"}</span>
      </div>
      {open&&(
        <div className="log-item-body">
          {log.notes&&<div style={{fontSize:13,color:"var(--muted)",fontStyle:"italic",marginBottom:10}}>"{log.notes}"</div>}
          {(log.sets||[]).map((s,i)=>(
            <div key={i} style={{padding:"8px 0",borderBottom:"1px solid var(--border)"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <span className="set-num">Set {i+1}</span>
                <span style={{fontSize:13,fontFamily:"DM Mono,monospace"}}>{s.reps&&`${s.reps} reps`}{s.weight&&` · ${s.weight} lbs`}</span>
              </div>
              <div style={{fontSize:12,color:"var(--muted)",marginTop:4,display:"flex",gap:8,flexWrap:"wrap"}}>
                {s.failure==="1"&&<span>⚠️ Failure</span>}{s.rir&&<span>RIR {s.rir}</span>}
                {s.duration&&<span>⏱ {s.duration}s</span>}{s.rest&&<span>😴 {s.rest}s</span>}
                {s.notes&&<span>📝 {s.notes}</span>}
              </div>
            </div>
          ))}
          <div className="log-item-actions">
            <button className="btn btn-outline btn-sm" style={{flex:1}} onClick={onEdit}>✏️ Edit</button>
            <DeleteBtn onDelete={onDelete} />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function Loader() {
  return <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100dvh",background:"#0a0a0f",color:"#6b6b85",fontFamily:"DM Sans,sans-serif"}}>Loading…</div>;
}
function EmptyMsg({children}) {
  return <div style={{color:"var(--muted)",fontSize:13,textAlign:"center",padding:"14px 0"}}>{children}</div>;
}
function DeleteBtn({ onDelete }) {
  const [confirm,setConfirm] = useState(false);
  if (confirm) return (
    <button className="btn btn-outline btn-sm" style={{flex:1,background:"var(--red)",color:"#fff",borderColor:"var(--red)"}} onClick={onDelete}>Confirm Delete</button>
  );
  return (
    <button className="btn btn-outline btn-sm" style={{flex:1,color:"var(--red)",borderColor:"rgba(255,77,77,.3)"}}
      onClick={()=>{setConfirm(true);setTimeout(()=>setConfirm(false),3000);}}>🗑 Delete</button>
  );
}
