// =========================================================
// js/advisor.js : 残りカロリー・PFC連動のAI献立＆メニュー相談
// =========================================================

function getRemainingNutritionForDate(dateStr) {
  const dayMeals = mealLogs[dateStr] || [];
  const consumed = dayMeals.reduce(function (acc, item) {
    acc.calories += Number(item.calories) || 0;
    acc.protein += Number(item.protein) || 0;
    acc.fat += Number(item.fat) || 0;
    acc.carbs += Number(item.carbs) || 0;
    return acc;
  }, { calories: 0, protein: 0, fat: 0, carbs: 0 });

  const goalCal = Number(dailyGoals.calories) || 2500;
  const goalP = Number(dailyGoals.protein) || 150;
  const goalF = Number(dailyGoals.fat) || 56;
  const goalC = Number(dailyGoals.carbs) || 350;

  return {
    dayMeals: dayMeals,
    consumed: consumed,
    remCal: Math.round(goalCal - consumed.calories),
    remP: Math.round((goalP - consumed.protein) * 10) / 10,
    remF: Math.round((goalF - consumed.fat) * 10) / 10,
    remC: Math.round((goalC - consumed.carbs) * 10) / 10
  };
}

function updateAdvisorRemainingBadge() {
  const badge = document.getElementById('advisor-remaining-badge');
  if (!badge) return;
  const st = getRemainingNutritionForDate(selectedDate);
  const calText = st.remCal >= 0 ? ('残り ' + st.remCal + 'kcal') : ('超過 +' + Math.abs(st.remCal) + 'kcal');
  const pText = st.remP >= 0 ? ('Pあと ' + st.remP + 'g') : ('P達成済');
  const fText = st.remF >= 0 ? ('脂質あと ' + st.remF + 'gまで') : ('脂質超過');
  badge.textContent = formatDisplayDate(selectedDate) + '：' + calText + ' / ' + pText + ' / ' + fText;
}

let lastAdvisorSuggestions = [];

window.logAdvisorSuggestion = function (index) {
  const item = lastAdvisorSuggestions[index];
  if (!item) return;
  const saved = commitMealRecord(selectedDate, selectedMealType, item, null);
  updateAdvisorRemainingBadge();
  showAppToast(formatDisplayDate(selectedDate) + 'の「' + selectedMealType + '」に『' + saved.foodName + '』を登録しました', 'success');
};

async function askNutritionAdvisor(userQuestion) {
  const question = (userQuestion || '').trim();
  if (!question) return;

  const apiKey = (localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || '').trim();
  const resBox = document.getElementById('advisor-response-box');
  const ansText = document.getElementById('advisor-answer-text');
  const listEl = document.getElementById('advisor-suggestions-list');
  const askBtn = document.getElementById('ask-advisor-btn');

  if (!apiKey) {
    resBox.classList.remove('hidden');
    ansText.textContent = 'Gemini APIキーが未設定です。右上の設定アイコンからAPIキーを登録するとAI献立相談が利用できます。';
    listEl.innerHTML = '';
    return;
  }

  const st = getRemainingNutritionForDate(selectedDate);
  const eatenSummary = st.dayMeals.length > 0
    ? st.dayMeals.map(function (m) { return m.mealType + ':' + m.foodName + '(' + m.calories + 'kcal, P' + m.protein + 'g, F' + m.fat + 'g)'; }).join(' / ')
    : 'まだ記録なし';

  askBtn.disabled = true;
  askBtn.textContent = '相談中...';
  resBox.classList.remove('hidden');
  ansText.textContent = '残りカロリー（' + st.remCal + 'kcal）とタンパク質（残り' + st.remP + 'g）・脂質枠（残り' + st.remF + 'g）に合わせてメニューを考えています...';
  listEl.innerHTML = '';

  const promptText = [
    'あなたは日本の優秀な管理栄養士・ボディメイクコーチAIです。以下のユーザーの今日の栄養状況を踏まえて質問に回答してください。',
    '【今日の状況（' + formatDisplayDate(selectedDate) + '）】',
    '・目標: ' + dailyGoals.calories + 'kcal / P:' + dailyGoals.protein + 'g / F:' + dailyGoals.fat + 'g(総カロリー20%上限) / C:' + dailyGoals.carbs + 'g',
    '・摂取済: ' + Math.round(st.consumed.calories) + 'kcal / P:' + st.consumed.protein.toFixed(1) + 'g / F:' + st.consumed.fat.toFixed(1) + 'g / C:' + st.consumed.carbs.toFixed(1) + 'g',
    '・残り枠: カロリー ' + st.remCal + 'kcal / タンパク質 ' + st.remP + 'g / 脂質 ' + st.remF + 'g / 炭水化物 ' + st.remC + 'g',
    '・食べた履歴: ' + eatenSummary,
    '【ユーザーの質問】',
    question,
    '必ず以下のJSON形式のみで返答してください。suggestions にはそのまま食事記録に登録できる具体的な組み合わせ案を1〜2個入れてください。',
    '{"reply":"具体的で実践的な回答テキスト（改行可・簡潔に）","suggestions":[{"foodName":"提案メニューやコンビニ組み合わせ名","calories":0,"protein":0,"fat":0,"carbs":0,"sugar":0,"fiber":0,"salt":0}]}'
  ].join('\n');

  try {
    const data = await callGeminiWithFallback(
      apiKey,
      {
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.4 }
      },
      function (statusMsg) { ansText.textContent = statusMsg; }
    );

    const rawText = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0].text) || '{}';
    const parsed = JSON.parse(rawText);

    ansText.textContent = parsed.reply || '回答を取得しました。';
    lastAdvisorSuggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];

    if (lastAdvisorSuggestions.length > 0) {
      listEl.innerHTML = lastAdvisorSuggestions.map(function (sug, idx) {
        return '<div class="p-2.5 rounded-xl bg-white border border-indigo-200/80 flex items-center justify-between gap-2">' +
          '<div class="min-w-0">' +
            '<p class="text-xs font-bold text-slate-900 truncate">' + escapeHtml(sug.foodName) + '</p>' +
            '<p class="text-[10px] text-slate-500 mt-0.5">' + Math.round(sug.calories) + 'kcal / P ' + Number(sug.protein).toFixed(1) + 'g / F ' + Number(sug.fat).toFixed(1) + 'g / C ' + Number(sug.carbs).toFixed(1) + 'g</p>' +
          '</div>' +
          '<button type="button" onclick="logAdvisorSuggestion(' + idx + ')" class="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition">' +
            '+ ' + escapeHtml(selectedMealType) + 'に記録' +
          '</button>' +
        '</div>';
      }).join('');
    }
  } catch (err) {
    ansText.textContent = '相談エラー: ' + err.message;
  } finally {
    askBtn.disabled = false;
    askBtn.textContent = '相談する';
  }
}

document.addEventListener('DOMContentLoaded', function () {
  updateAdvisorRemainingBadge();

  const askBtn = document.getElementById('ask-advisor-btn');
  const queryInput = document.getElementById('advisor-query-input');

  if (askBtn && queryInput) {
    askBtn.addEventListener('click', function () {
      askNutritionAdvisor(queryInput.value);
    });
    queryInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        askNutritionAdvisor(queryInput.value);
      }
    });
  }

  document.querySelectorAll('.advisor-chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      const prompt = chip.getAttribute('data-prompt');
      if (queryInput) queryInput.value = prompt;
      askNutritionAdvisor(prompt);
    });
  });
});
