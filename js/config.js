// =========================================================
// js/config.js : 定数・状態管理・TDEE計算・Gemini自動フォールバック
// =========================================================

const STORAGE_KEYS = {
  LOGS: 'nutrisnap_logs_v2',
  GOALS: 'nutrisnap_goals_v2',
  PROFILE: 'nutrisnap_profile_v2',
  WEIGHT_HISTORY: 'nutrisnap_weight_history_v2',
  FAVORITES: 'nutrisnap_favorites_v1',
  BARCODE_CACHE: 'nutrisnap_barcode_cache_v1',
  GEMINI_KEY: 'nutrisnap_gemini_api_key_v1',
  GOOGLE_CLIENT_ID: 'nutrisnap_google_client_id_v1'
};

const DEFAULT_PROFILE = {
  gender: 'male',
  age: 44,
  height: 175,
  weight: 100.0,
  activity: 1.725,
  goalMode: -500,
  lastSyncedAt: null,
  syncSource: null
};

const SAMPLE_MEALS = {
  salmon: {
    foodName: '鮭の塩焼き定食（玄米・味噌汁・冷奴）',
    calories: 585, protein: 34.5, fat: 15.2, carbs: 74.0, sugar: 68.5, fiber: 5.5, salt: 2.8,
    items: ['銀鮭の塩焼き', '玄米ご飯(150g)', 'わかめと豆腐の味噌汁', '冷奴', 'ほうれん草のお浸し'],
    advice: '良質なタンパク質とDHA/EPAが豊富で、PFCバランスが非常に優秀な和定食です。',
    sourceLabel: 'サンプル'
  },
  chicken: {
    foodName: 'グリルチキンとアボカドのパワーサラダ',
    calories: 440, protein: 38.0, fat: 21.5, carbs: 22.0, sugar: 14.5, fiber: 7.5, salt: 1.6,
    items: ['鶏むね肉グリル(150g)', 'アボカド 1/2個', 'ゆで卵', 'ブロッコリー', 'ミックスリーフ'],
    advice: '高タンパク・低糖質かつ食物繊維もしっかり摂れる理想的なボディメイク食です。',
    sourceLabel: 'サンプル'
  },
  ramen: {
    foodName: '濃厚味噌ラーメン＆半チャーハンセット',
    calories: 1180, protein: 36.0, fat: 44.5, carbs: 152.0, sugar: 144.0, fiber: 8.0, salt: 7.4,
    items: ['味噌ラーメン(中太麺)', 'チャーシュー2枚', 'もやし・コーン', '半チャーハン'],
    advice: '糖質・脂質・塩分が高めです。スープを残すと塩分を約2.5gカットできます。',
    sourceLabel: 'サンプル'
  }
};

const LOCAL_QUICK_FOODS = [
  { keywords: ['牛丼'], foodName: '牛丼（並盛）', calories: 635, protein: 20.0, fat: 20.5, carbs: 92.0, sugar: 89.0, fiber: 3.0, salt: 2.7, items: ['白米(250g)', '牛肉・玉ねぎ煮込み'], advice: '脂質と糖質がしっかり摂れます。サラダや味噌汁を添えるとバランスが整います。', sourceLabel: '簡易辞書' },
  { keywords: ['ポークカットステーキ'], foodName: 'やよい軒 国産ポークカットステーキ定食（和風ソース）', calories: 742, protein: 35.8, fat: 25.4, carbs: 88.5, sugar: 83.0, fiber: 4.5, salt: 3.8, items: ['国産豚肉ステーキ', '白米(並盛)', '味噌汁', '付け合わせ野菜'], advice: 'タンパク質がしっかり摂れる定食です。脂質を抑えたい場合はソースを控えめにすると効果的です。', sourceLabel: '簡易辞書' },
  { keywords: ['サラダチキン'], foodName: 'サラダチキン（プレーン 110g）', calories: 115, protein: 24.5, fat: 1.2, carbs: 0.5, sugar: 0.3, fiber: 0.0, salt: 1.5, items: ['鶏むね肉(110g)'], advice: '低脂質・高タンパクの優秀な減量サポート食品です。', sourceLabel: '簡易辞書' },
  { keywords: ['プロテイン'], foodName: 'ホエイプロテイン（1杯・水割り）', calories: 118, protein: 22.0, fat: 1.5, carbs: 3.8, sugar: 3.2, fiber: 0.5, salt: 0.2, items: ['ホエイプロテインパウダー(30g)'], advice: '脂質を抑えつつ手軽にタンパク質を補給できます。', sourceLabel: '簡易辞書' },
  { keywords: ['おにぎり', '鮭'], foodName: 'コンビニ手巻おにぎり（紅しゃけ）', calories: 178, protein: 5.4, fat: 1.6, carbs: 35.5, sugar: 34.2, fiber: 1.3, salt: 1.1, items: ['白米', '焼鮭ほぐし身', '海苔'], advice: '低脂質でトレーニング前後のエネルギー補給にも向いています。', sourceLabel: '簡易辞書' },
  { keywords: ['カレー'], foodName: 'ポークカレーライス（1人前）', calories: 760, protein: 19.5, fat: 24.0, carbs: 112.0, sugar: 106.0, fiber: 5.5, salt: 3.3, items: ['白米(250g)', 'カレールウ', '豚肉・じゃがいも・人参・玉ねぎ'], advice: '糖質と脂質が高めなので、ご飯を少し減らすとカロリー調整しやすいです。', sourceLabel: '簡易辞書' }
];

