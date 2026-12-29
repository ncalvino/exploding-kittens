const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const PORT = process.env.PORT || 3000;

// Buscador inteligente de cartas (ignora mayúsculas/minúsculas y acepta png/jpg/jpeg/webp)
const cardsDir = path.join(__dirname, 'public', 'cards');
app.get('/cards/:cardName', (req, res) => {
  const requested = path.parse(req.params.cardName).name.toLowerCase();
  try {
    if (fs.existsSync(cardsDir)) {
      const files = fs.readdirSync(cardsDir);
      const match = files.find(f => path.parse(f).name.toLowerCase() === requested);
      if (match) return res.sendFile(path.join(cardsDir, match));
    }
  } catch (e) {}
  res.status(404).end();
});

app.use(express.static(path.join(__dirname, 'public')));

const rooms = {};

const CARD_TYPES = {
  EXPLODING_KITTEN: { type: 'EXPLODING_KITTEN', name: 'Exploding Kitten', bg: '#1a1a1a', text: '#ff5252' },
  DEFUSE:           { type: 'DEFUSE',           name: 'Desactivación',    bg: '#2e7d32', text: '#fff' },
  ATTACK:           { type: 'ATTACK',           name: 'Ataque (x2)',      bg: '#ef6c00', text: '#fff' },
  TARGETED_ATTACK:  { type: 'TARGETED_ATTACK',  name: 'Ataque Dirigido',  bg: '#d84315', text: '#fff' },
  SKIP:             { type: 'SKIP',             name: 'Pasar',            bg: '#0288d1', text: '#fff' },
  FAVOR:            { type: 'FAVOR',            name: 'Favor',            bg: '#37474f', text: '#fff' },
  SHUFFLE:          { type: 'SHUFFLE',          name: 'Barajar',          bg: '#6d4c41', text: '#fff' },
  SEE_THE_FUTURE:   { type: 'SEE_THE_FUTURE',   name: 'Ver Futuro (x3)',  bg: '#d81b60', text: '#fff' },
  ALTER_THE_FUTURE: { type: 'ALTER_THE_FUTURE', name: 'Alterar Futuro',   bg: '#7b1fa2', text: '#fff' },
  ROBO_EVASIVO:     { type: 'ROBO_EVASIVO',     name: 'Robo Evasivo',     bg: '#00838f', text: '#fff' },
  NOPE:             { type: 'NOPE',             name: 'Va a ser que no',  bg: '#c62828', text: '#fff' },
  TACOCAT:          { type: 'TACOCAT',          name: 'Tacocat',          bg: '#f4c430', text: '#111', isCat: true },
  CATTERMELON:      { type: 'CATTERMELON',      name: 'Gato Sandía',      bg: '#66bb6a', text: '#fff', isCat: true },
  POTATO_CAT:       { type: 'POTATO_CAT',       name: 'Gato Papa',        bg: '#a1887f', text: '#fff', isCat: true },
  BEARD_CAT:        { type: 'BEARD_CAT',        name: 'Gato Barbudo',     bg: '#8d6e63', text: '#fff', isCat: true },
  RAINBOW_CAT:      { type: 'RAINBOW_CAT',      name: 'Gato Arcoíris',    bg: '#ec407a', text: '#fff', isCat: true },
  WILD_CAT:         { type: 'WILD_CAT',         name: 'Gato Salvaje',     bg: '#ff8f00', text: '#fff', isCat: true }
};

function makeCard(type) {
  return { id: `${type}_${Math.random().toString(36).slice(2, 7)}`, ...CARD_TYPES[type] };
}

function createDeck(playerCount) {
  const deck = [];
  const add = (type, qty) => { for (let i = 0; i < qty; i++) deck.push(makeCard(type)); };
  const s = playerCount <= 3, l = playerCount >= 8;

  add('ATTACK', s ? 2 : (l ? 5 : 3));
  add('TARGETED_ATTACK', s ? 2 : (l ? 5 : 3));
  add('SKIP', s ? 4 : (l ? 10 : 6));
  add('FAVOR', s ? 2 : (l ? 6 : 4));
  add('SHUFFLE', s ? 2 : (l ? 6 : 4));
  add('SEE_THE_FUTURE', s ? 3 : (l ? 6 : 4));
  add('ALTER_THE_FUTURE', s ? 2 : (l ? 6 : 4));
  add('ROBO_EVASIVO', s ? 3 : (l ? 7 : 4));
  add('NOPE', s ? 4 : (l ? 9 : 5));
  ['TACOCAT', 'CATTERMELON', 'POTATO_CAT', 'BEARD_CAT', 'RAINBOW_CAT'].forEach(c => add(c, s ? 3 : 4));
  add('WILD_CAT', s ? 2 : 4);

  return deck.sort(() => Math.random() - 0.5);
}

function addLog(room, text) {
  room.logs.unshift(text);
  if (room.logs.length > 25) room.logs.pop();
}

function setupNewRound(room) {
  room.started = true;
  room.discardPile = [];
  room.pendingNope = null;
  room.explodingPlayer = null;
  room.pendingFavor = null;
  room.deck = createDeck(room.players.length);

  room.players.forEach(p => {
    p.isDead = false;
    p.hand = [makeCard('DEFUSE')];
    for (let i = 0; i < 7; i++) if (room.deck.length) p.hand.push(room.deck.pop());
  });

  const totalDefuses = room.players.length <= 3 ? 3 : (room.players.length <= 7 ? 7 : 10);
  for (let i = 0; i < Math.max(0, totalDefuses - room.players.length); i++) room.deck.push(makeCard('DEFUSE'));
  for (let i = 0; i < room.players.length - 1; i++) room.deck.push(makeCard('EXPLODING_KITTEN'));
  room.deck.sort(() => Math.random() - 0.5);

  room.currentPlayerIndex = Math.floor(Math.random() * room.players.length);
  room.turnsLeft = 1;
  room.logs = [`🎮 ¡Nueva ronda! Empieza ${room.players[room.currentPlayerIndex].name}.`];
}

