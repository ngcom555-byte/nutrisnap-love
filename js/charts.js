// =========================================================
// js/charts.js : 週間カレンダー日付選択 ＆ ダッシュボード ＆ 推移グラフ
// =========================================================

function getMondayOfWeek(dateStr) {
  const parts = dateStr.split('-').map(Number);
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const day = dt.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMonday);
  return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
}

function renderWeekStrip() {
  const parts = selectedDate.split('-').map(Number);
  document.getElementById('header-year-month').textContent = parts[0] + '年' + parts[1] + '月';

  const datePicker = document.getElementById('header-date-picker');
  if (datePicker && datePicker.value !== selectedDate) {
    datePicker.value = selectedDate;
  }

  const today = getTodayStr();
  const todayBtn = document.getElementById('today-btn');
  if (selectedDate === today) {
    todayBtn.className = 'px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-400 bg-slate-50 text-xs font-bold transition';
  } else {
    todayBtn.className = 'px-2.5 py-1.5 rounded-lg border border-emerald-500 text-emerald-700 bg-emerald-50/60 hover:bg-emerald-100 text-xs font-extrabold transition shadow-2xs';
  }

  const mondayStr = getMondayOfWeek(selectedDate);
  const weekdays = ['月', '火', '水', '木', '金', '土', '日'];
  const goalCal = Number(dailyGoals.calories) || 2500;
  const radius = 17;
  const circumference = 2 * Math.PI * radius;

  const stripEl = document.getElementById('week-strip-days');
  let html = '';

  for (let i = 0; i < 7; i++) {
    const dStr = shiftDate(mondayStr, i);
    const dParts = dStr.split('-').map(Number);
    const isToday = dStr === today;
    const isSelected = dStr === selectedDate;
    const meals = mealLogs[dStr] || [];
    const dayCal = meals.reduce((s, m) => s + (Number(m.calories) || 0), 0);
    const ratio = meals.length > 0 ? Math.min(Math.max(dayCal / goalCal, 0.15), 1) : 0;
    const dashOffset = circumference * (1 - ratio);

    const ringStroke = meals.length === 0
      ? '#e2e8f0'
      : (dayCal > goalCal ? '#f43f5e' : '#65a30d');

    const circleBgClass = isSelected
      ? 'bg-emerald-600 text-white shadow-sm'
      : (isToday ? 'bg-emerald-50 text-emerald-800' : 'bg-white text-slate-700 hover:bg-slate-50');

    const dayLabel = isToday ? '今日' : String(dParts[2]);
    const dayFontClass = isToday ? 'text-[10px] font-extrabold' : 'text-xs font-extrabold';

    const weekdayPillClass = isSelected
      ? 'bg-emerald-600 text-white px-2 py-0.5 rounded-full font-extrabold'
      : (i === 5 ? 'text-blue-600 font-bold' : (i === 6 ? 'text-rose-500 font-bold' : 'text-slate-500 font-semibold'));

    html +=
      '<button type="button" onclick="selectDateFromStrip(\'' + dStr + '\')" class="flex flex-col items-center gap-1 py-0.5 rounded-xl transition focus:outline-none">' +
        '<div class="relative w-10 h-10 flex items-center justify-center">' +
          '<svg class="w-10 h-10 -rotate-90" viewBox="0 0 40 40">' +
            '<circle cx="20" cy="20" r="' + radius + '" fill="none" stroke="#e2e8f0" stroke-width="2.6" />' +
            (meals.length > 0
              ? '<circle cx="20" cy="20" r="' + radius + '" fill="none" stroke="' + ringStroke + '" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="' + circumference.toFixed(2) + '" stroke-dashoffset="' + dashOffset.toFixed(2) + '" />'
              : '') +
          '</svg>' +
          '<span class="absolute w-7 h-7 rounded-full flex items-center justify-center transition ' + circleBgClass + ' ' + dayFontClass + '">' +
            dayLabel +
          '</span>' +
        '</div>' +
        '<span class="text-[10px] leading-none ' + weekdayPillClass + '">' + weekdays[i] + '</span>' +
      '</button>';
  }

  stripEl.innerHTML = html;
}

window.selectDateFromStrip = function (dateStr) {
  selectedDate = dateStr;
  renderDashboard();
};

