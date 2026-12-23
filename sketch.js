// 預設攝影機參數常數
const DEFAULT_CAMERA = {
  viewSize: 48,
  camAngleH: Math.PI / 4,
  camAngleV: Math.PI / 4,
  followPlayer: true,
  firstPersonView: true
};

// 雪花答題標記預設外觀常數（增加 5 倍大：1.45 * 5 = 7.25；100% 實心圖案；玩家可滑過去）
const DEFAULT_SNOWFLAKE_STYLE = {
  color: '#ffffff',
  accentColor: '#29b6f6',
  radius: 7.25
};

// 攝影機縮放大小
let viewSize = DEFAULT_CAMERA.viewSize;
// 攝影機水平角度（初始右上 45 度）
let camAngleH = DEFAULT_CAMERA.camAngleH;
// 攝影機垂直俯視角度（45 度）
let camAngleV = DEFAULT_CAMERA.camAngleV;
// 第一視角水平偏擺角度（滑鼠左右拖曳可微調視線方向）
let fpYawOffset = 0;
// 攝影機視角 FOV
let currentFov = 58;
// 滑鼠拖曳狀態
let isDragging = false;
// 判斷是否有拖曳位移
let dragMoved = false;
// 上一幀滑鼠 X 座標
let lastMouseX = 0;
// 攝影機是否跟隨主角（true：跟隨主角；false：全園視角）
let followPlayer = DEFAULT_CAMERA.followPlayer;
// 開始遊戲時預設使用第一視角
let firstPersonView = DEFAULT_CAMERA.firstPersonView;
// 是否正在開啟角色設定表單（包含遊戲開始前與遊戲中重開）
let isCustomizing = true;
// 遊戲中左上角 HUD 卡片是否處於收合狀態
let hudCollapsed = false;
// 是否已觸發全數 5 個關卡完成慶祝（避免重複播放音效）
let celebrationTriggered = false;
// 慶祝音效是否靜音
let chimeMuted = false;
// Web Audio 音效上下文快取
let audioCtx = null;

// 雪花關卡標記外觀設定（雪花主色、實心底盤色與半徑）
let solidCircleColor = DEFAULT_SNOWFLAKE_STYLE.color;
let solidCircleRadius = DEFAULT_SNOWFLAKE_STYLE.radius;

// 闖關考題狀態變數（每題 15 秒，超時可領免扣分提示，答錯顯示 ❌）
let currentQuizIndex = -1;
let quizStartTime = 0;
let quizElapsedSec = 0;
let hintUnlocked = false;
let hintShown = false;
let wrongAnswerShown = false;

// 玩家設定物件（含性別、單板/雙板滑雪板類型、雪服顏色與雪服裝備）
let playerSettings = {
  nickname: '長春滑雪手',
  gender: 'male',
  boardType: 'skis', // 'skis' 雙板 | 'snowboard' 單板
  suitColor: '#ff7043',
  hairColor: '#3e2723',
  hasHat: true,
  hasBackpack: true,
  hasGoggles: true,
  hasPoles: true,
  hasPet: true
};

// 圓角介面容器、視角切換按鈕與考題視窗參考
let uiContainer;
let followToggleBtn = null;
let fpToggleBtn = null;
let chimeMuteBtn = null;
let skiCelebrateBtn = null;
let bannerMuteBtn = null;
let summaryMuteBtn = null;
let progressBadgesDiv = null;
let completionMsgDiv = null;
let celebrationBannerDiv = null;
let gameOverSummaryDiv = null;
let quizModalDiv = null;
let quizTimerSpan = null;
let quizHintBtn = null;
let quizHintBox = null;
let quizFeedbackBox = null;
let hudRadiusLabel = null;
let hudColorPickerRef = null;
let hudRadiusSliderRef = null;

// 提醒玩家須依滑雪闖關順序完成前一關
function notifyStageOrderRequired(currentStageNum, clickedStageNum) {
  if (completionMsgDiv) {
    completionMsgDiv.html(
      `❄️ <b>滑雪闖關順序提示：</b>目前在第 <b>${currentStageNum} / 5 關</b>，請先滑向第 ${currentStageNum} 關雪花作答再挑戰第 ${clickedStageNum} 關喔！`
    );
    completionMsgDiv.style('display', 'block');
  }
}

// 套用所有雪花答題標記的顏色與半徑設定（100% 實心雪花）
function applySolidCircleStyle(newColor, newRadius) {
  solidCircleColor = newColor || DEFAULT_SNOWFLAKE_STYLE.color;
  const parsedRadius = parseFloat(newRadius);
  if (!Number.isNaN(parsedRadius) && parsedRadius > 0) {
    solidCircleRadius = parsedRadius;
  }

  if (typeof SNOWFLAKE_MARKER_STYLE === 'object' && SNOWFLAKE_MARKER_STYLE !== null) {
    SNOWFLAKE_MARKER_STYLE.color = solidCircleColor;
    SNOWFLAKE_MARKER_STYLE.defaultRadius = solidCircleRadius;
    SNOWFLAKE_MARKER_STYLE.q3Radius = Number((solidCircleRadius * 1.1).toFixed(3));
  }

  if (typeof scene !== 'undefined' && scene && Array.isArray(stampCheckpoints) && stampCheckpoints.length > 0) {
    stampCheckpoints.forEach((cp, idx) => {
      if (cp.solidMesh) {
        scene.remove(cp.solidMesh);
        if (cp.solidMesh.userData && cp.solidMesh.userData.texture) {
          cp.solidMesh.userData.texture.dispose();
        }
        if (cp.solidMesh.geometry) cp.solidMesh.geometry.dispose();
        if (cp.solidMesh.material) cp.solidMesh.material.dispose();
      }
      const nextSnowflake = createSnowflakeCircleMesh({
        isStageThree: idx === 2,
        color: solidCircleColor,
        accentColor: DEFAULT_SNOWFLAKE_STYLE.accentColor,
        radius: idx === 2 ? solidCircleRadius * 1.1 : solidCircleRadius
      });
      nextSnowflake.position.set(cp.x, 0, cp.z);
      nextSnowflake.visible = true;
      scene.add(nextSnowflake);
      cp.solidMesh = nextSnowflake;
    });
  }

  if (hudRadiusLabel) {
    hudRadiusLabel.html(`雪花半徑：<b>${solidCircleRadius.toFixed(2)}</b>`);
  }
}

// 一鍵重設雪花圖案顏色與半徑為預設放大 5 倍實心雪白設定
function resetSolidCircleStyle(colorPickerEl = null, radiusSliderEl = null, radiusLabelEl = null) {
  applySolidCircleStyle(DEFAULT_SNOWFLAKE_STYLE.color, DEFAULT_SNOWFLAKE_STYLE.radius);

  if (colorPickerEl) {
    colorPickerEl.value(DEFAULT_SNOWFLAKE_STYLE.color);
  }
  if (radiusSliderEl) {
    radiusSliderEl.value(DEFAULT_SNOWFLAKE_STYLE.radius);
  }
  if (radiusLabelEl) {
    radiusLabelEl.html(`雪花半徑：<b>${DEFAULT_SNOWFLAKE_STYLE.radius.toFixed(2)}</b>`);
  }

  if (hudColorPickerRef) {
    hudColorPickerRef.value(DEFAULT_SNOWFLAKE_STYLE.color);
  }
  if (hudRadiusSliderRef) {
    hudRadiusSliderRef.value(DEFAULT_SNOWFLAKE_STYLE.radius);
  }
  if (hudRadiusLabel) {
    hudRadiusLabel.html(`雪花半徑：<b>${DEFAULT_SNOWFLAKE_STYLE.radius.toFixed(2)}</b>`);
  }
}

