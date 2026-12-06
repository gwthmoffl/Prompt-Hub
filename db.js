/**
 * PromptHub – Database Layer
 * Uses Firebase (Firestore + Auth) when configured, else localStorage.
 * Load after: firebase-config.js, Firebase SDK
 */
(function () {
  'use strict';

  const STORAGE_KEYS = { prompts: 'prompthub_prompts', user: 'prompthub_user' };
  const config = window.FIREBASE_CONFIG || {};
  const useFirebase = !!(config.apiKey && config.projectId);

  let db = null;
  let auth = null;
  let promptsCache = [];

  function initFirebase() {
    if (typeof firebase === 'undefined') return;
    firebase.initializeApp(config);
    db = firebase.firestore();
    auth = firebase.auth();
  }

  function promptFromDoc(doc) {
    const d = doc.data();
    return { id: doc.id, ...d, createdAt: d.createdAt?.toMillis?.() || d.createdAt, updatedAt: d.updatedAt?.toMillis?.() || d.updatedAt };
  }

  const DataService = {
    async init() {
      if (useFirebase) {
        initFirebase();
        const snap = await db.collection('prompts').orderBy('createdAt', 'desc').get();
        promptsCache = snap.docs.map(promptFromDoc);
        if (promptsCache.length === 0) {
          const seed = getSeedPrompts();
          for (const p of seed) {
            const ref = await db.collection('prompts').add({
              title: p.title,
              category: p.category,
              description: p.description,
              promptText: p.promptText,
              createdAt: firebase.firestore.FieldValue.serverTimestamp(),
              authorId: p.authorId,
              likes: p.likes || 0,
              likedBy: p.likedBy || []
            });
            promptsCache.push({ ...p, id: ref.id });
          }
        }
        auth.onAuthStateChanged(function (user) {
          if (user) {
            window.__firebaseUser = { id: user.uid, email: user.email, name: user.displayName || user.email?.split('@')[0] || 'User' };
          } else {
            window.__firebaseUser = null;
          }
        });
      } else {
        const raw = localStorage.getItem(STORAGE_KEYS.prompts);
        promptsCache = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(promptsCache)) promptsCache = [];
        if (promptsCache.length === 0) {
          promptsCache = getSeedPrompts();
          localStorage.setItem(STORAGE_KEYS.prompts, JSON.stringify(promptsCache));
        }
      }
    },

    getPrompts() {
      return [...promptsCache];
    },

    async addPrompt(prompt) {
      if (useFirebase) {
        const ref = await db.collection('prompts').add({
          title: prompt.title,
          category: prompt.category,
          description: prompt.description || '',
          promptText: prompt.promptText,
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          authorId: prompt.authorId || null,
          likes: prompt.likes || 0,
          likedBy: prompt.likedBy || []
        });
        const p = { ...prompt, id: ref.id, createdAt: Date.now() };
        promptsCache.push(p);
        return p;
      } else {
        promptsCache.push(prompt);
        localStorage.setItem(STORAGE_KEYS.prompts, JSON.stringify(promptsCache));
        return prompt;
      }
    },

    async updatePrompt(id, data) {
      if (useFirebase) {
        await db.collection('prompts').doc(id).update({
          ...data,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        const idx = promptsCache.findIndex(p => p.id === id);
        if (idx !== -1) promptsCache[idx] = { ...promptsCache[idx], ...data, updatedAt: Date.now() };
      } else {
        const idx = promptsCache.findIndex(p => p.id === id);
        if (idx !== -1) {
          promptsCache[idx] = { ...promptsCache[idx], ...data, updatedAt: Date.now() };
          localStorage.setItem(STORAGE_KEYS.prompts, JSON.stringify(promptsCache));
        }
      }
    },

    async deletePrompt(id) {
      if (useFirebase) {
        await db.collection('prompts').doc(id).delete();
        promptsCache = promptsCache.filter(p => p.id !== id);
      } else {
        promptsCache = promptsCache.filter(p => p.id !== id);
        localStorage.setItem(STORAGE_KEYS.prompts, JSON.stringify(promptsCache));
      }
    },

    async savePrompts(prompts) {
      if (useFirebase) {
        promptsCache = [...prompts];
        const batch = db.batch();
        const snap = await db.collection('prompts').get();
        snap.docs.forEach(d => batch.delete(d.ref));
        prompts.forEach(p => {
          const ref = db.collection('prompts').doc(p.id);
          batch.set(ref, {
            title: p.title,
            category: p.category,
            description: p.description || '',
            promptText: p.promptText,
            createdAt: p.createdAt ? firebase.firestore.Timestamp.fromMillis(p.createdAt) : firebase.firestore.FieldValue.serverTimestamp(),
            authorId: p.authorId || null,
            likes: p.likes || 0,
            likedBy: p.likedBy || []
          });
        });
        await batch.commit();
      } else {
        promptsCache = [...prompts];
        localStorage.setItem(STORAGE_KEYS.prompts, JSON.stringify(promptsCache));
      }
    },

    getUser() {
      if (useFirebase) return window.__firebaseUser || null;
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.user);
        return raw ? JSON.parse(raw) : null;
      } catch { return null; }
    },

    setUser(user) {
      if (useFirebase) return;
      if (user == null) localStorage.removeItem(STORAGE_KEYS.user);
      else localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
    },

    async signIn(email, password) {
      if (useFirebase && auth) {
        try {
          const cred = await auth.signInWithEmailAndPassword(email, password);
          return { id: cred.user.uid, email: cred.user.email, name: cred.user.displayName || cred.user.email?.split('@')[0] || 'User' };
        } catch (e) {
          if (e.code === 'auth/user-not-found') {
            const cred = await auth.createUserWithEmailAndPassword(email, password);
            return { id: cred.user.uid, email: cred.user.email, name: cred.user.displayName || cred.user.email?.split('@')[0] || 'User' };
          }
          throw e;
        }
      }
      const user = { id: '1', email, name: email.split('@')[0] || 'User' };
      localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
      return user;
    },

    async signOut() {
      if (useFirebase && auth) {
        await auth.signOut();
        window.__firebaseUser = null;
      } else {
        localStorage.removeItem(STORAGE_KEYS.user);
      }
    },

    isFirebaseEnabled: useFirebase
  };

  window.PromptHubDB = DataService;
})();