function renderDashboard() {
  renderWeekStrip();

  const label = formatDisplayDate(selectedDate);
  document.getElementById('dashboard-date-title').textContent = label + 'の栄養サマリー';

  const tdeeCalc = calculateTDEEData(userProfile);
  document.getElementById('banner-tdee').textContent = tdeeCalc.tdee.toLocaleString();
  document.getElementById('banner-body-stats').textContent = userProfile.height + 'cm / ' + userProfile.age + '歳 / ' + Number(userProfile.weight).toFixed(1) + 'kg';
  document.getElementById('protein-rule-hint').textContent = '(' + Number(userProfile.weight).toFixed(1) + 'kg×1.5)';

  const syncDot = document.getElementById('health-sync-dot');
  const syncLabel = document.getElementById('health-sync-label');
  if (userProfile.lastSyncedAt) {
    syncDot.className = 'w-2 h-2 rounded-full bg-emerald-500';
    syncLabel.textContent = 'Google Health 同期済 (' + userProfile.lastSyncedAt + ')';
  } else {
    syncDot.className = 'w-2 h-2 rounded-full bg-slate-300';
    syncLabel.textContent = 'Google Health 未同期（「体重同期」で最新体重を取得）';
  }

  const dayMeals = mealLogs[selectedDate] || [];
  const totals = dayMeals.reduce((acc, item) => {
    acc.calories += Number(item.calories) || 0;
    acc.protein += Number(item.protein) || 0;
    acc.fat += Number(item.fat) || 0;
    acc.carbs += Number(item.carbs) || 0;
    acc.sugar += Number(item.sugar) || 0;
    acc.fiber += Number(item.fiber) || 0;
    acc.salt += Number(item.salt) || 0;
    return acc;
  }, { calories: 0, protein: 0, fat: 0, carbs: 0, sugar: 0, fiber: 0, salt: 0 });

  const goalCal = Number(dailyGoals.calories) || 2500;
  const diffCal = Math.round(goalCal - totals.calories);
  document.getElementById('goal-calories-display').textContent = goalCal.toLocaleString() + ' kcal';
  document.getElementById('consumed-calories').textContent = Math.round(totals.calories).toLocaleString();

  const ring = document.getElementById('calorie-ring');
  const circumference = 364.42;
  ring.style.strokeDashoffset = circumference * (1 - Math.min(totals.calories / goalCal, 1));

  if (diffCal >= 0) {
    document.getElementById('remaining-label').textContent = '残り摂取可能';
    document.getElementById('remaining-calories').textContent = diffCal.toLocaleString();
    document.getElementById('remaining-calories').className = 'text-2xl font-extrabold text-slate-900 tracking-tight';
    ring.style.stroke = '#10b981';
  } else {
    document.getElementById('remaining-label').textContent = '目標超過';
    document.getElementById('remaining-calories').textContent = '+' + Math.abs(diffCal).toLocaleString();
    document.getElementById('remaining-calories').className = 'text-2xl font-extrabold text-rose-600 tracking-tight';
    ring.style.stroke = '#f43f5e';
  }

  updateBar('p', totals.protein, dailyGoals.protein, 'bg-blue-500');
  updateBar('f', totals.fat, dailyGoals.fat, 'bg-amber-500', true);
  updateBar('c', totals.carbs, dailyGoals.carbs, 'bg-purple-500');
  updateBar('sugar', totals.sugar, dailyGoals.sugar || 300, 'bg-indigo-400', true);
  updateBar('fiber', totals.fiber, dailyGoals.fiber || 21, 'bg-emerald-500');
  updateBar('salt', totals.salt, dailyGoals.salt || 7.5, 'bg-rose-400', true);

  renderMealTimeline(dayMeals);
}

function updateBar(prefix, current, goal, defaultColorClass, warnOnExceed) {
  const g = Number(goal) || 1;
  const pct = Math.round((current / g) * 100);
  document.getElementById(prefix + '-current').textContent = current.toFixed(1);
  document.getElementById(prefix + '-goal').textContent = g;
  const pctEl = document.getElementById(prefix + '-pct');
  if (pctEl) pctEl.textContent = pct;
  const barEl = document.getElementById(prefix + '-bar');
  barEl.style.width = Math.min(pct, 100) + '%';
  barEl.className = (warnOnExceed && current > g) ? 'bar-fill h-full bg-rose-500 rounded-full' : 'bar-fill h-full ' + defaultColorClass + ' rounded-full';
}