// 同步滑雪慶祝按鈕狀態
function syncSkiCelebrateButton() {
  if (!skiCelebrateBtn) return;
  const unlocked = hasAnsweredAllFiveCorrectly();
  if (!unlocked) {
    skiCelebrateBtn.html('⛷️ 長春雪場滑雪中（闖完 5 關慶祝）');
    skiCelebrateBtn.style('background', '#0288d1');
  } else if (skiCelebrationActive) {
    skiCelebrateBtn.html('🏂 加速滑雪慶祝中（點此切換）');
    skiCelebrateBtn.style('background', '#d84315');
  } else {
    skiCelebrateBtn.html('🏂 開始加速滑雪慶祝');
    skiCelebrateBtn.style('background', '#ef6c00');
  }
}

// 切換或觸發通關滑雪慶祝（需先答對全部 5 題）
function toggleSkiCelebration() {
  if (!hasAnsweredAllFiveCorrectly()) {
    if (completionMsgDiv) {
      completionMsgDiv.html('❄️ <b>目前已在滑雪模式中！請先完成全部 5 關雪花題目，即可解鎖通關滑雪慶祝喔！</b>');
      completionMsgDiv.style('display', 'block');
    }
    syncSkiCelebrateButton();
    return;
  }
  setSkiCelebrationState(!skiCelebrationActive);
  if (skiCelebrationActive && player) {
    playerTarget.set(136, 0, 0);
    if (playerMarker) {
      playerMarker.position.set(136, 0.09, 0);
      playerMarker.visible = true;
    }
  }
  syncSkiCelebrateButton();
}

// 同步慶祝音效靜音按鈕的文字與顏色
function syncChimeMuteButtons() {
  if (chimeMuteBtn) {
    chimeMuteBtn.html(chimeMuted ? '🔇 慶祝音效：已靜音' : '🔊 慶祝音效：開啟');
    chimeMuteBtn.style('background', chimeMuted ? '#607d8b' : '#5e35b1');
  }
  if (bannerMuteBtn) {
    bannerMuteBtn.html(chimeMuted ? '🔇 已靜音' : '🔊 音效開');
    bannerMuteBtn.style('background', chimeMuted ? '#607d8b' : '#2e7d32');
  }
  if (summaryMuteBtn) {
    summaryMuteBtn.html(chimeMuted ? '🔇 音效：已靜音' : '🔊 音效：開啟');
    summaryMuteBtn.style('background', chimeMuted ? '#607d8b' : '#5e35b1');
  }
}

// 切換慶祝音效靜音狀態
function toggleChimeMute() {
  chimeMuted = !chimeMuted;
  syncChimeMuteButtons();
}

// 使用 Web Audio API 播放活潑的歡快完成音效（C5 - E5 - G5 - C6）
function playAllStampsChime() {
  if (chimeMuted) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const notes = [523.25, 659.25, 783.99, 1046.5];
    const startTime = audioCtx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      const noteStart = startTime + idx * 0.11;
      const noteDur = idx === notes.length - 1 ? 0.36 : 0.14;

      osc.frequency.setValueAtTime(freq, noteStart);
      gain.gain.setValueAtTime(0.001, noteStart);
      gain.gain.exponentialRampToValueAtTime(0.18, noteStart + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, noteStart + noteDur);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(noteStart);
      osc.stop(noteStart + noteDur + 0.02);
    });
  } catch (e) {
    // 忽略受瀏覽器音效策略限制的例外
  }
}

// 隱藏頂部全數完成慶祝橫幅
function hideCelebrationBanner() {
  bannerMuteBtn = null;
  if (celebrationBannerDiv) {
    celebrationBannerDiv.remove();
    celebrationBannerDiv = null;
  }
}

// 隱藏全數完成遊戲結束結算畫面
function hideGameOverSummary() {
  summaryMuteBtn = null;
  if (gameOverSummaryDiv) {
    gameOverSummaryDiv.remove();
    gameOverSummaryDiv = null;
  }
}

// 顯示全數 5 關完成並解鎖滑雪慶祝橫幅
function showCelebrationBanner() {
  hideCelebrationBanner();

  celebrationBannerDiv = createDiv('');
  celebrationBannerDiv.style('position', 'fixed');
  celebrationBannerDiv.style('top', '20px');
  celebrationBannerDiv.style('left', '50%');
  celebrationBannerDiv.style('transform', 'translateX(-50%)');
  celebrationBannerDiv.style('padding', '14px 22px');
  celebrationBannerDiv.style('background', 'linear-gradient(135deg, #ffe0b2, #f8bbd0)');
  celebrationBannerDiv.style('border', '3px solid #ef6c00');
  celebrationBannerDiv.style('border-radius', '18px');
  celebrationBannerDiv.style('box-shadow', '0 10px 28px rgba(0,0,0,0.45)');
  celebrationBannerDiv.style('font-family', 'sans-serif');
  celebrationBannerDiv.style('color', '#4a148c');
  celebrationBannerDiv.style('z-index', '35');
  celebrationBannerDiv.style('display', 'flex');
  celebrationBannerDiv.style('align-items', 'center');
  celebrationBannerDiv.style('gap', '10px');

  const boardLabel = playerSettings.boardType === 'snowboard' ? '單板' : '雙板';
  const msg = createSpan(`🏂 <b>太棒了，${playerSettings.nickname}（${boardLabel}）！長春 300×180 滑雪場 5 關全通！</b>`);
  msg.style('font-size', '16px');
  msg.parent(celebrationBannerDiv);

  bannerMuteBtn = createButton('');
  bannerMuteBtn.style('padding', '6px 10px');
  bannerMuteBtn.style('color', '#fff');
  bannerMuteBtn.style('border', 'none');
  bannerMuteBtn.style('border-radius', '10px');
  bannerMuteBtn.style('font-size', '12px');
  bannerMuteBtn.style('font-weight', 'bold');
  bannerMuteBtn.style('cursor', 'pointer');
  bannerMuteBtn.parent(celebrationBannerDiv);
  bannerMuteBtn.mousePressed(() => {
    toggleChimeMute();
  });
  syncChimeMuteButtons();

  const replayBtn = createButton('再玩一次');
  replayBtn.style('padding', '6px 12px');
  replayBtn.style('background', '#ef6c00');
  replayBtn.style('color', '#fff');
  replayBtn.style('border', 'none');
  replayBtn.style('border-radius', '10px');
  replayBtn.style('font-size', '13px');
  replayBtn.style('font-weight', 'bold');
  replayBtn.style('cursor', 'pointer');
  replayBtn.parent(celebrationBannerDiv);
  replayBtn.mousePressed(() => {
    handleResetStamps();
  });

  const closeBtn = createButton('✕');
  closeBtn.style('padding', '4px 8px');
  closeBtn.style('background', 'rgba(0,0,0,0.08)');
  closeBtn.style('color', '#37474f');
  closeBtn.style('border', 'none');
  closeBtn.style('border-radius', '8px');
  closeBtn.style('font-size', '13px');
  closeBtn.style('font-weight', 'bold');
  closeBtn.style('cursor', 'pointer');
  closeBtn.parent(celebrationBannerDiv);
  closeBtn.mousePressed(() => {
    hideCelebrationBanner();
  });
}

