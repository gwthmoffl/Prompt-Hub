/**
 * PromptHub – AI Prompt Marketplace
 * Uses db.js for data (Firebase when configured, else localStorage).
 */

const CATEGORIES = ['Image', 'Video', 'Coding', 'Trading', 'Marketing', 'YouTube', 'Free AI'];
const THEME_KEY = 'prompthub_theme';

/* ============================================
   Theme (Dark / Light mode)
   ============================================ */
function getTheme() {
  return localStorage.getItem(THEME_KEY) || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}

function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);
}

function toggleTheme() {
  const curr = getTheme();
  const next = curr === 'dark' ? 'light' : 'dark';
  setTheme(next);
}

function initTheme() {
  setTheme(getTheme());
  const el = document.getElementById('nav-theme');
  if (!el) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'theme-toggle';
  btn.setAttribute('aria-label', 'Toggle dark/light mode');
  btn.innerHTML = '<span class="icon-dark" aria-hidden="true">&#9790;</span><span class="icon-light" aria-hidden="true">&#9728;</span>';
  btn.addEventListener('click', () => { toggleTheme(); });
  el.appendChild(btn);
}

function getDB() {
  return window.PromptHubDB || (console.warn('db.js not loaded'), null);
}

function getPrompts() {
  const db = getDB();
  return db ? db.getPrompts() : [];
}

function getUser() {
  const db = getDB();
  return db ? db.getUser() : null;
}

/* ============================================
   Shared DOM – Cards, Copy, Like
   ============================================ */
function renderPromptCard(prompt, options = {}) {
  const { showEditDelete = false, onDelete, onEdit } = options;
  const card = document.createElement('article');
  card.className = 'prompt-card';
  card.dataset.id = prompt.id;

  const desc = (prompt.description || '').slice(0, 120) + (prompt.description && prompt.description.length > 120 ? '...' : '');
  const likes = typeof prompt.likes === 'number' ? prompt.likes : 0;
  const liked = (prompt.likedBy || []).indexOf(getUser()?.id) !== -1;

  card.innerHTML = `
    <h3 class="prompt-card-title">${escapeHtml(prompt.title)}</h3>
    <span class="prompt-card-category">${escapeHtml(prompt.category)}</span>
    <p class="prompt-card-desc">${escapeHtml(desc)}</p>
    <div class="prompt-card-actions">
      <div class="prompt-card-actions-row">
        <button type="button" class="btn btn-primary btn-sm copy-btn" data-prompt="${escapeAttr(prompt.promptText)}">Copy</button>
        <button type="button" class="btn btn-secondary btn-sm view-btn" data-id="${escapeAttr(prompt.id)}">View</button>
        ${showEditDelete ? `
          <button type="button" class="btn btn-secondary btn-sm edit-btn">Edit</button>
          <button type="button" class="btn btn-danger btn-sm delete-btn">Delete</button>
        ` : ''}
      </div>
      <button type="button" class="like-btn ${liked ? 'liked' : ''}" aria-label="Like" data-id="${escapeAttr(prompt.id)}">
        ♥ <span class="like-count">${likes}</span>
      </button>
    </div>
  `;

  const copyBtn = card.querySelector('.copy-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      copyPromptToClipboard(prompt.promptText, copyBtn);
      if (typeof showToast === 'function') showToast('Copied!');
    });
  }

  const viewBtn = card.querySelector('.view-btn');
  if (viewBtn) {
    viewBtn.addEventListener('click', () => {
      window.location.href = `prompt.html?id=${encodeURIComponent(prompt.id)}`;
    });
  }

  const likeBtn = card.querySelector('.like-btn');
  if (likeBtn) {
    likeBtn.addEventListener('click', () => toggleLike(prompt.id, likeBtn));
  }

  if (showEditDelete) {
    const delBtn = card.querySelector('.delete-btn');
    const editBtn = card.querySelector('.edit-btn');
    if (delBtn && onDelete) delBtn.addEventListener('click', () => onDelete(prompt));
    if (editBtn && onEdit) editBtn.addEventListener('click', () => onEdit(prompt));
  }

  return card;
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function copyPromptToClipboard(text, buttonEl) {
  if (!text) return;
  navigator.clipboard.writeText(text).then(() => {
    const orig = buttonEl.textContent;
    buttonEl.textContent = 'Copied!';
    buttonEl.disabled = true;
    setTimeout(() => {
      buttonEl.textContent = orig;
      buttonEl.disabled = false;
    }, 2000);
  }).catch(() => {
    buttonEl.textContent = 'Copy failed';
    setTimeout(() => { buttonEl.textContent = 'Copy'; }, 2000);
  });
}

