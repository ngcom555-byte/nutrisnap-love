// =========================================================
// js/app.js : PWA初期化・バックグラウンド非同期解析・バーコード・Google Fit
// =========================================================

let barcodeStream = null;
let barcodeScanTimer = null;
let html5QrScanner = null;
let deferredInstallPrompt = null;

function showAppToast(message, type) {
  let toast = document.getElementById('nutrisnap-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'nutrisnap-toast';
    document.body.appendChild(toast);
  }
  const colorClass = type === 'error' ? 'bg-rose-600' : (type === 'pending' ? 'bg-slate-900' : 'bg-emerald-600');
  toast.className = 'fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl shadow-lg text-xs font-bold text-white transition-all duration-300 max-w-[92vw] ' + colorClass;
  toast.textContent = message;
  toast.style.opacity = '1';
  clearTimeout(toast._hideTimer);
  if (type !== 'pending') {
    toast._hideTimer = setTimeout(function () { toast.style.opacity = '0'; }, 4200);
  }
}

function updatePendingBadge() {
  const hint = document.getElementById('nav-sub-hint');
  if (!hint) return;
  if (pendingBackgroundTasks.length > 0) {
    const first = pendingBackgroundTasks[0];
    hint.textContent = 'バックグラウンド解析中 (' + pendingBackgroundTasks.length + '件): ' + first.mealType + '「' + first.label + '」...';
    hint.className = 'text-[11px] text-emerald-700 font-bold truncate animate-pulse';
  } else {
    hint.className = 'text-[11px] text-slate-500 font-medium truncate';
    const lastSync = localStorage.getItem('nutrisnap_last_drive_sync');
    hint.textContent = lastSync ? ('Google Drive 同期済 (' + lastSync + ')') : '他の画面に移動してもAI解析はバックグラウンドで自動登録されます';
  }
}

function initPWA() {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#059669';
  ctx.fillRect(0, 0, 192, 192);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 12;
  ctx.strokeRect(42, 58, 108, 80);
  ctx.beginPath();
  ctx.arc(96, 98, 24, 0, Math.PI * 2);
  ctx.stroke();
  const icon192 = canvas.toDataURL('image/png');
  document.getElementById('pwa-apple-icon').href = icon192;
  document.getElementById('pwa-favicon').href = icon192;

  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }
}

window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredInstallPrompt = e;
  document.getElementById('install-banner').classList.remove('hidden');
  document.getElementById('modal-install-btn').classList.remove('hidden');
});

async function triggerInstallPWA() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  document.getElementById('install-banner').classList.add('hidden');
  document.getElementById('modal-install-btn').classList.add('hidden');
}

document.getElementById('install-btn').addEventListener('click', triggerInstallPWA);
document.getElementById('modal-install-btn').addEventListener('click', triggerInstallPWA);
document.getElementById('dismiss-install-btn').addEventListener('click', function () {
  document.getElementById('install-banner').classList.add('hidden');
});

function checkApiKeyStatus() {
  const key = (localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || '').trim();
  document.getElementById('api-key-warning-bar').classList.toggle('hidden', !!key);
  document.getElementById('api-key-alert-dot').classList.toggle('hidden', !!key);
}

function refreshAllViews() {
  if (activeView === 'daily') renderDashboard();
  else renderTrendsView();
  if (typeof updateAdvisorRemainingBadge === 'function') updateAdvisorRemainingBadge();
}

function switchMainView(viewName) {
  stopBarcodeCamera();
  activeView = viewName;
  const isDaily = viewName === 'daily';
  document.getElementById('daily-view').classList.toggle('hidden', !isDaily);
  document.getElementById('trends-view').classList.toggle('hidden', isDaily);
  document.getElementById('date-nav-controls').classList.toggle('hidden', !isDaily);
  document.getElementById('nav-tab-daily').className = isDaily
    ? 'px-3.5 py-1.5 rounded-lg bg-white text-slate-900 shadow-2xs transition flex items-center gap-1.5'
    : 'px-3.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition flex items-center gap-1.5';
  document.getElementById('nav-tab-trends').className = !isDaily
    ? 'px-3.5 py-1.5 rounded-lg bg-white text-slate-900 shadow-2xs transition flex items-center gap-1.5'
    : 'px-3.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition flex items-center gap-1.5';
  refreshAllViews();
}

document.getElementById('nav-tab-daily').addEventListener('click', function () { switchMainView('daily'); });
document.getElementById('nav-tab-trends').addEventListener('click', function () { switchMainView('trends'); });

document.getElementById('range-7d-btn').addEventListener('click', function () {
  trendRangeDays = 7;
  document.getElementById('range-7d-btn').className = 'px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white shadow-2xs transition';
  document.getElementById('range-30d-btn').className = 'px-3.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition';
  renderTrendsView();
});

document.getElementById('range-30d-btn').addEventListener('click', function () {
  trendRangeDays = 30;
  document.getElementById('range-30d-btn').className = 'px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white shadow-2xs transition';
  document.getElementById('range-7d-btn').className = 'px-3.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition';
  renderTrendsView();
});

document.getElementById('trends-sync-weight-btn').addEventListener('click', syncFromGoogleFit);
document.getElementById('trends-open-profile-btn').addEventListener('click', openProfileModal);

