// =========================================================
// js/app.js : PWA初期化・4モード解析・バーコード・Google Fit・UIイベント
// =========================================================

let barcodeStream = null;
let barcodeScanTimer = null;
let html5QrScanner = null;
let deferredInstallPrompt = null;

function initPWA() {
  const createIconDataUrl = (size) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#10b981');
    grad.addColorStop(1, '#0d9488');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = size * 0.065;
    ctx.strokeRect(size * 0.22, size * 0.3, size * 0.56, size * 0.42);
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.51, size * 0.13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(size * 0.36, size * 0.22, size * 0.28, size * 0.08);
    return canvas.toDataURL('image/png');
  };

  const icon192 = createIconDataUrl(192);
  document.getElementById('pwa-apple-icon').href = icon192;
  document.getElementById('pwa-favicon').href = icon192;

  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }
}

window.addEventListener('beforeinstallprompt', (e) => {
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
document.getElementById('dismiss-install-btn').addEventListener('click', () => {
  document.getElementById('install-banner').classList.add('hidden');
});

function checkApiKeyStatus() {
  const key = (localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || '').trim();
  const warningBar = document.getElementById('api-key-warning-bar');
  const dot = document.getElementById('api-key-alert-dot');
  if (!key) {
    warningBar.classList.remove('hidden');
    dot.classList.remove('hidden');
  } else {
    warningBar.classList.add('hidden');
    dot.classList.add('hidden');
  }
}

function switchMainView(viewName) {
  stopBarcodeCamera();
  activeView = viewName;
  const dailyView = document.getElementById('daily-view');
  const trendsView = document.getElementById('trends-view');
  const tabDaily = document.getElementById('nav-tab-daily');
  const tabTrends = document.getElementById('nav-tab-trends');
  const dateControls = document.getElementById('date-nav-controls');

  if (viewName === 'daily') {
    dailyView.classList.remove('hidden');
    trendsView.classList.add('hidden');
    dateControls.classList.remove('hidden');
    tabDaily.className = 'px-3.5 py-1.5 rounded-lg bg-white text-slate-900 shadow-2xs transition flex items-center gap-1.5';
    tabTrends.className = 'px-3.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition flex items-center gap-1.5';
    renderDashboard();
  } else {
    dailyView.classList.add('hidden');
    trendsView.classList.remove('hidden');
    dateControls.classList.add('hidden');
    tabTrends.className = 'px-3.5 py-1.5 rounded-lg bg-white text-slate-900 shadow-2xs transition flex items-center gap-1.5';
    tabDaily.className = 'px-3.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition flex items-center gap-1.5';
    renderTrendsView();
  }
}

document.getElementById('nav-tab-daily').addEventListener('click', () => switchMainView('daily'));
document.getElementById('nav-tab-trends').addEventListener('click', () => switchMainView('trends'));

document.getElementById('range-7d-btn').addEventListener('click', () => {
  trendRangeDays = 7;
  document.getElementById('range-7d-btn').className = 'px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white shadow-2xs transition';
  document.getElementById('range-30d-btn').className = 'px-3.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition';
  renderTrendsView();
});

document.getElementById('range-30d-btn').addEventListener('click', () => {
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
      '<button type="button" onclick="removeFavorite(\'' + fav.id + '\')" class="px-2 py-1 text-slate-400 hover:text-rose-600 hover:bg-amber-100/50 text-[10px] transition" title="定番から削除">✕</button>' +
    '</div>';
  }).join('');
}

function addMealToFavorites(mealObj) {
  const normalizedName = (mealObj.foodName || '').trim();
  if (!normalizedName) return;
  const existingIdx = favoriteMeals.findIndex(f => f.foodName === normalizedName);
  const favEntry = {
    id: existingIdx >= 0 ? favoriteMeals[existingIdx].id : 'fav_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    foodName: normalizedName,
    calories: Number(mealObj.calories) || 0,
    protein: Number(mealObj.protein) || 0,
    fat: Number(mealObj.fat) || 0,
    carbs: Number(mealObj.carbs) || 0,
    sugar: Number(mealObj.sugar) || 0,
    fiber: Number(mealObj.fiber) || 0,
    salt: Number(mealObj.salt) || 0
  };
  if (existingIdx >= 0) favoriteMeals[existingIdx] = favEntry;
  else favoriteMeals.unshift(favEntry);
  saveFavorites();
  renderFavorites();
  renderDashboard();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
}

window.addLoggedMealToFavorite = function (mealId) {
  const target = (mealLogs[selectedDate] || []).find(m => m.id === mealId);
  if (target) addMealToFavorites(target);
};

window.removeFavorite = function (favId) {
  favoriteMeals = favoriteMeals.filter(f => f.id !== favId);
  saveFavorites();
  renderFavorites();
  renderDashboard();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
};

window.quickLogFavorite = function (favId) {
  const fav = favoriteMeals.find(f => f.id === favId);
  if (!fav) return;
  const now = new Date();
  const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const entry = {
    id: 'meal_' + Date.now(),
    mealType: selectedMealType,
    time: timeStr,
    foodName: fav.foodName,
    calories: fav.calories,
    protein: fav.protein,
    fat: fav.fat,
    carbs: fav.carbs,
    sugar: fav.sugar,
    fiber: fav.fiber,
    salt: fav.salt,
    image: null
  };
  if (!mealLogs[selectedDate]) mealLogs[selectedDate] = [];
  mealLogs[selectedDate].unshift(entry);
  saveLogs();
  renderDashboard();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
};

window.deleteMeal = function (id) {
  if (!mealLogs[selectedDate]) return;
  mealLogs[selectedDate] = mealLogs[selectedDate].filter(m => m.id !== id);
  saveLogs();
  renderDashboard();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
};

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
  Object.keys(modeBtns).forEach(k => {
    if (k === mode) {
      modeBtns[k].className = 'py-1.5 px-1 rounded-lg bg-emerald-600 text-white shadow-2xs transition text-center';
      modePanels[k].classList.remove('hidden');
    } else {
      modeBtns[k].className = 'py-1.5 px-1 rounded-lg text-emerald-800 hover:bg-white/70 transition text-center';
      modePanels[k].classList.add('hidden');
    }
  });
  document.getElementById('analysis-error').classList.add('hidden');
}