async function toggleLike(promptId, likeBtnEl) {
  const db = getDB();
  if (!db) return;
  const user = getUser();
  const prompts = getPrompts();
  const prompt = prompts.find(p => p.id === String(promptId));
  if (!prompt) return;

  prompt.likedBy = prompt.likedBy || [];
  const uid = user ? user.id : 'anon';
  const idx = prompt.likedBy.indexOf(uid);
  if (idx === -1) {
    prompt.likedBy.push(uid);
    prompt.likes = (prompt.likes || 0) + 1;
  } else {
    prompt.likedBy.splice(idx, 1);
    prompt.likes = Math.max(0, (prompt.likes || 1) - 1);
  }
  await db.updatePrompt(prompt.id, { likes: prompt.likes, likedBy: prompt.likedBy });

  likeBtnEl.classList.toggle('liked', prompt.likedBy.indexOf(uid) !== -1);
  const countEl = likeBtnEl.querySelector('.like-count');
  if (countEl) countEl.textContent = prompt.likes;
}

function renderPromptGrid(prompts, container, options = {}) {
  if (!container) return;
  container.innerHTML = '';
  if (!prompts.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = `
      <div class="empty-state-icon">📝</div>
      <h3 class="empty-state-title">${options.emptyTitle || 'No prompts yet'}</h3>
      <p class="empty-state-text">${options.emptyText || 'Be the first to add a prompt!'}</p>
      ${options.emptyCta ? options.emptyCta : ''}
    `;
    container.appendChild(empty);
    return;
  }
  prompts.forEach(p => {
    container.appendChild(renderPromptCard(p, options));
  });
}

/* ============================================
   Search & Category Filter
   ============================================ */
function filterPrompts(prompts, searchText, category) {
  let list = [...prompts];
  const q = (searchText || '').trim().toLowerCase();
  if (q) {
    list = list.filter(p =>
      (p.title && p.title.toLowerCase().includes(q)) ||
      (p.category && p.category.toLowerCase().includes(q)) ||
      (p.description && p.description.toLowerCase().includes(q))
    );
  }
  if (category && category !== 'All') {
    list = list.filter(p => p.category === category);
  }
  return list;
}

/* ============================================
   Mobile Nav Toggle
   ============================================ */
function initMobileNav() {
  const toggle = document.querySelector('.nav-toggle');
  const links = document.querySelector('.nav-links');
  if (!toggle || !links) return;
  toggle.addEventListener('click', () => links.classList.toggle('open'));
  links.querySelectorAll('a, button').forEach(el => {
    el.addEventListener('click', () => links.classList.remove('open'));
  });
}

/* ============================================
   Navbar: inject Login vs Dashboard/Profile
   ============================================ */
function renderNavAuth(container) {
  if (!container) return;
  const user = getUser();
  const db = getDB();
  container.innerHTML = '';
  if (user) {
    const profile = document.createElement('a');
    profile.href = 'profile.html';
    profile.textContent = 'Profile';
    container.appendChild(profile);
    if (db && db.signOut) {
      const logout = document.createElement('button');
      logout.type = 'button';
      logout.className = 'btn btn-secondary btn-sm';
      logout.textContent = 'Logout';
      logout.addEventListener('click', async () => { await db.signOut(); window.location.href = 'index.html'; });
      container.appendChild(logout);
    }
  } else {
    const login = document.createElement('a');
    login.href = 'login.html';
    login.className = 'btn btn-primary btn-sm';
    login.textContent = 'Login';
    container.appendChild(login);
  }
}

/* ============================================
   Page Detection & Init
   ============================================ */