function getSeedPrompts() {
  return [
    { id: '1', title: 'Product Photo Enhancer', category: 'Image', description: 'Enhance product photos for e-commerce with consistent lighting and background.', promptText: 'Enhance this product image: improve lighting, remove shadows, and place on a clean white background. Keep the product unchanged.', createdAt: Date.now(), authorId: null, likes: 0, likedBy: [] },
    { id: '2', title: 'YouTube Script Hook', category: 'YouTube', description: 'Write an engaging hook for the first 30 seconds of a video.', promptText: 'Write a 30-second video hook that creates curiosity and promises a clear benefit. Topic: [your topic]. Tone: [friendly/professional].', createdAt: Date.now(), authorId: null, likes: 0, likedBy: [] },
    { id: '3', title: 'Code Review Assistant', category: 'Coding', description: 'Get structured feedback on a code snippet.', promptText: 'Review this code for: 1) correctness 2) readability 3) performance 4) security. Suggest concrete improvements.\n\n```\n[paste code]\n```', createdAt: Date.now(), authorId: null, likes: 0, likedBy: [] },
    { id: '4', title: 'Ad Copy for Social', category: 'Marketing', description: 'Generate short ad copy for Facebook/Instagram.', promptText: 'Write 3 variations of ad copy (under 125 chars) for: [product/service]. Audience: [target]. CTA: [call to action].', createdAt: Date.now(), authorId: null, likes: 0, likedBy: [] },
    { id: '5', title: 'Trading Journal Summary', category: 'Trading', description: 'Turn raw trade data into a journal summary.', promptText: 'Summarize these trades into a daily journal: wins, losses, lessons, and one action to improve. Keep it concise.', createdAt: Date.now(), authorId: null, likes: 0, likedBy: [] },
    { id: '6', title: 'Short Video Script', category: 'Video', description: 'Script for a 60-second explainer or promo.', promptText: 'Write a 60-second video script (approx 150 words) for: [topic]. Include hook, 3 key points, and strong CTA. Format: speaker lines only.', createdAt: Date.now(), authorId: null, likes: 0, likedBy: [] },
    { id: '7', title: 'Find Free AI Tools', category: 'Free AI', description: 'Discover free AI tools and sources for any task.', promptText: 'List 5-8 free AI tools or sources for: [your task]. Include: tool name, URL (if known), what it does, and any limits. Prioritize open-source or free-tier options.', createdAt: Date.now(), authorId: null, likes: 0, likedBy: [] },
    { id: '8', title: 'Free AI API Prompt', category: 'Free AI', description: 'Prompt template for using free AI APIs like Hugging Face or OpenAI free tier.', promptText: 'You are a helpful assistant. [Your specific instruction here]. Keep responses concise and actionable. Format: use bullet points for lists.', createdAt: Date.now(), authorId: null, likes: 0, likedBy: [] },
    { id: '9', title: 'Open-Source AI Comparison', category: 'Free AI', description: 'Compare free and open-source AI models for your use case.', promptText: 'Compare these free/open-source AI options for [use case]: Llama, Mistral, Phi, Gemma, and others. Include: strengths, limits, best for, and how to access.', createdAt: Date.now(), authorId: null, likes: 0, likedBy: [] }
  ];
}
