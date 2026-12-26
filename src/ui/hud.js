import { CAMERA_MODES } from '../scene/cameraDirector.js';
import { LIGHTING_PRESETS } from '../scene/lightingSystem.js';

const TEMPO_PRESETS = [
  { id: 'slow', label: 'Ağır (82)', bpm: 82 },
  { id: 'medium', label: 'Orta (112)', bpm: 112 },
  { id: 'fast', label: 'Hızlı (132)', bpm: 132 },
];

/**
 * Interactive Minimal Cinema HUD:
 * - Clean non-overlapping proximity prompt inline with bottom action bar (NEVER covers dancers!)
 * - Live music phase badge (`Beklemede`, `Giriş · Ritim Bekleniyor`, `Halay Aktif`)
 * - Collapsible "Yüz, GLB & Müzik" customizer popover with:
 *     * Custom MP3/WAV upload
 *     * Per-dancer face photo replacement + live X / Y / Zoom fine-tuning sliders
 *     * Live Mixamo/ReadyPlayerMe/Avaturn `.glb` humanoid avatar loader!
 */
export class HudController {
  constructor(mountEl, callbacks) {
    this.mountEl = mountEl;
    this.cb = callbacks;
    this.visible = true;
    this.selectedFaceIdx = 0;
    this.state = {
      camera: 'follow3p',
      bpm: 112,
      lighting: 'daylight',
      halayActive: false,
      musicPhase: 'idle',
      playerState: 'FREE_WALK',
      trackName: 'halay.mp3',
    };

    this._render();
    this._bindKeyboard();
  }