app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>Exploding Kittens 💣🐱</title>
  <script src="/socket.io/socket.io.js"></script>
  <style>
    :root { --bg: #16040b; --panel: #240814; --accent: #e53935; --gold: #ffca28; }
    * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; -webkit-tap-highlight-color: transparent; }
    body {
      background: radial-gradient(circle at 50% 30%, #4d0d24 0%, #1c050e 65%, #0d0206 100%);
      color: #fff; font-family: system-ui, -apple-system, sans-serif; height: 100dvh; display: flex; flex-direction: column; overflow: hidden;
    }

    #toast-box { position: fixed; top: 52px; left: 50%; transform: translateX(-50%); z-index: 999; width: 92%; max-width: 360px; pointer-events: none; display: flex; flex-direction: column; gap: 6px; }
    .toast { background: rgba(15,4,8,0.95); border: 2px solid var(--gold); color: #fff; padding: 8px 12px; border-radius: 10px; font-size: 0.82rem; font-weight: 800; text-align: center; box-shadow: 0 8px 24px rgba(0,0,0,0.8); }

    header { background: #120308; padding: 8px 12px; border-bottom: 2px solid #591630; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .header-right { display: flex; align-items: center; gap: 8px; }
    .room-badge { background: var(--accent); padding: 4px 10px; border-radius: 6px; font-weight: 900; font-size: 0.76rem; }
    .chat-toggle-btn {
      width: auto; margin: 0; padding: 5px 10px; background: #3b1024; border: 1.5px solid var(--gold);
      border-radius: 8px; font-size: 0.8rem; display: flex; align-items: center; gap: 5px; position: relative;
    }
    .chat-badge {
      background: #ff1744; color: #fff; font-size: 0.68rem; font-weight: 900;
      padding: 1px 6px; border-radius: 12px; display: none;
    }

    /* Lobby */
    #lobby { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 20px; text-align: center; }
    .form-box { background: rgba(20,4,10,0.92); padding: 20px; border-radius: 16px; width: 100%; max-width: 340px; border: 2px solid #591630; box-shadow: 0 12px 32px rgba(0,0,0,0.7); }
    input[type="text"] { width: 100%; padding: 12px; margin: 8px 0; border: 2px solid #5c1630; background: #0e0206; color: #fff; border-radius: 10px; font-size: 1rem; font-weight: 800; text-align: center; user-select: text; }
    button { width: 100%; padding: 11px; background: var(--accent); color: #fff; border: none; border-radius: 10px; font-weight: 900; font-size: 0.92rem; cursor: pointer; margin-top: 6px; }
    button:active { filter: brightness(0.85); }
    button:disabled { opacity: 0.35; cursor: not-allowed; }
    .players-list { margin-top: 12px; background: #0e0206; padding: 10px; border-radius: 10px; text-align: left; }
    .player-row { padding: 6px 4px; border-bottom: 1px solid #2e0d1b; font-size: 0.9rem; display: flex; justify-content: space-between; }

    /* Mesa */
    #game-screen { flex: 1; display: none; flex-direction: column; height: 100%; }
    .opponents { display: flex; gap: 8px; padding: 6px 8px; background: rgba(15,3,8,0.8); border-bottom: 1px solid #4a1228; overflow-x: auto; }
    .opp-card { flex: 0 0 auto; padding: 5px 10px; border-radius: 10px; background: #2b0c19; font-size: 0.76rem; text-align: center; border: 2px solid #4a1228; }
    .opp-card.active { border-color: #ffea00; background: #4a1228; box-shadow: 0 0 10px rgba(255,234,0,0.45); }
    .opp-card.dead { opacity: 0.35; text-decoration: line-through; }

    .board-center { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 6px 10px; gap: 8px; min-height: 0; }
    .status-text { font-size: 0.86rem; color: var(--gold); font-weight: 800; text-align: center; }

    .deck-area { display: flex; gap: 18px; align-items: center; }
    .pile { width: 102px; height: 144px; border-radius: 11px; position: relative; overflow: hidden; box-shadow: 0 8px 20px rgba(0,0,0,0.65); }
    .pile.draw { background: #8e0000; border: 2px solid #000; box-shadow: 3px 3px 0 #111, 6px 6px 0 #333, 0 10px 22px rgba(0,0,0,0.7); }
    .pile.discard { background: rgba(0,0,0,0.3); border: 2px dashed rgba(255,255,255,0.25); display: flex; align-items: center; justify-content: center; }
    .pile img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
    .pile .fallback { display: none; padding: 8px; font-size: 0.78rem; font-weight: 900; text-align: center; z-index: 2; }
    .deck-badge {
      position: absolute; bottom: 6px; left: 50%; transform: translateX(-50%); z-index: 3;
      background: rgba(0,0,0,0.84); color: var(--gold); border: 1.5px solid var(--gold);
      padding: 2px 8px; border-radius: 20px; font-size: 0.75rem; font-weight: 900; white-space: nowrap;
    }

    /* Log */
    .game-log {
      width: 96%; max-width: 360px; max-height: 64px; overflow-y: auto;
      background: rgba(10, 2, 6, 0.78); border: 1px solid #4a1228; border-radius: 10px;
      padding: 6px 10px; font-size: 0.73rem; line-height: 1.35; color: #e0c8d2;
    }
    .log-entry { border-bottom: 1px solid rgba(255,255,255,0.06); padding: 2px 0; }
    .log-entry:first-child { color: #fff; font-weight: 800; }

    /* Cartas con imagen real y lupa */
    .img-card {
      width: 102px; height: 144px; flex: 0 0 102px; border-radius: 11px; overflow: hidden;
      position: relative; cursor: pointer; border: 3px solid #111; background: #1a1a1a;
      box-shadow: 0 6px 14px rgba(0,0,0,0.55); transition: transform 0.15s, border-color 0.15s, box-shadow 0.15s;
      display: flex; align-items: center; justify-content: center; text-align: center;
    }
    .img-card.selected { transform: translateY(-16px) scale(1.06); border-color: #ffea00; box-shadow: 0 12px 24px rgba(255,234,0,0.55); z-index: 5; }
    .img-card img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
    .img-card .fallback { display: none; padding: 8px; font-size: 0.78rem; font-weight: 900; z-index: 2; }
    .zoom-btn {
      position: absolute; top: 4px; right: 4px; z-index: 4;
      width: 24px; height: 24px; border-radius: 50%; background: rgba(0,0,0,0.72);
      color: #fff; font-size: 0.72rem; display: flex; align-items: center; justify-content: center;
      border: 1px solid rgba(255,255,255,0.4);
    }

    .nope-timer-bar { width: 92%; max-width: 330px; background: #3b0808; border: 2px solid #ff5252; border-radius: 12px; padding: 6px 10px; text-align: center; display: none; }
    .progress-outer { height: 7px; background: #140202; border-radius: 4px; overflow: hidden; margin-top: 5px; }
    .progress-inner { height: 100%; width: 100%; background: #ff5252; transition: width 0.1s linear; }
    .btn-nope { background: #d50000; width: 85%; max-width: 280px; padding: 10px; font-size: 0.95rem; border: 2px solid #fff; display: none; }

    /* Mano y botones bien diferenciados */
    .hand-container { background: rgba(18,4,10,0.96); border-top: 2px solid #591630; padding: 6px 10px 12px; }
    .hand-header { display: flex; justify-content: space-between; font-size: 0.8rem; font-weight: 800; margin-bottom: 2px; }
    .hand-cards { display: flex; gap: 9px; overflow-x: auto; padding: 18px 6px 6px; scrollbar-width: none; }
    .hand-cards::-webkit-scrollbar { display: none; }
    .action-row { display: flex; gap: 14px; margin-top: 6px; }
    .btn-play {
      flex: 1.15; background: linear-gradient(135deg, #00e676, #00c853); color: #042410;
      border: 2px solid #b9f6ca; border-radius: 12px; padding: 12px 8px; font-size: 0.92rem;
      box-shadow: 0 4px 12px rgba(0, 230, 118, 0.3);
    }
    .btn-pass {
      flex: 1; background: linear-gradient(135deg, #2979ff, #1565c0); color: #ffffff;
      border: 2px solid #82b1ff; border-radius: 12px; padding: 12px 8px; font-size: 0.88rem;
      box-shadow: 0 4px 12px rgba(41, 121, 255, 0.3);
    }

    /* Modales */
    .modal { display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.88); z-index: 100; align-items: center; justify-content: center; padding: 18px; }
    .modal-content { background: #240814; padding: 18px; border-radius: 16px; width: 100%; max-width: 350px; text-align: center; border: 2px solid var(--gold); max-height: 86dvh; overflow-y: auto; }
    .future-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #14040b; padding: 6px 10px; margin: 6px 0; border-radius: 10px; border: 1px solid #4a1228; }
    .future-row img { width: 44px; height: 62px; object-fit: cover; border-radius: 6px; }
    .order-btns button { width: auto; padding: 6px 10px; margin: 0 2px; background: #3b1024; font-size: 0.85rem; }

    /* Chat Modal */
    .chat-box { display: flex; flex-direction: column; height: 68dvh; text-align: left; }
    .chat-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; border-bottom: 1px solid #4a1228; }
    .chat-messages { flex: 1; overflow-y: auto; padding: 10px 4px; display: flex; flex-direction: column; gap: 6px; }
    .chat-msg { background: #15040b; padding: 7px 10px; border-radius: 10px; font-size: 0.84rem; word-break: break-word; border: 1px solid #3d1226; }
    .chat-msg.mine { background: #361026; border-color: var(--gold); align-self: flex-end; max-width: 85%; }
    .chat-msg.other { align-self: flex-start; max-width: 85%; }
    .chat-sender { font-size: 0.7rem; font-weight: 900; color: var(--gold); margin-bottom: 2px; }
    .quick-emojis { display: flex; gap: 6px; padding: 6px 0; }
    .quick-emojis button { margin: 0; padding: 6px; background: #361026; font-size: 1rem; border-radius: 8px; }
    .chat-input-row { display: flex; gap: 8px; margin-top: 4px; }
    .chat-input-row input { flex: 1; margin: 0; padding: 10px; text-align: left; font-size: 0.9rem; }
    .chat-input-row button { width: auto; margin: 0; padding: 0 16px; background: #00c853; color: #052912; }
  </style>
</head>
<body>
  <div id="toast-box"></div>

  <div id="lobby">
    <div style="font-size:4rem; margin-bottom:6px;">💣😼</div>
    <h1 style="color:var(--gold); margin-bottom:4px;">EXPLODING KITTENS</h1>
    <p style="color:#ffab91; margin-bottom:18px; font-weight:700; font-size:0.9rem;">Party Pack Online 📱</p>

    <div class="form-box" id="login-form">
      <input type="text" id="username" placeholder="Tu Nombre" maxlength="12">
      <input type="text" id="roomCode" placeholder="Código de Sala (ej: GATO)" maxlength="10" style="text-transform:uppercase;">
      <button id="btn-join">ENTRAR A LA SALA</button>
    </div>

    <div class="form-box" id="waiting-area" style="display:none;">
      <h3>SALA: <span id="lobby-room-code" style="color:var(--gold);"></span></h3>
      <div class="players-list" id="lobby-players"></div>
      <button id="btn-start" style="background:#00c853; color:#052912;" disabled>INICIAR PARTIDA</button>
      <p style="font-size:0.75rem; color:#ccc; margin-top:6px;">Mínimo 2 jugadores (inicia el Host 👑)</p>
    </div>
  </div>

  <div id="game-screen">
    <header>
      <span style="font-weight:900; color:var(--gold); font-size:0.95rem;">💣 Exploding Kittens</span>
      <div class="header-right">
        <button class="chat-toggle-btn" id="btn-open-chat">💬 Chat <span class="chat-badge" id="chat-badge">0</span></button>
        <span class="room-badge" id="game-room-title">SALA</span>
      </div>
    </header>
    <div class="opponents" id="opponents-bar"></div>

    <div class="board-center">
      <div class="status-text" id="game-status">Cargando...</div>
      <div class="nope-timer-bar" id="nope-timer">
        <div style="font-size:0.8rem; font-weight:800;" id="nope-msg"></div>
        <div class="progress-outer"><div class="progress-inner" id="nope-progress"></div></div>
      </div>

      <div class="deck-area">
        <div class="pile draw">
          <img src="/cards/BACK" alt="Mazo" onerror="imgFallback(this)">
          <div class="deck-badge" id="deck-count">0 cartas</div>
        </div>
        <div class="pile discard" id="discard-card-view">
          <div style="font-size:0.75rem; color:rgba(255,255,255,0.45); font-weight:800;">DESCARTE</div>
        </div>
      </div>

      <button class="btn-nope" id="quick-nope-btn">🛑 ¡VA A SER QUE NO!</button>

      <div class="game-log" id="game-log">
        <div class="log-entry">📋 Historial de jugadas...</div>
      </div>
    </div>

    <div class="hand-container">
      <div class="hand-header">
        <span id="hand-count">Tu Mano: 0</span>
        <span id="turn-indicator" style="color:var(--gold);">--</span>
      </div>
      <div class="hand-cards" id="my-cards"></div>
      <div class="action-row">
        <button class="btn-play" id="btn-play-card" disabled>🃏 JUGAR CARTA</button>
        <button class="btn-pass" id="btn-pass-turn" disabled>📥 ROBAR DEL MAZO</button>
      </div>
    </div>
  </div>

  <!-- MODAL DE ACCIONES -->
  <div class="modal" id="modal-action">
    <div class="modal-content" id="modal-action-content"></div>
  </div>

  <!-- MODAL DE CHAT -->
  <div class="modal" id="modal-chat">
    <div class="modal-content chat-box">
      <div class="chat-header">
        <h3 style="color:var(--gold);">💬 Chat de la Sala</h3>
        <button onclick="closeChat()" style="width:auto; margin:0; padding:4px 10px; background:#4a1228;">✕</button>
      </div>
      <div class="chat-messages" id="chat-messages"></div>
      <div class="quick-emojis">
        <button onclick="sendQuick('😈')">😈</button>
        <button onclick="sendQuick('😂')">😂</button>
        <button onclick="sendQuick('😱')">😱</button>
        <button onclick="sendQuick('🙏')">🙏</button>
        <button onclick="sendQuick('💣')">💣</button>
      </div>
      <div class="chat-input-row">
        <input type="text" id="chat-input" placeholder="Escribí un mensaje..." maxlength="120">
        <button id="btn-send-chat">➤</button>
      </div>
    </div>
  </div>

  <script>
    const socket = io();
    let myName = '', roomCode = '', selectedCards = [], myHand = [], isMyTurn = false, wasMyTurn = false, pendingNope = false, amIHost = false;
    let chatOpen = false, unreadCount = 0;

    // Sonidos sintetizados
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let audioCtx = null;
    function playSound(kind) {
      try {
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
        osc.connect(gain); gain.connect(audioCtx.destination);
        const now = audioCtx.currentTime;
        if (kind === 'turn') {
          osc.frequency.setValueAtTime(520, now); osc.frequency.exponentialRampToValueAtTime(780, now + 0.12);
          gain.gain.setValueAtTime(0.12, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          osc.start(now); osc.stop(now + 0.18);
        } else if (kind === 'nope') {
          osc.type = 'sawtooth'; osc.frequency.setValueAtTime(220, now); osc.frequency.linearRampToValueAtTime(140, now + 0.22);
          gain.gain.setValueAtTime(0.15, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
          osc.start(now); osc.stop(now + 0.25);
        } else if (kind === 'boom') {
          osc.type = 'square'; osc.frequency.setValueAtTime(120, now); osc.frequency.exponentialRampToValueAtTime(35, now + 0.45);
          gain.gain.setValueAtTime(0.22, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
          osc.start(now); osc.stop(now + 0.48);
        }
      } catch (e) {}
    }
    function vibrate(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {} }

    window.imgFallback = (img) => {
      img.style.display = 'none';
      const fb = img.parentElement.querySelector('.fallback');
      if (fb) fb.style.display = 'block';
    };

    window.zoomCard = (e, type, name) => {
      e.stopPropagation();
      openModal(\`
        <img src="/cards/\${type}" style="width:100%; max-width:250px; border-radius:14px; border:3px solid #fff;" onerror="this.style.display='none'">
        <h3 style="margin:10px 0 4px;">\${name}</h3>
        <button onclick="closeModal()">CERRAR</button>
      \`);
    };

    function cardHTML(c, extraClass = '', clickAttr = '') {
      return \`<div class="img-card \${extraClass}" style="background:\${c.bg}; color:\${c.text};" \${clickAttr}>
        <div class="zoom-btn" onclick="zoomCard(event, '\${c.type}', '\${c.name}')">🔍</div>
        <img src="/cards/\${c.type}" alt="\${c.name}" onerror="imgFallback(this)">
        <div class="fallback">\${c.name}</div>
      </div>\`;
    }

    function showToast(msg) {
      const box = document.getElementById('toast-box');
      const el = document.createElement('div');
      el.className = 'toast'; el.innerText = msg;
      box.appendChild(el);
      setTimeout(() => el.remove(), 3500);
    }

    // Chat UI
    document.getElementById('btn-open-chat').onclick = () => {
      chatOpen = true; unreadCount = 0; updateChatBadge();
      document.getElementById('modal-chat').style.display = 'flex';
      const list = document.getElementById('chat-messages');
      list.scrollTop = list.scrollHeight;
    };
    window.closeChat = () => { chatOpen = false; document.getElementById('modal-chat').style.display = 'none'; };

    function updateChatBadge() {
      const b = document.getElementById('chat-badge');
      b.innerText = unreadCount;
      b.style.display = unreadCount > 0 ? 'inline-block' : 'none';
    }

    function sendChatText(text) {
      const clean = text.trim();
      if (!clean || !roomCode) return;
      socket.emit('chatMessage', { roomCode, text: clean });
    }
    window.sendQuick = (emoji) => sendChatText(emoji);

    document.getElementById('btn-send-chat').onclick = () => {
      const inp = document.getElementById('chat-input');
      sendChatText(inp.value); inp.value = '';
    };
    document.getElementById('chat-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { sendChatText(e.target.value); e.target.value = ''; }
    });

    function appendChatMsg(m) {
      const list = document.getElementById('chat-messages');
      const div = document.createElement('div');
      const isMine = m.sender === myName;
      div.className = 'chat-msg ' + (isMine ? 'mine' : 'other');
      div.innerHTML = \`<div class="chat-sender">\${isMine ? 'Vos' : m.sender}</div><div>\${m.text}</div>\`;
      list.appendChild(div);
      list.scrollTop = list.scrollHeight;
    }

    socket.on('chatHistory', (messages) => {
      document.getElementById('chat-messages').innerHTML = '';
      messages.forEach(appendChatMsg);
    });

    socket.on('newChatMessage', (m) => {
      appendChatMsg(m);
      if (!chatOpen && m.sender !== myName) {
        unreadCount++; updateChatBadge();
        showToast(\`💬 \${m.sender}: \${m.text}\`);
      }
    });

    socket.on('connect', () => {
      if (myName && roomCode) socket.emit('joinRoom', { name: myName, roomCode });
    });

    document.getElementById('btn-join').onclick = () => {
      const name = document.getElementById('username').value.trim();
      const code = document.getElementById('roomCode').value.trim().toUpperCase().replace(/\\s+/g, '');
      if (!name || !code) return showToast('Ingresá tu nombre y el código de sala');
      myName = name; roomCode = code;
      socket.emit('joinRoom', { name, roomCode });
      document.getElementById('login-form').style.display = 'none';
      document.getElementById('waiting-area').style.display = 'block';
      document.getElementById('lobby-room-code').innerText = code;
    };

    document.getElementById('btn-start').onclick = () => socket.emit('startGame', { roomCode });

    socket.on('updateLobby', (players) => {
      document.getElementById('lobby-players').innerHTML = players.map(p =>
        \`<div class="player-row"><span>👤 \${p.name}</span><span>\${p.isHost ? '👑 Host' : 'Listo'}</span></div>\`
      ).join('');
      const me = players.find(p => p.id === socket.id);
      amIHost = Boolean(me && me.isHost);
      document.getElementById('btn-start').disabled = !(amIHost && players.length >= 2);
    });

    socket.on('gameStarted', () => {
      closeModal();
      document.getElementById('lobby').style.display = 'none';
      document.getElementById('game-screen').style.display = 'flex';
      document.getElementById('game-room-title').innerText = 'SALA: ' + roomCode;
    });

    function updateActionButtons() {
      const playBtn = document.getElementById('btn-play-card');
      const passBtn = document.getElementById('btn-pass-turn');
      passBtn.disabled = !isMyTurn || pendingNope;
      playBtn.disabled = !isMyTurn || pendingNope || selectedCards.length === 0;
      playBtn.innerText = selectedCards.length > 0 ? \`🃏 JUGAR (\${selectedCards.length})\` : '🃏 JUGAR CARTA';
    }

    socket.on('gameState', (state) => {
      const me = state.players.find(p => p.id === socket.id);
      if (!me) return;
      amIHost = Boolean(me.isHost);
      myHand = me.hand;
      pendingNope = state.pendingNope;
      selectedCards = selectedCards.filter(id => myHand.some(c => c.id === id));

      document.getElementById('deck-count').innerText = state.deckCount + ' cartas';

      const discardView = document.getElementById('discard-card-view');
      if (state.discardPile.length > 0) {
        const top = state.discardPile[state.discardPile.length - 1];
        discardView.style.background = top.bg;
        discardView.innerHTML = \`<img src="/cards/\${top.type}" alt="\${top.name}" onerror="imgFallback(this)"><div class="fallback" style="color:\${top.text};">\${top.name}</div>\`;
      } else {
        discardView.style.background = 'rgba(0,0,0,0.3)';
        discardView.innerHTML = '<div style="font-size:0.75rem; color:rgba(255,255,255,0.45); font-weight:800;">DESCARTE</div>';
      }

      const logBox = document.getElementById('game-log');
      if (state.logs && state.logs.length > 0) {
        logBox.innerHTML = state.logs.map(l => \`<div class="log-entry">\${l}</div>\`).join('');
      }

      document.getElementById('opponents-bar').innerHTML = state.players.map((p, idx) => {
        const cur = idx === state.currentPlayerIndex;
        const status = p.isDead ? '💀' : \`\${p.handCount} 🃏\`;
        const extra = (cur && state.turnsLeft > 1) ? \` x\${state.turnsLeft}\` : '';
        return \`<div class="opp-card \${cur ? 'active' : ''} \${p.isDead ? 'dead' : ''}">
          <div style="font-weight:900;">\${p.id === socket.id ? 'Vos' : p.name}</div>
          <div style="color:var(--gold); font-weight:800;">\${status}\${extra}</div>
        </div>\`;
      }).join('');

      const active = state.players[state.currentPlayerIndex];
      isMyTurn = active && active.id === socket.id && !me.isDead;
      if (isMyTurn && !wasMyTurn) { playSound('turn'); vibrate(80); }
      wasMyTurn = isMyTurn;

      document.getElementById('turn-indicator').innerText = isMyTurn ? '¡ES TU TURNO!' : 'Turno: ' + active.name;
      document.getElementById('game-status').innerText = me.isDead
        ? '💀 Explotaste. Mirando la partida...'
        : (isMyTurn ? \`Jugá cartas o robá (\${state.turnsLeft} turno/s)\` : \`Esperando a \${active.name}...\`);

      document.getElementById('quick-nope-btn').style.display = (pendingNope && myHand.some(c => c.type === 'NOPE') && !me.isDead) ? 'block' : 'none';
      renderHand();
      updateActionButtons();
    });

    function renderHand() {
      document.getElementById('hand-count').innerText = 'Tu Mano: ' + myHand.length;
      document.getElementById('my-cards').innerHTML = myHand.map(c =>
        cardHTML(c, selectedCards.includes(c.id) ? 'selected' : '', \`onclick="toggleCard('\${c.id}')"\`)
      ).join('');
    }

    window.toggleCard = (id) => {
      const i = selectedCards.indexOf(id);
      if (i > -1) selectedCards.splice(i, 1); else selectedCards.push(id);
      renderHand();
      updateActionButtons();
    };

    document.getElementById('btn-play-card').onclick = () => {
      if (!selectedCards.length) return;
      socket.emit('playCard', { roomCode, cardIds: selectedCards });
      selectedCards = []; renderHand(); updateActionButtons();
    };

    document.getElementById('btn-pass-turn').onclick = () => socket.emit('drawCard', { roomCode });
    document.getElementById('quick-nope-btn').onclick = () => {
      const nope = myHand.find(c => c.type === 'NOPE');
      if (nope) socket.emit('playCard', { roomCode, cardIds: [nope.id] });
    };

    let timerInt = null;
    socket.on('nopeTimer', ({ duration, actionText, isNope }) => {
      if (isNope) { playSound('nope'); vibrate([60, 40, 60]); }
      const bar = document.getElementById('nope-timer'), inner = document.getElementById('nope-progress'), msg = document.getElementById('nope-msg');
      bar.style.display = 'block'; clearInterval(timerInt);
      const start = Date.now();
      timerInt = setInterval(() => {
        const left = Math.max(0, duration - (Date.now() - start));
        inner.style.width = (left / duration * 100) + '%';
        msg.innerText = \`\${actionText} (\${(left/1000).toFixed(1)}s)\`;
        if (left <= 0) { clearInterval(timerInt); bar.style.display = 'none'; }
      }, 100);
    });
    socket.on('nopeTimerEnd', () => { clearInterval(timerInt); document.getElementById('nope-timer').style.display = 'none'; });
    socket.on('notification', showToast);

    function openModal(html) { document.getElementById('modal-action-content').innerHTML = html; document.getElementById('modal-action').style.display = 'flex'; }
    window.closeModal = () => { document.getElementById('modal-action').style.display = 'none'; };

    socket.on('explodingKittenAlert', ({ hasDefuse, deckSize }) => {
      playSound('boom'); vibrate([150, 80, 200]);
      const img = \`<img src="/cards/EXPLODING_KITTEN" style="width:120px; border-radius:10px; margin-bottom:8px;" onerror="this.style.display='none'">\`;
      if (!hasDefuse) return openModal(\`\${img}<h2 style="color:#ff5252;">¡EXPLOTASTE!</h2><p style="margin:8px 0;">No tenías Desactivación.</p><button onclick="closeModal()">Aceptar</button>\`);
      openModal(\`
        \${img}
        <h2 style="color:#00e676;">¡USÁ DESACTIVACIÓN!</h2>
        <p style="font-size:0.85rem; margin:8px 0;">Elegí en qué posición del mazo esconderlo:</p>
        <div style="font-size:1rem; font-weight:900; color:var(--gold); margin:6px 0;" id="defuse-pos-label">Posición 1 (Arriba de todo)</div>
        <input type="range" id="defuse-slider" min="0" max="\${deckSize}" value="0" style="width:100%; accent-color:#ffca28;" oninput="updateDefuseLabel(this.value, \${deckSize})">
        <button style="background:#00c853; color:#111; margin-top:10px;" onclick="sendDefuse(Number(document.getElementById('defuse-slider').value))">CONFIRMAR POSICIÓN</button>
        <button style="background:#ffab00; color:#111;" onclick="sendDefuse(-1)">🎲 POSICIÓN ALEATORIA</button>
      \`);
      window.updateDefuseLabel = (val, max) => {
        const v = Number(val);
        const txt = v === 0 ? 'Posición 1 (Arriba de todo 😈)' : (v === max ? \`Posición \${v + 1} (Al fondo del mazo)\` : \`Posición \${v + 1} desde arriba\`);
        document.getElementById('defuse-pos-label').innerText = txt;
      };
      window.sendDefuse = (pos) => { closeModal(); socket.emit('playDefuse', { roomCode, positionFromTop: pos }); };
    });

    socket.on('chooseTarget', ({ title, action, players, requireCards }) => {
      openModal(\`<h3>\${title}</h3><p style="font-size:0.8rem; margin:8px 0;">Elegí a un jugador:</p>\` +
        players.map(p => {
          const disabled = requireCards && p.handCount === 0;
          return \`<button \${disabled ? 'disabled' : ''} onclick="pickTarget('\${action}', '\${p.id}')">👤 \${p.name} (\${p.handCount} cartas)</button>\`;
        }).join('')
      );
      window.pickTarget = (act, targetId) => { closeModal(); socket.emit('targetSelected', { roomCode, action: act, targetId }); };
    });

    socket.on('chooseFavorCard', ({ fromPlayer }) => {
      vibrate(100);
      openModal(\`<h3>🤝 Favor para \${fromPlayer}</h3><p style="font-size:0.8rem; margin:8px 0;">Elegí qué carta darle:</p>\` +
        myHand.map(c => \`<button style="background:\${c.bg}; color:\${c.text};" onclick="giveFavor('\${c.id}')">\${c.name}</button>\`).join('')
      );
      window.giveFavor = (cardId) => { closeModal(); socket.emit('giveFavor', { roomCode, cardId }); };
    });

    socket.on('viewFuture', ({ cards, canRearrange }) => {
      let order = [...cards];
      const render = () => {
        openModal(\`<h3>\${canRearrange ? '🔮 Alterar el Futuro' : '👁️ Ver el Futuro'}</h3>
          <p style="font-size:0.78rem; margin:6px 0;">1 = próxima carta a robar</p>\` +
          order.map((c, i) => \`<div class="future-row">
            <img src="/cards/\${c.type}" onerror="this.style.display='none'">
            <span style="flex:1; text-align:left; font-size:0.85rem; font-weight:800;">\${i+1}. \${c.name}</span>
            \${canRearrange ? \`<div class="order-btns">
              <button onclick="moveF(\${i},-1)" \${i===0?'disabled':''}>⬆️</button>
              <button onclick="moveF(\${i},1)" \${i===order.length-1?'disabled':''}>⬇️</button>
            </div>\` : ''}
          </div>\`).join('') +
          (canRearrange ? \`<button style="background:#00c853; color:#111; margin-top:10px;" onclick="saveF()">GUARDAR ORDEN</button>\` : \`<button style="margin-top:10px;" onclick="closeModal()">ENTENDIDO</button>\`)
        );
      };
      window.moveF = (i, dir) => { const t = order[i]; order[i] = order[i+dir]; order[i+dir] = t; render(); };
      window.saveF = () => { closeModal(); socket.emit('reorderFuture', { roomCode, order }); };
      render();
    });

    socket.on('askForCardTarget', ({ players, cardTypes }) => {
      openModal(\`<h3>🎯 Combo de 3 Cartas</h3>
        <select id="c3-p" style="width:100%; padding:10px; margin:8px 0; border-radius:8px;">\${players.map(p => \`<option value="\${p.id}">\${p.name} (\${p.handCount} cartas)</option>\`).join('')}</select>
        <select id="c3-c" style="width:100%; padding:10px; margin:8px 0; border-radius:8px;">\${cardTypes.map(t => \`<option value="\${t.type}">\${t.name}</option>\`).join('')}</select>
        <button style="background:#00c853; color:#111;" onclick="sendC3()">PEDIR CARTA</button>\`);
      window.sendC3 = () => { socket.emit('combo3Action', { roomCode, targetId: document.getElementById('c3-p').value, cardType: document.getElementById('c3-c').value }); closeModal(); };
    });

    socket.on('chooseFromDiscard', ({ discardPile }) => {
      openModal(\`<h3>🔄 Combo 5 Distintas</h3><p style="font-size:0.8rem; margin:6px 0;">Elegí una carta del descarte:</p>\` +
        discardPile.map((c, i) => \`<button style="background:\${c.bg}; color:\${c.text};" onclick="pickD(\${i})">\${c.name}</button>\`).join('')
      );
      window.pickD = (idx) => { closeModal(); socket.emit('combo5Action', { roomCode, discardIndex: idx }); };
    });

    socket.on('gameOver', ({ winnerName }) => {
      playSound('turn'); vibrate([100, 50, 100, 50, 200]);
      openModal(\`
        <div style="font-size:3.5rem;">👑🎉</div>
        <h2 style="color:var(--gold); margin-bottom:10px;">¡GANÓ \${winnerName}!</h2>
        \${amIHost
          ? \`<button style="background:#00c853; color:#052912;" onclick="socket.emit('playAgain', { roomCode })">🔄 JUGAR OTRA RONDA</button>\`
          : \`<p style="font-size:0.85rem; color:#ccc; margin:10px 0;">Esperando que el Host inicie otra ronda...</p>\`}
        <button style="background:#455a64; margin-top:8px;" onclick="location.reload()">SALIR DE LA SALA</button>
      \`);
    });
  </script>
</body>
</html>`);
});

// ======================== LÓGICA DEL SERVIDOR ========================
io.on('connection', (socket) => {
  socket.on('joinRoom', ({ name, roomCode }) => {
    const code = String(roomCode || '').trim().toUpperCase().replace(/\s+/g, '');
    const cleanName = String(name || '').trim();
    if (!code || !cleanName) return;

    socket.join(code);
    if (!rooms[code]) {
      rooms[code] = { code, players: [], deck: [], discardPile: [], logs: [], chat: [], currentPlayerIndex: 0, turnsLeft: 1, started: false, pendingNope: null, explodingPlayer: null, pendingFavor: null };
    }
    const room = rooms[code];
    const existing = room.players.find(p => p.id === socket.id || p.name.toLowerCase() === cleanName.toLowerCase());

    if (room.started) {
      if (existing) {
        const oldId = existing.id;
        existing.id = socket.id;
        if (room.explodingPlayer === oldId) room.explodingPlayer = socket.id;
        if (room.pendingFavor && room.pendingFavor.toId === oldId) room.pendingFavor.toId = socket.id;
        socket.emit('gameStarted');
        socket.emit('chatHistory', room.chat);
        sendGameState(room);
        socket.emit('notification', '🔄 Reconectado a la partida.');
      } else {
        socket.emit('notification', 'La partida ya comenzó.');
      }
      return;
    }

    if (existing) existing.id = socket.id;
    else room.players.push({ id: socket.id, name: cleanName, hand: [], isDead: false, isHost: room.players.length === 0 });
    socket.emit('chatHistory', room.chat);
    io.to(code).emit('updateLobby', room.players);
  });

  socket.on('chatMessage', ({ roomCode, text }) => {
    const room = rooms[roomCode];
    const player = room?.players.find(p => p.id === socket.id);
    const cleanText = String(text || '').trim().slice(0, 120).replace(/[<>]/g, '');
    if (!player || !cleanText) return;
    const msg = { sender: player.name, text: cleanText };
    room.chat.push(msg);
    if (room.chat.length > 40) room.chat.shift();
    io.to(roomCode).emit('newChatMessage', msg);
  });

  socket.on('startGame', ({ roomCode }) => {
    const room = rooms[roomCode];
    if (!room || room.players.length < 2) return;
    setupNewRound(room);
    io.to(roomCode).emit('gameStarted');
    sendGameState(room);
  });

  socket.on('playAgain', ({ roomCode }) => {
    const room = rooms[roomCode];
    if (!room || room.players.length < 2) return;
    setupNewRound(room);
    io.to(roomCode).emit('gameStarted');
    sendGameState(room);
  });

  socket.on('playCard', ({ roomCode, cardIds }) => {
    const room = rooms[roomCode];
    const player = room?.players.find(p => p.id === socket.id);
    if (!player || player.isDead) return;
    const cards = player.hand.filter(c => cardIds.includes(c.id));
    if (cards.length !== cardIds.length) return;

    if (cards.length === 1 && cards[0].type === 'NOPE') {
      if (!room.pendingNope) return socket.emit('notification', 'No hay acción activa para anular.');
      player.hand = player.hand.filter(c => c.id !== cards[0].id);
      room.discardPile.push(cards[0]);
      room.pendingNope.noped = !room.pendingNope.noped;
      clearTimeout(room.pendingNope.timer);
      const txt = room.pendingNope.noped ? `🛑 ${player.name} jugó ¡Va a ser que no!` : `✅ ${player.name} retrucó con ¡Pues va a ser que sí!`;
      addLog(room, txt);
      startNopeWindow(room, txt, true);
      sendGameState(room); return;
    }

    if (room.players[room.currentPlayerIndex].id !== socket.id || room.pendingNope) return socket.emit('notification', 'Esperá tu turno.');

    let actionType = null, actionText = '';
    if (cards.length === 1) {
      if (cards[0].isCat || cards[0].type === 'DEFUSE') return socket.emit('notification', 'Esa carta no se juega sola.');
      actionType = cards[0].type; actionText = cards[0].name;
    } else if (cards.length === 2) {
      const same = cards[0].type === cards[1].type;
      const wildCat = cards.every(c => c.isCat) && cards.some(c => c.type === 'WILD_CAT');
      if (!same && !wildCat) return socket.emit('notification', 'Deben ser 2 iguales (o Gato + Gato Salvaje).');
      actionType = 'COMBO_2'; actionText = 'Combo de 2 iguales';
    } else if (cards.length === 3) {
      const allSame = cards[0].type === cards[1].type && cards[1].type === cards[2].type;
      const nonWildTypes = new Set(cards.filter(c => c.type !== 'WILD_CAT').map(c => c.type));
      const wildCat3 = cards.every(c => c.isCat) && nonWildTypes.size <= 1;
      if (!allSame && !wildCat3) return socket.emit('notification', 'Deben ser 3 iguales (Gato Salvaje solo sirve como comodín de Gatos).');
      actionType = 'COMBO_3'; actionText = 'Combo de 3 iguales';
    } else if (cards.length === 5) {
      if (new Set(cards.map(c => c.type)).size !== 5) return socket.emit('notification', 'Las 5 cartas deben ser distintas.');
      if (room.discardPile.length === 0) return socket.emit('notification', 'No hay cartas en el descarte para recuperar.');
      actionType = 'COMBO_5'; actionText = 'Combo de 5 distintas';
    } else return socket.emit('notification', 'Selección inválida.');

    player.hand = player.hand.filter(c => !cardIds.includes(c.id));
    cards.forEach(c => room.discardPile.push(c));
    addLog(room, `🃏 ${player.name} jugó ${actionText}`);
    room.pendingNope = { noped: false, timer: null, resolve: () => executeAction(room, player, actionType) };
    startNopeWindow(room, `${actionText} de ${player.name}`, false);
    sendGameState(room);
  });

  socket.on('drawCard', ({ roomCode }) => {
    const room = rooms[roomCode];
    if (!room || room.pendingNope || room.explodingPlayer) return;
    const player = room.players[room.currentPlayerIndex];
    if (player && player.id === socket.id) drawFromDeck(room, player, false);
  });

  socket.on('playDefuse', ({ roomCode, positionFromTop }) => {
    const room = rooms[roomCode];
    if (!room || room.explodingPlayer !== socket.id) return;
    const player = room.players.find(p => p.id === socket.id);
    const idx = player.hand.findIndex(c => c.type === 'DEFUSE');
    if (idx === -1) return;
    room.discardPile.push(player.hand.splice(idx, 1)[0]);
    const insertIdx = positionFromTop === -1 ? Math.floor(Math.random() * (room.deck.length + 1)) : Math.max(0, room.deck.length - positionFromTop);
    room.deck.splice(insertIdx, 0, makeCard('EXPLODING_KITTEN'));
    room.explodingPlayer = null;
    addLog(room, `🔋 ${player.name} desactivó un Exploding Kitten.`);
    io.to(roomCode).emit('notification', `🔋 ${player.name} desactivó el Exploding Kitten.`);
    advanceTurn(room);
  });

  socket.on('targetSelected', ({ roomCode, action, targetId }) => {
    const room = rooms[roomCode];
    const player = room?.players.find(p => p.id === socket.id);
    const targetIdx = room?.players.findIndex(p => p.id === targetId);
    const target = room?.players[targetIdx];
    if (!player || !target) return;

    if (action === 'TARGETED_ATTACK') {
      room.turnsLeft = room.turnsLeft > 1 ? room.turnsLeft + 2 : 2;
      room.currentPlayerIndex = targetIdx;
      addLog(room, `🎯 ${player.name} le tiró Ataque Dirigido a ${target.name} (${room.turnsLeft} turnos).`);
    } else if (action === 'FAVOR' && target.hand.length) {
      room.pendingFavor = { toId: player.id };
      addLog(room, `🤝 ${player.name} le pidió un Favor a ${target.name}.`);
      io.to(target.id).emit('chooseFavorCard', { fromPlayer: player.name });
    } else if (action === 'COMBO_2' && target.hand.length) {
      player.hand.push(target.hand.splice(Math.floor(Math.random() * target.hand.length), 1)[0]);
      addLog(room, `🐾 ${player.name} le robó una carta al azar a ${target.name}.`);
    }
    sendGameState(room);
  });

  socket.on('giveFavor', ({ roomCode, cardId }) => {
    const room = rooms[roomCode];
    if (!room?.pendingFavor) return;
    const giver = room.players.find(p => p.id === socket.id), receiver = room.players.find(p => p.id === room.pendingFavor.toId);
    const idx = giver?.hand.findIndex(c => c.id === cardId);
    if (giver && receiver && idx > -1) {
      receiver.hand.push(giver.hand.splice(idx, 1)[0]);
      addLog(room, `🎁 ${giver.name} le entregó una carta a ${receiver.name}.`);
    }
    room.pendingFavor = null; sendGameState(room);
  });

  socket.on('reorderFuture', ({ roomCode, order }) => {
    const room = rooms[roomCode];
    if (!room || !order) return;
    room.deck.splice(room.deck.length - Math.min(3, room.deck.length));
    for (let i = order.length - 1; i >= 0; i--) room.deck.push(order[i]);
    const p = room.players.find(pl => pl.id === socket.id);
    if (p) addLog(room, `🔮 ${p.name} alteró el orden de las próximas 3 cartas.`);
    sendGameState(room);
  });

  socket.on('combo3Action', ({ roomCode, targetId, cardType }) => {
    const room = rooms[roomCode];
    const reqP = room?.players.find(p => p.id === socket.id), tgt = room?.players.find(p => p.id === targetId);
    const idx = tgt?.hand.findIndex(c => c.type === cardType);
    if (reqP && tgt && idx > -1) {
      const card = tgt.hand.splice(idx, 1)[0];
      reqP.hand.push(card);
      addLog(room, `🎯 ${reqP.name} le robó ${card.name} a ${tgt.name}.`);
    } else {
      addLog(room, `😅 ${reqP?.name} pidió una carta a ${tgt?.name} pero no la tenía.`);
    }
    sendGameState(room);
  });

  socket.on('combo5Action', ({ roomCode, discardIndex }) => {
    const room = rooms[roomCode], player = room?.players.find(p => p.id === socket.id);
    if (player && room.discardPile[discardIndex]) {
      const card = room.discardPile.splice(discardIndex, 1)[0];
      player.hand.push(card);
      addLog(room, `🔄 ${player.name} recuperó ${card.name} del descarte.`);
      sendGameState(room);
    }
  });
});

function startNopeWindow(room, actionText, isNope) {
  const duration = 4000;
  io.to(room.code).emit('nopeTimer', { duration, actionText, isNope });
  room.pendingNope.timer = setTimeout(() => {
    const pending = room.pendingNope; room.pendingNope = null;
    io.to(room.code).emit('nopeTimerEnd');
    if (pending && !pending.noped) pending.resolve();
    else {
      addLog(room, '🛑 ¡La acción quedó anulada!');
      io.to(room.code).emit('notification', '🛑 ¡Acción anulada por un Nope!');
      sendGameState(room);
    }
  }, duration);
}

function executeAction(room, player, type) {
  const opps = room.players.filter(p => !p.isDead && p.id !== player.id).map(p => ({ id: p.id, name: p.name, handCount: p.hand.length }));
  const oppsWithCards = opps.filter(p => p.handCount > 0);

  switch (type) {
    case 'SKIP': advanceTurn(room); break;
    case 'ATTACK':
      room.turnsLeft = room.turnsLeft > 1 ? room.turnsLeft + 2 : 2;
      moveToNextAlive(room);
      addLog(room, `⚡ ${room.players[room.currentPlayerIndex].name} ahora tiene ${room.turnsLeft} turnos.`);
      sendGameState(room); break;
    case 'TARGETED_ATTACK':
      io.to(player.id).emit('chooseTarget', { title: '🎯 Ataque Dirigido', action: 'TARGETED_ATTACK', players: opps, requireCards: false }); break;
    case 'SHUFFLE':
      room.deck.sort(() => Math.random() - 0.5);
      addLog(room, `🌪️ ${player.name} barajó el mazo.`);
      sendGameState(room); break;
    case 'SEE_THE_FUTURE': case 'ALTER_THE_FUTURE':
      io.to(player.id).emit('viewFuture', { cards: room.deck.slice(-3).reverse(), canRearrange: type === 'ALTER_THE_FUTURE' });
      sendGameState(room); break;
    case 'ROBO_EVASIVO': drawFromDeck(room, player, true); break;
    case 'FAVOR':
      if (!oppsWithCards.length) { io.to(player.id).emit('notification', 'Nadie tiene cartas para darte.'); sendGameState(room); }
      else io.to(player.id).emit('chooseTarget', { title: '🤝 Pedir Favor', action: 'FAVOR', players: opps, requireCards: true }); break;
    case 'COMBO_2':
      if (!oppsWithCards.length) { io.to(player.id).emit('notification', 'Nadie tiene cartas para robar.'); sendGameState(room); }
      else io.to(player.id).emit('chooseTarget', { title: '🐾 Robar al azar', action: 'COMBO_2', players: opps, requireCards: true }); break;
    case 'COMBO_3':
      if (!oppsWithCards.length) { io.to(player.id).emit('notification', 'Nadie tiene cartas para pedir.'); sendGameState(room); }
      else io.to(player.id).emit('askForCardTarget', { players: oppsWithCards, cardTypes: Object.values(CARD_TYPES).filter(c => c.type !== 'EXPLODING_KITTEN') }); break;
    case 'COMBO_5': {
      const selectable = room.discardPile.slice(0, Math.max(0, room.discardPile.length - 5));
      if (selectable.length) io.to(player.id).emit('chooseFromDiscard', { discardPile: selectable });
      else { io.to(player.id).emit('notification', 'No había cartas previas en el descarte.'); sendGameState(room); }
      break;
    }
  }
}

function drawFromDeck(room, player, fromBottom) {
  if (!room.deck.length) return;
  const card = fromBottom ? room.deck.shift() : room.deck.pop();
  if (card.type === 'EXPLODING_KITTEN') {
    if (player.hand.some(c => c.type === 'DEFUSE')) {
      room.explodingPlayer = player.id;
      addLog(room, `💣 ¡${player.name} robó un Exploding Kitten!`);
      io.to(player.id).emit('explodingKittenAlert', { hasDefuse: true, deckSize: room.deck.length });
    } else {
      player.isDead = true; room.discardPile.push(...player.hand, card); player.hand = [];
      addLog(room, `💥 ¡${player.name} EXPLOTÓ y quedó eliminado!`);
      io.to(player.id).emit('explodingKittenAlert', { hasDefuse: false, deckSize: 0 });
      io.to(room.code).emit('notification', `💥 ¡${player.name} EXPLOTÓ!`);
      if (!checkWinner(room)) { room.turnsLeft = 1; moveToNextAlive(room); }
    }
    sendGameState(room);
  } else {
    player.hand.push(card);
    addLog(room, fromBottom ? `🐀 ${player.name} robó de abajo del mazo.` : `📥 ${player.name} robó una carta.`);
    advanceTurn(room);
  }
}

function advanceTurn(room) { room.turnsLeft--; if (room.turnsLeft <= 0) { room.turnsLeft = 1; moveToNextAlive(room); } sendGameState(room); }
function moveToNextAlive(room) { let n = (room.currentPlayerIndex + 1) % room.players.length; while (room.players[n].isDead) n = (n + 1) % room.players.length; room.currentPlayerIndex = n; }
function checkWinner(room) { const alive = room.players.filter(p => !p.isDead); if (alive.length === 1) { io.to(room.code).emit('gameOver', { winnerName: alive[0].name }); return true; } return false; }

function sendGameState(room) {
  room.players.forEach(p => {
    io.to(p.id).emit('gameState', {
      deckCount: room.deck.length, discardPile: room.discardPile, logs: room.logs,
      currentPlayerIndex: room.currentPlayerIndex, turnsLeft: room.turnsLeft, pendingNope: Boolean(room.pendingNope),
      players: room.players.map(pl => ({ id: pl.id, name: pl.name, isHost: pl.isHost, isDead: pl.isDead, handCount: pl.hand.length, hand: pl.id === p.id ? pl.hand : [] }))
    });
  });
}

server.listen(PORT, () => console.log(`🚀 Exploding Kittens listo en http://localhost:${PORT}`));