// マイ定番管理
function renderFavorites() {
  const container = document.getElementById('favorites-list');
  document.getElementById('favorites-count-label').textContent = favoriteMeals.length + '件';
  if (favoriteMeals.length === 0) {
    container.innerHTML = '<p class="text-[11px] text-slate-400">食事ログの「☆ 定番」を押すとここに登録されます</p>';
    return;
  }
  container.innerHTML = favoriteMeals.map(function (fav) {
    return '<div class="inline-flex items-center rounded-full bg-amber-50/90 border border-amber-200/90 text-xs overflow-hidden">' +
      '<button type="button" onclick="quickLogFavorite(\'' + fav.id + '\')" class="px-2.5 py-1 hover:bg-amber-100/80 text-slate-800 font-semibold flex items-center gap-1.5 transition">' +
        '<span class="truncate max-w-[145px]">' + escapeHtml(fav.foodName) + '</span>' +
        '<span class="text-[10px] font-bold text-emerald-700">' + Math.round(fav.calories) + 'kcal</span>' +
      '</button>' +
      '<button type="button" onclick="removeFavorite(\'' + fav.id + '\')" class="px-2 py-1 text-slate-400 hover:text-rose-600 text-[10px]" title="削除">✕</button>' +
    '</div>';
  }).join('');
}

function addMealToFavorites(mealObj) {
  const name = (mealObj.foodName || '').trim();
  if (!name) return;
  const idx = favoriteMeals.findIndex(function (f) { return f.foodName === name; });
  const entry = {
    id: idx >= 0 ? favoriteMeals[idx].id : 'fav_' + Date.now(),
    foodName: name,
    calories: Number(mealObj.calories) || 0,
    protein: Number(mealObj.protein) || 0,
    fat: Number(mealObj.fat) || 0,
    carbs: Number(mealObj.carbs) || 0,
    sugar: Number(mealObj.sugar) || 0,
    fiber: Number(mealObj.fiber) || 0,
    salt: Number(mealObj.salt) || 0
  };
  if (idx >= 0) favoriteMeals[idx] = entry;
  else favoriteMeals.unshift(entry);
  saveFavorites();
  renderFavorites();
  refreshAllViews();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
}

window.addLoggedMealToFavorite = function (mealId) {
  const target = (mealLogs[selectedDate] || []).find(function (m) { return m.id === mealId; });
  if (target) addMealToFavorites(target);
};

window.removeFavorite = function (favId) {
  favoriteMeals = favoriteMeals.filter(function (f) { return f.id !== favId; });
  saveFavorites();
  renderFavorites();
  refreshAllViews();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
};

window.quickLogFavorite = function (favId) {
  const fav = favoriteMeals.find(function (f) { return f.id === favId; });
  if (!fav) return;
  commitMealRecord(selectedDate, selectedMealType, fav, null);
  showAppToast(formatDisplayDate(selectedDate) + 'の「' + selectedMealType + '」に ' + fav.foodName + ' を記録しました', 'success');
};

window.deleteMeal = function (id) {
  if (!mealLogs[selectedDate]) return;
  mealLogs[selectedDate] = mealLogs[selectedDate].filter(function (m) { return m.id !== id; });
  saveLogs();
  refreshAllViews();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
};

function commitMealRecord(targetDate, targetMealType, data, imageDataUrl) {
  const now = new Date();
  const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const carbsVal = Number(data.carbs) || 0;
  const entry = {
    id: 'meal_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    mealType: targetMealType,
    time: timeStr,
    foodName: (data.foodName || '食事メニュー').trim(),
    calories: Math.round(Number(data.calories) || 0),
    protein: Number(data.protein) || 0,
    fat: Number(data.fat) || 0,
    carbs: carbsVal,
    sugar: data.sugar !== undefined ? Number(data.sugar) : Math.round(carbsVal * 0.85 * 10) / 10,
    fiber: Number(data.fiber) || 0,
    salt: Number(data.salt) || 0,
    image: imageDataUrl || null
  };
  if (!mealLogs[targetDate]) mealLogs[targetDate] = [];
  mealLogs[targetDate].unshift(entry);
  saveLogs();
  refreshAllViews();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
  return entry;
}

// 4モード切替
const modeBtns = {
  photo: document.getElementById('mode-photo-btn'),
  barcode: document.getElementById('mode-barcode-btn'),
  label: document.getElementById('mode-label-btn'),
  text: document.getElementById('mode-text-btn')
};
const modePanels = {
  photo: document.getElementById('photo-input-panel'),
  barcode: document.getElementById('barcode-input-panel'),
  label: document.getElementById('label-input-panel'),
  text: document.getElementById('text-input-panel')
};

function switchInputMode(mode) {
  if (mode !== 'barcode') stopBarcodeCamera();
  Object.keys(modeBtns).forEach(function (k) {
    modeBtns[k].className = (k === mode)
      ? 'py-1.5 px-1 rounded-lg bg-emerald-600 text-white shadow-2xs transition text-center'
      : 'py-1.5 px-1 rounded-lg text-emerald-800 hover:bg-white/70 transition text-center';
    modePanels[k].classList.toggle('hidden', k !== mode);
  });
  document.getElementById('analysis-error').classList.add('hidden');
}

