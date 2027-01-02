/* =========================================================
   Новогодний Меломан — Лобби ТВ + Телефоны (MQTT over WSS)
   Поддержка:
   - Выбор пары + слот Игрок 1 (Синий) / Игрок 2 (Красный)
   - Задавание имени игрока и названия пары с телефона
   - Кнопка «ГОТОВ» для всех игроков перед стартом игры
   - Переключение кнопки пульта: «Я ЗНАЮ!» (разминка) / «СТОП!» (туры)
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
    let savedClientId = '';
    try { savedClientId = sessionStorage.getItem('meloman_client_id') || ''; } catch (_) {}
    if (!savedClientId) {
      savedClientId = `mlm_${Math.random().toString(36).slice(2, 10)}`;
      try { sessionStorage.setItem('meloman_client_id', savedClientId); } catch (_) {}
    }
    this.clientId = savedClientId;
    this.mqttClient = null;
    this.bc = null;

    // Host state
    this.players = new Map(); // senderId -> { teamIdx, slot, playerName, teamName, isReady, micOk }
    this.currentPhase = 'lobby'; // 'lobby' | 'warmup' | 'sing' | 'finale'
    this.currentButtonMode = 'know'; // 'know' | 'stop'
    this.currentStatusText = 'Ожидаем готовности всех игроков...';
    this.currentSingMeta = { activeTeamIdx: null, activeSlot: 0, lang: 'ru-RU', isSinging: false, screenId: 'screen-setup', pickSongs: null, serverStt: false, targetWords: [], matchedIndices: [], autoPts: 0, hostControllerId: null, hostControllerName: '', pairCount: 4, langMode: 'ru', devMode: false, round3CanSelfStart: false, round3Attempt: 0 };

    this.getHostTeams = () => [];
    this.onRemoteAction = null;
    this.onRemoteSpeech = null;
    this.onRemoteAudioChunk = null;
    this.onRemoteAddSong = null;
    this.onRemoteHostCmd = null;
    this.onRemoteReaction = null;
    this.onPlayersChanged = null;
    this.onRemoteTeamRename = null;

    // Client (Phone) state
    this.clientTeamIdx = null;
    this.clientSlot = 1; // 1 = Blue, 2 = Red
    this.clientPlayerName = '';
    this.clientTeamName = '';
    this.clientIsReady = false;
    this.clientIsHostMode = false;
    this.clientTeams = [];
    this.clientHandlers = null;
    this.clientConnectedToHost = false;
    this._bindVisibilityReconnect();
  }

  _bindVisibilityReconnect() {
    if (typeof document === 'undefined') return;
    const tryReconnect = () => {
      if (this.mode === 'client' && this.roomCode && (!this.mqttClient || !this.mqttClient.connected)) {
        this._reconnectClientSilently();
      } else if (this.mode === 'host' && this.roomCode && this.mqttClient && !this.mqttClient.connected) {
        try { this.mqttClient.reconnect(); } catch (_) {}
      }
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') tryReconnect();
    });
    window.addEventListener('online', tryReconnect);
  }

  _reconnectClientSilently() {
    if (!this.roomCode || !this.clientHandlers) return;
    const savedTeam = this.clientTeamIdx;
    const savedSlot = this.clientSlot;
    const savedName = this.clientPlayerName;
    const savedTeamName = this.clientTeamName;
    const savedReady = this.clientIsReady;

    this._connectMqttWithFallback(
      this.brokerIdx,
      (client) => {
        const toClients = this._topicToClients(this.roomCode);
        const toHost = this._topicToHost(this.roomCode);
        client.subscribe(toClients, () => {
          this._publish(toHost, { type: 'hello' });
          if (savedTeam !== null) {
            setTimeout(() => {
              this.joinTeam(savedTeam, savedSlot, savedName, savedTeamName);
              if (savedReady) this.setReady(true);
            }, 350);
          }
          client.on('message', (topic, message) => {
            if (topic !== toClients) return;
            try {
              const parsed = JSON.parse(message.toString());
              this._dispatchClientMessage(parsed);
            } catch (_) {}
          });
        });
      },
      () => {}
    );
  }

  generateCode() {
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  _topicToHost(code) {
    return `meloman-ny-v3/r/${code}/to-host`;
  }

  _topicToClients(code) {
    return `meloman-ny-v3/r/${code}/to-clients`;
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
        reconnectPeriod: 0,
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
        // Enable automatic reconnect once connected to a working broker
        if (client.options) client.options.reconnectPeriod = 2500;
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
    const wrapped = { ...payload, senderId: this.clientId };
    const str = JSON.stringify(wrapped);
    if (this.mqttClient && this.mqttClient.connected) {
      this.mqttClient.publish(topic, str, { qos: 0 });
    }
    if (this.bc) {
      try {
        this.bc.postMessage({ topic, payload: wrapped });
      } catch (_) {}
    }
  }

  /* ================= HOST (TV SCREEN) ================= */
  startHost(onReady, onError, forceNewCode = false) {
    this.destroy();
    this.mode = 'host';
    let code = '';
    if (!forceNewCode) {
      try {
        const saved = localStorage.getItem('meloman_tv_room_code_v1') || '';
        if (/^\d{4}$/.test(saved)) code = saved;
      } catch (_) {}
    }
    if (!code) code = this.generateCode();
    this.roomCode = code;
    try { localStorage.setItem('meloman_tv_room_code_v1', code); } catch (_) {}
    this.currentPhase = 'lobby';
    this.currentButtonMode = 'know';

    const toHost = this._topicToHost(this.roomCode);

    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`meloman_room_v3_${this.roomCode}`);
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
          // Ask any phones still sitting on this room code after a TV refresh to auto-rejoin immediately!
          setTimeout(() => {
            if (this.mode === 'host' && this.roomCode) {
              this._publish(this._topicToClients(this.roomCode), { type: 'reannounce' });
            }
          }, 350);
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
        this.players.set(sid, { teamIdx: null, slot: 1, playerName: '', teamName: '', isReady: false });
      }
      // Auto-assign the first connected phone as exclusive Host Remote if no active host exists yet!
      const curHolder = this.currentSingMeta.hostControllerId;
      if (!curHolder || !this.players.has(curHolder)) {
        this.currentSingMeta.hostControllerId = sid;
        this.currentSingMeta.hostControllerName = 'Ведущий';
      }
      this._publish(this._topicToClients(this.roomCode), {
        type: 'welcome',
        targetId: sid,
        roomCode: this.roomCode,
        teams: this.getHostTeams(),
        phase: this.currentPhase,
        buttonMode: this.currentButtonMode,
        text: this.currentStatusText,
        ...this.currentSingMeta,
      });
      this._notifyPlayersChanged();
    } else if (msg.type === 'join') {
      const slot = msg.slot === 2 ? 2 : 1;
      const pName = (msg.playerName || '').trim();
      const tName = (msg.teamName || '').trim();

      // If a real phone joins a slot held by a bot or local placeholder, yield the slot cleanly
      for (const [otherId, other] of this.players.entries()) {
        if ((other.isBot || other.isLocalHuman) && other.teamIdx === msg.teamIdx && other.slot === slot) {
          this.players.delete(otherId);
        }
      }

      this.players.set(sid, {
        teamIdx: msg.teamIdx,
        slot,
        playerName: pName,
        teamName: tName,
        isReady: false,
        micOk: false,
        isBot: false,
      });

      if (this.currentSingMeta.hostControllerId === sid && pName) {
        this.currentSingMeta.hostControllerName = pName;
      }

      if (this.onRemoteTeamRename) {
        this.onRemoteTeamRename(msg.teamIdx, slot, pName, tName);
      }

      this._notifyPlayersChanged();
      this.broadcastTeams();
      this._publish(this._topicToClients(this.roomCode), {
        type: 'joined',
        targetId: sid,
        teamIdx: msg.teamIdx,
        slot,
        phase: this.currentPhase,
        buttonMode: this.currentButtonMode,
        text: this.currentStatusText,
        ...this.currentSingMeta,
      });
    } else if (msg.type === 'ready') {
      const entry = this.players.get(sid);
      if (entry) {
        entry.isReady = Boolean(msg.isReady);
        this._notifyPlayersChanged();
      }
    } else if (msg.type === 'mic') {
      const entry = this.players.get(sid);
      if (entry) {
        entry.micOk = Boolean(msg.micOk);
        this._notifyPlayersChanged();
      }
    } else if (msg.type === 'speech') {
      const entry = this.players.get(sid) || {
        teamIdx: msg.teamIdx,
        slot: msg.slot || 1,
        playerName: msg.playerName || '',
      };
      if (this.onRemoteSpeech) {
        this.onRemoteSpeech(entry.teamIdx, entry.slot, entry.playerName, msg.text || '', Boolean(msg.isFinal));
      }
    } else if (msg.type === 'audio-chunk') {
      const entry = this.players.get(sid) || {
        teamIdx: msg.teamIdx,
        slot: msg.slot || 1,
        playerName: msg.playerName || '',
      };
      if (this.onRemoteAudioChunk && msg.b64) {
        this.onRemoteAudioChunk(entry.teamIdx, entry.slot, entry.playerName, msg.b64, msg.mime || 'audio/webm', msg.lang || 'ru-RU');
      }
    } else if (msg.type === 'add-song') {
      if (this.onRemoteAddSong && msg.song) {
        this.onRemoteAddSong(msg.song, msg.playerName || '');
      }
    } else if (msg.type === 'host-claim') {
      const wantClaim = Boolean(msg.claim);
      const curHolder = this.currentSingMeta.hostControllerId;
      const holderStillHere = curHolder && this.players.has(curHolder);
      if (wantClaim) {
        if (!holderStillHere || curHolder === sid) {
          const entry = this.players.get(sid);
          this.currentSingMeta.hostControllerId = sid;
          this.currentSingMeta.hostControllerName = entry?.playerName || msg.playerName || 'Ведущий';
        }
      } else if (curHolder === sid) {
        this.currentSingMeta.hostControllerId = null;
        this.currentSingMeta.hostControllerName = '';
      }
      this.broadcastStatus({
        hostControllerId: this.currentSingMeta.hostControllerId,
        hostControllerName: this.currentSingMeta.hostControllerName,
      });
    } else if (msg.type === 'host-cmd') {
      const curHolder = this.currentSingMeta.hostControllerId;
      const sender = this.players.get(sid);
      const isActivePickingPlayer =
        msg.cmd === 'pick-song' &&
        sender &&
        this.currentSingMeta.activeTeamIdx !== null &&
        sender.teamIdx === this.currentSingMeta.activeTeamIdx;
      const isActiveSelfStarter =
        msg.cmd === 'self-play' &&
        sender &&
        this.currentSingMeta.activeTeamIdx !== null &&
        sender.teamIdx === this.currentSingMeta.activeTeamIdx &&
        (this.currentSingMeta.activeSlot === 0 || sender.slot === this.currentSingMeta.activeSlot);
      if (curHolder && curHolder !== sid && !isActivePickingPlayer && !isActiveSelfStarter) return; // Ignore unauthorized 2nd host remote!
      if (this.onRemoteHostCmd && msg.cmd) {
        this.onRemoteHostCmd(msg.cmd, msg.payload || {});
      }
    } else if (msg.type === 'react') {
      const entry = this.players.get(sid) || {
        teamIdx: msg.teamIdx,
        slot: msg.slot || 1,
        playerName: msg.playerName || '',
      };
      if (this.onRemoteReaction && msg.text) {
        this.onRemoteReaction({
          text: String(msg.text).slice(0, 26),
          tone: String(msg.tone || 'pink'),
          playerName: entry.playerName || msg.playerName || '',
          teamIdx: entry.teamIdx,
          slot: entry.slot,
        });
      }
    } else if (msg.type === 'action') {
      const entry = this.players.get(sid) || {
        teamIdx: msg.teamIdx,
        slot: msg.slot || 1,
        playerName: msg.playerName || '',
      };
      if (this.onRemoteAction) {
        this.onRemoteAction(entry.teamIdx, entry.slot, entry.playerName, msg.actionType || this.currentButtonMode);
      }
    } else if (msg.type === 'leave') {
      this.players.delete(sid);
      if (this.currentSingMeta.hostControllerId === sid) {
        this.currentSingMeta.hostControllerId = null;
        this.currentSingMeta.hostControllerName = '';
        this.broadcastStatus({ hostControllerId: null, hostControllerName: '' });
      }
      this._notifyPlayersChanged();
    }
  }

  pruneTeamsBeyond(pairCount) {
    if (this.mode !== 'host') return;
    let changed = false;
    this.players.forEach((entry, pid) => {
      if (entry.teamIdx !== null && entry.teamIdx >= pairCount) {
        this.players.delete(pid);
        if (this.currentSingMeta.hostControllerId === pid) {
          this.currentSingMeta.hostControllerId = null;
          this.currentSingMeta.hostControllerName = '';
        }
        changed = true;
      }
    });
    if (changed) this._notifyPlayersChanged();
    this.broadcastTeams();
  }

  broadcastTeams() {
    if (this.mode !== 'host' || !this.roomCode) return;
    this._publish(this._topicToClients(this.roomCode), {
      type: 'teams',
      teams: this.getHostTeams(),
    });
  }

  broadcastStatus({ phase, buttonMode, text, activeTeamIdx, activeSlot, lang, isSinging, screenId, hostAnswer, pickSongs, serverStt, pendingRound, warmupMode, isTestMode, targetWords, matchedIndices, autoPts, hostControllerId, hostControllerName, pairCount, langMode, devMode, round3CanSelfStart, round3Attempt } = {}) {
    if (phase) this.currentPhase = phase;
    if (buttonMode) this.currentButtonMode = buttonMode;
    if (text) this.currentStatusText = text;
    if (activeTeamIdx !== undefined) this.currentSingMeta.activeTeamIdx = activeTeamIdx;
    if (activeSlot !== undefined) this.currentSingMeta.activeSlot = activeSlot;
    if (lang !== undefined) this.currentSingMeta.lang = lang;
    if (isSinging !== undefined) this.currentSingMeta.isSinging = isSinging;
    if (screenId !== undefined) this.currentSingMeta.screenId = screenId;
    if (hostAnswer !== undefined) this.currentSingMeta.hostAnswer = hostAnswer;
    if (pickSongs !== undefined) this.currentSingMeta.pickSongs = pickSongs;
    if (serverStt !== undefined) this.currentSingMeta.serverStt = Boolean(serverStt);
    if (pendingRound !== undefined) this.currentSingMeta.pendingRound = pendingRound;
    if (warmupMode !== undefined) this.currentSingMeta.warmupMode = warmupMode;
    if (isTestMode !== undefined) this.currentSingMeta.isTestMode = Boolean(isTestMode);
    if (targetWords !== undefined) this.currentSingMeta.targetWords = targetWords;
    if (matchedIndices !== undefined) this.currentSingMeta.matchedIndices = matchedIndices;
    if (autoPts !== undefined) this.currentSingMeta.autoPts = autoPts;
    if (hostControllerId !== undefined) this.currentSingMeta.hostControllerId = hostControllerId;
    if (hostControllerName !== undefined) this.currentSingMeta.hostControllerName = hostControllerName;
    if (pairCount !== undefined) this.currentSingMeta.pairCount = pairCount;
    if (langMode !== undefined) this.currentSingMeta.langMode = langMode;
    if (devMode !== undefined) this.currentSingMeta.devMode = Boolean(devMode);
    if (round3CanSelfStart !== undefined) this.currentSingMeta.round3CanSelfStart = Boolean(round3CanSelfStart);
    if (round3Attempt !== undefined) this.currentSingMeta.round3Attempt = Number(round3Attempt) || 0;

    if (this.mode !== 'host' || !this.roomCode) return;
    this._publish(this._topicToClients(this.roomCode), {
      type: 'status',
      phase: this.currentPhase,
      buttonMode: this.currentButtonMode,
      text: this.currentStatusText,
      ...this.currentSingMeta,
    });
  }

  getJoinedPlayers() {
    const list = [];
    this.players.forEach((entry) => {
      if (entry.teamIdx !== null) list.push({ ...entry });
    });
    return list;
  }

  areAllPlayersReady() {
    const joined = this.getJoinedPlayers();
    if (joined.length === 0) return false;
    return joined.every((p) => p.isReady);
  }

  _notifyPlayersChanged() {
    if (this.onPlayersChanged) {
      this.onPlayersChanged(this.getJoinedPlayers(), this.players.size);
    }
  }

  _dispatchClientMessage(msg) {
    const handlers = this.clientHandlers;
    if (!handlers || !msg || typeof msg !== 'object' || msg.senderId === this.clientId) return;
    if (msg.targetId && msg.targetId !== this.clientId) return;

    if (msg.type === 'welcome' || msg.type === 'teams') {
      if (!this.clientConnectedToHost) {
        this.clientConnectedToHost = true;
        if (handlers.onConnected) handlers.onConnected(this.roomCode, msg);
      }
      this.clientTeams = msg.teams || [];
      if (handlers.onTeams) handlers.onTeams(this.clientTeams);
    } else if (msg.type === 'joined') {
      if (handlers.onJoined) handlers.onJoined(msg);
    } else if (msg.type === 'status') {
      if (handlers.onStatus) handlers.onStatus(msg);
    } else if (msg.type === 'reannounce') {
      // TV refreshed with the same room code -> silently re-register this phone & host role!
      if (this.mode === 'client' && this.roomCode) {
        this._publish(this._topicToHost(this.roomCode), { type: 'hello' });
        if (this.clientTeamIdx !== null) {
          setTimeout(() => {
            this.joinTeam(this.clientTeamIdx, this.clientSlot, this.clientPlayerName, this.clientTeamName);
            if (this.clientIsReady) this.setReady(true);
            if (this.clientIsHostMode) this.claimHostRemote(true);
          }, 220);
        } else if (this.clientIsHostMode) {
          setTimeout(() => this.claimHostRemote(true), 220);
        }
      }
    }
  }

  /* ================= CLIENT (PHONE CONTROLLER) ================= */
  connectAsClient(code, handlers = {}, preferredBrokerIdx = 0) {
    this.destroy();
    this.mode = 'client';
    this.roomCode = String(code).trim();
    this.clientHandlers = handlers;
    this.clientConnectedToHost = false;
    this.clientIsReady = false;

    const toHost = this._topicToHost(this.roomCode);
    const toClients = this._topicToClients(this.roomCode);

    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`meloman_room_v3_${this.roomCode}`);
      this.bc.onmessage = (ev) => {
        if (ev.data?.topic === toClients) {
          this._dispatchClientMessage(ev.data.payload);
        }
      };
    }

    this._connectMqttWithFallback(
      preferredBrokerIdx,
      (client) => {
        client.subscribe(toClients, () => {
          this._publish(toHost, { type: 'hello' });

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
              this._dispatchClientMessage(parsed);
            } catch (_) {}
          });
        });
      },
      (errMsg) => {
        if (handlers.onError) handlers.onError(errMsg);
      }
    );
  }

  joinTeam(teamIdx, slot, playerName, teamName) {
    this.clientTeamIdx = teamIdx;
    this.clientSlot = slot === 2 ? 2 : 1;
    this.clientPlayerName = playerName || '';
    this.clientTeamName = teamName || '';
    this.clientIsReady = false;
    if (this.roomCode) {
      this._publish(this._topicToHost(this.roomCode), {
        type: 'join',
        teamIdx,
        slot: this.clientSlot,
        playerName: this.clientPlayerName,
        teamName: this.clientTeamName,
      });
    }
  }

  claimHostRemote(claim) {
    if (this.mode !== 'client' || !this.roomCode) return false;
    return this._publish(this._topicToHost(this.roomCode), {
      type: 'host-claim',
      claim: Boolean(claim),
      playerName: this.clientPlayerName || '',
    });
  }

  sendReaction(text, tone = 'pink') {
    if (!this.roomCode || !text) return false;
    const now = Date.now();
    if (this._lastReactSentTs && now - this._lastReactSentTs < 220) return false;
    this._lastReactSentTs = now;
    this._publish(this._topicToHost(this.roomCode), {
      type: 'react',
      text: String(text).slice(0, 26),
      tone: String(tone || 'pink'),
      teamIdx: this.clientTeamIdx,
      slot: this.clientSlot,
      playerName: this.clientPlayerName || '',
    });
    if (navigator.vibrate) {
      try { navigator.vibrate(25); } catch (_) {}
    }
    return true;
  }

  sendHostCommand(cmd, payload = {}) {
    if (!this.roomCode || !cmd) return false;
    this._publish(this._topicToHost(this.roomCode), {
      type: 'host-cmd',
      cmd,
      payload,
    });
    if (navigator.vibrate) {
      try { navigator.vibrate(40); } catch (_) {}
    }
    return true;
  }

  setReady(isReady) {
    this.clientIsReady = Boolean(isReady);
    if (this.roomCode) {
      this._publish(this._topicToHost(this.roomCode), {
        type: 'ready',
        isReady: this.clientIsReady,
      });
    }
  }

  sendMicStatus(micOk) {
    if (this.roomCode) {
      this._publish(this._topicToHost(this.roomCode), {
        type: 'mic',
        micOk: Boolean(micOk),
      });
    }
  }

  sendSpeech(text, isFinal) {
    if (!this.roomCode || !text) return;
    this._publish(this._topicToHost(this.roomCode), {
      type: 'speech',
      teamIdx: this.clientTeamIdx,
      slot: this.clientSlot,
      playerName: this.clientPlayerName,
      text,
      isFinal: Boolean(isFinal),
    });
  }

  sendAudioChunk(b64, mime = 'audio/webm', lang = 'ru-RU') {
    if (!this.roomCode || !b64) return;
    this._publish(this._topicToHost(this.roomCode), {
      type: 'audio-chunk',
      teamIdx: this.clientTeamIdx,
      slot: this.clientSlot,
      playerName: this.clientPlayerName,
      b64,
      mime,
      lang,
    });
  }

  sendProposedSong(song) {
    if (!this.roomCode || !song) return false;
    this._publish(this._topicToHost(this.roomCode), {
      type: 'add-song',
      playerName: this.clientPlayerName,
      song,
    });
    return true;
  }

  sendAction(actionType) {
    if (!this.roomCode) return false;
    this._publish(this._topicToHost(this.roomCode), {
      type: 'action',
      actionType,
      teamIdx: this.clientTeamIdx,
      slot: this.clientSlot,
      playerName: this.clientPlayerName,
    });
    if (navigator.vibrate) {
      try { navigator.vibrate(90); } catch (_) {}
    }
    return true;
  }

  /* ================= BOT / SOLO TEST LOBBY ================= */
  addBotPlayers(pairCount = 2, humanName = 'Вы') {
    const botNames = [
      '🤖 Бот Алиса',
      '🤖 Бот Макс',
      '🤖 Бот Соня',
      '🤖 Бот Артём',
      '🤖 Бот Кира',
      '🤖 Бот Даня',
      '🤖 Бот Мила',
      '🤖 Бот Лев',
    ];
    // Remove previous bots / local placeholders first
    for (const [sid, p] of this.players.entries()) {
      if (p.isBot || p.isLocalHuman) this.players.delete(sid);
    }

    const slotOccupiedByReal = (t, s) => {
      for (const p of this.players.values()) {
        if (!p.isBot && !p.isLocalHuman && p.teamIdx === t && p.slot === s) return true;
      }
      return false;
    };

    let botIdx = 0;
    for (let t = 0; t < pairCount; t++) {
      for (const s of [1, 2]) {
        if (slotOccupiedByReal(t, s)) continue;
        if (t === 0 && s === 1) {
          this.players.set('local_you', {
            teamIdx: 0,
            slot: 1,
            playerName: humanName || 'Вы',
            teamName: '',
            isReady: true,
            micOk: true,
            isBot: false,
            isLocalHuman: true,
          });
        } else {
          const name = botNames[botIdx % botNames.length];
          botIdx++;
          this.players.set(`bot_t${t}_s${s}`, {
            teamIdx: t,
            slot: s,
            playerName: name,
            teamName: '',
            isReady: true,
            micOk: true,
            isBot: true,
          });
          if (this.onRemoteTeamRename) {
            this.onRemoteTeamRename(t, s, name, '');
          }
        }
      }
    }
    this._notifyPlayersChanged();
  }

  removeBotPlayers() {
    let changed = false;
    for (const [sid, p] of this.players.entries()) {
      if (p.isBot || p.isLocalHuman) {
        this.players.delete(sid);
        changed = true;
      }
    }
    if (changed) this._notifyPlayersChanged();
  }

  hasBots() {
    for (const p of this.players.values()) {
      if (p.isBot) return true;
    }
    return false;
  }

  isBotTeam(teamIdx) {
    let hasBot = false;
    let hasReal = false;
    for (const p of this.players.values()) {
      if (p.teamIdx !== teamIdx) continue;
      if (p.isBot) hasBot = true;
      else hasReal = true;
    }
    return hasBot && !hasReal;
  }

  getBotPlayer(teamIdx, slot = 1) {
    for (const p of this.players.values()) {
      if (p.isBot && p.teamIdx === teamIdx && (slot === 0 || p.slot === slot)) {
        return p;
      }
    }
    for (const p of this.players.values()) {
      if (p.isBot && p.teamIdx === teamIdx) return p;
    }
    return null;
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
    this.clientIsReady = false;
  }
}

window.lobbyManager = new MelomanLobby();