modeBtns.photo.addEventListener('click', () => switchInputMode('photo'));
modeBtns.barcode.addEventListener('click', () => switchInputMode('barcode'));
modeBtns.label.addEventListener('click', () => switchInputMode('label'));
modeBtns.text.addEventListener('click', () => switchInputMode('text'));

// バーコードスキャン
function stopBarcodeCamera() {
  if (barcodeScanTimer) { clearInterval(barcodeScanTimer); barcodeScanTimer = null; }
  if (barcodeStream) { barcodeStream.getTracks().forEach(t => t.stop()); barcodeStream = null; }
  if (html5QrScanner) {
    try { html5QrScanner.stop().then(() => html5QrScanner.clear()).catch(() => {}); } catch (e) {}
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

  const box = document.getElementById('barcode-camera-box');
  const video = document.getElementById('barcode-video');
  const hintEl = document.getElementById('barcode-scan-hint');
  box.classList.remove('hidden');

  if ('BarcodeDetector' in window) {
    try {
      const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
      barcodeStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      video.srcObject = barcodeStream;
      await video.play();
      hintEl.textContent = 'バーコードを枠内に合わせてください...';
      barcodeScanTimer = setInterval(async () => {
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
        async (decodedText) => {
          const code = decodedText.trim();
          stopBarcodeCamera();
          document.getElementById('jan-code-input').value = code;
          await lookupBarcodeProduct(code);
        },
        () => {}
      );
      return;
    } catch (err) {
      stopBarcodeCamera();
      errEl.textContent = 'カメラの起動に失敗しました。カメラ権限を許可するか、「画像から読取」またはJANコード手入力をお試しください。';
      errEl.classList.remove('hidden');
      return;
    }
  }

  stopBarcodeCamera();
  errEl.textContent = 'お使いのブラウザはライブバーコード検出に未対応です。「画像から読取」またはJANコード手入力をご利用ください。';
  errEl.classList.remove('hidden');
}

document.getElementById('start-barcode-cam-btn').addEventListener('click', startBarcodeCamera);
document.getElementById('stop-barcode-cam-btn').addEventListener('click', stopBarcodeCamera);
document.getElementById('barcode-photo-btn').addEventListener('click', () => document.getElementById('barcode-file-input').click());

document.getElementById('barcode-file-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const errEl = document.getElementById('analysis-error');
  errEl.classList.add('hidden');

  if ('BarcodeDetector' in window) {
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
      const codes = await detector.detect(bitmap);
      if (codes && codes.length > 0 && codes[0].rawValue) {
        const code = codes[0].rawValue.trim();
        document.getElementById('jan-code-input').value = code;
        await lookupBarcodeProduct(code);
        return;
      }
    } catch (err) {}
  }

  const apiKey = (localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || '').trim();
  if (!apiKey) {
    errEl.textContent = 'バーコードを読み取れませんでした。数字を下のJANコード欄に直接入力して検索してください。';
    errEl.classList.remove('hidden');
    return;
  }
  const dataUrl = await resizeImageToDataUrl(file, 960);
  await analyzeBarcodeOrPackageImageWithGemini(dataUrl);
});