// 顯示全數 5 關完成後的滑雪慶祝結算視窗
function showGameOverSummary() {
  hideGameOverSummary();

  const completedCount = getCompletedStampCount();
  const totalCount = stampCheckpoints.length || 5;
  const stampListText = stampCheckpoints
    .map((cp, idx) => `❄️ 第${idx + 1}關（${cp.quiz.question.replace(' = ？', '')} = ${cp.quiz.answer}）`)
    .join('<br>');

  gameOverSummaryDiv = createDiv('');
  gameOverSummaryDiv.style('position', 'fixed');
  gameOverSummaryDiv.style('top', '50%');
  gameOverSummaryDiv.style('left', '50%');
  gameOverSummaryDiv.style('transform', 'translate(-50%, -50%)');
  gameOverSummaryDiv.style('width', '360px');
  gameOverSummaryDiv.style('max-width', '92vw');
  gameOverSummaryDiv.style('padding', '22px 24px');
  gameOverSummaryDiv.style('background', 'rgba(255, 251, 245, 0.98)');
  gameOverSummaryDiv.style('border', '3px solid #ef6c00');
  gameOverSummaryDiv.style('border-radius', '22px');
  gameOverSummaryDiv.style('box-shadow', '0 16px 40px rgba(0,0,0,0.5)');
  gameOverSummaryDiv.style('font-family', 'sans-serif');
  gameOverSummaryDiv.style('color', '#263238');
  gameOverSummaryDiv.style('z-index', '40');

  const header = createDiv('');
  header.style('display', 'flex');
  header.style('justify-content', 'space-between');
  header.style('align-items', 'center');
  header.style('margin-bottom', '10px');
  header.parent(gameOverSummaryDiv);

  createSpan('🌇 <b>5 關全通・長春滑雪慶祝解鎖！</b>')
    .style('font-size', '18px')
    .style('color', '#e65100')
    .parent(header);

  const closeBtn = createButton('✕');
  closeBtn.style('padding', '4px 9px');
  closeBtn.style('background', 'rgba(0,0,0,0.08)');
  closeBtn.style('color', '#37474f');
  closeBtn.style('border', 'none');
  closeBtn.style('border-radius', '8px');
  closeBtn.style('font-size', '13px');
  closeBtn.style('font-weight', 'bold');
  closeBtn.style('cursor', 'pointer');
  closeBtn.parent(header);
  closeBtn.mousePressed(() => {
    hideGameOverSummary();
  });

  const genderLabel = playerSettings.gender === 'female' ? '女生' : '男生';
  const boardLabel = playerSettings.boardType === 'snowboard' ? '單板滑雪板' : '雙板滑雪板';
  const statusBox = createDiv('');
  statusBox.style('padding', '12px 14px');
  statusBox.style('background', '#fff3e0');
  statusBox.style('border', '1px solid #ffb74d');
  statusBox.style('border-radius', '14px');
  statusBox.style('margin-bottom', '12px');
  statusBox.style('font-size', '14px');
  statusBox.style('line-height', '1.6');
  statusBox.style('color', '#4e342e');
  statusBox.html(
    `滑雪玩家：<b>${playerSettings.nickname}</b>（${genderLabel}・${boardLabel}）<br>` +
    `闖關進度：<b>全部通關（${completedCount} / ${totalCount} 關）</b><br>` +
    `滑雪場地：<b>吉林長春傍晚雪場（長 300 × 寬 180）</b>`
  );
  statusBox.parent(gameOverSummaryDiv);

  const detailBox = createDiv('');
  detailBox.style('padding', '10px 12px');
  detailBox.style('background', '#e1f5fe');
  detailBox.style('border-radius', '12px');
  detailBox.style('margin-bottom', '14px');
  detailBox.style('font-size', '12px');
  detailBox.style('line-height', '1.65');
  detailBox.style('color', '#01579b');
  detailBox.html(`<b>九九乘法雪花闖關紀錄：</b><br>${stampListText}`);
  detailBox.parent(gameOverSummaryDiv);

  const actionRow = createDiv('');
  actionRow.style('display', 'flex');
  actionRow.style('gap', '10px');
  actionRow.parent(gameOverSummaryDiv);

  summaryMuteBtn = createButton('');
  summaryMuteBtn.style('flex', '1');
  summaryMuteBtn.style('padding', '10px');
  summaryMuteBtn.style('color', '#fff');
  summaryMuteBtn.style('border', 'none');
  summaryMuteBtn.style('border-radius', '12px');
  summaryMuteBtn.style('font-size', '13px');
  summaryMuteBtn.style('font-weight', 'bold');
  summaryMuteBtn.style('cursor', 'pointer');
  summaryMuteBtn.parent(actionRow);
  summaryMuteBtn.mousePressed(() => {
    toggleChimeMute();
  });
  syncChimeMuteButtons();

  const restartBtn = createButton('🔄 再玩一次');
  restartBtn.style('flex', '1.3');
  restartBtn.style('padding', '10px');
  restartBtn.style('background', '#ff6d00');
  restartBtn.style('color', '#fff');
  restartBtn.style('border', 'none');
  restartBtn.style('border-radius', '12px');
  restartBtn.style('font-size', '14px');
  restartBtn.style('font-weight', 'bold');
  restartBtn.style('cursor', 'pointer');
  restartBtn.parent(actionRow);
  restartBtn.mousePressed(() => {
    handleResetStamps();
  });
}

// 當全部 5 關答對時觸發滑雪慶祝、音效、橫幅與結算視窗
function onAllStampsCompleted() {
  if (celebrationTriggered) return;
  celebrationTriggered = true;
  setSkiCelebrationState(true);
  syncSkiCelebrateButton();
  playAllStampsChime();
  showCelebrationBanner();
  showGameOverSummary();
}

// 同步第一視角切換按鈕狀態
function syncFirstPersonButtonState() {
  if (!fpToggleBtn) return;
  fpToggleBtn.html(firstPersonView ? '👀 視角：第一視角 (V)' : '🎥 視角：跟隨／全場 (V)');
  fpToggleBtn.style('background', firstPersonView ? '#00838f' : '#455a64');
}

// 同步跟隨切換按鈕的文字與顏色
function syncFollowButtonState() {
  if (!followToggleBtn) return;
  followToggleBtn.html(followPlayer ? '📷 鏡頭：跟隨主角 (F)' : '🌇 鏡頭：全場視角 (F)');
  followToggleBtn.style('background', followPlayer ? '#1e88e5' : '#6a1b9a');
}

