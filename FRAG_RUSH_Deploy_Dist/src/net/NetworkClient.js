export class NetworkClient {
  constructor(callbacks = {}) {
    this.ws = null;
    this.callbacks = callbacks;
    this.pingTimer = null;
    this.inputSeq = 0;

    this.connected = false;
    this.roomCode = null;
    this.playerId = null;
    this.hostId = null;
    this.pingMs = 0;
  }

  static resolveDefaultUrl(inviteKey = null) {
    const q = inviteKey ? `?key=${encodeURIComponent(inviteKey)}` : '';
    if (typeof window !== 'undefined') {
      if (window.__WS_URL__) return `${window.__WS_URL__}${q}`;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${window.location.host}/ws${q}`;
    }
    return `ws://127.0.0.1:8787/ws${q}`;
  }

  connect(url = NetworkClient.resolveDefaultUrl(), timeoutMs = 3000) {
    this.disconnect();
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.disconnect();
          reject(new Error('WebSocket connection timeout'));
        }
      }, timeoutMs);

      try {
        const ws = new WebSocket(url);
        this.ws = ws;

        ws.onopen = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.connected = true;
          this.startPingLoop();
          resolve();
        };

        ws.onerror = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(new Error('Failed to connect to multiplayer server'));
          }
        };

        ws.onclose = () => {
          this.connected = false;
          this.stopPingLoop();
          this.roomCode = null;
          this.callbacks.onDisconnect?.();
        };

        ws.onmessage = (evt) => {
          try {
            const msg = JSON.parse(String(evt.data));
            this.handleMessage(msg);
          } catch {}
        };
      } catch (err) {
        clearTimeout(timer);
        reject(err);
      }
    });
  }

  handleMessage(msg) {
    switch (msg.type) {
      case 'pong':
        this.pingMs = Math.max(1, Math.round(performance.now() - msg.clientTime));
        this.callbacks.onPingUpdate?.(this.pingMs);
        break;
      case 'room_joined':
        this.roomCode = msg.roomCode;
        this.playerId = msg.playerId;
        this.hostId = msg.hostId;
        this.callbacks.onRoomJoined?.(msg.roomCode, msg.playerId, msg.hostId, msg.friends, msg.mapId, msg.gameMode);
        break;
      case 'room_update':
        this.hostId = msg.hostId;
        this.callbacks.onRoomUpdate?.(msg.roomCode, msg.hostId, msg.friends);
        break;
      case 'snapshot':
        this.callbacks.onSnapshot?.(msg);
        break;
      case 'emoji':
        this.callbacks.onEmoji?.(msg.senderId, msg.senderName, msg.emojiId);
        break;
      case 'match_end':
        this.callbacks.onMatchEnd?.(msg.summary);
        break;
      case 'error':
        this.callbacks.onError?.(msg.code, msg.message);
        break;
    }
  }

  createRoom(name, weaponId, skinId, mapId = 'neon_plaza', gameMode = 'domination', difficulty = 'casual') {
    this.send({ type: 'create_room', name, weaponId, skinId, mapId, gameMode, difficulty });
  }

  joinRoom(roomCode, name, weaponId, skinId) {
    this.send({ type: 'join_room', roomCode, name, weaponId, skinId });
  }

  leaveRoom() {
    if (this.connected) this.send({ type: 'leave_room' });
    this.roomCode = null;
  }

  sendInput(input) {
    if (!this.connected || !this.roomCode) return;
    this.send({ type: 'input', seq: ++this.inputSeq, input });
  }

  sendEmoji(emojiId) {
    if (!this.connected || !this.roomCode) return;
    this.send({ type: 'emoji', emojiId });
  }

  startPingLoop() {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      if (this.connected) this.send({ type: 'ping', clientTime: performance.now() });
    }, 2500);
  }

  stopPingLoop() {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  send(msg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  disconnect() {
    this.stopPingLoop();
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.roomCode = null;
  }
}