document.getElementById('lookup-jan-btn').addEventListener('click', () => {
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
  currentPreviewDataUrl = null;

  if (barcodeCache[cleaned]) {
    populateAnalysisResult(barcodeCache[cleaned]);
    return;
  }

  const lookupBtn = document.getElementById('lookup-jan-btn');
  lookupBtn.disabled = true;
  lookupBtn.textContent = '検索中...';

  try {
    const offRes = await fetch('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(cleaned) + '.json');
    let foundProduct = null;

    if (offRes.ok) {
      const offData = await offRes.json();
      if (offData.status === 1 && offData.product) {
        const p = offData.product;
        const n = p.nutriments || {};
        const name = p.product_name_ja || p.product_name || p.generic_name || '';
        const hasServing = n['energy-kcal_serving'] !== undefined || n['proteins_serving'] !== undefined;
        const suffix = hasServing ? '_serving' : '_100g';
        const unitLabel = hasServing ? (p.serving_size || '1食分') : '100gあたり';

        const kcal = Number(n['energy-kcal' + suffix] || (n['energy' + suffix] ? Number(n['energy' + suffix]) / 4.184 : 0));
        const prot = Number(n['proteins' + suffix] || 0);
        const fat = Number(n['fat' + suffix] || 0);
        const carbs = Number(n['carbohydrates' + suffix] || 0);
        const sugar = Number(n['sugars' + suffix] || Math.round(carbs * 0.85 * 10) / 10);
        const fiber = Number(n['fiber' + suffix] || 0);
        const salt = Number(n['salt' + suffix] || (n['sodium' + suffix] ? Number(n['sodium' + suffix]) * 2.54 : 0));

        if (name && (kcal > 0 || prot > 0 || carbs > 0)) {
          foundProduct = {
            foodName: name + '（' + unitLabel + '）',
            calories: Math.round(kcal),
            protein: Math.round(prot * 10) / 10,
            fat: Math.round(fat * 10) / 10,
            carbs: Math.round(carbs * 10) / 10,
            sugar: Math.round(sugar * 10) / 10,
            fiber: Math.round(fiber * 10) / 10,
            salt: Math.round(salt * 100) / 100,
            items: ['JAN: ' + cleaned, '基準量: ' + unitLabel],
            advice: 'バーコードデータベース（Open Food Facts）から栄養成分を取得しました。食べた量に合わせて倍率を調整してください。',
            sourceLabel: 'JAN DB'
          };
        }
      }
    }

    if (foundProduct) {
      barcodeCache[cleaned] = foundProduct;
      saveBarcodeCache();
      populateAnalysisResult(foundProduct);
      return;
    }

    const apiKey = (localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || '').trim();
    if (!apiKey) {
      errEl.innerHTML = 'JANコード <b>' + escapeHtml(cleaned) + '</b> はオープンDBに未登録でした。「成分表ラベル」タブからパッケージ裏面の栄養成分表示を撮影すると正確に読み取れます。';
      errEl.classList.remove('hidden');
      return;
    }

    const promptText = [
      'あなたは日本の食品・栄養データベースAIです。日本のJANコード（バーコード番号）「' + cleaned + '」に該当する市販食品・飲料・プロテイン・コンビニ商品を特定し、1個（または1食分）あたりの標準的な栄養成分表示を以下のJSON形式のみで返答してください。もし特定できない場合は foodName に "未特定商品 (JAN: ' + cleaned + ')" と入れてください。',
      '{"foodName":"メーカー名・商品名（1個/1食あたり）","calories":0,"protein":0,"fat":0,"carbs":0,"sugar":0,"fiber":0,"salt":0,"items":["JAN: ' + cleaned + '"],"advice":"アドバイス"}'
    ].join('\n');

    const data = await callGeminiWithFallback(
      apiKey,
      { contents: [{ parts: [{ text: promptText }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.1 } },
      function () { lookupBtn.textContent = '再試行中...'; }
    );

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

async function analyzeBarcodeOrPackageImageWithGemini(dataUrl) {
  const apiKey = (localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || '').trim();
  const errEl = document.getElementById('analysis-error');
  try {
    const base64Data = dataUrl.split(',')[1];
    const mimeType = dataUrl.substring(dataUrl.indexOf(':') + 1, dataUrl.indexOf(';'));
    const promptText = [
      'この画像に写っているバーコード番号（JANコード）または商品パッケージから商品を特定し、1個（1食）あたりの栄養成分をJSONのみで返答してください。',
      '{"foodName":"商品名","calories":0,"protein":0,"fat":0,"carbs":0,"sugar":0,"fiber":0,"salt":0,"items":["パッケージ読取"],"advice":"アドバイス"}'
    ].join('\n');

    const data = await callGeminiWithFallback(apiKey, {
      contents: [{ parts: [{ text: promptText }, { inline_data: { mime_type: mimeType, data: base64Data } }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
    });
    const text = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0].text) || '{}';
    const parsed = JSON.parse(text);
    parsed.sourceLabel = 'JAN画像';
    populateAnalysisResult(parsed);
  } catch (err) {
    errEl.textContent = 'バーコード画像解析エラー: ' + err.message;
    errEl.classList.remove('hidden');
  }
}

// 料理写真 ＆ 成分表ラベルOCR
const photoInput = document.getElementById('photo-input');
const cameraInput = document.getElementById('camera-input');
const labelCameraInput = document.getElementById('label-camera-input');
const labelFileInput = document.getElementById('label-file-input');

document.getElementById('trigger-camera-btn').addEventListener('click', (e) => { e.stopPropagation(); cameraInput.click(); });
document.getElementById('trigger-file-btn').addEventListener('click', (e) => { e.stopPropagation(); photoInput.click(); });
document.getElementById('drop-zone').addEventListener('click', () => { if (!currentPreviewDataUrl) photoInput.click(); });
document.getElementById('trigger-label-cam-btn').addEventListener('click', () => labelCameraInput.click());
document.getElementById('trigger-label-file-btn').addEventListener('click', () => labelFileInput.click());

photoInput.addEventListener('change', (e) => handleImageFile(e.target.files[0], 'meal'));
cameraInput.addEventListener('change', (e) => handleImageFile(e.target.files[0], 'meal'));
labelCameraInput.addEventListener('change', (e) => handleImageFile(e.target.files[0], 'label'));
labelFileInput.addEventListener('change', (e) => handleImageFile(e.target.files[0], 'label'));

document.getElementById('clear-image-btn').addEventListener('click', (e) => { e.stopPropagation(); resetScanner(); });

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

async function handleImageFile(file, scanKind) {
  if (!file) return;
  const resizedDataUrl = await resizeImageToDataUrl(file, 1024);
  currentPreviewDataUrl = resizedDataUrl;

  switchInputMode('photo');
  document.getElementById('food-preview').src = resizedDataUrl;
  document.getElementById('upload-placeholder').classList.add('hidden');
  document.getElementById('preview-wrapper').classList.remove('hidden');
  document.getElementById('analysis-error').classList.add('hidden');
  document.getElementById('analysis-result-card').classList.add('hidden');

  await analyzeImageWithGemini(resizedDataUrl, scanKind);
}

function resizeImageToDataUrl(file, maxDim) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width, height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) { height = Math.round((height * maxDim) / width); width = maxDim; }
          else { width = Math.round((width * maxDim) / height); height = maxDim; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function analyzeImageWithGemini(dataUrl, scanKind) {
  const apiKey = (localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || '').trim();
  const errEl = document.getElementById('analysis-error');
  if (!apiKey) {
    errEl.innerHTML = '<b>Gemini APIキーが未設定です。</b>右上の「設定 / PWA」からAPIキーを登録すると画像・成分表ラベルのAI解析が有効になります。';
    errEl.classList.remove('hidden');
    return;
  }

  const overlay = document.getElementById('scanning-overlay');
  const statusText = document.getElementById('scanning-status-text');
  statusText.textContent = scanKind === 'label' ? '栄養成分表示ラベルの数値を読み取り中...' : 'AIが食材と栄養素を解析中...';
  overlay.classList.remove('hidden');

  try {
    const base64Data = dataUrl.split(',')[1];
    const mimeType = dataUrl.substring(dataUrl.indexOf(':') + 1, dataUrl.indexOf(';'));
    const promptText = scanKind === 'label'
      ? [
          'あなたは日本の食品表示OCR専門AIです。この画像に写っている「栄養成分表示」ラベルの表の数値を正確に読み取り、必ず以下のJSON形式のみで返答してください。',
          '・単位基準（1個あたり、1食分あたり、100gあたり等）を foodName のカッコ内に記載してください。',
          '・糖質と食物繊維が分かれて記載されておらず「炭水化物」のみの場合は、sugar に炭水化物と同じ値を入れ、fiber は 0 にしてください。',
          '{"foodName":"商品名または栄養成分表示（1個/1食あたり）","calories":0,"protein":0,"fat":0,"carbs":0,"sugar":0,"fiber":0,"salt":0,"items":["成分表OCR読取"],"advice":"アドバイス"}'
        ].join('\n')
      : [
          'あなたは日本の管理栄養士AIです。この食事写真に写っている料理・食材・おおよその分量を分析し、必ず以下のJSON形式のみで返答してください。',
          '{"foodName":"料理名（日本語）","calories":0,"protein":0,"fat":0,"carbs":0,"sugar":0,"fiber":0,"salt":0,"items":["食材1","食材2"],"advice":"アドバイス"}'
        ].join('\n');

    const data = await callGeminiWithFallback(
      apiKey,
      {
        contents: [{ parts: [{ text: promptText }, { inline_data: { mime_type: mimeType, data: base64Data } }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
      },
      function (msg) { statusText.textContent = msg; }
    );

    const text = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0].text) || '{}';
    const parsed = JSON.parse(text);
    parsed.sourceLabel = scanKind === 'label' ? '成分表OCR' : '写真AI';
    populateAnalysisResult(parsed);
  } catch (err) {
    errEl.textContent = '解析エラー: ' + err.message;
    errEl.classList.remove('hidden');
  } finally {
    overlay.classList.add('hidden');
  }
}

// テキストで料理検索
async function analyzeFoodTextWithGemini(queryText) {
  const cleaned = (queryText || '').trim();
  const errEl = document.getElementById('analysis-error');
  if (!cleaned) {
    errEl.textContent = '料理名や食べた内容を入力してください。';
    errEl.classList.remove('hidden');
    return;
  }

  errEl.classList.add('hidden');
  currentPreviewDataUrl = null;
  const apiKey = (localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || '').trim();

  if (!apiKey) {
    const matched = LOCAL_QUICK_FOODS.find(item => item.keywords.some(kw => cleaned.includes(kw)));
    if (matched) {
      populateAnalysisResult(matched);
      return;
    }
    errEl.innerHTML = '<b>Gemini APIキーが未設定です。</b>右上の「設定 / PWA」からAPIキーを登録すると、あらゆる料理名・外食メニューの栄養検索が可能になります。';
    errEl.classList.remove('hidden');
    return;
  }

  const btn = document.getElementById('analyze-text-btn');
  const btnLabel = document.getElementById('analyze-text-btn-label');
  btn.disabled = true;
  btnLabel.textContent = 'AIが栄養データを検索・計算中...';

  try {
    const promptText = [
      'あなたは日本の管理栄養士AIです。ユーザーが食べた料理・食品のテキスト記述「' + cleaned + '」について、日本の一般的な栄養成分表や外食・コンビニの標準的な栄養価をもとに合計栄養素を推定し、必ず以下のJSON形式のみで返答してください。',
      '{"foodName":"整理した料理名（分量含む）","calories":0,"protein":0,"fat":0,"carbs":0,"sugar":0,"fiber":0,"salt":0,"items":["内訳1","内訳2"],"advice":"アドバイス"}'
    ].join('\n');

    const data = await callGeminiWithFallback(
      apiKey,
      { contents: [{ parts: [{ text: promptText }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.2 } },
      function (msg) { btnLabel.textContent = msg; }
    );

    const text = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0].text) || '{}';
    const parsed = JSON.parse(text);
    parsed.sourceLabel = data._usedModel === 'gemini-3.8-flash-lite' ? 'テキストAI(Lite)' : 'テキストAI';
    populateAnalysisResult(parsed);
  } catch (err) {
    errEl.textContent = '検索エラー: ' + err.message;
    errEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btnLabel.textContent = 'AIで栄養素を調べる';
  }
}

document.getElementById('analyze-text-btn').addEventListener('click', () => {
  analyzeFoodTextWithGemini(document.getElementById('food-text-query').value);
});

document.querySelectorAll('.quick-text-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    const q = chip.dataset.query;
    document.getElementById('food-text-query').value = q;
    analyzeFoodTextWithGemini(q);
  });
});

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
  if (currentAnalysisBase.sourceLabel) {
    badge.textContent = currentAnalysisBase.sourceLabel;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }

  document.getElementById('portion-multiplier').value = '1';
  document.getElementById('res-food-name').value = currentAnalysisBase.foodName;
  applyMultiplier(1);

  document.getElementById('res-items-tags').innerHTML = currentAnalysisBase.items
    .map(item => '<span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">' + escapeHtml(item) + '</span>')
    .join('');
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

document.getElementById('portion-multiplier').addEventListener('change', (e) => applyMultiplier(Number(e.target.value)));

document.querySelectorAll('.sample-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const sample = SAMPLE_MEALS[btn.dataset.sample];
    if (!sample) return;
    currentPreviewDataUrl = null;
    document.getElementById('upload-placeholder').classList.remove('hidden');
    document.getElementById('preview-wrapper').classList.add('hidden');
    document.getElementById('analysis-error').classList.add('hidden');
    populateAnalysisResult(sample);
  });
});

document.getElementById('save-meal-btn').addEventListener('click', () => {
  const now = new Date();
  const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const entry = {
    id: 'meal_' + Date.now(),
    mealType: selectedMealType,
    time: timeStr,
    foodName: document.getElementById('res-food-name').value.trim() || '食事',
    calories: Number(document.getElementById('res-calories').value) || 0,
    protein: Number(document.getElementById('res-protein').value) || 0,
    fat: Number(document.getElementById('res-fat').value) || 0,
    carbs: Number(document.getElementById('res-carbs').value) || 0,
    sugar: Number(document.getElementById('res-sugar').value) || 0,
    fiber: Number(document.getElementById('res-fiber').value) || 0,
    salt: Number(document.getElementById('res-salt').value) || 0,
    image: currentPreviewDataUrl
  };

  if (!mealLogs[selectedDate]) mealLogs[selectedDate] = [];
  mealLogs[selectedDate].unshift(entry);
  saveLogs();

  if (document.getElementById('also-save-favorite-chk').checked) {
    addMealToFavorites(entry);
  }

  document.getElementById('food-text-query').value = '';
  document.getElementById('jan-code-input').value = '';
  renderDashboard();
  resetScanner();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
});

// Google Health / Fit OAuth 体重データ同期
function upsertWeightEntry(dateStr, weightKg) {
  const rounded = Math.round(Number(weightKg) * 10) / 10;
  const idx = weightHistory.findIndex(w => w.date === dateStr);
  if (idx >= 0) weightHistory[idx].weight = rounded;
  else weightHistory.push({ date: dateStr, weight: rounded });
  weightHistory.sort((a, b) => a.date.localeCompare(b.date));
  weightHistory = weightHistory.slice(-60);
}

function recordWeightPoint(weightKg, sourceName, dateStrOverride) {
  const rounded = Math.round(Number(weightKg) * 10) / 10;
  const targetDate = dateStrOverride || getTodayStr();
  upsertWeightEntry(targetDate, rounded);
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
  renderDashboard();
  if (activeView === 'trends') renderTrendsView();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
}

function renderWeightHistory() {
  const box = document.getElementById('weight-history-box');
  const spark = document.getElementById('weight-sparkline');
  const diffBadge = document.getElementById('weight-diff-badge');
  const recent = weightHistory.slice(-10);
  if (recent.length === 0) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  const weights = recent.map(w => w.weight);
  const minW = Math.min.apply(null, weights) - 0.5;
  const maxW = Math.max.apply(null, weights) + 0.5;
  const range = Math.max(1, maxW - minW);

  if (recent.length >= 2) {
    const diff = (recent[recent.length - 1].weight - recent[0].weight).toFixed(1);
    diffBadge.textContent = (diff > 0 ? '+' : '') + diff + ' kg';
  } else {
    diffBadge.textContent = recent[0].weight.toFixed(1) + ' kg';
  }

  spark.innerHTML = recent.map(pt => {
    const hPct = Math.max(20, Math.round(((pt.weight - minW) / range) * 100));
    return '<div class="flex-1 flex flex-col items-center gap-0.5" title="' + pt.date + ': ' + pt.weight + 'kg">' +
      '<span class="text-[9px] font-bold text-slate-600">' + pt.weight.toFixed(1) + '</span>' +
      '<div class="w-full bg-emerald-500/85 rounded-t" style="height: ' + (hPct * 0.34) + 'px"></div>' +
    '</div>';
  }).join('');
}

async function syncFromGoogleFit() {
  const clientId = (localStorage.getItem(STORAGE_KEYS.GOOGLE_CLIENT_ID) || '').trim();
  const statusBadge = document.getElementById('modal-health-status');

  if (!clientId) {
    openProfileModal();
    statusBadge.textContent = 'OAuth未設定';
    statusBadge.className = 'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800';
    alert('Google Healthから体重を自動取得するには、右上の設定ボタンからGoogle Cloud OAuth クライアントIDを登録してください。（「デモデータで同期テスト」は今すぐ試せます）');
    return;
  }

  if (!window.google || !google.accounts || !google.accounts.oauth2) {
    alert('Google認証ライブラリの読み込み中です。数秒後にもう一度お試しください。');
    return;
  }

  statusBadge.textContent = 'Google認証中...';
  const tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: 'https://www.googleapis.com/auth/fitness.body.read',
    callback: async (tokenResponse) => {
      if (tokenResponse.error) {
        statusBadge.textContent = '認証エラー';
        return;
      }
      try {
        statusBadge.textContent = '体重データ取得中...';
        const endTimeNs = Date.now() * 1000000;
        const startTimeNs = (Date.now() - 30 * 24 * 60 * 60 * 1000) * 1000000;
        const res = await fetch(
          'https://www.googleapis.com/fitness/v1/users/me/dataSources/derived:com.google.weight:com.google.android.gms:merge_weight/datasets/' + startTimeNs + '-' + endTimeNs,
          { headers: { Authorization: 'Bearer ' + tokenResponse.access_token } }
        );
        const data = await res.json();
        const points = data.point || [];
        if (points.length === 0) {
          statusBadge.textContent = '直近30日の記録なし';
          alert('Google Fit / Health に直近30日間の体重データが見つかりませんでした。');
          return;
        }
        points.forEach(pt => {
          const ms = Math.floor(Number(pt.endTimeNanos || pt.startTimeNanos) / 1000000);
          const dt = new Date(ms);
          const dStr = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
          upsertWeightEntry(dStr, pt.value[0].fpVal);
        });
        const latestPoint = points[points.length - 1];
        const latestKg = latestPoint.value[0].fpVal;
        const latestMs = Math.floor(Number(latestPoint.endTimeNanos || latestPoint.startTimeNanos) / 1000000);
        const latestDt = new Date(latestMs);
        const latestDateStr = latestDt.getFullYear() + '-' + String(latestDt.getMonth() + 1).padStart(2, '0') + '-' + String(latestDt.getDate()).padStart(2, '0');

        recordWeightPoint(latestKg, 'Google Health', latestDateStr);
        statusBadge.textContent = '同期完了 (' + latestKg.toFixed(1) + 'kg)';
        statusBadge.className = 'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800';
      } catch (err) {
        statusBadge.textContent = '取得失敗';
        alert('体重データの取得に失敗しました: ' + err.message);
      }
    }
  });
  tokenClient.requestAccessToken();
}