// 切換第一視角／跟隨全場視角
function toggleFirstPersonView() {
  firstPersonView = !firstPersonView;
  fpYawOffset = 0;
  if (firstPersonView) {
    followPlayer = true;
  }
  setPlayerFirstPersonVisuals(firstPersonView);
  syncFirstPersonButtonState();
  syncFollowButtonState();
}

// 更新左上角 5 關闖關打勾進度與目前關卡提示
function updateStampProgressUI() {
  if (!progressBadgesDiv) return;
  const completedCount = getCompletedStampCount();
  const totalCount = stampCheckpoints.length || 5;
  const currentStage = getCurrentStageIndex();
  const icons = stampCheckpoints.map((cp, idx) => {
    if (cp.completed) return `✅第${idx + 1}`;
    if (idx === currentStage) return `❄️第${idx + 1}`;
    return `○第${idx + 1}`;
  });
  progressBadgesDiv.html(`<b>雪花闖關 (${completedCount}/${totalCount})：</b><br>${icons.join(' ')}`);

  if (completionMsgDiv) {
    if (completedCount >= totalCount && totalCount > 0) {
      completionMsgDiv.html('🏂 <b>恭喜 5 關全通！長春傍晚滑雪慶祝加速中！</b>');
      completionMsgDiv.style('display', 'block');
    } else {
      completionMsgDiv.html(`⛷️ <b>第一視角滑雪中・目標第 ${currentStage + 1} 關雪花</b>（長春 300×180 雪道）`);
      completionMsgDiv.style('display', 'block');
    }
  }
  syncSkiCelebrateButton();
}

// 重設全部 5 關並維持滑雪模式（起點回到雪道左側）
function handleResetStamps() {
  celebrationTriggered = false;
  setSkiCelebrationState(false);
  setSkiModeState(true);
  fpYawOffset = 0;
  hideCelebrationBanner();
  hideGameOverSummary();
  closeCheckpointQuiz();
  resetAllStampCheckpoints();
  applySolidCircleStyle(solidCircleColor, solidCircleRadius);
  if (player) {
    player.position.set(-128, 0, 5);
    playerTarget.copy(player.position);
    if (playerPet) {
      playerPet.position.set(player.position.x - 6.8, 0, player.position.z - 6.8);
    }
  }
  updateStampProgressUI();
}

// 切換是否跟隨主角
function toggleCameraFollow() {
  followPlayer = !followPlayer;
  if (!followPlayer) {
    firstPersonView = false;
    setPlayerFirstPersonVisuals(false);
    syncFirstPersonButtonState();
  }
  syncFollowButtonState();
}

// 切換左上角 HUD 卡片的收合／展開狀態
function toggleHudCollapse() {
  if (!gameStarted || isCustomizing) return;
  hudCollapsed = !hudCollapsed;
  renderHudPanel();
}

// 重設攝影機縮放、角度與第一視角狀態為預設值
function resetCameraDefaults() {
  viewSize = DEFAULT_CAMERA.viewSize;
  camAngleH = DEFAULT_CAMERA.camAngleH;
  camAngleV = DEFAULT_CAMERA.camAngleV;
  followPlayer = DEFAULT_CAMERA.followPlayer;
  firstPersonView = DEFAULT_CAMERA.firstPersonView;
  fpYawOffset = 0;
  setPlayerFirstPersonVisuals(firstPersonView);
  syncFirstPersonButtonState();
  syncFollowButtonState();
}

// 判斷目前焦點是否在輸入框中（避免打字時誤觸快捷鍵）
function isTypingInInput() {
  const active = document.activeElement;
  if (!active) return false;
  const tag = active.tagName ? active.tagName.toLowerCase() : '';
  return tag === 'input' || tag === 'textarea' || active.isContentEditable;
}

// 開啟指定滑雪雪花關卡的九九乘法闖關作答視窗（15 秒計時）
function openCheckpointQuiz(index) {
  const cp = stampCheckpoints[index];
  if (!cp || cp.completed) return;

  currentQuizIndex = index;
  quizStartTime = millis();
  quizElapsedSec = 0;
  hintUnlocked = false;
  hintShown = false;
  wrongAnswerShown = false;

  if (quizModalDiv) {
    quizModalDiv.remove();
    quizModalDiv = null;
  }

  quizModalDiv = createDiv('');
  quizModalDiv.style('position', 'fixed');
  quizModalDiv.style('top', '50%');
  quizModalDiv.style('left', '50%');
  quizModalDiv.style('transform', 'translate(-50%, -50%)');
  quizModalDiv.style('width', '350px');
  quizModalDiv.style('padding', '20px');
  quizModalDiv.style('background', 'rgba(255, 250, 242, 0.98)');
  quizModalDiv.style('border', '3px solid #0288d1');
  quizModalDiv.style('border-radius', '20px');
  quizModalDiv.style('box-shadow', '0 12px 32px rgba(0,0,0,0.48)');
  quizModalDiv.style('font-family', 'sans-serif');
  quizModalDiv.style('color', '#263238');
  quizModalDiv.style('z-index', '30');

  const topBar = createDiv('');
  topBar.style('display', 'flex');
  topBar.style('justify-content', 'space-between');
  topBar.style('align-items', 'center');
  topBar.style('margin-bottom', '8px');
  topBar.parent(quizModalDiv);

  createSpan(`<b>❄️ 雪花第 ${cp.quiz.id} / 5 關（九九乘法）</b>`).style('font-size', '14px').parent(topBar);
  quizTimerSpan = createSpan('⏱️ 剩餘 15 秒');
  quizTimerSpan.style('font-size', '13px').style('font-weight', 'bold').style('color', '#e65100').parent(topBar);

  const qText = createDiv(cp.quiz.question);
  qText.style('font-size', '26px');
  qText.style('font-weight', 'bold');
  qText.style('text-align', 'center');
  qText.style('margin', '10px 0 14px 0');
  qText.style('color', '#4a148c');
  qText.parent(quizModalDiv);

  const grid = createDiv('');
  grid.style('display', 'grid');
  grid.style('grid-template-columns', '1fr 1fr');
  grid.style('gap', '10px');
  grid.parent(quizModalDiv);

  cp.quiz.options.forEach(optVal => {
    const optBtn = createButton(`${optVal}`);
    optBtn.style('padding', '11px');
    optBtn.style('font-size', '18px');
    optBtn.style('font-weight', 'bold');
    optBtn.style('background', '#fff');
    optBtn.style('color', '#263238');
    optBtn.style('border', '2px solid #81d4fa');
    optBtn.style('border-radius', '12px');
    optBtn.style('cursor', 'pointer');
    optBtn.parent(grid);

    optBtn.mousePressed(() => {
      if (optVal === cp.quiz.answer) {
        markCheckpointCompleted(index);
        updateStampProgressUI();
        closeCheckpointQuiz();
      } else {
        wrongAnswerShown = true;
        if (quizFeedbackBox) {
          quizFeedbackBox.html('❌ <b>答錯囉！再算一次九九乘法口訣，繼續滑雪闖關吧！</b>');
          quizFeedbackBox.style('color', '#c62828');
        }
      }
    });
  });

  quizFeedbackBox = createDiv('');
  quizFeedbackBox.style('margin-top', '10px');
  quizFeedbackBox.style('min-height', '22px');
  quizFeedbackBox.style('text-align', 'center');
  quizFeedbackBox.style('font-size', '14px');
  quizFeedbackBox.parent(quizModalDiv);

  quizHintBtn = createButton('⏳ 15 秒後可獲得提示（不扣分）');
  quizHintBtn.style('margin-top', '8px');
  quizHintBtn.style('width', '100%');
  quizHintBtn.style('padding', '8px');
  quizHintBtn.style('background', '#eceff1');
  quizHintBtn.style('color', '#78909c');
  quizHintBtn.style('border', 'none');
  quizHintBtn.style('border-radius', '10px');
  quizHintBtn.style('font-size', '13px');
  quizHintBtn.style('font-weight', 'bold');
  quizHintBtn.style('cursor', 'not-allowed');
  quizHintBtn.parent(quizModalDiv);

  quizHintBtn.mousePressed(() => {
    if (!hintUnlocked || hintShown) return;
    hintShown = true;
    if (quizHintBox) {
      quizHintBox.html(`💡 <b>提示（不扣分）：</b>${cp.quiz.hint}`);
      quizHintBox.style('display', 'block');
    }
  });

  quizHintBox = createDiv('');
  quizHintBox.style('display', 'none');
  quizHintBox.style('margin-top', '8px');
  quizHintBox.style('padding', '8px 10px');
  quizHintBox.style('background', '#e8f5e9');
  quizHintBox.style('border-radius', '10px');
  quizHintBox.style('font-size', '13px');
  quizHintBox.style('color', '#1b5e20');
  quizHintBox.parent(quizModalDiv);
}