function renderMealTimeline(meals) {
  const listEl = document.getElementById('meal-list');
  document.getElementById('meal-count-label').textContent = meals.length + '件の記録';
  if (meals.length === 0) {
    listEl.innerHTML =
      '<div class="py-10 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">' +
      '<p class="text-sm font-semibold text-slate-600">まだ食事が記録されていません</p>' +
      '<p class="text-xs text-slate-400 mt-1">左の「料理写真」「バーコード」「成分表ラベル」「テキスト」「マイ定番」から追加しましょう</p>' +
      '</div>';
    return;
  }

  const badgeColors = {
    '朝食': 'bg-amber-100 text-amber-800',
    '昼食': 'bg-emerald-100 text-emerald-800',
    '夕食': 'bg-indigo-100 text-indigo-800',
    '間食': 'bg-pink-100 text-pink-800'
  };

  listEl.innerHTML = meals.map(function (meal) {
    const isFav = favoriteMeals.some(f => f.foodName === meal.foodName);
    const imgHtml = meal.image
      ? '<img src="' + meal.image + '" alt="' + escapeHtml(meal.foodName) + '" class="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-100" />'
      : '<div class="w-16 h-16 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 text-xs font-bold">MEAL</div>';
    const favBtnHtml = isFav
      ? '<span class="text-[11px] font-bold text-amber-600 px-1.5 py-0.5 rounded bg-amber-50">★ 定番済</span>'
      : '<button type="button" onclick="addLoggedMealToFavorite(\'' + meal.id + '\')" class="text-[11px] font-semibold text-slate-500 hover:text-amber-600 transition px-1.5 py-0.5 rounded hover:bg-amber-50" title="マイ定番に登録">☆ 定番</button>';

    return '<div class="flex items-center gap-3.5 p-3 rounded-xl border border-slate-200/80 hover:border-slate-300 bg-white transition group">' +
      imgHtml +
      '<div class="flex-1 min-w-0">' +
        '<div class="flex items-center gap-2 mb-0.5">' +
          '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full ' + (badgeColors[meal.mealType] || 'bg-slate-100 text-slate-700') + '">' + escapeHtml(meal.mealType) + '</span>' +
          '<span class="text-[11px] text-slate-400">' + escapeHtml(meal.time || '') + '</span>' +
        '</div>' +
        '<h4 class="font-bold text-slate-900 text-sm truncate">' + escapeHtml(meal.foodName) + '</h4>' +
        '<div class="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 mt-1">' +
          '<span>P <strong class="text-blue-600">' + Number(meal.protein).toFixed(1) + 'g</strong></span>' +
          '<span>F <strong class="text-amber-600">' + Number(meal.fat).toFixed(1) + 'g</strong></span>' +
          '<span>C <strong class="text-purple-600">' + Number(meal.carbs).toFixed(1) + 'g</strong></span>' +
          '<span>繊 ' + Number(meal.fiber || 0).toFixed(1) + 'g</span>' +
          '<span>塩 ' + Number(meal.salt || 0).toFixed(1) + 'g</span>' +
        '</div>' +
      '</div>' +
      '<div class="text-right shrink-0 flex flex-col items-end gap-1">' +
        '<div><span class="font-extrabold text-slate-900 text-base">' + Math.round(meal.calories) + '</span><span class="text-[11px] text-slate-400">kcal</span></div>' +
        '<div class="flex items-center gap-1">' + favBtnHtml + '<button type="button" onclick="deleteMeal(\'' + meal.id + '\')" class="text-[11px] text-slate-400 hover:text-rose-600 transition px-1.5 py-0.5 rounded" title="削除">削除</button></div>' +
      '</div>' +
    '</div>';
  }).join('');
}