function getPage() {
  const path = (window.location.pathname || '').replace(/^\//, '').toLowerCase();
  if (path === '' || path === 'index.html') return 'home';
  if (path === 'upload.html') return 'upload';
  if (path === 'login.html') return 'login';
  if (path === 'dashboard.html') return 'dashboard';
  if (path === 'profile.html') return 'profile';
  if (path === 'prompt.html') return 'prompt';
  return 'home';
}

function initHome() {
  const prompts = getPrompts();
  const gridEl = document.getElementById('prompts-grid');
  const searchEl = document.getElementById('search-input');
  const categoryPills = document.querySelectorAll('.category-pill');

  function applyFilters() {
    const searchText = searchEl ? searchEl.value : '';
    const activeCategory = document.querySelector('.category-pill.active');
    const category = activeCategory ? activeCategory.dataset.category : 'All';
    const filtered = filterPrompts(prompts, searchText, category);
    renderPromptGrid(filtered, gridEl, {
      emptyTitle: filtered.length === 0 && prompts.length > 0 ? 'No results' : 'No prompts yet',
      emptyText: filtered.length === 0 && prompts.length > 0 ? 'Try a different search or category.' : 'Be the first to add a prompt!',
      emptyCta: '<a href="upload.html" class="btn btn-primary">Upload a Prompt</a>'
    });
  }

  if (searchEl) searchEl.addEventListener('input', applyFilters);
  categoryPills.forEach(pill => {
    pill.addEventListener('click', () => {
      categoryPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      applyFilters();
    });
  });

  applyFilters();
  initMobileNav();
  renderNavAuth(document.getElementById('nav-auth'));
}

function initUpload() {
  const form = document.getElementById('upload-form');
  const messageEl = document.getElementById('form-message');
  const user = getUser();
  const isEdit = new URLSearchParams(window.location.search).get('edit');
  const db = getDB();

  if (form && !isEdit && db) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = (form.querySelector('[name="title"]') || {}).value?.trim();
      const category = (form.querySelector('[name="category"]') || {}).value;
      const description = (form.querySelector('[name="description"]') || {}).value?.trim();
      const promptText = (form.querySelector('[name="promptText"]') || {}).value?.trim();

      if (!title || !promptText) {
        if (messageEl) {
          messageEl.className = 'message error';
          messageEl.textContent = 'Please fill in at least Title and Prompt text.';
          messageEl.hidden = false;
        }
        return;
      }

      const newPrompt = {
        id: String(Date.now()),
        title,
        category: category || 'Coding',
        description: description || '',
        promptText,
        createdAt: Date.now(),
        authorId: user ? user.id : null,
        likes: 0,
        likedBy: []
      };
      try {
        await db.addPrompt(newPrompt);
        showToast('Prompt created successfully!');
        if (messageEl) {
          messageEl.className = 'message success';
          messageEl.textContent = 'Prompt saved successfully!';
          messageEl.hidden = false;
        }
        form.reset();
        setTimeout(() => {
          if (messageEl) messageEl.hidden = true;
          if (user) window.location.href = 'dashboard.html';
          else window.location.href = 'index.html';
        }, 1500);
      } catch (err) {
        if (messageEl) {
          messageEl.className = 'message error';
          messageEl.textContent = 'Failed to save. ' + (err.message || '');
          messageEl.hidden = false;
        }
      }
    });
  }

  initMobileNav();
  renderNavAuth(document.getElementById('nav-auth'));

  /* Character counters for upload form */
  const titleEl = form?.querySelector('[name="title"]');
  const descEl = form?.querySelector('[name="description"]');
  const titleCount = document.getElementById('title-count');
  const descCount = document.getElementById('desc-count');
  function updateCounts() {
    if (titleCount) titleCount.textContent = (titleEl?.value || '').length;
    if (descCount) descCount.textContent = (descEl?.value || '').length;
    if (descCount) descCount.classList.toggle('warn', (descEl?.value || '').length > 180);
  }
  titleEl?.addEventListener('input', updateCounts);
  descEl?.addEventListener('input', updateCounts);
  updateCounts();
}

function initLogin() {
  const form = document.getElementById('login-form');
  const db = getDB();
  if (form && db) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = (form.querySelector('[name="email"]') || {}).value?.trim() || 'user@example.com';
      const password = (form.querySelector('[name="password"]') || {}).value || 'demo123';
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        await db.signIn(email, password);
        window.location.href = 'dashboard.html';
      } catch (err) {
        if (submitBtn) submitBtn.disabled = false;
        const msg = document.getElementById('login-message');
        if (msg) {
          msg.className = 'message error';
          msg.textContent = err.message || 'Login failed';
          msg.hidden = false;
        }
      }
    });
  }
  initMobileNav();
  renderNavAuth(document.getElementById('nav-auth'));
}