// 關閉目前開啟的考題視窗
function closeCheckpointQuiz() {
  currentQuizIndex = -1;
  activeCheckpointIndex = -1;
  if (quizModalDiv) {
    quizModalDiv.remove();
    quizModalDiv = null;
  }
  quizTimerSpan = null;
  quizHintBtn = null;
  quizHintBox = null;
  quizFeedbackBox = null;
}

// 每幀更新考題 15 秒倒數與提示解鎖狀態
function updateQuizTimer() {
  if (currentQuizIndex === -1 || !quizModalDiv) return;
  quizElapsedSec = (millis() - quizStartTime) / 1000;
  const remaining = Math.max(0, Math.ceil(15 - quizElapsedSec));

  if (quizTimerSpan) {
    quizTimerSpan.html(remaining > 0 ? `⏱️ 剩餘 ${remaining} 秒` : '⏰ 時間到！可領提示');
    quizTimerSpan.style('color', remaining > 0 ? '#e65100' : '#2e7d32');
  }

  if (quizElapsedSec >= 15 && !hintUnlocked) {
    hintUnlocked = true;
    if (quizHintBtn) {
      quizHintBtn.html('💡 獲得提示（不扣分）');
      quizHintBtn.style('background', '#2e7d32');
      quizHintBtn.style('color', '#fff');
      quizHintBtn.style('cursor', 'pointer');
    }
  }
}

// p5.js 初始化
function setup() {
  noCanvas();
  initThreeScene();
  applySolidCircleStyle(solidCircleColor, solidCircleRadius);
  initUiContainer();
  renderSetupForm(false);
}

// 初始化左上角圓角介面容器
function initUiContainer() {
  uiContainer = createDiv('');
  uiContainer.style('position', 'fixed');
  uiContainer.style('top', '20px');
  uiContainer.style('left', '20px');
  uiContainer.style('padding', '18px');
  uiContainer.style('background', 'rgba(255, 252, 247, 0.94)');
  uiContainer.style('border-radius', '18px');
  uiContainer.style('box-shadow', '0 8px 24px rgba(0,0,0,0.38)');
  uiContainer.style('font-family', 'sans-serif');
  uiContainer.style('color', '#333');
  uiContainer.style('z-index', '10');
}

