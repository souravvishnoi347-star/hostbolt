// Hostbolt Portfolio — Whole-Page Scroll-Triggered Collaborative Cursor Engine

function toggleMobileMenu() {
    const drawer = document.getElementById('mobile-menu');
    if (drawer) drawer.classList.toggle('hidden');
}

class WholePageCursorBuilder {
    constructor() {
        this.skipped = false;
        this.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.personas = [
            [
                { role: 'Research', color: '#0052FF', darkText: false },
                { role: 'Ops', color: '#22C55E', darkText: false },
                { role: 'Agent 01', color: '#F97316', darkText: false }
            ],
            [
                { role: 'Data', color: '#F97316', darkText: false },
                { role: 'Design', color: '#EAB308', darkText: true },
                { role: 'QA', color: '#EC4899', darkText: false }
            ],
            [
                { role: 'Writer', color: '#22C55E', darkText: false },
                { role: 'Dev', color: '#0052FF', darkText: false },
                { role: 'Ops', color: '#EC4899', darkText: false }
            ]
        ];
        this.stageIndex = 0;
        this.allStages = [];
    }

    createCursor(persona, mode = 'arrow') {
        const el = document.createElement('div');
        el.className = 'collab-cursor';
        el.style.opacity = '0';
        this.setCursorMode(el, persona, mode);
        return el;
    }