function runDemoHealthSync() {
  const current = Number(userProfile.weight) || 100.0;
  const simulated = Math.max(40, Math.round((current - 0.3) * 10) / 10);
  if (weightHistory.length < 3) {
    upsertWeightEntry(shiftDate(getTodayStr(), -6), Math.round((current + 1.1) * 10) / 10);
    upsertWeightEntry(shiftDate(getTodayStr(), -4), Math.round((current + 0.7) * 10) / 10);
    upsertWeightEntry(shiftDate(getTodayStr(), -2), Math.round((current + 0.3) * 10) / 10);
    upsertWeightEntry(shiftDate(getTodayStr(), -1), current);
  }
  recordWeightPoint(simulated, 'Google Health (Demo)', getTodayStr());
  const statusBadge = document.getElementById('modal-health-status');
  statusBadge.textContent = '同期完了 (' + simulated.toFixed(1) + 'kg)';
  statusBadge.className = 'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800';
}

// モーダル制御
const profileModal = document.getElementById('profile-modal');
const goalsModal = document.getElementById('goals-modal');
const settingsModal = document.getElementById('settings-modal');

function getFormProfileValues() {
  return {
    ...userProfile,
    gender: document.getElementById('prof-gender').value,
    age: Number(document.getElementById('prof-age').value) || 44,
    height: Number(document.getElementById('prof-height').value) || 175,
    weight: Number(document.getElementById('prof-weight').value) || 100,
    activity: Number(document.getElementById('prof-activity').value) || 1.725,
    goalMode: Number(document.getElementById('prof-goal-mode').value) || 0
  };
}