  _render() {
    this.mountEl.innerHTML = `
      <div class="hud-wrapper" id="hud-wrapper">
        <div class="hud-top-row">
          <div class="hud-title-badge">
            <div class="hud-title-row">
              <span class="hud-beat-dot" id="hud-beat-dot"></span>
              <span class="hud-title">Halay — İnteraktif 3D Deneyim</span>
              <span class="hud-status-pill" id="hud-status-pill">Beklemede</span>
            </div>
            <div class="hud-subtitle">
              WASD: Yürü · Sürükle: Etrafa Bak · E / Tıkla: Kırmızı Buton · J: Halaya Katıl · V: 1./3. Şahıs
            </div>
          </div>

          <div class="hud-top-right">
            <button class="hud-toggle-pill" id="hud-media-btn" title="Yüz fotoğrafı, 3D GLB model veya müzik değiştir">
              📷 Yüz, GLB &amp; Müzik
            </button>
            <button class="hud-toggle-pill" id="hud-toggle-btn" title="H tuşu ile gizle/göster">
              H · Gizle
            </button>
          </div>
        </div>

        <!-- Collapsible Personalization Popover -->
        <div class="hud-popover" id="hud-popover">
          <div class="hud-popover-title">
            <span>Kişiselleştirme (Yüz, GLB &amp; Müzik)</span>
            <button class="hud-btn" id="hud-popover-close">✕</button>
          </div>

          <!-- Music Section -->
          <div class="hud-label"><span>Müzik (<span id="hud-track-name">${this.state.trackName}</span>)</span></div>
          <label class="hud-file-label">
            🎵 Özel MP3 / WAV Seç
            <input type="file" id="hud-audio-file" accept="audio/*" />
          </label>

          <div class="hud-popover-sep"></div>

          <!-- Face Photo & Live Fine-Tuning -->
          <div class="hud-label"><span>Yüz Fotoğrafı &amp; İnce Ayar</span></div>
          <select class="hud-select" id="hud-face-select">
            <option value="0">1. Halay Başı (kisi1.jpg)</option>
            <option value="1">2. Dansçı (kisi2.jpg)</option>
            <option value="2">3. Dansçı (kisi3.jpg)</option>
            <option value="3">4. Dansçı (kisi4.jpg)</option>
            <option value="4">5. Dansçı (kisi5.jpg)</option>
          </select>

          <label class="hud-file-label">
            📷 Seçili Dansçıya Yeni Fotoğraf Yükle
            <input type="file" id="hud-face-file" accept="image/*" />
          </label>

          <div class="hud-tune-row">
            <span>Yatay (X)</span>
            <input class="hud-slider" id="hud-face-x" type="range" min="-0.12" max="0.12" step="0.005" value="0" />
          </div>
          <div class="hud-tune-row">
            <span>Dikey (Y)</span>
            <input class="hud-slider" id="hud-face-y" type="range" min="-0.12" max="0.12" step="0.005" value="0" />
          </div>
          <div class="hud-tune-row">
            <span>Yakınlaştır</span>
            <input class="hud-slider" id="hud-face-zoom" type="range" min="0.72" max="1.40" step="0.02" value="1" />
          </div>

          <div class="hud-popover-sep"></div>

          <!-- Humanoid .GLB Avatar Retargeting Upload -->
          <div class="hud-label"><span>Fotogerçekçi .GLB Karakter Yükle</span></div>
          <select class="hud-select" id="hud-glb-select">
            <option value="kisi1">1. Halay Başı (kisi1.glb)</option>
            <option value="kisi2">2. Dansçı (kisi2.glb)</option>
            <option value="kisi3">3. Dansçı (kisi3.glb)</option>
            <option value="kisi4">4. Dansçı (kisi4.glb)</option>
            <option value="kisi5">5. Dansçı (kisi5.glb)</option>
            <option value="davulcu">Davulcu (davulcu.glb)</option>
            <option value="zurnaci">Zurnacı (zurnaci.glb)</option>
            <option value="oyuncu">6. Oyuncu (oyuncu.glb)</option>
          </select>
          <label class="hud-file-label">
            🧍 .GLB / .GLTF İskelet Modeli Yükle
            <input type="file" id="hud-glb-file" accept=".glb,.gltf" />
          </label>
          <div class="hud-glb-status" id="hud-glb-status">Mixamo / ReadyPlayerMe / Avaturn uyumlu</div>
        </div>

        <!-- Bottom Action Strip (inline prompt never overlaps dancers!) -->
        <div class="hud-mid-overlay">
          <div class="hud-action-bar">
            <button class="hud-interact-prompt" id="hud-interact-prompt">
              🔴 [E] veya Tıkla — Halayı Başlat
            </button>
            <button class="hud-join-btn" id="hud-join-btn">
              🤝 Halaya Katıl (J)
            </button>
            <button class="hud-quick-pill" id="hud-view-btn" title="V tuşu ile 1. ve 3. şahıs arası geçiş">
              👁 3. Şahıs (V)
            </button>
          </div>
        </div>

        <!-- Bottom Sleek Control Dock -->
        <div class="hud-panel" id="hud-panel">
          <div class="hud-group">
            <div class="hud-label">Kamera Açısı</div>
            <div class="hud-btn-row">
              ${CAMERA_MODES.map(
                (m) =>
                  `<button class="hud-btn ${m.id === this.state.camera ? 'active' : ''}" data-cam="${m.id}">${m.label}</button>`
              ).join('')}
            </div>
          </div>

          <div class="hud-divider"></div>

          <div class="hud-group">
            <div class="hud-label">
              <span>Tempo</span>
              <span class="hud-bpm-readout" id="hud-bpm-val">${this.state.bpm} BPM</span>
            </div>
            <div class="hud-btn-row">
              ${TEMPO_PRESETS.map(
                (t) =>
                  `<button class="hud-btn ${t.bpm === this.state.bpm ? 'active' : ''}" data-bpm="${t.bpm}">${t.label}</button>`
              ).join('')}
              <input class="hud-slider" id="hud-bpm-slider" type="range" min="65" max="155" step="1" value="${this.state.bpm}" aria-label="BPM" />
            </div>
          </div>

          <div class="hud-divider"></div>

          <div class="hud-group">
            <div class="hud-label">Işık Modu</div>
            <div class="hud-btn-row">
              ${Object.values(LIGHTING_PRESETS)
                .map(
                  (l) =>
                    `<button class="hud-btn ${l.id === this.state.lighting ? 'active' : ''}" data-light="${l.id}">${l.label}</button>`
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    this.wrapperEl = this.mountEl.querySelector('#hud-wrapper');
    this.toggleBtn = this.mountEl.querySelector('#hud-toggle-btn');
    this.mediaBtn = this.mountEl.querySelector('#hud-media-btn');
    this.popoverEl = this.mountEl.querySelector('#hud-popover');
    this.popoverClose = this.mountEl.querySelector('#hud-popover-close');
    this.beatDotEl = this.mountEl.querySelector('#hud-beat-dot');
    this.statusPill = this.mountEl.querySelector('#hud-status-pill');
    this.trackNameEl = this.mountEl.querySelector('#hud-track-name');
    this.bpmValEl = this.mountEl.querySelector('#hud-bpm-val');
    this.bpmSlider = this.mountEl.querySelector('#hud-bpm-slider');
    this.joinBtn = this.mountEl.querySelector('#hud-join-btn');
    this.viewBtn = this.mountEl.querySelector('#hud-view-btn');
    this.interactPrompt = this.mountEl.querySelector('#hud-interact-prompt');
    this.faceSelect = this.mountEl.querySelector('#hud-face-select');
    this.faceX = this.mountEl.querySelector('#hud-face-x');
    this.faceY = this.mountEl.querySelector('#hud-face-y');
    this.faceZoom = this.mountEl.querySelector('#hud-face-zoom');
    this.glbSelect = this.mountEl.querySelector('#hud-glb-select');
    this.glbStatus = this.mountEl.querySelector('#hud-glb-status');

    this.mountEl.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-cam');
        this.setCameraMode(mode);
        this.cb.onCameraChange(mode);
      });
    });

    this.mountEl.querySelectorAll('[data-bpm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bpm = Number(btn.getAttribute('data-bpm'));
        this.setBPM(bpm);
        this.cb.onBpmChange(bpm);
      });
    });

    this.bpmSlider.addEventListener('input', () => {
      const bpm = Number(this.bpmSlider.value);
      this.setBPM(bpm);
      this.cb.onBpmChange(bpm);
    });

    this.mountEl.querySelectorAll('[data-light]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-light');
        this.setLightingMode(preset);
        this.cb.onLightingChange(preset);
      });
    });

    this.joinBtn.addEventListener('click', () => this.cb.onJoinToggle());
    this.viewBtn.addEventListener('click', () => this.cb.onViewToggle());
    this.interactPrompt.addEventListener('click', () => this.cb.onRedButtonTrigger());
    this.mediaBtn.addEventListener('click', () => this.popoverEl.classList.toggle('open'));
    this.popoverClose.addEventListener('click', () => this.popoverEl.classList.remove('open'));
    this.toggleBtn.addEventListener('click', () => this.toggleVisibility());

    // Custom MP3/WAV upload
    const audioInput = this.mountEl.querySelector('#hud-audio-file');
    audioInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        this.trackNameEl.textContent = file.name;
        this.cb.onAudioFileSelected(file);
      }
    });

    // Face selector & fine-tuning sliders
    this.faceSelect.addEventListener('change', () => {
      this.selectedFaceIdx = Number(this.faceSelect.value);
      const cur = this.cb.getFaceAdjustment ? this.cb.getFaceAdjustment(this.selectedFaceIdx) : null;
      if (cur) {
        this.faceX.value = String(cur.offsetX || 0);
        this.faceY.value = String(cur.offsetY || 0);
        this.faceZoom.value = String(cur.zoom || 1);
      }
    });

    const emitFaceTune = () => {
      if (this.cb.onFaceAdjust) {
        this.cb.onFaceAdjust(this.selectedFaceIdx, {
          offsetX: Number(this.faceX.value),
          offsetY: Number(this.faceY.value),
          zoom: Number(this.faceZoom.value),
        });
      }
    };
    this.faceX.addEventListener('input', emitFaceTune);
    this.faceY.addEventListener('input', emitFaceTune);
    this.faceZoom.addEventListener('input', emitFaceTune);

    const faceFileInput = this.mountEl.querySelector('#hud-face-file');
    faceFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        this.faceX.value = '0';
        this.faceY.value = '0';
        this.faceZoom.value = '1';
        this.cb.onFaceFileSelected(this.selectedFaceIdx, file);
      }
    });

    // Live .GLB Avatar loader
    const glbFileInput = this.mountEl.querySelector('#hud-glb-file');
    glbFileInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file || !this.cb.onGlbFileSelected) return;
      const slotKey = this.glbSelect.value;
      this.glbStatus.textContent = `${file.name} yükleniyor...`;
      try {
        await this.cb.onGlbFileSelected(slotKey, file);
        this.glbStatus.textContent = `✓ ${slotKey} → ${file.name} bağlandı!`;
      } catch {
        this.glbStatus.textContent = `✕ ${file.name} yüklenemedi`;
      }
    });
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'h') this.toggleVisibility();
      else if (key === 'j') this.cb.onJoinToggle();
      else if (key === 'v') this.cb.onViewToggle();
      else if (key === 'e') this.cb.onInteractKey();
    });
  }

  toggleVisibility() {
    this.visible = !this.visible;
    this.wrapperEl.classList.toggle('hud-hidden', !this.visible);
    this.toggleBtn.textContent = this.visible ? 'H · Gizle' : 'H · Göster';
  }

  setCameraMode(modeId) {
    this.state.camera = modeId;
    this.mountEl.querySelectorAll('[data-cam]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-cam') === modeId);
    });
    this.viewBtn.textContent = modeId === 'firstPerson' ? '👁 1. Şahıs (V)' : '👁 3. Şahıs (V)';
  }

  setBPM(bpm) {
    this.state.bpm = bpm;
    this.bpmValEl.textContent = `${bpm} BPM`;
    this.bpmSlider.value = String(bpm);
    this.mountEl.querySelectorAll('[data-bpm]').forEach((b) => {
      b.classList.toggle('active', Number(b.getAttribute('data-bpm')) === bpm);
    });
  }

  setLightingMode(presetId) {
    this.state.lighting = presetId;
    this.mountEl.querySelectorAll('[data-light]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-light') === presetId);
    });
  }

  setHalayStatus(isActive, musicPhase, trackName = null) {
    if (
      this.state.halayActive === isActive &&
      this.state.musicPhase === musicPhase &&
      (!trackName || this.state.trackName === trackName)
    ) {
      return;
    }
    this.state.halayActive = Boolean(isActive);
    this.state.musicPhase = musicPhase;
    if (trackName) {
      this.state.trackName = trackName;
      if (this.trackNameEl) this.trackNameEl.textContent = trackName;
    }

    this.beatDotEl.classList.remove('active', 'intro', 'storm');
    this.statusPill.classList.remove('active', 'intro', 'storm');

    if (!this.state.halayActive) {
      this.statusPill.textContent = 'Beklemede (Idle)';
      this.interactPrompt.textContent = '🔴 [E] veya Tıkla — Halayı Başlat';
    } else if (musicPhase === 'storm') {
      this.beatDotEl.classList.add('storm');
      this.statusPill.classList.add('storm');
      this.statusPill.textContent = `Fırtına Girişi · ${this.state.trackName}`;
      this.interactPrompt.textContent = '🔴 [E] veya Tıkla — Halayı Durdur';
    } else if (musicPhase === 'buildup' || musicPhase === 'intro') {
      this.beatDotEl.classList.add('intro');
      this.statusPill.classList.add('intro');
      this.statusPill.textContent = `Hazırlık (Ritim Geliyor) · ${this.state.trackName}`;
      this.interactPrompt.textContent = '🔴 [E] veya Tıkla — Halayı Durdur';
    } else {
      this.beatDotEl.classList.add('active');
      this.statusPill.classList.add('active');
      this.statusPill.textContent = `Halay Aktif · ${this.state.trackName}`;
      this.interactPrompt.textContent = '🔴 [E] veya Tıkla — Halayı Durdur';
    }
  }

  setPlayerState(playerState) {
    if (this.state.playerState === playerState) return;
    this.state.playerState = playerState;
    if (playerState === 'IN_HALAY') {
      this.joinBtn.textContent = '🚪 Halaydan Ayrıl (J)';
      this.joinBtn.classList.add('in-halay');
    } else if (playerState === 'JOINING') {
      this.joinBtn.textContent = '🚶 Halaya Yürünüyor...';
      this.joinBtn.classList.remove('in-halay');
    } else if (playerState === 'LEAVING') {
      this.joinBtn.textContent = '🚶 Halaydan Ayrılıyor...';
      this.joinBtn.classList.remove('in-halay');
    } else {
      this.joinBtn.textContent = '🤝 Halaya Katıl (J)';
      this.joinBtn.classList.remove('in-halay');
    }
  }

  setButtonPromptVisible(show) {
    this.interactPrompt.classList.toggle('visible', Boolean(show));
  }

  updateBeatPulse(beatPhase, musicPhase) {
    if (!this.beatDotEl) return;
    if (musicPhase !== 'halay') {
      this.beatDotEl.style.transform = 'scale(1)';
      return;
    }
    const pulse = Math.pow(Math.cos(beatPhase * Math.PI), 6);
    this.beatDotEl.style.transform = `scale(${(1 + pulse * 0.55).toFixed(2)})`;
  }
}
