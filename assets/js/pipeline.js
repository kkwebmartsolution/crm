/* Lead & Pipeline CRM Workspace */
const CRM = {
    data: null,
    selected: (() => { try { return sessionStorage.getItem('crm_selected_pipeline') || null; } catch (_) { return null; } })(),
    search: '',
    staff: '',
    followFilter: 'all',
    viewMode: (() => { try { return sessionStorage.getItem('crm_view_mode') === 'list' ? 'list' : 'board'; } catch (_) { return 'board'; } })(),
    activeLeadId: null,
    dragLeadId: null,
    _escBound: false,

    esc(value) {
        return String(value ?? '').replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    },

    toast(msg, type = 'success') {
        if (typeof App !== 'undefined' && typeof App.showToast === 'function') {
            App.showToast(msg, type);
        }
    },

    formatINR(val) {
        const num = Number(val) || 0;
        return '₹ ' + num.toLocaleString('en-IN', { maximumFractionDigits: 0 });
    },

    initials(name) {
        const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return '?';
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    },

    avatarColor(name) {
        const palettes = [
            ['#dbeafe', '#1d4ed8'],
            ['#ede9fe', '#6d28d9'],
            ['#dcfce7', '#15803d'],
            ['#fef3c7', '#b45309'],
            ['#fce7f3', '#be185d'],
            ['#cffafe', '#0e7490'],
            ['#e0e7ff', '#4338ca']
        ];
        let hash = 0;
        const s = String(name || 'Lead');
        for (let i = 0; i < s.length; i++) hash = ((hash << 5) - hash) + s.charCodeAt(i);
        return palettes[Math.abs(hash) % palettes.length];
    },

    stageTone(stage, index, total) {
        const name = String(stage.name || '').toLowerCase();
        if (/(lost|drop|cancel|reject|dead|close.*lost)/.test(name)) return 'rose';
        if (stage.is_qualified == 1 || /(won|qualif|convert|closed.*won|deal)/.test(name)) return 'emerald';
        if (/(propos|negotiat|quote|demo|present)/.test(name)) return 'violet';
        if (/(contact|call|follow|meet|discuss)/.test(name)) return 'amber';
        if (index === 0) return 'blue';
        const cycle = ['blue', 'indigo', 'amber', 'violet', 'emerald'];
        return cycle[index % cycle.length];
    },

    localDateStr() {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    },

    followUpMeta(dateStr) {
        if (!dateStr) return null;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const parts = String(dateStr).split('-').map(Number);
        if (parts.length !== 3) return { label: dateStr, cls: 'upcoming', icon: 'fa-regular fa-calendar' };
        const d = new Date(parts[0], parts[1] - 1, parts[2]);
        const diffDays = Math.round((d - today) / 86400000);
        const nice = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        if (diffDays < 0) return { label: `Overdue · ${nice}`, cls: 'overdue', icon: 'fa-solid fa-clock-rotate-left' };
        if (diffDays === 0) return { label: 'Today', cls: 'today', icon: 'fa-solid fa-bell' };
        if (diffDays === 1) return { label: 'Tomorrow', cls: 'soon', icon: 'fa-regular fa-calendar-check' };
        return { label: nice, cls: 'upcoming', icon: 'fa-regular fa-calendar' };
    },

    noteMeta(kind) {
        const map = {
            Call: { icon: 'fa-phone', cls: 'call' },
            WhatsApp: { icon: 'fa-brands fa-whatsapp', cls: 'whatsapp', raw: true },
            Email: { icon: 'fa-envelope', cls: 'email' },
            Meeting: { icon: 'fa-handshake', cls: 'meeting' },
            Note: { icon: 'fa-note-sticky', cls: 'note' },
            Activity: { icon: 'fa-bolt', cls: 'activity' }
        };
        return map[kind] || map.Note;
    },

    async api(action, payload = null, id = null) {
        const options = {};
        if (payload) {
            options.method = 'POST';
            options.body = new FormData();
            options.body.append('csrf_token', App.csrfToken);
            options.body.append('payload', JSON.stringify(payload));
        }
        const response = await fetch(`api/api.php?action=crm_${action}${id ? '&id=' + Number(id) : ''}`, options);
        const json = await response.json();
        if (!json.success) throw new Error(json.message || 'Request failed.');
        return json.data;
    },

    async load() {
        if (!this._escBound) {
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && App.currentView === 'pipeline') {
                    this.closeDrawer();
                }
            });
            this._escBound = true;
        }
        try {
            this.data = await this.api('board');
            Reminders.syncClock(this.data.server_now);
            if (App.currentView !== 'pipeline') return;
            if (!this.data.pipelines.some(p => p.id == this.selected)) {
                this.selected = this.data.pipelines[0]?.id ?? null;
            }
            try { if (this.selected) sessionStorage.setItem('crm_selected_pipeline', String(this.selected)); } catch (_) {}
            this.render();
        } catch (e) {
            if (App.currentView === 'pipeline') {
                document.getElementById('view-container').innerHTML = `
                    <div class="card-table crm-empty-state">
                        <div class="crm-empty-icon crm-empty-icon--error"><i class="fa-solid fa-triangle-exclamation"></i></div>
                        <h3>Could not load Leads & Pipeline</h3>
                        <p>${this.esc(e.message)}</p>
                        <button class="btn btn-primary" onclick="CRM.load()"><i class="fa-solid fa-rotate-right"></i> Retry</button>
                    </div>`;
            }
        }
    },

    options(rows, selected, empty = '') {
        return (empty ? `<option value="">${this.esc(empty)}</option>` : '') +
            rows.map(r => `<option value="${Number(r.id)}" ${r.id == selected ? 'selected' : ''}>${this.esc(r.name)}</option>`).join('');
    },

    getFilteredLeads() {
        const stages = this.data.stages.filter(s => s.pipeline_id == this.selected);
        const qualifiedIds = new Set(stages.filter(s => s.is_qualified == 1).map(s => String(s.id)));
        const q = this.search.trim().toLowerCase();
        const todayStr = this.localDateStr();

        return this.data.leads.filter(l => {
            if (l.pipeline_id != this.selected) return false;
            if (this.staff === 'unassigned' && l.assigned_to) return false;
            if (this.staff && this.staff !== 'unassigned' && l.assigned_to != this.staff) return false;

            if (q) {
                const hay = [l.name, l.company_name, l.mobile, l.email, l.source, l.staff_name].join(' ').toLowerCase();
                if (!hay.includes(q)) return false;
            }

            if (this.followFilter === 'overdue' && !(l.follow_up && l.follow_up < todayStr)) return false;
            if (this.followFilter === 'today' && l.follow_up !== todayStr) return false;
            if (this.followFilter === 'upcoming' && !(l.follow_up && l.follow_up >= todayStr)) return false;
            if (this.followFilter === 'qualified' && !qualifiedIds.has(String(l.stage_id)) && !l.customer_id) return false;

            return true;
        });
    },

    render() {
        const d = this.data;
        const hasPipelines = d.pipelines && d.pipelines.length > 0;
        const container = document.getElementById('view-container');

        container.innerHTML = `
            <div class="crm-shell">
                <div class="crm-hero">
                    <div class="crm-hero-left">
                        <div class="crm-hero-icon"><i class="fa-solid fa-filter-circle-dollar"></i></div>
                        <div>
                            <div class="crm-hero-title-row">
                                <h2>Leads & Pipeline</h2>
                                <span class="crm-scope-pill ${d.manager ? 'crm-scope-pill--admin' : ''}">
                                    <i class="fa-solid ${d.manager ? 'fa-shield-halved' : 'fa-user-check'}"></i>
                                    ${d.manager ? 'All Team Leads' : 'My Assigned Leads'}
                                </span>
                            </div>
                            <p class="crm-hero-sub">Track inquiries, manage follow-ups, and convert qualified prospects into billing clients automatically.</p>
                        </div>
                    </div>
                    <div class="crm-hero-actions">
                        ${d.manager ? `
                            <button class="btn btn-outline crm-btn-sm" onclick="App.navigateTo('reminder_logs')"><i class="fa-solid fa-clock-rotate-left"></i> Reminder Logs</button>
                            <button class="btn btn-outline crm-btn-sm" onclick="CRM.addStaff()">
                                <i class="fa-solid fa-user-plus"></i> Add Staff
                            </button>
                            <button class="btn btn-outline crm-btn-sm" onclick="CRM.editPipeline()">
                                <i class="fa-solid fa-diagram-project"></i> New Pipeline
                            </button>
                        ` : ''}
                        ${d.manager && this.selected ? `
                            <button class="btn btn-outline crm-btn-sm" onclick="CRM.editPipeline(CRM.selected)">
                                <i class="fa-solid fa-sliders"></i> Edit Stages
                            </button>
                        ` : ''}
                        ${this.selected ? `
                            <button class="btn btn-primary" onclick="CRM.editLead()">
                                <i class="fa-solid fa-plus"></i> New Lead
                            </button>
                        ` : ''}
                    </div>
                </div>

                ${hasPipelines ? `
                    <div id="crm-kpis" class="crm-kpis"></div>

                    <div class="crm-controls-bar">
                        <div class="crm-control-group crm-control-pipeline">
                            <i class="fa-solid fa-layer-group crm-control-icon"></i>
                            <select aria-label="Pipeline" class="form-control crm-select" onchange="CRM.selected=this.value;try{sessionStorage.setItem('crm_selected_pipeline',this.value)}catch(_){};CRM.render()">
                                ${this.options(d.pipelines, this.selected)}
                            </select>
                        </div>

                        <div class="crm-control-group crm-control-search">
                            <i class="fa-solid fa-magnifying-glass crm-control-icon"></i>
                            <input id="crm-search-input" class="form-control crm-search-input" aria-label="Search leads"
                                placeholder="Search lead, company, phone, email or source..."
                                value="${this.esc(this.search)}"
                                oninput="CRM.search=this.value;CRM.refreshContent()">
                            ${this.search ? `<button type="button" class="crm-clear-search" title="Clear search" onclick="CRM.search='';document.getElementById('crm-search-input').value='';CRM.refreshContent()"><i class="fa-solid fa-xmark"></i></button>` : ''}
                        </div>

                        <div class="crm-control-group">
                            <i class="fa-solid fa-user-tie crm-control-icon"></i>
                            <select aria-label="Assigned staff" class="form-control crm-select" onchange="CRM.staff=this.value;CRM.refreshContent()">
                                ${this.options(d.staff, this.staff, 'All staff')}
                                <option value="unassigned" ${this.staff === 'unassigned' ? 'selected' : ''}>Unassigned</option>
                            </select>
                        </div>

                        <div class="crm-control-group">
                            <i class="fa-regular fa-calendar-days crm-control-icon"></i>
                            <select aria-label="Filter by follow-up" class="form-control crm-select" onchange="CRM.followFilter=this.value;CRM.refreshContent()">
                                <option value="all" ${this.followFilter === 'all' ? 'selected' : ''}>All leads</option>
                                <option value="overdue" ${this.followFilter === 'overdue' ? 'selected' : ''}>Overdue follow-ups</option>
                                <option value="today" ${this.followFilter === 'today' ? 'selected' : ''}>Follow-up today</option>
                                <option value="upcoming" ${this.followFilter === 'upcoming' ? 'selected' : ''}>Upcoming follow-ups</option>
                                <option value="qualified" ${this.followFilter === 'qualified' ? 'selected' : ''}>Qualified / Linked</option>
                            </select>
                        </div>

                        <div class="crm-view-toggle" role="group" aria-label="View mode">
                            <button type="button" class="crm-toggle-btn ${this.viewMode === 'board' ? 'active' : ''}" onclick="CRM.setViewMode('board')">
                                <i class="fa-solid fa-table-columns"></i> Board
                            </button>
                            <button type="button" class="crm-toggle-btn ${this.viewMode === 'list' ? 'active' : ''}" onclick="CRM.setViewMode('list')">
                                <i class="fa-solid fa-list"></i> List
                            </button>
                        </div>
                    </div>

                    <div id="crm-board-wrap"></div>
                ` : `
                    <div class="card-table crm-empty-state">
                        <div class="crm-empty-icon"><i class="fa-solid fa-diagram-project"></i></div>
                        <h3>No Sales Pipeline Configured Yet</h3>
                        <p>${d.manager ? 'Create your first pipeline with custom stages (e.g., New, Contacted, Qualified, Won) to start tracking leads.' : 'Ask an administrator to create a pipeline so you can start adding and managing leads.'}</p>
                        ${d.manager ? `<button class="btn btn-primary" onclick="CRM.editPipeline()"><i class="fa-solid fa-plus"></i> Create First Pipeline</button>` : ''}
                    </div>
                `}
            </div>
            <div id="crm-drawer-root"></div>
        `;

        if (hasPipelines) {
            this.refreshContent();
        }
    },

    setViewMode(mode) {
        this.viewMode = mode;
        try { sessionStorage.setItem('crm_view_mode', mode); } catch (_) {}
        document.querySelectorAll('.crm-toggle-btn').forEach(btn => {
            btn.classList.toggle('active', btn.textContent.toLowerCase().includes(mode));
        });
        this.refreshContent();
    },

    refreshContent() {
        this.renderKpis();
        if (this.viewMode === 'list') {
            this.renderList();
        } else {
            this.board();
        }
        const clearBtn = document.querySelector('.crm-clear-search');
        const searchWrap = document.querySelector('.crm-control-search');
        if (searchWrap) {
            if (this.search && !clearBtn) {
                searchWrap.insertAdjacentHTML('beforeend', `<button type="button" class="crm-clear-search" title="Clear search" onclick="CRM.search='';document.getElementById('crm-search-input').value='';CRM.refreshContent()"><i class="fa-solid fa-xmark"></i></button>`);
            } else if (!this.search && clearBtn) {
                clearBtn.remove();
            }
        }
    },

    renderKpis() {
        const el = document.getElementById('crm-kpis');
        if (!el) return;
        const stages = this.data.stages.filter(s => s.pipeline_id == this.selected);
        const qualifiedStageIds = new Set(stages.filter(s => s.is_qualified == 1).map(s => String(s.id)));
        const leads = this.getFilteredLeads();
        const totalValue = leads.reduce((sum, l) => sum + Number(l.expected_value || 0), 0);
        const qualifiedLeads = leads.filter(l => qualifiedStageIds.has(String(l.stage_id)) || l.customer_id);
        const qualifiedValue = qualifiedLeads.reduce((sum, l) => sum + Number(l.expected_value || 0), 0);
        const todayStr = this.localDateStr();
        const dueCount = leads.filter(l => l.follow_up && l.follow_up <= todayStr).length;
        const overdueCount = leads.filter(l => l.follow_up && l.follow_up < todayStr).length;

        el.innerHTML = `
            <div class="crm-kpi-card">
                <div class="crm-kpi-icon crm-kpi-icon--blue"><i class="fa-solid fa-users-viewfinder"></i></div>
                <div>
                    <div class="crm-kpi-label">Active Leads</div>
                    <div class="crm-kpi-value">${leads.length}</div>
                    <div class="crm-kpi-meta">${stages.length} pipeline stage${stages.length === 1 ? '' : 's'}</div>
                </div>
            </div>
            <div class="crm-kpi-card">
                <div class="crm-kpi-icon crm-kpi-icon--indigo"><i class="fa-solid fa-indian-rupee-sign"></i></div>
                <div>
                    <div class="crm-kpi-label">Pipeline Value</div>
                    <div class="crm-kpi-value">${this.formatINR(totalValue)}</div>
                    <div class="crm-kpi-meta">Expected deal volume</div>
                </div>
            </div>
            <div class="crm-kpi-card">
                <div class="crm-kpi-icon crm-kpi-icon--emerald"><i class="fa-solid fa-circle-check"></i></div>
                <div>
                    <div class="crm-kpi-label">Qualified / Clients</div>
                    <div class="crm-kpi-value">${qualifiedLeads.length}</div>
                    <div class="crm-kpi-meta">${this.formatINR(qualifiedValue)} qualified</div>
                </div>
            </div>
            <div class="crm-kpi-card ${overdueCount > 0 ? 'crm-kpi-card--alert' : ''}">
                <div class="crm-kpi-icon ${overdueCount > 0 ? 'crm-kpi-icon--rose' : 'crm-kpi-icon--amber'}">
                    <i class="fa-solid ${overdueCount > 0 ? 'fa-bell' : 'fa-calendar-check'}"></i>
                </div>
                <div>
                    <div class="crm-kpi-label">Follow-ups Due</div>
                    <div class="crm-kpi-value">${dueCount}</div>
                    <div class="crm-kpi-meta">${overdueCount > 0 ? `${overdueCount} overdue today` : 'All caught up'}</div>
                </div>
            </div>
        `;
    },

    board() {
        const wrap = document.getElementById('crm-board-wrap');
        if (!wrap) return;
        const stages = this.data.stages.filter(s => s.pipeline_id == this.selected);
        const leads = this.getFilteredLeads();
        const totalPipelineVal = leads.reduce((sum, l) => sum + Number(l.expected_value || 0), 0);

        if (!stages.length) {
            wrap.innerHTML = `<div class="card-table crm-empty-state"><p>This pipeline has no stages yet.</p></div>`;
            return;
        }

        wrap.innerHTML = `<div id="crm-board" class="crm-board">${stages.map((s, idx) => {
            const group = leads.filter(l => l.stage_id == s.id);
            const stageVal = group.reduce((sum, l) => sum + Number(l.expected_value || 0), 0);
            const pct = totalPipelineVal > 0 ? Math.round((stageVal / totalPipelineVal) * 100) : 0;
            const tone = this.stageTone(s, idx, stages.length);

            return `
                <section class="crm-column crm-column--${tone}" data-stage-id="${Number(s.id)}"
                    ondragover="CRM.onDragOver(event, this)"
                    ondragleave="CRM.onDragLeave(event, this)"
                    ondrop="CRM.onDrop(event, this, ${Number(s.id)})">
                    <div class="crm-column-accent"></div>
                    <header class="crm-column-header">
                        <div class="crm-column-title-row">
                            <div class="crm-column-title">
                                <h3>${this.esc(s.name)}</h3>
                                <span class="crm-count-pill">${group.length}</span>
                                ${s.is_qualified == 1 ? `<span class="crm-qualified-tag" title="Auto-creates client in Clients & Parties"><i class="fa-solid fa-check-double"></i> Qualified</span>` : ''}
                            </div>
                            <button type="button" class="crm-col-add-btn" title="Add lead to ${this.esc(s.name)}" onclick="CRM.editLead(null, ${Number(s.id)})">
                                <i class="fa-solid fa-plus"></i>
                            </button>
                        </div>
                        <div class="crm-column-stats">
                            <span class="crm-column-value">${this.formatINR(stageVal)}</span>
                            <span class="crm-column-share">${pct}% of pipeline</span>
                        </div>
                        <div class="crm-column-progress"><span style="width:${pct}%"></span></div>
                    </header>
                    <div class="crm-column-cards">
                        ${group.length ? group.map(l => this.leadCard(l, stages)).join('') : `
                            <div class="crm-column-empty">
                                <i class="fa-regular fa-inbox"></i>
                                <span>No leads here</span>
                                <small>Drag a card or click +</small>
                            </div>
                        `}
                    </div>
                </section>
            `;
        }).join('')}</div>`;
    },

    leadCard(l, stages) {
        const [bg, fg] = this.avatarColor(l.name);
        const fu = this.followUpMeta(l.follow_up);
        const staffName = l.staff_name || 'Unassigned';

        return `
            <article class="crm-lead" draggable="true" data-lead-id="${Number(l.id)}"
                ondragstart="CRM.onDragStart(event, ${Number(l.id)}, this)"
                ondragend="CRM.onDragEnd(this)"
                onclick="CRM.editLead(${Number(l.id)})"
                tabindex="0"
                onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();CRM.editLead(${Number(l.id)})}">
                <div class="crm-lead-top">
                    <div class="crm-lead-identity">
                        <div class="crm-avatar" style="background:${bg};color:${fg}">${this.esc(this.initials(l.name))}</div>
                        <div class="crm-lead-names">
                            <strong class="crm-lead-name">${this.esc(l.name)}</strong>
                            <span class="crm-lead-company">${this.esc(l.company_name || l.email || 'Individual / Direct')}</span>
                        </div>
                    </div>
                    ${l.customer_id ? `<span class="crm-client-badge" title="Converted to Client #${Number(l.customer_id)}"><i class="fa-solid fa-building-circle-check"></i> Client</span>` : ''}
                </div>

                <div class="crm-lead-chips">
                    ${l.mobile ? `<span class="crm-chip"><i class="fa-solid fa-phone"></i> ${this.esc(l.mobile)}</span>` : ''}
                    ${l.source ? `<span class="crm-chip crm-chip--source"><i class="fa-solid fa-bolt"></i> ${this.esc(l.source)}</span>` : ''}
                </div>

                <div class="crm-lead-metrics">
                    <span class="crm-deal-value">${this.formatINR(l.expected_value)}</span>
                    ${fu ? `<span class="crm-followup crm-followup--${fu.cls}"><i class="${fu.icon}"></i> ${this.esc(fu.label)}</span>` : `<span class="crm-followup crm-followup--none">No follow-up</span>`}
                </div>

                <div class="crm-lead-footer" onclick="event.stopPropagation()">
                    <span class="crm-owner-chip" title="Assigned to ${this.esc(staffName)}">
                        <i class="fa-regular fa-user"></i> ${this.esc(staffName)}
                    </span>
                    <select class="crm-quick-stage" aria-label="Move stage for ${this.esc(l.name)}"
                        onchange="CRM.moveLeadStage(${Number(l.id)}, this.value)">
                        ${stages.map(s => `<option value="${Number(s.id)}" ${s.id == l.stage_id ? 'selected' : ''}>${this.esc(s.name)}</option>`).join('')}
                    </select>
                </div>
            </article>
        `;
    },

    renderList() {
        const wrap = document.getElementById('crm-board-wrap');
        if (!wrap) return;
        const stages = this.data.stages.filter(s => s.pipeline_id == this.selected);
        const stageMap = new Map(stages.map((s, idx) => [String(s.id), { ...s, tone: this.stageTone(s, idx, stages.length) }]));
        const leads = this.getFilteredLeads();

        wrap.innerHTML = `
            <div class="card-table crm-list-card">
                <div class="table-header">
                    <div>
                        <strong style="font-size:1rem;">Pipeline Leads</strong>
                        <span class="crm-list-count">${leads.length} lead${leads.length === 1 ? '' : 's'} matching filters</span>
                    </div>
                </div>
                <div style="overflow-x:auto;">
                    <table class="custom-table crm-table">
                        <thead>
                            <tr>
                                <th>Lead & Company</th>
                                <th>Contact</th>
                                <th>Stage</th>
                                <th>Expected Value</th>
                                <th>Next Follow-up</th>
                                <th>Owner</th>
                                <th>Status</th>
                                <th style="text-align:right;">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${leads.length ? leads.map(l => {
                                const [bg, fg] = this.avatarColor(l.name);
                                const st = stageMap.get(String(l.stage_id));
                                const fu = this.followUpMeta(l.follow_up);
                                return `
                                    <tr class="crm-list-row" onclick="CRM.editLead(${Number(l.id)})">
                                        <td>
                                            <div class="crm-list-lead">
                                                <div class="crm-avatar crm-avatar--sm" style="background:${bg};color:${fg}">${this.esc(this.initials(l.name))}</div>
                                                <div>
                                                    <div class="crm-list-name">${this.esc(l.name)}</div>
                                                    <div class="crm-list-sub">${this.esc(l.company_name || l.source || '—')}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <div class="crm-list-contact">${this.esc(l.mobile || '—')}</div>
                                            <div class="crm-list-sub">${this.esc(l.email || '')}</div>
                                        </td>
                                        <td onclick="event.stopPropagation()">
                                            <select class="crm-quick-stage crm-quick-stage--${st ? st.tone : 'blue'}"
                                                aria-label="Stage for ${this.esc(l.name)}"
                                                onchange="CRM.moveLeadStage(${Number(l.id)}, this.value)">
                                                ${stages.map(s => `<option value="${Number(s.id)}" ${s.id == l.stage_id ? 'selected' : ''}>${this.esc(s.name)}</option>`).join('')}
                                            </select>
                                        </td>
                                        <td><strong>${this.formatINR(l.expected_value)}</strong></td>
                                        <td>${l.follow_up_at ? `<div>${Reminders.date(l.follow_up_at)} IST</div>` : ''}<small>${Reminders.summary(l)}</small><br>${fu ? `<span class="crm-followup crm-followup--${fu.cls}"><i class="${fu.icon}"></i> ${this.esc(fu.label)}</span>` : '<span class="crm-muted">—</span>'}</td>
                                        <td><span class="crm-owner-chip"><i class="fa-regular fa-user"></i> ${this.esc(l.staff_name || 'Unassigned')}</span></td>
                                        <td>${l.customer_id ? `<span class="crm-client-badge"><i class="fa-solid fa-building-circle-check"></i> Client #${Number(l.customer_id)}</span>` : '<span class="crm-muted">Prospect</span>'}</td>
                                        <td style="text-align:right;" onclick="event.stopPropagation()">
                                            <button class="btn btn-outline crm-btn-xs" onclick="CRM.editLead(${Number(l.id)})">
                                                <i class="fa-regular fa-pen-to-square"></i> Open
                                            </button>
                                        </td>
                                    </tr>
                                `;
                            }).join('') : `
                                <tr><td colspan="8" style="text-align:center;padding:36px;color:#64748b;">No leads match your current filters.</td></tr>
                            `}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    },

    onDragStart(e, leadId, el) {
        this.dragLeadId = leadId;
        el.classList.add('is-dragging');
        if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(leadId));
        }
    },

    onDragEnd(el) {
        el.classList.remove('is-dragging');
        document.querySelectorAll('.crm-column--dragover').forEach(c => c.classList.remove('crm-column--dragover'));
    },

    onDragOver(e, col) {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        col.classList.add('crm-column--dragover');
    },

    onDragLeave(e, col) {
        if (!col.contains(e.relatedTarget)) {
            col.classList.remove('crm-column--dragover');
        }
    },

    async onDrop(e, col, stageId) {
        e.preventDefault();
        col.classList.remove('crm-column--dragover');
        const id = Number(this.dragLeadId || e.dataTransfer?.getData('text/plain'));
        this.dragLeadId = null;
        if (!id) return;
        await this.moveLeadStage(id, stageId);
    },

    async moveLeadStage(leadId, newStageId) {
        const lead = this.data?.leads?.find(l => l.id == leadId);
        if (!lead || lead.stage_id == newStageId) return;
        const targetStage = this.data.stages.find(s => s.id == newStageId);
        try {
            await this.api('save_lead', {
                id: Number(lead.id),
                pipeline_id: Number(lead.pipeline_id),
                stage_id: Number(newStageId),
                name: lead.name || '',
                company_name: lead.company_name || '',
                mobile: lead.mobile || '',
                email: lead.email || '',
                billing_address: lead.billing_address || '',
                source: lead.source || '',
                expected_value: lead.expected_value ?? 0,
                assigned_to: lead.assigned_to || '',
                follow_up: lead.follow_up || '',
                customer_id: lead.customer_id || ''
            });
            const qualifiedMsg = targetStage?.is_qualified == 1 && !lead.customer_id
                ? ' Client created in Clients & Parties!'
                : '';
            this.toast(`Moved "${lead.name}" to ${targetStage?.name || 'new stage'}.${qualifiedMsg}`, 'success');
            await this.load();
        } catch (err) {
            this.toast(err.message, 'error');
            this.refreshContent();
        }
    },

    openDrawer(headerHtml, bodyHtml) {
        const root = document.getElementById('crm-drawer-root');
        if (!root) return;
        root.innerHTML = `
            <div class="crm-drawer-backdrop" onclick="if(event.target===this) CRM.closeDrawer()">
                <aside class="crm-drawer" role="dialog" aria-modal="true">
                    <div class="crm-drawer-header">
                        <div class="crm-drawer-title">${headerHtml}</div>
                        <button type="button" class="modal-close" aria-label="Close panel" onclick="CRM.closeDrawer()">&times;</button>
                    </div>
                    <div class="crm-drawer-body">${bodyHtml}</div>
                </aside>
            </div>
        `;
        requestAnimationFrame(() => {
            const bd = root.querySelector('.crm-drawer-backdrop');
            if (bd) bd.classList.add('active');
        });
    },

    closeDrawer() {
        const root = document.getElementById('crm-drawer-root');
        if (!root) return;
        const bd = root.querySelector('.crm-drawer-backdrop');
        if (!bd) { root.innerHTML = ''; return; }
        bd.classList.remove('active');
        setTimeout(() => { if (root) root.innerHTML = ''; }, 200);
        this.activeLeadId = null;
    },

    field(label, name, value = '', type = 'text', max = 150, placeholder = '') {
        return `
            <label class="form-label">${label}
                <input class="form-control" name="${name}" type="${type}" maxlength="${max}"
                    placeholder="${this.esc(placeholder)}"
                    value="${this.esc(value)}" ${name === 'name' ? 'required' : ''}
                    ${type === 'number' ? 'min="0" max="9999999999999.99" step="0.01"' : ''}>
            </label>`;
    },

    async editLead(id = null, defaultStageId = null) {
        try {
            const pipelineStages = this.data.stages.filter(s => s.pipeline_id == this.selected);
            const lead = this.data.leads.find(l => l.id == id) || {
                pipeline_id: this.selected,
                stage_id: defaultStageId || pipelineStages[0]?.id || '',
                assigned_to: this.data.manager ? '' : App.currentUser.id
            };
            const customers = this.data.manager
                ? await (await fetch('api/api.php?action=get_customers')).json()
                : { success: true, data: [] };
            if (!customers.success) throw new Error(customers.message);
            if (App.currentView !== 'pipeline') return;

            this.activeLeadId = id ? Number(id) : null;
            const [bg, fg] = this.avatarColor(lead.name || 'New Lead');
            const digits = String(lead.mobile || '').replace(/\D/g, '');
            const waNumber = digits.length === 10 ? '91' + digits : digits;

            const headerHtml = id ? `
                <div class="crm-avatar" style="background:${bg};color:${fg}">${this.esc(this.initials(lead.name))}</div>
                <div>
                    <div class="crm-drawer-heading">${this.esc(lead.name)}</div>
                    <div class="crm-drawer-sub">
                        ${this.esc(lead.company_name || 'Lead #' + Number(id))}
                        ${lead.customer_id ? `<span class="crm-client-badge"><i class="fa-solid fa-building-circle-check"></i> Client #${Number(lead.customer_id)}</span>` : ''}
                    </div>
                </div>
            ` : `
                <div class="crm-hero-icon" style="width:38px;height:38px;font-size:0.95rem;"><i class="fa-solid fa-user-plus"></i></div>
                <div>
                    <div class="crm-drawer-heading">Create New Lead</div>
                    <div class="crm-drawer-sub">Add a prospect to your sales pipeline</div>
                </div>
            `;

            const bodyHtml = `
                ${id && lead.mobile ? `
                    <div class="crm-quick-contact-bar">
                        <a class="crm-quick-link" href="tel:${this.esc(lead.mobile)}"><i class="fa-solid fa-phone"></i> Call ${this.esc(lead.mobile)}</a>
                        ${waNumber ? `<a class="crm-quick-link crm-quick-link--wa" href="https://wa.me/${waNumber}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp"></i> WhatsApp</a>` : ''}
                        ${lead.email ? `<a class="crm-quick-link" href="mailto:${this.esc(lead.email)}"><i class="fa-regular fa-envelope"></i> Email</a>` : ''}
                    </div>
                ` : ''}

                ${lead.customer_id && this.data.manager ? `
                    <div class="crm-linked-box">
                        <div class="crm-linked-top">
                            <strong><i class="fa-solid fa-circle-check"></i> Linked to Client #${Number(lead.customer_id)}</strong>
                            <span>Ready for billing & documents</span>
                        </div>
                        <div class="crm-linked-actions">
                            <button type="button" class="btn btn-outline crm-btn-xs" onclick="CRM.document('invoice',${Number(lead.customer_id)})"><i class="fa-solid fa-receipt"></i> Invoice</button>
                            <button type="button" class="btn btn-outline crm-btn-xs" onclick="CRM.document('quotation',${Number(lead.customer_id)})"><i class="fa-solid fa-file-lines"></i> Quotation</button>
                            <button type="button" class="btn btn-outline crm-btn-xs" onclick="CRM.document('agreement',${Number(lead.customer_id)})"><i class="fa-solid fa-file-contract"></i> Agreement</button>
                            <button type="button" class="btn btn-outline crm-btn-xs" onclick="CRM.closeDrawer();App.navigateTo('customers')"><i class="fa-solid fa-users"></i> Clients</button>
                        </div>
                    </div>
                ` : ''}

                <form class="crm-drawer-form" onsubmit="event.preventDefault();CRM.saveLead(this,${Number(id) || 0})">
                    <div class="crm-form-section">
                        <div class="crm-section-label"><i class="fa-regular fa-address-card"></i> Contact Information</div>
                        <div class="crm-grid">
                            ${this.field('Contact name *', 'name', lead.name, 'text', 150, 'e.g. Rahul Sharma')}
                            ${this.field('Company / Business', 'company_name', lead.company_name, 'text', 150, 'e.g. Acme Pvt Ltd')}
                            ${this.field('Mobile number', 'mobile', lead.mobile, 'tel', 20, '+91 98765 43210')}
                            ${this.field('Email address', 'email', lead.email, 'email', 150, 'name@company.com')}
                        </div>
                    </div>

                    <div class="crm-form-section">
                        <div class="crm-section-label"><i class="fa-solid fa-chart-line"></i> Deal & Pipeline Stage</div>
                        <div class="crm-grid">
                            <label class="form-label">Pipeline
                                <select name="pipeline_id" class="form-control" onchange="CRM.stageOptions(this.value)">
                                    ${this.options(this.data.pipelines, lead.pipeline_id)}
                                </select>
                            </label>
                            <label class="form-label">Stage
                                <select name="stage_id" id="crm-stage" class="form-control">
                                    ${this.options(this.data.stages.filter(s => s.pipeline_id == lead.pipeline_id), lead.stage_id)}
                                </select>
                            </label>
                            ${this.field('Expected value (₹)', 'expected_value', lead.expected_value || 0, 'number')}
                            ${this.field('Next follow-up', 'follow_up', lead.follow_up, 'date')}
                            ${this.field('Lead source', 'source', lead.source, 'text', 100, 'Website, Referral, Ads...')}
                            <label class="form-label">Assigned staff
                                <select name="assigned_to" class="form-control" ${this.data.manager ? '' : 'disabled'}>
                                    ${this.options(this.data.staff, lead.assigned_to, 'Unassigned')}
                                </select>
                            </label>
                        </div>
                    </div>

                    <div class="crm-form-section">
                        <div class="crm-section-label"><i class="fa-solid fa-link"></i> Client Mapping & Address</div>
                        <label class="form-label">Link existing client (optional)
                                <select name="customer_id" class="form-control" ${lead.customer_id || !this.data.manager ? 'disabled' : ''}>
                                ${this.options(customers.data || [], lead.customer_id, 'Auto-create new client when qualified')}
                            </select>
                        </label>
                        <label class="form-label" style="margin-top:12px;">Billing / Office Address
                            <textarea name="billing_address" class="form-control" rows="2" maxlength="5000" placeholder="Street, City, State, PIN">${this.esc(lead.billing_address)}</textarea>
                        </label>
                        <p class="crm-hint"><i class="fa-solid fa-circle-info"></i> Moving a lead to a Qualified stage automatically creates a client in Clients & Parties.</p>
                    </div>

                    ${Reminders.followupFields(lead)}
                    <div class="crm-form-actions">
                        <button class="btn btn-primary" type="submit"><i class="fa-solid fa-floppy-disk"></i> ${id ? 'Save Changes' : 'Create Lead'}</button>
                        <button class="btn btn-outline" type="button" onclick="CRM.closeDrawer()">Cancel</button>
                        <span class="crm-error" role="alert"></span>
                    </div>
                </form>

                ${id ? `
                    <div class="crm-notes-section">
                        <div class="crm-section-label"><i class="fa-solid fa-clock-rotate-left"></i> Conversation History & Notes</div>
                        <form class="crm-note-form" onsubmit="event.preventDefault();CRM.addNote(this,${Number(id)})">
                            <div class="crm-note-form-row">
                                <select name="kind" class="form-control crm-note-kind">
                                    ${['Note', 'Call', 'WhatsApp', 'Email', 'Meeting'].map(k => `<option value="${k}">${k}</option>`).join('')}
                                </select>
                                <button type="submit" class="btn btn-primary crm-btn-sm"><i class="fa-solid fa-paper-plane"></i> Log Activity</button>
                            </div>
                            <textarea name="body" class="form-control" rows="3" required maxlength="10000" placeholder="What was discussed? Log requirements, pricing shared, commitments, or next steps..."></textarea>
                            <span class="crm-error" role="alert"></span>
                        </form>
                        <div id="crm-notes" class="crm-timeline"><div class="crm-hint">Loading conversation history…</div></div>
                    </div>
                ` : ''}
            `;

            this.openDrawer(headerHtml, bodyHtml);
            const followForm=document.querySelector('.crm-drawer-form');
            if (followForm) {
                followForm.elements.follow_up.addEventListener('change',()=>Reminders.preview(followForm));
                followForm.elements.assigned_to.addEventListener('change',()=>Reminders.preview(followForm));
                Reminders.preview(followForm);
            }
            if (id) await this.notes(id);
        } catch (e) {
            this.toast(e.message, 'error');
        }
    },

    stageOptions(pid) {
        const el = document.getElementById('crm-stage');
        if (el) el.innerHTML = this.options(this.data.stages.filter(s => s.pipeline_id == pid));
    },

    async submit(form, work) {
        const button = form.querySelector('[type=submit]');
        const errEl = form.querySelector('.crm-error');
        button.disabled = true;
        if (errEl) errEl.textContent = '';
        try {
            await work();
        } catch (e) {
            if (errEl) errEl.textContent = e.message;
        } finally {
            button.disabled = false;
        }
    },

    async saveLead(form, id) {
        await this.submit(form, async () => {
            const result = await this.api('save_lead', { ...Object.fromEntries(new FormData(form)), reminder_enabled: form.elements.reminder_toggle.checked ? 1 : 0, id });
            this.toast(id ? 'Lead updated successfully!' : 'New lead created!', 'success');
            await this.load();
            await this.editLead(result.id);
        });
    },

    async notes(id) {
        const notes = await this.api('notes', null, id);
        const el = document.getElementById('crm-notes');
        if (!el) return;
        el.innerHTML = notes.length ? notes.map(n => {
            const meta = this.noteMeta(n.kind);
            const iconCls = meta.raw ? meta.icon : `fa-solid ${meta.icon}`;
            return `
                <article class="crm-note-item">
                    <div class="crm-note-dot crm-note-dot--${meta.cls}"><i class="${iconCls}"></i></div>
                    <div class="crm-note-card">
                        <div class="crm-note-head">
                            <span class="crm-note-badge crm-note-badge--${meta.cls}">${this.esc(n.kind)}</span>
                            <strong>${this.esc(n.author || 'Former staff')}</strong>
                            <small>${this.esc(n.created_at)}</small>
                        </div>
                        <div class="crm-note-body">${this.esc(n.body)}</div>
                    </div>
                </article>`;
        }).join('') : '<div class="crm-empty-notes">No conversation notes logged yet. Add your first call or meeting note above.</div>';
    },

    async addNote(form, id) {
        await this.submit(form, async () => {
            await this.api('add_note', { ...Object.fromEntries(new FormData(form)), id });
            form.elements.body.value = '';
            this.toast('Activity logged!', 'success');
            await this.notes(id);
        });
    },

    addStaff() {
        const bodyHtml = `
            <p class="crm-hint" style="margin-top:0;">Create a Sales User login for your team member so you can assign leads and track follow-ups.</p>
            <form id="crm-staff-form" onsubmit="event.preventDefault();CRM.saveStaff(this)">
                <div class="crm-grid" style="grid-template-columns:1fr;">
                    ${this.field('Full Name *', 'name', '', 'text', 150, 'e.g. Priya Verma')}
                    ${this.field('Email Address *', 'email', '', 'email', 150, 'priya@company.com')}
                    ${this.field('Staff WhatsApp number', 'whatsapp_number', '', 'tel', 20, '+91...')}
                    ${this.field('Password (12–72 characters) *', 'password', '', 'password', 72, 'Minimum 12 characters')}
                </div>
                <div class="crm-form-actions" style="margin-top:18px;">
                    <button type="submit" class="btn btn-primary"><i class="fa-solid fa-user-check"></i> Create Staff Login</button>
                    <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
                    <span class="crm-error" role="alert"></span>
                </div>
            </form>
        `;
        App.showAppModal('<i class="fa-solid fa-user-plus" style="color:#2563eb;"></i> Add Sales Staff', bodyHtml);
    },

    async saveStaff(form) {
        await this.submit(form, async () => {
            await this.api('add_staff', Object.fromEntries(new FormData(form)));
            App.closeAppModal();
            this.toast('Sales staff member added!', 'success');
            await this.load();
        });
    },

    editPipeline(id = null) {
        const p = this.data.pipelines.find(p => p.id == id);
        const stages = p
            ? this.data.stages.filter(s => s.pipeline_id == id)
            : [
                { name: 'New' },
                { name: 'Contacted' },
                { name: 'Qualified', is_qualified: 1 },
                { name: 'Won', is_qualified: 1 },
                { name: 'Lost' }
            ];

        const bodyHtml = `
            <form onsubmit="event.preventDefault();CRM.savePipeline(this,${Number(id) || 0})">
                ${this.field('Pipeline Name *', 'name', p?.name || 'Sales Pipeline', 'text', 150)}
                <p class="crm-hint">Arrange stage order with arrows. Marking a stage as <strong>Qualified</strong> automatically creates clients in Clients & Parties for leads in that stage. Stages with existing leads cannot be deleted.</p>
                <div id="crm-stages" class="crm-stages-list">${stages.map(s => this.stageRow(s)).join('')}</div>
                <div class="crm-form-actions" style="justify-content:space-between;margin-top:16px;">
                    <button type="button" class="btn btn-outline crm-btn-sm" onclick="document.getElementById('crm-stages').insertAdjacentHTML('beforeend',CRM.stageRow({}))">
                        <i class="fa-solid fa-plus"></i> Add Stage
                    </button>
                    <div style="display:flex;gap:10px;align-items:center;">
                        <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
                        <button type="submit" class="btn btn-primary"><i class="fa-solid fa-check"></i> Save Pipeline</button>
                    </div>
                </div>
                <span class="crm-error" role="alert"></span>
            </form>
        `;
        App.showAppModal(`<i class="fa-solid fa-diagram-project" style="color:#2563eb;"></i> ${p ? 'Edit Pipeline & Stages' : 'Create New Pipeline'}`, bodyHtml);
    },

    stageRow(s) {
        return `
            <div class="crm-stage-row" data-id="${Number(s.id) || 0}">
                <span class="crm-stage-grip"><i class="fa-solid fa-grip-vertical"></i></span>
                <input aria-label="Stage name" class="form-control" required maxlength="100" placeholder="Stage name" value="${this.esc(s.name)}">
                <label class="crm-qualified-toggle" title="Leads in this stage auto-convert to Clients & Parties">
                    <input type="checkbox" ${s.is_qualified == 1 ? 'checked' : ''}>
                    <span>Qualified</span>
                </label>
                <div class="crm-stage-btns">
                    <button type="button" class="btn btn-outline crm-btn-xs" aria-label="Move stage up"
                        onclick="const r=this.closest('.crm-stage-row');if(r.previousElementSibling)r.parentElement.insertBefore(r,r.previousElementSibling)">
                        <i class="fa-solid fa-arrow-up"></i>
                    </button>
                    <button type="button" class="btn btn-outline crm-btn-xs" aria-label="Move stage down"
                        onclick="const r=this.closest('.crm-stage-row');if(r.nextElementSibling)r.parentElement.insertBefore(r.nextElementSibling,r)">
                        <i class="fa-solid fa-arrow-down"></i>
                    </button>
                    <button type="button" class="btn btn-outline crm-btn-xs crm-btn-danger-icon" aria-label="Remove stage"
                        onclick="this.closest('.crm-stage-row').remove()">
                        <i class="fa-regular fa-trash-can"></i>
                    </button>
                </div>
            </div>`;
    },

    async savePipeline(form, id) {
        await this.submit(form, async () => {
            const stages = [...form.querySelectorAll('.crm-stage-row')].map(r => ({
                id: Number(r.dataset.id),
                name: r.querySelector('input').value,
                is_qualified: r.querySelector('[type=checkbox]').checked
            }));
            const result = await this.api('save_pipeline', { id, name: form.elements.name.value, stages });
            this.selected = result.id;
            App.closeAppModal();
            this.toast(id ? 'Pipeline updated!' : 'Pipeline created!', 'success');
            await this.load();
        });
    },

    async document(type, id) {
        if (App.pipelineOnly) return;
        this.closeDrawer();
        App.currentView = 'create_' + type;
        if (typeof App.persistView === 'function') App.persistView(App.currentView);
        document.querySelectorAll('.menu-link').forEach(l => l.classList.toggle('active', l.dataset.view === App.currentView));
        document.getElementById('page-title').textContent = 'CREATE ' + type.toUpperCase();
        document.getElementById('view-container').innerHTML = 'Loading document…';
        try {
            if (type === 'agreement') { await App.loadCreateAgreementView(null, id); return; }
            if (type === 'invoice') await App.loadCreateInvoiceView();
            else { App.editingQuotationId = null; await App.loadCreateQuotationView(); }
            const select = document.getElementById(type === 'invoice' ? 'inv-customer-select' : 'quote-cust-select');
            select.value = id;
            select.dispatchEvent(new Event('change'));
        } catch (e) {
            alert(e.message);
            App.navigateTo('pipeline');
        }
    }
};
