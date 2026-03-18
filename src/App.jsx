// ============================================
// Snake Draft v1 — React Frontend
// ============================================
// File: src/App.jsx
//
// Setup:
//   npx create-vite@latest snake-draft -- --template react
//   cd snake-draft
//   npm install @supabase/supabase-js
//   Replace src/App.jsx with this file
//   Create src/supabase.js (see bottom of file)
//   npm run dev

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { supabase } from "./supabase";

// ─── Constants ───
const ROOM_SIZE = 6;
const TOTAL_ROUNDS = 6;
const TOTAL_PICKS = ROOM_SIZE * TOTAL_ROUNDS; // 36
const PICK_TIMER_SECONDS = 45;

// ─── Snake order helper (matches the SQL function) ───
function getSnakePosition(pickNumber, roomSize = 6) {
  const round = Math.floor(pickNumber / roomSize);
  const posInRound = pickNumber % roomSize;
  return round % 2 === 0 ? posInRound : roomSize - 1 - posInRound;
}

function getCurrentRound(pickNumber) {
  return Math.floor(pickNumber / ROOM_SIZE);
}

// ─── Generate or retrieve anonymous user ID ───
function getUserId() {
  let id = sessionStorage.getItem("draft_user_id");
  if (!id) {
    id = "user_" + Math.random().toString(36).slice(2, 10);
    sessionStorage.setItem("draft_user_id", id);
  }
  return id;
}

const USER_ID = getUserId();

// ─── Styles (minimal, functional) ───
const css = {
  app: {
    fontFamily: "system-ui, sans-serif",
    maxWidth: 600,
    margin: "0 auto",
    padding: 16,
    background: "#0a0e17",
    color: "#e2e8f0",
    minHeight: "100vh",
  },
  h1: { fontSize: 24, margin: "0 0 16px" },
  h2: { fontSize: 18, margin: "16px 0 8px", color: "#94a3b8" },
  btn: {
    padding: "8px 16px",
    borderRadius: 6,
    border: "none",
    background: "#10b981",
    color: "#fff",
    fontWeight: 600,
    cursor: "pointer",
    fontSize: 14,
  },
  btnDisabled: {
    padding: "8px 16px",
    borderRadius: 6,
    border: "none",
    background: "#1e293b",
    color: "#475569",
    fontWeight: 600,
    cursor: "default",
    fontSize: 14,
  },
  statusBar: (active) => ({
    padding: "12px 16px",
    borderRadius: 8,
    background: active ? "#065f46" : "#1e293b",
    marginBottom: 12,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  }),
  timer: (sec) => ({
    fontSize: 24,
    fontWeight: 800,
    color: sec > 20 ? "#10b981" : sec > 10 ? "#f59e0b" : "#ef4444",
  }),
  boardRow: {
    display: "grid",
    gridTemplateColumns: "repeat(6, 1fr)",
    gap: 4,
    marginBottom: 8,
  },
  cell: (active, mine) => ({
    padding: 8,
    borderRadius: 6,
    background: active && mine ? "#0d2818" : active ? "#1a1f2e" : "#131a2b",
    border: active && mine
      ? "2px solid #10b981"
      : active
      ? "2px solid #334155"
      : "1px solid #1e293b",
    textAlign: "center",
    fontSize: 11,
    minHeight: 56,
  }),
  playerRow: (drafted) => ({
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "8px 12px",
    borderBottom: "1px solid #1e293b",
    opacity: drafted ? 0.3 : 1,
  }),
  toast: {
    position: "fixed",
    top: 12,
    left: "50%",
    transform: "translateX(-50%)",
    background: "#1e293b",
    color: "#e2e8f0",
    padding: "8px 16px",
    borderRadius: 8,
    fontSize: 13,
    zIndex: 100,
    boxShadow: "0 4px 12px rgba(0,0,0,.5)",
  },
  roleChips: {
    display: "flex",
    gap: 6,
    marginBottom: 8,
    flexWrap: "wrap",
  },
  chip: (active) => ({
    padding: "4px 12px",
    borderRadius: 16,
    background: active ? "#10b981" : "#1e293b",
    color: active ? "#fff" : "#94a3b8",
    border: "none",
    cursor: "pointer",
    fontSize: 12,
    fontWeight: 600,
  }),
  teamRow: {
    display: "flex",
    gap: 12,
    padding: "8px 12px",
    borderBottom: "1px solid #1e293b",
    alignItems: "center",
  },
};

// ============================================
// MAIN APP
// ============================================