// =========================================================
// 推移レポート画面（7日・30日 SVGグラフ＆集計）
// =========================================================
function buildRangeSeries(days) {
  const today = getTodayStr();
  const weightMap = {};
  weightHistory.forEach(w => { weightMap[w.date] = Number(w.weight); });

  const series = [];
  for (let i = days - 1; i >= 0; i--) {
    const dStr = shiftDate(today, -i);
    const meals = mealLogs[dStr] || [];
    const sum = meals.reduce((acc, m) => {
      acc.calories += Number(m.calories) || 0;
      acc.protein += Number(m.protein) || 0;
      acc.fat += Number(m.fat) || 0;
      acc.carbs += Number(m.carbs) || 0;
      acc.fiber += Number(m.fiber) || 0;
      acc.salt += Number(m.salt) || 0;
      return acc;
    }, { calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, salt: 0 });

    series.push({
      date: dStr,
      label: formatShortMonthDay(dStr),
      hasMeals: meals.length > 0,
      mealCount: meals.length,
      calories: Math.round(sum.calories),
      protein: sum.protein,
      fat: sum.fat,
      carbs: sum.carbs,
      fiber: sum.fiber,
      salt: sum.salt,
      weight: weightMap[dStr] !== undefined ? weightMap[dStr] : null
    });
  }
  return series;
}

function updateInspectorForDay(dayItem) {
  if (!dayItem) return;
  document.getElementById('inspector-date').textContent = dayItem.date + ' (' + formatDisplayDate(dayItem.date) + ')';
  const wText = dayItem.weight !== null ? (' / 体重: ' + dayItem.weight.toFixed(1) + 'kg') : '';
  if (!dayItem.hasMeals) {
    document.getElementById('inspector-values').innerHTML = '<span class="text-slate-400">食事記録なし' + wText + '</span>';
  } else {
    document.getElementById('inspector-values').innerHTML =
      '<span>摂取: <strong class="text-slate-900">' + dayItem.calories.toLocaleString() + ' kcal</strong></span>' +
      '<span>P: <strong class="text-blue-600">' + dayItem.protein.toFixed(1) + 'g</strong></span>' +
      '<span>F: <strong class="text-amber-600">' + dayItem.fat.toFixed(1) + 'g</strong></span>' +
      '<span>C: <strong class="text-purple-600">' + dayItem.carbs.toFixed(1) + 'g</strong></span>' +
      (dayItem.weight !== null ? '<span>体重: <strong class="text-emerald-700">' + dayItem.weight.toFixed(1) + 'kg</strong></span>' : '');
  }
}