function updateTDEEPreviewInModal() {
  const calc = calculateTDEEData(getFormProfileValues());
  document.getElementById('calc-bmr-preview').textContent = calc.bmr.toLocaleString();
  document.getElementById('calc-tdee-preview').textContent = calc.tdee.toLocaleString();
  document.getElementById('calc-target-cal-preview').textContent = calc.targetCalories.toLocaleString();
  document.getElementById('calc-macro-preview').textContent = 'P: ' + calc.protein + 'g (体重×1.5g) / F: ' + calc.fat + 'g (20%) / C: ' + calc.carbs + 'g';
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
document.getElementById('close-profile-btn').addEventListener('click', () => profileModal.classList.add('hidden'));
document.getElementById('open-goals-btn').addEventListener('click', openGoalsModal);
document.getElementById('close-goals-btn').addEventListener('click', () => goalsModal.classList.add('hidden'));
document.getElementById('open-settings-btn').addEventListener('click', openSettingsModal);
document.getElementById('close-settings-btn').addEventListener('click', () => settingsModal.classList.add('hidden'));

['prof-gender', 'prof-age', 'prof-height', 'prof-weight', 'prof-activity', 'prof-goal-mode'].forEach(id => {
  document.getElementById(id).addEventListener('input', updateTDEEPreviewInModal);
  document.getElementById(id).addEventListener('change', updateTDEEPreviewInModal);
});

document.getElementById('apply-tdee-goals-btn').addEventListener('click', () => {
  userProfile = getFormProfileValues();
  upsertWeightEntry(getTodayStr(), userProfile.weight);
  saveWeightHistory();
  saveProfile();
  const calc = calculateTDEEData(userProfile);
  dailyGoals = { calories: calc.targetCalories, protein: calc.protein, fat: calc.fat, carbs: calc.carbs, sugar: calc.sugar, fiber: calc.fiber, salt: calc.salt };
  saveGoals();
  profileModal.classList.add('hidden');
  renderDashboard();
  if (activeView === 'trends') renderTrendsView();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
});

document.getElementById('profile-form').addEventListener('submit', (e) => {
  e.preventDefault();
  userProfile = getFormProfileValues();
  upsertWeightEntry(getTodayStr(), userProfile.weight);
  saveWeightHistory();
  saveProfile();
  profileModal.classList.add('hidden');
  renderDashboard();
  if (activeView === 'trends') renderTrendsView();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
});

document.getElementById('recalc-from-tdee-btn').addEventListener('click', () => {
  const calc = calculateTDEEData(userProfile);
  document.getElementById('goal-cal-input').value = calc.targetCalories;
  document.getElementById('goal-p-input').value = calc.protein;
  document.getElementById('goal-f-input').value = calc.fat;
  document.getElementById('goal-c-input').value = calc.carbs;
  document.getElementById('goal-sugar-input').value = calc.sugar;
  document.getElementById('goal-fiber-input').value = calc.fiber;
  document.getElementById('goal-salt-input').value = calc.salt;
});

document.getElementById('goals-form').addEventListener('submit', (e) => {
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
  renderDashboard();
  if (activeView === 'trends') renderTrendsView();
  if (typeof triggerAutoCloudBackupIfReady === 'function') triggerAutoCloudBackupIfReady();
});

document.getElementById('settings-form').addEventListener('submit', (e) => {
  e.preventDefault();
  localStorage.setItem(STORAGE_KEYS.GEMINI_KEY, document.getElementById('gemini-api-key-input').value.trim());
  localStorage.setItem(STORAGE_KEYS.GOOGLE_CLIENT_ID, document.getElementById('google-client-id-input').value.trim());
  checkApiKeyStatus();
  settingsModal.classList.add('hidden');
});

document.getElementById('connect-google-health-btn').addEventListener('click', syncFromGoogleFit);
document.getElementById('quick-sync-health-btn').addEventListener('click', syncFromGoogleFit);
document.getElementById('demo-health-sync-btn').addEventListener('click', runDemoHealthSync);

document.querySelectorAll('.meal-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    selectedMealType = tab.dataset.meal;
    document.querySelectorAll('.meal-tab').forEach(t => { t.className = 'meal-tab py-1.5 rounded-lg text-slate-600 transition'; });
    tab.className = 'meal-tab py-1.5 rounded-lg bg-white text-emerald-700 shadow-xs transition';
    renderFavorites();
  });
});

document.getElementById('prev-day-btn').addEventListener('click', () => { selectedDate = shiftDate(selectedDate, -7); renderDashboard(); });
document.getElementById('next-day-btn').addEventListener('click', () => { selectedDate = shiftDate(selectedDate, 7); renderDashboard(); });
document.getElementById('today-btn').addEventListener('click', () => { selectedDate = getTodayStr(); renderDashboard(); });

// アプリ起動
initPWA();
checkApiKeyStatus();
renderFavorites();
renderDashboard();