export default function App() {
  // ─── Core state ───
  const [room, setRoom] = useState(null); // room row from DB
  const [picks, setPicks] = useState([]); // all picks in this room
  const [playersPool, setPlayersPool] = useState([]); // static player list
  const [myPosition, setMyPosition] = useState(-1); // 0-5 draft position

  // ─── UI state ───
  const [phase, setPhase] = useState("join"); // join | lobby | countdown | live | complete
  const [timer, setTimer] = useState(0);
  const [countdownTimer, setCountdownTimer] = useState(5);
  const [toast, setToast] = useState(null);
  const [roleFilter, setRoleFilter] = useState("All");
  const [roomIdInput, setRoomIdInput] = useState("");

  const timerRef = useRef(null);
  const autoPickRef = useRef(null);

  // ─── Computed values ───
  const draftedPlayerIds = useMemo(
    () => new Set(picks.map((p) => p.player_id)),
    [picks]
  );

  const currentPickNumber = room?.current_pick ?? 0;
  const currentPosition = getSnakePosition(currentPickNumber);
  const isMyTurn =
    phase === "live" && room?.players?.[currentPosition] === USER_ID;
  const currentRound = getCurrentRound(currentPickNumber);

  const myPicks = useMemo(
    () => picks.filter((p) => p.user_id === USER_ID),
    [picks]
  );

  const myRoleCounts = useMemo(() => {
    const counts = { BAT: 0, BOWL: 0, AR: 0, WK: 0 };
    myPicks.forEach((pick) => {
      const player = playersPool.find((p) => p.id === pick.player_id);
      if (player) counts[player.role]++;
    });
    return counts;
  }, [myPicks, playersPool]);

  // ─── Toast helper ───
  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  // ─── Load players pool (once) ───
  useEffect(() => {
    supabase
      .from("players_pool")
      .select("*")
      .order("ranking_score", { ascending: false })
      .then(({ data }) => {
        if (data) setPlayersPool(data);
      });
  }, []);

  // ─── Compute timer from server timestamp ───
  useEffect(() => {
    if (phase !== "live" || !room?.turn_started_at) return;

    const tick = () => {
      const started = new Date(room.turn_started_at).getTime();
      const elapsed = (Date.now() - started) / 1000;
      const remaining = Math.max(0, PICK_TIMER_SECONDS - Math.floor(elapsed));
      setTimer(remaining);

      // If timer expired and it's the active user's client, trigger auto-pick
      if (remaining <= 0) {
        clearInterval(timerRef.current);
        triggerAutoPick();
      }
    };

    tick();
    timerRef.current = setInterval(tick, 1000);
    return () => clearInterval(timerRef.current);
  }, [phase, room?.turn_started_at, room?.current_pick]);

  // ─── Countdown timer (lobby full → draft start) ───
  useEffect(() => {
    if (phase !== "countdown") return;
    setCountdownTimer(5);
    const interval = setInterval(() => {
      setCountdownTimer((t) => {
        if (t <= 1) {
          clearInterval(interval);
          startDraft();
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [phase]);

  // ─── Realtime subscriptions ───
  useEffect(() => {
    if (!room?.id) return;

    // Subscribe to room changes
    const roomSub = supabase
      .channel(`room-${room.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "rooms",
          filter: `id=eq.${room.id}`,
        },
        (payload) => {
          const newRoom = payload.new;
          setRoom(newRoom);

          // Update phase based on room status
          if (newRoom.status === "countdown" && phase === "lobby") {
            setPhase("countdown");
          } else if (newRoom.status === "live") {
            setPhase("live");
          } else if (newRoom.status === "complete") {
            setPhase("complete");
          }
        }
      )
      .subscribe();

    // Subscribe to new picks
    const picksSub = supabase
      .channel(`picks-${room.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "picks",
          filter: `room_id=eq.${room.id}`,
        },
        (payload) => {
          const newPick = payload.new;
          setPicks((prev) => {
            // Deduplicate
            if (prev.find((p) => p.id === newPick.id)) return prev;
            return [...prev, newPick];
          });

          // Show toast for other users' picks
          if (newPick.user_id !== USER_ID) {
            const player = playersPool.find(
              (p) => p.id === newPick.player_id
            );
            const userName =
              room.players?.indexOf(newPick.user_id) + 1 || "?";
            if (player) {
              showToast(
                `Player #${userName} picked ${player.name}${newPick.is_auto ? " (auto)" : ""}`
              );
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(roomSub);
      supabase.removeChannel(picksSub);
    };
  }, [room?.id, phase, playersPool]);

  // ─── Actions ───

  async function createRoom() {
    const { data, error } = await supabase
      .from("rooms")
      .insert({})
      .select()
      .single();
    if (error) {
      showToast("Failed to create room: " + error.message);
      return;
    }
    // Join the room we just created
    await joinRoom(data.id);
  }

  async function joinRoom(roomId) {
    const { data, error } = await supabase.rpc("join_room", {
      p_room_id: roomId,
      p_user_id: USER_ID,
    });
    if (error) {
      showToast("Failed to join: " + error.message);
      return;
    }

    setMyPosition(data.position);

    // Fetch full room state
    const { data: roomData } = await supabase
      .from("rooms")
      .select("*")
      .eq("id", roomId)
      .single();
    setRoom(roomData);

    // Fetch existing picks (for reconnect)
    const { data: existingPicks } = await supabase
      .from("picks")
      .select("*")
      .eq("room_id", roomId)
      .order("pick_number");
    setPicks(existingPicks || []);

    // Set phase based on room status
    setPhase(roomData.status === "lobby" ? "lobby" : roomData.status);
  }

  async function startDraft() {
    if (!room?.id) return;
    await supabase.rpc("start_draft", { p_room_id: room.id });
  }

  async function makePick(playerId) {
    if (!isMyTurn) return;

    const { data, error } = await supabase.rpc("make_pick", {
      p_room_id: room.id,
      p_user_id: USER_ID,
      p_player_id: playerId,
      p_is_auto: false,
    });

    if (error) {
      showToast(error.message);
      return;
    }

    if (data?.is_complete) {
      setPhase("complete");
    }
  }

  async function triggerAutoPick() {
    // Only one client should trigger this.
    // We use the current turn user's client as primary,
    // and the next user's client as fallback (2s delay).
    if (!room?.id) return;

    const isCurrentUser = room.players?.[currentPosition] === USER_ID;

    // Determine next user in snake order
    const nextPick = currentPickNumber + 1;
    const nextPosition =
      nextPick < TOTAL_PICKS ? getSnakePosition(nextPick) : -1;
    const isNextUser =
      nextPosition >= 0 && room.players?.[nextPosition] === USER_ID;

    if (isCurrentUser) {
      // I timed out — trigger immediately
      doAutoPick();
    } else if (isNextUser) {
      // I'm next — trigger as fallback after 2s
      autoPickRef.current = setTimeout(doAutoPick, 2000);
    }
    // Everyone else: do nothing, wait for room update
  }

  async function doAutoPick() {
    if (!room?.id) return;
    try {
      const { error } = await supabase.rpc("auto_pick_top_available", {
        p_room_id: room.id,
      });
      if (error && !error.message.includes("Timer has not expired")) {
        console.error("Auto-pick failed:", error.message);
      }
    } catch (e) {
      console.error("Auto-pick error:", e);
    }
  }

  // Clear fallback auto-pick timer when turn advances
  useEffect(() => {
    return () => {
      if (autoPickRef.current) clearTimeout(autoPickRef.current);
    };
  }, [room?.current_pick]);

  // ─── Filtered player list ───
  const filteredPlayers = useMemo(() => {
    if (roleFilter === "All") return playersPool;
    return playersPool.filter((p) => p.role === roleFilter);
  }, [playersPool, roleFilter]);

  // ─── Board data for current round ───
  const currentRoundOrder = useMemo(() => {
    return Array.from({ length: ROOM_SIZE }, (_, i) => {
      const pickNum = currentRound * ROOM_SIZE + i;
      const position = getSnakePosition(pickNum);
      const pick = picks.find((p) => p.pick_number === pickNum);
      const player = pick
        ? playersPool.find((pl) => pl.id === pick.player_id)
        : null;
      return { pickNum, position, pick, player };
    });
  }, [currentRound, picks, playersPool]);

  // ============================================
  // RENDER
  // ============================================

  // ─── Join Screen ───
  if (phase === "join") {
    return (
      <div style={css.app}>
        <h1 style={css.h1}>Snake Draft</h1>
        <p style={{ color: "#94a3b8", marginBottom: 24 }}>
          Your ID: <code>{USER_ID}</code>
        </p>

        <button style={css.btn} onClick={createRoom}>
          Create New Room
        </button>

        <div style={{ marginTop: 24 }}>
          <h2 style={css.h2}>Or join existing room:</h2>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              value={roomIdInput}
              onChange={(e) => setRoomIdInput(e.target.value)}
              placeholder="Room ID"
              style={{
                flex: 1,
                padding: 8,
                borderRadius: 6,
                border: "1px solid #334155",
                background: "#131a2b",
                color: "#e2e8f0",
                fontSize: 14,
              }}
            />
            <button
              style={css.btn}
              onClick={() => roomIdInput.trim() && joinRoom(roomIdInput.trim())}
            >
              Join
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ─── Lobby ───
  if (phase === "lobby") {
    const count = room?.players?.length || 0;
    return (
      <div style={css.app}>
        <h1 style={css.h1}>Lobby</h1>
        <p style={{ color: "#64748b", fontSize: 13, marginBottom: 8 }}>
          Room: <code>{room?.id}</code>
        </p>
        <p style={{ color: "#64748b", fontSize: 13, marginBottom: 16 }}>
          Share this ID with other players to join.
        </p>
        <div
          style={{
            fontSize: 48,
            fontWeight: 800,
            color: "#10b981",
            textAlign: "center",
            margin: "32px 0",
          }}
        >
          {count}/{ROOM_SIZE}
        </div>
        <p style={{ textAlign: "center", color: "#94a3b8" }}>
          {count < ROOM_SIZE
            ? "Waiting for players..."
            : "Room full! Starting soon..."}
        </p>
        <p style={{ textAlign: "center", color: "#64748b", marginTop: 8 }}>
          Your draft position: #{myPosition + 1}
        </p>
      </div>
    );
  }

  // ─── Countdown ───
  if (phase === "countdown") {
    return (
      <div style={css.app}>
        <div
          style={{
            textAlign: "center",
            marginTop: 80,
          }}
        >
          <div style={{ fontSize: 64, fontWeight: 800, color: "#10b981" }}>
            {countdownTimer}
          </div>
          <p style={{ color: "#94a3b8", marginTop: 16 }}>
            Draft starting...
          </p>
        </div>
      </div>
    );
  }

  // ─── Draft Complete ───
  if (phase === "complete") {
    return (
      <div style={css.app}>
        <h1 style={{ ...css.h1, color: "#10b981" }}>Draft Complete</h1>
        <p style={{ color: "#94a3b8", marginBottom: 24 }}>Your squad:</p>
        <div>
          {myPicks.map((pick, i) => {
            const player = playersPool.find((p) => p.id === pick.player_id);
            if (!player) return null;
            return (
              <div key={pick.id} style={css.teamRow}>
                <span
                  style={{ fontWeight: 700, color: "#475569", width: 24 }}
                >
                  {i + 1}
                </span>
                <span style={{ fontWeight: 600 }}>{player.name}</span>
                <span style={{ color: "#64748b", fontSize: 12 }}>
                  {player.team}
                </span>
                <span style={{ color: "#64748b", fontSize: 12 }}>
                  {player.role}
                </span>
                {pick.is_auto && (
                  <span
                    style={{
                      color: "#f59e0b",
                      fontSize: 11,
                      fontStyle: "italic",
                    }}
                  >
                    auto
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <button
          style={{ ...css.btn, marginTop: 24 }}
          onClick={() => {
            setRoom(null);
            setPicks([]);
            setPhase("join");
          }}
        >
          New Draft
        </button>
      </div>
    );
  }

  // ─── Live Draft ───
  const currentTurnUserId = room?.players?.[currentPosition];
  const currentTurnLabel = currentTurnUserId === USER_ID
    ? `Your Turn — Pick ${myPicks.length + 1} of ${TOTAL_ROUNDS}`
    : `Player #${currentPosition + 1}'s Turn`;

  // Estimate picks until my turn
  let picksUntilMe = null;
  if (!isMyTurn) {
    for (let i = 1; i < ROOM_SIZE; i++) {
      const futurePickNum = currentPickNumber + i;
      if (futurePickNum >= TOTAL_PICKS) break;
      if (getSnakePosition(futurePickNum) === myPosition) {
        picksUntilMe = i;
        break;
      }
    }
  }

  return (
    <div style={css.app}>
      {/* Toast */}
      {toast && <div style={css.toast}>{toast}</div>}

      {/* Status Bar */}
      <div style={css.statusBar(isMyTurn)}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>
            {currentTurnLabel}
          </div>
          <div style={{ fontSize: 12, color: "#94a3b8" }}>
            {isMyTurn && timer <= 10
              ? "Hurry up, time is running out!"
              : picksUntilMe
              ? `You in ${picksUntilMe} pick${picksUntilMe > 1 ? "s" : ""} (~${picksUntilMe * 15}s)`
              : !isMyTurn
              ? "Your next pick is next round"
              : ""}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 11, color: "#475569" }}>
            Pick #{myPosition + 1}
          </span>
          <div style={css.timer(timer)}>{timer}s</div>
        </div>
      </div>

      {/* Snake hint — round 0 only */}
      {currentRound === 0 && (
        <div
          style={{
            textAlign: "center",
            color: "#64748b",
            fontSize: 12,
            padding: "8px",
            background: "#131a2b",
            borderRadius: 6,
            margin: "8px 0",
          }}
        >
          Draft order reverses every round (1→6, then 6→1)
        </div>
      )}

      {/* Board — current round only */}
      <div style={{ margin: "12px 0" }}>
        <div
          style={{
            fontSize: 11,
            color: "#475569",
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: 1,
            marginBottom: 6,
          }}
        >
          Round {currentRound + 1}{" "}
          {currentRound % 2 === 0 ? "→" : "←"}
        </div>
        <div style={css.boardRow}>
          {currentRoundOrder.map(({ pickNum, position, pick, player }) => {
            const isActive = pickNum === currentPickNumber && !pick;
            const isMine = position === myPosition;
            return (
              <div
                key={pickNum}
                style={css.cell(isActive, isMine)}
              >
                <div
                  style={{
                    fontSize: 9,
                    color: isMine ? "#10b981" : "#475569",
                    fontWeight: isMine ? 700 : 400,
                    marginBottom: 2,
                  }}
                >
                  {isMine ? "You" : `#${position + 1}`}
                </div>
                {player ? (
                  <>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: 10,
                        color: "#e2e8f0",
                      }}
                    >
                      {player.name}
                    </div>
                    <div style={{ fontSize: 9, color: "#64748b" }}>
                      {player.team}
                    </div>
                  </>
                ) : isActive ? (
                  <div style={css.timer(timer)}>{timer}s</div>
                ) : (
                  <div style={{ color: "#334155", fontSize: 14 }}>
                    {currentRound % 2 === 0 ? "→" : "←"}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Role composition */}
      <div
        style={{
          display: "flex",
          gap: 12,
          fontSize: 12,
          color: "#64748b",
          padding: "8px 0",
          borderTop: "1px solid #1e293b",
        }}
      >
        <span>Your team:</span>
        {Object.entries(myRoleCounts).map(([role, count]) => (
          <span
            key={role}
            style={{ color: count > 0 ? "#e2e8f0" : "#334155" }}
          >
            {count} {role}
          </span>
        ))}
      </div>

      {/* Role filter */}
      <div style={css.roleChips}>
        {["All", "BAT", "BOWL", "AR", "WK"].map((r) => (
          <button
            key={r}
            style={css.chip(roleFilter === r)}
            onClick={() => setRoleFilter(r)}
          >
            {r}
          </button>
        ))}
      </div>

      {/* Player list header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          padding: "4px 12px",
          fontSize: 11,
          color: "#475569",
          fontWeight: 600,
          textTransform: "uppercase",
          borderBottom: "1px solid #1e293b",
        }}
      >
        <span>Player</span>
        <span>Score</span>
      </div>

      {/* Player list */}
      <div style={{ overflowY: "auto", maxHeight: "40vh" }}>
        {filteredPlayers.map((player) => {
          const drafted = draftedPlayerIds.has(player.id);
          return (
            <div key={player.id} style={css.playerRow(drafted)}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontWeight: 600, fontSize: 14 }}>
                  {player.name}
                </span>
                <span style={{ fontSize: 11, color: "#64748b" }}>
                  {player.team}
                </span>
                <span style={{ fontSize: 11, color: "#475569" }}>
                  {player.role}
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ fontSize: 13, color: "#94a3b8" }}>
                  {player.ranking_score}
                </span>
                {isMyTurn && !drafted ? (
                  <button
                    style={css.btn}
                    onClick={() => makePick(player.id)}
                  >
                    Pick
                  </button>
                ) : (
                  <div style={{ width: 52 }} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


// ============================================
// FILE: src/supabase.js
// ============================================
// Create this file separately:
//
// import { createClient } from "@supabase/supabase-js";
//
// export const supabase = createClient(
//   "YOUR_SUPABASE_URL",     // e.g. https://abc123.supabase.co
//   "YOUR_SUPABASE_ANON_KEY" // from Supabase dashboard → Settings → API
// );