// 渲染角色性別、單雙板滑雪板、雪服裝備與雪花標記設定表單
function renderSetupForm(isMidGame) {
  isCustomizing = true;
  hudCollapsed = false;
  followToggleBtn = null;
  fpToggleBtn = null;
  chimeMuteBtn = null;
  skiCelebrateBtn = null;
  progressBadgesDiv = null;
  completionMsgDiv = null;
  hudRadiusLabel = null;
  hudColorPickerRef = null;
  hudRadiusSliderRef = null;
  uiContainer.html('');
  uiContainer.style('width', '278px');
  uiContainer.style('padding', '16px 18px');

  const title = createElement('h3', isMidGame ? '⛷️ 修改滑雪角色與雪板' : '👀 長春 300×180・第一視角設定');
  title.style('margin', '0 0 10px 0');
  title.style('font-size', '17px');
  title.parent(uiContainer);

  createP('暱稱：').style('margin', '4px 0 2px').style('font-size', '12px').parent(uiContainer);
  const nameInput = createInput(playerSettings.nickname);
  nameInput.style('width', '92%').style('padding', '5px 8px').style('border-radius', '8px').style('border', '1px solid #ccc');
  nameInput.parent(uiContainer);

  const selectRow = createDiv('');
  selectRow.style('display', 'flex');
  selectRow.style('gap', '8px');
  selectRow.style('margin-top', '8px');
  selectRow.parent(uiContainer);

  const genderCol = createDiv('');
  genderCol.style('flex', '1').parent(selectRow);
  createP('角色性別：').style('margin', '0 0 2px').style('font-size', '12px').style('font-weight', 'bold').parent(genderCol);
  const genderSelect = createSelect();
  genderSelect.option('男生角色', 'male');
  genderSelect.option('女生角色', 'female');
  genderSelect.selected(playerSettings.gender);
  genderSelect.style('width', '100%').style('padding', '5px 6px').style('border-radius', '8px').style('border', '1px solid #81d4fa');
  genderSelect.parent(genderCol);

  const boardCol = createDiv('');
  boardCol.style('flex', '1').parent(selectRow);
  createP('滑雪板：').style('margin', '0 0 2px').style('font-size', '12px').style('font-weight', 'bold').parent(boardCol);
  const boardSelect = createSelect();
  boardSelect.option('雙板滑雪', 'skis');
  boardSelect.option('單板滑雪', 'snowboard');
  boardSelect.selected(playerSettings.boardType);
  boardSelect.style('width', '100%').style('padding', '5px 6px').style('border-radius', '8px').style('border', '1px solid #81d4fa');
  boardSelect.parent(boardCol);

  const colorRow = createDiv('');
  colorRow.style('display', 'flex');
  colorRow.style('justify-content', 'space-between');
  colorRow.style('gap', '8px');
  colorRow.style('margin-top', '8px');
  colorRow.parent(uiContainer);

  const suitBox = createDiv('');
  suitBox.style('flex', '1').parent(colorRow);
  createP('雪服顏色：').style('margin', '0 0 2px').style('font-size', '12px').parent(suitBox);
  const suitPicker = createColorPicker(playerSettings.suitColor);
  suitPicker.parent(suitBox);

  const hairBox = createDiv('');
  hairBox.style('flex', '1').parent(colorRow);
  createP('頭髮顏色：').style('margin', '0 0 2px').style('font-size', '12px').parent(hairBox);
  const hairPicker = createColorPicker(playerSettings.hairColor);
  hairPicker.parent(hairBox);

  const gearBox = createDiv('');
  gearBox.style('margin-top', '8px');
  gearBox.style('padding', '6px 9px');
  gearBox.style('background', '#fce4ec');
  gearBox.style('border-radius', '10px');
  gearBox.parent(uiContainer);

  createDiv('<b>雪服裝備：</b>').style('font-size', '12px').style('margin-bottom', '2px').parent(gearBox);

  const gogglesCb = createCheckbox(' 滑雪護目鏡', playerSettings.hasGoggles);
  gogglesCb.style('font-size', '12px').parent(gearBox);
  const polesCb = createCheckbox(' 雙手雪杖', playerSettings.hasPoles);
  polesCb.style('margin-top', '2px').style('font-size', '12px').parent(gearBox);
  const hatCb = createCheckbox(' 保暖雪帽', playerSettings.hasHat);
  hatCb.style('margin-top', '2px').style('font-size', '12px').parent(gearBox);
  const bagCb = createCheckbox(' 雪地背包', playerSettings.hasBackpack);
  bagCb.style('margin-top', '2px').style('font-size', '12px').parent(gearBox);
  const petCb = createCheckbox(' 帶著寵物豬（2倍大）', playerSettings.hasPet);
  petCb.style('margin-top', '2px').style('font-size', '12px').parent(gearBox);

  const stampStyleBox = createDiv('');
  stampStyleBox.style('margin-top', '8px');
  stampStyleBox.style('padding', '7px 10px');
  stampStyleBox.style('background', '#e1f5fe');
  stampStyleBox.style('border-radius', '10px');
  stampStyleBox.parent(uiContainer);

  const circleColorRow = createDiv('');
  circleColorRow.style('display', 'flex');
  circleColorRow.style('align-items', 'center');
  circleColorRow.style('justify-content', 'space-between');
  circleColorRow.parent(stampStyleBox);
  createSpan('實心雪花顏色：').style('font-size', '12px').style('font-weight', 'bold').parent(circleColorRow);
  const solidColorPicker = createColorPicker(solidCircleColor);
  solidColorPicker.parent(circleColorRow);

  const radiusValLabel = createDiv(`雪花半徑：<b>${solidCircleRadius.toFixed(2)}</b>`);
  radiusValLabel.style('margin-top', '4px').style('font-size', '12px').parent(stampStyleBox);

  const radiusSlider = createSlider(1.0, 18.0, solidCircleRadius, 0.25);
  radiusSlider.style('width', '100%').parent(stampStyleBox);
  radiusSlider.input(() => {
    radiusValLabel.html(`雪花半徑：<b>${parseFloat(radiusSlider.value()).toFixed(2)}</b>`);
  });

  const resetCircleBtn = createButton('↩️ 重設實心雪花預設值');
  resetCircleBtn.style('margin-top', '5px');
  resetCircleBtn.style('width', '100%');
  resetCircleBtn.style('padding', '4px 8px');
  resetCircleBtn.style('background', '#fff');
  resetCircleBtn.style('color', '#0277bd');
  resetCircleBtn.style('border', '1px solid #81d4fa');
  resetCircleBtn.style('border-radius', '8px');
  resetCircleBtn.style('font-size', '11px');
  resetCircleBtn.style('font-weight', 'bold');
  resetCircleBtn.style('cursor', 'pointer');
  resetCircleBtn.parent(stampStyleBox);
  resetCircleBtn.mousePressed(() => {
    resetSolidCircleStyle(solidColorPicker, radiusSlider, radiusValLabel);
  });

  const confirmBtn = createButton(isMidGame ? '套用變更 ✨' : '以第一視角開始滑雪 👀');
  confirmBtn.style('margin-top', '12px');
  confirmBtn.style('width', '100%');
  confirmBtn.style('padding', '9px');
  confirmBtn.style('background', '#0288d1');
  confirmBtn.style('color', '#fff');
  confirmBtn.style('border', 'none');
  confirmBtn.style('border-radius', '12px');
  confirmBtn.style('font-size', '15px');
  confirmBtn.style('font-weight', 'bold');
  confirmBtn.style('cursor', 'pointer');
  confirmBtn.parent(uiContainer);

  confirmBtn.mousePressed(() => {
    const prevPos = (isMidGame && player) ? player.position.clone() : new THREE.Vector3(-128, 0, 5);
    const prevTarget = (isMidGame && player) ? playerTarget.clone() : prevPos.clone();

    playerSettings.nickname = nameInput.value().trim() || '長春滑雪手';
    playerSettings.gender = genderSelect.value();
    playerSettings.boardType = boardSelect.value();
    playerSettings.suitColor = suitPicker.value();
    playerSettings.hairColor = hairPicker.value();
    playerSettings.hasGoggles = gogglesCb.checked();
    playerSettings.hasPoles = polesCb.checked();
    playerSettings.hasHat = hatCb.checked();
    playerSettings.hasBackpack = bagCb.checked();
    playerSettings.hasPet = petCb.checked();

    createPlayerFromSettings(playerSettings);
    applySolidCircleStyle(solidColorPicker.value(), radiusSlider.value());

    if (player) {
      player.position.copy(prevPos);
      playerTarget.copy(prevTarget);
      if (playerPet) {
        playerPet.position.set(prevPos.x - 6.8, 0, prevPos.z - 6.8);
      }
    }

    if (!isMidGame) {
      firstPersonView = true;
      followPlayer = true;
      fpYawOffset = 0;
      setPlayerFirstPersonVisuals(true);
      updateStampProgressUI();
    }
    isCustomizing = false;
    renderHudPanel();
  });
}

