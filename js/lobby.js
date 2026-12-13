/* =========================================================
   Новогодний Меломан — Лобби ТВ + Телефоны (MQTT over WSS)
   Надёжный WebSocket-транспорт с автопереключением 3 брокеров
   + BroadcastChannel для мгновенных локальных тестов в 2 вкладках.
   ========================================================= */

class MelomanLobby {
  constructor() {
    this.brokers = [
      'wss://broker.emqx.io:8084/mqtt',
      'wss://broker.hivemq.com:8884/mqtt',
      'wss://test.mosquitto.org:8081/mqtt',
    ];
    this.brokerIdx = 0;

    this.mode = 'none'; // 'none' | 'host' | 'client'
    this.roomCode = null;
    this.clientId = `mlm_${Math.random().toString(36).slice(2, 10)}`;
    this.mqttClient = null;
    this.bc = null; // BroadcastChannel for same-device tabs

    // Host state
    this.players = new Map(); // senderId -> { teamIdx, playerName }
    this.getHostTeams = () => [];
    this.onRemoteStop = null;
    this.onPlayersChanged = null;

    // Client (Phone) state
    this.clientTeamIdx = null;
    this.clientPlayerName = '';
    this.clientTeams = [];
    this.clientHandlers = null;
    this.clientConnectedToHost = false;
  }

  generateCode() {
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  _topicToHost(code) {
    return `meloman-ny-v2/r/${code}/to-host`;
  }

  _topicToClients(code) {
    return `meloman-ny-v2/r/${code}/to-clients`;
  }

  _connectMqttWithFallback(preferredIdx, onConnected, onAllFailed) {
    if (typeof mqtt === 'undefined') {
      if (onAllFailed) onAllFailed('Библиотека связи (MQTT) не загрузилась. Обновите страницу.');
      return;
    }

    const order = [];
    for (let i = 0; i < this.brokers.length; i++) {
      order.push((preferredIdx + i) % this.brokers.length);
    }

    const tryNext = (step) => {
      if (step >= order.length) {
        if (onAllFailed) onAllFailed('Не удалось подключиться к серверу комнат. Проверьте интернет.');
        return;
      }

      const idx = order[step];
      const url = this.brokers[idx];
      let settled = false;

      if (this.mqttClient) {
        try { this.mqttClient.end(true); } catch (_) {}
        this.mqttClient = null;
      }

      const client = mqtt.connect(url, {
        clientId: `${this.clientId}_${Date.now().toString(36)}`,
        clean: true,
        connectTimeout: 4500,
        reconnectPeriod: 0, // handle fallback manually
      });
      this.mqttClient = client;

      const failTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { client.end(true); } catch (_) {}
        tryNext(step + 1);
      }, 4800);

      client.on('connect', () => {
        if (settled) return;
        settled = true;
        clearTimeout(failTimer);
        this.brokerIdx = idx;
        onConnected(client, idx);
      });

      client.on('error', () => {
        if (settled) return;
        settled = true;
        clearTimeout(failTimer);
        try { client.end(true); } catch (_) {}
        tryNext(step + 1);
      });
    };