modeBtns.photo.addEventListener('click', function () { switchInputMode('photo'); });
modeBtns.barcode.addEventListener('click', function () { switchInputMode('barcode'); });
modeBtns.label.addEventListener('click', function () { switchInputMode('label'); });
modeBtns.text.addEventListener('click', function () { switchInputMode('text'); });

// バーコードスキャン
function stopBarcodeCamera() {
  if (barcodeScanTimer) { clearInterval(barcodeScanTimer); barcodeScanTimer = null; }
  if (barcodeStream) { barcodeStream.getTracks().forEach(function (t) { t.stop(); }); barcodeStream = null; }
  if (html5QrScanner) {
    try { html5QrScanner.stop().then(function () { html5QrScanner.clear(); }).catch(function () {}); } catch (e) {}
    html5QrScanner = null;
  }
  document.getElementById('barcode-camera-box').classList.add('hidden');
  document.getElementById('barcode-video').classList.remove('hidden');
  document.getElementById('html5-qr-reader').classList.add('hidden');
}

async function startBarcodeCamera() {
  const errEl = document.getElementById('analysis-error');
  errEl.classList.add('hidden');
  stopBarcodeCamera();
  document.getElementById('barcode-camera-box').classList.remove('hidden');
  const video = document.getElementById('barcode-video');

  if ('BarcodeDetector' in window) {
    try {
      const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
      barcodeStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      video.srcObject = barcodeStream;
      await video.play();
      barcodeScanTimer = setInterval(async function () {
        if (!video || video.readyState < 2) return;
        try {
          const codes = await detector.detect(video);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            const code = codes[0].rawValue.trim();
            stopBarcodeCamera();
            document.getElementById('jan-code-input').value = code;
            await lookupBarcodeProduct(code);
          }
        } catch (e) {}
      }, 280);
      return;
    } catch (err) {}
  }

  if (window.Html5Qrcode) {
    try {
      video.classList.add('hidden');
      const qrDiv = document.getElementById('html5-qr-reader');
      qrDiv.classList.remove('hidden');
      html5QrScanner = new Html5Qrcode('html5-qr-reader');
      await html5QrScanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 110 } },
        async function (decodedText) {
          const code = decodedText.trim();
          stopBarcodeCamera();
          document.getElementById('jan-code-input').value = code;
          await lookupBarcodeProduct(code);
        },
        function () {}
      );
      return;
    } catch (err) {
      stopBarcodeCamera();
    }
  }
  errEl.textContent = 'カメラを起動できませんでした。「画像から読取」またはJANコード手入力をお試しください。';
  errEl.classList.remove('hidden');
}

document.getElementById('start-barcode-cam-btn').addEventListener('click', startBarcodeCamera);
document.getElementById('stop-barcode-cam-btn').addEventListener('click', stopBarcodeCamera);
document.getElementById('barcode-photo-btn').addEventListener('click', function () { document.getElementById('barcode-file-input').click(); });
document.getElementById('barcode-file-input').addEventListener('change', async function (e) {
  const file = e.target.files[0];
  if (!file) return;
  if ('BarcodeDetector' in window) {
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
      const codes = await detector.detect(bitmap);
      if (codes && codes.length > 0 && codes[0].rawValue) {
        document.getElementById('jan-code-input').value = codes[0].rawValue.trim();
        await lookupBarcodeProduct(codes[0].rawValue.trim());
        return;
      }
    } catch (err) {}
  }
  showAppToast('バーコードを検出できませんでした。JAN数字を手入力してください。', 'error');
});

document.getElementById('lookup-jan-btn').addEventListener('click', function () {
  lookupBarcodeProduct(document.getElementById('jan-code-input').value.trim());
});