function calculateTDEEData(profile) {
  const w = Number(profile.weight) || 70;
  const h = Number(profile.height) || 170;
  const a = Number(profile.age) || 35;
  const act = Number(profile.activity) || 1.55;
  const delta = Number(profile.goalMode) || 0;

  const bmr = profile.gender === 'male'
    ? Math.round(10 * w + 6.25 * h - 5 * a + 5)
    : Math.round(10 * w + 6.25 * h - 5 * a - 161);

  const tdee = Math.round(bmr * act);
  const targetCalories = Math.max(1200, tdee + delta);
  const protein = Math.round(w * 1.5);
  const fat = Math.round((targetCalories * 0.20) / 9);
  const remainingCal = Math.max(0, targetCalories - (protein * 4 + fat * 9));
  const carbs = Math.round(remainingCal / 4);
  const sugar = Math.max(50, Math.round(carbs * 0.88));
  const fiber = profile.gender === 'male' ? 21 : 18;
  const salt = profile.gender === 'male' ? 7.5 : 6.5;

  return { bmr, tdee, targetCalories, protein, fat, carbs, sugar, fiber, salt };
}

function getTodayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function shiftDate(dateStr, days) {
  const parts = dateStr.split('-').map(Number);
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + days);
  return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
}

function formatDisplayDate(dateStr) {
  const today = getTodayStr();
  if (dateStr === today) return '今日';
  if (dateStr === shiftDate(today, -1)) return '昨日';
  if (dateStr === shiftDate(today, 1)) return '明日';
  const parts = dateStr.split('-');
  return Number(parts[1]) + '月' + Number(parts[2]) + '日';
}

function formatShortMonthDay(dateStr) {
  const parts = dateStr.split('-');
  return Number(parts[1]) + '/' + Number(parts[2]);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str || '');
  return div.innerHTML;
}

let activeView = 'daily';
let trendRangeDays = 7;
let selectedDate = getTodayStr();
let selectedMealType = '昼食';
let currentAnalysisBase = null;
let currentPreviewDataUrl = null;

let userProfile = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROFILE) || 'null') || Object.assign({}, DEFAULT_PROFILE);
let dailyGoals = JSON.parse(localStorage.getItem(STORAGE_KEYS.GOALS) || 'null') || (function () {
  const calc = calculateTDEEData(userProfile);
  return {
    calories: calc.targetCalories,
    protein: calc.protein,
    fat: calc.fat,
    carbs: calc.carbs,
    sugar: calc.sugar,
    fiber: calc.fiber,
    salt: calc.salt
  };
})();
let mealLogs = JSON.parse(localStorage.getItem(STORAGE_KEYS.LOGS) || '{}');
let weightHistory = JSON.parse(localStorage.getItem(STORAGE_KEYS.WEIGHT_HISTORY) || '[]');
let favoriteMeals = JSON.parse(localStorage.getItem(STORAGE_KEYS.FAVORITES) || '[]');
let barcodeCache = JSON.parse(localStorage.getItem(STORAGE_KEYS.BARCODE_CACHE) || '{}');