    setCursorMode(el, persona, mode) {
        let svg = '';
        if (mode === 'ibeam') {
            svg = `<svg width="12" height="18" viewBox="0 0 12 18" fill="none" style="filter: drop-shadow(0 1px 2px rgba(15,23,42,0.18));">
                <path d="M3 2H9M6 2V16M3 16H9" stroke="${persona.color}" stroke-width="2" stroke-linecap="round"/>
            </svg>`;
        } else if (mode === 'cross') {
            svg = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M7 1V13M1 7H13" stroke="${persona.color}" stroke-width="2" stroke-linecap="round"/>
            </svg>`;
        } else {
            svg = `<svg width="16" height="16" viewBox="0 0 18 18" fill="none" style="filter: drop-shadow(0 2px 4px rgba(15,23,42,0.22));">
                <path d="M2 2L7.5 16L9.8 10.2L15.6 7.9L2 2Z" fill="${persona.color}" stroke="#FFFFFF" stroke-width="1.4" stroke-linejoin="round"/>
            </svg>`;
        }
        el.innerHTML = `${svg}<div class="collab-badge ${persona.darkText ? 'dark-text' : ''}" style="background:${persona.color};">${persona.role}</div>`;
    }

    moveTo(cursor, x, y, ms = 0) {
        if (!cursor) return;
        cursor.style.transition = ms
            ? `transform ${ms}ms cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease`
            : 'opacity 0.2s ease';
        cursor.style.opacity = '1';
        cursor.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    }

    relBox(stage, el) {
        const sr = stage.getBoundingClientRect();
        const er = el.getBoundingClientRect();
        return { x: er.left - sr.left, y: er.top - sr.top, w: er.width, h: er.height };
    }

    // Prepare a stage so it sits cleanly blank until scrolled into view
    prepareStage(stage) {
        if (this.prefersReducedMotion) return;
        const textEls = stage.querySelectorAll('[data-build-tag], [data-build-headline], [data-build-sub]');
        textEls.forEach(el => {
            if (!el.dataset.finalHtml) el.dataset.finalHtml = el.innerHTML;
            el.style.visibility = 'hidden';
        });
        stage.querySelectorAll('[data-build-card], [data-build-item]').forEach(el => {
            el.style.opacity = '0';
        });
    }

    // Reveal a stage immediately (used by Skip Build or reduced motion)
    revealStage(stage) {
        stage.dataset.built = '1';
        stage.querySelectorAll('[data-build-tag], [data-build-headline], [data-build-sub]').forEach(el => {
            el.style.visibility = 'visible';
            if (el.dataset.finalHtml) el.innerHTML = el.dataset.finalHtml;
        });
        stage.querySelectorAll('[data-build-card], [data-build-item]').forEach(el => {
            el.style.opacity = '1';
            el.querySelectorAll('.wireframe-overlay').forEach(o => o.remove());
            [...el.children].forEach(ch => { ch.style.opacity = '1'; });
        });
        stage.querySelectorAll('.collab-cursor').forEach(c => c.remove());
    }

    // Smoothly reveal text with an I-beam cursor gliding across the words (not a clunky blinking typewriter)
    glideType(stage, el, cursor, persona, durationMs) {
        if (!el || this.skipped) return;
        const finalHTML = el.dataset.finalHtml || el.innerHTML;
        const tmp = document.createElement('div');
        tmp.innerHTML = finalHTML;
        const plain = (tmp.textContent || '').trim();
        if (!plain) {
            el.style.visibility = 'visible';
            return;
        }

        this.setCursorMode(cursor, persona, 'ibeam');
        el.style.visibility = 'visible';
        const start = performance.now();

        const step = (now) => {
            if (this.skipped) {
                el.innerHTML = finalHTML;
                return;
            }
            const t = Math.min(1, (now - start) / durationMs);
            const count = Math.max(1, Math.floor(t * plain.length));
            const escaped = plain.slice(0, count)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
            el.innerHTML = `${escaped}<span class="caret-probe" style="display:inline-block;width:1px;height:1em;"></span>`;

            const probe = el.querySelector('.caret-probe');
            if (probe) {
                const sr = stage.getBoundingClientRect();
                const pr = probe.getBoundingClientRect();
                this.moveTo(cursor, pr.left - sr.left - 3, pr.top - sr.top, 0);
            }

            if (t < 1) {
                requestAnimationFrame(step);
            } else {
                el.innerHTML = finalHTML;
            }
        };
        requestAnimationFrame(step);
    }

    // Drag a live wireframe box from 0x0 -> full size with W x H pixel pill
    dragBox(stage, el, cursor, persona, durationMs) {
        if (!el || this.skipped) return;
        this.setCursorMode(cursor, persona, 'cross');

        el.style.position = 'relative';
        const children = [...el.children];
        children.forEach(ch => {
            ch.style.opacity = '0';
            ch.style.transition = 'opacity 0.28s ease';
        });
        el.style.opacity = '1';

        const overlay = document.createElement('div');
        overlay.className = 'wireframe-overlay';
        overlay.innerHTML = `
            <div class="wireframe-rect" style="border-color:${persona.color}; background:${persona.color}08;">
                <span class="wireframe-handle" style="top:-4px;left:-4px;border-color:${persona.color};"></span>
                <span class="wireframe-handle" style="top:-4px;right:-4px;border-color:${persona.color};"></span>
                <span class="wireframe-handle" style="bottom:-4px;left:-4px;border-color:${persona.color};"></span>
                <span class="wireframe-handle" style="bottom:-4px;right:-4px;border-color:${persona.color};"></span>
                <span class="wireframe-dim" style="background:${persona.color};">0 &times; 0</span>
            </div>
        `;
        el.appendChild(overlay);

        const rectEl = overlay.querySelector('.wireframe-rect');
        const dimEl = overlay.querySelector('.wireframe-dim');
        const box = this.relBox(stage, el);
        const start = performance.now();

        const step = (now) => {
            if (this.skipped) {
                overlay.remove();
                children.forEach(ch => { ch.style.opacity = '1'; });
                return;
            }
            const t = Math.min(1, (now - start) / durationMs);
            const ease = 1 - Math.pow(1 - t, 3);
            const w = Math.max(20, Math.round(box.w * ease));
            const h = Math.max(20, Math.round(box.h * ease));
            rectEl.style.width = w + 'px';
            rectEl.style.height = h + 'px';
            dimEl.textContent = `${w} × ${h}`;

            this.moveTo(cursor, box.x + w - 7, box.y + h - 7, 0);

            if (t < 1) {
                requestAnimationFrame(step);
            } else {
                children.forEach(ch => { ch.style.opacity = '1'; });
                setTimeout(() => overlay.remove(), 180);
            }
        };
        requestAnimationFrame(step);
    }

    buildStage(stage) {
        if (stage.dataset.built === '1') return;
        stage.dataset.built = '1';

        if (this.skipped || this.prefersReducedMotion) {
            this.revealStage(stage);
            return;
        }

        const team = this.personas[this.stageIndex % this.personas.length];
        this.stageIndex++;

        const c0 = this.createCursor(team[0], 'ibeam');
        const c1 = this.createCursor(team[1], 'ibeam');
        const c2 = this.createCursor(team[2], 'cross');
        stage.append(c0, c1, c2);

        const tag = stage.querySelector('[data-build-tag]');
        const headline = stage.querySelector('[data-build-headline]');
        const sub = stage.querySelector('[data-build-sub]');
        const cards = [...stage.querySelectorAll('[data-build-card]')];
        const items = [...stage.querySelectorAll('[data-build-item]')];

        // Concurrent choreography (~1.8s per section, crisp and satisfying)
        if (tag) this.glideType(stage, tag, c0, team[0], 450);
        if (headline) setTimeout(() => this.glideType(stage, headline, c1, team[1], 950), 80);
        if (sub) setTimeout(() => this.glideType(stage, sub, c0, team[0], 850), 500);

        if (cards[0]) {
            setTimeout(() => this.dragBox(stage, cards[0], c2, team[2], 850), 220);
        }
        cards.slice(1).forEach((card, idx) => {
            setTimeout(() => {
                const p = idx % 2 === 0 ? team[2] : team[0];
                const cur = idx % 2 === 0 ? c2 : c0;
                this.dragBox(stage, card, cur, p, 700);
            }, 650 + idx * 200);
        });

        items.forEach((item, idx) => {
            setTimeout(() => {
                item.style.transition = 'opacity 0.35s ease';
                item.style.opacity = '1';
            }, 450 + idx * 110);
        });

        // Cleanly fade out section cursors after build completes
        const totalWait = cards.length > 1 ? 1900 + cards.length * 140 : 1750;
        setTimeout(() => {
            [c0, c1, c2].forEach(c => {
                c.style.opacity = '0';
                setTimeout(() => c.remove(), 250);
            });
            if (stage === this.allStages[0]) {
                const skipBtn = document.getElementById('skip-build-btn');
                if (skipBtn) {
                    skipBtn.style.opacity = '0';
                    setTimeout(() => { skipBtn.style.display = 'none'; }, 250);
                }
            }
        }, totalWait);
    }

    init() {
        this.allStages = [...document.querySelectorAll('[data-build-stage]')];
        if (!this.allStages.length) return;

        const skipBtn = document.getElementById('skip-build-btn');
        if (this.prefersReducedMotion) {
            if (skipBtn) skipBtn.style.display = 'none';
            return;
        }

        // Prepare every section on the page so each builds on scroll
        this.allStages.forEach(s => this.prepareStage(s));

        if (skipBtn) {
            skipBtn.addEventListener('click', () => {
                this.skipped = true;
                this.allStages.forEach(s => this.revealStage(s));
                skipBtn.style.display = 'none';
            });
        }

        // Build first stage immediately, and every subsequent stage as visitor scrolls to it
        this.buildStage(this.allStages[0]);

        if ('IntersectionObserver' in window) {
            const obs = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        this.buildStage(entry.target);
                        obs.unobserve(entry.target);
                    }
                });
            }, { threshold: 0.16 });

            this.allStages.slice(1).forEach(s => obs.observe(s));
        } else {
            this.allStages.slice(1).forEach(s => this.revealStage(s));
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const builder = new WholePageCursorBuilder();
    builder.init();
});