function renderTrendsView() {
  const series = buildRangeSeries(trendRangeDays);
  const goalCal = Number(dailyGoals.calories) || 2500;
  document.getElementById('chart-goal-cal-label').textContent = goalCal.toLocaleString();

  const loggedDays = series.filter(d => d.hasMeals);
  const loggedCount = loggedDays.length;
  const totalCal = loggedDays.reduce((s, d) => s + d.calories, 0);
  const totalP = loggedDays.reduce((s, d) => s + d.protein, 0);
  const totalF = loggedDays.reduce((s, d) => s + d.fat, 0);
  const totalC = loggedDays.reduce((s, d) => s + d.carbs, 0);
  const totalFiber = loggedDays.reduce((s, d) => s + d.fiber, 0);
  const totalSalt = loggedDays.reduce((s, d) => s + d.salt, 0);

  const avgCal = loggedCount > 0 ? Math.round(totalCal / loggedCount) : 0;
  const avgP = loggedCount > 0 ? (totalP / loggedCount) : 0;
  const avgF = loggedCount > 0 ? (totalF / loggedCount) : 0;
  const avgC = loggedCount > 0 ? (totalC / loggedCount) : 0;
  const avgFiber = loggedCount > 0 ? (totalFiber / loggedCount) : 0;
  const avgSalt = loggedCount > 0 ? (totalSalt / loggedCount) : 0;
  const onTargetCount = loggedDays.filter(d => d.calories <= goalCal).length;

  document.getElementById('kpi-avg-cal').textContent = avgCal.toLocaleString();
  const calDiff = avgCal - goalCal;
  document.getElementById('kpi-avg-cal-sub').textContent = loggedCount > 0
    ? ('目標 ' + goalCal.toLocaleString() + 'kcal 比: ' + (calDiff > 0 ? '+' : '') + calDiff.toLocaleString() + 'kcal')
    : ('目標: ' + goalCal.toLocaleString() + ' kcal');

  document.getElementById('kpi-avg-protein').textContent = avgP.toFixed(1);
  document.getElementById('kpi-avg-protein-sub').textContent = '目標: ' + dailyGoals.protein + 'g (体重×1.5g)';
  document.getElementById('kpi-logged-days').textContent = loggedCount;
  document.getElementById('kpi-total-days').textContent = '/ ' + trendRangeDays + '日';
  document.getElementById('kpi-on-target-days').textContent = '目標カロリー内: ' + onTargetCount + '日';

  const weightPoints = series.filter(d => d.weight !== null);
  if (weightPoints.length >= 2) {
    const firstW = weightPoints[0].weight;
    const lastW = weightPoints[weightPoints.length - 1].weight;
    const deltaW = (lastW - firstW).toFixed(1);
    const deltaEl = document.getElementById('kpi-weight-delta');
    deltaEl.textContent = (deltaW > 0 ? '+' : '') + deltaW;
    deltaEl.className = Number(deltaW) <= 0 ? 'text-2xl font-extrabold text-emerald-600' : 'text-2xl font-extrabold text-amber-600';
    document.getElementById('kpi-weight-range').textContent = firstW.toFixed(1) + 'kg → ' + lastW.toFixed(1) + 'kg';
  } else if (weightPoints.length === 1) {
    document.getElementById('kpi-weight-delta').textContent = '0.0';
    document.getElementById('kpi-weight-range').textContent = '記録: ' + weightPoints[0].weight.toFixed(1) + 'kg';
  } else {
    document.getElementById('kpi-weight-delta').textContent = '--';
    document.getElementById('kpi-weight-range').textContent = '現在設定: ' + Number(userProfile.weight).toFixed(1) + 'kg';
  }

  const pCal = avgP * 4;
  const fCal = avgF * 9;
  const cCal = avgC * 4;
  const macroCalSum = Math.max(1, pCal + fCal + cCal);
  const pPct = loggedCount > 0 ? Math.round((pCal / macroCalSum) * 100) : 0;
  const fPct = loggedCount > 0 ? Math.round((fCal / macroCalSum) * 100) : 0;
  const cPct = loggedCount > 0 ? Math.max(0, 100 - pPct - fPct) : 0;

  document.getElementById('pfc-ratio-p').textContent = pPct;
  document.getElementById('pfc-ratio-f').textContent = fPct;
  document.getElementById('pfc-ratio-c').textContent = cPct;
  document.getElementById('pfc-stack-p').style.width = (loggedCount > 0 ? pPct : 33) + '%';
  document.getElementById('pfc-stack-f').style.width = (loggedCount > 0 ? fPct : 20) + '%';
  document.getElementById('pfc-stack-c').style.width = (loggedCount > 0 ? cPct : 47) + '%';

  document.getElementById('pfc-avg-p').textContent = avgP.toFixed(1);
  document.getElementById('pfc-target-p').textContent = dailyGoals.protein;
  document.getElementById('pfc-avg-f').textContent = avgF.toFixed(1);
  document.getElementById('pfc-target-f').textContent = dailyGoals.fat;
  document.getElementById('pfc-avg-c').textContent = avgC.toFixed(1);
  document.getElementById('pfc-target-c').textContent = dailyGoals.carbs;
  document.getElementById('pfc-avg-fiber').textContent = avgFiber.toFixed(1);
  document.getElementById('pfc-target-fiber').textContent = dailyGoals.fiber || 21;
  document.getElementById('pfc-avg-salt').textContent = avgSalt.toFixed(1);
  document.getElementById('pfc-target-salt').textContent = dailyGoals.salt || 7.5;

  const commentEl = document.getElementById('trends-ai-comment');
  if (loggedCount === 0) {
    commentEl.textContent = 'まだ期間内の食事データがありません。「日別の食事記録」から食事を追加すると自動でグラフと栄養評価が生成されます。';
  } else {
    const msgs = [];
    if (avgP >= dailyGoals.protein * 0.9) msgs.push('タンパク質は目標（' + dailyGoals.protein + 'g）に近い理想的な水準を維持できています。');
    else msgs.push('タンパク質が目標よりやや少なめ（平均 ' + avgP.toFixed(1) + 'g）です。鶏むね肉やプロテインを1品足すと達成しやすくなります。');
    if (fPct <= 22) msgs.push('脂質比率も約' + fPct + '%と目標の20%ラインにしっかり抑えられています。');
    else msgs.push('脂質比率が' + fPct + '%とやや高めです。揚げ物や麺類のスープ量を意識するとさらに改善します。');
    commentEl.textContent = msgs.join(' ');
  }

  updateInspectorForDay(series[series.length - 1]);
  renderCalorieTrendChart(series, goalCal);
  renderWeightTrendChart(series);
}

