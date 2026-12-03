/* Shared helpers for every page. Requires data/questions.js to be loaded first (where needed). */

(function () {
  const bank = window.QUESTION_BANK || {};

  // Mock exam presets: which subjects each mock exam draws from.
  const groupOf = c => c.group || 'bjmp';
  window.QUIZ_PRESETS = {
    'all': { name: 'BJMP Full Mock Exam', cats: Object.keys(bank).filter(k => groupOf(bank[k]) === 'bjmp') },
    'napolcom': { name: 'NAPOLCOM PNP Entrance Mock Exam', cats: ['napolcom_pnp', 'napolcom_police', 'general', 'constitution', 'crimlaw', 'verbal', 'math', 'neuro'] },
    'cse-pro': { name: 'CSE Professional Mock Exam', cats: ['cse_verbal', 'cse_analytical', 'cse_numerical', 'cse_geninfo', 'verbal', 'math', 'constitution'] },
    'cse-sub': { name: 'CSE Sub-Professional Mock Exam', cats: ['cse_verbal', 'cse_numerical', 'cse_clerical', 'cse_geninfo', 'verbal', 'math'] },
  };

  window.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  document.addEventListener('DOMContentLoaded', () => {
    // Subject cards: <div class="grid" data-cards="bjmp|cse|napolcom"></div>
    document.querySelectorAll('[data-cards]').forEach(el => {
      const group = el.dataset.cards;
      el.insertAdjacentHTML('afterbegin', Object.keys(bank).filter(k => groupOf(bank[k]) === group).map(k => {
        const c = bank[k];
        return `<div class="card">
          <div class="card-icon">${c.icon}</div>
          <h3>${esc(c.name)}</h3>
          <p>${esc(c.desc)}</p>
          <p class="muted">${c.questions.length} questions</p>
          <div class="card-actions">
            <a class="btn btn-sm" href="quiz.html?cat=${k}&mode=study">Study mode</a>
            <a class="btn btn-sm btn-ghost" href="quiz.html?cat=${k}&mode=exam&timer=1">Exam mode</a>
          </div>
        </div>`;
      }).join(''));
    });

    // Live counts: <span data-count="questions|subjects"></span>
    const total = Object.values(bank).reduce((n, c) => n + c.questions.length, 0);
    document.querySelectorAll('[data-count="questions"]').forEach(el => el.textContent = total);
    document.querySelectorAll('[data-count="subjects"]').forEach(el => el.textContent = Object.keys(bank).length);

    // Best score
    const best = document.getElementById('best-score');
    if (best) {
      try {
        const h = JSON.parse(localStorage.getItem('bjmp_scores') || '[]');
        if (h.length) best.textContent = Math.max(...h.map(s => s.pct)) + '%';
      } catch (e) {}
    }

    // Footer year
    document.querySelectorAll('[data-year]').forEach(el => el.textContent = new Date().getFullYear());
  });
})();
