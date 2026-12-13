/* =========================================================
   Новогодний Меломан — Лобби ТВ + Телефоны (PeerJS WebRTC)
   Работает на чистом GitHub Pages без собственного сервера!
   ========================================================= */

class MelomanLobby {
  constructor() {
    this.mode = 'none'; // 'none' | 'host' | 'client'
    this.roomCode = null;
    this.peer = null;

    // Host state
    this.connections = new Map(); // peerId -> { conn, teamIdx, playerName }
    this.getHostTeams = () => [];
    this.onRemoteStop = null;
    this.onPlayersChanged = null;

    // Client (Phone) state
    this.hostConn = null;
    this.clientTeamIdx = null;
    this.clientTeams = [];
    this.onClientState = null;
  }

  _peerIdForCode(code) {
    return `meloman-ny-room-${code}`;
  }

  generateCode() {
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  /* ================= HOST (TV SCREEN) ================= */
  startHost(onReady, onError) {
    if (typeof Peer === 'undefined') {
      if (onError) onError('PeerJS не загрузился. Проверьте интернет-соединение.');
      return;
    }
    this.destroy();
    this.mode = 'host';
    this.roomCode = this.generateCode();

    const peerId = this._peerIdForCode(this.roomCode);
    this.peer = new Peer(peerId, { debug: 1 });

    this.peer.on('open', () => {
      if (onReady) onReady(this.roomCode);
    });

    this.peer.on('connection', (conn) => {
      conn.on('open', () => {
        this.connections.set(conn.peer, { conn, teamIdx: null, playerName: '' });
        // Send current teams list immediately
        conn.send({
          type: 'welcome',
          roomCode: this.roomCode,
          teams: this.getHostTeams(),
        });
        this._notifyPlayersChanged();
      });

      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        const entry = this.connections.get(conn.peer);
        if (!entry) return;

        if (msg.type === 'join') {
          entry.teamIdx = msg.teamIdx;
          entry.playerName = msg.playerName || '';
          this._notifyPlayersChanged();
          conn.send({
            type: 'joined',
            teamIdx: entry.teamIdx,
            teams: this.getHostTeams(),
          });
        } else if (msg.type === 'stop') {
          if (this.onRemoteStop) {
            this.onRemoteStop(entry.teamIdx, entry.playerName);
          }
        }
      });

      conn.on('close', () => {
        this.connections.delete(conn.peer);
        this._notifyPlayersChanged();
      });

      conn.on('error', () => {
        this.connections.delete(conn.peer);
        this._notifyPlayersChanged();
      });
    });

    this.peer.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        // Retry with another random 4-digit code
        this.startHost(onReady, onError);
        return;
      }
      if (onError) onError(`Ошибка подключения комнаты: ${err.message || err.type}`);
    });
  }

  broadcastTeams() {
    if (this.mode !== 'host') return;
    const teams = this.getHostTeams();
    this.connections.forEach(({ conn }) => {
      if (conn.open) conn.send({ type: 'teams', teams });
    });
  }

  broadcastStatus(statusPayload) {
    if (this.mode !== 'host') return;
    this.connections.forEach(({ conn }) => {
      if (conn.open) conn.send({ type: 'status', ...statusPayload });
    });
  }

  getConnectedPlayers() {
    const list = [];
    this.connections.forEach((entry) => {
      if (entry.teamIdx !== null) {
        list.push({ teamIdx: entry.teamIdx, playerName: entry.playerName });
      }
    });
    return list;
  }

  _notifyPlayersChanged() {
    if (this.onPlayersChanged) {
      this.onPlayersChanged(this.getConnectedPlayers(), this.connections.size);
    }
  }

  /* ================= CLIENT (PHONE CONTROLLER) ================= */
  connectAsClient(code, handlers = {}) {
    if (typeof Peer === 'undefined') {
      if (handlers.onError) handlers.onError('Не удалось загрузить модуль связи.');
      return;
    }
    this.destroy();
    this.mode = 'client';
    this.roomCode = String(code).trim();
    this.onClientState = handlers;

    this.peer = new Peer(undefined, { debug: 1 });

    this.peer.on('open', () => {
      const hostId = this._peerIdForCode(this.roomCode);
      const conn = this.peer.connect(hostId, { reliable: true });
      this.hostConn = conn;

      const timeout = setTimeout(() => {
        if (!conn.open && handlers.onError) {
          handlers.onError(`Комната ${this.roomCode} не найдена. Проверьте код на главном экране!`);
        }
      }, 8000);

      conn.on('open', () => {
        clearTimeout(timeout);
        if (handlers.onConnected) handlers.onConnected(this.roomCode);
      });

      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'welcome' || msg.type === 'teams') {
          this.clientTeams = msg.teams || [];
          if (handlers.onTeams) handlers.onTeams(this.clientTeams);
        } else if (msg.type === 'joined') {
          if (handlers.onJoined) handlers.onJoined(msg.teamIdx);
        } else if (msg.type === 'status') {
          if (handlers.onStatus) handlers.onStatus(msg);
        }
      });

      conn.on('close', () => {
        if (handlers.onDisconnected) handlers.onDisconnected();
      });

      conn.on('error', () => {
        clearTimeout(timeout);
        if (handlers.onError) handlers.onError('Соединение с главным экраном потеряно.');
      });
    });

    this.peer.on('error', (err) => {
      if (handlers.onError) handlers.onError(`Не удалось подключиться: ${err.type || err.message}`);
    });
  }

  joinTeam(teamIdx, playerName) {
    this.clientTeamIdx = teamIdx;
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'join', teamIdx, playerName });
    }
  }

  sendStop() {
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'stop' });
      if (navigator.vibrate) {
        try { navigator.vibrate(90); } catch (_) {}
      }
      return true;
    }
    return false;
  }

  destroy() {
    this.connections.forEach(({ conn }) => {
      try { conn.close(); } catch (_) {}
    });
    this.connections.clear();
    if (this.hostConn) {
      try { this.hostConn.close(); } catch (_) {}
      this.hostConn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
      this.peer = null;
    }
    this.mode = 'none';
  }
}

window.lobbyManager = new MelomanLobby();