async function lookupBarcodeProduct(janCode) {
  const cleaned = (janCode || '').replace(/[^0-9]/g, '');
  const errEl = document.getElementById('analysis-error');
  if (!cleaned) {
    errEl.textContent = '有効なJANコード（数字）を入力してください。';
    errEl.classList.remove('hidden');
    return;
  }
  errEl.classList.add('hidden');
  if (barcodeCache[cleaned]) {
    populateAnalysisResult(barcodeCache[cleaned]);
    return;
  }

  const lookupBtn = document.getElementById('lookup-jan-btn');
  lookupBtn.disabled = true;
  lookupBtn.textContent = '検索中...';

  try {
    const offRes = await fetch('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(cleaned) + '.json');
    if (offRes.ok) {
      const offData = await offRes.json();
      if (offData.status === 1 && offData.product) {
        const p = offData.product;
        const n = p.nutriments || {};
        const name = p.product_name_ja || p.product_name || '';
        const hasServing = n['energy-kcal_serving'] !== undefined || n['proteins_serving'] !== undefined;
        const suffix = hasServing ? '_serving' : '_100g';
        const unitLabel = hasServing ? (p.serving_size || '1食分') : '100gあたり';
        const kcal = Number(n['energy-kcal' + suffix] || (n['energy' + suffix] ? Number(n['energy' + suffix]) / 4.184 : 0));
        const prot = Number(n['proteins' + suffix] || 0);
        const fat = Number(n['fat' + suffix] || 0);
        const carbs = Number(n['carbohydrates' + suffix] || 0);

        if (name && (kcal > 0 || prot > 0)) {
          const found = {
            foodName: name + '（' + unitLabel + '）',
            calories: Math.round(kcal),
            protein: Math.round(prot * 10) / 10,
            fat: Math.round(fat * 10) / 10,
            carbs: Math.round(carbs * 10) / 10,
            sugar: Math.round(carbs * 0.85 * 10) / 10,
            fiber: Number(n['fiber' + suffix] || 0),
            salt: Math.round(Number(n['salt' + suffix] || 0) * 100) / 100,
            items: ['JAN: ' + cleaned, unitLabel],
            advice: 'オープン食品DBから取得しました。食べた量に合わせて倍率を調整してください。',
            sourceLabel: 'JAN DB'
          };
          barcodeCache[cleaned] = found;
          saveBarcodeCache();
          populateAnalysisResult(found);
          return;
        }
      }
    }

    const apiKey = (localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || '').trim();
    if (!apiKey) {
      errEl.textContent = 'オープンDBに未登録でした。「成分表ラベル」タブから裏面の成分表を撮影してください。';
      errEl.classList.remove('hidden');
      return;
    }

    const promptText = '日本のJANコード「' + cleaned + '」の市販食品の1個（1食）あたりの栄養成分をJSONのみで返答してください。{"foodName":"商品名","calories":0,"protein":0,"fat":0,"carbs":0,"sugar":0,"fiber":0,"salt":0,"items":["JAN: ' + cleaned + '"],"advice":"一言アドバイス"}';
    const data = await callGeminiWithFallback(apiKey, {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
    });
    const text = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0].text) || '{}';
    const parsed = JSON.parse(text);
    parsed.sourceLabel = 'JAN + AI';
    barcodeCache[cleaned] = parsed;
    saveBarcodeCache();
    populateAnalysisResult(parsed);
  } catch (err) {
    errEl.textContent = 'バーコード検索エラー: ' + err.message;
    errEl.classList.remove('hidden');
  } finally {
    lookupBtn.disabled = false;
    lookupBtn.textContent = '検索';
  }
}

// 料理写真・成分表ラベル・テキスト検索（バックグラウンド自動登録）
const photoInput = document.getElementById('photo-input');
const cameraInput = document.getElementById('camera-input');
const labelCameraInput = document.getElementById('label-camera-input');
const labelFileInput = document.getElementById('label-file-input');

document.getElementById('trigger-camera-btn').addEventListener('click', function (e) { e.stopPropagation(); cameraInput.click(); });
document.getElementById('trigger-file-btn').addEventListener('click', function (e) { e.stopPropagation(); photoInput.click(); });
document.getElementById('drop-zone').addEventListener('click', function () { if (!currentPreviewDataUrl) photoInput.click(); });
document.getElementById('trigger-label-cam-btn').addEventListener('click', function () { labelCameraInput.click(); });
document.getElementById('trigger-label-file-btn').addEventListener('click', function () { labelFileInput.click(); });

photoInput.addEventListener('change', function (e) { handleImageFile(e.target.files[0], 'meal'); });
cameraInput.addEventListener('change', function (e) { handleImageFile(e.target.files[0], 'meal'); });
labelCameraInput.addEventListener('change', function (e) { handleImageFile(e.target.files[0], 'label'); });
labelFileInput.addEventListener('change', function (e) { handleImageFile(e.target.files[0], 'label'); });
document.getElementById('clear-image-btn').addEventListener('click', function (e) { e.stopPropagation(); resetScanner(); });

function resetScanner() {
  currentPreviewDataUrl = null;
  currentAnalysisBase = null;
  photoInput.value = '';
  cameraInput.value = '';
  labelCameraInput.value = '';
  labelFileInput.value = '';
  document.getElementById('also-save-favorite-chk').checked = false;
  document.getElementById('upload-placeholder').classList.remove('hidden');
  document.getElementById('preview-wrapper').classList.add('hidden');
  document.getElementById('analysis-result-card').classList.add('hidden');
  document.getElementById('analysis-error').classList.add('hidden');
}