function renderCalorieTrendChart(series, goalCal) {
  const svg = document.getElementById('calorie-trend-svg');
  const W = 760, H = 220, padL = 48, padR = 16, padT = 18, padB = 32;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const maxDataCal = Math.max.apply(null, series.map(d => d.calories));
  const yMax = Math.max(goalCal * 1.25, maxDataCal * 1.15, 1000);
  const getY = (val) => padT + plotH - (val / yMax) * plotH;
  const goalY = getY(goalCal);

  let html = '';
  [0, 0.5, 1].forEach(ratio => {
    const val = Math.round(yMax * ratio);
    const y = getY(val);
    html += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="#e2e8f0" stroke-width="1" />';
    html += '<text x="' + (padL - 6) + '" y="' + (y + 3.5) + '" text-anchor="end" fill="#94a3b8" font-size="10" font-weight="600">' + val + '</text>';
  });

  const count = series.length;
  const slotW = plotW / count;
  const barW = Math.max(6, Math.min(34, slotW * 0.62));

  series.forEach((d, idx) => {
    const cx = padL + slotW * idx + slotW / 2;
    const x = cx - barW / 2;
    const barH = (d.calories / yMax) * plotH;
    const fill = !d.hasMeals ? '#e2e8f0' : (d.calories > goalCal ? '#f43f5e' : '#10b981');
    const displayH = d.hasMeals ? Math.max(3, barH) : 3;
    const displayY = padT + plotH - displayH;

    html += '<g class="cursor-pointer" data-day-idx="' + idx + '">';
    html += '<rect x="' + (padL + slotW * idx) + '" y="' + padT + '" width="' + slotW + '" height="' + plotH + '" fill="transparent" />';
    html += '<rect x="' + x + '" y="' + displayY + '" width="' + barW + '" height="' + displayH + '" rx="4" fill="' + fill + '" opacity="0.9" />';
    if (count <= 7 && d.hasMeals) {
      html += '<text x="' + cx + '" y="' + Math.max(12, displayY - 5) + '" text-anchor="middle" fill="#334155" font-size="10" font-weight="700">' + d.calories + '</text>';
    }
    if (count <= 7 || idx % 5 === 0 || idx === count - 1) {
      html += '<text x="' + cx + '" y="' + (H - 10) + '" text-anchor="middle" fill="#64748b" font-size="10" font-weight="600">' + d.label + '</text>';
    }
    html += '</g>';
  });

  html += '<line x1="' + padL + '" y1="' + goalY + '" x2="' + (W - padR) + '" y2="' + goalY + '" stroke="#0f172a" stroke-width="1.5" stroke-dasharray="5,4" />';
  html += '<rect x="' + (W - padR - 86) + '" y="' + Math.max(2, goalY - 16) + '" width="86" height="15" rx="4" fill="#0f172a" />';
  html += '<text x="' + (W - padR - 43) + '" y="' + Math.max(12, goalY - 5.5) + '" text-anchor="middle" fill="#ffffff" font-size="9" font-weight="700">目標 ' + goalCal + 'kcal</text>';

  svg.innerHTML = html;
  svg.querySelectorAll('[data-day-idx]').forEach(el => {
    const idx = Number(el.getAttribute('data-day-idx'));
    el.addEventListener('mouseenter', () => updateInspectorForDay(series[idx]));
    el.addEventListener('click', () => updateInspectorForDay(series[idx]));
  });
}

