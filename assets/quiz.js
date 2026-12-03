(function () {
  const bank = window.QUESTION_BANK || {};
  const presets = window.QUIZ_PRESETS || {};
  const app = document.getElementById('quiz-app');
  const setup = document.getElementById('quiz-setup');

  // Read the quiz settings from the URL, e.g. quiz.html?cat=bjmp&mode=exam&timer=1&n=20
  const params = new URLSearchParams(location.search);
  const cat = params.get('cat') || '';

  if (!presets[cat] && !bank[cat]) {
    // No (valid) subject chosen: show the setup form with every subject listed.
    setup.querySelectorAll('optgroup[data-group]').forEach(g => {
      g.innerHTML = Object.keys(bank).filter(k => (bank[k].group || 'bjmp') === g.dataset.group)
        .map(k => `<option value="${k}">${bank[k].icon} ${String(bank[k].name).replace(/</g, '&lt;')} (${bank[k].questions.length})</option>`).join('');
    });
    app.style.display = 'none';
    return;
  }
  setup.style.display = 'none';


  const keys = presets[cat] ? presets[cat].cats : [cat];
  const pool = [];
  keys.forEach(k => (bank[k] ? bank[k].questions : []).forEach(q => pool.push(Object.assign({ cat: k }, q))));
  const cfg = {
    title: presets[cat] ? presets[cat].name : bank[cat].name,
    mode: params.get('mode') === 'exam' ? 'exam' : 'study',
    timer: !!params.get('timer'),
    n: parseInt(params.get('n') || '0', 10) || 0,
    cats: Object.fromEntries(Object.keys(bank).map(k => [k, bank[k].name])),
    // CSE passing rate is 80%; 70% is the practice target elsewhere.
    pass: cat.startsWith('cse') ? 80 : 70,
  };
  document.title = cfg.title + ' | ReviewMate';

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = arr => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // Build the question set: shuffle questions, then shuffle each question's choices.
  let picked = shuffle(pool);
  if (cfg.n > 0) picked = picked.slice(0, cfg.n);
  const questions = picked.map(q => {
    const order = shuffle(q.c.map((_, i) => i));
    return {
      q: q.q,
      e: q.e,
      cat: q.cat,
      choices: order.map(i => q.c[i]),
      answer: order.indexOf(q.a),
    };
  });

  const answers = new Array(questions.length).fill(null);
  const flagged = new Array(questions.length).fill(false);
  let current = 0;
  let finished = false;
  let secondsLeft = cfg.timer ? questions.length * 60 : 0;
  let timerId = null;
  const startedAt = Date.now();

  /* ===================== ANTI-CHEATING (Exam mode only) =====================
   * Shows a SweetAlert warning when the examinee:
   *   - presses Alt+Tab / clicks another window (window blur)
   *   - switches browser tabs or minimizes the browser (visibilitychange)
   *   - moves the cursor outside the exam page (mouseleave)
   * After MAX_WARNINGS warnings the exam is submitted automatically.
   */
  const MAX_WARNINGS = 3;
  const antiCheat = cfg.mode === 'exam';
  let monitoring = false;      // turns on after the examinee clicks "Start exam"
  let violations = 0;
  let lastViolation = 0;
  let warningOpen = false;
  const log = [];              // what happened, for the results page

  const THEME = { confirmButtonColor: '#1d3a6b', cancelButtonColor: '#98a2b3' };
  function swal(opts) {
    if (window.Swal) return Swal.fire(Object.assign({}, THEME, opts));
    // Fallback if the SweetAlert library could not load (e.g. offline)
    const text = (opts.title || '') + '\n\n' + String(opts.text || opts.html || '').replace(/<[^>]+>/g, '');
    return Promise.resolve({ isConfirmed: opts.showCancelButton ? confirm(text) : (alert(text), true) });
  }

  function warningHtml(reason) {
    return `<p>${reason}</p>
      <p style="margin-top:10px">Stay on the exam page until you submit.
      After <b>${MAX_WARNINGS}</b> warnings your exam will be <b>submitted automatically</b>.</p>`;
  }

  function violation(reason) {
    if (!antiCheat || !monitoring || finished) return;
    // One Alt+Tab can fire several events (blur, visibility, mouseleave): count it once.
    const now = Date.now();
    if (now - lastViolation < 1500) return;
    lastViolation = now;
    violations++;
    log.push({ reason, at: new Date().toLocaleTimeString(), question: current + 1 });
    const badge = document.getElementById('warn-count');
    if (badge) { badge.textContent = `⚠ Warnings: ${violations}/${MAX_WARNINGS}`; badge.classList.add('hot'); }

    if (violations >= MAX_WARNINGS) {
      finish(true);
      if (window.Swal && Swal.isVisible()) Swal.close();
      swal({ icon: 'error', title: 'Exam submitted automatically',
        html: `You left the exam page <b>${violations}</b> times, so your exam was submitted.`,
        confirmButtonText: 'See my results', allowOutsideClick: false, allowEscapeKey: false });
      return;
    }

    const title = `⚠️ Warning ${violations} of ${MAX_WARNINGS}`;
    if (warningOpen && window.Swal && Swal.isVisible()) {
      // Already showing a warning: just update it with the new count.
      Swal.update({ title, html: warningHtml(reason) });
      return;
    }
    warningOpen = true;
    swal({ icon: 'warning', title, html: warningHtml(reason), confirmButtonText: 'Return to exam',
      allowOutsideClick: false, allowEscapeKey: false }).then(() => { warningOpen = false; });
  }

  if (antiCheat) {
    window.addEventListener('blur', () => violation('You switched to another window or app (e.g. <b>Alt+Tab</b>).'));
    document.addEventListener('visibilitychange', () => { if (document.hidden) violation('You switched to another <b>browser tab</b> or minimized the browser.'); });
    document.documentElement.addEventListener('mouseleave', () => violation('Your <b>cursor left the exam page</b>.'));
    // Discourage copying questions during the exam
    ['copy', 'cut', 'contextmenu'].forEach(ev => document.addEventListener(ev, e => { if (monitoring && !finished) e.preventDefault(); }));
  }
  /* ========================================================================== */

  function fmtTime(s) {
    const m = Math.floor(s / 60), r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function render() {
    if (finished) return;
    const q = questions[current];
    const chosen = answers[current];
    const reveal = cfg.mode === 'study' && chosen !== null;
    const answeredCount = answers.filter(a => a !== null).length;

    app.innerHTML = `
      <div class="quiz-head">
        <div>
          <h1>${esc(cfg.title)}</h1>
          <span class="badge">${cfg.mode === 'exam' ? 'Exam mode' : 'Study mode'}</span>
          <span class="badge badge-light">${esc(cfg.cats[q.cat] || '')}</span>
          ${antiCheat ? `<span class="badge badge-warn ${violations ? 'hot' : ''}" id="warn-count">⚠ Warnings: ${violations}/${MAX_WARNINGS}</span>` : ''}
        </div>
        ${cfg.timer ? `<div class="timer ${secondsLeft < 60 ? 'low' : ''}" id="timer">⏱ ${fmtTime(secondsLeft)}</div>` : ''}
      </div>
      <div class="progress"><div style="width:${(answeredCount / questions.length) * 100}%"></div></div>
      <p class="muted">Question ${current + 1} of ${questions.length} &middot; ${answeredCount} answered</p>

      <div class="panel question">
        <h2>${esc(q.q)}</h2>
        <div class="choices">
          ${q.choices.map((c, i) => {
            let cls = 'choice';
            if (chosen === i) cls += ' selected';
            if (reveal && i === q.answer) cls += ' correct';
            if (reveal && chosen === i && i !== q.answer) cls += ' wrong';
            return `<button class="${cls}" data-i="${i}" ${reveal ? 'disabled' : ''}>
                      <span class="letter">${'ABCD'[i]}</span><span>${esc(c)}</span>
                    </button>`;
          }).join('')}
        </div>
        ${reveal ? `<div class="explain ${chosen === q.answer ? 'ok' : 'bad'}">
            <strong>${chosen === q.answer ? '✔ Correct!' : '✘ Incorrect.'}</strong> ${esc(q.e)}
          </div>` : ''}
      </div>

      <div class="quiz-nav">
        <button class="btn btn-ghost" id="prev" ${current === 0 ? 'disabled' : ''}>← Previous</button>
        ${cfg.mode === 'exam' ? `<button class="btn btn-ghost" id="flag">${flagged[current] ? '🚩 Flagged' : '⚑ Flag for review'}</button>` : ''}
        ${current < questions.length - 1
          ? `<button class="btn" id="next">Next →</button>`
          : `<button class="btn btn-gold" id="submit">Submit</button>`}
      </div>

      <div class="dots">
        ${questions.map((_, i) => {
          let cls = 'dot';
          if (answers[i] !== null) cls += ' done';
          if (flagged[i]) cls += ' flag';
          if (i === current) cls += ' cur';
          return `<button class="${cls}" data-go="${i}">${i + 1}</button>`;
        }).join('')}
      </div>
      <p class="center"><button class="link" id="submit-any">Submit now</button></p>
    `;

    app.querySelectorAll('.choice').forEach(b => b.addEventListener('click', () => {
      answers[current] = Number(b.dataset.i);
      render();
    }));
    app.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
      current = Number(b.dataset.go); render();
    }));
    const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    on('prev', () => { current--; render(); });
    on('next', () => { current++; render(); });
    on('flag', () => { flagged[current] = !flagged[current]; render(); });
    on('submit', confirmSubmit);
    on('submit-any', confirmSubmit);
  }

  function confirmSubmit() {
    const unanswered = answers.filter(a => a === null).length;
    if (!unanswered) return finish();
    swal({ icon: 'question', title: 'Submit your exam?',
      html: `You have <b>${unanswered}</b> unanswered question(s).`,
      showCancelButton: true, confirmButtonText: 'Submit anyway', cancelButtonText: 'Keep answering' })
      .then(r => { if (r.isConfirmed) finish(); });
  }

  function finish(autoSubmitted = false) {
    if (finished) return;
    finished = true;
    clearInterval(timerId);
    const correct = questions.reduce((n, q, i) => n + (answers[i] === q.answer ? 1 : 0), 0);
    const pct = Math.round((correct / questions.length) * 100);
    const passed = pct >= (cfg.pass || 70);
    const elapsed = Math.round((Date.now() - startedAt) / 1000);

    // Per-subject breakdown
    const by = {};
    questions.forEach((q, i) => {
      by[q.cat] = by[q.cat] || { right: 0, total: 0 };
      by[q.cat].total++;
      if (answers[i] === q.answer) by[q.cat].right++;
    });

    // Save to history
    try {
      const h = JSON.parse(localStorage.getItem('bjmp_scores') || '[]');
      h.unshift({ title: cfg.title, mode: cfg.mode, pass: cfg.pass || 70, correct, total: questions.length, pct, time: elapsed, violations, autoSubmitted, date: new Date().toISOString() });
      localStorage.setItem('bjmp_scores', JSON.stringify(h.slice(0, 100)));
    } catch (e) {}

    app.innerHTML = `
      <div class="panel result ${passed ? 'pass' : 'fail'}">
        <h1>${passed ? '🎉 Great job!' : '📖 Keep reviewing!'}</h1>
        <div class="score-ring" style="--p:${pct}"><span>${pct}%</span></div>
        <p><strong>${correct}</strong> out of <strong>${questions.length}</strong> correct &middot; Time: ${fmtTime(elapsed)}</p>
        <p class="muted">Passing target: ${cfg.pass || 70}% or higher.</p>
        ${antiCheat ? (violations ? `<div class="cheat-log">
            <strong>${autoSubmitted ? '⛔ Auto-submitted:' : '⚠'} ${violations} anti-cheating warning${violations > 1 ? 's' : ''}</strong>
            <ul>${log.map(l => `<li>${l.at}, question ${l.question}: ${l.reason.replace(/<[^>]+>/g, '')}</li>`).join('')}</ul>
          </div>` : `<p class="ok-note">✔ No anti-cheating warnings. You stayed on the exam page the whole time.</p>`) : ''}
        <div class="hero-actions center">
          <a class="btn" href="${location.href}">Retake (new shuffle)</a>
          <a class="btn btn-ghost" href="quiz.html">Choose another quiz</a>
          <a class="btn btn-ghost" href="scores.html">My scores</a>
        </div>
      </div>

      <h2 class="section-title">Score by subject</h2>
      <div class="panel">
        ${Object.keys(by).map(k => {
          const p = Math.round(by[k].right / by[k].total * 100);
          return `<div class="bar-row"><span>${esc(cfg.cats[k])}</span>
            <div class="bar"><div style="width:${p}%" class="${p >= (cfg.pass || 70) ? 'good' : 'weak'}"></div></div>
            <b>${by[k].right}/${by[k].total}</b></div>`;
        }).join('')}
      </div>

      <h2 class="section-title">Review answers</h2>
      <div class="filter"><label class="check"><input type="checkbox" id="only-wrong"> Show wrong answers only</label></div>
      <div id="review">
        ${questions.map((q, i) => {
          const ok = answers[i] === q.answer;
          return `<div class="panel review-item ${ok ? 'ok' : 'bad'}">
            <p><strong>${i + 1}. ${esc(q.q)}</strong></p>
            <p>Your answer: ${answers[i] === null ? '<em>No answer</em>' : esc(q.choices[answers[i]])} ${ok ? '✔' : '✘'}</p>
            ${ok ? '' : `<p>Correct answer: <strong>${esc(q.choices[q.answer])}</strong></p>`}
            <p class="muted">${esc(q.e)}</p>
          </div>`;
        }).join('')}
      </div>
    `;
    document.getElementById('only-wrong').addEventListener('change', e => {
      app.querySelectorAll('.review-item.ok').forEach(el => el.style.display = e.target.checked ? 'none' : '');
    });
    window.scrollTo(0, 0);
  }

  if (!questions.length) {
    app.innerHTML = '<div class="panel">No questions found for this subject.</div>';
    return;
  }

  function startTimer() {
    if (!cfg.timer) return;
    timerId = setInterval(() => {
      secondsLeft--;
      const el = document.getElementById('timer');
      if (el) { el.textContent = '⏱ ' + fmtTime(secondsLeft); el.classList.toggle('low', secondsLeft < 60); }
      if (secondsLeft <= 0) {
        finish();
        swal({ icon: 'info', title: "Time's up!", text: 'Your answers have been submitted.', confirmButtonText: 'See my results' });
      }
    }, 1000);
  }

  window.addEventListener('beforeunload', e => { if (!finished && answers.some(a => a !== null)) { e.preventDefault(); e.returnValue = ''; } });
  render();

  if (antiCheat) {
    // Explain the rules first; the timer and monitoring start when the examinee is ready.
    swal({
      icon: 'info',
      title: 'Exam rules',
      html: `<div style="text-align:left">
          <p>Anti-cheating is <b>ON</b> for this exam. You will get a warning if you:</p>
          <ul style="margin:8px 0 8px 20px">
            <li>press <b>Alt+Tab</b> or switch to another app or window</li>
            <li>switch to another <b>browser tab</b> or minimize the browser</li>
            <li>move your <b>cursor outside</b> the exam page</li>
          </ul>
          <p>After <b>${MAX_WARNINGS} warnings</b>, your exam is <b>submitted automatically</b>.${cfg.timer ? ` You have <b>${fmtTime(secondsLeft)}</b> to finish.` : ''}</p>
        </div>`,
      confirmButtonText: 'Start exam',
      allowOutsideClick: false,
      allowEscapeKey: false,
    }).then(() => {
      monitoring = true;
      lastViolation = Date.now(); // ignore the click that closed this dialog
      startTimer();
    });
  } else {
    startTimer();
  }
})();
