const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const PORT = process.env.PORT || 3000;

const rooms = {};

// Catálogo estilo Exploding Kittens Party Pack
const CARD_TYPES = {
  EXPLODING_KITTEN: { type: 'EXPLODING_KITTEN', name: 'Exploding Kitten', badge: '💣', icon: '💥🙀', bg: '#111111', accent: '#ff3d00', artBg: 'radial-gradient(circle, #ffea00 0%, #ff3d00 55%, #111 100%)', text: '#fff', desc: '¡Explotás! Salvo que uses Desactivación.' },
  DEFUSE:           { type: 'DEFUSE',           name: 'Desactivación',    badge: '🔋', icon: '🔦🐱', bg: '#00a844', accent: '#00e676', artBg: 'radial-gradient(circle, #b9f6ca 0%, #00c853 70%)', text: '#fff', desc: 'Evitás morir y devolvés el gato al mazo.' },
  ATTACK:           { type: 'ATTACK',           name: 'Ataque (x2)',      badge: '⚡', icon: '🐯💥', bg: '#ef6c00', accent: '#ffab40', artBg: 'radial-gradient(circle, #ffe0b2 0%, #ff6d00 75%)', text: '#fff', desc: 'No robás. El siguiente juega 2 turnos.' },
  TARGETED_ATTACK:  { type: 'TARGETED_ATTACK',  name: 'Ataque Dirigido',  badge: '🎯', icon: '🎯🔥', bg: '#d84315', accent: '#ff7043', artBg: 'radial-gradient(circle, #ffccbc 0%, #dd2c00 75%)', text: '#fff', desc: 'Elegís a cualquiera para jugar 2 turnos.' },
  SKIP:             { type: 'SKIP',             name: 'Pasar',            badge: '⏭️', icon: '🏃💨', bg: '#0288d1', accent: '#40c4ff', artBg: 'radial-gradient(circle, #b3e5fc 0%, #0091ea 75%)', text: '#fff', desc: 'Terminás tu turno sin robar carta.' },
  FAVOR:            { type: 'FAVOR',            name: 'Favor',            badge: '🤝', icon: '🥺🎁', bg: '#37474f', accent: '#90a4ae', artBg: 'radial-gradient(circle, #cfd8dc 0%, #455a64 75%)', text: '#fff', desc: 'Otro jugador te da una carta a elección.' },
  SHUFFLE:          { type: 'SHUFFLE',          name: 'Barajar',          badge: '🔀', icon: '🌪️🃏', bg: '#6d4c41', accent: '#bcaaa4', artBg: 'radial-gradient(circle, #d7ccc8 0%, #5d4037 75%)', text: '#fff', desc: 'Mezclás a fondo el mazo de robo.' },
  SEE_THE_FUTURE:   { type: 'SEE_THE_FUTURE',   name: 'Ver Futuro (x3)',  badge: '👁️', icon: '👁️✨', bg: '#d81b60', accent: '#ff80ab', artBg: 'radial-gradient(circle, #f8bbd0 0%, #c2185b 75%)', text: '#fff', desc: 'Espiás las próximas 3 cartas del mazo.' },
  ALTER_THE_FUTURE: { type: 'ALTER_THE_FUTURE', name: 'Alterar Futuro',   badge: '🔮', icon: '🔮✋', bg: '#7b1fa2', accent: '#ea80fc', artBg: 'radial-gradient(circle, #e1bee7 0%, #6a1b9a 75%)', text: '#fff', desc: 'Mirás y reordenás las próximas 3 cartas.' },
  ROBO_EVASIVO:     { type: 'ROBO_EVASIVO',     name: 'Robo Evasivo',     badge: '⬇️', icon: '🐀🕳️', bg: '#00838f', accent: '#64ffda', artBg: 'radial-gradient(circle, #b2ebf2 0%, #006064 75%)', text: '#fff', desc: 'Terminás robando la carta de ABAJO.' },
  NOPE:             { type: 'NOPE',             name: 'Va a ser que no',  badge: '🛑', icon: '🛑🙅', bg: '#c62828', accent: '#ff5252', artBg: 'radial-gradient(circle, #ffcdd2 0%, #b71c1c 75%)', text: '#fff', desc: 'Anula cualquier acción al instante.' },
  // Cartas de Gato: fondo crema claro estilo original
  TACOCAT:          { type: 'TACOCAT',          name: 'Tacocat',          badge: '🌮', icon: '🌮🐱', bg: '#fff8e1', accent: '#ffb300', artBg: 'radial-gradient(circle, #fff9c4 0%, #ffd54f 80%)', text: '#212121', isCat: true, desc: 'Juntá 2 iguales para robar al azar.' },
  CATTERMELON:      { type: 'CATTERMELON',      name: 'Gato Sandía',      badge: '🍉', icon: '🍉🐱', bg: '#fff8e1', accent: '#43a047', artBg: 'radial-gradient(circle, #c8e6c9 0%, #66bb6a 80%)', text: '#212121', isCat: true, desc: 'Juntá 2 iguales para robar al azar.' },
  POTATO_CAT:       { type: 'POTATO_CAT',       name: 'Gato Papa',        badge: '🥔', icon: '🥔🐱', bg: '#fff8e1', accent: '#8d6e63', artBg: 'radial-gradient(circle, #efebe9 0%, #a1887f 80%)', text: '#212121', isCat: true, desc: 'Juntá 2 iguales para robar al azar.' },
  BEARD_CAT:        { type: 'BEARD_CAT',        name: 'Gato Barbudo',     badge: '🧔', icon: '🧔🐱', bg: '#fff8e1', accent: '#5d4037', artBg: 'radial-gradient(circle, #d7ccc8 0%, #795548 80%)', text: '#212121', isCat: true, desc: 'Juntá 2 iguales para robar al azar.' },
  RAINBOW_CAT:      { type: 'RAINBOW_CAT',      name: 'Gato Arcoíris',    badge: '🌈', icon: '🌈🐱', bg: '#fff8e1', accent: '#ec407a', artBg: 'linear-gradient(135deg, #ff9a9e, #fad0c4, #a1c4fd)', text: '#212121', isCat: true, desc: 'Juntá 2 iguales para robar al azar.' },
  WILD_CAT:         { type: 'WILD_CAT',         name: 'Gato Salvaje',     badge: '🐾', icon: '🐾😼', bg: '#fff8e1', accent: '#ff6f00', artBg: 'radial-gradient(circle, #ffe082 0%, #ff8f00 80%)', text: '#212121', isCat: true, desc: 'Comodín: sirve con cualquier Gato.' }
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

app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>Exploding Kittens Casero 💣🐱</title>
  <link href="https://fonts.googleapis.com/css2?family=Bangers&family=Nunito:wght@600;800;900&display=swap" rel="stylesheet">
  <script src="/socket.io/socket.io.js"></script>
  <style>
    :root { --bg: #18050d; --panel: #280a16; --accent: #ff3d00; --gold: #ffca28; }
    * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; -webkit-tap-highlight-color: transparent; }
    body {
      background: radial-gradient(circle at 50% 35%, #4a0e24 0%, #1d0610 65%, #0f0207 100%);
      color: #fff; font-family: 'Nunito', system-ui, sans-serif; height: 100dvh; display: flex; flex-direction: column; overflow: hidden;
    }
    .comic-font { font-family: 'Bangers', cursive; letter-spacing: 1px; }

    #toast-box { position: fixed; top: 56px; left: 50%; transform: translateX(-50%); z-index: 999; width: 92%; max-width: 360px; pointer-events: none; display: flex; flex-direction: column; gap: 6px; }
    .toast { background: #14040a; border: 2px solid var(--gold); color: #fff; padding: 10px 14px; border-radius: 12px; font-size: 0.85rem; font-weight: 800; text-align: center; box-shadow: 0 8px 24px rgba(0,0,0,0.7); }

    header { background: rgba(20,4,10,0.85); padding: 8px 14px; border-bottom: 2px solid #591630; display: flex; justify-content: space-between; align-items: center; }
    .room-badge { background: var(--accent); padding: 3px 10px; border-radius: 20px; font-weight: 900; font-size: 0.8rem; border: 1.5px solid #fff; }

    /* Lobby */
    #lobby { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 20px; text-align: center; }
    .hero-title { font-size: 3rem; color: var(--gold); text-shadow: 3px 3px 0 #b71c1c, -1px -1px 0 #000; line-height: 1; margin-bottom: 4px; }
    .form-box { background: rgba(30, 8, 18, 0.92); padding: 20px; border-radius: 18px; width: 100%; max-width: 340px; border: 2px solid #6b1d3a; box-shadow: 0 12px 32px rgba(0,0,0,0.6); }
    input { width: 100%; padding: 12px; margin: 8px 0; border: 2px solid #6b1d3a; background: #12040a; color: #fff; border-radius: 10px; font-size: 1rem; font-weight: 800; text-align: center; }
    button { width: 100%; padding: 12px; background: var(--accent); color: #fff; border: 2px solid rgba(255,255,255,0.2); border-radius: 12px; font-weight: 900; font-size: 0.95rem; cursor: pointer; margin-top: 6px; box-shadow: 0 4px 0 rgba(0,0,0,0.35); }
    button:active { transform: translateY(2px); box-shadow: none; }
    button:disabled { opacity: 0.4; cursor: not-allowed; }
    .players-list { margin-top: 12px; background: #12040a; padding: 10px; border-radius: 10px; text-align: left; }
    .player-row { padding: 6px 4px; border-bottom: 1px solid #2e0d1b; font-size: 0.9rem; display: flex; justify-content: space-between; }

    /* Mesa */
    #game-screen { flex: 1; display: none; flex-direction: column; height: 100%; }
    .opponents { display: flex; gap: 8px; padding: 8px; background: rgba(15,3,8,0.75); border-bottom: 1px solid #4a1228; overflow-x: auto; }
    .opp-card { flex: 0 0 auto; padding: 6px 12px; border-radius: 12px; background: #2b0c19; font-size: 0.78rem; text-align: center; border: 2px solid #4f182e; }
    .opp-card.active { border-color: var(--gold); background: #451226; box-shadow: 0 0 12px rgba(255,202,40,0.45); }
    .opp-card.dead { opacity: 0.35; text-decoration: line-through; }

    .board-center { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 10px; gap: 12px; }
    .status-text { font-size: 0.92rem; color: var(--gold); font-weight: 800; text-align: center; text-shadow: 0 2px 4px #000; }

    .deck-area { display: flex; gap: 22px; align-items: center; }
    /* Mazo con efecto pila 3D */
    .pile { width: 112px; height: 162px; border-radius: 14px; position: relative; }
    .pile.draw {
      background: repeating-linear-gradient(45deg, #b71c1c, #b71c1c 10px, #8e0000 10px, #8e0000 20px);
      border: 4px solid #fff; display: flex; flex-direction: column; justify-content: center; align-items: center;
      box-shadow: 3px 3px 0 #ddd, 6px 6px 0 #999, 0 12px 24px rgba(0,0,0,0.7);
    }
    .pile.draw-inner { background: #1a050a; padding: 8px 10px; border-radius: 10px; border: 2px solid var(--gold); text-align: center; }
    .pile.discard { border: 2px dashed rgba(255,255,255,0.25); background: rgba(0,0,0,0.25); display: flex; justify-content: center; align-items: center; }
    .discard-tilted { transform: rotate(-3deg); width: 100%; height: 100%; }

    /* DISEÑO DE CARTA EXPLODING KITTENS */
    .ek-card {
      width: 110px; height: 160px; flex: 0 0 110px; border-radius: 13px; border: 3.5px solid #ffffff;
      padding: 5px; display: flex; flex-direction: column; justify-content: space-between;
      position: relative; cursor: pointer; box-shadow: 0 6px 14px rgba(0,0,0,0.55);
      transition: transform 0.16s cubic-bezier(.2,.8,.2,1), box-shadow 0.16s;
    }
    .ek-card.in-discard { width: 100%; height: 100%; cursor: default; }
    .ek-card.selected { transform: translateY(-20px) scale(1.06) rotate(-1.5deg); border-color: #ffea00; box-shadow: 0 14px 26px rgba(255,234,0,0.45); z-index: 5; }
    .ek-top { display: flex; align-items: center; gap: 4px; }
    .ek-badge { width: 20px; height: 20px; border-radius: 50%; background: rgba(0,0,0,0.28); display: flex; align-items: center; justify-content: center; font-size: 0.72rem; flex-shrink: 0; }
    .ek-title { font-family: 'Bangers', cursive; font-size: 0.92rem; line-height: 0.95; letter-spacing: 0.5px; text-transform: uppercase; overflow: hidden; }
    .ek-art {
      flex: 1; margin: 4px 0; border-radius: 8px; border: 2px solid rgba(0,0,0,0.25);
      display: flex; align-items: center; justify-content: center; font-size: 2.3rem;
      box-shadow: inset 0 0 10px rgba(0,0,0,0.25); text-shadow: 0 3px 6px rgba(0,0,0,0.35);
    }
    .ek-desc {
      background: rgba(0,0,0,0.22); border-radius: 6px; padding: 3px 4px;
      font-size: 0.54rem; font-weight: 800; line-height: 1.1; text-align: center;
    }
    .ek-card.is-cat .ek-desc { background: rgba(0,0,0,0.08); }

    .nope-timer-bar { width: 92%; max-width: 330px; background: #3b0808; border: 2px solid #ff5252; border-radius: 12px; padding: 8px 12px; text-align: center; display: none; }
    .progress-outer { height: 8px; background: #140202; border-radius: 4px; overflow: hidden; margin-top: 6px; }
    .progress-inner { height: 100%; width: 100%; background: #ff5252; transition: width 0.1s linear; }
    .btn-nope { background: #d50000; width: 85%; max-width: 280px; padding: 12px; font-size: 1.1rem; border: 2px solid #fff; display: none; }

    /* Mano */
    .hand-container { background: rgba(20,4,10,0.92); border-top: 2px solid #591630; padding: 8px 10px 14px; }
    .hand-header { display: flex; justify-content: space-between; font-size: 0.82rem; font-weight: 800; margin-bottom: 4px; }
    .hand-cards { display: flex; gap: 10px; overflow-x: auto; padding: 22px 6px 8px; scrollbar-width: none; }
    .hand-cards::-webkit-scrollbar { display: none; }
    .action-row { display: flex; gap: 10px; margin-top: 4px; }
    .btn-play { background: #00c853; color: #052912; }
    .btn-pass { background: #ffab00; color: #2b1a00; }

    .modal { display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.88); z-index: 100; align-items: center; justify-content: center; padding: 18px; }
    .modal-content { background: #260916; padding: 20px; border-radius: 18px; width: 100%; max-width: 340px; text-align: center; border: 2.5px solid var(--gold); max-height: 85dvh; overflow-y: auto; }
    .order-row { display: flex; align-items: center; justify-content: space-between; padding: 8px 10px; margin: 6px 0; border-radius: 10px; font-weight: 800; font-size: 0.85rem; border: 2px solid #fff; }
    .order-btns button { width: auto; padding: 4px 10px; margin: 0 2px; background: rgba(0,0,0,0.4); font-size: 0.8rem; }
  </style>
</head>
<body>
  <div id="toast-box"></div>

  <div id="lobby">
    <div style="font-size:4.2rem;">💣😼</div>
    <div class="hero-title comic-font">EXPLODING KITTENS</div>
    <p style="color:#ffab91; margin-bottom:18px; font-weight:800; font-size:0.9rem;">PARTY PACK CASERO 📱</p>

    <div class="form-box" id="login-form">
      <input type="text" id="username" placeholder="Tu Nombre" maxlength="12">
      <input type="text" id="roomCode" placeholder="Código de Sala (ej: GATO)" maxlength="10" style="text-transform:uppercase;">
      <button id="btn-join" class="comic-font" style="font-size:1.3rem;">ENTRAR A LA SALA</button>
    </div>

    <div class="form-box" id="waiting-area" style="display:none;">
      <h3 class="comic-font" style="font-size:1.5rem;">SALA: <span id="lobby-room-code" style="color:var(--gold);"></span></h3>
      <div class="players-list" id="lobby-players"></div>
      <button id="btn-start" class="comic-font" style="background:#00c853; color:#052912; font-size:1.3rem;" disabled>INICIAR PARTIDA</button>
      <p style="font-size:0.75rem; color:#ccc; margin-top:6px;">Mínimo 2 jugadores (inicia el Host 👑)</p>
    </div>
  </div>

  <div id="game-screen">
    <header>
      <span class="comic-font" style="font-size:1.35rem; color:var(--gold);">💣 EXPLODING KITTENS</span>
      <span class="room-badge" id="game-room-title">SALA</span>
    </header>
    <div class="opponents" id="opponents-bar"></div>

    <div class="board-center">
      <div class="status-text" id="game-status">Cargando...</div>
      <div class="nope-timer-bar" id="nope-timer">
        <div style="font-size:0.82rem; font-weight:800;" id="nope-msg"></div>
        <div class="progress-outer"><div class="progress-inner" id="nope-progress"></div></div>
      </div>

      <div class="deck-area">
        <div class="pile draw">
          <div class="pile draw-inner">
            <div class="comic-font" style="font-size:1rem; color:var(--gold);">ROBAR</div>
            <div style="font-size:2rem; line-height:1.1;">💣</div>
            <div style="font-size:0.85rem; font-weight:900;" id="deck-count">0</div>
          </div>
        </div>
        <div class="pile discard" id="discard-card-view">
          <div class="comic-font" style="font-size:1rem; color:rgba(255,255,255,0.4);">DESCARTE</div>
        </div>
      </div>

      <button class="btn-nope comic-font" id="quick-nope-btn">🛑 ¡VA A SER QUE NO!</button>
    </div>

    <div class="hand-container">
      <div class="hand-header">
        <span id="hand-count">Tu Mano: 0</span>
        <span id="turn-indicator" style="color:var(--gold);">--</span>
      </div>
      <div class="hand-cards" id="my-cards"></div>
      <div class="action-row">
        <button class="btn-play" id="btn-play-card">JUGAR CARTA(S)</button>
        <button class="btn-pass" id="btn-pass-turn">ROBAR Y PASAR</button>
      </div>
    </div>
  </div>

  <div class="modal" id="modal-action">
    <div class="modal-content" id="modal-action-content"></div>
  </div>

  <script>
    const socket = io();
    let myName = '', roomCode = '', selectedCards = [], myHand = [], isMyTurn = false, pendingNope = false;

    function cardHTML(c, extraClass = '', clickAttr = '') {
      return \`<div class="ek-card \${c.isCat ? 'is-cat' : ''} \${extraClass}" style="background:\${c.bg}; color:\${c.text};" \${clickAttr}>
        <div class="ek-top">
          <div class="ek-badge">\${c.badge}</div>
          <div class="ek-title">\${c.name}</div>
        </div>
        <div class="ek-art" style="background:\${c.artBg}; border-color:\${c.accent};">\${c.icon}</div>
        <div class="ek-desc">\${c.desc}</div>
      </div>\`;
    }

    function showToast(msg) {
      const box = document.getElementById('toast-box');
      const el = document.createElement('div');
      el.className = 'toast'; el.innerText = msg;
      box.appendChild(el);
      setTimeout(() => el.remove(), 3500);
    }

    socket.on('connect', () => {
      if (myName && roomCode && document.getElementById('lobby').style.display !== 'none') {
        socket.emit('joinRoom', { name: myName, roomCode });
      }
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
      document.getElementById('btn-start').disabled = !(me && me.isHost && players.length >= 2);
    });

    socket.on('gameStarted', () => {
      document.getElementById('lobby').style.display = 'none';
      document.getElementById('game-screen').style.display = 'flex';
      document.getElementById('game-room-title').innerText = 'SALA: ' + roomCode;
    });

    socket.on('gameState', (state) => {
      const me = state.players.find(p => p.id === socket.id);
      if (!me) return;
      myHand = me.hand;
      pendingNope = state.pendingNope;
      selectedCards = selectedCards.filter(id => myHand.some(c => c.id === id));

      document.getElementById('deck-count').innerText = state.deckCount;

      const discardView = document.getElementById('discard-card-view');
      if (state.discardPile.length > 0) {
        const top = state.discardPile[state.discardPile.length - 1];
        discardView.innerHTML = \`<div class="discard-tilted">\${cardHTML(top, 'in-discard')}</div>\`;
      } else {
        discardView.innerHTML = '<div class="comic-font" style="font-size:1rem; color:rgba(255,255,255,0.4);">DESCARTE</div>';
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
      document.getElementById('turn-indicator').innerText = isMyTurn ? '¡ES TU TURNO!' : 'Turno: ' + active.name;
      document.getElementById('game-status').innerText = me.isDead
        ? '💀 Explotaste. Mirando la partida...'
        : (isMyTurn ? \`Jugá cartas o robá (\${state.turnsLeft} turno/s)\` : \`Esperando a \${active.name}...\`);

      document.getElementById('btn-pass-turn').disabled = !isMyTurn || pendingNope;
      document.getElementById('btn-play-card').disabled = !isMyTurn || pendingNope;
      document.getElementById('quick-nope-btn').style.display = (pendingNope && myHand.some(c => c.type === 'NOPE') && !me.isDead) ? 'block' : 'none';
      renderHand();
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
    };

    document.getElementById('btn-play-card').onclick = () => {
      if (!selectedCards.length) return showToast('Tocá 1 o más cartas primero');
      socket.emit('playCard', { roomCode, cardIds: selectedCards });
      selectedCards = []; renderHand();
    };

    document.getElementById('btn-pass-turn').onclick = () => socket.emit('drawCard', { roomCode });
    document.getElementById('quick-nope-btn').onclick = () => {
      const nope = myHand.find(c => c.type === 'NOPE');
      if (nope) socket.emit('playCard', { roomCode, cardIds: [nope.id] });
    };

    let timerInt = null;
    socket.on('nopeTimer', ({ duration, actionText }) => {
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
      if (!hasDefuse) return openModal(\`<div style="font-size:3.5rem;">💥🙀</div><h2 class="comic-font" style="color:#ff5252; font-size:2rem;">¡EXPLOTASTE!</h2><p style="margin:10px 0;">No tenías Desactivación.</p><button onclick="closeModal()">Aceptar</button>\`);
      openModal(\`
        <div style="font-size:3rem;">💣🔋</div>
        <h2 class="comic-font" style="color:#00e676; font-size:1.8rem;">¡DESACTIVACIÓN!</h2>
        <p style="font-size:0.85rem; margin:8px 0;">Elegí dónde esconder el Exploding Kitten:</p>
        <button style="background:#d50000;" onclick="sendDefuse(0)">😈 Arriba de todo (1ª carta)</button>
        <button style="background:#ffab00; color:#111;" onclick="sendDefuse(1)">2ª carta del mazo</button>
        <button style="background:#ffab00; color:#111;" onclick="sendDefuse(2)">3ª carta del mazo</button>
        <button style="background:#00c853; color:#111;" onclick="sendDefuse(-1)">🎲 Posición aleatoria</button>
        <button style="background:#455a64;" onclick="sendDefuse(\${deckSize})">⬇️ Al fondo del mazo</button>
      \`);
      window.sendDefuse = (pos) => { closeModal(); socket.emit('playDefuse', { roomCode, positionFromTop: pos }); };
    });

    socket.on('chooseTarget', ({ title, action, players }) => {
      openModal(\`<h3 class="comic-font" style="font-size:1.6rem;">\${title}</h3><p style="font-size:0.8rem; margin:8px 0;">Elegí a un jugador:</p>\` +
        players.map(p => \`<button onclick="pickTarget('\${action}', '\${p.id}')">👤 \${p.name} (\${p.handCount} cartas)</button>\`).join('')
      );
      window.pickTarget = (act, targetId) => { closeModal(); socket.emit('targetSelected', { roomCode, action: act, targetId }); };
    });

    socket.on('chooseFavorCard', ({ fromPlayer }) => {
      openModal(\`<h3 class="comic-font" style="font-size:1.5rem;">🤝 FAVOR PARA \${fromPlayer}</h3><p style="font-size:0.8rem; margin:8px 0;">Elegí qué carta darle:</p>\` +
        myHand.map(c => \`<button style="background:\${c.bg}; color:\${c.text};" onclick="giveFavor('\${c.id}')">\${c.badge} \${c.name}</button>\`).join('')
      );
      window.giveFavor = (cardId) => { closeModal(); socket.emit('giveFavor', { roomCode, cardId }); };
    });

    socket.on('viewFuture', ({ cards, canRearrange }) => {
      let order = [...cards];
      const render = () => {
        openModal(\`<h3 class="comic-font" style="font-size:1.6rem;">\${canRearrange ? '🔮 ALTERAR EL FUTURO' : '👁️ VER EL FUTURO'}</h3>
          <p style="font-size:0.78rem; margin:6px 0;">1 = próxima carta a robar</p>\` +
          order.map((c, i) => \`<div class="order-row" style="background:\${c.bg}; color:\${c.text};">
            <span>\${i+1}. \${c.badge} \${c.name}</span>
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
      openModal(\`<h3 class="comic-font" style="font-size:1.6rem;">🎯 COMBO DE 3 CARTAS</h3>
        <select id="c3-p" style="width:100%; padding:10px; margin:8px 0; border-radius:8px;">\${players.map(p => \`<option value="\${p.id}">\${p.name}</option>\`).join('')}</select>
        <select id="c3-c" style="width:100%; padding:10px; margin:8px 0; border-radius:8px;">\${cardTypes.map(t => \`<option value="\${t.type}">\${t.badge} \${t.name}</option>\`).join('')}</select>
        <button style="background:#00c853; color:#111;" onclick="sendC3()">PEDIR CARTA</button>\`);
      window.sendC3 = () => { socket.emit('combo3Action', { roomCode, targetId: document.getElementById('c3-p').value, cardType: document.getElementById('c3-c').value }); closeModal(); };
    });

    socket.on('chooseFromDiscard', ({ discardPile }) => {
      openModal(\`<h3 class="comic-font" style="font-size:1.6rem;">🔄 COMBO 5 DISTINTAS</h3><p style="font-size:0.8rem; margin:6px 0;">Elegí una carta del descarte:</p>\` +
        discardPile.map((c, i) => \`<button style="background:\${c.bg}; color:\${c.text};" onclick="pickD(\${i})">\${c.badge} \${c.name}</button>\`).join('')
      );
      window.pickD = (idx) => { closeModal(); socket.emit('combo5Action', { roomCode, discardIndex: idx }); };
    });

    socket.on('gameOver', ({ winnerName }) => {
      openModal(\`<div style="font-size:3.5rem;">👑🎉</div><h2 class="comic-font" style="font-size:2rem; color:var(--gold);">¡GANÓ \${winnerName}!</h2><button style="margin-top:14px;" onclick="location.reload()">JUGAR DE NUEVO</button>\`);
    });
  </script>
</body>
</html>`);
});

// ======================== LÓGICA DEL SERVIDOR ========================
io.on('connection', (socket) => {
  socket.on('joinRoom', ({ name, roomCode }) => {
    const code = String(roomCode || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!code) return;
    socket.join(code);
    if (!rooms[code]) {
      rooms[code] = { code, players: [], deck: [], discardPile: [], currentPlayerIndex: 0, turnsLeft: 1, started: false, pendingNope: null, explodingPlayer: null };
    }
    const room = rooms[code];
    if (room.started) return socket.emit('notification', 'La partida ya comenzó.');
    const existing = room.players.find(p => p.id === socket.id || p.name === name);
    if (existing) existing.id = socket.id;
    else room.players.push({ id: socket.id, name, hand: [], isDead: false, isHost: room.players.length === 0 });
    io.to(code).emit('updateLobby', room.players);
  });

  socket.on('startGame', ({ roomCode }) => {
    const room = rooms[roomCode];
    if (!room || room.players.length < 2) return;
    room.started = true;
    room.deck = createDeck(room.players.length);
    room.players.forEach(p => {
      p.hand = [makeCard('DEFUSE')];
      for (let i = 0; i < 7; i++) if (room.deck.length) p.hand.push(room.deck.pop());
    });
    const totalDefuses = room.players.length <= 3 ? 3 : (room.players.length <= 7 ? 7 : 10);
    for (let i = 0; i < Math.max(0, totalDefuses - room.players.length); i++) room.deck.push(makeCard('DEFUSE'));
    for (let i = 0; i < room.players.length - 1; i++) room.deck.push(makeCard('EXPLODING_KITTEN'));
    room.deck.sort(() => Math.random() - 0.5);
    room.currentPlayerIndex = 0; room.turnsLeft = 1;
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
      startNopeWindow(room, room.pendingNope.noped ? `🛑 NOPE de ${player.name}` : `✅ ¡PUES VA A SER QUE SÍ! de ${player.name}`);
      sendGameState(room); return;
    }

    if (room.players[room.currentPlayerIndex].id !== socket.id || room.pendingNope) return socket.emit('notification', 'Esperá tu turno.');

    let actionType = null, actionText = '';
    if (cards.length === 1) {
      if (cards[0].isCat || cards[0].type === 'DEFUSE') return socket.emit('notification', 'Esa carta no se juega sola.');
      actionType = cards[0].type; actionText = `${cards[0].badge} ${cards[0].name}`;
    } else if (cards.length === 2) {
      const same = cards[0].type === cards[1].type;
      const wildCat = cards.every(c => c.isCat) && cards.some(c => c.type === 'WILD_CAT');
      if (!same && !wildCat) return socket.emit('notification', 'Deben ser 2 iguales (o Gato + Salvaje).');
      actionType = 'COMBO_2'; actionText = '🐾 Combo de 2 iguales';
    } else if (cards.length === 3) {
      if (!(cards[0].type === cards[1].type && cards[1].type === cards[2].type)) return socket.emit('notification', 'Las 3 cartas deben ser iguales.');
      actionType = 'COMBO_3'; actionText = '🎯 Combo de 3 iguales';
    } else if (cards.length === 5) {
      if (new Set(cards.map(c => c.type)).size !== 5) return socket.emit('notification', 'Las 5 cartas deben ser distintas.');
      actionType = 'COMBO_5'; actionText = '🔄 Combo de 5 distintas';
    } else return socket.emit('notification', 'Selección inválida.');

    player.hand = player.hand.filter(c => !cardIds.includes(c.id));
    cards.forEach(c => room.discardPile.push(c));
    room.pendingNope = { noped: false, timer: null, resolve: () => executeAction(room, player, actionType) };
    startNopeWindow(room, `${actionText} de ${player.name}`);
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
      io.to(roomCode).emit('notification', `🎯 ${player.name} atacó a ${target.name} (${room.turnsLeft} turnos).`);
    } else if (action === 'FAVOR' && target.hand.length) {
      room.pendingFavor = { toId: player.id };
      io.to(target.id).emit('chooseFavorCard', { fromPlayer: player.name });
    } else if (action === 'COMBO_2' && target.hand.length) {
      player.hand.push(target.hand.splice(Math.floor(Math.random() * target.hand.length), 1)[0]);
      io.to(roomCode).emit('notification', `🐾 ${player.name} le robó una carta a ${target.name}.`);
    }
    sendGameState(room);
  });

  socket.on('giveFavor', ({ roomCode, cardId }) => {
    const room = rooms[roomCode];
    if (!room?.pendingFavor) return;
    const giver = room.players.find(p => p.id === socket.id), receiver = room.players.find(p => p.id === room.pendingFavor.toId);
    const idx = giver?.hand.findIndex(c => c.id === cardId);
    if (giver && receiver && idx > -1) receiver.hand.push(giver.hand.splice(idx, 1)[0]);
    room.pendingFavor = null; sendGameState(room);
  });

  socket.on('reorderFuture', ({ roomCode, order }) => {
    const room = rooms[roomCode];
    if (!room || !order) return;
    room.deck.splice(room.deck.length - Math.min(3, room.deck.length));
    for (let i = order.length - 1; i >= 0; i--) room.deck.push(order[i]);
    sendGameState(room);
  });

  socket.on('combo3Action', ({ roomCode, targetId, cardType }) => {
    const room = rooms[roomCode];
    const reqP = room?.players.find(p => p.id === socket.id), tgt = room?.players.find(p => p.id === targetId);
    const idx = tgt?.hand.findIndex(c => c.type === cardType);
    if (reqP && tgt && idx > -1) {
      const card = tgt.hand.splice(idx, 1)[0];
      reqP.hand.push(card);
      io.to(roomCode).emit('notification', `🎯 ${reqP.name} le robó ${card.name} a ${tgt.name}.`);
    } else io.to(roomCode).emit('notification', `😅 ${tgt?.name} no tenía esa carta.`);
    sendGameState(room);
  });

  socket.on('combo5Action', ({ roomCode, discardIndex }) => {
    const room = rooms[roomCode], player = room?.players.find(p => p.id === socket.id);
    if (player && room.discardPile[discardIndex]) { player.hand.push(room.discardPile.splice(discardIndex, 1)[0]); sendGameState(room); }
  });
});

function startNopeWindow(room, actionText) {
  const duration = 4000;
  io.to(room.code).emit('nopeTimer', { duration, actionText });
  room.pendingNope.timer = setTimeout(() => {
    const pending = room.pendingNope; room.pendingNope = null;
    io.to(room.code).emit('nopeTimerEnd');
    if (pending && !pending.noped) pending.resolve();
    else { io.to(room.code).emit('notification', '🛑 ¡Acción anulada por un Nope!'); sendGameState(room); }
  }, duration);
}

function executeAction(room, player, type) {
  const opps = room.players.filter(p => !p.isDead && p.id !== player.id).map(p => ({ id: p.id, name: p.name, handCount: p.hand.length }));
  switch (type) {
    case 'SKIP': advanceTurn(room); break;
    case 'ATTACK': room.turnsLeft = room.turnsLeft > 1 ? room.turnsLeft + 2 : 2; moveToNextAlive(room); sendGameState(room); break;
    case 'TARGETED_ATTACK': io.to(player.id).emit('chooseTarget', { title: '🎯 Ataque Dirigido', action: 'TARGETED_ATTACK', players: opps }); break;
    case 'SHUFFLE': room.deck.sort(() => Math.random() - 0.5); io.to(room.code).emit('notification', `🌪️ ${player.name} barajó el mazo.`); sendGameState(room); break;
    case 'SEE_THE_FUTURE': case 'ALTER_THE_FUTURE': io.to(player.id).emit('viewFuture', { cards: room.deck.slice(-3).reverse(), canRearrange: type === 'ALTER_THE_FUTURE' }); sendGameState(room); break;
    case 'ROBO_EVASIVO': drawFromDeck(room, player, true); break;
    case 'FAVOR': io.to(player.id).emit('chooseTarget', { title: '🤝 Pedir Favor', action: 'FAVOR', players: opps }); break;
    case 'COMBO_2': io.to(player.id).emit('chooseTarget', { title: '🐾 Robar al azar', action: 'COMBO_2', players: opps }); break;
    case 'COMBO_3': io.to(player.id).emit('askForCardTarget', { players: opps, cardTypes: Object.values(CARD_TYPES).filter(c => c.type !== 'EXPLODING_KITTEN') }); break;
    case 'COMBO_5': if (room.discardPile.length) io.to(player.id).emit('chooseFromDiscard', { discardPile: room.discardPile }); else sendGameState(room); break;
  }
}

function drawFromDeck(room, player, fromBottom) {
  if (!room.deck.length) return;
  const card = fromBottom ? room.deck.shift() : room.deck.pop();
  if (card.type === 'EXPLODING_KITTEN') {
    if (player.hand.some(c => c.type === 'DEFUSE')) {
      room.explodingPlayer = player.id;
      io.to(player.id).emit('explodingKittenAlert', { hasDefuse: true, deckSize: room.deck.length });
    } else {
      player.isDead = true; room.discardPile.push(...player.hand, card); player.hand = [];
      io.to(player.id).emit('explodingKittenAlert', { hasDefuse: false, deckSize: 0 });
      io.to(room.code).emit('notification', `💥 ¡${player.name} EXPLOTÓ!`);
      if (!checkWinner(room)) { room.turnsLeft = 1; moveToNextAlive(room); }
    }
    sendGameState(room);
  } else { player.hand.push(card); advanceTurn(room); }
}

function advanceTurn(room) { room.turnsLeft--; if (room.turnsLeft <= 0) { room.turnsLeft = 1; moveToNextAlive(room); } sendGameState(room); }
function moveToNextAlive(room) { let n = (room.currentPlayerIndex + 1) % room.players.length; while (room.players[n].isDead) n = (n + 1) % room.players.length; room.currentPlayerIndex = n; }
function checkWinner(room) { const alive = room.players.filter(p => !p.isDead); if (alive.length === 1) { io.to(room.code).emit('gameOver', { winnerName: alive[0].name }); return true; } return false; }

function sendGameState(room) {
  room.players.forEach(p => {
    io.to(p.id).emit('gameState', {
      deckCount: room.deck.length, discardPile: room.discardPile, currentPlayerIndex: room.currentPlayerIndex, turnsLeft: room.turnsLeft, pendingNope: Boolean(room.pendingNope),
      players: room.players.map(pl => ({ id: pl.id, name: pl.name, isDead: pl.isDead, handCount: pl.hand.length, hand: pl.id === p.id ? pl.hand : [] }))
    });
  });
}

server.listen(PORT, () => console.log(`🚀 Exploding Kittens listo en http://localhost:${PORT}`));