// 渲染遊戲開始後的左上角資訊、5 關闖關進度、視角切換與控制按鈕
function renderHudPanel() {
  isCustomizing = false;
  followToggleBtn = null;
  fpToggleBtn = null;
  chimeMuteBtn = null;
  skiCelebrateBtn = null;
  progressBadgesDiv = null;
  completionMsgDiv = null;
  hudRadiusLabel = null;
  hudColorPickerRef = null;
  hudRadiusSliderRef = null;
  uiContainer.html('');

  if (hudCollapsed) {
    uiContainer.style('width', 'auto');
    uiContainer.style('padding', '8px 12px');

    const row = createDiv('');
    row.style('display', 'flex');
    row.style('align-items', 'center');
    row.style('gap', '8px');
    row.parent(uiContainer);

    createSpan(`<b>${playerSettings.nickname}</b> (${getCompletedStampCount()}/5 ❄️)`)
      .style('font-size', '13px')
      .parent(row);

    const expandBtn = createButton('展開 (H) ▾');
    expandBtn.style('padding', '4px 9px');
    expandBtn.style('background', '#455a64');
    expandBtn.style('color', '#fff');
    expandBtn.style('border', 'none');
    expandBtn.style('border-radius', '8px');
    expandBtn.style('font-size', '12px');
    expandBtn.style('font-weight', 'bold');
    expandBtn.style('cursor', 'pointer');
    expandBtn.parent(row);

    expandBtn.mousePressed(() => {
      toggleHudCollapse();
    });
    return;
  }

  uiContainer.style('width', '258px');
  uiContainer.style('padding', '12px 16px');

  const headerRow = createDiv('');
  headerRow.style('display', 'flex');
  headerRow.style('justify-content', 'space-between');
  headerRow.style('align-items', 'center');
  headerRow.style('margin-bottom', '6px');
  headerRow.parent(uiContainer);

  const gBadge = playerSettings.gender === 'female' ? '♀' : '♂';
  const bBadge = playerSettings.boardType === 'snowboard' ? '單板' : '雙板';
  createSpan(`<b>${playerSettings.nickname} (${gBadge}・${bBadge})</b>`).style('font-size', '14px').parent(headerRow);

  const collapseBtn = createButton('收合 (H) ▴');
  collapseBtn.style('padding', '3px 8px');
  collapseBtn.style('background', '#eceff1');
  collapseBtn.style('color', '#37474f');
  collapseBtn.style('border', '1px solid #cfd8dc');
  collapseBtn.style('border-radius', '8px');
  collapseBtn.style('font-size', '11px');
  collapseBtn.style('font-weight', 'bold');
  collapseBtn.style('cursor', 'pointer');
  collapseBtn.parent(headerRow);

  collapseBtn.mousePressed(() => {
    toggleHudCollapse();
  });

  progressBadgesDiv = createDiv('');
  progressBadgesDiv.style('padding', '7px 9px');
  progressBadgesDiv.style('margin-bottom', '8px');
  progressBadgesDiv.style('background', '#e1f5fe');
  progressBadgesDiv.style('border-radius', '10px');
  progressBadgesDiv.style('font-size', '12px');
  progressBadgesDiv.style('line-height', '1.5');
  progressBadgesDiv.parent(uiContainer);

  completionMsgDiv = createDiv('');
  completionMsgDiv.style('display', 'none');
  completionMsgDiv.style('padding', '8px 10px');
  completionMsgDiv.style('margin-bottom', '8px');
  completionMsgDiv.style('background', '#fff3e0');
  completionMsgDiv.style('border', '1px solid #ffb74d');
  completionMsgDiv.style('border-radius', '10px');
  completionMsgDiv.style('font-size', '12px');
  completionMsgDiv.style('color', '#e65100');
  completionMsgDiv.parent(uiContainer);

  updateStampProgressUI();

  skiCelebrateBtn = createButton('');
  skiCelebrateBtn.style('margin-bottom', '8px');
  skiCelebrateBtn.style('width', '100%');
  skiCelebrateBtn.style('padding', '7px 10px');
  skiCelebrateBtn.style('color', '#fff');
  skiCelebrateBtn.style('border', 'none');
  skiCelebrateBtn.style('border-radius', '10px');
  skiCelebrateBtn.style('font-size', '13px');
  skiCelebrateBtn.style('font-weight', 'bold');
  skiCelebrateBtn.style('cursor', 'pointer');
  skiCelebrateBtn.parent(uiContainer);
  syncSkiCelebrateButton();
  skiCelebrateBtn.mousePressed(() => {
    toggleSkiCelebration();
  });

  const circleCustomBox = createDiv('');
  circleCustomBox.style('padding', '7px 9px');
  circleCustomBox.style('margin-bottom', '8px');
  circleCustomBox.style('background', '#f3e5f5');
  circleCustomBox.style('border-radius', '10px');
  circleCustomBox.parent(uiContainer);

  const cRow = createDiv('');
  cRow.style('display', 'flex');
  cRow.style('align-items', 'center');
  cRow.style('justify-content', 'space-between');
  cRow.parent(circleCustomBox);

  createSpan('實心雪花顏色：').style('font-size', '12px').style('font-weight', 'bold').parent(cRow);
  const hudColorPicker = createColorPicker(solidCircleColor);
  hudColorPicker.parent(cRow);
  hudColorPickerRef = hudColorPicker;

  hudRadiusLabel = createDiv(`雪花半徑：<b>${solidCircleRadius.toFixed(2)}</b>`);
  hudRadiusLabel.style('margin-top', '4px').style('font-size', '12px').parent(circleCustomBox);

  const hudRadiusSlider = createSlider(1.0, 18.0, solidCircleRadius, 0.25);
  hudRadiusSlider.style('width', '100%').parent(circleCustomBox);
  hudRadiusSliderRef = hudRadiusSlider;

  hudColorPicker.input(() => {
    applySolidCircleStyle(hudColorPicker.value(), hudRadiusSlider.value());
  });
  hudRadiusSlider.input(() => {
    applySolidCircleStyle(hudColorPicker.value(), hudRadiusSlider.value());
  });

  const hudResetCircleBtn = createButton('↩️ 重設實心雪花預設值');
  hudResetCircleBtn.style('margin-top', '6px');
  hudResetCircleBtn.style('width', '100%');
  hudResetCircleBtn.style('padding', '5px 8px');
  hudResetCircleBtn.style('background', '#fff');
  hudResetCircleBtn.style('color', '#6a1b9a');
  hudResetCircleBtn.style('border', '1px solid #ce93d8');
  hudResetCircleBtn.style('border-radius', '8px');
  hudResetCircleBtn.style('font-size', '11px');
  hudResetCircleBtn.style('font-weight', 'bold');
  hudResetCircleBtn.style('cursor', 'pointer');
  hudResetCircleBtn.parent(circleCustomBox);
  hudResetCircleBtn.mousePressed(() => {
    resetSolidCircleStyle(hudColorPicker, hudRadiusSlider, hudRadiusLabel);
  });

  createDiv('<small>點雪道滑行｜拖曳轉向｜V第一視角｜F跟隨｜R重設</small>')
    .style('margin-bottom', '8px')
    .parent(uiContainer);

  fpToggleBtn = createButton('');
  fpToggleBtn.style('width', '100%');
  fpToggleBtn.style('padding', '7px 10px');
  fpToggleBtn.style('color', '#fff');
  fpToggleBtn.style('border', 'none');
  fpToggleBtn.style('border-radius', '10px');
  fpToggleBtn.style('font-size', '13px');
  fpToggleBtn.style('font-weight', 'bold');
  fpToggleBtn.style('cursor', 'pointer');
  fpToggleBtn.parent(uiContainer);
  syncFirstPersonButtonState();
  fpToggleBtn.mousePressed(() => {
    toggleFirstPersonView();
  });

  followToggleBtn = createButton('');
  followToggleBtn.style('margin-top', '8px');
  followToggleBtn.style('width', '100%');
  followToggleBtn.style('padding', '7px 10px');
  followToggleBtn.style('color', '#fff');
  followToggleBtn.style('border', 'none');
  followToggleBtn.style('border-radius', '10px');
  followToggleBtn.style('font-size', '13px');
  followToggleBtn.style('font-weight', 'bold');
  followToggleBtn.style('cursor', 'pointer');
  followToggleBtn.parent(uiContainer);
  syncFollowButtonState();
  followToggleBtn.mousePressed(() => {
    toggleCameraFollow();
  });

  chimeMuteBtn = createButton('');
  chimeMuteBtn.style('margin-top', '8px');
  chimeMuteBtn.style('width', '100%');
  chimeMuteBtn.style('padding', '7px 10px');
  chimeMuteBtn.style('color', '#fff');
  chimeMuteBtn.style('border', 'none');
  chimeMuteBtn.style('border-radius', '10px');
  chimeMuteBtn.style('font-size', '13px');
  chimeMuteBtn.style('font-weight', 'bold');
  chimeMuteBtn.style('cursor', 'pointer');
  chimeMuteBtn.parent(uiContainer);
  syncChimeMuteButtons();
  chimeMuteBtn.mousePressed(() => {
    toggleChimeMute();
  });

  const resetStampsBtn = createButton('❄️ 重設滑雪闖關（5 題）');
  resetStampsBtn.style('margin-top', '8px');
  resetStampsBtn.style('width', '100%');
  resetStampsBtn.style('padding', '7px 10px');
  resetStampsBtn.style('background', '#ef6c00');
  resetStampsBtn.style('color', '#fff');
  resetStampsBtn.style('border', 'none');
  resetStampsBtn.style('border-radius', '10px');
  resetStampsBtn.style('font-size', '13px');
  resetStampsBtn.style('font-weight', 'bold');
  resetStampsBtn.style('cursor', 'pointer');
  resetStampsBtn.parent(uiContainer);
  resetStampsBtn.mousePressed(() => {
    handleResetStamps();
  });

  const resetCamBtn = createButton('🔄 重設鏡頭 (R)');
  resetCamBtn.style('margin-top', '8px');
  resetCamBtn.style('width', '100%');
  resetCamBtn.style('padding', '7px 10px');
  resetCamBtn.style('background', '#00897b');
  resetCamBtn.style('color', '#fff');
  resetCamBtn.style('border', 'none');
  resetCamBtn.style('border-radius', '10px');
  resetCamBtn.style('font-size', '13px');
  resetCamBtn.style('font-weight', 'bold');
  resetCamBtn.style('cursor', 'pointer');
  resetCamBtn.parent(uiContainer);
  resetCamBtn.mousePressed(() => {
    resetCameraDefaults();
  });

  const editCharBtn = createButton('🎨 自訂角色／單雙板');
  editCharBtn.style('margin-top', '8px');
  editCharBtn.style('width', '100%');
  editCharBtn.style('padding', '7px 10px');
  editCharBtn.style('background', '#2e7d32');
  editCharBtn.style('color', '#fff');
  editCharBtn.style('border', 'none');
  editCharBtn.style('border-radius', '10px');
  editCharBtn.style('font-size', '13px');
  editCharBtn.style('font-weight', 'bold');
  editCharBtn.style('cursor', 'pointer');
  editCharBtn.parent(uiContainer);
  editCharBtn.mousePressed(() => {
    renderSetupForm(true);
  });
}