function initDashboard() {
  const user = getUser();
  const contentEl = document.getElementById('dashboard-content');
  const statsEl = document.getElementById('dashboard-stats');

  if (!user) {
    if (contentEl) {
      contentEl.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-text">Log in to see your prompts.</p>
          <a href="login.html" class="btn btn-primary">Login</a>
        </div>
      `;
    }
    initMobileNav();
    renderNavAuth(document.getElementById('nav-auth'));
    return;
  }

  const prompts = getPrompts().filter(p => p.authorId === user.id);
  if (statsEl) {
    statsEl.innerHTML = `
      <div class="stat-card">
        <p class="stat-label">Total prompts</p>
        <p class="stat-value">${prompts.length}</p>
      </div>
    `;
  }

  const gridEl = document.getElementById('dashboard-grid');
  const db = getDB();
  async function render() {
    const list = getPrompts().filter(p => p.authorId === user.id);
    if (statsEl) {
      const statVal = statsEl.querySelector('.stat-value');
      if (statVal) statVal.textContent = list.length;
    }
    renderPromptGrid(list, gridEl, {
      showEditDelete: true,
      emptyTitle: "You haven't created any prompts yet",
      emptyText: 'Upload your first prompt and manage it here.',
      emptyCta: '<a href="upload.html" class="btn btn-primary">Upload a Prompt</a>',
      async onDelete(prompt) {
        if (!db) return;
        const ok = window.confirm('Delete this prompt? This cannot be undone.');
        if (!ok) return;
        await db.deletePrompt(prompt.id);
        showToast('Prompt deleted.');
        render();
      },
      onEdit(prompt) {
        window.location.href = `upload.html?edit=${prompt.id}`;
      }
    });
  }
  render();

  initMobileNav();
  renderNavAuth(document.getElementById('nav-auth'));
}

function initProfile() {
  const user = getUser();
  const contentEl = document.getElementById('profile-content');
  const nameEl = document.getElementById('profile-name');
  const emailEl = document.getElementById('profile-email');
  const statsEl = document.getElementById('profile-stats');
  const gridEl = document.getElementById('profile-grid');

  if (!user) {
    if (contentEl) {
      contentEl.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-text">Log in to view your profile.</p>
          <a href="login.html" class="btn btn-primary">Login</a>
        </div>
      `;
    }
    initMobileNav();
    renderNavAuth(document.getElementById('nav-auth'));
    return;
  }

  if (nameEl) nameEl.textContent = user.name || user.email || 'User';
  if (emailEl) emailEl.textContent = user.email || '';
  const myPrompts = getPrompts().filter(p => p.authorId === user.id);
  if (statsEl) {
    statsEl.innerHTML = `
      <div class="stat-card">
        <p class="stat-label">Total prompts</p>
        <p class="stat-value">${myPrompts.length}</p>
      </div>
    `;
  }
  renderPromptGrid(myPrompts, gridEl, {
    showEditDelete: true,
    emptyTitle: "You haven't created any prompts yet",
    emptyText: 'Your prompts will appear here.',
    emptyCta: '<a href="upload.html" class="btn btn-primary">Upload a Prompt</a>',
    onDelete: async (prompt) => {
      const db = getDB();
      if (!db) return;
      if (!window.confirm('Delete this prompt? This cannot be undone.')) return;
      await db.deletePrompt(prompt.id);
      showToast('Prompt deleted.');
      window.location.reload();
    },
    onEdit: (prompt) => { window.location.href = `upload.html?edit=${prompt.id}`; }
  });

  initMobileNav();
  renderNavAuth(document.getElementById('nav-auth'));
}