    tryNext(0);
  }

  _publish(topic, payload) {
    const str = JSON.stringify({ ...payload, senderId: this.clientId });
    if (this.mqttClient && this.mqttClient.connected) {
      this.mqttClient.publish(topic, str, { qos: 0 });
    }
    if (this.bc) {
      try {
        this.bc.postMessage({ topic, payload: { ...payload, senderId: this.clientId } });
      } catch (_) {}
    }
  }

  /* ================= HOST (TV SCREEN) ================= */
  startHost(onReady, onError) {
    this.destroy();
    this.mode = 'host';
    this.roomCode = this.generateCode();

    const toHost = this._topicToHost(this.roomCode);

    // Local BroadcastChannel for instant testing in 2 tabs on same PC
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`meloman_room_${this.roomCode}`);
      this.bc.onmessage = (ev) => {
        if (ev.data?.topic === toHost) {
          this._handleHostIncoming(ev.data.payload);
        }
      };
    }

    this._connectMqttWithFallback(
      0,
      (client, brokerIdx) => {
        client.subscribe(toHost, (err) => {
          if (err) {
            if (onError) onError('Не удалось подписаться на канал комнаты.');
            return;
          }
          if (onReady) onReady(this.roomCode, brokerIdx);
        });

        client.on('message', (topic, message) => {
          if (topic !== toHost) return;
          try {
            const msg = JSON.parse(message.toString());
            this._handleHostIncoming(msg);
          } catch (_) {}
        });
      },
      (errMsg) => {
        if (onError) onError(errMsg);
      }
    );
  }

  _handleHostIncoming(msg) {
    if (!msg || typeof msg !== 'object' || msg.senderId === this.clientId) return;
    const sid = msg.senderId;

    if (msg.type === 'hello') {
      if (!this.players.has(sid)) {
        this.players.set(sid, { teamIdx: null, playerName: '' });
      }
      this._publish(this._topicToClients(this.roomCode), {
        type: 'welcome',
        targetId: sid,
        roomCode: this.roomCode,
        teams: this.getHostTeams(),
      });
      this._notifyPlayersChanged();
    } else if (msg.type === 'join') {
      this.players.set(sid, { teamIdx: msg.teamIdx, playerName: msg.playerName || '' });
      this._notifyPlayersChanged();
      this._publish(this._topicToClients(this.roomCode), {
        type: 'joined',
        targetId: sid,
        teamIdx: msg.teamIdx,
        teams: this.getHostTeams(),
      });
    } else if (msg.type === 'stop') {
      const entry = this.players.get(sid) || { teamIdx: msg.teamIdx, playerName: msg.playerName || '' };
      if (this.onRemoteStop) {
        this.onRemoteStop(entry.teamIdx, entry.playerName);
      }
    } else if (msg.type === 'leave') {
      this.players.delete(sid);
      this._notifyPlayersChanged();
    }
  }

  broadcastTeams() {
    if (this.mode !== 'host' || !this.roomCode) return;
    this._publish(this._topicToClients(this.roomCode), {
      type: 'teams',
      teams: this.getHostTeams(),
    });
  }

  broadcastStatus(statusPayload) {
    if (this.mode !== 'host' || !this.roomCode) return;
    this._publish(this._topicToClients(this.roomCode), {
      type: 'status',
      ...statusPayload,
    });
  }

  getConnectedPlayers() {
    const list = [];
    this.players.forEach((entry) => {
      if (entry.teamIdx !== null) {
        list.push({ teamIdx: entry.teamIdx, playerName: entry.playerName });
      }
    });
    return list;
  }

  _notifyPlayersChanged() {
    if (this.onPlayersChanged) {
      this.onPlayersChanged(this.getConnectedPlayers(), this.players.size);
    }
  }

  /* ================= CLIENT (PHONE CONTROLLER) ================= */
  connectAsClient(code, handlers = {}, preferredBrokerIdx = 0) {
    this.destroy();
    this.mode = 'client';
    this.roomCode = String(code).trim();
    this.clientHandlers = handlers;
    this.clientConnectedToHost = false;

    const toHost = this._topicToHost(this.roomCode);
    const toClients = this._topicToClients(this.roomCode);

    const handleIncoming = (msg) => {
      if (!msg || typeof msg !== 'object' || msg.senderId === this.clientId) return;
      if (msg.targetId && msg.targetId !== this.clientId) return;

      if (msg.type === 'welcome' || msg.type === 'teams') {
        if (!this.clientConnectedToHost) {
          this.clientConnectedToHost = true;
          if (handlers.onConnected) handlers.onConnected(this.roomCode);
        }
        this.clientTeams = msg.teams || [];
        if (handlers.onTeams) handlers.onTeams(this.clientTeams);
      } else if (msg.type === 'joined') {
        if (handlers.onJoined) handlers.onJoined(msg.teamIdx);
      } else if (msg.type === 'status') {
        if (handlers.onStatus) handlers.onStatus(msg);
      }
    };

    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`meloman_room_${this.roomCode}`);
      this.bc.onmessage = (ev) => {
        if (ev.data?.topic === toClients) {
          handleIncoming(ev.data.payload);
        }
      };
    }

    this._connectMqttWithFallback(
      preferredBrokerIdx,
      (client) => {
        client.subscribe(toClients, () => {
          // Ping host to get teams list
          this._publish(toHost, { type: 'hello' });

          // Retry hello once if needed
          const retry = setTimeout(() => {
            if (!this.clientConnectedToHost) {
              this._publish(toHost, { type: 'hello' });
            }
          }, 1800);

          const timeout = setTimeout(() => {
            clearTimeout(retry);
            if (!this.clientConnectedToHost && handlers.onError) {
              handlers.onError(`Комната ${this.roomCode} не отвечает. Убедитесь, что лобби открыто на главном экране!`);
            }
          }, 7000);

          client.on('message', (topic, message) => {
            if (topic !== toClients) return;
            try {
              const parsed = JSON.parse(message.toString());
              if (parsed.type === 'welcome') {
                clearTimeout(retry);
                clearTimeout(timeout);
              }
              handleIncoming(parsed);
            } catch (_) {}
          });
        });
      },
      (errMsg) => {
        if (handlers.onError) handlers.onError(errMsg);
      }
    );
  }

  joinTeam(teamIdx, playerName) {
    this.clientTeamIdx = teamIdx;
    this.clientPlayerName = playerName || '';
    if (this.roomCode) {
      this._publish(this._topicToHost(this.roomCode), {
        type: 'join',
        teamIdx,
        playerName: this.clientPlayerName,
      });
    }
  }

  sendStop() {
    if (!this.roomCode) return false;
    this._publish(this._topicToHost(this.roomCode), {
      type: 'stop',
      teamIdx: this.clientTeamIdx,
      playerName: this.clientPlayerName,
    });
    if (navigator.vibrate) {
      try { navigator.vibrate(90); } catch (_) {}
    }
    return true;
  }

  destroy() {
    if (this.mode === 'client' && this.roomCode) {
      try {
        this._publish(this._topicToHost(this.roomCode), { type: 'leave' });
      } catch (_) {}
    }
    this.players.clear();
    if (this.mqttClient) {
      try { this.mqttClient.end(true); } catch (_) {}
      this.mqttClient = null;
    }
    if (this.bc) {
      try { this.bc.close(); } catch (_) {}
      this.bc = null;
    }
    this.mode = 'none';
    this.clientConnectedToHost = false;
  }
}

window.lobbyManager = new MelomanLobby();