// 鍵盤快捷鍵事件
function keyPressed() {
  if (isTypingInInput()) return;
  if (key === 'r' || key === 'R') {
    resetCameraDefaults();
  } else if (key === 'f' || key === 'F') {
    toggleCameraFollow();
  } else if (key === 'h' || key === 'H') {
    toggleHudCollapse();
  } else if (key === 'v' || key === 'V') {
    toggleFirstPersonView();
  }
}

// p5.js 主迴圈（遊戲開始時使用第一視角）
function draw() {
  updateThreeAnimations(millis());
  updateQuizTimer();

  if (gameStarted && firstPersonView && player) {
    currentFov = 62;
    camera.fov = currentFov;
    camera.updateProjectionMatrix();

    // 放大 4.5 倍角色的眼部高度約 1.72 * 4.5 = 7.74
    const eyeHeight = 7.74 + player.position.y;
    const forwardVec = new THREE.Vector3(0, 0, 1)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), player.rotation.y + fpYawOffset)
      .normalize();

    const eyePos = new THREE.Vector3(
      player.position.x + forwardVec.x * 1.4,
      eyeHeight,
      player.position.z + forwardVec.z * 1.4
    );
    const lookAtPos = new THREE.Vector3(
      eyePos.x + forwardVec.x * 24,
      eyeHeight - 1.3,
      eyePos.z + forwardVec.z * 24
    );

    camera.position.copy(eyePos);
    camera.lookAt(lookAtPos);
  } else {
    currentFov = map(mouseY, 0, windowHeight, 50, 20, true);
    camera.fov = currentFov;
    camera.updateProjectionMatrix();

    if (gameStarted && followPlayer && player) {
      cameraTarget.lerp(new THREE.Vector3(player.position.x, 1.5, player.position.z), 0.08);
    } else {
      cameraTarget.lerp(new THREE.Vector3(0, 0, 0), 0.08);
    }

    const camX = cameraTarget.x + viewSize * Math.cos(camAngleV) * Math.sin(camAngleH);
    const camY = cameraTarget.y + viewSize * Math.sin(camAngleV);
    const camZ = cameraTarget.z + viewSize * Math.cos(camAngleV) * Math.cos(camAngleH);
    camera.position.set(camX, camY, camZ);
    camera.lookAt(cameraTarget.x, cameraTarget.y, cameraTarget.z);
  }

  renderer.render(scene, camera);
}

// 滑鼠按下事件
function mousePressed() {
  if (currentQuizIndex !== -1 || gameOverSummaryDiv) return;
  if (isCustomizing && mouseX < 320 && mouseY < 560) return;
  if (!isCustomizing && hudCollapsed && mouseX < 250 && mouseY < 75) return;
  if (!isCustomizing && !hudCollapsed && mouseX < 298 && mouseY < 660) return;
  if (mouseButton === LEFT) {
    isDragging = true;
    dragMoved = false;
    lastMouseX = mouseX;
  }
}

// 滑鼠拖曳事件（第一視角微調偏擺；其他視角旋轉水平角度）
function mouseDragged() {
  if (isDragging) {
    const deltaX = mouseX - lastMouseX;
    if (Math.abs(deltaX) > 3) dragMoved = true;
    if (gameStarted && firstPersonView) {
      fpYawOffset -= deltaX * 0.005;
      fpYawOffset = constrain(fpYawOffset, -1.1, 1.1);
    } else {
      camAngleH -= deltaX * 0.008;
    }
    lastMouseX = mouseX;
  }
}

// 滑鼠放開事件：單擊地面立即讓主角滑向點擊位置
function mouseReleased() {
  if (isDragging && !dragMoved && gameStarted && currentQuizIndex === -1 && !gameOverSummaryDiv) {
    handleGroundClick(mouseX, mouseY);
  }
  isDragging = false;
}

// 滑鼠滾輪縮放
function mouseWheel(event) {
  viewSize += event.delta * 0.06;
  viewSize = constrain(viewSize, 16, 160);
  return false;
}

// 視窗大小改變自動調整
function windowResized() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}