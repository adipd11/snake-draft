// ============================================
// DREAM DRAFT — App.jsx
// ============================================
// Features: persistent ID, dynamic room size (2-6),
// role caps, realtime subs, turn timer, auto-pick,
// audio, haptics, celebratory UI, Dream Draft brand
//
// Drop-in replacement for src/App.jsx
// Requires: src/supabase.js with your credentials

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { supabase } from "./supabase";

// ─── Persistent Identity ───
let USER_ID = localStorage.getItem("dd_user_id");
if (!USER_ID) { USER_ID = crypto.randomUUID(); localStorage.setItem("dd_user_id", USER_ID); }

// ─── Snake Order ───
function snakePos(pick, size) {
  const r = Math.floor(pick / size), p = pick % size;
  return r % 2 === 0 ? p : size - 1 - p;
}

// ─── Audio (Web Audio API, no files) ───
const AC = window.AudioContext || window.webkitAudioContext;
let ac = null;
function ctx() { if (!ac) ac = new AC(); if (ac.state === "suspended") ac.resume(); return ac; }

function tone(freq, dur, type = "sine", vol = 0.12) {
  try {
    const c = ctx(), o = c.createOscillator(), g = c.createGain();
    o.connect(g); g.connect(c.destination); o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.start(); o.stop(c.currentTime + dur);
  } catch (e) {}
}

const SFX = {
  pick() { const c = ctx(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.type = "sine"; o.frequency.setValueAtTime(880, c.currentTime); o.frequency.exponentialRampToValueAtTime(1320, c.currentTime + 0.1); g.gain.setValueAtTime(0.15, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.15); o.start(); o.stop(c.currentTime + 0.15); },
  otherPick() { tone(660, 0.1, "sine", 0.08); },
  yourTurn() { [523, 784].forEach((f, i) => setTimeout(() => tone(f, 0.2, "sine", 0.18), i * 120)); },
  warn() { tone(440, 0.08, "square", 0.06); },
  critical() { [0, 100].forEach(d => setTimeout(() => tone(580, 0.06, "square", 0.08), d)); },
  complete() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, "sine", 0.18), i * 150)); },
  auto() { const c = ctx(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.type = "sine"; o.frequency.setValueAtTime(660, c.currentTime); o.frequency.exponentialRampToValueAtTime(330, c.currentTime + 0.2); g.gain.setValueAtTime(0.12, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.25); o.start(); o.stop(c.currentTime + 0.25); },
  tick() { tone(1000, 0.04, "sine", 0.08); },
  error() { tone(200, 0.15, "sawtooth", 0.08); },
  join() { tone(440, 0.15, "sine", 0.1); },
  celebrate() {
    // Sparkly arpeggio
    [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.3, "sine", 0.12), i * 100));
  },
};

const VIB = {
  light() { try { navigator.vibrate?.(10); } catch (e) {} },
  med() { try { navigator.vibrate?.(25); } catch (e) {} },
  heavy() { try { navigator.vibrate?.(50); } catch (e) {} },
  alert() { try { navigator.vibrate?.([30, 50, 30]); } catch (e) {} },
  win() { try { navigator.vibrate?.([20, 40, 20, 40, 20, 40, 20]); } catch (e) {} },
  tick() { try { navigator.vibrate?.(8); } catch (e) {} },
};

// ─── Team Colors ───
const TC = { RCB: "#E4002B", MI: "#004BA0", KKR: "#3A225D", PBKS: "#ED1B24", CSK: "#F9CD05", RR: "#EA1A85", GT: "#1C1C2B", LSG: "#005DA0", SRH: "#FF822A", DC: "#004C93" };
const RI = { BAT: "🏏", BOWL: "🎯", AR: "⭐", WK: "🧤" };

// ─── Brand Colors ───
const B = {
  bg: "#05070D",
  surface: "#0C1120",
  card: "#111827",
  border: "#1F2937",
  borderLight: "#374151",
  text: "#F9FAFB",
  sub: "#9CA3AF",
  muted: "#4B5563",
  green: "#10B981",
  greenGlow: "rgba(16, 185, 129, 0.15)",
  greenDark: "#065F46",
  amber: "#F59E0B",
  red: "#EF4444",
  purple: "#8B5CF6",
  purpleGlow: "rgba(139, 92, 246, 0.1)",
  gold: "#FBBF24",
  gradient: "linear-gradient(135deg, #10B981 0%, #8B5CF6 100%)",
};