function renderWeightTrendChart(series) {
  const svg = document.getElementById('weight-trend-svg');
  const W = 520, H = 200, padL = 46, padR = 18, padT = 20, padB = 30;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const validPts = series.map((d, idx) => ({ idx, date: d.date, label: d.label, weight: d.weight, raw: d })).filter(p => p.weight !== null);

  if (validPts.length === 0) {
    svg.innerHTML =
      '<rect x="' + padL + '" y="' + padT + '" width="' + plotW + '" height="' + plotH + '" rx="12" fill="#f8fafc" stroke="#e2e8f0" stroke-dasharray="4,4" />' +
      '<text x="' + (W / 2) + '" y="' + (H / 2 - 4) + '" text-anchor="middle" fill="#64748b" font-size="12" font-weight="700">期間内の体重データがまだありません</text>' +
      '<text x="' + (W / 2) + '" y="' + (H / 2 + 15) + '" text-anchor="middle" fill="#94a3b8" font-size="10">「体重同期」または「+ 体重を記録・同期」から追加できます</text>';
    return;
  }

  const weights = validPts.map(p => p.weight);
  const minW = Math.min.apply(null, weights) - 1.0;
  const maxW = Math.max.apply(null, weights) + 1.0;
  const rangeW = Math.max(1, maxW - minW);
  const getX = (idx) => padL + (series.length <= 1 ? plotW / 2 : (idx / (series.length - 1)) * plotW);
  const getY = (w) => padT + plotH - ((w - minW) / rangeW) * plotH;

  let html = '';
  [0, 0.5, 1].forEach(ratio => {
    const val = minW + rangeW * ratio;
    const y = getY(val);
    html += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="#e2e8f0" stroke-width="1" />';
    html += '<text x="' + (padL - 6) + '" y="' + (y + 3.5) + '" text-anchor="end" fill="#94a3b8" font-size="10" font-weight="600">' + val.toFixed(1) + '</text>';
  });

  series.forEach((d, idx) => {
    if (series.length <= 7 || idx % 6 === 0 || idx === series.length - 1) {
      html += '<text x="' + getX(idx) + '" y="' + (H - 8) + '" text-anchor="middle" fill="#64748b" font-size="10" font-weight="600">' + d.label + '</text>';
    }
  });

  const coords = validPts.map(p => ({ x: getX(p.idx), y: getY(p.weight), pt: p }));
  if (coords.length >= 2) {
    const linePath = coords.map((c, i) => (i === 0 ? 'M' : 'L') + c.x.toFixed(1) + ',' + c.y.toFixed(1)).join(' ');
    const areaPath = linePath + ' L' + coords[coords.length - 1].x.toFixed(1) + ',' + (padT + plotH) + ' L' + coords[0].x.toFixed(1) + ',' + (padT + plotH) + ' Z';
    html += '<path d="' + areaPath + '" fill="#10b981" opacity="0.12" />';
    html += '<path d="' + linePath + '" fill="none" stroke="#059669" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />';
  }

  coords.forEach((c, i) => {
    html += '<g class="cursor-pointer" data-w-idx="' + i + '">';
    html += '<circle cx="' + c.x + '" cy="' + c.y + '" r="4.5" fill="#ffffff" stroke="#059669" stroke-width="2.5" />';
    if (coords.length <= 10 || i === 0 || i === coords.length - 1) {
      html += '<text x="' + c.x + '" y="' + Math.max(12, c.y - 8) + '" text-anchor="middle" fill="#065f46" font-size="10" font-weight="700">' + c.pt.weight.toFixed(1) + '</text>';
    }
    html += '</g>';
  });

  svg.innerHTML = html;
  svg.querySelectorAll('[data-w-idx]').forEach(el => {
    const i = Number(el.getAttribute('data-w-idx'));
    el.addEventListener('mouseenter', () => updateInspectorForDay(coords[i].pt.raw));
    el.addEventListener('click', () => updateInspectorForDay(coords[i].pt.raw));
  });
}

document.addEventListener('DOMContentLoaded', function () {
  const picker = document.getElementById('header-date-picker');
  if (picker) {
    picker.addEventListener('change', function (e) {
      if (e.target.value) {
        selectedDate = e.target.value;
        renderDashboard();
      }
    });
  }
});