function resizeImageToDataUrl(file, maxDim) {
  return new Promise(function (resolve) {
    const reader = new FileReader();
    reader.onload = function (e) {
      const img = new Image();
      img.onload = function () {
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
          else { w = Math.round((w * maxDim) / h); h = maxDim; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function handleImageFile(file, scanKind) {
  if (!file) return;
  const apiKey = (localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || '').trim();
  if (!apiKey) {
    showAppToast('Gemini APIキーが未設定です。設定画面から登録してください。', 'error');
    return;
  }

  const capturedDate = selectedDate;
  const capturedMealType = selectedMealType;
  const taskId = 'task_' + Date.now();
  const resizedDataUrl = await resizeImageToDataUrl(file, 960);

  photoInput.value = '';
  cameraInput.value = '';
  labelCameraInput.value = '';
  labelFileInput.value = '';

  pendingBackgroundTasks.push({ id: taskId, date: capturedDate, mealType: capturedMealType, label: scanKind === 'label' ? '成分表ラベル' : '料理写真' });
  updatePendingBadge();
  showAppToast(formatDisplayDate(capturedDate) + 'の「' + capturedMealType + '」をバックグラウンド解析中（移動OK）', 'pending');

  try {
    const base64Data = resizedDataUrl.split(',')[1];
    const mimeType = resizedDataUrl.substring(resizedDataUrl.indexOf(':') + 1, resizedDataUrl.indexOf(';'));
    const promptText = scanKind === 'label'
      ? '日本の「栄養成分表示」ラベルの表の数値を正確に読み取りJSONのみで返答してください。{"foodName":"商品名（1個/1食あたり）","calories":0,"protein":0,"fat":0,"carbs":0,"sugar":0,"fiber":0,"salt":0}'
      : '食事写真に写っている料理・分量を分析しJSONのみで返答してください。{"foodName":"料理名","calories":0,"protein":0,"fat":0,"carbs":0,"sugar":0,"fiber":0,"salt":0}';

    const data = await callGeminiWithFallback(apiKey, {
      contents: [{ parts: [{ text: promptText }, { inline_data: { mime_type: mimeType, data: base64Data } }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
    });

    const text = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0].text) || '{}';
    const parsed = JSON.parse(text);
    const saved = commitMealRecord(capturedDate, capturedMealType, parsed, resizedDataUrl);
    showAppToast('完了: ' + formatDisplayDate(capturedDate) + '「' + capturedMealType + '」に『' + saved.foodName + '』(' + saved.calories + 'kcal)を登録しました', 'success');
  } catch (err) {
    showAppToast('解析エラー: ' + err.message, 'error');
  } finally {
    pendingBackgroundTasks = pendingBackgroundTasks.filter(function (t) { return t.id !== taskId; });
    updatePendingBadge();
  }
}

async function analyzeFoodTextWithGemini(queryText) {
  const cleaned = (queryText || '').trim();
  if (!cleaned) {
    showAppToast('料理名や食べた内容を入力してください', 'error');
    return;
  }

  const capturedDate = selectedDate;
  const capturedMealType = selectedMealType;
  document.getElementById('food-text-query').value = '';

  const apiKey = (localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || '').trim();
  if (!apiKey) {
    const matched = LOCAL_QUICK_FOODS.find(function (item) {
      return item.keywords.some(function (kw) { return cleaned.indexOf(kw) !== -1; });
    });
    if (matched) {
      const saved = commitMealRecord(capturedDate, capturedMealType, matched, null);
      showAppToast(formatDisplayDate(capturedDate) + '「' + capturedMealType + '」に『' + saved.foodName + '』を登録しました', 'success');
      return;
    }
    showAppToast('Gemini APIキーが未設定です。設定画面から登録してください。', 'error');
    return;
  }

  const taskId = 'task_' + Date.now() + '_' + Math.floor(Math.random() * 100);
  pendingBackgroundTasks.push({ id: taskId, date: capturedDate, mealType: capturedMealType, label: cleaned });
  updatePendingBadge();
  showAppToast(formatDisplayDate(capturedDate) + '「' + capturedMealType + '」に『' + cleaned + '』を検索中（移動OK）', 'pending');

  try {
    const promptText = '日本の管理栄養士AIとして、食べた料理「' + cleaned + '」の標準的な合計栄養素を推定しJSONのみで返答してください。{"foodName":"料理名（分量含む）","calories":0,"protein":0,"fat":0,"carbs":0,"sugar":0,"fiber":0,"salt":0}';
    const data = await callGeminiWithFallback(apiKey, {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
    });
    const text = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0].text) || '{}';
    const parsed = JSON.parse(text);
    const saved = commitMealRecord(capturedDate, capturedMealType, parsed, null);
    showAppToast('完了: ' + formatDisplayDate(capturedDate) + '「' + capturedMealType + '」に『' + saved.foodName + '』(' + saved.calories + 'kcal)を登録しました', 'success');
  } catch (err) {
    showAppToast('検索エラー: ' + err.message, 'error');
  } finally {
    pendingBackgroundTasks = pendingBackgroundTasks.filter(function (t) { return t.id !== taskId; });
    updatePendingBadge();
  }
}

document.getElementById('analyze-text-btn').addEventListener('click', function () {
  analyzeFoodTextWithGemini(document.getElementById('food-text-query').value);
});

document.querySelectorAll('.quick-text-chip').forEach(function (chip) {
  chip.addEventListener('click', function () {
    analyzeFoodTextWithGemini(chip.getAttribute('data-query'));
  });
});

// サンプル・バーコード用の結果カード表示と手動保存
function populateAnalysisResult(data) {
  currentAnalysisBase = {
    foodName: data.foodName || '食事メニュー',
    calories: Number(data.calories) || 0,
    protein: Number(data.protein) || 0,
    fat: Number(data.fat) || 0,
    carbs: Number(data.carbs) || 0,
    sugar: data.sugar !== undefined ? Number(data.sugar) : Math.round((Number(data.carbs) || 0) * 0.85 * 10) / 10,
    fiber: Number(data.fiber) || 0,
    salt: Number(data.salt) || 0,
    items: Array.isArray(data.items) ? data.items : [],
    advice: data.advice || '栄養バランスを意識して記録を続けましょう。',
    sourceLabel: data.sourceLabel || ''
  };
  const badge = document.getElementById('res-source-badge');
  badge.textContent = currentAnalysisBase.sourceLabel;
  badge.classList.toggle('hidden', !currentAnalysisBase.sourceLabel);
  document.getElementById('portion-multiplier').value = '1';
  document.getElementById('res-food-name').value = currentAnalysisBase.foodName;
  applyMultiplier(1);
  document.getElementById('res-items-tags').innerHTML = currentAnalysisBase.items.map(function (i) {
    return '<span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">' + escapeHtml(i) + '</span>';
  }).join('');
  document.getElementById('res-advice').textContent = currentAnalysisBase.advice;
  document.getElementById('analysis-result-card').classList.remove('hidden');
}

function applyMultiplier(mult) {
  if (!currentAnalysisBase) return;
  document.getElementById('res-calories').value = Math.round(currentAnalysisBase.calories * mult);
  document.getElementById('res-protein').value = (currentAnalysisBase.protein * mult).toFixed(1);
  document.getElementById('res-fat').value = (currentAnalysisBase.fat * mult).toFixed(1);
  document.getElementById('res-carbs').value = (currentAnalysisBase.carbs * mult).toFixed(1);
  document.getElementById('res-sugar').value = (currentAnalysisBase.sugar * mult).toFixed(1);
  document.getElementById('res-fiber').value = (currentAnalysisBase.fiber * mult).toFixed(1);
  document.getElementById('res-salt').value = (currentAnalysisBase.salt * mult).toFixed(1);
}

document.getElementById('portion-multiplier').addEventListener('change', function (e) { applyMultiplier(Number(e.target.value)); });
document.querySelectorAll('.sample-btn').forEach(function (btn) {
  btn.addEventListener('click', function () {
    const sample = SAMPLE_MEALS[btn.getAttribute('data-sample')];
    if (sample) populateAnalysisResult(sample);
  });
});

document.getElementById('save-meal-btn').addEventListener('click', function () {
  const data = {
    foodName: document.getElementById('res-food-name').value,
    calories: document.getElementById('res-calories').value,
    protein: document.getElementById('res-protein').value,
    fat: document.getElementById('res-fat').value,
    carbs: document.getElementById('res-carbs').value,
    sugar: document.getElementById('res-sugar').value,
    fiber: document.getElementById('res-fiber').value,
    salt: document.getElementById('res-salt').value
  };
  const saved = commitMealRecord(selectedDate, selectedMealType, data, currentPreviewDataUrl);
  if (document.getElementById('also-save-favorite-chk').checked) addMealToFavorites(saved);
  resetScanner();
  showAppToast(saved.foodName + ' を記録しました', 'success');
});

// Google Health 体重同期
function upsertWeightEntry(dateStr, weightKg) {
  const rounded = Math.round(Number(weightKg) * 10) / 10;
  const idx = weightHistory.findIndex(function (w) { return w.date === dateStr; });
  if (idx >= 0) weightHistory[idx].weight = rounded;
  else weightHistory.push({ date: dateStr, weight: rounded });
  weightHistory.sort(function (a, b) { return a.date.localeCompare(b.date); });
  weightHistory = weightHistory.slice(-60);
}

function recordWeightPoint(weightKg, sourceName, dateStrOverride) {
  const rounded = Math.round(Number(weightKg) * 10) / 10;
  upsertWeightEntry(dateStrOverride || getTodayStr(), rounded);
  saveWeightHistory();
  userProfile.weight = rounded;
  const now = new Date();
  userProfile.lastSyncedAt = (now.getMonth() + 1) + '/' + now.getDate() + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  userProfile.syncSource = sourceName;
  saveProfile();

  const updated = calculateTDEEData(userProfile);
  dailyGoals = { calories: updated.targetCalories, protein: updated.protein, fat: updated.fat, carbs: updated.carbs, sugar: updated.sugar, fiber: updated.fiber, salt: updated.salt };
  saveGoals();

  document.getElementById('prof-weight').value = rounded;
  updateTDEEPreviewInModal();
  renderWeightHistory();
  refreshAllViews();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
}

function renderWeightHistory() {
  const box = document.getElementById('weight-history-box');
  const recent = weightHistory.slice(-10);
  if (recent.length === 0) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const weights = recent.map(function (w) { return w.weight; });
  const minW = Math.min.apply(null, weights) - 0.5;
  const maxW = Math.max.apply(null, weights) + 0.5;
  const range = Math.max(1, maxW - minW);
  document.getElementById('weight-diff-badge').textContent = recent.length >= 2
    ? (((recent[recent.length - 1].weight - recent[0].weight) > 0 ? '+' : '') + (recent[recent.length - 1].weight - recent[0].weight).toFixed(1) + ' kg')
    : (recent[0].weight.toFixed(1) + ' kg');
  document.getElementById('weight-sparkline').innerHTML = recent.map(function (pt) {
    const hPct = Math.max(20, Math.round(((pt.weight - minW) / range) * 100));
    return '<div class="flex-1 flex flex-col items-center gap-0.5"><span class="text-[9px] font-bold text-slate-600">' + pt.weight.toFixed(1) + '</span><div class="w-full bg-emerald-500/85 rounded-t" style="height:' + (hPct * 0.34) + 'px"></div></div>';
  }).join('');
}

async function syncFromGoogleFit() {
  const clientId = (localStorage.getItem(STORAGE_KEYS.GOOGLE_CLIENT_ID) || '').trim();
  const statusBadge = document.getElementById('modal-health-status');
  if (!clientId) {
    openProfileModal();
    statusBadge.textContent = 'OAuth未設定';
    alert('Google Cloud OAuth クライアントIDを設定画面から登録してください。');
    return;
  }
  if (!window.google || !google.accounts || !google.accounts.oauth2) {
    alert('Google認証ライブラリの読み込み中です。数秒後にお試しください。');
    return;
  }
  statusBadge.textContent = 'Google認証中...';
  const tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: 'https://www.googleapis.com/auth/fitness.body.read',
    callback: async function (tokenResponse) {
      if (tokenResponse.error) { statusBadge.textContent = '認証エラー'; return; }
      try {
        const endNs = Date.now() * 1000000;
        const startNs = (Date.now() - 30 * 24 * 60 * 60 * 1000) * 1000000;
        const res = await fetch('https://www.googleapis.com/fitness/v1/users/me/dataSources/derived:com.google.weight:com.google.android.gms:merge_weight/datasets/' + startNs + '-' + endNs, {
          headers: { Authorization: 'Bearer ' + tokenResponse.access_token }
        });
        const data = await res.json();
        const points = data.point || [];
        if (points.length === 0) { statusBadge.textContent = '記録なし'; return; }
        points.forEach(function (pt) {
          const dt = new Date(Math.floor(Number(pt.endTimeNanos || pt.startTimeNanos) / 1000000));
          const dStr = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
          upsertWeightEntry(dStr, pt.value[0].fpVal);
        });
        const latest = points[points.length - 1];
        const latestDt = new Date(Math.floor(Number(latest.endTimeNanos || latest.startTimeNanos) / 1000000));
        const latestDateStr = latestDt.getFullYear() + '-' + String(latestDt.getMonth() + 1).padStart(2, '0') + '-' + String(latestDt.getDate()).padStart(2, '0');
        recordWeightPoint(latest.value[0].fpVal, 'Google Health', latestDateStr);
        statusBadge.textContent = '同期完了 (' + Number(latest.value[0].fpVal).toFixed(1) + 'kg)';
      } catch (err) {
        statusBadge.textContent = '取得失敗';
      }
    }
  });
  tokenClient.requestAccessToken();
}

function runDemoHealthSync() {
  const cur = Number(userProfile.weight) || 100.0;
  const sim = Math.max(40, Math.round((cur - 0.3) * 10) / 10);
  recordWeightPoint(sim, 'Demo', getTodayStr());
  document.getElementById('modal-health-status').textContent = '同期完了 (' + sim.toFixed(1) + 'kg)';
}

// モーダル制御
const profileModal = document.getElementById('profile-modal');
const goalsModal = document.getElementById('goals-modal');
const settingsModal = document.getElementById('settings-modal');

function getFormProfileValues() {
  return Object.assign({}, userProfile, {
    gender: document.getElementById('prof-gender').value,
    age: Number(document.getElementById('prof-age').value) || 44,
    height: Number(document.getElementById('prof-height').value) || 175,
    weight: Number(document.getElementById('prof-weight').value) || 100,
    activity: Number(document.getElementById('prof-activity').value) || 1.725,
    goalMode: Number(document.getElementById('prof-goal-mode').value) || 0
  });
}

function updateTDEEPreviewInModal() {
  const calc = calculateTDEEData(getFormProfileValues());
  document.getElementById('calc-bmr-preview').textContent = calc.bmr.toLocaleString();
  document.getElementById('calc-tdee-preview').textContent = calc.tdee.toLocaleString();
  document.getElementById('calc-target-cal-preview').textContent = calc.targetCalories.toLocaleString();
  document.getElementById('calc-macro-preview').textContent = 'P: ' + calc.protein + 'g / F: ' + calc.fat + 'g / C: ' + calc.carbs + 'g';
}

function openProfileModal() {
  document.getElementById('prof-gender').value = userProfile.gender;
  document.getElementById('prof-age').value = userProfile.age;
  document.getElementById('prof-height').value = userProfile.height;
  document.getElementById('prof-weight').value = userProfile.weight;
  document.getElementById('prof-activity').value = String(userProfile.activity);
  document.getElementById('prof-goal-mode').value = String(userProfile.goalMode);
  updateTDEEPreviewInModal();
  renderWeightHistory();
  profileModal.classList.remove('hidden');
}

function openGoalsModal() {
  document.getElementById('goal-cal-input').value = dailyGoals.calories;
  document.getElementById('goal-p-input').value = dailyGoals.protein;
  document.getElementById('goal-f-input').value = dailyGoals.fat;
  document.getElementById('goal-c-input').value = dailyGoals.carbs;
  document.getElementById('goal-sugar-input').value = dailyGoals.sugar || 300;
  document.getElementById('goal-fiber-input').value = dailyGoals.fiber || 21;
  document.getElementById('goal-salt-input').value = dailyGoals.salt || 7.5;
  goalsModal.classList.remove('hidden');
}

window.openSettingsModal = function () {
  document.getElementById('gemini-api-key-input').value = localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || '';
  document.getElementById('google-client-id-input').value = localStorage.getItem(STORAGE_KEYS.GOOGLE_CLIENT_ID) || '';
  document.getElementById('current-origin-display').textContent = window.location.origin;
  settingsModal.classList.remove('hidden');
};

document.getElementById('open-profile-btn').addEventListener('click', openProfileModal);
document.getElementById('banner-edit-profile-btn').addEventListener('click', openProfileModal);
document.getElementById('close-profile-btn').addEventListener('click', function () { profileModal.classList.add('hidden'); });
document.getElementById('open-goals-btn').addEventListener('click', openGoalsModal);
document.getElementById('close-goals-btn').addEventListener('click', function () { goalsModal.classList.add('hidden'); });
document.getElementById('open-settings-btn').addEventListener('click', openSettingsModal);
document.getElementById('close-settings-btn').addEventListener('click', function () { settingsModal.classList.add('hidden'); });

['prof-gender', 'prof-age', 'prof-height', 'prof-weight', 'prof-activity', 'prof-goal-mode'].forEach(function (id) {
  document.getElementById(id).addEventListener('input', updateTDEEPreviewInModal);
  document.getElementById(id).addEventListener('change', updateTDEEPreviewInModal);
});

document.getElementById('apply-tdee-goals-btn').addEventListener('click', function () {
  userProfile = getFormProfileValues();
  upsertWeightEntry(getTodayStr(), userProfile.weight);
  saveWeightHistory();
  saveProfile();
  const calc = calculateTDEEData(userProfile);
  dailyGoals = { calories: calc.targetCalories, protein: calc.protein, fat: calc.fat, carbs: calc.carbs, sugar: calc.sugar, fiber: calc.fiber, salt: calc.salt };
  saveGoals();
  profileModal.classList.add('hidden');
  refreshAllViews();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
});

document.getElementById('profile-form').addEventListener('submit', function (e) {
  e.preventDefault();
  userProfile = getFormProfileValues();
  upsertWeightEntry(getTodayStr(), userProfile.weight);
  saveWeightHistory();
  saveProfile();
  profileModal.classList.add('hidden');
  refreshAllViews();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
});

document.getElementById('recalc-from-tdee-btn').addEventListener('click', function () {
  const calc = calculateTDEEData(userProfile);
  document.getElementById('goal-cal-input').value = calc.targetCalories;
  document.getElementById('goal-p-input').value = calc.protein;
  document.getElementById('goal-f-input').value = calc.fat;
  document.getElementById('goal-c-input').value = calc.carbs;
  document.getElementById('goal-sugar-input').value = calc.sugar;
  document.getElementById('goal-fiber-input').value = calc.fiber;
  document.getElementById('goal-salt-input').value = calc.salt;
});

document.getElementById('goals-form').addEventListener('submit', function (e) {
  e.preventDefault();
  dailyGoals = {
    calories: Number(document.getElementById('goal-cal-input').value) || 2500,
    protein: Number(document.getElementById('goal-p-input').value) || 150,
    fat: Number(document.getElementById('goal-f-input').value) || 56,
    carbs: Number(document.getElementById('goal-c-input').value) || 350,
    sugar: Number(document.getElementById('goal-sugar-input').value) || 300,
    fiber: Number(document.getElementById('goal-fiber-input').value) || 21,
    salt: Number(document.getElementById('goal-salt-input').value) || 7.5
  };
  saveGoals();
  goalsModal.classList.add('hidden');
  refreshAllViews();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
});

document.getElementById('settings-form').addEventListener('submit', function (e) {
  e.preventDefault();
  localStorage.setItem(STORAGE_KEYS.GEMINI_KEY, document.getElementById('gemini-api-key-input').value.trim());
  localStorage.setItem(STORAGE_KEYS.GOOGLE_CLIENT_ID, document.getElementById('google-client-id-input').value.trim());
  localStorage.removeItem(STORAGE_KEYS.MODELS_CACHE);
  checkApiKeyStatus();
  settingsModal.classList.add('hidden');
});

document.getElementById('connect-google-health-btn').addEventListener('click', syncFromGoogleFit);
document.getElementById('quick-sync-health-btn').addEventListener('click', syncFromGoogleFit);
document.getElementById('demo-health-sync-btn').addEventListener('click', runDemoHealthSync);

document.querySelectorAll('.meal-tab').forEach(function (tab) {
  tab.addEventListener('click', function () {
    selectedMealType = tab.getAttribute('data-meal');
    document.querySelectorAll('.meal-tab').forEach(function (t) { t.className = 'meal-tab py-1.5 rounded-lg text-slate-600 transition'; });
    tab.className = 'meal-tab py-1.5 rounded-lg bg-white text-emerald-700 shadow-xs transition';
    renderFavorites();
  });
});

document.getElementById('prev-day-btn').addEventListener('click', function () { selectedDate = shiftDate(selectedDate, -7); refreshAllViews(); });
document.getElementById('next-day-btn').addEventListener('click', function () { selectedDate = shiftDate(selectedDate, 7); refreshAllViews(); });
document.getElementById('today-btn').addEventListener('click', function () { selectedDate = getTodayStr(); refreshAllViews(); });

initPWA();
checkApiKeyStatus();
renderFavorites();
refreshAllViews();