// ─── Styles ───
const S = {
  app: { fontFamily: "'Inter', system-ui, -apple-system, sans-serif", maxWidth: 680, margin: "0 auto", padding: "0 16px 40px", background: B.bg, color: B.text, minHeight: "100vh", position: "relative" },
  // Brand
  logo: { background: B.gradient, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", fontSize: 28, fontWeight: 900, letterSpacing: -1, margin: 0 },
  logoSm: { background: B.gradient, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", fontSize: 18, fontWeight: 800, letterSpacing: -0.5 },
  tagline: { color: B.muted, fontSize: 13, margin: "4px 0 0", letterSpacing: 0.5 },
  // Layout
  center: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "100vh", padding: 24, textAlign: "center" },
  card: { background: B.card, borderRadius: 16, padding: 24, border: `1px solid ${B.border}`, marginBottom: 16, width: "100%", boxSizing: "border-box" },
  cardGlow: { background: B.card, borderRadius: 16, padding: 24, border: `1px solid ${B.green}30`, marginBottom: 16, width: "100%", boxSizing: "border-box", boxShadow: `0 0 30px ${B.greenGlow}` },
  input: { width: "100%", padding: "14px 16px", borderRadius: 12, border: `1px solid ${B.border}`, background: B.surface, color: B.text, fontSize: 16, outline: "none", boxSizing: "border-box", marginBottom: 12, transition: "border .2s" },
  btn: d => ({ width: "100%", padding: "14px 20px", borderRadius: 12, border: "none", background: d ? B.border : B.gradient, color: d ? B.muted : "#fff", fontWeight: 700, fontSize: 15, cursor: d ? "default" : "pointer", transition: "all .2s", letterSpacing: 0.3 }),
  btnOutline: { width: "100%", padding: "14px 20px", borderRadius: 12, border: `1px solid ${B.border}`, background: "transparent", color: B.sub, fontWeight: 600, fontSize: 15, cursor: "pointer" },
  btnSm: d => ({ padding: "8px 16px", borderRadius: 10, border: "none", background: d ? "transparent" : B.green, color: d ? B.muted : "#fff", fontWeight: 700, fontSize: 13, cursor: d ? "default" : "pointer", transition: "all .15s", whiteSpace: "nowrap" }),
  divider: { height: 1, background: B.border, margin: "20px 0" },
  // Status
  statusBar: a => ({ padding: "16px", background: a ? `linear-gradient(135deg, ${B.greenDark} 0%, #0D3B2E 100%)` : B.card, borderBottom: `2px solid ${a ? B.green : B.border}`, position: "sticky", top: 0, zIndex: 20, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, margin: "0 -16px", paddingLeft: 20, paddingRight: 20, boxShadow: a ? `0 4px 20px ${B.greenGlow}` : "none" }),
  timer: s => ({ fontSize: 28, fontWeight: 900, color: s > 20 ? B.green : s > 10 ? B.amber : B.red, fontVariantNumeric: "tabular-nums", textShadow: s <= 10 ? `0 0 12px ${B.red}60` : "none" }),
  badge: { fontSize: 11, color: B.muted, background: B.surface, padding: "4px 10px", borderRadius: 6, fontWeight: 600 },
  // Board
  boardGrid: n => ({ display: "grid", gridTemplateColumns: `repeat(${n}, 1fr)`, gap: 6 }),
  cell: (a, m) => ({ borderRadius: 10, padding: "10px 4px", textAlign: "center", fontSize: 10, minHeight: 68, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: a && m ? "#0D2818" : a ? "#1A1F2E" : B.surface, border: a && m ? `2px solid ${B.green}` : a ? `2px solid ${B.borderLight}` : `1px solid ${B.border}`, transition: "all .25s", boxShadow: a && m ? `0 0 16px ${B.greenGlow}` : "none" }),
  cellUser: m => ({ fontSize: 9, color: m ? B.green : B.muted, fontWeight: m ? 800 : 400 }),
  completedRound: { color: B.muted, fontSize: 12, padding: "8px 14px", background: B.surface, borderRadius: 8, marginBottom: 6, cursor: "pointer", userSelect: "none", border: `1px solid ${B.border}` },
  // Player list
  listSection: { borderTop: `1px solid ${B.border}`, marginTop: 8, paddingTop: 8 },
  roleComp: { display: "flex", gap: 10, fontSize: 12, padding: "10px 0", flexWrap: "wrap", alignItems: "center" },
  capTag: (c, m) => ({ color: c >= m ? B.green : c > 0 ? B.text : B.muted, fontWeight: c >= m ? 800 : 400, background: c >= m ? `${B.green}15` : "transparent", padding: c >= m ? "2px 8px" : "0", borderRadius: 6 }),
  chips: { display: "flex", gap: 6, paddingBottom: 10, overflowX: "auto" },
  chip: on => ({ padding: "6px 14px", borderRadius: 20, background: on ? B.green : B.surface, color: on ? "#fff" : B.sub, border: `1px solid ${on ? B.green : B.border}`, cursor: "pointer", fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", transition: "all .15s" }),
  pRow: (d, cap) => ({ display: "grid", gridTemplateColumns: "1fr 52px 60px", padding: "12px 0", alignItems: "center", borderBottom: `1px solid ${B.border}10`, opacity: d ? 0.2 : cap ? 0.3 : 1, transition: "opacity .2s" }),
  pAvatar: t => ({ width: 36, height: 36, borderRadius: "50%", background: `${TC[t] || B.muted}20`, border: `2px solid ${TC[t] || B.muted}40`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, flexShrink: 0 }),
  pName: { fontWeight: 700, fontSize: 14, color: B.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  pMeta: { fontSize: 11, color: B.sub, display: "flex", gap: 6, alignItems: "center" },
  // Toast
  toastWrap: { position: "fixed", top: 72, left: "50%", transform: "translateX(-50%)", zIndex: 50, display: "flex", flexDirection: "column", gap: 6, alignItems: "center", pointerEvents: "none" },
  toast: { background: B.card, color: B.text, padding: "10px 20px", borderRadius: 10, fontSize: 13, fontWeight: 600, boxShadow: `0 8px 24px rgba(0,0,0,.6)`, border: `1px solid ${B.border}`, whiteSpace: "nowrap", animation: "toastIn .3s ease" },
  // Config
  capsGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 16 },
  capInput: { display: "flex", alignItems: "center", gap: 8, background: B.surface, borderRadius: 10, padding: "10px 14px", border: `1px solid ${B.border}` },
  capNum: { width: 40, textAlign: "center", padding: 6, borderRadius: 8, border: `1px solid ${B.border}`, background: B.card, color: B.text, fontSize: 15, fontWeight: 700 },
  // Lobby dots
  dot: f => ({ width: 48, height: 48, borderRadius: "50%", background: f ? `${B.green}20` : B.surface, border: `2px solid ${f ? B.green : B.border}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 800, color: f ? B.green : B.muted, transition: "all .3s", boxShadow: f ? `0 0 12px ${B.greenGlow}` : "none" }),
  // Complete
  teamCard: { background: B.card, borderRadius: 14, overflow: "hidden", border: `1px solid ${B.border}`, width: "100%", maxWidth: 480 },
  teamRow: { display: "flex", alignItems: "center", padding: "14px 18px", gap: 14, borderBottom: `1px solid ${B.border}10` },
  teamSlot: { width: 28, height: 28, borderRadius: "50%", background: B.gradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, color: "#fff", flexShrink: 0 },
  confetti: { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, pointerEvents: "none", zIndex: 100, overflow: "hidden" },
};

// ─── Confetti Component ───
function Confetti() {
  const [particles, setParticles] = useState([]);
  useEffect(() => {
    const colors = [B.green, B.purple, B.gold, B.amber, "#EC4899", "#06B6D4"];
    const p = Array.from({ length: 50 }, (_, i) => ({
      id: i, x: Math.random() * 100, delay: Math.random() * 2,
      color: colors[Math.floor(Math.random() * colors.length)],
      size: Math.random() * 8 + 4, dur: Math.random() * 2 + 2,
    }));
    setParticles(p);
    const t = setTimeout(() => setParticles([]), 4000);
    return () => clearTimeout(t);
  }, []);
  if (!particles.length) return null;
  return (
    <div style={S.confetti}>
      <style>{`@keyframes confettiFall { 0% { transform: translateY(-20px) rotate(0deg); opacity:1; } 100% { transform: translateY(100vh) rotate(720deg); opacity:0; } }`}</style>
      {particles.map(p => (
        <div key={p.id} style={{ position: "absolute", left: `${p.x}%`, top: -20, width: p.size, height: p.size * 1.5, background: p.color, borderRadius: 2, animation: `confettiFall ${p.dur}s ease-in ${p.delay}s forwards` }} />
      ))}
    </div>
  );
}

// ─── Presets ───
const PRESETS = [
  { label: "Quick 2v2", icon: "⚡", desc: "2 players • 4 picks each", max_players: 2, team_size: 4, role_caps: { BAT: 1, BOWL: 1, AR: 1, WK: 1 }, timer: 30 },
  { label: "Trio Battle", icon: "🔥", desc: "3 players • 5 picks each", max_players: 3, team_size: 5, role_caps: { BAT: 2, BOWL: 2, AR: 0, WK: 1 }, timer: 30 },
  { label: "Classic 4s", icon: "🏏", desc: "4 players • 6 picks each", max_players: 4, team_size: 6, role_caps: { BAT: 2, BOWL: 2, AR: 1, WK: 1 }, timer: 45 },
  { label: "Full House", icon: "👑", desc: "6 players • 6 picks each", max_players: 6, team_size: 6, role_caps: { BAT: 3, BOWL: 3, AR: 2, WK: 1 }, timer: 45 },
];

// ============================================
// APP
// ============================================
export default function App() {
  const [name, setName] = useState(localStorage.getItem("dd_name") || "");
  const [hasName, setHasName] = useState(!!localStorage.getItem("dd_name"));
  const [room, setRoom] = useState(null);
  const [picks, setPicks] = useState([]);
  const [pool, setPool] = useState([]);
  const [myPos, setMyPos] = useState(-1);
  const [phase, setPhase] = useState("name");
  const [timer, setTimer] = useState(0);
  const [cdVal, setCdVal] = useState(5);
  const [toasts, setToasts] = useState([]);
  const [roleFilter, setRoleFilter] = useState("All");
  const [roomInput, setRoomInput] = useState("");
  const [expRounds, setExpRounds] = useState({});
  const [muted, setMuted] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  // Config
  const [selPreset, setSelPreset] = useState(2);
  const [cfgMaxP, setCfgMaxP] = useState(4);
  const [cfgCaps, setCfgCaps] = useState({ BAT: 2, BOWL: 2, AR: 1, WK: 1 });
  const [cfgTimer, setCfgTimer] = useState(45);

  const timerRef = useRef(null);
  const autoRef = useRef(null);
  const toastN = useRef(0);
  const prevPick = useRef(-1);

  // ─── Config from room ───
  const cfg = useMemo(() => {
    if (!room?.config) return { max_players: 6, team_size: 6, timer_seconds: 45, role_caps: { BAT: 3, BOWL: 3, AR: 2, WK: 1 } };
    const c = typeof room.config === "string" ? JSON.parse(room.config) : room.config;
    return { max_players: c.max_players || 6, team_size: c.team_size || 6, timer_seconds: c.timer_seconds || 45, role_caps: c.role_caps || {} };
  }, [room?.config]);
  const roomSize = cfg.max_players;
  const totalPicks = roomSize * cfg.team_size;

  // ─── Helpers ───
  const addToast = useCallback(m => { const id = ++toastN.current; setToasts(t => [...t, { id, msg: m }]); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3000); }, []);
  const play = useCallback(fn => { if (!muted) fn(); }, [muted]);
  const pa = useMemo(() => { if (!room?.players) return []; return typeof room.players === "string" ? JSON.parse(room.players) : room.players; }, [room?.players]);
  const getPosName = useCallback(pos => pa[pos]?.name || `#${pos + 1}`, [pa]);
  const draftedIds = useMemo(() => new Set(picks.map(p => p.player_id)), [picks]);
  const cpn = room?.current_pick ?? 0;
  const cPos = snakePos(cpn, roomSize);
  const cTurnUid = pa[cPos]?.id;
  const isMyTurn = phase === "live" && cTurnUid === USER_ID;
  const cRound = Math.floor(cpn / roomSize);
  const myPicks = useMemo(() => picks.filter(p => p.user_id === USER_ID), [picks]);
  const myRoleCounts = useMemo(() => {
    const c = { BAT: 0, BOWL: 0, AR: 0, WK: 0 };
    myPicks.forEach(pk => { const p = pool.find(x => x.id === pk.player_id); if (p) c[p.role]++; });
    return c;
  }, [myPicks, pool]);
  const isRoleCapped = useCallback(role => myRoleCounts[role] >= (cfg.role_caps[role] || 99), [myRoleCounts, cfg.role_caps]);

  // ─── Load pool ───
  useEffect(() => { supabase.from("players_pool").select("*").order("ranking_score", { ascending: false }).then(({ data }) => { if (data) setPool(data); }); }, []);

  // ─── Turn change audio ───
  useEffect(() => {
    if (phase !== "live" || prevPick.current === cpn) return;
    const was = prevPick.current; prevPick.current = cpn;
    if (was === -1) { if (isMyTurn) { play(SFX.yourTurn); VIB.alert(); } return; }
    if (isMyTurn) { play(SFX.yourTurn); VIB.alert(); }
  }, [cpn, phase, isMyTurn, play]);

  // ─── Timer ───
  useEffect(() => {
    if (phase !== "live" || !room?.turn_started_at) return;
    const tick = () => {
      const rem = Math.max(0, cfg.timer_seconds - Math.floor((Date.now() - new Date(room.turn_started_at).getTime()) / 1000));
      setTimer(prev => {
        if (isMyTurn && rem !== prev) {
          if (rem === 10) { play(SFX.warn); VIB.med(); }
          if (rem === 5) { play(SFX.critical); VIB.heavy(); }
          if (rem <= 3 && rem > 0) VIB.tick();
        }
        return rem;
      });
      if (rem <= 0) { clearInterval(timerRef.current); triggerAuto(); }
    };
    tick(); timerRef.current = setInterval(tick, 1000);
    return () => clearInterval(timerRef.current);
  }, [phase, room?.turn_started_at, room?.current_pick, isMyTurn, play, cfg.timer_seconds]);

  // ─── Countdown ───
  useEffect(() => {
    if (phase !== "countdown") return;
    setCdVal(5);
    const iv = setInterval(() => { setCdVal(t => { play(SFX.tick); VIB.tick(); if (t <= 1) { clearInterval(iv); startDraft(); return 0; } return t - 1; }); }, 1000);
    return () => clearInterval(iv);
  }, [phase, play]);

  // ─── Realtime ───
  useEffect(() => {
    if (!room?.id) return;
    const rSub = supabase.channel(`r-${room.id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${room.id}` }, ({ new: nr }) => {
        setRoom(nr);
        if (nr.status === "countdown" && phase === "lobby") setPhase("countdown");
        else if (nr.status === "live" && phase !== "live") setPhase("live");
        else if (nr.status === "complete") { setPhase("complete"); play(SFX.complete); play(SFX.celebrate); VIB.win(); setShowConfetti(true); }
      }).subscribe();
    const pSub = supabase.channel(`p-${room.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "picks", filter: `room_id=eq.${room.id}` }, ({ new: np }) => {
        setPicks(prev => prev.find(p => p.id === np.id) ? prev : [...prev, np]);
        if (np.user_id !== USER_ID) {
          const pl = pool.find(p => p.id === np.player_id);
          if (pl) addToast(`${pa.find(x => x.id === np.user_id)?.name || "?"} picked ${pl.name}${np.is_auto ? " (auto)" : ""}`);
          play(SFX.otherPick); VIB.light();
        }
      }).subscribe();
    return () => { supabase.removeChannel(rSub); supabase.removeChannel(pSub); };
  }, [room?.id, phase, pool, play, pa]);

  // ─── Actions ───
  async function createRoom() {
    const capsSum = Object.values(cfgCaps).reduce((a, b) => a + b, 0);
    if (capsSum < 2) { addToast("Team size too small"); play(SFX.error); return; }
    const c = { max_players: cfgMaxP, team_size: capsSum, timer_seconds: cfgTimer, role_caps: cfgCaps };
    const { data, error } = await supabase.rpc("create_room", { p_config: c });
    if (error) { addToast(error.message); play(SFX.error); return; }
    await joinRoom(data.room_id);
  }

  async function joinRoom(rid) {
    const { data, error } = await supabase.rpc("join_room", { p_room_id: rid, p_user_id: USER_ID, p_user_name: name });
    if (error) { addToast(error.message); play(SFX.error); return; }
    play(SFX.join); VIB.med();
    setMyPos(data.position);
    const { data: rd } = await supabase.from("rooms").select("*").eq("id", rid).single();
    setRoom(rd);
    const { data: ep } = await supabase.from("picks").select("*").eq("room_id", rid).order("pick_number");
    setPicks(ep || []);
    prevPick.current = rd?.current_pick ?? -1;
    setPhase(rd.status === "lobby" ? "lobby" : rd.status);
  }

  async function startDraft() { if (room?.id) await supabase.rpc("start_draft", { p_room_id: room.id }); }

  async function makePick(pid) {
    if (!isMyTurn) return;
    const pl = pool.find(p => p.id === pid);
    if (pl && isRoleCapped(pl.role)) { addToast(`${pl.role} cap reached!`); play(SFX.error); VIB.heavy(); return; }
    const { data, error } = await supabase.rpc("make_pick", { p_room_id: room.id, p_user_id: USER_ID, p_player_id: pid, p_is_auto: false });
    if (error) { addToast(error.message); play(SFX.error); return; }
    play(SFX.pick); VIB.med();
  }

  function triggerAuto() {
    if (!room?.id) return;
    if (cTurnUid === USER_ID) { play(SFX.auto); VIB.heavy(); doAuto(); }
    else {
      const np = cpn + 1, nPos = np < totalPicks ? snakePos(np, roomSize) : -1;
      if (nPos >= 0 && pa[nPos]?.id === USER_ID) autoRef.current = setTimeout(doAuto, 2000);
    }
  }
  async function doAuto() { if (room?.id) try { await supabase.rpc("auto_pick_top_available", { p_room_id: room.id }); } catch (e) {} }
  useEffect(() => () => { if (autoRef.current) clearTimeout(autoRef.current); }, [room?.current_pick]);

  function restart() { setRoom(null); setPicks([]); setPhase("join"); setRoleFilter("All"); setExpRounds({}); prevPick.current = -1; setShowConfetti(false); }

  const filtered = useMemo(() => roleFilter === "All" ? pool : pool.filter(p => p.role === roleFilter), [pool, roleFilter]);
  const roundOrder = useMemo(() => Array.from({ length: roomSize }, (_, i) => {
    const pn = cRound * roomSize + i, pos = snakePos(pn, roomSize);
    const pick = picks.find(p => p.pick_number === pn);
    return { pn, pos, pick, player: pick ? pool.find(pl => pl.id === pick.player_id) : null };
  }), [cRound, roomSize, picks, pool]);

  const status = useMemo(() => {
    if (phase !== "live") return { main: "", sub: "" };
    if (isMyTurn) return { main: `Your Turn — Pick ${myPicks.length + 1} of ${cfg.team_size}`, sub: timer <= 10 ? "⏰ Hurry up!" : "" };
    const tn = getPosName(cPos);
    let away = 0;
    for (let i = 1; i < roomSize; i++) { const fp = cpn + i; if (fp >= totalPicks) break; away++; if (snakePos(fp, roomSize) === myPos) break; }
    const mySnake = Array.from({ length: roomSize }, (_, i) => snakePos(cRound * roomSize + i, roomSize)).indexOf(myPos);
    if (mySnake > cpn % roomSize) return { main: `${tn}'s Turn`, sub: `You in ${away} pick${away > 1 ? "s" : ""} (~${away * 15}s)` };
    return { main: `${tn}'s Turn`, sub: "Next round" };
  }, [phase, isMyTurn, timer, cPos, cpn, myPos, myPicks, cfg.team_size, totalPicks, roomSize, cRound, getPosName]);

  function applyPreset(i) {
    const p = PRESETS[i];
    setSelPreset(i); setCfgMaxP(p.max_players); setCfgCaps({ ...p.role_caps }); setCfgTimer(p.timer);
  }

  const capsSum = Object.values(cfgCaps).reduce((a, b) => a + b, 0);

  // ─── Global styles ───
  const globalCSS = `@keyframes toastIn{0%{opacity:0;transform:translateY(-10px)}100%{opacity:1;transform:translateY(0)}}@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}@keyframes glow{0%,100%{box-shadow:0 0 8px ${B.greenGlow}}50%{box-shadow:0 0 20px ${B.green}40}}`;

  // ════════════════════════════════════════
  // RENDER
  // ════════════════════════════════════════

  // NAME
  if (!hasName || phase === "name") return (
    <div style={S.center}>
      <style>{globalCSS}</style>
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ ...S.logo, fontSize: 42, marginBottom: 4 }}>Dream Draft</h1>
        <p style={S.tagline}>LIVE IPL FANTASY DRAFT</p>
      </div>
      <div style={S.card}>
        <input style={S.input} value={name} onChange={e => setName(e.target.value)} placeholder="What should we call you?" maxLength={16}
          onKeyDown={e => { if (e.key === "Enter" && name.trim()) { localStorage.setItem("dd_name", name.trim()); setHasName(true); setPhase("join"); } }} autoFocus />
        <button style={S.btn(!name.trim())} onClick={() => { if (!name.trim()) return; localStorage.setItem("dd_name", name.trim()); setHasName(true); setPhase("join"); }}>
          Let's Go 🚀
        </button>
      </div>
    </div>
  );

  // JOIN / CONFIG
  if (phase === "join") return (
    <div style={S.app}>
      <style>{globalCSS}</style>
      <div style={{ padding: "20px 0 12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <span style={S.logoSm}>Dream Draft</span>
          <span style={{ color: B.muted, fontSize: 12, marginLeft: 8 }}>Hey, {name}</span>
        </div>
        <button style={{ background: "none", border: "none", color: B.muted, fontSize: 12, cursor: "pointer", textDecoration: "underline" }}
          onClick={() => { setHasName(false); setPhase("name"); }}>Change name</button>
      </div>

      {/* Presets */}
      <div style={S.card}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 14, color: B.sub }}>CHOOSE FORMAT</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {PRESETS.map((p, i) => (
            <button key={i} onClick={() => applyPreset(i)} style={{
              padding: "14px 12px", borderRadius: 12, border: `2px solid ${selPreset === i ? B.green : B.border}`,
              background: selPreset === i ? `${B.green}10` : B.surface, cursor: "pointer", textAlign: "left", transition: "all .2s",
              boxShadow: selPreset === i ? `0 0 12px ${B.greenGlow}` : "none",
            }}>
              <div style={{ fontSize: 20, marginBottom: 4 }}>{p.icon}</div>
              <div style={{ fontWeight: 700, fontSize: 14, color: selPreset === i ? B.green : B.text }}>{p.label}</div>
              <div style={{ fontSize: 11, color: B.muted, marginTop: 2 }}>{p.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Custom Caps */}
      <div style={S.card}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, color: B.sub }}>CUSTOMIZE SQUAD</div>
        <div style={S.capsGrid}>
          {["BAT", "BOWL", "AR", "WK"].map(r => (
            <div key={r} style={S.capInput}>
              <span style={{ fontSize: 18 }}>{RI[r]}</span>
              <span style={{ flex: 1, fontSize: 13, color: B.sub, fontWeight: 600 }}>{r}</span>
              <input type="number" min="0" max="8" value={cfgCaps[r]}
                onChange={e => { const v = Math.max(0, parseInt(e.target.value) || 0); setCfgCaps(c => ({ ...c, [r]: v })); }}
                style={S.capNum} />
            </div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12, fontSize: 13 }}>
          <span style={{ color: B.sub }}>Squad size: <strong style={{ color: capsSum >= 2 ? B.green : B.red }}>{capsSum}</strong></span>
          <span style={{ color: B.sub }}>Players: <strong>{cfgMaxP}</strong></span>
        </div>

        {/* Player count */}
        <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
          {[2, 3, 4, 5, 6].map(n => (
            <button key={n} onClick={() => setCfgMaxP(n)} style={{
              ...S.chip(cfgMaxP === n), flex: 1, textAlign: "center",
            }}>{n}P</button>
          ))}
        </div>

        {/* Timer */}
        <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
          {[30, 45, 60].map(t => (
            <button key={t} onClick={() => setCfgTimer(t)} style={{ ...S.chip(cfgTimer === t), flex: 1, textAlign: "center" }}>{t}s</button>
          ))}
        </div>

        <button style={S.btn(capsSum < 2)} onClick={() => { if (capsSum >= 2) createRoom(); }}>
          Create Room ✨
        </button>
      </div>

      {/* Join */}
      <div style={S.card}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, color: B.sub }}>JOIN A ROOM</div>
        <input style={S.input} value={roomInput} onChange={e => setRoomInput(e.target.value)} placeholder="Paste room code"
          onKeyDown={e => { if (e.key === "Enter" && roomInput.trim()) joinRoom(roomInput.trim()); }} />
        <button style={S.btnOutline} onClick={() => roomInput.trim() && joinRoom(roomInput.trim())}>Join →</button>
      </div>
    </div>
  );

  // LOBBY
  if (phase === "lobby") return (
    <div style={S.center}>
      <style>{globalCSS}</style>
      <h1 style={{ ...S.logo, marginBottom: 4 }}>Dream Draft</h1>
      <p style={{ color: B.muted, fontSize: 13, marginBottom: 24 }}>Waiting for players...</p>
      <div style={S.cardGlow}>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", marginBottom: 20, flexWrap: "wrap" }}>
          {Array.from({ length: roomSize }, (_, i) => (
            <div key={i} style={{ textAlign: "center" }}>
              <div style={S.dot(i < pa.length)}>{i < pa.length ? pa[i].name?.[0]?.toUpperCase() : "?"}</div>
              <div style={{ fontSize: 10, color: i < pa.length ? B.text : B.muted, marginTop: 6, maxWidth: 52, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: i < pa.length && pa[i].id === USER_ID ? 800 : 400 }}>
                {i < pa.length ? (pa[i].id === USER_ID ? "You" : pa[i].name) : "—"}
              </div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 48, fontWeight: 900, background: B.gradient, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", textAlign: "center" }}>{pa.length}/{roomSize}</div>
        <p style={{ textAlign: "center", color: B.muted, fontSize: 13, margin: "8px 0 16px" }}>Position #{myPos + 1} • {cfg.timer_seconds}s timer</p>
        <div style={{ background: B.surface, borderRadius: 10, padding: "10px 14px", fontSize: 12, color: B.sub, textAlign: "center", marginBottom: 16 }}>
          Squad: {Object.entries(cfg.role_caps).map(([r, c]) => `${RI[r]}${c}`).join("  ")}
        </div>

        {/* Room code — inside card, prominent */}
        <div style={{ background: B.bg, borderRadius: 10, padding: "12px 16px", border: `1px dashed ${B.borderLight}`, cursor: "pointer", transition: "all .2s" }}
          onClick={() => { navigator.clipboard?.writeText(room?.id); addToast("Room code copied!"); VIB.light(); play(SFX.tick); }}>
          <div style={{ fontSize: 11, color: B.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1, marginBottom: 6, textAlign: "center" }}>Share this code to invite players</div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <code style={{ fontSize: 14, color: B.green, fontWeight: 700, letterSpacing: 0.5, wordBreak: "break-all", textAlign: "center" }}>{room?.id}</code>
            <span style={{ fontSize: 16 }}>📋</span>
          </div>
          <div style={{ fontSize: 10, color: B.muted, textAlign: "center", marginTop: 6 }}>Tap to copy</div>
        </div>
      </div>
      <div style={S.toastWrap}>{toasts.map(t => <div key={t.id} style={S.toast}>{t.msg}</div>)}</div>
    </div>
  );

  // COUNTDOWN
  if (phase === "countdown") return (
    <div style={S.center}>
      <style>{globalCSS}</style>
      <div style={{ fontSize: 96, fontWeight: 900, background: B.gradient, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", animation: "pulse 1s infinite" }}>{cdVal}</div>
      <p style={{ color: B.sub, fontSize: 16, marginTop: 16, fontWeight: 600 }}>Get ready to draft!</p>
    </div>
  );

  // COMPLETE
  if (phase === "complete") return (
    <div style={S.center}>
      <style>{globalCSS}</style>
      {showConfetti && <Confetti />}
      <div style={{ marginBottom: 8 }}>
        <span style={{ fontSize: 48 }}>🏆</span>
      </div>
      <h1 style={{ ...S.logo, fontSize: 36, marginBottom: 4 }}>Draft Complete!</h1>
      <p style={{ color: B.sub, fontSize: 15, marginBottom: 24 }}>{name}'s Squad</p>
      <div style={S.teamCard}>
        {myPicks.map((pk, i) => {
          const pl = pool.find(p => p.id === pk.player_id);
          if (!pl) return null;
          return (
            <div key={pk.id} style={S.teamRow}>
              <div style={S.teamSlot}>{i + 1}</div>
              <div style={S.pAvatar(pl.team)}>{RI[pl.role]}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={S.pName}>{pl.name}</div>
                <div style={S.pMeta}><span style={{ color: TC[pl.team], fontWeight: 700 }}>{pl.team}</span><span>{pl.role}</span></div>
              </div>
              {pk.is_auto && <span style={{ fontSize: 10, color: B.amber, fontWeight: 600, background: `${B.amber}15`, padding: "2px 8px", borderRadius: 4 }}>auto</span>}
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 16, fontSize: 12, color: B.muted }}>
        {Object.entries(cfg.role_caps).map(([r, c]) => `${RI[r]} ${myRoleCounts[r]}/${c}`).join("  ")}
      </div>
      <button style={{ ...S.btn(false), maxWidth: 300, marginTop: 24 }} onClick={restart}>New Draft 🔄</button>
    </div>
  );

  // ════════════════════════════════════════
  // LIVE DRAFT
  // ════════════════════════════════════════
  const fwd = cRound % 2 === 0;

  return (
    <div style={S.app}>
      <style>{globalCSS}</style>
      <div style={S.toastWrap}>{toasts.map(t => <div key={t.id} style={S.toast}>{t.msg}</div>)}</div>

      {/* Status */}
      <div style={S.statusBar(isMyTurn)}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 800 }}>{status.main}</div>
          {status.sub && <div style={{ fontSize: 12, color: timer <= 10 && isMyTurn ? B.red : B.sub, marginTop: 2, fontWeight: timer <= 10 ? 700 : 400 }}>{status.sub}</div>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          <span style={S.badge}>#{myPos + 1}</span>
          <div style={S.timer(timer)}>{timer}s</div>
          <button onClick={() => setMuted(m => !m)} style={{ background: "none", border: "none", color: muted ? B.muted : B.sub, cursor: "pointer", fontSize: 16, padding: 4 }}>
            {muted ? "🔇" : "🔊"}
          </button>
        </div>
      </div>

      {/* Snake hint */}
      {cRound === 0 && <div style={{ textAlign: "center", padding: "10px 0" }}>
        <span style={{ color: B.muted, fontSize: 12, padding: "6px 14px", background: B.surface, borderRadius: 8, border: `1px solid ${B.border}` }}>
          Order reverses every round (1→{roomSize}, then {roomSize}→1)
        </span>
      </div>}

      {/* Completed rounds */}
      {Array.from({ length: cRound }, (_, r) => (
        <div key={r}>
          <div style={S.completedRound} onClick={() => setExpRounds(p => ({ ...p, [r]: !p[r] }))}>
            {expRounds[r] ? "▾" : "▸"} Round {r + 1}
          </div>
          {expRounds[r] && <div style={S.boardGrid(roomSize)}>
            {Array.from({ length: roomSize }, (_, i) => {
              const pn = r * roomSize + i, pos = snakePos(pn, roomSize);
              const pk = picks.find(p => p.pick_number === pn);
              const pl = pk ? pool.find(x => x.id === pk.player_id) : null;
              return (<div key={i} style={S.cell(false, false)}>
                <div style={S.cellUser(pos === myPos)}>{getPosName(pos)}</div>
                {pl && <><div style={{ fontWeight: 700, fontSize: 10, color: B.text, marginTop: 2 }}>{pl.name}</div><div style={{ fontSize: 9, color: TC[pl.team] }}>{pl.team}</div></>}
              </div>);
            })}
          </div>}
        </div>
      ))}

      {/* Current round */}
      <div style={{ padding: "12px 0" }}>
        <div style={{ fontSize: 11, color: B.muted, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>Round {cRound + 1} {fwd ? "→" : "←"}</div>
        <div style={S.boardGrid(roomSize)}>
          {roundOrder.map(({ pn, pos, pick, player }) => {
            const act = pn === cpn && !pick, mine = pos === myPos;
            return (<div key={pn} style={{ ...S.cell(act, mine), ...(act && mine ? { animation: "glow 2s infinite" } : {}) }}>
              <div style={S.cellUser(mine)}>{mine ? "You" : getPosName(pos)}</div>
              {player ? <><div style={{ fontWeight: 700, fontSize: 10, color: B.text, marginTop: 2 }}>{player.name}</div><div style={{ fontSize: 9, color: TC[player.team] }}>{player.team}</div></>
                : act ? <div style={S.timer(timer)}>{timer}s</div>
                : <div style={{ color: B.muted, fontSize: 14 }}>{fwd ? "→" : "←"}</div>}
            </div>);
          })}
        </div>
      </div>

      {/* Player list */}
      <div style={S.listSection}>
        <div style={S.roleComp}>
          <span style={{ color: B.muted, fontWeight: 600 }}>Squad:</span>
          {Object.entries(cfg.role_caps).map(([r, cap]) => (
            <span key={r} style={S.capTag(myRoleCounts[r], cap)}>
              {RI[r]} {myRoleCounts[r]}/{cap}{myRoleCounts[r] >= cap ? " ✓" : ""}
            </span>
          ))}
        </div>
        <div style={S.chips}>
          {["All", "BAT", "BOWL", "AR", "WK"].map(r => (
            <button key={r} style={S.chip(roleFilter === r)} onClick={() => setRoleFilter(r)}>
              {r === "All" ? "All Players" : `${RI[r]} ${r}`}
            </button>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 52px 60px", padding: "6px 0", fontSize: 10, color: B.muted, fontWeight: 700, textTransform: "uppercase", borderBottom: `1px solid ${B.border}` }}>
          <span>Player</span><span style={{ textAlign: "right" }}>Score</span><span />
        </div>
        <div style={{ overflowY: "auto", maxHeight: "40vh" }}>
          {filtered.map(pl => {
            const drafted = draftedIds.has(pl.id), capped = !drafted && isRoleCapped(pl.role);
            return (<div key={pl.id} style={S.pRow(drafted, capped)}>
              <div style={S.pInfo}>
                <div style={S.pAvatar(pl.team)}>{RI[pl.role]}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={S.pName}>{pl.name}</div>
                  <div style={S.pMeta}>
                    <span style={{ color: TC[pl.team], fontWeight: 700 }}>{pl.team}</span>
                    <span>{pl.role}</span>
                    {capped && <span style={{ color: B.amber, fontSize: 10, fontWeight: 700 }}>FULL</span>}
                    {drafted && <span style={{ color: B.red, fontSize: 10 }}>TAKEN</span>}
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: B.sub, textAlign: "right" }}>{pl.ranking_score}</div>
              <div style={{ display: "flex", justifyContent: "center" }}>
                {isMyTurn && !drafted && !capped ?
                  <button style={S.btnSm(false)} onClick={() => makePick(pl.id)}>Pick</button>
                  : <div style={{ width: 52 }} />}
              </div>
            </div>);
          })}
        </div>
      </div>
    </div>
  );
}