/* Toast notification for CRUD feedback */
function showToast(message, type = 'success') {
  const existing = document.getElementById('ph-toast');
  if (existing) existing.remove();
  const toast = document.createElement('div');
  toast.id = 'ph-toast';
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

/* Prompt detail page: prompt.html?id=... */
function initPromptDetail() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const container = document.getElementById('prompt-detail');
  if (!container) return;

  const prompts = getPrompts();
  const prompt = prompts.find(p => p.id === id);
  const user = getUser();
  const isOwner = user && prompt && prompt.authorId === user.id;
  const db = getDB();

  if (!id || !prompt) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">❓</div>
        <h3 class="empty-state-title">Prompt not found</h3>
        <p class="empty-state-text">The prompt you are looking for does not exist.</p>
        <a href="index.html" class="btn btn-primary">Back to Home</a>
      </div>
    `;
    initMobileNav();
    renderNavAuth(document.getElementById('nav-auth'));
    return;
  }

  container.innerHTML = `
    <article class="prompt-detail-card">
      <div class="prompt-detail-header">
        <h1 class="prompt-detail-title">${escapeHtml(prompt.title)}</h1>
        <span class="prompt-card-category">${escapeHtml(prompt.category)}</span>
      </div>
      ${prompt.description ? `<p class="prompt-detail-desc">${escapeHtml(prompt.description)}</p>` : ''}
      <div class="form-group">
        <label>Prompt text</label>
        <pre class="prompt-detail-text">${escapeHtml(prompt.promptText)}</pre>
      </div>
      <div class="prompt-detail-actions">
        <div class="prompt-detail-actions-row">
          <button type="button" class="btn btn-primary" id="detail-copy">Copy</button>
          <button type="button" class="like-btn ${(prompt.likedBy || []).indexOf(user?.id) !== -1 ? 'liked' : ''}" id="detail-like" aria-label="Like">
            ♥ <span class="like-count">${typeof prompt.likes === 'number' ? prompt.likes : 0}</span>
          </button>
          ${isOwner ? `
            <a href="upload.html?edit=${escapeAttr(prompt.id)}" class="btn btn-secondary">Edit</a>
            <button type="button" class="btn btn-danger" id="detail-delete">Delete</button>
          ` : ''}
          <a href="index.html" class="btn btn-secondary">Back</a>
        </div>
      </div>
    </article>
  `;

  const copyBtn = document.getElementById('detail-copy');
  if (copyBtn) copyBtn.addEventListener('click', () => {
    copyPromptToClipboard(prompt.promptText, copyBtn);
    showToast('Copied to clipboard!');
  });
  const likeBtn = document.getElementById('detail-like');
  if (likeBtn) likeBtn.addEventListener('click', () => toggleLike(prompt.id, likeBtn));

  const delBtn = document.getElementById('detail-delete');
  if (delBtn && db) {
    delBtn.addEventListener('click', async () => {
      if (!window.confirm('Delete this prompt? This cannot be undone.')) return;
      await db.deletePrompt(prompt.id);
      showToast('Prompt deleted.');
      window.location.href = 'dashboard.html';
    });
  }

  initMobileNav();
  renderNavAuth(document.getElementById('nav-auth'));
}

/* Edit mode: prefill form from ?edit=id */
function initUploadEdit() {
  const params = new URLSearchParams(window.location.search);
  const editId = params.get('edit');
  if (!editId) return;
  const form = document.getElementById('upload-form');
  if (!form) return;
  const db = getDB();
  const prompts = getPrompts();
  const prompt = prompts.find(p => p.id === editId);
  if (!prompt || !db) return;

  form.querySelector('[name="title"]').value = prompt.title || '';
  form.querySelector('[name="category"]').value = prompt.category || 'Coding';
  form.querySelector('[name="description"]').value = prompt.description || '';
  form.querySelector('[name="promptText"]').value = prompt.promptText || '';
  form.querySelector('[name="title"]')?.dispatchEvent(new Event('input'));
  form.querySelector('[name="description"]')?.dispatchEvent(new Event('input'));

  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.textContent = 'Update Prompt';

  form.onsubmit = async (e) => {
    e.preventDefault();
    const title = form.querySelector('[name="title"]').value?.trim();
    const category = form.querySelector('[name="category"]').value;
    const description = form.querySelector('[name="description"]').value?.trim();
    const promptText = form.querySelector('[name="promptText"]').value?.trim();
    if (!title || !promptText) return;

    await db.updatePrompt(editId, { title, category, description, promptText });
    showToast('Prompt updated!');
    window.location.href = 'dashboard.html';
  };
}

/* ============================================
   DOMContentLoaded – Route to page init (async for DB)
   ============================================ */
document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  const db = getDB();
  if (db && typeof db.init === 'function') {
    await db.init();
  }
  const page = getPage();
  if (page === 'home') initHome();
  else if (page === 'upload') { initUpload(); initUploadEdit(); }
  else if (page === 'login') initLogin();
  else if (page === 'dashboard') initDashboard();
  else if (page === 'profile') initProfile();
   else if (page === 'prompt') initPromptDetail();
  else initHome();
});
