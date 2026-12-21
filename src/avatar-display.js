(() => {
  if (customElements.get('hinhin-avatar')) return;
  const api = 'https://script.google.com/macros/s/AKfycbxYIREG3e8h7tt0t-bWEPUg17yOAnPhWI99eViAW2pZyOzKYa3FbLlsOVbuDFgRpXpcRQ/exec';
  const refreshKey = 'hinhin_avatar_refresh';
  const cache = new Map();
  const visible = new Set();
  let timer = null;
  let loading = false;
  let generation = 0;

  function credentials() {
    try {
      const session = JSON.parse(localStorage.getItem('hinhin_app_session_v1'));
      if (session?.token && session.expiresAt > Date.now()) return {appSession:session.token};
      const googleCredential = localStorage.getItem('hinhin_google_credential') ||
        sessionStorage.getItem('hinhin_google_credential');
      if (googleCredential) return {googleCredential};
    } catch (_) {}
    return null;
  }

  function queue() {
    if (timer === null && !loading) timer = setTimeout(loadVisible, 30);
  }

  async function loadVisible() {
    timer = null;
    const auth = credentials();
    if (!auth) return;
    const names = [...new Set([...visible].map(node=>node.playerName).filter(Boolean))]
      .filter(name=>!(cache.get(name)?.expires > Date.now()));
    if (!names.length) return;
    const batch = names.slice(0,30);
    const started = generation;
    loading = true;
    try {
      const response = await fetch(api, {method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
        body:JSON.stringify({action:'avatar_list',names:batch,...auth})});
      const data = await response.json();
      if (started !== generation) return;
      if (data.result !== 'success' || !Array.isArray(data.avatars)) throw new Error('avatar list');
      const photos = new Map(data.avatars);
      for (const name of batch) cache.set(name,{image:photos.get(name) || '',expires:Date.now()+60000});
      for (const node of visible) node.render();
    } catch (_) {
      if (started === generation) {
        for (const name of batch) cache.set(name,{image:'',expires:Date.now()+15000});
        for (const node of visible) node.render();
      }
    } finally {
      loading = false;
      queue();
    }
  }

  function invalidate() {
    generation++;
    cache.clear();
    for (const node of visible) node.render();
    queue();
  }
  for (const event of ['hinhin-avatar-updated','google-authenticated','google-auth-cleared']) {
    window.addEventListener(event,invalidate);
  }
  window.addEventListener('storage',event=>{
    if ([null,refreshKey,'hinhin_app_session_v1','hinhin_google_credential'].includes(event.key)) invalidate();
  });
  window.addEventListener('focus',queue);

  const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries=>{
    for (const {target,isIntersecting} of entries) {
      if (isIntersecting) { visible.add(target);target.render(); }
      else visible.delete(target);
    }
    queue();
  },{rootMargin:'80px'}) : null;

  class HinhinAvatar extends HTMLElement {
    static observedAttributes = ['name','initial'];
    get playerName() {
      const name = (this.getAttribute('name') || '').trim();
      return name.length <= 150 && !['訪客 (未登入)','Guest'].includes(name) ? name : '';
    }
    connectedCallback() {
      this.setAttribute('aria-hidden','true');
      this.render();
      if (observer) observer.observe(this);
      else { visible.add(this);queue(); }
    }
    disconnectedCallback() {
      observer?.unobserve(this);
      visible.delete(this);
    }
    attributeChangedCallback() {
      if (!this.isConnected) return;
      this.render();
      queue();
    }
    render() {
      const photo = cache.get(this.playerName);
      const image = photo?.expires > Date.now() ? photo.image : '';
      const value = image || this.getAttribute('initial') || Array.from(this.playerName)[0] || '?';
      if (value === this.rendered) return;
      this.rendered = value;
      if (!image) { this.textContent = value;return; }
      const img = document.createElement('img');
      img.alt = '';
      img.src = 'data:image/png;base64,' + value;
      this.replaceChildren(img);
    }
  }
  customElements.define('hinhin-avatar',HinhinAvatar);
})();
