// =========================================================
// js/drive.js : Google Drive appDataFolder クラウド同期モジュール
// =========================================================

const DRIVE_BACKUP_FILENAME = 'nutrisnap_ai_cloud_data_v1.json';
let cachedDriveAccessToken = null;
let cachedDriveTokenExpiry = 0;

function updateCloudSyncBadge(state, labelText) {
  const btnText = document.getElementById('cloud-sync-text');
  const subHint = document.getElementById('nav-sub-hint');
  const modalStatus = document.getElementById('modal-drive-status');

  if (btnText) btnText.textContent = labelText || 'Drive同期';
  if (modalStatus && labelText) modalStatus.textContent = labelText;

  if (subHint) {
    if (state === 'syncing') {
      subHint.textContent = 'Google Drive と同期中...';
    } else if (state === 'synced') {
      subHint.textContent = 'Google Drive クラウド同期済 (' + labelText + ')';
    } else if (state === 'error') {
      subHint.textContent = 'Google Drive 同期エラー（設定を確認してください）';
    }
  }
}

function buildCloudPayload() {
  // 画像DataURLは容量が大きいため除外し、テキスト・数値データのみ軽量に同期
  const lightweightLogs = {};
  Object.keys(mealLogs).forEach(function (dateKey) {
    lightweightLogs[dateKey] = (mealLogs[dateKey] || []).map(function (m) {
      return {
        id: m.id,
        mealType: m.mealType,
        time: m.time,
        foodName: m.foodName,
        calories: m.calories,
        protein: m.protein,
        fat: m.fat,
        carbs: m.carbs,
        sugar: m.sugar,
        fiber: m.fiber,
        salt: m.salt,
        image: null
      };
    });
  });

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    userProfile: userProfile,
    dailyGoals: dailyGoals,
    mealLogs: lightweightLogs,
    weightHistory: weightHistory,
    favoriteMeals: favoriteMeals,
    barcodeCache: barcodeCache
  };
}

function applyCloudPayload(cloudData) {
  if (!cloudData || typeof cloudData !== 'object') return;
  if (cloudData.userProfile) {
    userProfile = Object.assign({}, DEFAULT_PROFILE, cloudData.userProfile);
    saveProfile();
  }
  if (cloudData.dailyGoals) {
    dailyGoals = cloudData.dailyGoals;
    saveGoals();
  }
  if (cloudData.mealLogs) {
    mealLogs = cloudData.mealLogs;
    saveLogs();
  }
  if (Array.isArray(cloudData.weightHistory)) {
    weightHistory = cloudData.weightHistory;
    saveWeightHistory();
  }
  if (Array.isArray(cloudData.favoriteMeals)) {
    favoriteMeals = cloudData.favoriteMeals;
    saveFavorites();
  }
  if (cloudData.barcodeCache) {
    barcodeCache = cloudData.barcodeCache;
    saveBarcodeCache();
  }

  renderFavorites();
  renderDashboard();
  if (activeView === 'trends') renderTrendsView();
}

function requestGoogleDriveToken(interactive) {
  return new Promise(function (resolve, reject) {
    if (cachedDriveAccessToken && Date.now() < cachedDriveTokenExpiry - 60000) {
      resolve(cachedDriveAccessToken);
      return;
    }

    const clientId = (localStorage.getItem(STORAGE_KEYS.GOOGLE_CLIENT_ID) || '').trim();
    if (!clientId) {
      reject(new Error('Google Cloud OAuth クライアントIDが未設定です。設定画面から入力してください。'));
      return;
    }

    if (!window.google || !google.accounts || !google.accounts.oauth2) {
      reject(new Error('Google認証ライブラリの読み込み中です。数秒後にもう一度お試しください。'));
      return;
    }

    const tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'https://www.googleapis.com/auth/drive.appdata',
      callback: function (resp) {
        if (resp.error) {
          reject(new Error('Google認証に失敗しました: ' + resp.error));
          return;
        }
        cachedDriveAccessToken = resp.access_token;
        cachedDriveTokenExpiry = Date.now() + (Number(resp.expires_in) || 3500) * 1000;
        resolve(resp.access_token);
      }
    });

    tokenClient.requestAccessToken({ prompt: interactive ? '' : 'none' });
  });
}

async function findDriveBackupFileId(accessToken) {
  const query = encodeURIComponent("name = '" + DRIVE_BACKUP_FILENAME + "' and 'appDataFolder' in parents and trashed = false");
  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=' + query + '&fields=files(id,name,modifiedTime)',
    { headers: { Authorization: 'Bearer ' + accessToken } }
  );
  if (!res.ok) {
    const errJson = await res.json().catch(function () { return {}; });
    throw new Error((errJson.error && errJson.error.message) || ('Drive検索エラー (' + res.status + ')'));
  }
  const data = await res.json();
  return (data.files && data.files.length > 0) ? data.files[0].id : null;
}

