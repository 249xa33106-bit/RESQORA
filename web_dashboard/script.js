(function () {
  "use strict";

  const POLL_INTERVAL_MS = 600;
  const HOLD_REPEAT_MS = 250;

  const state = {
    connected: false,
    arduinoConnected: false,
    activeCommand: null,
    holdTimer: null,
    speedPct: 60,
    maxSpeedPct: 100,
    obstacleThreshCm: 25,
    lastPirTime: null,
    tempHistory: [],
    alerts: [],
    logs: [],
    lastTelemetry: null,
    lastPollLatency: null
  };

  const pageTitles = {
    overview: "Mission Overview",
    control: "Rover Control",
    sensors: "Live Sensors",
    alerts: "Alerts & Events",
    logs: "Activity Logs",
    settings: "System Settings"
  };

  // DOM Helpers
  const $ = (id) => document.getElementById(id);

  function formatTime(date) {
    return date.toLocaleTimeString([], { hour12: false });
  }

  function formatUptime(sec) {
    if (typeof sec !== "number" || sec < 0) return "--:--:--";
    const h = String(Math.floor(sec / 3600)).padStart(2, "0");
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  }

  function addLog(category, message) {
    const entry = {
      time: formatTime(new Date()),
      category,
      message
    };
    state.logs.unshift(entry);
    if (state.logs.length > 100) state.logs.pop();
    renderLogs();
  }

  function addAlert(severity, description) {
    // Avoid duplicate consecutive active alerts with same description
    const exists = state.alerts.find((a) => !a.acknowledged && a.description === description);
    if (exists) return;

    state.alerts.unshift({
      id: Date.now() + Math.random(),
      severity,
      time: formatTime(new Date()),
      description,
      acknowledged: false
    });
    if (state.alerts.length > 50) state.alerts.pop();
    renderAlerts();
  }

  // Navigation
  function switchPage(pageId) {
    stopHoldDrive();
    document.querySelectorAll(".page").forEach((p) => p.classList.remove("active"));
    document.querySelectorAll(".nav-item").forEach((n) => n.classList.remove("active"));

    const targetPage = $(`page-${pageId}`);
    if (targetPage) targetPage.classList.add("active");

    const navBtn = document.querySelector(`.nav-item[data-page="${pageId}"]`);
    if (navBtn) navBtn.classList.add("active");

    $("pageTitle").textContent = pageTitles[pageId] || "RESQORA";
    closeSidebar();
  }

  function closeSidebar() {
    $("sidebar").classList.remove("open");
    $("sidebarBackdrop").classList.remove("open");
  }

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchPage(btn.dataset.page));
  });

  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => switchPage(btn.dataset.nav));
  });

  $("menuToggle").addEventListener("click", () => {
    $("sidebar").classList.add("open");
    $("sidebarBackdrop").classList.add("open");
  });
  $("sidebarClose").addEventListener("click", closeSidebar);
  $("sidebarBackdrop").addEventListener("click", closeSidebar);

  // API Communication
  async function fetchStatus() {
    const start = performance.now();
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      state.lastPollLatency = Math.round(performance.now() - start);
      handleTelemetry(data);
    } catch (err) {
      handleDisconnect();
    }
  }

  function handleDisconnect() {
    if (state.connected) {
      addLog("COMM", "Lost connection to NodeMCU server.");
      addAlert("CRITICAL", "Wi-Fi communication lost with rover.");
    }
    state.connected = false;
    state.arduinoConnected = false;
    stopHoldDrive(false);
    renderDisconnectedState();
  }

  function handleTelemetry(data) {
    if (!state.connected) {
      addLog("COMM", "Connected to RESQORA NodeMCU.");
    }
    state.connected = true;
    state.arduinoConnected = Boolean(data.arduino_connected !== false);
    state.lastTelemetry = data;

    $("connBanner").hidden = state.arduinoConnected;
    if (!state.arduinoConnected) {
      $("connBannerText").textContent = "Arduino controller disconnected. Telemetry unavailable. Motors defaulted to STOP.";
      addAlert("CRITICAL", "Arduino controller disconnected.");
    }

    // Header status
    $("wifiStatusPill").className = "status-pill ok";
    $("hdrWifi").textContent = "CONNECTED";

    $("arduinoStatusPill").className = state.arduinoConnected ? "status-pill ok" : "status-pill err";
    $("hdrArduino").textContent = state.arduinoConnected ? "ONLINE" : "OFFLINE";

    const motorState = data.motor_status || "STOP";
    $("hdrRoverState").textContent = motorState;
    $("roverStatusPill").className = motorState === "E-STOP" ? "status-pill err" : "status-pill ok";
    $("hdrUptime").textContent = formatUptime(data.uptime_s);
    $("diagLatency").textContent = `${state.lastPollLatency} ms`;

    if (!state.arduinoConnected) {
      renderNoSensorData();
      return;
    }

    // Overview & Sensors
    const dist = typeof data.distance_cm === "number" ? data.distance_cm : null;
    const temp = typeof data.temperature_c === "number" ? data.temperature_c : null;
    const mq2 = typeof data.mq2_raw === "number" ? data.mq2_raw : null;
    const mq7 = typeof data.mq7_raw === "number" ? data.mq7_raw : null;
    const motion = Boolean(data.motion);

    $("ovOnlineBadge").textContent = "ONLINE";
    $("ovOnlineBadge").className = "badge ok";
    $("ovDirection").textContent = motorState;
    $("ovMotorStatus").textContent = motorState;

    // Distance
    if (dist !== null && dist >= 0) {
      $("ovDistance").textContent = `${dist} cm`;
      $("senDistVal").textContent = `${dist} cm`;
      $("ctrlObstacle").textContent = `${dist} cm`;
      const obs = dist <= state.obstacleThreshCm;
      $("ovDistBadge").textContent = obs ? "OBSTACLE" : "CLEAR";
      $("ovDistBadge").className = obs ? "badge err" : "badge ok";
      $("senDistBadge").textContent = obs ? "OBSTACLE" : "CLEAR";
      $("senDistBadge").className = obs ? "badge err" : "badge ok";
      $("senDistStatus").textContent = obs ? "Forward drive blocked" : "Path clear";
      const pct = Math.min(100, Math.round((dist / 200) * 100));
      $("senDistBar").style.width = `${pct}%`;
      $("senDistBar").style.backgroundColor = obs ? "var(--status-red)" : "var(--status-green)";
      if (obs) addAlert("WARNING", `Obstacle detected at ${dist} cm.`);
    } else {
      $("ovDistance").textContent = "INVALID";
      $("senDistVal").textContent = "INVALID";
      $("senDistBadge").textContent = "FAULT";
      $("senDistBadge").className = "badge warn";
    }

    // Temperature
    if (temp !== null) {
      $("ovTemp").textContent = `${temp.toFixed(1)} °C`;
      $("senTempVal").textContent = `${temp.toFixed(1)} °C`;
      const highTemp = temp >= 50;
      $("ovTempBadge").textContent = highTemp ? "HIGH" : "NORMAL";
      $("ovTempBadge").className = highTemp ? "badge warn" : "badge ok";
      $("senTempBadge").textContent = highTemp ? "HIGH" : "NORMAL";
      $("senTempBadge").className = highTemp ? "badge warn" : "badge ok";
      $("senTempStatus").textContent = highTemp ? "Elevated ambient temp" : "Nominal";
      state.tempHistory.unshift(temp.toFixed(1));
      if (state.tempHistory.length > 6) state.tempHistory.pop();
      $("senTempHistVals").textContent = state.tempHistory.join(" → ") + " °C";
    }

    // MQ-2
    if (mq2 !== null) {
      $("ovMq2").textContent = mq2;
      $("senMq2Val").textContent = mq2;
      const warn2 = mq2 >= 450;
      $("ovMq2Badge").textContent = warn2 ? "ELEVATED" : "NORMAL";
      $("ovMq2Badge").className = warn2 ? "badge warn" : "badge ok";
      $("senMq2Badge").textContent = warn2 ? "ELEVATED" : "NORMAL";
      $("senMq2Badge").className = warn2 ? "badge warn" : "badge ok";
      $("senMq2Bar").style.width = `${Math.min(100, Math.round((mq2 / 1023) * 100))}%`;
      $("senMq2Bar").style.backgroundColor = warn2 ? "var(--status-amber)" : "var(--status-green)";
      if (warn2) addAlert("WARNING", `MQ-2 gas sensor response elevated (${mq2}).`);
    }

    // MQ-7
    if (mq7 !== null) {
      $("ovMq7").textContent = mq7;
      $("senMq7Val").textContent = mq7;
      const warn7 = mq7 >= 450;
      $("ovMq7Badge").textContent = warn7 ? "ELEVATED" : "NORMAL";
      $("ovMq7Badge").className = warn7 ? "badge warn" : "badge ok";
      $("senMq7Badge").textContent = warn7 ? "ELEVATED" : "NORMAL";
      $("senMq7Badge").className = warn7 ? "badge warn" : "badge ok";
      $("senMq7Bar").style.width = `${Math.min(100, Math.round((mq7 / 1023) * 100))}%`;
      $("senMq7Bar").style.backgroundColor = warn7 ? "var(--status-amber)" : "var(--status-green)";
      if (warn7) addAlert("WARNING", `MQ-7 CO sensor response elevated (${mq7}).`);
    }

    // Warmup
    const warmupText = data.sensor_warmup ? "Complete" : "Warming up";
    $("senMq2Warmup").textContent = `Warm-up: ${warmupText}`;
    $("senMq7Warmup").textContent = `Warm-up: ${warmupText}`;
    $("setWarmupStatus").textContent = warmupText;

    // PIR Motion
    $("ovMotion").textContent = motion ? "DETECTED" : "NONE";
    $("ovMotionBadge").textContent = motion ? "MOTION" : "CLEAR";
    $("ovMotionBadge").className = motion ? "badge warn" : "badge ok";
    $("senPirVal").textContent = motion ? "Motion Detected" : "No Motion";
    $("senPirBadge").textContent = motion ? "ACTIVE" : "IDLE";
    $("senPirBadge").className = motion ? "badge warn" : "badge ok";
    if (motion) {
      state.lastPirTime = formatTime(new Date());
      $("senPirLast").textContent = state.lastPirTime;
      addAlert("INFORMATION", "PIR motion detected in rover perimeter.");
    }

    // Control confirmation
    $("ctrlMotorState").textContent = motorState;
    $("ctrlConfirmBadge").textContent = motorState === "STOP" ? "IDLE" : "CONFIRMED";
    $("ctrlConfirmBadge").className = motorState === "STOP" ? "badge" : "badge ok";
  }

  function renderDisconnectedState() {
    $("connBanner").hidden = false;
    $("connBannerText").textContent = "Cannot reach RESQORA (192.168.10.1). Check Wi-Fi connection.";
    $("wifiStatusPill").className = "status-pill err";
    $("hdrWifi").textContent = "OFFLINE";
    $("arduinoStatusPill").className = "status-pill err";
    $("hdrArduino").textContent = "OFFLINE";
    $("hdrRoverState").textContent = "STOP";
    $("ovOnlineBadge").textContent = "OFFLINE";
    $("ovOnlineBadge").className = "badge err";
    renderNoSensorData();
  }

  function renderNoSensorData() {
    ["ovDirection", "ovMotorStatus", "ovMotion", "ctrlMotorState"].forEach((id) => ($(id).textContent = "--"));
    $("ovDistance").textContent = "-- cm";
    $("senDistVal").textContent = "-- cm";
    $("ctrlObstacle").textContent = "-- cm";
    $("ovTemp").textContent = "-- °C";
    $("senTempVal").textContent = "-- °C";
    $("ovMq2").textContent = "--";
    $("senMq2Val").textContent = "--";
    $("ovMq7").textContent = "--";
    $("senMq7Val").textContent = "--";
  }

  // Drive Controls (Press-and-Hold)
  function getPwmFromSlider() {
    const clampedPct = Math.min(state.speedPct, state.maxSpeedPct);
    return Math.round((clampedPct / 100) * 255);
  }

  async function sendDriveCommand(cmd) {
    try {
      await fetch("/api/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: cmd, speed: getPwmFromSlider() })
      });
    } catch (_) {
      // Handled by poll
    }
  }

  async function sendStopCommand(isEstop = false) {
    try {
      await fetch("/api/stop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emergency: isEstop })
      });
    } catch (_) {}
  }

  function startHoldDrive(cmd, btn) {
    if (state.activeCommand === cmd) return;
    stopHoldDrive(false);
    state.activeCommand = cmd;
    if (btn) btn.classList.add("active");
    sendDriveCommand(cmd);
    addLog("DRIVE", `Command sent: ${cmd} (${state.speedPct}%)`);
    state.holdTimer = setInterval(() => sendDriveCommand(cmd), HOLD_REPEAT_MS);
  }

  function stopHoldDrive(sendStop = true) {
    if (state.holdTimer) {
      clearInterval(state.holdTimer);
      state.holdTimer = null;
    }
    document.querySelectorAll(".dpad-btn.active").forEach((b) => b.classList.remove("active"));
    if (state.activeCommand !== null) {
      state.activeCommand = null;
      if (sendStop) sendStopCommand(false);
    }
  }

  document.querySelectorAll(".dpad-btn").forEach((btn) => {
    const cmd = btn.dataset.cmd;
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      startHoldDrive(cmd, btn);
    });
    btn.addEventListener("pointerup", () => stopHoldDrive(true));
    btn.addEventListener("pointercancel", () => stopHoldDrive(true));
    btn.addEventListener("pointerleave", () => {
      if (state.activeCommand === cmd) stopHoldDrive(true);
    });
  });

  $("btnEstop").addEventListener("click", () => {
    stopHoldDrive(false);
    sendStopCommand(true);
    addLog("SAFETY", "EMERGENCY STOP activated by operator.");
    addAlert("CRITICAL", "Rover emergency stop activated.");
  });

  window.addEventListener("blur", () => stopHoldDrive(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") stopHoldDrive(true);
  });

  // Speed Slider
  $("speedSlider").addEventListener("input", (e) => {
    state.speedPct = Number(e.target.value);
    $("speedPctLabel").textContent = `${state.speedPct}%`;
    $("pwmValueLabel").textContent = getPwmFromSlider();
  });

  // Alerts & Logs Rendering
  function renderAlerts() {
    const activeCount = state.alerts.filter((a) => !a.acknowledged).length;
    const badge = $("alertBadge");
    badge.textContent = activeCount;
    badge.hidden = activeCount === 0;

    // Overview active alerts
    const ovList = $("ovAlertsList");
    const active = state.alerts.filter((a) => !a.acknowledged).slice(0, 4);
    ovList.innerHTML = active.length
      ? active.map((a) => `<div class="list-item"><span><strong>${a.severity}</strong>: ${a.description}</span><span class="tabular">${a.time}</span></div>`).join("")
      : `<div class="empty-state">No active alerts.</div>`;

    // Table
    const tbody = $("alertsTableBody");
    if (!state.alerts.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-cell">No alerts recorded.</td></tr>`;
      return;
    }
    tbody.innerHTML = state.alerts.map((a) => {
      const cls = a.severity === "CRITICAL" ? "err" : a.severity === "WARNING" ? "warn" : "ok";
      return `<tr>
        <td><span class="badge ${cls}">${a.severity}</span></td>
        <td class="tabular">${a.time}</td>
        <td>${a.description}</td>
        <td>${a.acknowledged ? "Acknowledged" : "Active"}</td>
        <td>${a.acknowledged ? "-" : `<button class="btn-link" onclick="window.ackAlert(${a.id})">Acknowledge</button>`}</td>
      </tr>`;
    }).join("");
  }

  window.ackAlert = function (id) {
    const item = state.alerts.find((a) => a.id === id);
    if (item) {
      item.acknowledged = true;
      renderAlerts();
    }
  };

  $("btnAckAll").addEventListener("click", () => {
    state.alerts.forEach((a) => (a.acknowledged = true));
    renderAlerts();
  });

  function renderLogs() {
    const ovAct = $("ovActivityList");
    const recent = state.logs.slice(0, 5);
    ovAct.innerHTML = recent.length
      ? recent.map((l) => `<div class="list-item"><span><strong>[${l.category}]</strong> ${l.message}</span><span class="tabular">${l.time}</span></div>`).join("")
      : `<div class="empty-state">Waiting for system events...</div>`;

    const tbody = $("logsTableBody");
    tbody.innerHTML = state.logs.length
      ? state.logs.map((l) => `<tr><td class="tabular">${l.time}</td><td>${l.category}</td><td>${l.message}</td></tr>`).join("")
      : `<tr><td colspan="3" class="empty-cell">No activity recorded.</td></tr>`;
  }

  $("btnClearLogs").addEventListener("click", () => {
    state.logs = [];
    renderLogs();
  });

  // Settings
  $("settingsForm").addEventListener("submit", (e) => {
    e.preventDefault();
    state.obstacleThreshCm = Number($("setObstacleThresh").value) || 25;
    state.maxSpeedPct = Number($("setMaxSpeed").value) || 100;
    $("senDistThresh").textContent = `${state.obstacleThreshCm} cm`;
    $("maxSpeedLabel").textContent = `${state.maxSpeedPct}%`;
    $("pwmValueLabel").textContent = getPwmFromSlider();
    addLog("CONFIG", `Updated obstacle threshold to ${state.obstacleThreshCm} cm, max speed to ${state.maxSpeedPct}%.`);
  });

  $("btnRestartSystem").addEventListener("click", () => {
    sendStopCommand(true);
    addLog("SYSTEM", "Restart requested by operator.");
  });

  $("btnRunDiag").addEventListener("click", fetchStatus);

  // Mobile Camera Feed
  let camConnected = false;
  const camImg = $("camStreamImg");
  const camPlaceholder = $("camPlaceholder");
  const camBadge = $("camStatusBadge");
  const btnCamToggle = $("btnCamToggle");

  function setCameraState(connected) {
    camConnected = connected;
    if (connected) {
      const url = $("camUrlInput").value.trim();
      if (!url) return;
      camImg.src = url;
      camImg.hidden = false;
      camPlaceholder.hidden = true;
      camBadge.textContent = "LIVE";
      camBadge.className = "badge ok";
      btnCamToggle.textContent = "Disconnect";
      addLog("CAMERA", `Connected to mobile camera stream: ${url}`);
    } else {
      camImg.removeAttribute("src");
      camImg.hidden = true;
      camPlaceholder.hidden = false;
      camBadge.textContent = "OFFLINE";
      camBadge.className = "badge";
      btnCamToggle.textContent = "Connect";
    }
  }

  btnCamToggle.addEventListener("click", () => setCameraState(!camConnected));
  camImg.addEventListener("error", () => {
    if (camConnected) {
      setCameraState(false);
      addLog("CAMERA", "Mobile camera stream unreachable.");
    }
  });

  // Clock & Init
  setInterval(() => {
    $("hdrLocalTime").textContent = formatTime(new Date());
  }, 1000);

  addLog("SYSTEM", "RESQORA Command Dashboard initialized.");
  fetchStatus();
  setInterval(fetchStatus, POLL_INTERVAL_MS);
})();