function saveLogs() { localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(mealLogs)); }
function saveGoals() { localStorage.setItem(STORAGE_KEYS.GOALS, JSON.stringify(dailyGoals)); }
function saveProfile() { localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(userProfile)); }
function saveWeightHistory() { localStorage.setItem(STORAGE_KEYS.WEIGHT_HISTORY, JSON.stringify(weightHistory)); }
function saveFavorites() { localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(favoriteMeals)); }
function saveBarcodeCache() { localStorage.setItem(STORAGE_KEYS.BARCODE_CACHE, JSON.stringify(barcodeCache)); }

// APIキーで利用可能なモデル一覧を取得し、優先順位順に並べる
let cachedAvailableGeminiModels = null;

async function getAvailableGeminiModels(apiKey) {
  if (cachedAvailableGeminiModels && cachedAvailableGeminiModels.length > 0) {
    return cachedAvailableGeminiModels;
  }
  const fallbackList = ['gemini-3.8-flash', 'gemini-3.8-pro', 'gemini-2.5-flash', 'gemini-2.0-flash'];
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(apiKey));
    if (!res.ok) return fallbackList;
    const data = await res.json();
    const models = (data.models || [])
      .filter(function (m) {
        return Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.indexOf('generateContent') !== -1 &&
          m.name && m.name.indexOf('gemini') !== -1 &&
          m.name.indexOf('embedding') === -1 &&
          m.name.indexOf('vision') === -1;
      })
      .map(function (m) { return m.name.replace('models/', ''); });

    if (models.length === 0) return fallbackList;

    // 3.8-flash を最優先にし、続けて flash 系・pro 系を並べる
    models.sort(function (a, b) {
      const score = function (name) {
        if (name === 'gemini-3.8-flash') return 0;
        if (name.indexOf('3.8') !== -1 && name.indexOf('flash') !== -1) return 1;
        if (name.indexOf('flash') !== -1 && name.indexOf('lite') === -1) return 2;
        if (name.indexOf('flash') !== -1) return 3;
        if (name.indexOf('3.8') !== -1) return 4;
        if (name.indexOf('pro') !== -1) return 5;
        return 10;
      };
      return score(a) - score(b);
    });

    cachedAvailableGeminiModels = models.slice(0, 5);
    return cachedAvailableGeminiModels;
  } catch (e) {
    return fallbackList;
  }
}

// 高負荷(503/429)時の自動リトライ＆利用可能モデル自動切替付きGemini API呼び出し
async function callGeminiWithFallback(apiKey, payload, onStatusUpdate) {
  const models = await getAvailableGeminiModels(apiKey);
  let lastError = null;

  for (let m = 0; m < models.length; m++) {
    const modelName = models[m];
    const maxAttempts = (m === 0) ? 2 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (onStatusUpdate && (m > 0 || attempt > 0)) {
        onStatusUpdate('別モデルへ自動切替して再試行中 (' + modelName + ')...');
      }
      try {
        const response = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/' + modelName + ':generateContent?key=' + encodeURIComponent(apiKey),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          }
        );

        if (response.ok) {
          const json = await response.json();
          json._usedModel = modelName;
          return json;
        }

        const errJson = await response.json().catch(function () { return {}; });
        const msg = (errJson.error && errJson.error.message) || ('APIエラー (' + response.status + ')');
        lastError = new Error(msg);

        // 503(高負荷)や429(一時制限)は待機して再試行または次モデルへ
        if (response.status === 503 || response.status === 429 || msg.indexOf('high demand') !== -1 || msg.indexOf('overloaded') !== -1) {
          await new Promise(function (resolve) { setTimeout(resolve, 1200); });
          continue;
        }

        // 404(モデル未対応)の場合は即座に次のモデルへスキップ
        if (response.status === 404 || msg.indexOf('not found') !== -1 || msg.indexOf('no longer available') !== -1) {
          break;
        }

        throw lastError;
      } catch (err) {
        lastError = err;
        if (err && err.message && (err.message.indexOf('high demand') !== -1 || err.message.indexOf('Failed to fetch') !== -1)) {
          await new Promise(function (resolve) { setTimeout(resolve, 1200); });
          continue;
        }
      }
    }
  }
  throw lastError || new Error('現在AIサーバーが大変混雑しています。少し時間をおいて再度お試しください。');
}