async function saveToGoogleDrive(silent) {
  try {
    updateCloudSyncBadge('syncing', '保存中...');
    const token = await requestGoogleDriveToken(!silent);
    const existingId = await findDriveBackupFileId(token);
    const jsonString = JSON.stringify(buildCloudPayload());

    const boundary = 'nutrisnap_boundary_' + Date.now();
    const metadata = existingId
      ? { name: DRIVE_BACKUP_FILENAME, mimeType: 'application/json' }
      : { name: DRIVE_BACKUP_FILENAME, parents: ['appDataFolder'], mimeType: 'application/json' };

    const multipartBody =
      '--' + boundary + '\r\n' +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) + '\r\n' +
      '--' + boundary + '\r\n' +
      'Content-Type: application/json\r\n\r\n' +
      jsonString + '\r\n' +
      '--' + boundary + '--';

    const uploadUrl = existingId
      ? 'https://www.googleapis.com/upload/drive/v3/files/' + existingId + '?uploadType=multipart'
      : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

    const uploadRes = await fetch(uploadUrl, {
      method: existingId ? 'PATCH' : 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'multipart/related; boundary=' + boundary
      },
      body: multipartBody
    });

    if (!uploadRes.ok) {
      const errJson = await uploadRes.json().catch(function () { return {}; });
      throw new Error((errJson.error && errJson.error.message) || ('Drive保存エラー (' + uploadRes.status + ')'));
    }

    const now = new Date();
    const timeLabel = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    localStorage.setItem('nutrisnap_last_drive_sync', timeLabel);
    updateCloudSyncBadge('synced', timeLabel + ' 保存済');
    if (!silent) {
      alert('Google Drive へのクラウド保存が完了しました。');
    }
  } catch (err) {
    updateCloudSyncBadge('error', 'Drive同期');
    if (!silent) {
      alert('Google Drive への保存エラー: ' + err.message + '\n\n※Google Cloud Console で「Google Drive API」が有効になっているか確認してください。');
    }
  }
}

async function loadFromGoogleDrive() {
  try {
    updateCloudSyncBadge('syncing', '復元中...');
    const token = await requestGoogleDriveToken(true);
    const fileId = await findDriveBackupFileId(token);

    if (!fileId) {
      updateCloudSyncBadge('synced', 'データなし');
      alert('Google Drive 上にまだ保存データが見つかりませんでした。先に「クラウドへ保存」を実行してください。');
      return;
    }

    const res = await fetch(
      'https://www.googleapis.com/drive/v3/files/' + fileId + '?alt=media',
      { headers: { Authorization: 'Bearer ' + token } }
    );
    if (!res.ok) {
      throw new Error('ファイルのダウンロードに失敗しました (' + res.status + ')');
    }

    const cloudData = await res.json();
    applyCloudPayload(cloudData);

    const now = new Date();
    const timeLabel = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    updateCloudSyncBadge('synced', timeLabel + ' 復元済');
    alert('Google Drive からデータを復元しました！');
  } catch (err) {
    updateCloudSyncBadge('error', 'Drive同期');
    alert('Google Drive からの復元エラー: ' + err.message);
  }
}

// トークン取得済みの場合は食事保存・体重更新時にバックグラウンド自動バックアップ
function triggerAutoCloudBackupIfReady() {
  if (cachedDriveAccessToken && Date.now() < cachedDriveTokenExpiry - 60000) {
    saveToGoogleDrive(true);
  }
}

document.addEventListener('DOMContentLoaded', function () {
  const lastSync = localStorage.getItem('nutrisnap_last_drive_sync');
  if (lastSync) {
    updateCloudSyncBadge('synced', lastSync + ' 済');
  }

  const headerBtn = document.getElementById('cloud-sync-btn');
  if (headerBtn) {
    headerBtn.addEventListener('click', function () {
      saveToGoogleDrive(false);
    });
  }

  const pushBtn = document.getElementById('modal-drive-push-btn');
  if (pushBtn) {
    pushBtn.addEventListener('click', function () {
      saveToGoogleDrive(false);
    });
  }

  const pullBtn = document.getElementById('modal-drive-pull-btn');
  if (pullBtn) {
    pullBtn.addEventListener('click', function () {
      if (confirm('Google Drive上のクラウドデータで現在の端末データを上書き復元しますか？')) {
        loadFromGoogleDrive();
      }
    });
  }
});
