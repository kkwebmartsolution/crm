/**
 * GST Billing & Business Accounting SPA JavaScript Engine — Service Edition
 */

document.addEventListener('DOMContentLoaded', () => {
    App.init();
});

const Helpers_StateCodes = {
    '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
    '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh',
    '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur',
    '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal',
    '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
    '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa', '32': 'Kerala', '33': 'Tamil Nadu',
    '36': 'Telangana', '37': 'Andhra Pradesh'
};

const App = {
    currentUser: null,
    pipelineOnly: false,
    business: null,
    csrfToken: '',
    currentView: 'dashboard',
    availableCustomers: [],
    availableProducts: [],
    financialYearsList: [],
    currentFinancialYearId: null,
    currentFinancialYear: null,
    dashboardPeriod: 'this_month',
    dashboardFromDate: '',
    dashboardToDate: '',
    dashboardSelectedFyId: '',

    async init() {
        this.bindEvents();
        await this.checkAuth();
    },

    bindEvents() {
        document.querySelectorAll('.menu-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const view = link.getAttribute('data-view');
                if (view) this.navigateTo(view);
            });
        });

        window.addEventListener('popstate', () => {
            if (!this.currentUser) return;
            const hashView = decodeURIComponent(window.location.hash.replace(/^#/, ''));
            const target = this.isValidView(hashView) ? hashView : 'dashboard';
            if (target !== this.currentView) {
                this.navigateTo(target, { skipHistory: true });
            }
        });
    },

    async checkAuth() {
        try {
            const res = await fetch('api/api.php?action=get_current_user');
            const data = await res.json();
            if (data.success) {
                this.currentUser = data.data.user;
                this.pipelineOnly = data.data.pipeline_only === true;
                this.business = data.data.business;
                this.csrfToken = data.data.csrf_token;
                const userEl = document.getElementById('user-name-display');
                if (userEl) userEl.textContent = this.currentUser.name;
                const bizEl = document.getElementById('business-name-display');
                if (bizEl) bizEl.textContent = this.business.business_name;
                this.applyRoleVisibility();
                if (!this.pipelineOnly) await this.initFinancialYearSelector();
                document.getElementById('app-shell').style.display = 'flex';
                this.navigateTo(this.getInitialView(), { replaceHistory: true });
            } else {
                this.showLogin();
            }
        } catch (err) {
            console.error('Auth Check Error:', err);
            this.showLogin();
        }
    },

    showLogin() {
        document.getElementById('gemini-toggle-btn').style.display = 'none';
        const appShell = document.getElementById('app-shell');
        if (appShell) appShell.style.display = 'none';
        const modal = document.getElementById('login-modal');
        if (modal) {
            modal.classList.add('active');
            const alertEl = document.getElementById('login-alert');
            if (alertEl) alertEl.style.display = 'none';
            const emailInput = document.getElementById('login-email');
            if (emailInput && !emailInput.value) {
                setTimeout(() => emailInput.focus(), 150);
            }
        }
    },

    toggleLoginPassword() {
        const passInput = document.getElementById('login-pass');
        const eyeIcon = document.getElementById('login-eye-icon');
        if (!passInput) return;
        if (passInput.type === 'password') {
            passInput.type = 'text';
            if (eyeIcon) {
                eyeIcon.classList.remove('fa-eye');
                eyeIcon.classList.add('fa-eye-slash');
            }
        } else {
            passInput.type = 'password';
            if (eyeIcon) {
                eyeIcon.classList.remove('fa-eye-slash');
                eyeIcon.classList.add('fa-eye');
            }
        }
    },

    showLoginAlert(msg, type = 'error') {
        const alertEl = document.getElementById('login-alert');
        const alertMsg = document.getElementById('login-alert-msg');
        if (alertEl && alertMsg) {
            alertMsg.textContent = msg;
            alertEl.className = 'login-alert login-alert-' + type;
            alertEl.style.display = 'flex';
        } else {
            alert(msg);
        }
    },

    async login(email, password) {
        const btn = document.getElementById('login-submit-btn');
        const originalHtml = btn ? btn.innerHTML : 'Sign In';

        const alertEl = document.getElementById('login-alert');
        if (alertEl) alertEl.style.display = 'none';

        if (!email || !password) {
            this.showLoginAlert('Please enter your email and password.');
            return;
        }

        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Authenticating...';
        }

        const formData = new FormData();
        formData.append('email', (email || '').trim());
        formData.append('password', password || '');

        try {
            const res = await fetch('api/api.php?action=login', { method: 'POST', body: formData });
            const data = await res.json();
            if (data.success) {
                if (btn) {
                    btn.innerHTML = '<i class="fa-solid fa-check"></i> Success!';
                    btn.style.background = '#10b981';
                }
                setTimeout(async () => {
                    const modal = document.getElementById('login-modal');
                    if (modal) modal.classList.remove('active');
                    const appShell = document.getElementById('app-shell');
                    await this.checkAuth();
                    if (btn) {
                        btn.disabled = false;
                        btn.innerHTML = originalHtml;
                        btn.style.background = '';
                    }
                }, 350);
            } else {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = originalHtml;
                }
                this.showLoginAlert(data.message || 'Invalid email or password.');
            }
        } catch (err) {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = originalHtml;
            }
            this.showLoginAlert('Login request failed: ' + err.message);
        }
    },

    async logout() {
        await fetch('api/api.php?action=logout');
        try {
            sessionStorage.removeItem('billing_active_view');
            sessionStorage.removeItem('crm_selected_pipeline');
            sessionStorage.removeItem('crm_view_mode');
            history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch (_) {}
        window.location.reload();
    },

    printInvoiceDirect(invoiceId) {
        window.open(`print_invoice.php?id=${invoiceId}`, '_blank');
    },

    printQuotationDirect(quotationId) {
        window.open(`print_quotation.php?id=${quotationId}`, '_blank');
    },

    printReceiptDirect(paymentId, invoiceId = null) {
        if (paymentId && parseInt(paymentId) > 0) {
            window.open(`print_receipt.php?id=${paymentId}`, '_blank');
        } else if (invoiceId && parseInt(invoiceId) > 0) {
            window.open(`print_receipt.php?invoice_id=${invoiceId}`, '_blank');
        }
    },

    openSendInvoiceModal(id) {
        const inv = (this.salesInvoicesList || []).find(i => i.id == id) || (this.recentInvoicesList || []).find(i => i.id == id);
        if (inv) {
            this.openSendDocumentModal('invoice', inv.id, inv.invoice_no, inv.customer_name || '', inv.customer_mobile || '', inv.customer_email || '', inv.grand_total || 0, inv.payment_status || '', inv.due_amount || 0);
        } else {
            this.openSendDocumentModal('invoice', id, 'INV-' + id, '', '', '', 0);
        }
    },

    openSendQuotationModal(id) {
        const q = (this.quotationsList || []).find(item => item.id == id);
        if (q) {
            this.openSendDocumentModal('quotation', q.id, q.quotation_no, q.customer_name || '', q.customer_mobile || '', q.customer_email || '', q.grand_total || 0);
        } else {
            this.openSendDocumentModal('quotation', id, 'EST-' + id, '', '', '', 0);
        }
    },

    openSendDocumentModal(docType, docId, docNo, customerName = '', customerMobile = '', customerEmail = '', grandTotal = 0, paymentStatus = '', dueAmount = 0) {
        const isPaidInvoice = (docType === 'invoice' && (
            (String(paymentStatus || '').toLowerCase() === 'paid') ||
            (parseFloat(grandTotal || 0) > 0 && parseFloat(dueAmount || 0) <= 0)
        ));
        const docLabel = isPaidInvoice ? 'Payment Receipt' : (docType === 'quotation' ? 'Estimate / Quotation' : 'Invoice');
        const formattedTotal = parseFloat(grandTotal || 0).toFixed(2);
        
        const bodyHtml = `
            <div style="background: ${isPaidInvoice ? '#f0fdf4' : '#f8fafc'}; border: 1.5px solid ${isPaidInvoice ? '#86efac' : '#e2e8f0'}; border-radius: 12px; padding: 14px 18px; margin-bottom: 20px;">
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
                    <div>
                        <span style="font-size: 0.8rem; color: #64748b; text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px;">${isPaidInvoice ? 'Invoice (Paid)' : 'Document'}</span>
                        <div style="font-size: 1.1rem; font-weight: 800; color: #0f172a;">${docNo}</div>
                    </div>
                    <div style="text-align: right;">
                        <span style="font-size: 0.8rem; color: #64748b; text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px;">Client / Party</span>
                        <div style="font-size: 1.05rem; font-weight: 700; color: #2563eb;">${customerName || 'Valued Client'}</div>
                    </div>
                    ${parseFloat(grandTotal) > 0 ? `
                        <div style="width: 100%; border-top: 1px dashed ${isPaidInvoice ? '#bbf7d0' : '#cbd5e1'}; margin-top: 8px; padding-top: 8px; display: flex; justify-content: space-between; align-items: center;">
                            <span style="font-size: 0.85rem; color: #475569; font-weight: 600;">${isPaidInvoice ? 'Settled Payment Amount:' : 'Total Amount:'}</span>
                            <div style="display: flex; align-items: center; gap: 8px;">
                                ${isPaidInvoice ? '<span class="badge" style="background: #16a34a; color: #ffffff; font-weight: 800; font-size: 0.75rem; padding: 2px 8px; border-radius: 4px;"><i class="fa-solid fa-circle-check"></i> PAID</span>' : ''}
                                <span style="font-size: 1.15rem; color: #16a34a; font-weight: 800;">₹ ${formattedTotal}</span>
                            </div>
                        </div>
                    ` : ''}
                </div>
                ${isPaidInvoice ? `
                    <div style="background: #ffffff; border: 1px solid #bbf7d0; border-radius: 8px; padding: 8px 12px; margin-top: 10px; color: #166534; font-size: 0.82rem; display: flex; align-items: center; gap: 8px;">
                        <i class="fa-solid fa-circle-check" style="color: #16a34a; font-size: 1.1rem; flex-shrink: 0;"></i>
                        <span>Invoice is marked as <strong>PAID</strong>. Sending will automatically dispatch the official <strong>payment_rechived</strong> WhatsApp template & Payment Received Receipt email.</span>
                    </div>
                ` : ''}
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 20px;">
                <div>
                    <label class="form-label" style="font-weight: 600; font-size: 0.88rem;">📱 Mobile Number (WhatsApp & SMS) *</label>
                    <input type="tel" id="send-modal-mobile" class="form-control" value="${customerMobile || ''}" placeholder="10-digit mobile (e.g. 9876543210)" maxlength="15">
                </div>
                <div>
                    <label class="form-label" style="font-weight: 600; font-size: 0.88rem;">✉️ Email Address (Email PDF) *</label>
                    <input type="email" id="send-modal-email" class="form-control" value="${customerEmail || ''}" placeholder="client@example.com">
                </div>
            </div>

            <!-- CHANNELS SELECTION -->
            <div style="margin-bottom: 20px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                    <label style="font-weight: 700; color: #1e293b; font-size: 0.95rem; margin: 0;">
                        <i class="fa-solid fa-paper-plane text-accent"></i> Select Delivery Channels:
                    </label>
                    <label style="display: inline-flex; align-items: center; gap: 7px; font-weight: 700; color: #2563eb; cursor: pointer; user-select: none; background: #eff6ff; padding: 4px 12px; border-radius: 20px; font-size: 0.85rem;">
                        <input type="checkbox" id="send-channel-all" onchange="App.toggleSendAllChannels(this.checked)" checked style="transform: scale(1.15); cursor: pointer;">
                        Select All
                    </label>
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px;">
                    <!-- WhatsApp -->
                    <label style="display: block; border: 2px solid #86efac; background: #f0fdf4; border-radius: 10px; padding: 12px; cursor: pointer; transition: all 0.2s;" id="label-channel-whatsapp">
                        <div style="display: flex; align-items: flex-start; gap: 8px;">
                            <input type="checkbox" class="send-channel-cb" id="channel-cb-whatsapp" value="whatsapp" onchange="App.onChannelCheckboxChange()" checked style="margin-top: 3px; transform: scale(1.15); cursor: pointer;">
                            <div>
                                <div style="font-weight: 700; color: #166534; font-size: 0.95rem;">💬 WhatsApp</div>
                                <div style="font-size: 0.76rem; color: #15803d; line-height: 1.3; margin-top: 2px;">
                                    ${isPaidInvoice ? 'Template: <strong>payment_rechived</strong>' : 'Official Cloud API + Direct PDF Link'}
                                </div>
                            </div>
                        </div>
                    </label>

                    <!-- Email -->
                    <label style="display: block; border: 2px solid #93c5fd; background: #eff6ff; border-radius: 10px; padding: 12px; cursor: pointer; transition: all 0.2s;" id="label-channel-email">
                        <div style="display: flex; align-items: flex-start; gap: 8px;">
                            <input type="checkbox" class="send-channel-cb" id="channel-cb-email" value="email" onchange="App.onChannelCheckboxChange()" checked style="margin-top: 3px; transform: scale(1.15); cursor: pointer;">
                            <div>
                                <div style="font-weight: 700; color: #1e40af; font-size: 0.95rem;">✉️ Email</div>
                                <div style="font-size: 0.76rem; color: #1d4ed8; line-height: 1.3; margin-top: 2px;">
                                    ${isPaidInvoice ? 'Payment Confirmation Receipt' : 'Official SMTP HTML Email + PDF'}
                                </div>
                            </div>
                        </div>
                    </label>

                    <!-- SMS -->
                    <label style="display: block; border: 2px solid #fdba74; background: #fff7ed; border-radius: 10px; padding: 12px; cursor: pointer; transition: all 0.2s;" id="label-channel-sms">
                        <div style="display: flex; align-items: flex-start; gap: 8px;">
                            <input type="checkbox" class="send-channel-cb" id="channel-cb-sms" value="sms" onchange="App.onChannelCheckboxChange()" checked style="margin-top: 3px; transform: scale(1.15); cursor: pointer;">
                            <div>
                                <div style="font-weight: 700; color: #9a3412; font-size: 0.95rem;">📱 SMS</div>
                                <div style="font-size: 0.76rem; color: #c2410c; line-height: 1.3; margin-top: 2px;">DLT Fast2SMS Gateway</div>
                            </div>
                        </div>
                    </label>
                </div>
            </div>

            <!-- Optional Note -->
            <div style="margin-bottom: 12px;">
                <label class="form-label" style="font-weight: 600; font-size: 0.85rem;">Custom Message Note (Optional):</label>
                <input type="text" id="send-modal-note" class="form-control" placeholder="${isPaidInvoice ? 'e.g. Thank you for your business!' : 'e.g. Please review and process the invoice.'}">
            </div>

            <!-- Response Container -->
            <div id="send-modal-status" style="display: none; border-radius: 10px; padding: 14px; margin-top: 16px;"></div>
        `;

        const printFn = isPaidInvoice
            ? `App.printReceiptDirect(0, ${docId})`
            : (docType === 'quotation' ? `App.printQuotationDirect(${docId})` : `App.printInvoiceDirect(${docId})`);
        const printBtnText = isPaidInvoice ? '🧾 View Receipt' : '🖨️ Print PDF';

        const footerHtml = `
            <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
                <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Close</button>
                <div style="display: flex; gap: 8px;">
                    <button type="button" class="btn btn-outline" onclick="${printFn}">${printBtnText}</button>
                    <button type="button" id="send-modal-submit-btn" class="btn btn-primary" onclick="App.executeSendDocument('${docType}', ${docId}, '${docNo}', '${(customerName||'').replace(/'/g, "\\'")}', ${grandTotal})" style="padding: 9px 24px; font-weight: 700; font-size: 0.95rem; background: ${isPaidInvoice ? '#16a34a' : '#2563eb'}; border-color: ${isPaidInvoice ? '#16a34a' : '#2563eb'};">
                        <i class="fa-solid fa-paper-plane"></i> ${isPaidInvoice ? 'Send Payment Receipt' : 'Send Selected Channels'}
                    </button>
                </div>
            </div>
        `;

        this.showAppModal(`📤 Send ${docLabel} #${docNo}`, bodyHtml, footerHtml);
    },

    toggleSendAllChannels(isChecked) {
        document.querySelectorAll('.send-channel-cb').forEach(cb => {
            cb.checked = isChecked;
        });
        this.updateChannelCardStyles();
    },

    onChannelCheckboxChange() {
        const cbs = Array.from(document.querySelectorAll('.send-channel-cb'));
        const allChecked = cbs.length > 0 && cbs.every(cb => cb.checked);
        const allCb = document.getElementById('send-channel-all');
        if (allCb) allCb.checked = allChecked;
        this.updateChannelCardStyles();
    },

    updateChannelCardStyles() {
        const wa = document.getElementById('channel-cb-whatsapp');
        const em = document.getElementById('channel-cb-email');
        const sms = document.getElementById('channel-cb-sms');

        const waCard = document.getElementById('label-channel-whatsapp');
        const emCard = document.getElementById('label-channel-email');
        const smsCard = document.getElementById('label-channel-sms');

        if (waCard && wa) {
            waCard.style.opacity = wa.checked ? '1' : '0.45';
            waCard.style.borderColor = wa.checked ? '#86efac' : '#e2e8f0';
        }
        if (emCard && em) {
            emCard.style.opacity = em.checked ? '1' : '0.45';
            emCard.style.borderColor = em.checked ? '#93c5fd' : '#e2e8f0';
        }
        if (smsCard && sms) {
            smsCard.style.opacity = sms.checked ? '1' : '0.45';
            smsCard.style.borderColor = sms.checked ? '#fdba74' : '#e2e8f0';
        }
    },

    async executeSendDocument(docType, docId, docNo, customerName, grandTotal) {
        const channels = [];
        document.querySelectorAll('.send-channel-cb:checked').forEach(cb => {
            channels.push(cb.value);
        });

        if (channels.length === 0) {
            alert("Please select at least one delivery channel (WhatsApp, Email, or SMS).");
            return;
        }

        const mobile = document.getElementById('send-modal-mobile')?.value.trim() || '';
        const email = document.getElementById('send-modal-email')?.value.trim() || '';
        const note = document.getElementById('send-modal-note')?.value.trim() || '';

        if ((channels.includes('whatsapp') || channels.includes('sms')) && (!mobile || mobile.length < 10)) {
            alert("Please enter a valid 10-digit mobile number for WhatsApp / SMS delivery.");
            document.getElementById('send-modal-mobile')?.focus();
            return;
        }

        if (channels.includes('email') && (!email || !email.includes('@'))) {
            alert("Please enter a valid email address for Email delivery.");
            document.getElementById('send-modal-email')?.focus();
            return;
        }

        const btn = document.getElementById('send-modal-submit-btn');
        const originalHtml = btn ? btn.innerHTML : 'Send';
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';
        }

        const statusBox = document.getElementById('send-modal-status');
        if (statusBox) {
            statusBox.style.display = 'block';
            statusBox.style.background = '#f8fafc';
            statusBox.style.border = '1px solid #cbd5e1';
            statusBox.innerHTML = '<div style="color: #475569; font-weight: 600;"><i class="fa-solid fa-spinner fa-spin"></i> Dispatching messages to selected channels...</div>';
        }

        try {
            const fd = new FormData();
            fd.append('doc_type', docType);
            fd.append('doc_id', docId);
            fd.append('channels', JSON.stringify(channels));
            fd.append('mobile', mobile);
            fd.append('email', email);
            fd.append('custom_note', note);

            const res = await fetch('api/api.php?action=send_document_multi_channel', { method: 'POST', body: fd });
            const json = await res.json();

            if (btn) {
                btn.disabled = false;
                btn.innerHTML = originalHtml;
            }

            if (statusBox) {
                if (json.success) {
                    const results = json.data?.results || {};
                    const isPaid = !!json.data?.is_paid;
                    const receiptNo = json.data?.receipt_no || '';
                    const receiptUrl = json.data?.receipt_url || '';

                    let resultHtml = `
                        <div style="font-weight: 700; color: #166534; font-size: 1rem; margin-bottom: 8px;">
                            ${isPaid ? `✅ Payment Receipt #${receiptNo} Dispatched Successfully!` : '✅ Messages Processed Successfully!'}
                        </div>
                        ${receiptUrl ? `
                            <div style="margin-bottom: 12px;">
                                <a href="${receiptUrl}" target="_blank" class="btn btn-sm btn-success" style="background: #16a34a; color: #fff; font-size: 0.8rem; padding: 5px 14px; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; font-weight: 700; border-radius: 6px; box-shadow: 0 2px 4px rgba(22, 163, 74, 0.2);">
                                    🧾 View & Print Payment Receipt ↗
                                </a>
                            </div>
                        ` : ''}
                        <div style="display: flex; flex-direction: column; gap: 8px; font-size: 0.88rem;">
                    `;

                    if (results.whatsapp) {
                        resultHtml += `
                            <div style="display: flex; justify-content: space-between; align-items: center; background: #ffffff; padding: 8px 12px; border-radius: 6px; border: 1px solid #bbf7d0;">
                                <span>💬 <strong>WhatsApp:</strong> ${results.whatsapp.message}</span>
                                ${results.whatsapp.web_url ? `
                                    <a href="${results.whatsapp.web_url}" target="_blank" class="btn btn-sm btn-outline" style="color: #16a34a; border-color: #86efac; font-size: 0.75rem; text-decoration: none; padding: 2px 8px; white-space: nowrap;">
                                        Open Web Chat ↗
                                    </a>
                                ` : ''}
                            </div>
                        `;
                    }

                    if (results.email) {
                        const emailSuccess = results.email.success;
                        resultHtml += `
                            <div style="display: flex; justify-content: space-between; align-items: center; background: #ffffff; padding: 8px 12px; border-radius: 6px; border: 1px solid ${emailSuccess ? '#bfdbfe' : '#fecaca'};">
                                <span>✉️ <strong>Email:</strong> ${results.email.message}</span>
                                <span class="badge" style="background: ${emailSuccess ? '#dbeafe' : '#fee2e2'}; color: ${emailSuccess ? '#1e40af' : '#991b1b'}; font-size: 0.72rem;">
                                    ${emailSuccess ? 'Delivered' : 'Check SMTP'}
                                </span>
                            </div>
                        `;
                    }

                    if (results.sms) {
                        const smsSuccess = results.sms.success;
                        resultHtml += `
                            <div style="display: flex; justify-content: space-between; align-items: center; background: #ffffff; padding: 8px 12px; border-radius: 6px; border: 1px solid ${smsSuccess ? '#fed7aa' : '#fecaca'};">
                                <span>📱 <strong>SMS:</strong> ${results.sms.message}</span>
                                <span class="badge" style="background: ${smsSuccess ? '#ffedd5' : '#fee2e2'}; color: ${smsSuccess ? '#9a3412' : '#991b1b'}; font-size: 0.72rem;">
                                    ${smsSuccess ? 'Dispatched' : 'Failed'}
                                </span>
                            </div>
                        `;
                    }

                    resultHtml += `</div>`;
                    statusBox.style.background = '#f0fdf4';
                    statusBox.style.border = '1.5px solid #86efac';
                    statusBox.innerHTML = resultHtml;
                } else {
                    statusBox.style.background = '#fef2f2';
                    statusBox.style.border = '1.5px solid #fca5a5';
                    statusBox.innerHTML = `<div style="color: #b91c1c; font-weight: 600;">❌ Error: ${json.message}</div>`;
                }
            }
        } catch (err) {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = originalHtml;
            }
            if (statusBox) {
                statusBox.style.background = '#fef2f2';
                statusBox.style.border = '1.5px solid #fca5a5';
                statusBox.innerHTML = `<div style="color: #b91c1c; font-weight: 600;">❌ Network Request Failed: ${err.message}</div>`;
            }
        }
    },

    shareInvoiceWhatsApp(invNumber, clientMobile, clientName, grandTotal, id) {
        const cleanMobile = (clientMobile || '').replace(/[^0-9]/g, '');
        const phoneParam = cleanMobile ? `phone=91${cleanMobile.length === 10 ? cleanMobile : cleanMobile.replace(/^91/, '')}&` : '';
        const hostUrl = window.location.origin + window.location.pathname.replace('index.php', '');
        const pdfLink = `${hostUrl}print_invoice.php?id=${id}`;
        
        const message = `Hello *${clientName || 'Valued Customer'}*,\n\nHere is your Tax Invoice *#${invNumber}* for *₹ ${parseFloat(grandTotal).toFixed(2)}*.\n\n📄 *Download / View PDF Tax Invoice:* ${pdfLink}\n\nThank you for your business!`;
        
        // Trigger print/PDF dialog in background iframe
        this.printInvoiceDirect(id);

        const waUrl = `https://api.whatsapp.com/send?${phoneParam}text=${encodeURIComponent(message)}`;
        window.open(waUrl, '_blank');
    },

    async shareInvoiceEmail(invNumber, clientEmail, clientName, grandTotal, id) {
        let email = clientEmail;
        if (!email) {
            const bodyHtml = `
                <div class="form-group">
                    <label class="form-label">Client Email Address *</label>
                    <input type="email" id="share-inv-email" class="form-control" placeholder="client@example.com" required>
                </div>
            `;
            const footerHtml = `
                <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
                <button type="button" class="btn btn-primary" onclick="App.sendShareInvoiceEmailSubmit(${id})">📧 Send Email</button>
            `;
            this.showAppModal(`📧 Email Invoice #${invNumber}`, bodyHtml, footerHtml);
            return;
        }

        const fd = new FormData();
        fd.append('invoice_id', id);
        fd.append('email', email);

        const res = await fetch('api/api.php?action=send_invoice_email_smtp', { method: 'POST', body: fd });
        const json = await res.json();
        alert(json.message);
    },

    async sendShareInvoiceEmailSubmit(id) {
        const email = document.getElementById('share-inv-email').value.trim();
        if (!email) {
            alert('Please enter a valid email address.');
            return;
        }
        const fd = new FormData();
        fd.append('invoice_id', id);
        fd.append('email', email);

        const res = await fetch('api/api.php?action=send_invoice_email_smtp', { method: 'POST', body: fd });
        const json = await res.json();
        alert(json.message);
        this.closeAppModal();
    },

    shareQuotationWhatsApp(quoteNumber, clientMobile, clientName, grandTotal, id) {
        const cleanMobile = (clientMobile || '').replace(/[^0-9]/g, '');
        const phoneParam = cleanMobile ? `phone=91${cleanMobile.length === 10 ? cleanMobile : cleanMobile.replace(/^91/, '')}&` : '';
        const hostUrl = window.location.origin + window.location.pathname.replace('index.php', '');
        const pdfLink = `${hostUrl}print_quotation.php?id=${id}`;
        
        const message = `Hello *${clientName || 'Valued Customer'}*,\n\nHere is your Estimate / Quotation *#${quoteNumber}* for *₹ ${parseFloat(grandTotal).toFixed(2)}*.\n\n📄 *Download / View PDF Estimate:* ${pdfLink}\n\nThank you!`;
        
        // Trigger print/PDF dialog in background iframe
        this.printQuotationDirect(id);

        const waUrl = `https://api.whatsapp.com/send?${phoneParam}text=${encodeURIComponent(message)}`;
        window.open(waUrl, '_blank');
    },

    shareQuotationEmail(quoteNumber, clientEmail, clientName, grandTotal, id) {
        let email = clientEmail;
        if (!email) {
            const bodyHtml = `
                <div class="form-group">
                    <label class="form-label">Client Email Address *</label>
                    <input type="email" id="share-quote-email" class="form-control" placeholder="client@example.com" required>
                </div>
            `;
            const footerHtml = `
                <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
                <button type="button" class="btn btn-primary" onclick="App.sendShareQuotationEmailSubmit('${quoteNumber}', '${clientName||''}', '${grandTotal}', ${id})">📧 Open Email Client</button>
            `;
            this.showAppModal(`📧 Email Quotation #${quoteNumber}`, bodyHtml, footerHtml);
            return;
        }

        const hostUrl = window.location.origin + window.location.pathname.replace('index.php', '');
        const pdfLink = `${hostUrl}print_quotation.php?id=${id}`;
        const bizName = document.getElementById('business-name-display')?.textContent || 'GST Enterprise';
        
        const subject = `Estimate / Quotation #${quoteNumber} from ${bizName}`;
        const body = `Dear ${clientName || 'Valued Customer'},\n\nPlease find the details of your Estimate / Quotation #${quoteNumber}:\n\nEstimated Total: ₹ ${parseFloat(grandTotal).toFixed(2)}\n📄 Download / View PDF Estimate: ${pdfLink}\n\nThank you!\n${bizName}`;
        
        const mailtoUrl = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        window.location.href = mailtoUrl;
    },

    sendShareQuotationEmailSubmit(quoteNumber, clientName, grandTotal, id) {
        const email = document.getElementById('share-quote-email').value.trim();
        if (!email) {
            alert('Please enter a valid email address.');
            return;
        }
        this.closeAppModal();
        this.shareQuotationEmail(quoteNumber, email, clientName, grandTotal, id);
    },

    // ====================================================
    // 🔐 ADMIN SECURITY & FAST2SMS OTP VERIFICATION SYSTEM
    // Mobile: +91 60012 63561
    // Protects all Edit & Delete actions across the system
    // ====================================================
    adminSecurityMobile: '+91 60012 63561',
    _adminOtpCallback: null,
    _adminOtpCurrentAction: '',
    _adminOtpCountdownTimer: null,

    async requireAdminOtp(actionDescription, onAuthorized) {
        this._adminOtpCallback = onAuthorized;
        this._adminOtpCurrentAction = actionDescription;

        // Fetch registered mobile info if available
        try {
            const infoRes = await fetch('api/api.php?action=get_admin_security_info');
            const infoJson = await infoRes.json();
            if (infoJson.success && infoJson.data && infoJson.data.masked_mobile) {
                this.adminSecurityMobile = infoJson.data.masked_mobile;
            }
        } catch (e) {}

        const isDelete = actionDescription.toLowerCase().includes('delete');
        const headerBg = isDelete ? 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)' : 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)';
        const headerIcon = isDelete ? 'fa-triangle-exclamation' : 'fa-shield-halved';
        const headerTitle = isDelete ? 'Confirm Deletion' : 'Confirm Action Authorization';

        const modalHtml = `
            <div id="admin-security-modal" style="position: fixed; inset: 0; background: rgba(15, 23, 42, 0.75); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; z-index: 999999; animation: fadeIn 0.2s ease;">
                <div style="background: white; border-radius: 16px; width: 100%; max-width: 450px; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35); border: 1px solid #fee2e2; overflow: hidden; animation: slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);">
                    <!-- Header Banner -->
                    <div id="admin-otp-header-banner" style="background: ${headerBg}; color: white; padding: 20px 24px; position: relative;">
                        <div style="display: flex; align-items: center; gap: 14px;">
                            <div style="width: 44px; height: 44px; border-radius: 12px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center; font-size: 1.35rem;">
                                <i class="fa-solid ${headerIcon}" style="color: #fef08a;"></i>
                            </div>
                            <div>
                                <h4 id="admin-otp-modal-title" style="margin: 0; font-size: 1.15rem; font-weight: 800; color: #ffffff;">${headerTitle}</h4>
                                <span style="font-size: 0.76rem; opacity: 0.9; display: flex; align-items: center; gap: 5px; margin-top: 2px;">
                                    <i class="fa-solid fa-lock"></i> Protected Fast2SMS OTP Verification
                                </span>
                            </div>
                        </div>
                        <button onclick="App.closeAdminOtpModal()" style="position: absolute; right: 16px; top: 16px; background: rgba(255,255,255,0.15); border: none; color: white; width: 30px; height: 30px; border-radius: 50%; font-size: 1.1rem; cursor: pointer; display: flex; align-items: center; justify-content: center;">&times;</button>
                    </div>

                    <!-- STEP 1: Confirmation Popup (Before SMS is sent) -->
                    <div id="admin-otp-step-confirm" style="padding: 24px; display: flex; flex-direction: column; gap: 16px;">
                        <div style="background: ${isDelete ? '#fef2f2' : '#eff6ff'}; border: 1.5px solid ${isDelete ? '#fecaca' : '#bfdbfe'}; border-radius: 12px; padding: 16px; display: flex; gap: 14px; align-items: flex-start;">
                            <div style="width: 38px; height: 38px; border-radius: 10px; background: ${isDelete ? '#fee2e2' : '#dbeafe'}; color: ${isDelete ? '#dc2626' : '#2563eb'}; display: flex; align-items: center; justify-content: center; font-size: 1.2rem; flex-shrink: 0;">
                                <i class="fa-solid ${isDelete ? 'fa-trash-can' : 'fa-pen-to-square'}"></i>
                            </div>
                            <div style="flex: 1;">
                                <div style="font-size: 0.74rem; text-transform: uppercase; font-weight: 800; color: ${isDelete ? '#991b1b' : '#1e40af'}; letter-spacing: 0.5px;">
                                    ${isDelete ? 'Are you sure you want to delete?' : 'Confirmation Required'}
                                </div>
                                <div style="font-size: 0.95rem; font-weight: 800; color: #0f172a; margin-top: 4px; line-height: 1.35; background: #ffffff; padding: 8px 12px; border-radius: 8px; border: 1px solid ${isDelete ? '#fca5a5' : '#cbd5e1'};">
                                    ${actionDescription}
                                </div>
                            </div>
                        </div>

                        <!-- Notice that OTP will be sent upon clicking Confirm -->
                        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; font-size: 0.8rem; color: #475569; display: flex; align-items: center; gap: 10px;">
                            <div style="width: 30px; height: 30px; border-radius: 8px; background: #e0f2fe; color: #0284c7; display: flex; align-items: center; justify-content: center; font-size: 0.95rem; flex-shrink: 0;">
                                <i class="fa-solid fa-mobile-screen-button"></i>
                            </div>
                            <div>
                                To proceed, an OTP will be sent to owner mobile: <strong style="color: #0f172a;" id="admin-otp-target-display">${this.adminSecurityMobile}</strong>
                            </div>
                        </div>

                        <!-- Step 1 Action Buttons -->
                        <div style="display: flex; gap: 10px; margin-top: 6px;">
                            <button type="button" onclick="App.closeAdminOtpModal()" class="btn btn-outline" style="flex: 1; padding: 11px; font-weight: 600;">
                                Cancel
                            </button>
                            <button type="button" id="admin-otp-confirm-btn" onclick="App.confirmAndSendAdminOtp()" class="btn btn-primary" style="flex: 1.6; padding: 11px; font-weight: 700; background: ${isDelete ? '#dc2626' : '#2563eb'}; border-color: ${isDelete ? '#dc2626' : '#2563eb'};">
                                <i class="fa-solid fa-paper-plane"></i> Confirm & Send OTP
                            </button>
                        </div>
                    </div>

                    <!-- STEP 2: OTP Verification Screen (Appears only AFTER clicking Confirm & Send OTP) -->
                    <div id="admin-otp-step-verify" style="display: none; padding: 24px; flex-direction: column; gap: 16px;">
                        <!-- Action Target summary -->
                        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; font-size: 0.8rem; display: flex; justify-content: space-between; align-items: center;">
                            <span style="color: #64748b; font-weight: 600;">Action:</span>
                            <strong style="color: #0f172a; max-width: 300px; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">${actionDescription}</strong>
                        </div>

                        <!-- OTP Status & Confirmation Alert Banner -->
                        <div id="admin-otp-status-banner" style="display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 10px; background: #eff6ff; border: 1.5px solid #bfdbfe; transition: all 0.3s ease;">
                            <div id="admin-otp-status-icon" style="width: 36px; height: 36px; border-radius: 50%; background: #3b82f6; color: white; display: flex; align-items: center; justify-content: center; font-size: 1rem; flex-shrink: 0; box-shadow: 0 2px 6px rgba(59,130,246,0.3);">
                                <i class="fa-solid fa-spinner fa-spin"></i>
                            </div>
                            <div style="flex: 1;">
                                <div id="admin-otp-status-title" style="font-weight: 800; font-size: 0.88rem; color: #1d4ed8;">Sending OTP to Mobile...</div>
                                <div id="admin-otp-status-desc" style="font-size: 0.76rem; color: #3b82f6; margin-top: 2px;">Please wait while the 6-digit code is dispatched via Fast2SMS.</div>
                            </div>
                        </div>

                        <!-- 6-Digit OTP Input -->
                        <div>
                            <label style="font-size: 0.8rem; font-weight: 700; color: #334155; display: block; margin-bottom: 6px; text-align: center;">
                                Enter 6-Digit Security OTP:
                            </label>
                            <div style="position: relative;">
                                <input type="text" id="admin-security-otp-val" maxlength="6" inputmode="numeric" pattern="[0-9]*" class="form-control" placeholder="• • • • • •" autocomplete="one-time-code" style="text-align: center; font-size: 1.85rem; letter-spacing: 10px; font-weight: 800; font-family: monospace; height: 52px; border: 2px solid #ef4444; border-radius: 10px; background: #fff5f5; color: #0f172a;" required oninput="this.value = this.value.replace(/[^0-9]/g, ''); if(this.value.length === 6) App.verifyAdminOtpSubmit();" onkeyup="if(event.key==='Enter') App.verifyAdminOtpSubmit();">
                            </div>
                            <div id="admin-security-otp-err" style="color: #dc2626; font-size: 0.78rem; font-weight: 600; min-height: 18px; margin-top: 5px; text-align: center;"></div>
                        </div>

                        <!-- Resend Section -->
                        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.78rem; color: #64748b;">
                            <span>Valid for 15 minutes</span>
                            <button type="button" id="admin-otp-resend-btn" onclick="App.resendAdminOtp()" class="btn btn-outline" style="padding: 3px 8px; font-size: 0.75rem; border-color: #cbd5e1;" disabled>
                                Resend in <span id="admin-otp-countdown">30</span>s
                            </button>
                        </div>

                        <!-- Step 2 Action Buttons -->
                        <div style="display: flex; gap: 10px; margin-top: 4px;">
                            <button type="button" onclick="App.closeAdminOtpModal()" class="btn btn-outline" style="flex: 1; padding: 10px; font-weight: 600;">Cancel</button>
                            <button type="button" id="admin-otp-verify-btn" onclick="App.verifyAdminOtpSubmit()" class="btn btn-primary" style="flex: 2; padding: 10px; font-weight: 700; background: #dc2626; border-color: #dc2626;">
                                <i class="fa-solid fa-check"></i> Authorize & Proceed
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        const existingModal = document.getElementById('admin-security-modal');
        if (existingModal) existingModal.remove();
        document.body.insertAdjacentHTML('beforeend', modalHtml);

        // DO NOT SEND SMS YET - User must first click "Confirm & Send OTP" in step 1!
    },

    async confirmAndSendAdminOtp() {
        const confirmBtn = document.getElementById('admin-otp-confirm-btn');
        if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending OTP...';
        }

        const stepConfirm = document.getElementById('admin-otp-step-confirm');
        const stepVerify = document.getElementById('admin-otp-step-verify');
        if (stepConfirm) stepConfirm.style.display = 'none';
        if (stepVerify) {
            stepVerify.style.display = 'flex';
            setTimeout(() => {
                const input = document.getElementById('admin-security-otp-val');
                if (input) input.focus();
            }, 100);
        }

        // Trigger Fast2SMS OTP dispatch now that user clicked Confirm!
        await this.resendAdminOtp(true);
    },

    async resendAdminOtp(isInitial = false) {
        const errDiv = document.getElementById('admin-security-otp-err');
        const resendBtn = document.getElementById('admin-otp-resend-btn');
        const banner = document.getElementById('admin-otp-status-banner');
        const bannerIcon = document.getElementById('admin-otp-status-icon');
        const bannerTitle = document.getElementById('admin-otp-status-title');
        const bannerDesc = document.getElementById('admin-otp-status-desc');

        if (banner) {
            banner.style.background = '#eff6ff';
            banner.style.border = '1.5px solid #bfdbfe';
            if (bannerIcon) {
                bannerIcon.style.background = '#3b82f6';
                bannerIcon.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
            }
            if (bannerTitle) {
                bannerTitle.innerText = isInitial ? 'Sending OTP to Mobile...' : 'Resending OTP to Mobile...';
                bannerTitle.style.color = '#1d4ed8';
            }
            if (bannerDesc) {
                bannerDesc.innerHTML = `Dispatching 6-digit code via Fast2SMS to <strong>${this.adminSecurityMobile}</strong>...`;
                bannerDesc.style.color = '#3b82f6';
            }
        }

        if (errDiv) {
            errDiv.style.color = '#2563eb';
            errDiv.innerText = isInitial ? 'Sending security OTP via Fast2SMS...' : 'Resending security OTP...';
        }

        try {
            const fd = new FormData();
            fd.append('action_desc', this._adminOtpCurrentAction || 'Action Authorization');
            const res = await fetch('api/api.php?action=send_admin_otp', { method: 'POST', body: fd });
            const json = await res.json();

            if (json.success) {
                const targetMobile = (json.data && json.data.target_mobile) ? json.data.target_mobile : this.adminSecurityMobile;

                // 1. Prominent confirmation inside the modal
                if (banner) {
                    banner.style.background = '#ecfdf5';
                    banner.style.border = '1.5px solid #6ee7b7';
                    if (bannerIcon) {
                        bannerIcon.style.background = '#10b981';
                        bannerIcon.innerHTML = '<i class="fa-solid fa-check"></i>';
                    }
                    if (bannerTitle) {
                        bannerTitle.innerText = '✓ OTP Sent Successfully!';
                        bannerTitle.style.color = '#047857';
                    }
                    if (bannerDesc) {
                        bannerDesc.innerHTML = `Security OTP sent to <strong>${targetMobile}</strong>. Check SMS inbox.`;
                        bannerDesc.style.color = '#065f46';
                    }
                }

                if (errDiv) {
                    errDiv.style.color = '#059669';
                    errDiv.innerText = `✓ OTP delivered to ${targetMobile}`;
                }

                // 2. Global Toast confirmation on screen
                this.showToast(`✅ OTP successfully sent to ${targetMobile}`, 'success');

                // 3. Start 30s countdown
                this.startAdminOtpCountdown();
            } else {
                const errMsg = json.message || 'Failed to dispatch OTP. Please check gateway.';
                if (banner) {
                    banner.style.background = '#fef2f2';
                    banner.style.border = '1.5px solid #fecaca';
                    if (bannerIcon) {
                        bannerIcon.style.background = '#ef4444';
                        bannerIcon.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>';
                    }
                    if (bannerTitle) {
                        bannerTitle.innerText = 'Failed to Send OTP';
                        bannerTitle.style.color = '#b91c1c';
                    }
                    if (bannerDesc) {
                        bannerDesc.innerText = errMsg;
                        bannerDesc.style.color = '#991b1b';
                    }
                }
                if (errDiv) {
                    errDiv.style.color = '#dc2626';
                    errDiv.innerText = errMsg;
                }
                this.showToast(errMsg, 'error');
            }
        } catch (e) {
            const errStr = 'Network error while contacting SMS gateway.';
            if (banner) {
                banner.style.background = '#fef2f2';
                banner.style.border = '1.5px solid #fecaca';
                if (bannerIcon) {
                    bannerIcon.style.background = '#ef4444';
                    bannerIcon.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>';
                }
                if (bannerTitle) {
                    bannerTitle.innerText = 'Network Error';
                    bannerTitle.style.color = '#b91c1c';
                }
                if (bannerDesc) {
                    bannerDesc.innerText = errStr;
                    bannerDesc.style.color = '#991b1b';
                }
            }
            if (errDiv) {
                errDiv.style.color = '#dc2626';
                errDiv.innerText = errStr;
            }
            this.showToast(errStr, 'error');
        }
    },

    startAdminOtpCountdown() {
        if (this._adminOtpCountdownTimer) clearInterval(this._adminOtpCountdownTimer);
        let sec = 30;
        const resendBtn = document.getElementById('admin-otp-resend-btn');
        const countSpan = document.getElementById('admin-otp-countdown');
        if (resendBtn) resendBtn.disabled = true;

        this._adminOtpCountdownTimer = setInterval(() => {
            sec--;
            if (countSpan) countSpan.innerText = sec;
            if (sec <= 0) {
                clearInterval(this._adminOtpCountdownTimer);
                if (resendBtn) {
                    resendBtn.disabled = false;
                    resendBtn.innerHTML = '<i class="fa-solid fa-arrows-rotate"></i> Resend OTP';
                }
            }
        }, 1000);
    },

    async verifyAdminOtpSubmit() {
        const input = document.getElementById('admin-security-otp-val');
        const errDiv = document.getElementById('admin-security-otp-err');
        const btn = document.getElementById('admin-otp-verify-btn');
        if (!input) return;

        const otp = input.value.trim();
        if (otp.length !== 6) {
            if (errDiv) {
                errDiv.style.color = '#dc2626';
                errDiv.innerText = 'Please enter all 6 digits of the OTP.';
            }
            input.focus();
            return;
        }

        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verifying...';
        }

        try {
            const fd = new FormData();
            fd.append('otp', otp);
            fd.append('action_desc', this._adminOtpCurrentAction || 'Action Authorization');

            const res = await fetch('api/api.php?action=verify_admin_otp', { method: 'POST', body: fd });
            const json = await res.json();

            if (json.success) {
                const token = json.data ? (json.data.admin_security_token || json.data.auth_token || '') : '';
                const onAuthorizedCallback = this._adminOtpCallback;
                this.closeAdminOtpModal();
                this.showToast('✓ Admin authorization confirmed.', 'success');
                if (typeof onAuthorizedCallback === 'function') {
                    onAuthorizedCallback(token);
                }
            } else {
                if (errDiv) {
                    errDiv.style.color = '#dc2626';
                    errDiv.innerText = json.message || 'Incorrect OTP. Please check and try again.';
                }
                input.style.border = '2px solid #dc2626';
                input.focus();
                input.select();
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fa-solid fa-check"></i> Authorize & Proceed';
                }
            }
        } catch (e) {
            if (errDiv) {
                errDiv.style.color = '#dc2626';
                errDiv.innerText = 'Verification failed: ' + e.message;
            }
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-solid fa-check"></i> Authorize & Proceed';
            }
        }
    },

    closeAdminOtpModal() {
        if (this._adminOtpCountdownTimer) clearInterval(this._adminOtpCountdownTimer);
        const modal = document.getElementById('admin-security-modal');
        if (modal) modal.remove();
        this._adminOtpCallback = null;
        this._adminOtpCurrentAction = '';
    },

    toggleDropdown(e, element) {
        e.preventDefault();
        const parentLi = element.closest('.has-dropdown');
        if (!parentLi) return;

        const submenu = parentLi.querySelector('.submenu');
        const arrow = parentLi.querySelector('.dropdown-arrow');

        if (submenu.style.display === 'none' || !submenu.style.display) {
            submenu.style.display = 'block';
            parentLi.classList.add('open');
            if (arrow) arrow.textContent = '▼';
        } else {
            submenu.style.display = 'none';
            parentLi.classList.remove('open');
            if (arrow) arrow.textContent = '▶';
        }
    },

    VALID_VIEWS: new Set([
        'reminder_settings', 'reminder_logs',
        'dashboard', 'staff_dashboard', 'pipeline', 'financial_years', 'create_invoice', 'customers',
        'suppliers', 'products', 'sales', 'purchases', 'quotations', 'create_quotation',
        'agreements', 'create_agreement', 'payments', 'accounts', 'accounting_accounts',
        'income', 'accounting_income', 'expenses', 'accounting_expenses', 'heads',
        'accounting_heads', 'transaction_report', 'accounting_transactions',
        'gst_reports', 'gst_tax_report', 'gst_tax_rate_report', 'gstr1_report',
        'gstr3b_report', 'gstr9_report', 'hsn_sale_summary_report', 'gst_advance_report',
        'accounting', 'accounting_partner_report', 'partner_report', 'settings',
        'smtp_setup', 'change_credentials', 'gemini_bot', 'audit_logs',
        'communication', 'communication_logs', 'communication_templates',
        'comm_api_settings', 'comm_whatsapp_templates', 'comm_sms_templates',
        'comm_email_templates', 'comm_triggers'
    ]),

    isValidView(view) {
        return typeof view === 'string' && this.VALID_VIEWS.has(view) &&
            (!this.pipelineOnly || ['staff_dashboard', 'pipeline'].includes(view));
    },

    applyRoleVisibility() {
        document.querySelectorAll('.sidebar-menu > li').forEach(item => {
            const view = item.querySelector(':scope > .menu-link')?.dataset.view;
            item.style.display = this.pipelineOnly
                ? (['staff_dashboard', 'pipeline'].includes(view) ? '' : 'none')
                : (view === 'staff_dashboard' ? 'none' : '');
        });
        document.getElementById('global-session-bar').style.display = this.pipelineOnly ? 'none' : 'flex';
        document.getElementById('gemini-toggle-btn').style.display = this.pipelineOnly ? 'none' : '';
        if (this.pipelineOnly) document.getElementById('gemini-chat-box').style.display = 'none';
        document.querySelector('.sidebar-user-role').textContent = this.pipelineOnly ? 'Staff · Pipeline access' : this.currentUser.role;
    },

    async loadStaffDashboard() {
        const content = document.getElementById('view-container');
        try {
            const response = await fetch('api/api.php?action=crm_dashboard');
            const result = await response.json();
            if (!result.success) throw new Error(result.message);
            if (this.currentView !== 'staff_dashboard') return;
            const { summary, leads } = result.data;
            const cards = [['assigned', 'Assigned leads'], ['customers', 'Assigned customers'], ['qualified', 'Qualified leads'], ['today', 'Follow-ups today'], ['overdue', 'Overdue follow-ups']];
            content.innerHTML = `<div class="card" style="padding:24px">
                <h3>Welcome, ${CRM.esc(this.currentUser.name)}</h3>
                <p>Your assigned leads, converted customers and scheduled follow-ups.</p>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:16px;margin:24px 0">
                    ${cards.map(([key, label]) => `<div style="padding:18px;background:#f1f5f9;border-radius:12px"><strong style="font-size:28px">${Number(summary[key])}</strong><div>${label}</div></div>`).join('')}
                </div>
                <button class="btn btn-primary" onclick="App.navigateTo('pipeline')">Open my Pipeline</button>
                <h3 style="margin-top:24px">My assigned leads & customers</h3>
                <div style="overflow-x:auto"><table class="table" style="width:100%;text-align:left">
                    <thead><tr><th>Name</th><th>Company</th><th>Mobile</th><th>Pipeline</th><th>Stage</th><th>Next follow-up</th><th>Type</th></tr></thead>
                    <tbody>${leads.length ? leads.map(l => `<tr><td>${CRM.esc(l.name)}</td><td>${CRM.esc(l.company_name || '-')}</td><td>${CRM.esc(l.mobile || '-')}</td><td>${CRM.esc(l.pipeline_name)}</td><td>${CRM.esc(l.stage_name)}</td><td>${CRM.esc(l.follow_up || 'Not scheduled')}</td><td>${l.customer_id ? 'Customer' : 'Lead'}</td></tr>`).join('') : '<tr><td colspan="7" style="padding:24px">No customers or leads assigned yet.</td></tr>'}</tbody>
                </table></div></div>`;
        } catch (error) {
            if (this.currentView === 'staff_dashboard') content.innerHTML = `<p role="alert">${CRM.esc(error.message)}</p><button class="btn btn-outline" onclick="App.loadStaffDashboard()">Retry</button>`;
        }
    },

    getInitialView() {
        try {
            const hashView = decodeURIComponent(window.location.hash.replace(/^#/, ''));
            if (this.isValidView(hashView)) return hashView;
            const storedView = sessionStorage.getItem('billing_active_view');
            if (this.isValidView(storedView)) return storedView;
        } catch (_) {}
        return this.pipelineOnly ? 'staff_dashboard' : 'dashboard';
    },

    persistView(view, opts = {}) {
        try {
            sessionStorage.setItem('billing_active_view', view);
            const targetHash = '#' + encodeURIComponent(view);
            if (!opts.skipHistory) {
                if (opts.replaceHistory) {
                    history.replaceState({ view }, '', targetHash);
                } else if (window.location.hash !== targetHash) {
                    history.pushState({ view }, '', targetHash);
                }
            }
        } catch (_) {}
    },

    navigateTo(view, opts = {}) {
        if (!this.isValidView(view)) view = this.pipelineOnly ? 'staff_dashboard' : 'dashboard';
        if (typeof CRM !== 'undefined') CRM.closeDrawer();
        this.currentView = view;
        this.persistView(view, opts);
        document.querySelectorAll('.menu-link').forEach(l => l.classList.remove('active'));
        const activeLink = document.querySelector(`.menu-link[data-view="${view}"]`);
        if (activeLink) {
            activeLink.classList.add('active');
            const parentDropdown = activeLink.closest('.has-dropdown');
            if (parentDropdown) {
                const submenu = parentDropdown.querySelector('.submenu');
                const arrow = parentDropdown.querySelector('.dropdown-arrow');
                if (submenu) submenu.style.display = 'block';
                parentDropdown.classList.add('open');
                if (arrow) arrow.textContent = '▼';
            }
        }

        const titleMap = {
            'dashboard': 'DASHBOARD',
            'accounting_accounts': 'BANK & CASH ACCOUNTS',
            'accounts': 'BANK & CASH ACCOUNTS',
            'accounting_income': 'INCOME MANAGEMENT',
            'income': 'INCOME MANAGEMENT',
            'accounting_expenses': 'BUSINESS EXPENSES',
            'expenses': 'BUSINESS EXPENSES',
            'accounting_heads': 'INCOME & EXPENSE HEADS',
            'heads': 'INCOME & EXPENSE HEADS',
            'accounting_transactions': 'TRANSACTION REPORT & LEDGER',
            'transaction_report': 'TRANSACTION REPORT & LEDGER',
            'accounting': 'PARTNER & EXPENSE REPORT',
            'accounting_partner_report': 'PARTNER & EXPENSE REPORT',
            'partner_report': 'PARTNER & EXPENSE REPORT',
            'financial_years': 'FINANCIAL YEARS & SESSIONS'
        };
        document.getElementById('page-title').textContent = titleMap[view] || view.replace(/_/g, ' ').toUpperCase();

        const content = document.getElementById('view-container');
        content.innerHTML = '<div style="padding: 40px; text-align: center;">⌛ Loading data...</div>';

        if (view !== 'create_quotation') {
            this.editingQuotationId = null;
        }

        switch (view) {
            case 'reminder_settings': Reminders.settings(); break;
            case 'reminder_logs': Reminders.logs(); break;
            case 'staff_dashboard':
                this.loadStaffDashboard();
                break;
            case 'pipeline':
                CRM.load();
                break;
            case 'financial_years':
                this.loadFinancialYearsView();
                break;
            case 'dashboard':
                this.loadDashboard();
                break;
            case 'create_invoice':
                this.loadCreateInvoiceView();
                break;
            case 'customers':
                this.loadCustomers();
                break;
            case 'suppliers':
                this.loadSuppliers();
                break;
            case 'products':
                this.loadProducts();
                break;
            case 'sales':
                this.loadSalesInvoices();
                break;
            case 'purchases':
                this.loadPurchases();
                break;
            case 'quotations':
                this.loadQuotations();
                break;
            case 'create_quotation':
                this.loadCreateQuotationView(this.editingQuotationId);
                break;
            case 'agreements':
                this.loadAgreements();
                break;
            case 'create_agreement':
                this.loadCreateAgreementView();
                break;
            case 'payments':
                this.loadPayments();
                break;
            case 'accounts':
            case 'accounting_accounts':
                this.loadAccountingAccounts();
                break;
            case 'income':
            case 'accounting_income':
                this.loadAccountingIncome();
                break;
            case 'expenses':
            case 'accounting_expenses':
                this.loadAccountingExpenses();
                break;
            case 'heads':
            case 'accounting_heads':
                this.loadAccountingHeads();
                break;
            case 'transaction_report':
            case 'accounting_transactions':
                this.loadAccountingTransactions();
                break;
            case 'gst_reports':
                this.loadGstReports();
                break;
            case 'gst_tax_report':
                this.loadGstTaxReportView();
                break;
            case 'gst_tax_rate_report':
                this.loadGstTaxRateReportView();
                break;
            case 'gstr1_report':
                this.loadGstr1ReportView();
                break;
            case 'gstr3b_report':
                this.loadGstr3bReportView();
                break;
            case 'gstr9_report':
                this.loadGstr9ReportView();
                break;
            case 'hsn_sale_summary_report':
                this.loadHsnSaleSummaryReportView();
                break;
            case 'gst_advance_report':
                this.loadGstAdvanceReportView();
                break;
            case 'accounting':
            case 'accounting_partner_report':
            case 'partner_report':
                this.loadAccountingPartnerReport();
                break;
            case 'settings':
                this.loadSettingsView();
                break;
            case 'smtp_setup':
                this.loadSmtpSetupView();
                break;
            case 'change_credentials':
                this.loadChangeCredentialsView();
                break;
            case 'gemini_bot':
                this.loadGeminiBotView();
                break;
            case 'audit_logs':
                this.loadAuditLogs();
                break;
            case 'communication':
                this.loadCommunicationView('compose');
                break;
            case 'communication_logs':
                this.loadCommunicationView('logs');
                break;
            case 'communication_templates':
                this.loadCommTemplatesByChannel('sms');
                break;
            case 'comm_api_settings':
                this.loadCommApiSettingsView();
                break;
            case 'comm_whatsapp_templates':
                this.loadCommTemplatesByChannel('whatsapp');
                break;
            case 'comm_sms_templates':
                this.loadCommTemplatesByChannel('sms');
                break;
            case 'comm_email_templates':
                this.loadCommTemplatesByChannel('email');
                break;
            case 'comm_triggers':
                this.loadCommTriggersView();
                break;
            default:
                content.innerHTML = '<h3>Module under construction</h3>';
        }
    },

    // -------------------------------------------------------------------
    // FINANCIAL YEARS & SESSIONS MANAGEMENT
    // -------------------------------------------------------------------

    async initFinancialYearSelector() {
        try {
            const res = await fetch('api/api.php?action=get_financial_years');
            const json = await res.json();
            if (json.success && json.data) {
                this.financialYearsList = json.data.financial_years || [];
                this.currentFinancialYearId = json.data.current_financial_year_id;
                this.currentFinancialYear = json.data.current_financial_year;

                const selector = document.getElementById('global-session-selector');
                if (selector) {
                    selector.innerHTML = this.financialYearsList.map(fy => `
                        <option value="${fy.id}" ${fy.id == this.currentFinancialYearId ? 'selected' : ''}>
                            FY ${fy.name} ${fy.is_closed == 1 ? '(Closed)' : ''}
                        </option>
                    `).join('');
                    selector.value = this.currentFinancialYearId;
                }

                const badge = document.getElementById('sidebar-fy-badge');
                if (badge && this.currentFinancialYear) {
                    badge.textContent = `FY ${this.currentFinancialYear.name}`;
                }
            }
        } catch (e) {
            console.error('Failed to init financial year selector:', e);
        }
    },

    async switchFinancialYear(fyId) {
        if (!fyId) return;
        try {
            const fd = new FormData();
            fd.append('financial_year_id', fyId);
            fd.append('csrf_token', this.csrfToken);
            const res = await fetch('api/api.php?action=switch_financial_year', {
                method: 'POST',
                body: fd
            });
            const json = await res.json();
            if (json.success) {
                this.currentFinancialYearId = parseInt(fyId);
                this.currentFinancialYear = json.data ? json.data.current_financial_year : null;

                const badge = document.getElementById('sidebar-fy-badge');
                if (badge && this.currentFinancialYear) {
                    badge.textContent = `FY ${this.currentFinancialYear.name}`;
                }

                const selector = document.getElementById('global-session-selector');
                if (selector && selector.value != fyId) {
                    selector.value = fyId;
                }

                this.showToast(`Active Session switched to FY ${this.currentFinancialYear ? this.currentFinancialYear.name : fyId}`, 'success');

                if (this.currentView === 'dashboard') {
                    this.loadDashboard();
                } else if (this.currentView === 'financial_years') {
                    this.loadFinancialYearsView();
                } else {
                    this.navigateTo(this.currentView);
                }
            } else {
                this.showToast(json.message || 'Failed to switch financial year', 'error');
            }
        } catch (e) {
            console.error('Error switching financial year:', e);
            this.showToast('Error switching financial year', 'error');
        }
    },

    setDashboardPeriod(period) {
        this.dashboardPeriod = period;
        if (period !== 'custom') {
            this.dashboardFromDate = '';
            this.dashboardToDate = '';
        }
        this.loadDashboard();
    },

    applyDashboardCustomFilter() {
        const from = document.getElementById('dash-filter-from')?.value;
        const to = document.getElementById('dash-filter-to')?.value;
        if (!from || !to) {
            this.showToast('Please select both From and To dates.', 'warning');
            return;
        }
        if (from > to) {
            this.showToast('From date cannot be after To date.', 'warning');
            return;
        }
        this.dashboardPeriod = 'custom';
        this.dashboardFromDate = from;
        this.dashboardToDate = to;
        this.loadDashboard();
    },

    onDashboardFySelect(fyId) {
        this.dashboardSelectedFyId = fyId;
        this.dashboardPeriod = fyId ? 'yearly' : 'all';
        this.loadDashboard();
    },

    resetDashboardFilter() {
        this.dashboardPeriod = 'this_month';
        this.dashboardSelectedFyId = '';
        this.dashboardFromDate = '';
        this.dashboardToDate = '';
        this.loadDashboard();
    },

    async loadFinancialYearsView() {
        const container = document.getElementById('view-container');
        container.innerHTML = '<div style="padding: 40px; text-align: center;">⌛ Loading Financial Years & Sessions...</div>';

        try {
            const res = await fetch('api/api.php?action=get_financial_years');
            const json = await res.json();
            if (!json.success) {
                container.innerHTML = `<div class="alert alert-danger">${json.message || 'Failed to load financial years'}</div>`;
                return;
            }

            this.financialYearsList = json.data.financial_years || [];
            this.currentFinancialYearId = json.data.current_financial_year_id;
            this.currentFinancialYear = json.data.current_financial_year;

            const selector = document.getElementById('global-session-selector');
            if (selector) {
                selector.innerHTML = this.financialYearsList.map(fy => `
                    <option value="${fy.id}" ${fy.id == this.currentFinancialYearId ? 'selected' : ''}>
                        FY ${fy.name} ${fy.is_closed == 1 ? '(Closed)' : ''}
                    </option>
                `).join('');
                selector.value = this.currentFinancialYearId;
            }

            const activeFy = this.currentFinancialYear || this.financialYearsList.find(f => f.id == this.currentFinancialYearId);

            const html = `
                <!-- Top Hero Card: Current Active Session Information -->
                <div class="card" style="margin-bottom: 24px; padding: 22px 24px; border-radius: 14px; background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); color: white; box-shadow: 0 8px 24px rgba(37,99,235,0.2);">
                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px;">
                        <div style="display: flex; align-items: center; gap: 16px;">
                            <div style="width: 56px; height: 56px; border-radius: 14px; background: rgba(255,255,255,0.18); display: flex; align-items: center; justify-content: center; font-size: 1.7rem; flex-shrink: 0; backdrop-filter: blur(8px);">
                                <i class="fa-solid fa-graduation-cap"></i>
                            </div>
                            <div>
                                <div style="font-size: 0.8rem; text-transform: uppercase; font-weight: 700; letter-spacing: 0.7px; opacity: 0.85;">Current Active Session / Financial Year</div>
                                <h2 style="margin: 3px 0 6px 0; font-size: 1.6rem; font-weight: 800;">
                                    FY ${activeFy ? activeFy.name : 'N/A'}
                                    <span style="font-size: 0.8rem; background: #10b981; color: white; padding: 3px 10px; border-radius: 20px; vertical-align: middle; margin-left: 10px; font-weight: 700;">
                                        <i class="fa-solid fa-circle-check"></i> LIVE FOR DATA ENTRY
                                    </span>
                                </h2>
                                <div style="font-size: 0.85rem; opacity: 0.9;">
                                    <i class="fa-regular fa-calendar-days"></i> Period: <strong>${activeFy ? activeFy.start_date : ''}</strong> to <strong>${activeFy ? activeFy.end_date : ''}</strong>
                                    &nbsp;•&nbsp; All new invoices, bills, incomes, and expenses will be recorded under this session.
                                </div>
                            </div>
                        </div>
                        <div>
                            <button onclick="App.openFinancialYearModal()" class="btn btn-light" style="padding: 10px 18px; font-weight: 700; font-size: 0.88rem; background: white; color: #1e3a8a; border: none; border-radius: 10px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); display: inline-flex; align-items: center; gap: 8px;">
                                <i class="fa-solid fa-circle-plus" style="color: #2563eb;"></i> + Create New Session / FY
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Financial Years / Sessions List Table -->
                <div class="card-table">
                    <div class="table-header" style="padding: 16px 20px;">
                        <div>
                            <h3 style="margin: 0; font-size: 1.15rem; font-weight: 800; color: #0f172a;">All Financial Years & Sessions</h3>
                            <span style="font-size: 0.8rem; color: #64748b;">Switch between academic/financial sessions to view past records or create new sessions</span>
                        </div>
                    </div>
                    <table class="custom-table">
                        <thead>
                            <tr>
                                <th>Session Name</th>
                                <th>Start Date</th>
                                <th>End Date</th>
                                <th>Status</th>
                                <th>Active Session</th>
                                <th style="text-align: right;">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${this.financialYearsList.map(fy => {
                                const isActive = fy.id == this.currentFinancialYearId;
                                const isClosed = fy.is_closed == 1;
                                return `
                                    <tr style="${isActive ? 'background: #f0fdf4;' : ''}">
                                        <td>
                                            <div style="display: flex; align-items: center; gap: 8px;">
                                                <i class="fa-solid fa-calendar ${isActive ? 'text-success' : 'text-muted'}"></i>
                                                <strong style="font-size: 0.95rem; color: #0f172a;">FY ${fy.name}</strong>
                                            </div>
                                        </td>
                                        <td><span style="font-weight: 600; color: #334155;">${fy.start_date}</span></td>
                                        <td><span style="font-weight: 600; color: #334155;">${fy.end_date}</span></td>
                                        <td>
                                            ${isClosed 
                                                ? '<span class="badge" style="background: #f1f5f9; color: #64748b; border: 1px solid #cbd5e1;"><i class="fa-solid fa-lock"></i> Closed</span>'
                                                : '<span class="badge" style="background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe;"><i class="fa-solid fa-lock-open"></i> Open</span>'
                                            }
                                        </td>
                                        <td>
                                            ${isActive 
                                                ? '<span class="badge" style="background: #10b981; color: white; font-weight: 800; padding: 4px 10px; border-radius: 6px;"><i class="fa-solid fa-circle-check"></i> Current Active Session</span>'
                                                : `<button onclick="App.switchFinancialYear(${fy.id})" class="btn btn-outline" style="padding: 4px 10px; font-size: 0.78rem; border-color: #2563eb; color: #2563eb; font-weight: 700; border-radius: 6px;">
                                                    <i class="fa-solid fa-arrow-right-arrow-left"></i> Set as Active
                                                   </button>`
                                            }
                                        </td>
                                        <td style="text-align: right;">
                                            <button onclick='App.openFinancialYearModal(${JSON.stringify(fy).replace(/'/g, "&#39;")})' class="btn btn-outline" style="padding: 5px 12px; font-size: 0.78rem; border-color: #cbd5e1; color: #334155; border-radius: 6px;" title="Edit Session details">
                                                <i class="fa-solid fa-pen-to-square"></i> Edit
                                            </button>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `;
            container.innerHTML = html;
        } catch (e) {
            console.error('Error loading financial years:', e);
            container.innerHTML = `<div class="alert alert-danger">Error: ${e.message}</div>`;
        }
    },

    openFinancialYearModal(fy = null) {
        const isEdit = fy !== null && fy.id;
        const modalContainer = document.getElementById('app-modal-container');
        if (!modalContainer) return;

        modalContainer.innerHTML = `
            <div class="custom-modal-backdrop" onclick="if(event.target === this) App.closeFinancialYearModal()" style="position: fixed; inset: 0; background: rgba(15,23,42,0.6); display: flex; align-items: center; justify-content: center; z-index: 10000; padding: 16px;">
                <div class="custom-modal" style="background: white; width: 100%; max-width: 480px; border-radius: 16px; box-shadow: 0 20px 45px rgba(0,0,0,0.2); overflow: hidden; border: 1px solid #e2e8f0; animation: modalPop 0.2s ease;">
                    <div style="background: #f8fafc; padding: 18px 22px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center;">
                        <h4 style="margin: 0; font-size: 1.1rem; font-weight: 800; color: #0f172a; display: flex; align-items: center; gap: 8px;">
                            <i class="fa-solid fa-calendar-check" style="color: #2563eb;"></i>
                            ${isEdit ? 'Edit Financial Year / Session' : 'Add New Financial Year / Session'}
                        </h4>
                        <button type="button" onclick="App.closeFinancialYearModal()" style="background: none; border: none; font-size: 1.3rem; color: #64748b; cursor: pointer;">&times;</button>
                    </div>

                    <form onsubmit="event.preventDefault(); App.submitFinancialYearForm(this, ${isEdit ? fy.id : 0});" style="padding: 22px;">
                        <div style="margin-bottom: 16px;">
                            <label class="form-label" style="font-weight: 700; font-size: 0.85rem; color: #334155; margin-bottom: 6px; display: block;">Session / FY Name *</label>
                            <input type="text" name="name" class="form-control" value="${isEdit ? fy.name : ''}" placeholder="e.g. 2027-2028 or 2028-2029" required style="font-weight: 600;">
                            <small style="color: #64748b; font-size: 0.74rem;">Standard Indian financial format: YYYY-YYYY (e.g. 2027-2028)</small>
                        </div>

                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 16px;">
                            <div>
                                <label class="form-label" style="font-weight: 700; font-size: 0.85rem; color: #334155; margin-bottom: 6px; display: block;">Start Date *</label>
                                <input type="date" name="start_date" class="form-control" value="${isEdit ? fy.start_date : '2027-04-01'}" required style="font-weight: 600;">
                            </div>
                            <div>
                                <label class="form-label" style="font-weight: 700; font-size: 0.85rem; color: #334155; margin-bottom: 6px; display: block;">End Date *</label>
                                <input type="date" name="end_date" class="form-control" value="${isEdit ? fy.end_date : '2028-03-31'}" required style="font-weight: 600;">
                            </div>
                        </div>

                        <div style="margin-bottom: 22px; padding: 12px; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0;">
                            <label style="display: flex; align-items: center; gap: 8px; cursor: pointer; font-size: 0.88rem; font-weight: 600; color: #334155; margin: 0;">
                                <input type="checkbox" name="is_closed" value="1" ${isEdit && fy.is_closed == 1 ? 'checked' : ''} style="transform: scale(1.2);">
                                <span>Mark Session as Closed / Archived</span>
                            </label>
                            <small style="display: block; color: #64748b; font-size: 0.74rem; margin-top: 4px; margin-left: 24px;">Closed sessions cannot be used for new transactions without reopening.</small>
                        </div>

                        <div style="display: flex; justify-content: flex-end; gap: 10px;">
                            <button type="button" onclick="App.closeFinancialYearModal()" class="btn btn-outline" style="padding: 8px 16px;">Cancel</button>
                            <button type="submit" class="btn btn-primary" style="padding: 8px 20px; font-weight: 700; background: #2563eb; border-color: #2563eb;">
                                <i class="fa-solid fa-floppy-disk"></i> ${isEdit ? 'Update Session' : 'Save Session'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        `;
    },

    closeFinancialYearModal() {
        const modalContainer = document.getElementById('app-modal-container');
        if (modalContainer) modalContainer.innerHTML = '';
    },

    async submitFinancialYearForm(form, id = 0) {
        const formData = new FormData(form);
        const name = formData.get('name');
        const startDate = formData.get('start_date');
        const endDate = formData.get('end_date');
        const isClosed = formData.get('is_closed') ? 1 : 0;

        if (!name || !startDate || !endDate) {
            this.showToast('Please fill all required fields.', 'error');
            return;
        }

        const actionText = id > 0 ? `Update Financial Session ${name}` : `Create New Financial Session ${name}`;

        this.requireAdminOtp(actionText, async (token) => {
            try {
                const fd = new FormData();
                fd.append('id', id);
                fd.append('name', name);
                fd.append('start_date', startDate);
                fd.append('end_date', endDate);
                fd.append('is_closed', isClosed);
                fd.append('csrf_token', this.csrfToken);
                fd.append('admin_security_token', token);
                fd.append('admin_action_token', token);

                const res = await fetch('api/api.php?action=save_financial_year', {
                    method: 'POST',
                    body: fd
                });
                const json = await res.json();
                if (json.success) {
                    this.showToast(json.message || 'Financial Year saved successfully!', 'success');
                    this.closeFinancialYearModal();
                    await this.initFinancialYearSelector();
                    this.loadFinancialYearsView();
                } else {
                    this.showToast(json.message || 'Failed to save Financial Year', 'error');
                }
            } catch (err) {
                console.error('Error saving financial year:', err);
                this.showToast('Error: ' + err.message, 'error');
            }
        });
    },

    // -------------------------------------------------------------------
    // VIEW LOADERS & RENDERERS
    // -------------------------------------------------------------------

    async loadDashboard() {
        const params = new URLSearchParams();
        if (this.dashboardPeriod) {
            params.append('period', this.dashboardPeriod);
        }
        if (this.dashboardPeriod === 'custom') {
            if (this.dashboardFromDate) params.append('from_date', this.dashboardFromDate);
            if (this.dashboardToDate) params.append('to_date', this.dashboardToDate);
        }
        if (this.dashboardSelectedFyId) {
            params.append('financial_year_id', this.dashboardSelectedFyId);
        }
        const qs = params.toString() ? '&' + params.toString() : '';
        const res = await fetch('api/api.php?action=dashboard_summary' + qs);
        const json = await res.json();
        if (!json.success) return;

        const d = json.data;
        this.recentInvoicesList = d.recent_invoices || [];

        const salesInvTotal = parseFloat(d.sales_invoice_total || d.total_sales || 0);
        const salesInvPaid = parseFloat(d.sales_invoice_paid || 0);
        const salesInvDue = parseFloat(d.sales_invoice_due || d.total_receivables || 0);
        const salesInvCount = parseInt(d.sales_invoice_count || 0);

        const accIncome = parseFloat(d.accounts_income || 0);
        const accIncomeCount = parseInt(d.accounts_income_count || 0);

        const expensesTotal = parseFloat(d.total_expenses || 0);
        const expensesCount = parseInt(d.expenses_count || 0);

        const accBalance = parseFloat(d.total_account_balance || 0);
        const netProfit = parseFloat(d.net_profit || 0);
        const purchasesTotal = parseFloat(d.total_purchases || 0);
        const payablesDue = parseFloat(d.total_payables || 0);
        const gstPayable = parseFloat(d.gst_payable || 0);
        const gstInput = parseFloat(d.gst_input || 0);

        let filterLabel = 'All Time Records';
        if (d.filters) {
            if (d.filters.period === 'this_month') {
                filterLabel = `This Month (${d.filters.from_date} to ${d.filters.to_date})`;
            } else if (d.filters.period === 'last_month') {
                filterLabel = `Last Month (${d.filters.from_date} to ${d.filters.to_date})`;
            } else if (d.filters.period === 'current_year' || d.filters.period === 'current_session') {
                filterLabel = `Current FY ${d.filters.financial_year_name || ''} (${d.filters.from_date} to ${d.filters.to_date})`;
            } else if (d.filters.period === 'last_year') {
                filterLabel = `Previous FY ${d.filters.financial_year_name || ''} (${d.filters.from_date} to ${d.filters.to_date})`;
            } else if (d.filters.period === 'custom') {
                filterLabel = `Custom: ${d.filters.from_date} to ${d.filters.to_date}`;
            } else if (this.dashboardSelectedFyId) {
                filterLabel = `Session: FY ${d.filters.financial_year_name || this.dashboardSelectedFyId}`;
            }
        }

        const html = `
            <!-- TOP FILTER BAR: Monthly, Yearly, Current FY, Last FY, Custom Date Range, Session Switcher -->
            <div class="card" style="margin-bottom: 20px; padding: 16px 20px; border-radius: 14px; background: #ffffff; border: 1.5px solid #e2e8f0; box-shadow: 0 4px 20px rgba(0,0,0,0.03);">
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 12px;">
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <div style="width: 36px; height: 36px; border-radius: 10px; background: #eff6ff; color: #2563eb; display: flex; align-items: center; justify-content: center; font-size: 1.1rem; flex-shrink: 0; box-shadow: 0 2px 8px rgba(37,99,235,0.12);">
                            <i class="fa-solid fa-filter"></i>
                        </div>
                        <div>
                            <h4 style="margin: 0; font-size: 1.02rem; font-weight: 800; color: #0f172a; display: flex; align-items: center; gap: 8px;">
                                Dashboard Filter & Period
                                <span class="badge" style="background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; font-size: 0.72rem; padding: 2px 8px; border-radius: 6px; font-weight: 700;">
                                    ${filterLabel}
                                </span>
                            </h4>
                            <span style="font-size: 0.76rem; color: #64748b;">Filter all sales, accounts income, expenses, and net profit by session or date range</span>
                        </div>
                    </div>

                    <!-- Target Session / FY Dropdown -->
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span style="font-size: 0.78rem; font-weight: 700; color: #475569; display: flex; align-items: center; gap: 5px;">
                            <i class="fa-solid fa-graduation-cap" style="color: #2563eb;"></i> Session / FY:
                        </span>
                        <select id="dash-fy-selector" onchange="App.onDashboardFySelect(this.value)" style="padding: 5px 10px; border-radius: 8px; border: 1.5px solid #cbd5e1; background: #f8fafc; font-weight: 700; font-size: 0.82rem; color: #1e293b; outline: none; cursor: pointer;">
                            <option value="" ${!this.dashboardSelectedFyId ? 'selected' : ''}>Active Default (${d.current_financial_year ? 'FY ' + d.current_financial_year.name : 'All'})</option>
                            ${(d.financial_years || this.financialYearsList || []).map(fy => `
                                <option value="${fy.id}" ${this.dashboardSelectedFyId == fy.id ? 'selected' : ''}>
                                    FY ${fy.name} (${fy.start_date.substring(0,4)} - ${fy.end_date.substring(0,4)}) ${fy.id == d.current_financial_year_id ? '★ Active' : ''}
                                </option>
                            `).join('')}
                        </select>
                    </div>
                </div>

                <!-- Filter Preset Buttons & Custom Range Inputs -->
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding-top: 10px; border-top: 1px solid #f1f5f9;">
                    <!-- Preset Quick Filter Buttons -->
                    <div style="display: flex; gap: 6px; flex-wrap: wrap; align-items: center;">
                        <button onclick="App.setDashboardPeriod('all')" class="btn ${this.dashboardPeriod === 'all' && !this.dashboardSelectedFyId ? 'btn-primary' : 'btn-outline'}" style="font-size: 0.78rem; padding: 5px 12px; border-radius: 20px; font-weight: 700;">
                            <i class="fa-solid fa-infinity"></i> All Time
                        </button>
                        <button onclick="App.setDashboardPeriod('this_month')" class="btn ${this.dashboardPeriod === 'this_month' ? 'btn-primary' : 'btn-outline'}" style="font-size: 0.78rem; padding: 5px 12px; border-radius: 20px; font-weight: 700;">
                            <i class="fa-regular fa-calendar"></i> This Month
                        </button>
                        <button onclick="App.setDashboardPeriod('last_month')" class="btn ${this.dashboardPeriod === 'last_month' ? 'btn-primary' : 'btn-outline'}" style="font-size: 0.78rem; padding: 5px 12px; border-radius: 20px; font-weight: 700;">
                            <i class="fa-regular fa-calendar-minus"></i> Last Month
                        </button>
                        <button onclick="App.setDashboardPeriod('current_year')" class="btn ${this.dashboardPeriod === 'current_year' ? 'btn-primary' : 'btn-outline'}" style="font-size: 0.78rem; padding: 5px 12px; border-radius: 20px; font-weight: 700;">
                            <i class="fa-solid fa-calendar-check"></i> Current FY (${d.current_financial_year ? d.current_financial_year.name : 'Active'})
                        </button>
                        <button onclick="App.setDashboardPeriod('last_year')" class="btn ${this.dashboardPeriod === 'last_year' ? 'btn-primary' : 'btn-outline'}" style="font-size: 0.78rem; padding: 5px 12px; border-radius: 20px; font-weight: 700;">
                            <i class="fa-solid fa-clock-rotate-left"></i> Last FY
                        </button>
                    </div>

                    <!-- Custom Date Range -->
                    <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                        <div style="display: flex; align-items: center; gap: 5px;">
                            <span style="font-size: 0.76rem; font-weight: 700; color: #64748b;">From:</span>
                            <input type="date" id="dash-filter-from" class="form-control" value="${this.dashboardFromDate || ''}" style="padding: 3px 8px; font-size: 0.76rem; width: 130px; border-radius: 8px; border: 1.5px solid #cbd5e1;">
                        </div>
                        <div style="display: flex; align-items: center; gap: 5px;">
                            <span style="font-size: 0.76rem; font-weight: 700; color: #64748b;">To:</span>
                            <input type="date" id="dash-filter-to" class="form-control" value="${this.dashboardToDate || ''}" style="padding: 3px 8px; font-size: 0.76rem; width: 130px; border-radius: 8px; border: 1.5px solid #cbd5e1;">
                        </div>
                        <button onclick="App.applyDashboardCustomFilter()" class="btn ${this.dashboardPeriod === 'custom' ? 'btn-primary' : 'btn-outline'}" style="font-size: 0.78rem; padding: 4px 12px; border-radius: 8px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px;">
                            <i class="fa-solid fa-magnifying-glass"></i> Apply
                        </button>
                        ${(this.dashboardPeriod !== 'this_month' || this.dashboardSelectedFyId || this.dashboardFromDate) ? `
                            <button onclick="App.resetDashboardFilter()" class="btn btn-outline" style="font-size: 0.76rem; padding: 4px 10px; border-radius: 8px; color: #ef4444; border-color: #fca5a5;" title="Reset filter to this month">
                                <i class="fa-solid fa-rotate-left"></i> Reset
                            </button>
                        ` : ''}
                    </div>
                </div>
            </div>

            <!-- Quick Actions Header -->
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; flex-wrap: wrap; gap: 12px;">
                <div>
                    <h3 style="margin: 0; font-size: 1.25rem; font-weight: 800; color: #0f172a;">Financial Summary</h3>
                    <span style="font-size: 0.8rem; color: #64748b;">Live overview of Sales Invoices, Accounts Incomes, and Expenses</span>
                </div>
                <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                    <button class="btn btn-primary" onclick="App.navigateTo('create_invoice')" style="font-size: 0.82rem; padding: 7px 12px; background: #2563eb; display: inline-flex; align-items: center; gap: 6px;">
                        <i class="fa-solid fa-file-circle-plus"></i> + Create Invoice
                    </button>
                    <button class="btn btn-success" onclick="App.openIncomeModal()" style="font-size: 0.82rem; padding: 7px 12px; background: #059669; border-color: #059669; display: inline-flex; align-items: center; gap: 6px;">
                        <i class="fa-solid fa-hand-holding-dollar"></i> + Add Income
                    </button>
                    <button class="btn btn-danger" onclick="App.openExpenseModal()" style="font-size: 0.82rem; padding: 7px 12px; background: #dc2626; border-color: #dc2626; color: white; display: inline-flex; align-items: center; gap: 6px;">
                        <i class="fa-solid fa-receipt"></i> + Add Expense
                    </button>
                </div>
            </div>

            <!-- 3 CORE PILLARS: Sales Invoice Total, Accounts Income, Expenses (ALAG-ALAG) -->
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 18px; margin-bottom: 22px;">
                
                <!-- 1. SALES INVOICE TOTAL -->
                <div class="stat-card" style="background: #ffffff; border-left: 5px solid #2563eb; border-radius: 12px; padding: 20px; box-shadow: 0 4px 15px rgba(37,99,235,0.07); position: relative;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                        <div>
                            <div class="stat-title" style="color: #2563eb; display: flex; align-items: center; gap: 6px; font-size: 0.82rem; font-weight: 700; letter-spacing: 0.5px;">
                                <i class="fa-solid fa-file-invoice-dollar" style="font-size: 1.05rem;"></i> SALES INVOICES TOTAL
                            </div>
                            <div class="stat-value blue" style="margin-top: 8px; font-size: 1.85rem; font-weight: 800; color: #1e40af;">
                                ₹ ${salesInvTotal.toLocaleString('en-IN', {minimumFractionDigits: 2})}
                            </div>
                        </div>
                        <span class="badge" style="background: #dbeafe; color: #1e40af; font-size: 0.74rem; padding: 4px 9px; font-weight: 700; border-radius: 9999px;">
                            ${salesInvCount} Invoices
                        </span>
                    </div>

                    <!-- Breakdown: Received vs Outstanding Due -->
                    <div style="margin-top: 14px; padding-top: 12px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 0.78rem;">
                        <span style="color: #15803d; font-weight: 600;">
                            <i class="fa-solid fa-circle-check"></i> Paid: ₹ ${salesInvPaid.toLocaleString('en-IN', {minimumFractionDigits: 2})}
                        </span>
                        <span style="color: #b91c1c; font-weight: 600;">
                            <i class="fa-solid fa-clock"></i> Due: ₹ ${salesInvDue.toLocaleString('en-IN', {minimumFractionDigits: 2})}
                        </span>
                    </div>

                    <div style="margin-top: 14px; display: flex; justify-content: space-between; align-items: center;">
                        <button onclick="App.navigateTo('sales')" class="btn btn-outline" style="padding: 5px 12px; font-size: 0.76rem; border-color: #bfdbfe; color: #2563eb; background: #eff6ff; font-weight: 600;">
                            View Sales Invoices &rarr;
                        </button>
                        <button onclick="App.navigateTo('create_invoice')" class="btn btn-primary" style="padding: 5px 12px; font-size: 0.76rem; background: #2563eb; font-weight: 600;">
                            + New Invoice
                        </button>
                    </div>
                </div>

                <!-- 2. ACCOUNTS INCOME -->
                <div class="stat-card" style="background: #ffffff; border-left: 5px solid #10b981; border-radius: 12px; padding: 20px; box-shadow: 0 4px 15px rgba(16,185,129,0.07); position: relative;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                        <div>
                            <div class="stat-title" style="color: #059669; display: flex; align-items: center; gap: 6px; font-size: 0.82rem; font-weight: 700; letter-spacing: 0.5px;">
                                <i class="fa-solid fa-hand-holding-dollar" style="font-size: 1.05rem;"></i> ACCOUNTS INCOME
                            </div>
                            <div class="stat-value green" style="margin-top: 8px; font-size: 1.85rem; font-weight: 800; color: #047857;">
                                ₹ ${accIncome.toLocaleString('en-IN', {minimumFractionDigits: 2})}
                            </div>
                        </div>
                        <span class="badge" style="background: #d1fae5; color: #065f46; font-size: 0.74rem; padding: 4px 9px; font-weight: 700; border-radius: 9999px;">
                            ${accIncomeCount} Incomes
                        </span>
                    </div>

                    <!-- Breakdown description -->
                    <div style="margin-top: 14px; padding-top: 12px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 0.78rem; color: #475569;">
                        <span><i class="fa-solid fa-arrow-trend-up" style="color: #10b981;"></i> Direct Accounting Entries</span>
                        <span style="font-weight: 600; color: #059669;">Other / Direct Income</span>
                    </div>

                    <div style="margin-top: 14px; display: flex; justify-content: space-between; align-items: center;">
                        <button onclick="App.navigateTo('accounting_income')" class="btn btn-outline" style="padding: 5px 12px; font-size: 0.76rem; border-color: #a7f3d0; color: #059669; background: #ecfdf5; font-weight: 600;">
                            View Accounts Income &rarr;
                        </button>
                        <button onclick="App.openIncomeModal()" class="btn btn-success" style="padding: 5px 12px; font-size: 0.76rem; background: #10b981; border-color: #10b981; font-weight: 600;">
                            + Add Income
                        </button>
                    </div>
                </div>

                <!-- 3. TOTAL EXPENSES -->
                <div class="stat-card" style="background: #ffffff; border-left: 5px solid #ef4444; border-radius: 12px; padding: 20px; box-shadow: 0 4px 15px rgba(239,68,68,0.07); position: relative;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                        <div>
                            <div class="stat-title" style="color: #dc2626; display: flex; align-items: center; gap: 6px; font-size: 0.82rem; font-weight: 700; letter-spacing: 0.5px;">
                                <i class="fa-solid fa-money-bill-transfer" style="font-size: 1.05rem;"></i> TOTAL EXPENSES
                            </div>
                            <div class="stat-value red" style="margin-top: 8px; font-size: 1.85rem; font-weight: 800; color: #b91c1c;">
                                ₹ ${expensesTotal.toLocaleString('en-IN', {minimumFractionDigits: 2})}
                            </div>
                        </div>
                        <span class="badge" style="background: #fee2e2; color: #991b1b; font-size: 0.74rem; padding: 4px 9px; font-weight: 700; border-radius: 9999px;">
                            ${expensesCount} Vouchers
                        </span>
                    </div>

                    <!-- Breakdown description -->
                    <div style="margin-top: 14px; padding-top: 12px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 0.78rem; color: #475569;">
                        <span><i class="fa-solid fa-arrow-trend-down" style="color: #ef4444;"></i> Business & Operating Costs</span>
                        <span style="font-weight: 600; color: #dc2626;">Recorded Expenses</span>
                    </div>

                    <div style="margin-top: 14px; display: flex; justify-content: space-between; align-items: center;">
                        <button onclick="App.navigateTo('accounting_expenses')" class="btn btn-outline" style="padding: 5px 12px; font-size: 0.76rem; border-color: #fca5a5; color: #dc2626; background: #fff5f5; font-weight: 600;">
                            View Expenses &rarr;
                        </button>
                        <button onclick="App.openExpenseModal()" class="btn btn-outline" style="padding: 5px 12px; font-size: 0.76rem; background: #ef4444; color: #fff; border-color: #ef4444; font-weight: 600;">
                            + Add Expense
                        </button>
                    </div>
                </div>

            </div>

            <!-- SECONDARY FINANCIAL KPI GRID (Balances & Margins) -->
            <div class="stats-grid" style="margin-bottom: 24px;">
                <div class="stat-card" style="border-top: 3px solid #8b5cf6;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <div class="stat-title"><i class="fa-solid fa-building-columns" style="color: #8b5cf6;"></i> Bank & Cash Balance</div>
                        <button onclick="App.navigateTo('accounting_accounts')" style="background: none; border: none; color: #8b5cf6; font-size: 0.75rem; font-weight: 700; cursor: pointer;">Manage &rarr;</button>
                    </div>
                    <div class="stat-value" style="color: #6d28d9; margin-top: 8px;">
                        ₹ ${accBalance.toLocaleString('en-IN', {minimumFractionDigits: 2})}
                    </div>
                    <div style="font-size: 0.74rem; color: #64748b; margin-top: 6px;">Total Liquid Funds across accounts</div>
                </div>

                <div class="stat-card" style="border-top: 3px solid #10b981;">
                    <div class="stat-title"><i class="fa-solid fa-chart-line" style="color: #10b981;"></i> Net Profit</div>
                    <div class="stat-value ${netProfit >= 0 ? 'green' : 'red'}" style="margin-top: 8px;">
                        ₹ ${netProfit.toLocaleString('en-IN', {minimumFractionDigits: 2})}
                    </div>
                    <div style="font-size: 0.74rem; color: #64748b; margin-top: 6px;">(Sales + Incomes) - (Purchases + Expenses)</div>
                </div>

                <div class="stat-card" style="border-top: 3px solid #f59e0b;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <div class="stat-title"><i class="fa-solid fa-cart-shopping" style="color: #f59e0b;"></i> Vendor Purchases</div>
                        <button onclick="App.navigateTo('purchases')" style="background: none; border: none; color: #f59e0b; font-size: 0.75rem; font-weight: 700; cursor: pointer;">Bills &rarr;</button>
                    </div>
                    <div class="stat-value" style="color: #b45309; margin-top: 8px;">
                        ₹ ${purchasesTotal.toLocaleString('en-IN', {minimumFractionDigits: 2})}
                    </div>
                    <div style="font-size: 0.74rem; color: #dc2626; margin-top: 6px; font-weight: 600;">
                        Due Payable: ₹ ${payablesDue.toLocaleString('en-IN', {minimumFractionDigits: 2})}
                    </div>
                </div>

                <div class="stat-card" style="border-top: 3px solid #0284c7;">
                    <div class="stat-title"><i class="fa-solid fa-landmark" style="color: #0284c7;"></i> GST Payable</div>
                    <div class="stat-value blue" style="margin-top: 8px;">
                        ₹ ${gstPayable.toLocaleString('en-IN', {minimumFractionDigits: 2})}
                    </div>
                    <div style="font-size: 0.74rem; color: #64748b; margin-top: 6px;">
                        ITC Available: ₹ ${gstInput.toLocaleString('en-IN', {minimumFractionDigits: 2})}
                    </div>
                </div>
            </div>

            <!-- RECENT SERVICE INVOICES TABLE -->
            <div class="card-table">
                <div class="table-header">
                    <div>
                        <h3 style="margin: 0; font-size: 1.1rem; font-weight: 800; color: #0f172a;">Recent Service Invoices</h3>
                        <span style="font-size: 0.78rem; color: #64748b;">Latest client billing records</span>
                    </div>
                    <div style="display: flex; gap: 8px;">
                        <button class="btn btn-outline" onclick="App.navigateTo('sales')" style="font-size: 0.78rem; padding: 5px 12px;">View All Invoices</button>
                        <button class="btn btn-primary" onclick="App.navigateTo('create_invoice')" style="font-size: 0.78rem; padding: 5px 12px;">+ Create Tax Invoice</button>
                    </div>
                </div>
                <table class="custom-table">
                    <thead>
                        <tr>
                            <th>Invoice #</th>
                            <th>Date</th>
                            <th>Client</th>
                            <th>Amount</th>
                            <th>Status</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${d.recent_invoices.map(inv => `
                            <tr>
                                <td>
                                    <strong>${inv.invoice_no}</strong>
                                    ${(inv.is_gst == 0 || inv.invoice_type === 'Bill of Supply') ? '<span class="badge" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; font-size:0.68rem; padding:2px 5px; margin-left:5px; font-weight:700;"><i class="fa-solid fa-tag"></i> Without GST</span>' : ''}
                                </td>
                                <td>${inv.invoice_date}</td>
                                <td>${inv.customer_name}</td>
                                <td><strong>₹ ${parseFloat(inv.grand_total).toFixed(2)}</strong></td>
                                <td><span class="badge" style="background:${inv.payment_status==='Paid'?'#dcfce7':'#fee2e2'}; color:${inv.payment_status==='Paid'?'#166534':'#991b1b'};">${inv.payment_status}</span></td>
                                <td>
                                    <button onclick="App.openSendInvoiceModal(${inv.id})" class="btn btn-primary" style="padding: 4px 10px; font-size: 0.75rem; background: #2563eb; color: #fff; margin-right: 4px;" title="Send via WhatsApp, Email, SMS">📤 Send</button>
                                    <button onclick="App.printInvoiceDirect(${inv.id})" class="btn btn-outline" style="padding: 4px 10px; font-size: 0.75rem;" title="View & Print Invoice">🖨️ Print</button>
                                    ${inv.payment_status !== 'Paid' ? `<button onclick="App.markInvoicePaid(${inv.id}, '${inv.invoice_no}', ${inv.due_amount || inv.grand_total})" class="btn btn-success" style="padding: 4px 8px; font-size: 0.75rem; margin-left: 4px;">✔ Mark Paid</button>` : `<button onclick="App.printReceiptDirect(0, ${inv.id})" class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem; margin-left: 4px; color: #15803d; border-color: #86efac;" title="View & Print Payment Receipt">🧾 Receipt</button>`}
                                    <button onclick="App.deleteInvoice(${inv.id})" class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem; margin-left: 4px; color: #dc2626; border-color: #fca5a5;" title="Delete Invoice">🗑️ Delete</button>
                                </td>
                            </tr>
                        `).join('') || '<tr><td colspan="6" style="text-align:center;">No recent invoices</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    // FULL PAGE CREATE INVOICE VIEW (SERVICE BASED - NO PCS)
    invoiceIsGst: 1,

    setInvoiceGstMode(isGst) {
        this.invoiceIsGst = isGst ? 1 : 0;
        const btnGst = document.getElementById('inv-mode-gst-btn');
        const btnNoGst = document.getElementById('inv-mode-nogst-btn');
        const hint = document.getElementById('inv-mode-hint');
        const submitBtn = document.querySelector('#invoice-form button[type="submit"]');

        if (btnGst && btnNoGst) {
            if (this.invoiceIsGst) {
                btnGst.className = 'btn btn-sm btn-primary';
                btnNoGst.className = 'btn btn-sm btn-outline';
                if (hint) hint.innerHTML = 'Includes SAC/HSN codes & GST tax breakdown.';
                if (submitBtn) submitBtn.innerHTML = '💾 Save & Send Tax Invoice';
            } else {
                btnGst.className = 'btn btn-sm btn-outline';
                btnNoGst.className = 'btn btn-sm btn-primary';
                if (hint) hint.innerHTML = '<strong style="color: #ea580c;">Without GST Mode:</strong> SAC code & GST are excluded. Saved with "Without GST" tag and excluded from GST returns.';
                if (submitBtn) submitBtn.innerHTML = '💾 Save & Send Invoice (Without GST)';
            }
        }

        document.querySelectorAll('.inv-col-sac, .inv-col-gst').forEach(el => {
            el.style.display = this.invoiceIsGst ? '' : 'none';
        });

        this.recalculateInvoiceTotals();
    },

    async loadCreateInvoiceView() {
        this.invoiceIsGst = 1;
        const custRes = await fetch('api/api.php?action=get_customers');
        this.availableCustomers = (await custRes.json()).data || [];

        const prodRes = await fetch('api/api.php?action=get_products');
        this.availableProducts = (await prodRes.json()).data || [];

        const html = `
            <div class="card-table" style="padding: 24px;">
                <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 20px;">
                    <h3 style="margin: 0; color: #0f172a; font-size: 1.3rem;">✍️ Create Sales Invoice</h3>
                    <button class="btn btn-outline" onclick="App.navigateTo('sales')">← Back to Invoices List</button>
                </div>

                <!-- With GST / Without GST Switch -->
                <div style="display: flex; align-items: center; justify-content: space-between; background: #f8fafc; padding: 14px 20px; border-radius: 10px; border: 1.5px solid #e2e8f0; margin-bottom: 24px; flex-wrap: wrap; gap: 12px;">
                    <div style="display: flex; align-items: center; gap: 14px;">
                        <span style="font-weight: 700; color: #1e293b; font-size: 0.94rem;"><i class="fa-solid fa-receipt text-accent"></i> Billing Mode:</span>
                        <div style="display: inline-flex; background: #e2e8f0; padding: 3px; border-radius: 8px;">
                            <button type="button" id="inv-mode-gst-btn" class="btn btn-sm btn-primary" onclick="App.setInvoiceGstMode(1)" style="border: none; padding: 6px 16px; font-weight: 700; border-radius: 6px;">🏷️ With GST (Tax Invoice)</button>
                            <button type="button" id="inv-mode-nogst-btn" class="btn btn-sm btn-outline" onclick="App.setInvoiceGstMode(0)" style="border: none; padding: 6px 16px; font-weight: 700; border-radius: 6px;">📄 Without GST</button>
                        </div>
                    </div>
                    <div id="inv-mode-hint" style="font-size: 0.84rem; color: #64748b;">
                        Includes SAC/HSN codes & GST tax breakdown.
                    </div>
                </div>

                <form id="invoice-form" onsubmit="event.preventDefault(); App.submitSalesInvoice();">
                    <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 20px; margin-bottom: 24px;">
                        <div>
                            <label class="form-label">Client / Customer</label>
                            <div style="display: flex; gap: 8px;">
                                <select id="inv-customer-select" class="form-control" onchange="App.onCustomerSelectChange(this.value)">
                                    <option value="">-- Select Client --</option>
                                    <option value="NEW" style="font-weight: bold; color: #2563eb;">+ Add New Client</option>
                                    ${this.availableCustomers.map(c => `<option value="${c.id}">${c.name} ${c.gstin ? '('+c.gstin+')' : ''}</option>`).join('')}
                                </select>
                                <button type="button" class="btn btn-outline" onclick="App.openCustomerModal()" style="white-space: nowrap; font-weight: 600;">+ Add Client</button>
                            </div>
                        </div>
                        <div>
                            <label class="form-label">Invoice Date</label>
                            <input type="date" id="inv-date" class="form-control" value="${new Date().toISOString().split('T')[0]}">
                        </div>
                        <div>
                            <label class="form-label">Place of Supply (State)</label>
                            <select id="inv-place-supply" class="form-control">
                                ${Object.entries(Helpers_StateCodes).map(([code, st]) => `
                                    <option value="${st}" data-code="${code}" ${st === 'Assam' ? 'selected' : ''}>${st} (${code})</option>
                                `).join('')}
                            </select>
                        </div>
                    </div>

                    <!-- Invoice Line Items Table (Service Based - No PCS) -->
                    <div style="margin-bottom: 24px;">
                        <h4 style="margin-bottom: 12px; color: #334155;">Service Details</h4>
                        <table class="custom-table" id="inv-items-table">
                            <thead>
                                <tr>
                                    <th>Service Description</th>
                                    <th class="inv-col-sac" style="width: 120px;">SAC / HSN</th>
                                    <th style="width: 90px;">Qty / Hours</th>
                                    <th style="width: 140px;">Service Rate (₹)</th>
                                    <th class="inv-col-gst" style="width: 110px;">GST %</th>
                                    <th style="width: 140px;">Total (₹)</th>
                                    <th style="width: 40px;"></th>
                                </tr>
                            </thead>
                            <tbody id="inv-items-body">
                                <!-- Dynamic Item Rows -->
                            </tbody>
                        </table>
                        <button type="button" class="btn btn-outline" onclick="App.addInvoiceRow()" style="margin-top: 14px;">+ Add Service Line</button>
                    </div>

                    <!-- Summary & Submit -->
                    <div style="display: flex; justify-content: space-between; align-items: flex-end; border-top: 2px solid #f1f5f9; padding-top: 20px;">
                        <button type="button" class="btn btn-outline" onclick="App.navigateTo('sales')">Cancel</button>
                        <div style="text-align: right;">
                            <div style="font-size: 1.3rem; font-weight: 700; margin-bottom: 16px; color: #0f172a;">
                                Grand Total: <span id="inv-grand-total-display" style="color: #2563eb;">₹ 0.00</span>
                            </div>
                            <button type="submit" class="btn btn-primary" style="padding: 12px 30px; font-size: 1.05rem;">💾 Save & Send Tax Invoice</button>
                        </div>
                    </div>
                </form>
            </div>
        `;

        document.getElementById('view-container').innerHTML = html;

        const custSelect = document.getElementById('inv-customer-select');
        if (this.availableCustomers.length === 0) {
            custSelect.value = '';
        } else {
            custSelect.value = this.availableCustomers[0].id;
        }

        this.addInvoiceRow();
    },

    onCustomerSelectChange(val) {
        if (val === 'NEW') {
            this.openCustomerModal();
            return;
        }

        const selectedCust = this.availableCustomers.find(c => c.id == val);
        if (selectedCust && selectedCust.state) {
            const placeSelect = document.getElementById('inv-place-supply');
            if (placeSelect) {
                for (let i = 0; i < placeSelect.options.length; i++) {
                    if (placeSelect.options[i].value.toLowerCase() === selectedCust.state.toLowerCase()) {
                        placeSelect.selectedIndex = i;
                        break;
                    }
                }
            }
        }
    },

    onClientSelectChange(val) {
        if (val === 'NEW') {
            this.openCustomerModal();
            return;
        }
        this.onCustomerSelectChange(val);
    },

    addInvoiceRow(targetBodyId = null, itemData = null) {
        let tbody = null;
        if (targetBodyId) {
            tbody = document.getElementById(targetBodyId);
        }
        if (!tbody) {
            tbody = document.getElementById('inv-items-body') || document.getElementById('quote-items-body');
        }
        if (!tbody) return;

        const isQuoteForm = (tbody.id === 'quote-items-body');
        const isGstActive = isQuoteForm ? (this.quoteIsGst !== 0) : (this.invoiceIsGst !== 0);
        const sacClass = isQuoteForm ? 'quote-col-sac' : 'inv-col-sac';
        const gstClass = isQuoteForm ? 'quote-col-gst' : 'inv-col-gst';
        const hideStyle = isGstActive ? '' : 'style="display: none;"';

        const rowId = Date.now() + Math.random().toString(36).substring(2, 5);

        const tr = document.createElement('tr');
        tr.id = `row-${rowId}`;
        tr.innerHTML = `
            <td>
                <select class="form-control item-prod-select" onchange="App.onItemSelectChange('${rowId}', this.value)">
                    <option value="">-- Select or Type Service --</option>
                    <option value="NEW" style="font-weight: bold; color: #2563eb;">+ Add Custom Service</option>
                    ${this.availableProducts.map(p => `<option value="${p.id}">${p.name} (₹${parseFloat(p.selling_price).toFixed(2)})</option>`).join('')}
                </select>
                <input type="text" class="form-control item-new-name" placeholder="Service Name / Description" style="display: none; margin-top: 6px;">
            </td>
            <td class="${sacClass}" ${hideStyle}><input type="text" class="form-control item-hsn" placeholder="9983"></td>
            <td><input type="number" class="form-control item-qty" value="1" min="1" step="any" oninput="App.recalculateInvoiceTotals()"></td>
            <td><input type="number" class="form-control item-rate" value="0.00" step="any" oninput="App.recalculateInvoiceTotals()"></td>
            <td class="${gstClass}" ${hideStyle}>
                <select class="form-control item-gst" onchange="App.recalculateInvoiceTotals()">
                    <option value="0">0%</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18" selected>18%</option>
                    <option value="28">28%</option>
                </select>
            </td>
            <td><strong class="item-row-total" style="font-size: 0.95rem;">₹ 0.00</strong></td>
            <td><button type="button" onclick="this.closest('tr').remove(); App.recalculateInvoiceTotals();" style="background:none; border:none; color:red; cursor:pointer; font-weight:bold; font-size: 1.2rem;">&times;</button></td>
        `;
        tbody.appendChild(tr);

        if (itemData) {
            const select = tr.querySelector('.item-prod-select');
            const newNameInput = tr.querySelector('.item-new-name');
            const hsnInput = tr.querySelector('.item-hsn');
            const qtyInput = tr.querySelector('.item-qty');
            const rateInput = tr.querySelector('.item-rate');
            const gstSelect = tr.querySelector('.item-gst');

            const prodId = parseInt(itemData.product_id) || 0;
            const matched = this.availableProducts.find(p => parseInt(p.id) === prodId);
            if (matched) {
                select.value = matched.id;
            } else {
                select.value = 'NEW';
                newNameInput.style.display = 'block';
                newNameInput.value = itemData.product_name || '';
            }

            if (hsnInput) hsnInput.value = itemData.hsn_sac || '9983';
            if (qtyInput) qtyInput.value = itemData.quantity || 1;
            if (rateInput) rateInput.value = parseFloat(itemData.rate || 0).toFixed(2);
            if (gstSelect) {
                const gRate = Math.round(parseFloat(itemData.gst_rate ?? 18));
                gstSelect.value = [0, 5, 12, 18, 28].includes(gRate) ? gRate.toString() : '18';
            }
        } else {
            if (this.availableProducts.length === 0) {
                const select = tr.querySelector('.item-prod-select');
                select.value = 'NEW';
                this.onItemSelectChange(rowId, 'NEW');
            } else if (this.availableProducts.length > 0) {
                const select = tr.querySelector('.item-prod-select');
                select.value = this.availableProducts[0].id;
                this.onItemSelectChange(rowId, this.availableProducts[0].id);
            }
        }

        this.recalculateInvoiceTotals();
    },

    onItemSelectChange(rowId, val) {
        const tr = document.getElementById(`row-${rowId}`);
        if (!tr) return;
        const newNameInput = tr.querySelector('.item-new-name');
        const hsnInput = tr.querySelector('.item-hsn');
        const rateInput = tr.querySelector('.item-rate');
        const gstSelect = tr.querySelector('.item-gst');

        if (val === 'NEW') {
            newNameInput.style.display = 'block';
            newNameInput.value = '';
            hsnInput.value = '9983';
            rateInput.value = '1000.00';
        } else if (val > 0) {
            newNameInput.style.display = 'none';
            const prod = this.availableProducts.find(p => p.id == val);
            if (prod) {
                hsnInput.value = prod.hsn_sac || '9983';
                rateInput.value = parseFloat(prod.selling_price).toFixed(2);
                gstSelect.value = parseInt(prod.gst_rate) || 18;
            }
        }
        this.recalculateInvoiceTotals();
    },

    recalculateInvoiceTotals() {
        let grandTotal = 0;
        let subtotal = 0;
        let totalTax = 0;

        const invBody = document.getElementById('inv-items-body');
        const quoteBody = document.getElementById('quote-items-body');

        if (invBody) {
            const isGst = (this.invoiceIsGst !== 0);
            invBody.querySelectorAll('tr').forEach(tr => {
                const qty = parseFloat(tr.querySelector('.item-qty').value) || 0;
                const rate = parseFloat(tr.querySelector('.item-rate').value) || 0;
                const gst = isGst ? (parseFloat(tr.querySelector('.item-gst').value) || 0) : 0;

                const taxable = qty * rate;
                const tax = (taxable * gst) / 100;
                const total = taxable + tax;

                subtotal += taxable;
                totalTax += tax;
                grandTotal += total;

                const rowTotalEl = tr.querySelector('.item-row-total');
                if (rowTotalEl) {
                    rowTotalEl.textContent = '₹ ' + total.toFixed(2);
                }
            });

            const grandDisplay = document.getElementById('inv-grand-total-display');
            if (grandDisplay) {
                grandDisplay.textContent = '₹ ' + grandTotal.toFixed(2);
            }
        }

        if (quoteBody) {
            const isGst = (this.quoteIsGst !== 0);
            let qSub = 0, qTax = 0, qGrand = 0;

            quoteBody.querySelectorAll('tr').forEach(tr => {
                const qty = parseFloat(tr.querySelector('.item-qty').value) || 0;
                const rate = parseFloat(tr.querySelector('.item-rate').value) || 0;
                const gst = isGst ? (parseFloat(tr.querySelector('.item-gst').value) || 0) : 0;

                const taxable = qty * rate;
                const tax = (taxable * gst) / 100;
                const total = taxable + tax;

                qSub += taxable;
                qTax += tax;
                qGrand += total;

                const rowTotalEl = tr.querySelector('.item-row-total');
                if (rowTotalEl) {
                    rowTotalEl.textContent = '₹ ' + total.toFixed(2);
                }
            });

            const qSubEl = document.getElementById('quote-subtotal');
            if (qSubEl) qSubEl.textContent = qSub.toFixed(2);
            const qTaxEl = document.getElementById('quote-tax');
            if (qTaxEl) qTaxEl.textContent = qTax.toFixed(2);
            const qGrandEl = document.getElementById('quote-grand-total');
            if (qGrandEl) qGrandEl.textContent = qGrand.toFixed(2);
        }
    },

    async submitSalesInvoice() {
        const custSelectVal = document.getElementById('inv-customer-select').value;
        const invDate = document.getElementById('inv-date').value;
        const placeSelect = document.getElementById('inv-place-supply');
        const placeSupply = placeSelect.value;
        const placeSupplyCode = placeSelect.options[placeSelect.selectedIndex].getAttribute('data-code') || '07';

        const isGstMode = (this.invoiceIsGst !== 0);

        const fd = new FormData();
        fd.append('invoice_date', invDate);
        fd.append('place_of_supply', placeSupply);
        fd.append('place_of_supply_code', placeSupplyCode);
        fd.append('is_gst', isGstMode ? 1 : 0);
        fd.append('invoice_type', isGstMode ? 'Tax Invoice' : 'Bill of Supply');

        if (custSelectVal === 'NEW') {
            const cName = document.getElementById('new-cust-name').value.trim();
            if (!cName) {
                alert("Please enter Client Name.");
                return;
            }
            fd.append('customer_id', 0);
            fd.append('new_customer_name', cName);
            fd.append('new_customer_mobile', document.getElementById('new-cust-mobile').value.trim());
            const emailEl = document.getElementById('new-cust-email');
            if (emailEl) fd.append('new_customer_email', emailEl.value.trim());
            fd.append('new_customer_gstin', document.getElementById('new-cust-gstin').value.trim());
        } else {
            if (!custSelectVal) {
                alert("Please select a Client.");
                return;
            }
            fd.append('customer_id', custSelectVal);
        }

        const items = [];
        let valid = true;

        document.querySelectorAll('#inv-items-body tr').forEach(tr => {
            const pVal = tr.querySelector('.item-prod-select').value;
            const newNameEl = tr.querySelector('.item-new-name');
            const newName = newNameEl ? newNameEl.value.trim() : '';
            const hsnInput = tr.querySelector('.item-hsn');
            const hsn = (isGstMode && hsnInput) ? hsnInput.value.trim() : '';
            const qty = parseFloat(tr.querySelector('.item-qty').value) || 1;
            const rate = parseFloat(tr.querySelector('.item-rate').value) || 0;
            const gstSelect = tr.querySelector('.item-gst');
            const gst = (isGstMode && gstSelect) ? (parseFloat(gstSelect.value) || 0) : 0;

            let prodId = 0;
            let prodName = newName;
            if (pVal !== 'NEW' && pVal !== '' && !isNaN(parseInt(pVal))) {
                prodId = parseInt(pVal);
                const pObj = this.availableProducts.find(p => p.id == prodId);
                if (pObj && !prodName) prodName = pObj.name;
            }

            if ((pVal === 'NEW' || !prodId) && !prodName) {
                alert("Please enter Service Description.");
                valid = false;
                return;
            }

            items.push({
                product_id: prodId,
                product_name: prodName || 'Service',
                hsn_sac: isGstMode ? (hsn || '9983') : '',
                quantity: qty,
                unit: 'Service',
                rate: rate,
                discount: 0,
                gst_rate: gst
            });
        });

        if (!valid || items.length === 0) return;

        fd.append('items', JSON.stringify(items));

        const res = await fetch('api/api.php?action=create_sales_invoice', { method: 'POST', body: fd });
        const json = await res.json();

        if (json.success) {
            let custName = '';
            let custMobile = '';
            let custEmail = '';
            if (custSelectVal === 'NEW') {
                custName = document.getElementById('new-cust-name')?.value.trim() || '';
                custMobile = document.getElementById('new-cust-mobile')?.value.trim() || '';
                custEmail = document.getElementById('new-cust-email')?.value.trim() || '';
            } else {
                const cObj = this.availableCustomers.find(c => c.id == custSelectVal);
                if (cObj) {
                    custName = cObj.name || '';
                    custMobile = cObj.mobile || '';
                    custEmail = cObj.email || '';
                }
            }
            const grandTotalText = document.getElementById('inv-grand-total-display')?.textContent || '0';
            const grandTotalVal = parseFloat(grandTotalText.replace(/[^0-9.]/g, '')) || 0;

            this.navigateTo('sales');
            this.openSendDocumentModal('invoice', json.data.invoice_id, json.data.invoice_no, custName, custMobile, custEmail, grandTotalVal);
        } else {
            alert(json.message);
        }
    },

    async loadCustomers() {
        const res = await fetch('api/api.php?action=get_customers');
        const customers = (await res.json()).data || [];

        const html = `
            <div class="card-table">
                <div class="table-header">
                    <h3>Clients / Parties</h3>
                    <button class="btn btn-primary" onclick="App.openCustomerModal()">+ Add Client</button>
                </div>
                <table class="custom-table">
                    <thead>
                        <tr>
                            <th>Name</th>
                            <th>Company</th>
                            <th>Mobile</th>
                            <th>Email</th>
                            <th>GSTIN</th>
                            <th>State</th>
                            <th>Type</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${customers.map(c => `
                            <tr>
                                <td><strong>${c.name}</strong></td>
                                <td>${c.company_name || '-'}</td>
                                <td>${c.mobile || '-'}</td>
                                <td>${c.email || '-'}</td>
                                <td>${c.gstin || 'URP'}</td>
                                <td>${c.state}</td>
                                <td><span class="badge">${c.customer_type}</span></td>
                                <td>
                                    <button onclick="App.openCustomerModal(${c.id})" class="btn btn-outline" style="padding: 4px 10px; font-size: 0.78rem;">✏️ Edit</button>
                                    <button onclick="App.deleteCustomer(${c.id})" class="btn btn-outline" style="padding: 4px 8px; font-size: 0.78rem; margin-left: 4px; color: #dc2626; border-color: #fca5a5;" title="Delete Client">🗑️ Delete</button>
                                </td>
                            </tr>
                        `).join('') || '<tr><td colspan="8" style="text-align:center;">No clients found.</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async deleteCustomer(customerId) {
        const cust = (this.availableCustomers || []).find(c => c.id == customerId);
        const name = cust ? cust.name : `#${customerId}`;
        this.requireAdminOtp(`Delete Client / Party: ${name}`, async (token) => {
            const fd = new FormData();
            fd.append('id', customerId);
            fd.append('admin_security_token', token);

            try {
                const res = await fetch('api/api.php?action=delete_customer', { method: 'POST', body: fd });
                const json = await res.json();
                this.showToast(json.message, json.success ? 'success' : 'error');
                if (json.success) {
                    this.loadCustomers();
                }
            } catch (e) {
                this.showToast('Error deleting client: ' + e.message, 'error');
            }
        });
    },

    async loadProducts() {
        const res = await fetch('api/api.php?action=get_products');
        const json = await res.json();
        const products = json.data || [];

        const html = `
            <div class="card-table">
                <div class="table-header">
                    <h3>Services Catalog</h3>
                    <button class="btn btn-primary" onclick="App.openProductModal()">+ Add Service</button>
                </div>
                <table class="custom-table">
                    <thead>
                        <tr>
                            <th>Service Name</th>
                            <th>Type</th>
                            <th>SAC Code</th>
                            <th>Standard Rate</th>
                            <th>GST Rate</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${products.map(p => `
                            <tr>
                                <td><strong>${p.name}</strong></td>
                                <td>Service</td>
                                <td>${p.hsn_sac || '9983'}</td>
                                <td>₹ ${parseFloat(p.selling_price).toFixed(2)}</td>
                                <td>${p.gst_rate}%</td>
                            </tr>
                        `).join('') || '<tr><td colspan="5" style="text-align:center;">No services found.</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async loadQuotations() {
        this.editingQuotationId = null;
        const res = await fetch('api/api.php?action=get_quotations');
        const json = await res.json();
        this.quotationsList = json.data || [];
        const quotations = this.quotationsList;

        const html = `
            <div class="card-table">
                <div class="table-header">
                    <h3>Estimates / Quotations</h3>
                    <button class="btn btn-primary" onclick="App.editingQuotationId = null; App.navigateTo('create_quotation')">+ Create Estimate / Quotation</button>
                </div>
                <table class="custom-table">
                    <thead>
                        <tr>
                            <th>Quotation #</th>
                            <th>Date</th>
                            <th>Valid Until</th>
                            <th>Client</th>
                            <th>Grand Total</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${quotations.map(q => `
                            <tr>
                                <td>
                                    <strong>${q.quotation_no}</strong>
                                    ${(q.is_gst == 0) ? '<span class="badge" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; font-size:0.68rem; padding:2px 5px; margin-left:5px; font-weight:700;"><i class="fa-solid fa-tag"></i> Without GST</span>' : ''}
                                </td>
                                <td>${q.quotation_date}</td>
                                <td>${q.valid_until || '-'}</td>
                                <td>${q.customer_name}</td>
                                <td><strong>₹ ${parseFloat(q.grand_total).toFixed(2)}</strong></td>
                                <td><span class="badge" style="background:${q.status==='Converted'?'#dcfce7':(q.status==='Sent'?'#dbeafe':'#f3f4f6')}; color:${q.status==='Converted'?'#166534':(q.status==='Sent'?'#1e40af':'#374151')};">${q.status}</span></td>
                                <td>
                                    <button onclick="App.openSendQuotationModal(${q.id})" class="btn btn-primary" style="padding: 4px 10px; font-size: 0.75rem; background: #2563eb; color: #fff; margin-right: 4px;" title="Send via WhatsApp, Email, SMS">📤 Send</button>
                                    <button onclick="App.printQuotationDirect(${q.id})" class="btn btn-outline" style="padding: 4px 10px; font-size: 0.75rem;" title="View & Print Estimate">🖨️ Print</button>
                                    ${q.status !== 'Converted' ? `<button onclick="App.editQuotation(${q.id})" class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem; margin-left: 4px; color: #2563eb; border-color: #93c5fd;" title="Edit Estimate">✏️ Edit</button>` : ''}
                                    ${q.status !== 'Converted' ? `<button onclick="App.convertQuotationToInvoice(${q.id})" class="btn btn-success" style="padding: 4px 8px; font-size: 0.75rem; margin-left: 4px;">🔄 Convert</button>` : ''}
                                    <button onclick="App.deleteQuotation(${q.id})" class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem; margin-left: 4px; color: #dc2626; border-color: #fca5a5;" title="Delete Quotation">🗑️ Delete</button>
                                </td>
                            </tr>
                        `).join('') || '<tr><td colspan="7" style="text-align:center;">No estimates / quotations found.</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    quoteIsGst: 1,

    setQuoteGstMode(isGst) {
        this.quoteIsGst = isGst ? 1 : 0;
        const btnGst = document.getElementById('quote-mode-gst-btn');
        const btnNoGst = document.getElementById('quote-mode-nogst-btn');
        const hint = document.getElementById('quote-mode-hint');
        const taxRow = document.getElementById('quote-tax-row');
        const submitBtn = document.querySelector('#create-quotation-form button[type="submit"]');

        if (btnGst && btnNoGst) {
            const isEdit = !!this.editingQuotationId;
            if (this.quoteIsGst) {
                btnGst.className = 'btn btn-sm btn-primary';
                btnNoGst.className = 'btn btn-sm btn-outline';
                if (hint) hint.innerHTML = 'Includes SAC codes & GST tax estimation.';
                if (taxRow) taxRow.style.display = 'flex';
                if (submitBtn) submitBtn.innerHTML = isEdit ? '💾 Update Estimate / Quotation' : '💾 Save & Send Estimate';
            } else {
                btnGst.className = 'btn btn-sm btn-outline';
                btnNoGst.className = 'btn btn-sm btn-primary';
                if (hint) hint.innerHTML = '<strong style="color: #ea580c;">Without GST Mode:</strong> SAC code & GST are excluded from this quotation.';
                if (taxRow) taxRow.style.display = 'none';
                if (submitBtn) submitBtn.innerHTML = isEdit ? '💾 Update Quotation (Without GST)' : '💾 Save & Send Quotation (Without GST)';
            }
        }

        document.querySelectorAll('.quote-col-sac, .quote-col-gst').forEach(el => {
            el.style.display = this.quoteIsGst ? '' : 'none';
        });

        this.recalculateInvoiceTotals();
    },

    editingQuotationId: null,

    async editQuotation(quotationId) {
        this.editingQuotationId = quotationId;
        await this.loadCreateQuotationView(quotationId);
    },

    async loadCreateQuotationView(editId = null) {
        if (editId) {
            this.editingQuotationId = editId;
        }

        let editData = null;
        if (this.editingQuotationId) {
            const qRes = await fetch(`api/api.php?action=get_quotation&id=${this.editingQuotationId}`);
            const qJson = await qRes.json();
            if (qJson.success) {
                editData = qJson.data;
            } else {
                alert(qJson.message || 'Error loading quotation details.');
                this.editingQuotationId = null;
                this.navigateTo('quotations');
                return;
            }
        }

        this.quoteIsGst = editData ? (editData.is_gst != 0 ? 1 : 0) : 1;
        const custRes = await fetch('api/api.php?action=get_customers');
        this.availableCustomers = (await custRes.json()).data || [];

        const prodRes = await fetch('api/api.php?action=get_products');
        this.availableProducts = (await prodRes.json()).data || [];

        const isEdit = !!editData;
        const pageHeading = isEdit ? `✏️ Edit Estimate / Quotation (${editData.quotation_no})` : `📋 Create New Estimate / Quotation`;
        const submitBtnText = isEdit 
            ? (this.quoteIsGst ? '💾 Update Estimate / Quotation' : '💾 Update Quotation (Without GST)')
            : (this.quoteIsGst ? '💾 Save & Send Estimate' : '💾 Save & Send Quotation (Without GST)');

        const quoteDateVal = editData ? editData.quotation_date : new Date().toISOString().split('T')[0];
        const validUntilVal = editData ? (editData.valid_until || '') : new Date(Date.now() + 30*24*60*60*1000).toISOString().split('T')[0];
        const notesVal = editData ? (editData.notes || '') : '';

        const html = `
            <div class="card-table" style="padding: 24px;">
                <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 20px;">
                    <h3 style="margin: 0; color: #0f172a; font-size: 1.3rem;">${pageHeading}</h3>
                    <button class="btn btn-outline" onclick="App.editingQuotationId = null; App.navigateTo('quotations')">← Back to Quotations List</button>
                </div>

                <!-- With GST / Without GST Switch -->
                <div style="display: flex; align-items: center; justify-content: space-between; background: #f8fafc; padding: 14px 20px; border-radius: 10px; border: 1.5px solid #e2e8f0; margin-bottom: 24px; flex-wrap: wrap; gap: 12px;">
                    <div style="display: flex; align-items: center; gap: 14px;">
                        <span style="font-weight: 700; color: #1e293b; font-size: 0.94rem;"><i class="fa-solid fa-file-invoice text-accent"></i> Estimate Type:</span>
                        <div style="display: inline-flex; background: #e2e8f0; padding: 3px; border-radius: 8px;">
                            <button type="button" id="quote-mode-gst-btn" class="btn btn-sm ${this.quoteIsGst ? 'btn-primary' : 'btn-outline'}" onclick="App.setQuoteGstMode(1)" style="border: none; padding: 6px 16px; font-weight: 700; border-radius: 6px;">🏷️ With GST (Tax Estimate)</button>
                            <button type="button" id="quote-mode-nogst-btn" class="btn btn-sm ${!this.quoteIsGst ? 'btn-primary' : 'btn-outline'}" onclick="App.setQuoteGstMode(0)" style="border: none; padding: 6px 16px; font-weight: 700; border-radius: 6px;">📄 Without GST</button>
                        </div>
                    </div>
                    <div id="quote-mode-hint" style="font-size: 0.84rem; color: #64748b;">
                        ${this.quoteIsGst ? 'Includes SAC codes & GST tax estimation.' : '<strong style="color: #ea580c;">Without GST Mode:</strong> SAC code & GST are excluded from this quotation.'}
                    </div>
                </div>

                <form id="create-quotation-form" onsubmit="event.preventDefault(); App.submitQuotation();">
                    <div style="display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 16px; margin-bottom: 24px;">
                        <div>
                            <label class="form-label" style="font-weight: 600;">Select Client / Party *</label>
                            <select id="quote-cust-select" class="form-control" onchange="App.onClientSelectChange(this.value)" required>
                                <option value="">-- Select Client --</option>
                                <option value="NEW" style="font-weight: bold; color: #2563eb;">➕ Add New Client Inline</option>
                                ${this.availableCustomers.map(c => `<option value="${c.id}" ${editData && editData.customer_id == c.id ? 'selected' : ''}>${c.name} (${c.mobile || 'No Mobile'}) - ${c.gstin || 'URP'}</option>`).join('')}
                            </select>
                        </div>
                        <div>
                            <label class="form-label" style="font-weight: 600;">Quotation Date *</label>
                            <input type="date" id="quote-date" class="form-control" value="${quoteDateVal}" required>
                        </div>
                        <div>
                            <label class="form-label" style="font-weight: 600;">Valid Until Date</label>
                            <input type="date" id="quote-valid-until" class="form-control" value="${validUntilVal}">
                        </div>
                    </div>

                    <!-- Inline New Client Inputs -->
                    <div id="inline-new-client-box" style="display: none; background: #eff6ff; padding: 16px; border-radius: 8px; margin-bottom: 24px; border: 1px solid #bfdbfe;">
                        <h4 style="margin: 0 0 12px 0; color: #1d4ed8; font-size: 0.95rem;">👤 Add New Client Details (Vyapar Style Inline)</h4>
                        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 12px;">
                            <div>
                                <label class="form-label">Client Name *</label>
                                <input type="text" id="new-cust-name" class="form-control" placeholder="Enter Full Name">
                            </div>
                            <div>
                                <label class="form-label">Mobile Number</label>
                                <input type="text" id="new-cust-mobile" class="form-control" placeholder="10 Digit Mobile">
                            </div>
                            <div>
                                <label class="form-label">Email Address</label>
                                <input type="email" id="new-cust-email" class="form-control" placeholder="client@example.com">
                            </div>
                            <div>
                                <label class="form-label">GSTIN (Optional)</label>
                                <input type="text" id="new-cust-gstin" class="form-control" placeholder="15 Digit GSTIN">
                            </div>
                        </div>
                    </div>

                    <!-- Line Items Table -->
                    <h4 style="color: #0f172a; margin-bottom: 12px; font-size: 1rem;">Service Line Items</h4>
                    <table class="custom-table" style="margin-bottom: 16px;">
                        <thead>
                            <tr>
                                <th style="width: 35%;">Service Description</th>
                                <th class="quote-col-sac" style="width: 12%; ${!this.quoteIsGst ? 'display: none;' : ''}">SAC Code</th>
                                <th style="width: 10%;">Qty / Hours</th>
                                <th style="width: 15%;">Service Rate (₹)</th>
                                <th class="quote-col-gst" style="width: 12%; ${!this.quoteIsGst ? 'display: none;' : ''}">GST %</th>
                                <th style="width: 16%; text-align: right;">Total (₹)</th>
                                <th style="width: 5%;"></th>
                            </tr>
                        </thead>
                        <tbody id="quote-items-body">
                        </tbody>
                    </table>

                    <button type="button" class="btn btn-outline" onclick="App.addInvoiceRow('quote-items-body')" style="margin-bottom: 24px;">+ Add Item Row</button>

                    <!-- Summary & Totals -->
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; border-top: 1px solid #e2e8f0; padding-top: 20px;">
                        <div style="width: 50%;">
                            <label class="form-label">Notes & Remarks</label>
                            <textarea id="quote-notes" class="form-control" rows="3" placeholder="Thank you for considering our estimate...">${notesVal}</textarea>
                            <small style="color: #64748b; font-size: 0.78rem; display: block; margin-top: 4px;">💡 Tip: Type <code>**text**</code> to make text <b>bold</b> (e.g., <code>**Advance:** 50%</code>).</small>
                        </div>

                        <div style="width: 340px; background: #f8fafc; padding: 18px; border-radius: 8px; border: 1px solid #e2e8f0;">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 0.9rem;">
                                <span>Sub Total:</span>
                                <strong>₹ <span id="quote-subtotal">0.00</span></strong>
                            </div>
                            <div id="quote-tax-row" style="display: ${this.quoteIsGst ? 'flex' : 'none'}; justify-content: space-between; margin-bottom: 8px; font-size: 0.9rem;">
                                <span>GST Tax Amount:</span>
                                <strong>₹ <span id="quote-tax">0.00</span></strong>
                            </div>
                            <div style="display: flex; justify-content: space-between; font-size: 1.1rem; border-top: 2px solid #cbd5e1; padding-top: 10px; color: #2563eb;">
                                <span>Estimated Total:</span>
                                <strong>₹ <span id="quote-grand-total">0.00</span></strong>
                            </div>
                        </div>
                    </div>

                    <div style="text-align: right; margin-top: 24px;">
                        <button type="submit" class="btn btn-primary" style="padding: 12px 36px; font-size: 1rem;">${submitBtnText}</button>
                    </div>
                </form>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;

        const custSelect = document.getElementById('quote-cust-select');
        if (custSelect) {
            if (editData && editData.customer_id) {
                custSelect.value = editData.customer_id;
            } else if (this.availableCustomers.length === 0) {
                custSelect.value = 'NEW';
                this.onCustomerSelectChange('NEW');
            } else {
                custSelect.value = this.availableCustomers[0].id;
            }
        }

        if (editData && editData.items && editData.items.length > 0) {
            editData.items.forEach(it => this.addInvoiceRow('quote-items-body', it));
        } else {
            this.addInvoiceRow('quote-items-body');
        }

        this.setQuoteGstMode(this.quoteIsGst);
    },

    async submitQuotation() {
        const fd = new FormData();
        const custSelectVal = document.getElementById('quote-cust-select').value;
        const isGstMode = (this.quoteIsGst !== 0);
        const isEdit = !!this.editingQuotationId;
        
        if (custSelectVal === 'NEW') {
            const cName = document.getElementById('new-cust-name').value.trim();
            if (!cName) {
                alert("Please enter Client Name.");
                return;
            }
            fd.append('customer_id', 0);
            fd.append('new_customer_name', cName);
            fd.append('new_customer_mobile', document.getElementById('new-cust-mobile').value.trim());
            const emailEl = document.getElementById('new-cust-email');
            if (emailEl) fd.append('new_customer_email', emailEl.value.trim());
            fd.append('new_customer_gstin', document.getElementById('new-cust-gstin').value.trim());
        } else {
            if (!custSelectVal) {
                alert("Please select a Client.");
                return;
            }
            fd.append('customer_id', custSelectVal);
        }

        if (isEdit) {
            fd.append('quotation_id', this.editingQuotationId);
        }

        fd.append('quotation_date', document.getElementById('quote-date').value);
        fd.append('valid_until', document.getElementById('quote-valid-until').value);
        fd.append('notes', document.getElementById('quote-notes').value.trim());
        fd.append('is_gst', isGstMode ? 1 : 0);

        const items = [];
        let valid = true;

        document.querySelectorAll('#quote-items-body tr').forEach(tr => {
            const pVal = tr.querySelector('.item-prod-select').value;
            const newNameEl = tr.querySelector('.item-new-name');
            const newName = newNameEl ? newNameEl.value.trim() : '';
            const hsnInput = tr.querySelector('.item-hsn');
            const hsn = (isGstMode && hsnInput) ? hsnInput.value.trim() : '';
            const qty = parseFloat(tr.querySelector('.item-qty').value) || 1;
            const rate = parseFloat(tr.querySelector('.item-rate').value) || 0;
            const gstSelect = tr.querySelector('.item-gst');
            const gst = (isGstMode && gstSelect) ? (parseFloat(gstSelect.value) || 0) : 0;

            let prodId = 0;
            let prodName = newName;
            if (pVal !== 'NEW' && pVal !== '' && !isNaN(parseInt(pVal))) {
                prodId = parseInt(pVal);
                const pObj = this.availableProducts.find(p => p.id == prodId);
                if (pObj && !prodName) prodName = pObj.name;
            }

            if ((pVal === 'NEW' || !prodId) && !prodName) {
                alert("Please enter Service Description.");
                valid = false;
                return;
            }

            items.push({
                product_id: prodId,
                product_name: prodName || 'Service',
                hsn_sac: isGstMode ? (hsn || '9983') : '',
                quantity: qty,
                unit: 'Service',
                rate: rate,
                discount: 0,
                gst_rate: gst
            });
        });

        if (!valid || items.length === 0) return;

        fd.append('items', JSON.stringify(items));

        const submitQuotation = async (token = '') => {
            if (token) fd.append('admin_security_token', token);
            const apiUrl = isEdit ? 'api/api.php?action=update_quotation' : 'api/api.php?action=create_quotation';
            const res = await fetch(apiUrl, { method: 'POST', body: fd });
            const json = await res.json();

            if (json.success) {
                const wasEdit = isEdit;
                this.editingQuotationId = null;
                let custName = '';
                let custMobile = '';
                let custEmail = '';
                if (custSelectVal === 'NEW') {
                    custName = document.getElementById('quote-new-cust-name')?.value.trim() || '';
                    custMobile = document.getElementById('quote-new-cust-mobile')?.value.trim() || '';
                    custEmail = document.getElementById('quote-new-cust-email')?.value.trim() || '';
                } else {
                    const cObj = this.availableCustomers?.find(c => c.id == custSelectVal);
                    if (cObj) {
                        custName = cObj.name || '';
                        custMobile = cObj.mobile || '';
                        custEmail = cObj.email || '';
                    }
                }
                const grandTotalText = document.getElementById('quote-grand-total')?.textContent || '0';
                const grandTotalVal = parseFloat(grandTotalText.replace(/[^0-9.]/g, '')) || 0;

                this.navigateTo('quotations');
                if (wasEdit) {
                    this.showToast("Estimate / Quotation updated successfully!", "success");
                } else {
                    this.openSendDocumentModal('quotation', json.data.quotation_id, json.data.quotation_no, custName, custMobile, custEmail, grandTotalVal);
                }
            } else {
                alert(json.message);
            }
        };

        if (isEdit) {
            this.requireAdminOtp(`Update Estimate / Quotation #${this.editingQuotationId}`, submitQuotation);
        } else {
            submitQuotation();
        }
    },

    async convertQuotationToInvoice(quotationId) {
        if (!confirm("Are you sure you want to convert this Estimate into a live Sales Invoice?")) return;

        const fd = new FormData();
        fd.append('quotation_id', quotationId);

        const res = await fetch('api/api.php?action=convert_quotation_to_invoice', { method: 'POST', body: fd });
        const json = await res.json();

        alert(json.message);
        if (json.success) {
            this.navigateTo('sales');
            this.openSendDocumentModal('invoice', json.data.invoice_id, json.data.invoice_no, '', '', '', 0);
        }
    },

    async deleteQuotation(quotationId) {
        this.requireAdminOtp(`Delete Estimate / Quotation #${quotationId}`, async (token) => {
            const fd = new FormData();
            fd.append('id', quotationId);
            fd.append('admin_security_token', token);

            try {
                const res = await fetch('api/api.php?action=delete_quotation', { method: 'POST', body: fd });
                const json = await res.json();
                this.showToast(json.message, json.success ? 'success' : 'error');
                if (json.success) {
                    this.loadQuotations();
                }
            } catch (e) {
                this.showToast('Error deleting quotation: ' + e.message, 'error');
            }
        });
    },

    async deleteInvoice(invoiceId) {
        this.requireAdminOtp(`Delete Sales Invoice #${invoiceId}`, async (token) => {
            const fd = new FormData();
            fd.append('id', invoiceId);
            fd.append('admin_security_token', token);

            try {
                const res = await fetch('api/api.php?action=delete_invoice', { method: 'POST', body: fd });
                const json = await res.json();
                this.showToast(json.message, json.success ? 'success' : 'error');
                if (json.success) {
                    if (this.currentView === 'sales') {
                        this.loadSalesInvoices();
                    } else if (this.currentView === 'dashboard') {
                        this.loadDashboard();
                    } else {
                        this.loadSalesInvoices();
                    }
                }
            } catch (e) {
                this.showToast('Error deleting invoice: ' + e.message, 'error');
            }
        });
    },

    async loadSalesInvoices() {
        const res = await fetch('api/api.php?action=get_sales_invoices');
        const json = await res.json();
        this.salesInvoicesList = json.data || [];
        const invoices = this.salesInvoicesList;

        const html = `
            <div class="card-table">
                <div class="table-header">
                    <h3>Service Invoices</h3>
                    <button class="btn btn-primary" onclick="App.navigateTo('create_invoice')">+ Create New Invoice</button>
                </div>
                <table class="custom-table">
                    <thead>
                        <tr>
                            <th>Invoice #</th>
                            <th>Date</th>
                            <th>Client</th>
                            <th>Place of Supply</th>
                            <th>Grand Total</th>
                            <th>Payment</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${invoices.map(inv => `
                            <tr>
                                <td>
                                    <strong>${inv.invoice_no}</strong>
                                    ${(inv.is_gst == 0 || inv.invoice_type === 'Bill of Supply') ? '<span class="badge" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; font-size:0.68rem; padding:2px 5px; margin-left:5px; font-weight:700;"><i class="fa-solid fa-tag"></i> Without GST</span>' : ''}
                                </td>
                                <td>${inv.invoice_date}</td>
                                <td>${inv.customer_name}</td>
                                <td>${inv.place_of_supply}</td>
                                <td><strong>₹ ${parseFloat(inv.grand_total).toFixed(2)}</strong></td>
                                <td><span class="badge" style="background:${inv.payment_status==='Paid'?'#dcfce7':'#fee2e2'}; color:${inv.payment_status==='Paid'?'#166534':'#991b1b'};">${inv.payment_status}</span></td>
                                <td>
                                    <button onclick="App.openSendInvoiceModal(${inv.id})" class="btn btn-primary" style="padding: 4px 10px; font-size: 0.75rem; background: #2563eb; color: #fff; margin-right: 4px;" title="Send via WhatsApp, Email, SMS">📤 Send</button>
                                    <button onclick="App.printInvoiceDirect(${inv.id})" class="btn btn-outline" style="padding: 4px 10px; font-size: 0.75rem;" title="View & Print Invoice">🖨️ Print</button>
                                    ${inv.payment_status !== 'Paid' ? `<button onclick="App.markInvoicePaid(${inv.id}, '${inv.invoice_no}', ${inv.due_amount || inv.grand_total})" class="btn btn-success" style="padding: 4px 8px; font-size: 0.75rem; margin-left: 4px;">✔ Mark Paid</button>` : `<button onclick="App.printReceiptDirect(${inv.payment_id || 0}, ${inv.id})" class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem; margin-left: 4px; color: #15803d; border-color: #86efac;" title="View & Print Payment Receipt">🧾 Receipt</button>`}
                                    <button onclick="App.deleteInvoice(${inv.id})" class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem; margin-left: 4px; color: #dc2626; border-color: #fca5a5;" title="Delete Invoice">🗑️ Delete</button>
                                </td>
                            </tr>
                        `).join('') || '<tr><td colspan="7" style="text-align:center;">No invoices found.</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    currentGstScheme: 'Regular',
    currentGstTab: 'gstr1', // 'gstr1', 'gstr3b', 'cmp08'

    async loadGstReports(scheme = null, tab = null) {
        if (scheme) this.currentGstScheme = scheme;
        if (tab) this.currentGstTab = tab;

        const now = new Date();
        const currentMonth = now.getMonth(); // 0-indexed: 0 = Jan, 3 = Apr
        const fyStartYear = currentMonth >= 3 ? now.getFullYear() : now.getFullYear() - 1;
        const startDate = `${fyStartYear}-04-01`;
        const endDate = now.toISOString().split('T')[0];

        const res1 = await fetch(`api/api.php?action=gstr1_summary&start_date=${startDate}&end_date=${endDate}`);
        const gstr1 = (await res1.json()).data || { b2b_sales: [], b2c_sales: [], credit_notes: [], hsn_summary: [], rate_summary: [] };

        const res2 = await fetch(`api/api.php?action=gstr3b_summary&start_date=${startDate}&end_date=${endDate}`);
        const gstr3b = (await res2.json()).data || { outward_taxable: {}, eligible_itc: {}, net_gst_payable: {} };

        const res3 = await fetch(`api/api.php?action=cmp08_summary&start_date=${startDate}&end_date=${endDate}`);
        const cmp08 = (await res3.json()).data || {};

        const totalOutputTax = (parseFloat(gstr3b.outward_taxable.cgst || 0) + parseFloat(gstr3b.outward_taxable.sgst || 0) + parseFloat(gstr3b.outward_taxable.igst || 0));
        const totalItc = (parseFloat(gstr3b.eligible_itc.cgst || 0) + parseFloat(gstr3b.eligible_itc.sgst || 0) + parseFloat(gstr3b.eligible_itc.igst || 0));

        const html = `
            <!-- Top Scheme Selector & Header -->
            <div style="margin-bottom: 20px; background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: 0 2px 8px rgba(0,0,0,0.04);">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
                    <div>
                        <h3 style="margin: 0; color: #0f172a; font-size: 1.3rem;">🇮🇳 GST Return Preparation & Filing Portal</h3>
                        <p style="color: #64748b; font-size: 0.85rem; margin-top: 4px;">Filing reports structured exactly per Indian GST Portal requirements (GSTR-1, GSTR-3B & CMP-08)</p>
                    </div>
                    
                    <div style="display: flex; gap: 10px;">
                        <a href="api/api.php?action=export_gstr1_csv" target="_blank" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-file-export"></i> Export GSTR-1 CSV / Excel</a>
                        <button class="btn btn-primary" onclick="window.print()" style="display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-print"></i> Print GST Filing Summary</button>
                    </div>
                </div>

                <!-- Scheme Selector Pills -->
                <div style="display: flex; gap: 12px; border-top: 1px solid #f1f5f9; padding-top: 16px;">
                    <button class="btn ${this.currentGstScheme === 'Regular' ? 'btn-primary' : 'btn-outline'}" onclick="App.changeGstScheme('Regular')">
                        📌 Regular GST Taxpayer (GSTR-1 & GSTR-3B)
                    </button>
                    <button class="btn ${this.currentGstScheme === 'Composition' ? 'btn-primary' : 'btn-outline'}" onclick="App.changeGstScheme('Composition')">
                        🔰 Composition Scheme (CMP-08 & GSTR-4)
                    </button>
                </div>
            </div>

            <!-- GST Due Date Reminders Banner -->
            <div style="background: linear-gradient(135deg, #eff6ff 0%, #e0e7ff 100%); border: 1px solid #bfdbfe; border-radius: 12px; padding: 16px 20px; margin-bottom: 20px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;">
                <div style="display: flex; align-items: center; gap: 10px;">
                    <span style="font-size: 1.6rem;">🗓️</span>
                    <div>
                        <strong style="color: #1e3a8a; font-size: 0.95rem; display: block;">GST Return Filing Due Date Reminders</strong>
                        <span style="color: #3b82f6; font-size: 0.82rem;">Never miss a filing deadline to avoid ₹ 50/day late fees</span>
                    </div>
                </div>

                <div style="display: flex; gap: 12px; flex-wrap: wrap;">
                    ${this.currentGstScheme === 'Regular' ? `
                        <div style="background: #ffffff; padding: 8px 14px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 0.82rem;">
                            <span style="color: #64748b; display: block;">📌 GSTR-1 (Outward Sales)</span>
                            <strong style="color: #2563eb; font-size: 0.9rem;">11th of Every Month</strong>
                        </div>
                        <div style="background: #ffffff; padding: 8px 14px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 0.82rem;">
                            <span style="color: #64748b; display: block;">📑 GSTR-3B (Tax Payment)</span>
                            <strong style="color: #059669; font-size: 0.9rem;">20th of Every Month</strong>
                        </div>
                    ` : `
                        <div style="background: #ffffff; padding: 8px 14px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 0.82rem;">
                            <span style="color: #64748b; display: block;">🔰 Form CMP-08 (Quarterly)</span>
                            <strong style="color: #4f46e5; font-size: 0.9rem;">18th of Month after Quarter</strong>
                        </div>
                        <div style="background: #ffffff; padding: 8px 14px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 0.82rem;">
                            <span style="color: #64748b; display: block;">📜 Form GSTR-4 (Annual)</span>
                            <strong style="color: #d97706; font-size: 0.9rem;">30th April Annually</strong>
                        </div>
                    `}
                </div>
            </div>

            <!-- Top Summary Cards -->
            <div class="stats-grid" style="margin-bottom: 24px;">
                ${this.currentGstScheme === 'Regular' ? `
                    <div class="stat-card">
                        <div class="stat-title">Outward Taxable Turnover</div>
                        <div class="stat-value blue">₹ ${parseFloat(gstr3b.outward_taxable.taxable_val || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-title">Total Output GST Collected</div>
                        <div class="stat-value">₹ ${totalOutputTax.toLocaleString('en-IN', {minimumFractionDigits: 2})}</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-title">Input Tax Credit (ITC)</div>
                        <div class="stat-value green">₹ ${totalItc.toLocaleString('en-IN', {minimumFractionDigits: 2})}</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-title">Net Cash Tax Payable</div>
                        <div class="stat-value red">₹ ${parseFloat(gstr3b.net_gst_payable.total || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</div>
                    </div>
                ` : `
                    <div class="stat-card">
                        <div class="stat-title">Composition Sales Turnover</div>
                        <div class="stat-value blue">₹ ${parseFloat(cmp08.outward_taxable_value || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-title">Flat Composition Rate</div>
                        <div class="stat-value" style="color: #4f46e5;">1% (0.5% CGST + 0.5% SGST)</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-title">Input Tax Credit (ITC)</div>
                        <div class="stat-value green">₹ 0.00 (N/A)</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-title">CMP-08 Net Tax Payable</div>
                        <div class="stat-value red">₹ ${parseFloat(cmp08.tax_payable || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</div>
                    </div>
                `}
            </div>

            ${this.currentGstScheme === 'Regular' ? `
                <!-- REGULAR TAXPAYER SECTION -->
                
                <!-- GSTR-1 Section -->
                <div class="card-table" style="padding: 24px; margin-bottom: 24px;">
                    <div style="border-bottom: 2px solid #2563eb; padding-bottom: 10px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center;">
                        <h4 style="color: #2563eb; margin: 0; font-size: 1.15rem;">
                            📊 GSTR-1: Outward Supplies & Sales Return
                        </h4>
                        <span class="badge" style="background: #dbeafe; color: #1e40af; font-size: 0.8rem;">Monthly / Quarterly Filing</span>
                    </div>
                    
                    <!-- Section 4: B2B Invoices -->
                    <div style="margin-bottom: 24px;">
                        <h5 style="color: #1e293b; margin-bottom: 10px; font-size: 0.95rem;">Section 4A, 4B, 6B, 6C: B2B Supplies (Taxable Supplies to Registered Persons)</h5>
                        <table class="custom-table" style="font-size: 0.85rem;">
                            <thead>
                                <tr>
                                    <th>Customer GSTIN</th>
                                    <th>Client / Receiver</th>
                                    <th>Invoice #</th>
                                    <th>Date</th>
                                    <th>Place of Supply</th>
                                    <th class="text-right">Taxable Value (₹)</th>
                                    <th class="text-right">CGST (₹)</th>
                                    <th class="text-right">SGST (₹)</th>
                                    <th class="text-right">IGST (₹)</th>
                                    <th class="text-right">Invoice Total (₹)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${gstr1.b2b_sales.map(b => `
                                    <tr>
                                        <td><strong style="color:#2563eb;">${b.gstin}</strong></td>
                                        <td>${b.customer_name}</td>
                                        <td>${b.invoice_no}</td>
                                        <td>${b.invoice_date}</td>
                                        <td>${b.place_of_supply} (${b.place_of_supply_code})</td>
                                        <td class="text-right">₹ ${parseFloat(b.taxable_value).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(b.cgst_amount).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(b.sgst_amount).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(b.igst_amount).toFixed(2)}</td>
                                        <td class="text-right"><strong>₹ ${parseFloat(b.grand_total).toFixed(2)}</strong></td>
                                    </tr>
                                `).join('') || '<tr><td colspan="10" style="text-align:center; color:#94a3b8;">No B2B registered sales for this period.</td></tr>'}
                            </tbody>
                        </table>
                    </div>

                    <!-- Section 5/7: B2C Invoices -->
                    <div style="margin-bottom: 24px;">
                        <h5 style="color: #1e293b; margin-bottom: 10px; font-size: 0.95rem;">Section 5 & 7: B2C Supplies (Supplies to Unregistered Persons)</h5>
                        <table class="custom-table" style="font-size: 0.85rem;">
                            <thead>
                                <tr>
                                    <th>Invoice #</th>
                                    <th>Date</th>
                                    <th>Customer / Consumer</th>
                                    <th>Place of Supply</th>
                                    <th class="text-right">Taxable Value (₹)</th>
                                    <th class="text-right">CGST (₹)</th>
                                    <th class="text-right">SGST (₹)</th>
                                    <th class="text-right">IGST (₹)</th>
                                    <th class="text-right">Invoice Total (₹)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${gstr1.b2c_sales.map(c => `
                                    <tr>
                                        <td>${c.invoice_no}</td>
                                        <td>${c.invoice_date}</td>
                                        <td>${c.customer_name}</td>
                                        <td>${c.place_of_supply}</td>
                                        <td class="text-right">₹ ${parseFloat(c.taxable_value).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(c.cgst_amount).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(c.sgst_amount).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(c.igst_amount).toFixed(2)}</td>
                                        <td class="text-right"><strong>₹ ${parseFloat(c.grand_total).toFixed(2)}</strong></td>
                                    </tr>
                                `).join('') || '<tr><td colspan="9" style="text-align:center; color:#94a3b8;">No B2C sales for this period.</td></tr>'}
                            </tbody>
                        </table>
                    </div>

                    <!-- Section 9B: Credit & Debit Notes -->
                    <div style="margin-bottom: 24px;">
                        <h5 style="color: #1e293b; margin-bottom: 10px; font-size: 0.95rem;">Section 9B: Credit / Debit Notes (Sales Returns & Adjustments)</h5>
                        <table class="custom-table" style="font-size: 0.85rem;">
                            <thead>
                                <tr>
                                    <th>Note #</th>
                                    <th>Date</th>
                                    <th>Client / Customer</th>
                                    <th>GSTIN</th>
                                    <th class="text-right">Taxable Value (₹)</th>
                                    <th class="text-right">CGST (₹)</th>
                                    <th class="text-right">SGST (₹)</th>
                                    <th class="text-right">IGST (₹)</th>
                                    <th class="text-right">Total Refund (₹)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${gstr1.credit_notes.map(cn => `
                                    <tr>
                                        <td><strong>${cn.return_no}</strong></td>
                                        <td>${cn.return_date}</td>
                                        <td>${cn.customer_name}</td>
                                        <td>${cn.gstin || 'URP'}</td>
                                        <td class="text-right">₹ ${parseFloat(cn.total_taxable).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(cn.total_cgst).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(cn.total_sgst).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(cn.total_igst).toFixed(2)}</td>
                                        <td class="text-right"><strong style="color:red;">₹ ${parseFloat(cn.grand_total).toFixed(2)}</strong></td>
                                    </tr>
                                `).join('') || '<tr><td colspan="9" style="text-align:center; color:#94a3b8;">No Credit / Debit notes recorded.</td></tr>'}
                            </tbody>
                        </table>
                    </div>

                    <!-- Section 12: SAC Summary -->
                    <div style="margin-bottom: 24px;">
                        <h5 style="color: #1e293b; margin-bottom: 10px; font-size: 0.95rem;">Section 12: SAC / HSN Code Summary</h5>
                        <table class="custom-table" style="font-size: 0.85rem;">
                            <thead>
                                <tr>
                                    <th>SAC / HSN Code</th>
                                    <th>Service Description</th>
                                    <th class="text-right">Total Qty</th>
                                    <th class="text-right">Taxable Value (₹)</th>
                                    <th class="text-right">CGST (₹)</th>
                                    <th class="text-right">SGST (₹)</th>
                                    <th class="text-right">IGST (₹)</th>
                                    <th class="text-right">Total Tax (₹)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${gstr1.hsn_summary.map(h => `
                                    <tr>
                                        <td><strong style="color:#059669;">${h.hsn_sac || '9983'}</strong></td>
                                        <td>${h.product_name}</td>
                                        <td class="text-right">${parseFloat(h.total_qty).toFixed(0)}</td>
                                        <td class="text-right">₹ ${parseFloat(h.total_taxable).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(h.total_cgst).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(h.total_sgst).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(h.total_igst).toFixed(2)}</td>
                                        <td class="text-right"><strong>₹ ${parseFloat(h.total_tax).toFixed(2)}</strong></td>
                                    </tr>
                                `).join('') || '<tr><td colspan="8" style="text-align:center; color:#94a3b8;">No SAC summary available.</td></tr>'}
                            </tbody>
                        </table>
                    </div>

                    <!-- Section 13: Rate-wise Summary -->
                    <div>
                        <h5 style="color: #1e293b; margin-bottom: 10px; font-size: 0.95rem;">Section 13: GST Rate-Wise Slab Summary (0%, 5%, 12%, 18%, 28%)</h5>
                        <table class="custom-table" style="font-size: 0.85rem;">
                            <thead>
                                <tr>
                                    <th>GST Rate Slab</th>
                                    <th class="text-right">Taxable Value (₹)</th>
                                    <th class="text-right">CGST (₹)</th>
                                    <th class="text-right">SGST (₹)</th>
                                    <th class="text-right">IGST (₹)</th>
                                    <th class="text-right">Total Amount (₹)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${gstr1.rate_summary.map(r => `
                                    <tr>
                                        <td><strong style="color:#4f46e5;">${r.gst_rate}% Slab</strong></td>
                                        <td class="text-right">₹ ${parseFloat(r.total_taxable).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(r.total_cgst).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(r.total_sgst).toFixed(2)}</td>
                                        <td class="text-right">₹ ${parseFloat(r.total_igst).toFixed(2)}</td>
                                        <td class="text-right"><strong>₹ ${parseFloat(r.total_amount).toFixed(2)}</strong></td>
                                    </tr>
                                `).join('') || '<tr><td colspan="6" style="text-align:center; color:#94a3b8;">No rate summary available.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>

                <!-- GSTR-3B Section -->
                <div class="card-table" style="padding: 24px;">
                    <div style="border-bottom: 2px solid #059669; padding-bottom: 10px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center;">
                        <h4 style="color: #059669; margin: 0; font-size: 1.15rem;">
                            📑 GSTR-3B: Monthly Summary Return & Net Tax Settlement
                        </h4>
                        <span class="badge" style="background: #d1fae5; color: #065f46; font-size: 0.8rem;">Tax Payment Return</span>
                    </div>
                    
                    <table class="custom-table" style="font-size: 0.9rem;">
                        <thead>
                            <tr>
                                <th>Table Description</th>
                                <th class="text-right">Taxable Value (₹)</th>
                                <th class="text-right">IGST (₹)</th>
                                <th class="text-right">CGST (₹)</th>
                                <th class="text-right">SGST (₹)</th>
                                <th class="text-right">Total Tax (₹)</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td><strong>3.1 Outward Taxable Supplies</strong> (Sales Invoices)</td>
                                <td class="text-right">₹ ${parseFloat(gstr3b.outward_taxable.taxable_val || 0).toFixed(2)}</td>
                                <td class="text-right">₹ ${parseFloat(gstr3b.outward_taxable.igst || 0).toFixed(2)}</td>
                                <td class="text-right">₹ ${parseFloat(gstr3b.outward_taxable.cgst || 0).toFixed(2)}</td>
                                <td class="text-right">₹ ${parseFloat(gstr3b.outward_taxable.sgst || 0).toFixed(2)}</td>
                                <td class="text-right"><strong>₹ ${totalOutputTax.toFixed(2)}</strong></td>
                            </tr>
                            <tr>
                                <td><strong>4. Eligible ITC</strong> (Input Tax Credit from Purchases)</td>
                                <td class="text-right">₹ ${parseFloat(gstr3b.eligible_itc.taxable_val || 0).toFixed(2)}</td>
                                <td class="text-right">₹ ${parseFloat(gstr3b.eligible_itc.igst || 0).toFixed(2)}</td>
                                <td class="text-right">₹ ${parseFloat(gstr3b.eligible_itc.cgst || 0).toFixed(2)}</td>
                                <td class="text-right">₹ ${parseFloat(gstr3b.eligible_itc.sgst || 0).toFixed(2)}</td>
                                <td class="text-right"><strong style="color:green;">₹ ${totalItc.toFixed(2)}</strong></td>
                            </tr>
                            <tr style="background: #f0fdf4; font-weight: bold; font-size: 1.05rem;">
                                <td><strong>Net Cash GST Liability Payable to Govt</strong></td>
                                <td class="text-right">-</td>
                                <td class="text-right">₹ ${parseFloat(gstr3b.net_gst_payable.igst || 0).toFixed(2)}</td>
                                <td class="text-right">₹ ${parseFloat(gstr3b.net_gst_payable.cgst || 0).toFixed(2)}</td>
                                <td class="text-right">₹ ${parseFloat(gstr3b.net_gst_payable.sgst || 0).toFixed(2)}</td>
                                <td class="text-right" style="color:#059669;">₹ ${parseFloat(gstr3b.net_gst_payable.total || 0).toFixed(2)}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            ` : `
                <!-- COMPOSITION SCHEME SECTION (CMP-08) -->
                <div class="card-table" style="padding: 24px;">
                    <div style="border-bottom: 2px solid #4f46e5; padding-bottom: 10px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center;">
                        <h4 style="color: #4f46e5; margin: 0; font-size: 1.15rem;">
                            🔰 Form CMP-08: Statement for Payment of Self-Assessed Tax
                        </h4>
                        <span class="badge" style="background: #e0e7ff; color: #3730a3; font-size: 0.8rem;">Quarterly Composition Return</span>
                    </div>

                    <table class="custom-table" style="font-size: 0.95rem;">
                        <thead>
                            <tr>
                                <th>Details of Outward Supplies & Tax Liability</th>
                                <th class="text-right">Taxable Turnover (₹)</th>
                                <th class="text-right">Composition Rate</th>
                                <th class="text-right">Central Tax CGST (₹)</th>
                                <th class="text-right">State Tax SGST (₹)</th>
                                <th class="text-right">Total Tax Payable (₹)</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td><strong>1. Outward Supplies (Including exempt turnover)</strong></td>
                                <td class="text-right">₹ ${parseFloat(cmp08.outward_taxable_value || 0).toFixed(2)}</td>
                                <td class="text-right"><span class="badge" style="background:#e0e7ff; color:#3730a3;">${cmp08.composition_rate || 1}%</span></td>
                                <td class="text-right">₹ ${parseFloat(cmp08.cgst || 0).toFixed(2)}</td>
                                <td class="text-right">₹ ${parseFloat(cmp08.sgst || 0).toFixed(2)}</td>
                                <td class="text-right"><strong style="color:#2563eb;">₹ ${parseFloat(cmp08.tax_payable || 0).toFixed(2)}</strong></td>
                            </tr>
                            <tr>
                                <td><strong>2. Inward supplies attracting reverse charge (RCM)</strong></td>
                                <td class="text-right">₹ ${parseFloat(cmp08.reverse_charge_taxable || 0).toFixed(2)}</td>
                                <td class="text-right">-</td>
                                <td class="text-right">₹ 0.00</td>
                                <td class="text-right">₹ 0.00</td>
                                <td class="text-right">₹ 0.00</td>
                            </tr>
                            <tr style="background: #f0fdf4; font-weight: bold; font-size: 1.05rem;">
                                <td><strong>Net Tax Liability Payable for the Quarter</strong></td>
                                <td class="text-right">₹ ${parseFloat(cmp08.outward_taxable_value || 0).toFixed(2)}</td>
                                <td class="text-right">-</td>
                                <td class="text-right">₹ ${parseFloat(cmp08.cgst || 0).toFixed(2)}</td>
                                <td class="text-right">₹ ${parseFloat(cmp08.sgst || 0).toFixed(2)}</td>
                                <td class="text-right" style="color:#059669;">₹ ${parseFloat(cmp08.tax_payable || 0).toFixed(2)}</td>
                            </tr>
                        </tbody>
                    </table>

                    <!-- Step-by-Step Filing Guide for GST Portal -->
                    <div style="margin-top: 24px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px;">
                        <h5 style="margin: 0 0 10px 0; color: #1e1b4b; font-size: 0.95rem;">🌐 Step-by-Step: How to File Form CMP-08 on Official GST Portal (gst.gov.in)</h5>
                        <ol style="margin: 0; padding-left: 18px; font-size: 0.85rem; color: #334155; line-height: 1.6;">
                            <li>Log in to official GST Portal (<strong>services.gst.gov.in</strong>) &rarr; Go to <strong>Services &rarr; Returns &rarr; Returns Dashboard</strong>.</li>
                            <li>Select Financial Year & Quarter &rarr; Click <strong>Form CMP-08 (Prepare Online)</strong>.</li>
                            <li>In Table 1 (Outward Supplies), enter your Total Turnover: <strong>₹ ${parseFloat(cmp08.outward_taxable_value || 0).toFixed(2)}</strong>.</li>
                            <li>The portal auto-calculates 1% Composition Tax: CGST <strong>₹ ${parseFloat(cmp08.cgst || 0).toFixed(2)}</strong> + SGST <strong>₹ ${parseFloat(cmp08.sgst || 0).toFixed(2)}</strong> (Total: <strong>₹ ${parseFloat(cmp08.tax_payable || 0).toFixed(2)}</strong>).</li>
                            <li>Click <strong>Save &rarr; Proceed to File &rarr; Sign with EVC / OTP</strong> to complete quarterly filing.</li>
                        </ol>
                    </div>
                </div>
            `}
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async changeGstScheme(scheme) {
        const fd = new FormData();
        fd.append('gst_scheme', scheme);
        await fetch('api/api.php?action=update_gst_scheme', { method: 'POST', body: fd });
        this.loadGstReports(scheme);
    },

    // -------------------------------------------------------------------
    // 6 SPECIFIC PDF GST REPORTS (GST TAX, TAX RATE, GSTR1, GSTR3B, GSTR9, HSN SALE)
    // -------------------------------------------------------------------

    async loadGstTaxReportView(startDate = null, endDate = null) {
        const start = startDate || `${new Date().getFullYear()}-08-01`;
        const end = endDate || new Date().toISOString().split('T')[0];

        const res = await fetch(`api/api.php?action=get_gst_tax_report&start_date=${start}&end_date=${end}`);
        const data = (await res.json()).data || { report_data: [] };
        const list = data.report_data || [];

        let totalSaleTax = 0;
        let totalPurchaseTax = 0;
        list.forEach(r => {
            totalSaleTax += parseFloat(r.sale_tax || 0);
            totalPurchaseTax += parseFloat(r.purchase_tax || 0);
        });

        const formatDate = (dStr) => {
            if (!dStr) return '';
            const pts = dStr.split('-');
            return pts.length === 3 ? `${pts[2]}/${pts[1]}/${pts[0]}` : dStr;
        };

        const html = `
            <div class="card-table" style="padding: 24px; background: #ffffff; max-width: 1000px; margin: auto;">
                <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px;">
                    <div style="display: flex; gap: 10px; align-items: center;">
                        <label class="form-label" style="margin: 0; font-weight: 600;">From:</label>
                        <input type="date" id="rep-start-date" class="form-control" value="${start}" style="width: 150px;">
                        <label class="form-label" style="margin: 0; font-weight: 600;">To:</label>
                        <input type="date" id="rep-end-date" class="form-control" value="${end}" style="width: 150px;">
                        <button onclick="App.loadGstTaxReportView(document.getElementById('rep-start-date').value, document.getElementById('rep-end-date').value)" class="btn btn-primary">Filter Report</button>
                    </div>
                    <button onclick="window.print()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-print"></i> Print / Download PDF</button>
                </div>

                <div style="text-align: center; margin-bottom: 24px;">
                    <h2 style="margin: 0; font-size: 1.8rem; font-weight: 800; text-decoration: underline; color: #000;">GST Tax Report</h2>
                    <h3 style="margin-top: 10px; font-size: 1.2rem; font-weight: 700; color: #000;">Duration: From ${formatDate(start)} to ${formatDate(end)}</h3>
                </div>

                <table class="custom-table" style="width: 100%; border-collapse: collapse; font-size: 0.95rem; font-family: sans-serif;">
                    <thead>
                        <tr style="background-color: #d1d5db; color: #000;">
                            <th style="padding: 10px; text-align: left; font-weight: bold; border: none;">Party Name</th>
                            <th style="padding: 10px; text-align: right; font-weight: bold; border: none;">Sale Tax</th>
                            <th style="padding: 10px; text-align: right; font-weight: bold; border: none;">Purchase/Expense Tax</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${list.length === 0 ? '<tr><td colspan="3" style="text-align:center; padding: 20px;">No tax records found for selected period.</td></tr>' :
                        list.map(r => `
                            <tr style="border-bottom: 1px solid #e5e7eb;">
                                <td style="padding: 10px;">${r.party_name}</td>
                                <td style="padding: 10px; text-align: right;">₹ ${parseFloat(r.sale_tax || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                <td style="padding: 10px; text-align: right;">₹ ${parseFloat(r.purchase_tax || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                            </tr>
                        `).join('')}
                        <tr style="background-color: #d1d5db; font-weight: bold; color: #000;">
                            <td style="padding: 10px;">Total</td>
                            <td style="padding: 10px; text-align: right;">₹ ${totalSaleTax.toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                            <td style="padding: 10px; text-align: right;">₹ ${totalPurchaseTax.toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async loadGstTaxRateReportView(startDate = null, endDate = null) {
        const start = startDate || `${new Date().getFullYear()}-08-01`;
        const end = endDate || new Date().toISOString().split('T')[0];

        const res = await fetch(`api/api.php?action=get_gst_tax_rate_report&start_date=${start}&end_date=${end}`);
        const data = (await res.json()).data || { report_data: [] };
        const list = data.report_data || [];

        let totalTaxIn = 0;
        let totalTaxOut = 0;
        list.forEach(r => {
            totalTaxIn += parseFloat(r.tax_in || 0);
            totalTaxOut += parseFloat(r.tax_out || 0);
        });

        const formatDate = (dStr) => {
            if (!dStr) return '';
            const pts = dStr.split('-');
            return pts.length === 3 ? `${pts[2]}/${pts[1]}/${pts[0]}` : dStr;
        };

        const html = `
            <div class="card-table" style="padding: 24px; background: #ffffff; max-width: 1000px; margin: auto;">
                <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px;">
                    <div style="display: flex; gap: 10px; align-items: center;">
                        <label class="form-label" style="margin: 0; font-weight: 600;">From:</label>
                        <input type="date" id="rate-start-date" class="form-control" value="${start}" style="width: 150px;">
                        <label class="form-label" style="margin: 0; font-weight: 600;">To:</label>
                        <input type="date" id="rate-end-date" class="form-control" value="${end}" style="width: 150px;">
                        <button onclick="App.loadGstTaxRateReportView(document.getElementById('rate-start-date').value, document.getElementById('rate-end-date').value)" class="btn btn-primary">Filter Report</button>
                    </div>
                    <button onclick="window.print()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-print"></i> Print / Download PDF</button>
                </div>

                <div style="text-align: center; margin-bottom: 24px;">
                    <h2 style="margin: 0; font-size: 1.8rem; font-weight: 800; text-decoration: underline; color: #000;">GST Tax Rate Report</h2>
                    <h3 style="margin-top: 10px; font-size: 1.2rem; font-weight: 700; color: #000;">Duration: From ${formatDate(start)} to ${formatDate(end)}</h3>
                </div>

                <table class="custom-table" style="width: 100%; border-collapse: collapse; font-size: 0.9rem; font-family: sans-serif;">
                    <thead>
                        <tr style="background-color: #d1d5db; color: #000;">
                            <th style="padding: 10px; text-align: left; font-weight: bold;">Tax Name</th>
                            <th style="padding: 10px; text-align: center; font-weight: bold;">Tax Percent</th>
                            <th style="padding: 10px; text-align: right; font-weight: bold;">Taxable Sale Amount</th>
                            <th style="padding: 10px; text-align: right; font-weight: bold;">Tax In</th>
                            <th style="padding: 10px; text-align: right; font-weight: bold;">Taxable Purchase/Expense Amount</th>
                            <th style="padding: 10px; text-align: right; font-weight: bold;">Tax Out</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${list.length === 0 ? '<tr><td colspan="6" style="text-align:center; padding: 20px;">No tax rate records found for selected period.</td></tr>' :
                        list.map(r => `
                            <tr style="border-bottom: 1px solid #e5e7eb;">
                                <td style="padding: 10px;">${r.tax_name}</td>
                                <td style="padding: 10px; text-align: center;">${r.tax_percent}</td>
                                <td style="padding: 10px; text-align: right;">₹ ${parseFloat(r.taxable_sale_amount || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                <td style="padding: 10px; text-align: right;">₹ ${parseFloat(r.tax_in || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                <td style="padding: 10px; text-align: right;">₹ ${parseFloat(r.taxable_purchase_amount || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                <td style="padding: 10px; text-align: right;">₹ ${parseFloat(r.tax_out || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                            </tr>
                        `).join('')}
                        <tr style="background-color: #d1d5db; font-weight: bold; color: #000;">
                            <td colspan="3" style="padding: 10px;">Total</td>
                            <td style="padding: 10px; text-align: right;">₹ ${totalTaxIn.toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                            <td style="padding: 10px; text-align: right;">-</td>
                            <td style="padding: 10px; text-align: right;">₹ ${totalTaxOut.toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async loadGstr1ReportView(startDate = null, endDate = null) {
        const start = startDate || `${new Date().getFullYear()}-08-01`;
        const end = endDate || new Date().toISOString().split('T')[0];

        const res = await fetch(`api/api.php?action=get_gstr1_report&start_date=${start}&end_date=${end}`);
        const data = (await res.json()).data || {};
        const biz = data.business || {};
        const sales = data.sales || [];
        const returns = data.returns || [];

        const html = `
            <div class="card-table" style="padding: 24px; background: #ffffff; max-width: 1100px; margin: auto;">
                <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px;">
                    <div style="display: flex; gap: 10px; align-items: center;">
                        <label class="form-label" style="margin: 0; font-weight: 600;">From:</label>
                        <input type="date" id="gstr1-start-date" class="form-control" value="${start}" style="width: 150px;">
                        <label class="form-label" style="margin: 0; font-weight: 600;">To:</label>
                        <input type="date" id="gstr1-end-date" class="form-control" value="${end}" style="width: 150px;">
                        <button onclick="App.loadGstr1ReportView(document.getElementById('gstr1-start-date').value, document.getElementById('gstr1-end-date').value)" class="btn btn-primary">Filter Report</button>
                    </div>
                    <button onclick="window.print()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-print"></i> Print / Download PDF</button>
                </div>

                <div style="text-align: center; margin-bottom: 20px;">
                    <h2 style="margin: 0; font-size: 2rem; font-weight: 800; text-decoration: underline; color: #000;">GSTR1 Report</h2>
                </div>

                <div style="display: flex; justify-content: flex-end; margin-bottom: 8px;">
                    <table style="border-collapse: collapse; border: 1px solid #000; font-size: 0.9rem;">
                        <tr><td style="padding: 4px 12px; border: 1px solid #000; font-weight: bold;">Period</td><td style="padding: 4px 12px; border: 1px solid #000;">${data.period || 'August 2026'}</td></tr>
                    </table>
                </div>

                <table style="width: 100%; border-collapse: collapse; border: 1px solid #000; margin-bottom: 24px; font-size: 0.88rem;">
                    <tr><td style="padding: 6px 10px; border: 1px solid #000; font-weight: bold; width: 45%;">1. GSTIN</td><td style="padding: 6px 10px; border: 1px solid #000;">${biz.gstin || '-'}</td></tr>
                    <tr><td style="padding: 6px 10px; border: 1px solid #000; font-weight: bold;">2.a Legal name of the registered person</td><td style="padding: 6px 10px; border: 1px solid #000;">${biz.legal_name || biz.business_name || '-'}</td></tr>
                    <tr><td style="padding: 6px 10px; border: 1px solid #000; font-weight: bold;">2.b Trade name, if any</td><td style="padding: 6px 10px; border: 1px solid #000;">${biz.business_name || '-'}</td></tr>
                    <tr><td style="padding: 6px 10px; border: 1px solid #000; font-weight: bold;">3.a Aggregate Turnover in the preceeding Financial Year</td><td style="padding: 6px 10px; border: 1px solid #000;">-</td></tr>
                    <tr><td style="padding: 6px 10px; border: 1px solid #000; font-weight: bold;">3.b Aggregate Turnover, April to June 2017</td><td style="padding: 6px 10px; border: 1px solid #000;">-</td></tr>
                </table>

                <h3 style="text-align: center; font-size: 1.4rem; font-weight: 800; margin-bottom: 12px; text-decoration: underline;">Sale</h3>
                <table style="width: 100%; border-collapse: collapse; border: 1px solid #000; font-size: 0.8rem; margin-bottom: 30px;">
                    <thead>
                        <tr style="background: #f8fafc;">
                            <th rowspan="2" style="border: 1px solid #000; padding: 6px;">GSTIN/ UIN</th>
                            <th colspan="3" style="border: 1px solid #000; padding: 6px; text-align: center;">Invoice details</th>
                            <th rowspan="2" style="border: 1px solid #000; padding: 6px;">Rate</th>
                            <th rowspan="2" style="border: 1px solid #000; padding: 6px;">Cess Rate</th>
                            <th rowspan="2" style="border: 1px solid #000; padding: 6px;">Taxable value</th>
                            <th colspan="4" style="border: 1px solid #000; padding: 6px; text-align: center;">Amount</th>
                            <th rowspan="2" style="border: 1px solid #000; padding: 6px;">Place of Supply(Name of State)</th>
                        </tr>
                        <tr style="background: #f8fafc;">
                            <th style="border: 1px solid #000; padding: 4px;">No.</th>
                            <th style="border: 1px solid #000; padding: 4px;">Date</th>
                            <th style="border: 1px solid #000; padding: 4px;">Value</th>
                            <th style="border: 1px solid #000; padding: 4px;">Integrated Tax</th>
                            <th style="border: 1px solid #000; padding: 4px;">Central Tax</th>
                            <th style="border: 1px solid #000; padding: 4px;">State/UT Tax</th>
                            <th style="border: 1px solid #000; padding: 4px;">Cess</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${sales.length === 0 ? '<tr><td colspan="12" style="text-align:center; padding: 12px; border:1px solid #000;">No sale records found.</td></tr>' :
                        sales.map(s => `
                            <tr>
                                <td style="border: 1px solid #000; padding: 6px;">${s.gstin || 'URP'}</td>
                                <td style="border: 1px solid #000; padding: 6px;">${s.invoice_no}</td>
                                <td style="border: 1px solid #000; padding: 6px;">${s.invoice_date}</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: right;">${parseFloat(s.grand_total).toFixed(2)}</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: center;">18</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: center;">0</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: right;">${parseFloat(s.taxable_value).toFixed(2)}</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: right;">${parseFloat(s.igst_amount || 0).toFixed(2)}</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: right;">${parseFloat(s.cgst_amount || 0).toFixed(2)}</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: right;">${parseFloat(s.sgst_amount || 0).toFixed(2)}</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: right;">0</td>
                                <td style="border: 1px solid #000; padding: 6px;">${s.place_of_supply || 'Assam'}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>

                <h3 style="text-align: center; font-size: 1.4rem; font-weight: 800; margin-bottom: 12px; text-decoration: underline;">Sale return</h3>
                <table style="width: 100%; border-collapse: collapse; border: 1px solid #000; font-size: 0.8rem;">
                    <thead>
                        <tr style="background: #f8fafc;">
                            <th rowspan="2" style="border: 1px solid #000; padding: 6px;">GSTIN/ UIN</th>
                            <th colspan="4" style="border: 1px solid #000; padding: 6px; text-align: center;">Cr. Note details</th>
                            <th rowspan="2" style="border: 1px solid #000; padding: 6px;">Value</th>
                            <th rowspan="2" style="border: 1px solid #000; padding: 6px;">Rate</th>
                            <th rowspan="2" style="border: 1px solid #000; padding: 6px;">Cess Rate</th>
                            <th rowspan="2" style="border: 1px solid #000; padding: 6px;">Taxable value</th>
                            <th colspan="4" style="border: 1px solid #000; padding: 6px; text-align: center;">Amount</th>
                            <th rowspan="2" style="border: 1px solid #000; padding: 6px;">Place of Supply(Name of State)</th>
                        </tr>
                        <tr style="background: #f8fafc;">
                            <th style="border: 1px solid #000; padding: 4px;">Invoice No.</th>
                            <th style="border: 1px solid #000; padding: 4px;">Invoice Date</th>
                            <th style="border: 1px solid #000; padding: 4px;">Return No.</th>
                            <th style="border: 1px solid #000; padding: 4px;">Return Date</th>
                            <th style="border: 1px solid #000; padding: 4px;">Integrated Tax</th>
                            <th style="border: 1px solid #000; padding: 4px;">Central Tax</th>
                            <th style="border: 1px solid #000; padding: 4px;">State/UT Tax</th>
                            <th style="border: 1px solid #000; padding: 4px;">Cess</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${returns.length === 0 ? '<tr><td colspan="14" style="text-align:center; padding: 12px; border:1px solid #000;">Total: 0</td></tr>' :
                        returns.map(r => `
                            <tr>
                                <td style="border: 1px solid #000; padding: 6px;">${r.gstin || 'URP'}</td>
                                <td style="border: 1px solid #000; padding: 6px;">-</td>
                                <td style="border: 1px solid #000; padding: 6px;">-</td>
                                <td style="border: 1px solid #000; padding: 6px;">${r.return_no}</td>
                                <td style="border: 1px solid #000; padding: 6px;">${r.return_date}</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: right;">${parseFloat(r.grand_total).toFixed(2)}</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: center;">18</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: center;">0</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: right;">${parseFloat(r.taxable_value).toFixed(2)}</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: right;">${parseFloat(r.igst_amount || 0).toFixed(2)}</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: right;">${parseFloat(r.cgst_amount || 0).toFixed(2)}</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: right;">${parseFloat(r.sgst_amount || 0).toFixed(2)}</td>
                                <td style="border: 1px solid #000; padding: 6px; text-align: right;">0</td>
                                <td style="border: 1px solid #000; padding: 6px;">Assam</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async loadGstr3bReportView(startDate = null, endDate = null) {
        const start = startDate || `${new Date().getFullYear()}-08-01`;
        const end = endDate || new Date().toISOString().split('T')[0];

        const res = await fetch(`api/api.php?action=get_gstr3b_report&start_date=${start}&end_date=${end}`);
        const data = (await res.json()).data || {};
        const out = data.outward || {};
        const itc = data.itc || {};

        const html = `
            <div class="card-table" style="padding: 24px; background: #ffffff; max-width: 1050px; margin: auto;">
                <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px;">
                    <div style="display: flex; gap: 10px; align-items: center;">
                        <label class="form-label" style="margin: 0; font-weight: 600;">From:</label>
                        <input type="date" id="gstr3b-start-date" class="form-control" value="${start}" style="width: 150px;">
                        <label class="form-label" style="margin: 0; font-weight: 600;">To:</label>
                        <input type="date" id="gstr3b-end-date" class="form-control" value="${end}" style="width: 150px;">
                        <button onclick="App.loadGstr3bReportView(document.getElementById('gstr3b-start-date').value, document.getElementById('gstr3b-end-date').value)" class="btn btn-primary">Filter Report</button>
                    </div>
                    <button onclick="window.print()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-print"></i> Print / Download PDF</button>
                </div>

                <div style="text-align: center; margin-bottom: 24px;">
                    <h2 style="margin: 0; font-size: 1.8rem; font-weight: 800; text-decoration: underline; color: #000;">GSTR 3B Report (${data.period || 'Aug-2026'})</h2>
                </div>

                <h4 style="font-size: 1rem; color: #000; font-weight: bold; margin-bottom: 8px;">1. Details of outward supplies and inward supplies liable to reverse charge</h4>
                <table class="custom-table" style="width: 100%; border-collapse: collapse; font-size: 0.85rem; margin-bottom: 24px; border: 1px solid #cbd5e1;">
                    <thead>
                        <tr style="background: #e5e7eb; color: #000;">
                            <th style="padding: 8px; text-align: left;">Nature of supplies</th>
                            <th style="padding: 8px; text-align: right;">Total taxable value</th>
                            <th style="padding: 8px; text-align: right;">Integrated Tax</th>
                            <th style="padding: 8px; text-align: right;">Central Tax</th>
                            <th style="padding: 8px; text-align: right;">State/UT Tax</th>
                            <th style="padding: 8px; text-align: right;">Cess</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>Outward taxable supplies (other than zero rated, nil rated and exempted)</td><td class="text-right">${parseFloat(out.taxable||0).toFixed(2)}</td><td class="text-right">${parseFloat(out.igst||0).toFixed(2)}</td><td class="text-right">${parseFloat(out.cgst||0).toFixed(2)}</td><td class="text-right">${parseFloat(out.sgst||0).toFixed(2)}</td><td class="text-right">${parseFloat(out.cess||0).toFixed(2)}</td></tr>
                        <tr><td>Outward taxable supplies (zero rated)</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td></tr>
                        <tr><td>Other outward supplies (nil rated, exempted)</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td></tr>
                        <tr><td>Inward supplies (liable to reverse charge)</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td></tr>
                        <tr><td>Non-GST outward supplies</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td></tr>
                    </tbody>
                </table>

                <h4 style="font-size: 1rem; color: #000; font-weight: bold; margin-bottom: 8px;">2. Details of inter-State supplies made to unregistered persons, composition dealer and UIN holders</h4>
                <table class="custom-table" style="width: 100%; border-collapse: collapse; font-size: 0.85rem; margin-bottom: 24px; border: 1px solid #cbd5e1;">
                    <thead>
                        <tr style="background: #e5e7eb; color: #000;">
                            <th rowspan="2" style="padding: 8px;">Place of supply (State/UT)</th>
                            <th colspan="2" style="padding: 8px; text-align: center;">Supplies made to unregistered persons</th>
                            <th colspan="2" style="padding: 8px; text-align: center;">Supplies made to composition taxable persons</th>
                            <th colspan="2" style="padding: 8px; text-align: center;">Supplies made to UIN holders</th>
                        </tr>
                        <tr style="background: #e5e7eb; color: #000;">
                            <th style="padding: 6px; text-align: right;">Total taxable value</th><th style="padding: 6px; text-align: right;">Amount of integrated tax</th>
                            <th style="padding: 6px; text-align: right;">Total taxable value</th><th style="padding: 6px; text-align: right;">Amount of integrated tax</th>
                            <th style="padding: 6px; text-align: right;">Total taxable value</th><th style="padding: 6px; text-align: right;">Amount of integrated tax</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>Assam</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td></tr>
                    </tbody>
                </table>

                <h4 style="font-size: 1rem; color: #000; font-weight: bold; margin-bottom: 8px;">3. Details of eligible Input Tax Credit</h4>
                <table class="custom-table" style="width: 100%; border-collapse: collapse; font-size: 0.85rem; margin-bottom: 24px; border: 1px solid #cbd5e1;">
                    <thead>
                        <tr style="background: #e5e7eb; color: #000;">
                            <th style="padding: 8px; text-align: left;">Details</th>
                            <th style="padding: 8px; text-align: right;">Integrated Tax</th>
                            <th style="padding: 8px; text-align: right;">Central Tax</th>
                            <th style="padding: 8px; text-align: right;">State/UT Tax</th>
                            <th style="padding: 8px; text-align: right;">Cess</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr style="font-weight: bold; background: #f8fafc;"><td colspan="5">(A) ITC Available (whether in full or part)</td></tr>
                        <tr><td>(1) Import of goods</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td></tr>
                        <tr><td>(2) Import of services</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td></tr>
                        <tr><td>(3) Inward supplies liable to reverse charge</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td></tr>
                        <tr><td>(4) Inward supplies from ISD</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td><td class="text-right">0.00</td></tr>
                        <tr><td>(5) All other ITC</td><td class="text-right">${parseFloat(itc.igst||0).toFixed(2)}</td><td class="text-right">${parseFloat(itc.cgst||0).toFixed(2)}</td><td class="text-right">${parseFloat(itc.sgst||0).toFixed(2)}</td><td class="text-right">${parseFloat(itc.cess||0).toFixed(2)}</td></tr>
                    </tbody>
                </table>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async loadGstr9ReportView() {
        const res = await fetch(`api/api.php?action=get_gstr9_report`);
        const data = (await res.json()).data || {};
        const biz = data.business || {};
        const out = data.outward || {};

        const html = `
            <div class="card-table" style="padding: 24px; background: #ffffff; max-width: 1050px; margin: auto;">
                <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px;">
                    <strong style="font-size: 1.1rem;">GSTR-9 Annual Return Summary</strong>
                    <button onclick="window.print()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-print"></i> Print / Download PDF</button>
                </div>

                <div style="text-align: center; margin-bottom: 24px;">
                    <h2 style="margin: 0; font-size: 2rem; font-weight: 800; text-decoration: underline; color: #000;">GSTR-9</h2>
                    <p style="margin-top: 4px; color: #64748b;">Annual Return under Section 44 of CGST Act</p>
                </div>

                <table style="width: 100%; border-collapse: collapse; border: 1px solid #000; margin-bottom: 24px; font-size: 0.88rem;">
                    <tr style="background: #e5e7eb;"><td style="padding: 6px; font-weight: bold;">Pt. I</td><td colspan="2" style="padding: 6px; font-weight: bold;">Basic Details</td></tr>
                    <tr><td style="padding: 6px; border: 1px solid #000;">1</td><td style="padding: 6px; border: 1px solid #000; font-weight: bold;">Financial Year</td><td style="padding: 6px; border: 1px solid #000;">${data.financial_year || '2025-2026'}</td></tr>
                    <tr><td style="padding: 6px; border: 1px solid #000;">2</td><td style="padding: 6px; border: 1px solid #000; font-weight: bold;">GSTIN</td><td style="padding: 6px; border: 1px solid #000;">${biz.gstin || '-'}</td></tr>
                    <tr><td style="padding: 6px; border: 1px solid #000;">3A</td><td style="padding: 6px; border: 1px solid #000; font-weight: bold;">Legal Name</td><td style="padding: 6px; border: 1px solid #000;">${biz.legal_name || biz.business_name || '-'}</td></tr>
                    <tr><td style="padding: 6px; border: 1px solid #000;">3B</td><td style="padding: 6px; border: 1px solid #000; font-weight: bold;">Trade Name (if any)</td><td style="padding: 6px; border: 1px solid #000;">${biz.business_name || '-'}</td></tr>
                </table>

                <table style="width: 100%; border-collapse: collapse; border: 1px solid #000; font-size: 0.82rem; margin-bottom: 24px;">
                    <thead>
                        <tr style="background: #e5e7eb; color: #000;">
                            <th style="padding: 6px; border: 1px solid #000;">Pt. II</th>
                            <th colspan="5" style="padding: 6px; border: 1px solid #000; text-align: left;">Details of Outward and inward supplies declared during the financial year</th>
                        </tr>
                        <tr style="background: #f8fafc;">
                            <th style="padding: 6px; border: 1px solid #000;">Nature of Supplies</th>
                            <th style="padding: 6px; border: 1px solid #000;">Taxable Value</th>
                            <th style="padding: 6px; border: 1px solid #000;">Central Tax</th>
                            <th style="padding: 6px; border: 1px solid #000;">State Tax / UT Tax</th>
                            <th style="padding: 6px; border: 1px solid #000;">Integrated Tax</th>
                            <th style="padding: 6px; border: 1px solid #000;">Cess</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td style="padding: 6px; border: 1px solid #000;">Supplies made to un-registered persons (B2C)</td><td style="padding: 6px; border: 1px solid #000; text-align: right;">${parseFloat(out.taxable||0).toFixed(2)}</td><td style="padding: 6px; border: 1px solid #000; text-align: right;">${parseFloat(out.cgst||0).toFixed(2)}</td><td style="padding: 6px; border: 1px solid #000; text-align: right;">${parseFloat(out.sgst||0).toFixed(2)}</td><td style="padding: 6px; border: 1px solid #000; text-align: right;">${parseFloat(out.igst||0).toFixed(2)}</td><td style="padding: 6px; border: 1px solid #000; text-align: right;">0.00</td></tr>
                        <tr><td style="padding: 6px; border: 1px solid #000;">Supplies made to registered persons (B2B)</td><td style="padding: 6px; border: 1px solid #000; text-align: right;">0.00</td><td style="padding: 6px; border: 1px solid #000; text-align: right;">0.00</td><td style="padding: 6px; border: 1px solid #000; text-align: right;">0.00</td><td style="padding: 6px; border: 1px solid #000; text-align: right;">0.00</td><td style="padding: 6px; border: 1px solid #000; text-align: right;">0.00</td></tr>
                    </tbody>
                </table>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async loadHsnSaleSummaryReportView(startDate = null, endDate = null) {
        const start = startDate || `${new Date().getFullYear()}-08-01`;
        const end = endDate || new Date().toISOString().split('T')[0];

        const res = await fetch(`api/api.php?action=get_hsn_sale_summary_report&start_date=${start}&end_date=${end}`);
        const data = (await res.json()).data || {};
        const groups = data.hsn_groups || [];

        const formatDate = (dStr) => {
            if (!dStr) return '';
            const pts = dStr.split('-');
            return pts.length === 3 ? `${pts[2]}/${pts[1]}/${pts[0]}` : dStr;
        };

        const html = `
            <div class="card-table" style="padding: 24px; background: #ffffff; max-width: 1100px; margin: auto;">
                <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px;">
                    <div style="display: flex; gap: 10px; align-items: center;">
                        <label class="form-label" style="margin: 0; font-weight: 600;">From:</label>
                        <input type="date" id="hsn-start-date" class="form-control" value="${start}" style="width: 150px;">
                        <label class="form-label" style="margin: 0; font-weight: 600;">To:</label>
                        <input type="date" id="hsn-end-date" class="form-control" value="${end}" style="width: 150px;">
                        <button onclick="App.loadHsnSaleSummaryReportView(document.getElementById('hsn-start-date').value, document.getElementById('hsn-end-date').value)" class="btn btn-primary">Filter Report</button>
                    </div>
                    <button onclick="window.print()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-print"></i> Print / Download PDF</button>
                </div>

                <div style="text-align: center; margin-bottom: 24px;">
                    <h2 style="margin: 0; font-size: 1.8rem; font-weight: 800; text-decoration: underline; color: #000;">HSN Wise Sale Summary Report</h2>
                    <h3 style="margin-top: 10px; font-size: 1.2rem; font-weight: 700; color: #000;">Duration: From ${formatDate(start)} to ${formatDate(end)}</h3>
                </div>

                ${groups.length === 0 ? '<p style="text-align:center; padding: 30px; color:#64748b;">No HSN sales data found for the selected date range.</p>' :
                groups.map(g => `
                    <div style="margin-bottom: 24px;">
                        <table style="width: 100%; border-collapse: collapse; font-size: 0.8rem; border: 1px solid #000;">
                            <thead>
                                <tr style="background: #d1d5db; color: #000; font-weight: bold;">
                                    <th style="padding: 6px; border: 1px solid #000; text-align: left;">HSN</th>
                                    <th style="padding: 6px; border: 1px solid #000; text-align: right;">TOTAL VALUE</th>
                                    <th style="padding: 6px; border: 1px solid #000; text-align: right;">TAXABLE VALUE</th>
                                    <th style="padding: 6px; border: 1px solid #000; text-align: right;">IGST</th>
                                    <th style="padding: 6px; border: 1px solid #000; text-align: right;">CGST</th>
                                    <th style="padding: 6px; border: 1px solid #000; text-align: right;">SGST</th>
                                    <th style="padding: 6px; border: 1px solid #000; text-align: right;">CESS</th>
                                    <th style="padding: 6px; border: 1px solid #000; text-align: right;">ADD. CESS</th>
                                    <th style="padding: 6px; border: 1px solid #000; text-align: right;">FLOOD CESS</th>
                                    <th style="padding: 6px; border: 1px solid #000; text-align: right;">OTHER TAXES</th>
                                </tr>
                                <tr style="background: #ffffff; font-weight: bold;">
                                    <td style="padding: 6px; border: 1px solid #000;">${g.hsn}</td>
                                    <td style="padding: 6px; border: 1px solid #000; text-align: right;">₹ ${parseFloat(g.total_value).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                    <td style="padding: 6px; border: 1px solid #000; text-align: right;">₹ ${parseFloat(g.taxable_value).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                    <td style="padding: 6px; border: 1px solid #000; text-align: right;">₹ ${parseFloat(g.igst).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                    <td style="padding: 6px; border: 1px solid #000; text-align: right;">₹ ${parseFloat(g.cgst).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                    <td style="padding: 6px; border: 1px solid #000; text-align: right;">₹ ${parseFloat(g.sgst).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                    <td style="padding: 6px; border: 1px solid #000; text-align: right;">₹ 0.00</td>
                                    <td style="padding: 6px; border: 1px solid #000; text-align: right;">₹ 0.00</td>
                                    <td style="padding: 6px; border: 1px solid #000; text-align: right;">₹ 0.00</td>
                                    <td style="padding: 6px; border: 1px solid #000; text-align: right;">₹ 0.00</td>
                                </tr>
                            </thead>
                            <tbody>
                                <tr style="background: #f8fafc; font-weight: bold;">
                                    <td style="padding: 4px 6px;">ITEM NAME</td>
                                    <td style="padding: 4px 6px; text-align: center;">QUANTITY</td>
                                    <td style="padding: 4px 6px; text-align: right;">TOTAL VALUE</td>
                                    <td style="padding: 4px 6px; text-align: right;">TAXABLE VALUE</td>
                                    <td style="padding: 4px 6px; text-align: right;">IGST</td>
                                    <td style="padding: 4px 6px; text-align: right;">CGST</td>
                                    <td style="padding: 4px 6px; text-align: right;">SGST</td>
                                    <td style="padding: 4px 6px; text-align: right;">CESS</td>
                                    <td style="padding: 4px 6px; text-align: right;">ADD. CESS</td>
                                    <td style="padding: 4px 6px; text-align: right;">FLOOD CESS</td>
                                </tr>
                                ${g.items.map(it => `
                                    <tr>
                                        <td style="padding: 4px 6px;">${it.item_name}</td>
                                        <td style="padding: 4px 6px; text-align: center;">${it.quantity}</td>
                                        <td style="padding: 4px 6px; text-align: right;">₹ ${parseFloat(it.total_value).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                        <td style="padding: 4px 6px; text-align: right;">₹ ${parseFloat(it.taxable_value).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                        <td style="padding: 4px 6px; text-align: right;">₹ ${parseFloat(it.igst||0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                        <td style="padding: 4px 6px; text-align: right;">₹ ${parseFloat(it.cgst||0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                        <td style="padding: 4px 6px; text-align: right;">₹ ${parseFloat(it.sgst||0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                                        <td style="padding: 4px 6px; text-align: right;">₹ 0.00</td>
                                        <td style="padding: 4px 6px; text-align: right;">₹ 0.00</td>
                                        <td style="padding: 4px 6px; text-align: right;">₹ 0.00</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `).join('')}

                <div style="margin-top: 20px; display: flex; justify-content: space-between; font-weight: bold; font-size: 1rem;">
                    <div>Summary</div>
                    <div>Total Value: ₹ ${parseFloat(data.grand_total_value || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})} &nbsp;&nbsp;&nbsp;&nbsp; Total Items : ${data.total_items_count || 0}</div>
                </div>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async loadAccounting() {
        const res1 = await fetch('api/api.php?action=get_profit_loss');
        const pl = (await res1.json()).data || { revenue: 0, cogs: 0, gross_profit: 0, operating_expenses: 0, net_profit: 0 };

        const res2 = await fetch('api/api.php?action=get_balance_sheet');
        const bs = (await res2.json()).data || {
            assets: { cash_and_bank: 0, accounts_receivable: 0, inventory_valuation: 0, total_assets: 0 },
            liabilities: { accounts_payable: 0, total_liabilities: 0 },
            equity: { owner_equity: 0, total_equity: 0 }
        };

        const margin = pl.revenue > 0 ? ((pl.net_profit / pl.revenue) * 100).toFixed(1) : 0;
        const fmt = (num) => '₹ ' + (parseFloat(num) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

        const html = `
            <div style="max-width: 1200px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px;">
                <!-- Header Actions Bar -->
                <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; background: #ffffff; padding: 18px 24px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                    <div>
                        <h3 style="margin: 0; font-size: 1.25rem; font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 10px;">
                            <i class="fa-solid fa-scale-balanced" style="color: #2563eb;"></i> Financial Accounting & Ledger Statements
                        </h3>
                        <p style="margin: 4px 0 0 0; color: #64748b; font-size: 0.85rem;">Real-time double-entry summary, Profit & Loss statement and Balance Sheet position.</p>
                    </div>
                    <div style="display: flex; gap: 10px;">
                        <button onclick="App.loadAccounting()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-arrows-rotate"></i> Refresh</button>
                        <button onclick="window.print()" class="btn btn-primary" style="display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-print"></i> Print Financial Statement</button>
                    </div>
                </div>

                <!-- KPI Cards Grid -->
                <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px;">
                    <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Total Revenue / Inflow</span>
                            <span style="width: 32px; height: 32px; border-radius: 8px; background: #eff6ff; color: #2563eb; display: flex; align-items: center; justify-content: center; font-size: 0.9rem;"><i class="fa-solid fa-chart-line"></i></span>
                        </div>
                        <div style="font-size: 1.35rem; font-weight: 800; color: #0f172a;">${fmt(pl.revenue)}</div>
                        <span style="font-size: 0.75rem; color: #10b981; font-weight: 600;"><i class="fa-solid fa-arrow-trend-up"></i> Invoices + Accounting Income</span>
                    </div>

                    <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Direct & Operating Costs</span>
                            <span style="width: 32px; height: 32px; border-radius: 8px; background: #fef2f2; color: #ef4444; display: flex; align-items: center; justify-content: center; font-size: 0.9rem;"><i class="fa-solid fa-receipt"></i></span>
                        </div>
                        <div style="font-size: 1.35rem; font-weight: 800; color: #0f172a;">${fmt(pl.cogs + pl.operating_expenses)}</div>
                        <span style="font-size: 0.75rem; color: #ef4444; font-weight: 600;"><i class="fa-solid fa-arrow-trend-down"></i> COGS + Account Expenses</span>
                    </div>

                    <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Net Profit</span>
                            <span style="width: 32px; height: 32px; border-radius: 8px; background: #ecfdf5; color: #10b981; display: flex; align-items: center; justify-content: center; font-size: 0.9rem;"><i class="fa-solid fa-sack-dollar"></i></span>
                        </div>
                        <div style="font-size: 1.35rem; font-weight: 800; color: ${pl.net_profit >= 0 ? '#10b981' : '#ef4444'};">${fmt(pl.net_profit)}</div>
                        <span style="font-size: 0.75rem; font-weight: 600; color: ${pl.net_profit >= 0 ? '#10b981' : '#ef4444'};">${margin}% Net Margin</span>
                    </div>

                    <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Owner Equity</span>
                            <span style="width: 32px; height: 32px; border-radius: 8px; background: #f0fdf4; color: #15803d; display: flex; align-items: center; justify-content: center; font-size: 0.9rem;"><i class="fa-solid fa-vault"></i></span>
                        </div>
                        <div style="font-size: 1.35rem; font-weight: 800; color: #0f172a;">${fmt(bs.equity.total_equity || bs.equity.owner_equity || 0)}</div>
                        <span style="font-size: 0.75rem; color: #64748b; font-weight: 600;">Assets - Liabilities</span>
                    </div>
                </div>

                <!-- Statements Grid -->
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px;">
                    <!-- Profit & Loss Card -->
                    <div style="background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); overflow: hidden;">
                        <div style="background: #f8fafc; padding: 16px 20px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center;">
                            <h4 style="margin: 0; font-size: 1.05rem; font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 8px;">
                                <i class="fa-solid fa-file-invoice" style="color: #2563eb;"></i> Profit & Loss Statement
                            </h4>
                            <span class="badge" style="background: #dbeafe; color: #1e40af;">FY 2026-27</span>
                        </div>
                        <div style="padding: 20px;">
                            <table class="custom-table" style="width: 100%; border-collapse: collapse; font-size: 0.88rem;">
                                <thead>
                                    <tr style="border-bottom: 2px solid #e2e8f0; text-align: left; color: #64748b;">
                                        <th style="padding: 8px 12px;">Particulars</th>
                                        <th style="padding: 8px 12px; text-align: right;">Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr>
                                        <td style="padding: 8px 12px; font-weight: 600; color: #1e293b;">Gross Invoiced Sales Revenue</td>
                                        <td style="padding: 8px 12px; text-align: right; color: #0f172a;">${fmt(pl.invoice_revenue || 0)}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 12px; font-weight: 600; color: #1e293b;">Accounting Direct & Indirect Income</td>
                                        <td style="padding: 8px 12px; text-align: right; color: #10b981;">+ ${fmt(pl.accounting_income || 0)}</td>
                                    </tr>
                                    <tr style="background: #f8fafc; font-weight: 700; border-top: 1px solid #e2e8f0;">
                                        <td style="padding: 10px 12px; color: #0f172a;">Total Business Revenue</td>
                                        <td style="padding: 10px 12px; text-align: right; color: #059669; font-weight: 700;">${fmt(pl.revenue)}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 10px 12px; color: #64748b; padding-left: 24px;">Less: Direct Costs / Purchases (COGS)</td>
                                        <td style="padding: 10px 12px; text-align: right; color: #ef4444;">- ${fmt(pl.cogs)}</td>
                                    </tr>
                                    <tr style="background: #f8fafc; font-weight: 700; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0;">
                                        <td style="padding: 10px 12px; color: #0f172a;">Gross Profit</td>
                                        <td style="padding: 10px 12px; text-align: right; color: #0f172a;">${fmt(pl.gross_profit)}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 10px 12px; color: #64748b; padding-left: 24px;">Less: Operating & Indirect Expenses (Accounts)</td>
                                        <td style="padding: 10px 12px; text-align: right; color: #ef4444;">- ${fmt(pl.operating_expenses)}</td>
                                    </tr>
                                    <tr style="background: #ecfdf5; font-weight: 800; font-size: 0.98rem; border-top: 2px solid #10b981;">
                                        <td style="padding: 14px 12px; color: #065f46;">NET PROFIT / (LOSS)</td>
                                        <td style="padding: 14px 12px; text-align: right; color: ${pl.net_profit >= 0 ? '#047857' : '#b91c1c'};">${fmt(pl.net_profit)}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <!-- Balance Sheet Card -->
                    <div style="background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); overflow: hidden;">
                        <div style="background: #f8fafc; padding: 16px 20px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center;">
                            <h4 style="margin: 0; font-size: 1.05rem; font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 8px;">
                                <i class="fa-solid fa-building-columns" style="color: #4f46e5;"></i> Balance Sheet Summary
                            </h4>
                            <span class="badge" style="background: #e0e7ff; color: #3730a3;">As on Date</span>
                        </div>
                        <div style="padding: 20px;">
                            <table class="custom-table" style="width: 100%; border-collapse: collapse; font-size: 0.88rem;">
                                <thead>
                                    <tr style="border-bottom: 2px solid #e2e8f0; text-align: left; color: #64748b;">
                                        <th style="padding: 8px 12px;">Asset & Liability Heads</th>
                                        <th style="padding: 8px 12px; text-align: right;">Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr style="background: #f8fafc; font-weight: 700;"><td colspan="2" style="padding: 8px 12px; color: #1e293b;">ASSETS</td></tr>
                                    <tr>
                                        <td style="padding: 8px 12px 8px 24px; color: #64748b;">Cash & Bank Balance</td>
                                        <td style="padding: 8px 12px; text-align: right; font-weight: 600;">${fmt(bs.assets.cash_and_bank || 0)}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 12px 8px 24px; color: #64748b;">Accounts Receivable (Client Dues)</td>
                                        <td style="padding: 8px 12px; text-align: right; font-weight: 600;">${fmt(bs.assets.accounts_receivable || 0)}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 12px 8px 24px; color: #64748b;">Inventory Valuation</td>
                                        <td style="padding: 8px 12px; text-align: right; font-weight: 600;">${fmt(bs.assets.inventory_valuation || 0)}</td>
                                    </tr>
                                    <tr style="border-top: 1px solid #e2e8f0; font-weight: 700;">
                                        <td style="padding: 8px 12px; color: #0f172a;">TOTAL ASSETS</td>
                                        <td style="padding: 8px 12px; text-align: right; color: #2563eb;">${fmt(bs.assets.total_assets || 0)}</td>
                                    </tr>
                                    <tr style="background: #f8fafc; font-weight: 700;"><td colspan="2" style="padding: 8px 12px; color: #1e293b;">LIABILITIES & EQUITY</td></tr>
                                    <tr>
                                        <td style="padding: 8px 12px 8px 24px; color: #64748b;">Accounts Payable (Vendor Dues)</td>
                                        <td style="padding: 8px 12px; text-align: right; font-weight: 600; color: #ef4444;">${fmt(bs.liabilities.accounts_payable || bs.liabilities.total_liabilities || 0)}</td>
                                    </tr>
                                    <tr style="background: #eff6ff; font-weight: 800; font-size: 0.95rem; border-top: 2px solid #2563eb;">
                                        <td style="padding: 12px 12px; color: #1e40af;">OWNER EQUITY (NET WORTH)</td>
                                        <td style="padding: 12px 12px; text-align: right; color: #1d4ed8;">${fmt(bs.equity.total_equity || bs.equity.owner_equity || 0)}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async loadSuppliers() {
        const res = await fetch('api/api.php?action=get_suppliers');
        const suppliers = (await res.json()).data || [];
        document.getElementById('view-container').innerHTML = `
            <div class="card-table">
                <div class="table-header">
                    <h3>Vendors / Suppliers</h3>
                    <button class="btn btn-primary" onclick="App.openSupplierModal()">+ Add Vendor</button>
                </div>
                <table class="custom-table">
                    <thead><tr><th>Name</th><th>Company</th><th>Mobile</th><th>GSTIN</th><th>State</th></tr></thead>
                    <tbody>${suppliers.map(s => `<tr><td><strong>${s.name}</strong></td><td>${s.company_name||'-'}</td><td>${s.mobile||'-'}</td><td>${s.gstin||'URP'}</td><td>${s.state}</td></tr>`).join('')}</tbody>
                </table>
            </div>`;
    },

    async loadPurchases() {
        const res = await fetch('api/api.php?action=get_purchases');
        const purchases = (await res.json()).data || [];
        document.getElementById('view-container').innerHTML = `
            <div class="card-table">
                <div class="table-header">
                    <h3>Vendor Bills</h3>
                    <button class="btn btn-primary" onclick="App.openCreatePurchaseModal()">+ Record Vendor Bill</button>
                </div>
                <table class="custom-table">
                    <thead><tr><th>Bill #</th><th>Date</th><th>Vendor</th><th>Grand Total</th><th>Status</th></tr></thead>
                    <tbody>${purchases.map(p => `<tr><td><strong>${p.purchase_no}</strong></td><td>${p.purchase_date}</td><td>${p.supplier_name}</td><td><strong>₹ ${parseFloat(p.grand_total).toFixed(2)}</strong></td><td><span class="badge">${p.payment_status}</span></td></tr>`).join('')}</tbody>
                </table>
            </div>`;
    },

    async loadAgreements() {
        const res = await fetch('api/api.php?action=get_agreements');
        const list = (await res.json()).data || [];
        document.getElementById('view-container').innerHTML = `
            <div class="card-table">
                <div class="table-header">
                    <div>
                        <h3>📜 Client Software & Web Development Agreements</h3>
                        <p style="color: #64748b; font-size: 0.85rem; margin-top: 4px;">Generate, customize with AI, sign & print legal client contracts</p>
                    </div>
                    <button class="btn btn-primary" onclick="App.navigateTo('create_agreement')">+ Create New Agreement</button>
                </div>
                <table class="custom-table">
                    <thead>
                        <tr>
                            <th>Agreement #</th>
                            <th>Date</th>
                            <th>Client / Party</th>
                            <th>Project Title</th>
                            <th>Total Cost</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${list.length === 0 ? '<tr><td colspan="7" style="text-align:center; padding: 20px; color:#64748b;">No agreements created yet. Click "+ Create New Agreement" to start.</td></tr>' : 
                        list.map(a => `
                            <tr>
                                <td><strong>${a.agreement_no}</strong></td>
                                <td>${a.agreement_date}</td>
                                <td><strong>${a.customer_name}</strong> ${a.company_name ? `<br><small style="color:#64748b;">${a.company_name}</small>` : ''}</td>
                                <td>${a.agreement_title}</td>
                                <td><strong>₹ ${parseFloat(a.total_amount || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</strong></td>
                                <td>
                                    <span class="badge" style="background:${a.status==='Signed'?'#dcfce7':a.status==='Sent'?'#e0e7ff':'#f1f5f9'}; color:${a.status==='Signed'?'#166534':a.status==='Sent'?'#3730a3':'#475569'};">
                                        ${a.status==='Signed' ? '✓ Digitally Signed' : a.status}
                                    </span>
                                    ${a.signed_at ? `<br><small style="color:#16a34a; font-size:0.7rem; font-weight:600;">${a.signed_at.substring(0, 16)}</small>` : ''}
                                </td>
                                <td>
                                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                        <button onclick="App.openAgreementEsignModal(${a.id})" class="btn ${a.status==='Signed'?'btn-outline':'btn-primary'}" style="padding:4px 10px; font-size:0.78rem; ${a.status==='Signed'?'color:#16a34a; border-color:#86efac; background:#f0fdf4;':''}" title="Send or View Digital Signature Link">
                                            ✍️ ${a.status==='Signed'?'E-Sign Details':'Send E-Sign'}
                                        </button>
                                        <button onclick="App.sendAgreementWhatsApp(${a.id})" class="btn btn-outline" style="padding:4px 8px; font-size:0.75rem; color:#15803d; border-color:#86efac; background:#f0fdf4;" title="Send Official WhatsApp Template to ${a.customer_mobile || 'Client'}">
                                            <i class="fa-brands fa-whatsapp"></i> WhatsApp
                                        </button>
                                        <a href="print_agreement.php?id=${a.id}" target="_blank" class="btn btn-outline" style="padding:4px 10px; font-size:0.78rem;">🖨️ Print / PDF</a>
                                        <button onclick="App.loadCreateAgreementView(${a.id})" class="btn btn-outline" style="padding:4px 10px; font-size:0.78rem;">✏️ Edit</button>
                                        <button onclick="App.deleteAgreement(${a.id})" class="btn btn-outline" style="padding:4px 10px; font-size:0.78rem; color:#dc2626; border-color:#fca5a5;">🗑️ Delete</button>
                                    </div>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>`;
    },

    async loadCreateAgreementView(id = null, pipelineCustomerId = null) {
        const cRes = await fetch('api/api.php?action=get_customers');
        const customers = (await cRes.json()).data || [];

        let agr = {
            id: 0,
            customer_id: customers[0]?.id || 0,
            agreement_title: 'School Management Software (ERP) Agreement',
            agreement_date: new Date().toISOString().split('T')[0],
            total_amount: 30000,
            status: 'Draft',
            content: ''
        };

        if (id) {
            const aRes = await fetch('api/api.php?action=get_agreements');
            const list = (await aRes.json()).data || [];
            agr = list.find(a => a.id == id) || agr;
        }

        const html = `
            <div class="card-table" style="padding: 24px; max-width: 1050px; margin: auto;">
                <div style="border-bottom: 2px solid #10a37f; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                    <div>
                        <h3 style="margin: 0; color: #0f172a; display: flex; align-items: center; gap: 8px;">
                            📜 ${id ? 'Edit' : 'Create'} School Management Software Agreement
                            <span style="font-size: 0.72rem; background: #dcfce7; color: #15803d; padding: 2px 8px; border-radius: 9999px; font-weight: 600;">ChatGPT AI Active</span>
                        </h3>
                        <p style="color: #64748b; font-size: 0.85rem; margin-top: 4px;">KKWebmart School ERP Agreement (Default Template). Type any custom instructions to edit via ChatGPT AI.</p>
                    </div>
                    <button onclick="App.navigateTo('agreements')" class="btn btn-outline">⬅️ Back to Agreements</button>
                </div>

                <form id="agreement-form" onsubmit="event.preventDefault(); App.saveAgreement(${id || 0});">
                    <div style="display: grid; grid-template-columns: 2fr 2fr 1fr 1fr; gap: 16px; margin-bottom: 20px;">
                        <div>
                            <label class="form-label" style="font-weight: 600;">Select School / Client *</label>
                            <select id="agr-customer-id" class="form-control" required>
                                ${customers.length === 0 ? '<option value="">-- No Clients Found (Add Client First) --</option>' : 
                                customers.map(c => `<option value="${c.id}" ${c.id == agr.customer_id ? 'selected' : ''}>${c.name} ${c.company_name ? `(${c.company_name})` : ''}</option>`).join('')}
                            </select>
                        </div>
                        <div>
                            <label class="form-label" style="font-weight: 600;">Agreement Document Title</label>
                            <input type="text" id="agr-title" class="form-control" value="${agr.agreement_title}" required>
                        </div>
                        <div>
                            <label class="form-label" style="font-weight: 600;">Agreement Date</label>
                            <input type="date" id="agr-date" class="form-control" value="${agr.agreement_date}" required>
                        </div>
                        <div>
                            <label class="form-label" style="font-weight: 600;">Total Amount (₹)</label>
                            <input type="number" id="agr-amount" class="form-control" value="${agr.total_amount}" required>
                        </div>
                    </div>

                    <!-- AI Generator & Assistant Bar -->
                    <div style="background: linear-gradient(135deg, #064e3b 0%, #065f46 100%); color: white; border-radius: 12px; padding: 18px; margin-bottom: 20px; box-shadow: 0 4px 14px rgba(6, 78, 59, 0.25);">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; flex-wrap: wrap; gap: 8px;">
                            <strong style="font-size: 1rem; display: flex; align-items: center; gap: 8px;">
                                🤖 ChatGPT AI Agreement Editor & Assistant
                            </strong>
                            <button type="button" onclick="App.generateAgreementAi(true)" class="btn" style="background: #10a37f; font-size: 0.82rem; padding: 5px 14px; border-radius: 6px; box-shadow: 0 2px 4px rgba(0,0,0,0.15);">
                                📄 Reset / Load Default KKWebmart ERP Template
                            </button>
                        </div>

                        <!-- Prompt input & Quick Chips -->
                        <div style="display: flex; gap: 10px; margin-bottom: 12px;">
                            <input type="text" id="ai-agreement-prompt" class="form-control" 
                                placeholder="Type changes in English or Hindi (e.g. 'GPS bus tracking add kardo', 'Payment 50% advance', 'Timeline 2 weeks kardo')..." 
                                style="background: rgba(255,255,255,0.98); color: #0f172a; font-size: 0.9rem; font-weight: 500;"
                                onkeydown="if(event.key === 'Enter'){ event.preventDefault(); App.generateAgreementAi(false); }">
                            <button type="button" id="ai-apply-btn" onclick="App.generateAgreementAi(false)" class="btn" style="background: #10b981; white-space: nowrap; padding: 8px 22px; font-weight: 600; display: flex; align-items: center; gap: 6px;">
                                ✨ Apply ChatGPT AI Changes
                            </button>
                        </div>

                        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                            <button type="button" onclick="document.getElementById('ai-agreement-prompt').value='Include GPS Live School Bus & Vehicle Tracking Module in scope of work'; App.generateAgreementAi(false);" class="btn btn-outline" style="background: rgba(255,255,255,0.15); color: white; border-color: rgba(255,255,255,0.3); font-size: 0.78rem; padding: 5px 10px;">🚌 + GPS Bus Tracking</button>
                            <button type="button" onclick="document.getElementById('ai-agreement-prompt').value='Include Biometric and RFID attendance machine integration in scope of work'; App.generateAgreementAi(false);" class="btn btn-outline" style="background: rgba(255,255,255,0.15); color: white; border-color: rgba(255,255,255,0.3); font-size: 0.78rem; padding: 5px 10px;">🕒 + Biometric Attendance</button>
                            <button type="button" onclick="document.getElementById('ai-agreement-prompt').value='Change payment terms to 50% advance and 50% upon successful deployment and initial training'; App.generateAgreementAi(false);" class="btn btn-outline" style="background: rgba(255,255,255,0.15); color: white; border-color: rgba(255,255,255,0.3); font-size: 0.78rem; padding: 5px 10px;">💰 50% Advance Terms</button>
                            <button type="button" onclick="document.getElementById('ai-agreement-prompt').value='Set software setup and configuration timeline to 2 Weeks from advance receipt'; App.generateAgreementAi(false);" class="btn btn-outline" style="background: rgba(255,255,255,0.15); color: white; border-color: rgba(255,255,255,0.3); font-size: 0.78rem; padding: 5px 10px;">⚡ 2 Weeks Timeline</button>
                            <button type="button" onclick="document.getElementById('ai-agreement-prompt').value='Add complete Library Management System module for books cataloging and issue tracking'; App.generateAgreementAi(false);" class="btn btn-outline" style="background: rgba(255,255,255,0.15); color: white; border-color: rgba(255,255,255,0.3); font-size: 0.78rem; padding: 5px 10px;">📚 + Library Module</button>
                            <button type="button" onclick="document.getElementById('ai-agreement-prompt').value='Set Annual Maintenance Contract (AMC) to Based on Hostinger Server Charges with 1 year free maintenance'; App.generateAgreementAi(false);" class="btn btn-outline" style="background: rgba(255,255,255,0.15); color: white; border-color: rgba(255,255,255,0.3); font-size: 0.78rem; padding: 5px 10px;">🛠️ Hostinger Server AMC</button>
                        </div>
                    </div>

                    <!-- Live Content Editor -->
                    <div style="margin-bottom: 20px;">
                        <label class="form-label" style="font-weight: 600; display: flex; justify-content: space-between; align-items: center;">
                            <span>Agreement Clauses & Document Body (Editable)</span>
                            <small style="color: #64748b;">Direct HTML / Text Editor — You can also type & edit directly inside</small>
                        </label>
                        <div id="agr-editor" contenteditable="true" style="min-height: 480px; padding: 24px; border: 1px solid #cbd5e1; border-radius: 8px; background: #ffffff; overflow-y: auto; box-shadow: inset 0 2px 4px rgba(0,0,0,0.03); line-height: 1.7; font-size: 0.95rem;">
                            ${agr.content || '<div style="text-align:center; padding:40px; color:#10a37f; font-weight:bold;">⌛ Loading School Management Software (ERP) Agreement...</div>'}
                        </div>
                    </div>

                    <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #e2e8f0; padding-top: 16px;">
                        <div>
                            <label class="form-label" style="font-weight: 600; margin-right: 8px;">Status:</label>
                            <select id="agr-status" class="form-control" style="width: 140px; display: inline-block;">
                                <option value="Draft" ${agr.status==='Draft'?'selected':''}>Draft</option>
                                <option value="Sent" ${agr.status==='Sent'?'selected':''}>Sent</option>
                                <option value="Signed" ${agr.status==='Signed'?'selected':''}>Signed</option>
                                <option value="Cancelled" ${agr.status==='Cancelled'?'selected':''}>Cancelled</option>
                            </select>
                        </div>

                        <div style="display: flex; gap: 10px;">
                            ${id ? `<a href="print_agreement.php?id=${id}" target="_blank" class="btn btn-outline">🖨️ Print Agreement</a>` : ''}
                            <button type="submit" class="btn btn-primary" style="padding: 10px 28px;">💾 Save Agreement</button>
                        </div>
                    </div>
                </form>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;

        if (pipelineCustomerId) document.getElementById('agr-customer-id').value = pipelineCustomerId;
        if (!agr.content && !id) {
            this.generateAgreementAi(true);
        }
    },

    async generateAgreementAi(isDefaultTemplate = false) {
        const customerId = document.getElementById('agr-customer-id')?.value || 0;
        const amount = document.getElementById('agr-amount')?.value || 30000;
        const promptInput = document.getElementById('ai-agreement-prompt');
        const prompt = isDefaultTemplate ? '' : (promptInput?.value.trim() || '');
        const editor = document.getElementById('agr-editor');
        const applyBtn = document.getElementById('ai-apply-btn');

        if (applyBtn) {
            applyBtn.disabled = true;
            applyBtn.innerHTML = '⌛ Processing...';
        }

        if (editor) {
            editor.innerHTML = '<div style="text-align:center; padding:50px; color:#10a37f; font-weight:bold;"><i class="fa-solid fa-spinner fa-spin fa-2x" style="display:block; margin-bottom:12px;"></i>⌛ ChatGPT AI is drafting & revising School ERP clauses...</div>';
        }

        try {
            const fd = new FormData();
            fd.append('customer_id', customerId);
            fd.append('total_amount', amount);
            fd.append('prompt', prompt);
            fd.append('existing_content', editor ? editor.innerHTML : '');

            const res = await fetch('api/api.php?action=generate_agreement_ai', { method: 'POST', body: fd });
            const json = await res.json();

            if (json.success && editor) {
                editor.innerHTML = json.data.content;
                if (promptInput && !isDefaultTemplate) promptInput.value = '';
                if (typeof this.showToast === 'function') {
                    this.showToast(json.message || 'Agreement updated successfully!', 'success');
                }
            } else if (editor) {
                editor.innerHTML = '<p style="color:#dc2626; padding:20px;">Failed to generate agreement. Please try again.</p>';
                if (typeof this.showToast === 'function') {
                    this.showToast(json.message || 'Error updating agreement', 'error');
                }
            }
        } catch (e) {
            if (editor) {
                editor.innerHTML = '<p style="color:#dc2626; padding:20px;">Network error while contacting AI engine.</p>';
            }
        } finally {
            if (applyBtn) {
                applyBtn.disabled = false;
                applyBtn.innerHTML = '✨ Apply ChatGPT AI Changes';
            }
        }
    },

    async saveAgreement(id = 0) {
        const customerId = document.getElementById('agr-customer-id')?.value;
        const title = document.getElementById('agr-title')?.value.trim();
        const date = document.getElementById('agr-date')?.value;
        const amount = document.getElementById('agr-amount')?.value;
        const status = document.getElementById('agr-status')?.value;
        const editor = document.getElementById('agr-editor');
        const content = editor ? editor.innerHTML.trim() : '';

        if (!customerId || customerId <= 0) {
            alert('Please select a Client/Customer first.');
            return;
        }

        if (!content || content.length < 10) {
            alert('Agreement content cannot be empty.');
            return;
        }

        const fd = new FormData();
        if (id > 0) fd.append('id', id);
        fd.append('customer_id', customerId);
        fd.append('agreement_title', title);
        fd.append('agreement_date', date);
        fd.append('total_amount', amount);
        fd.append('status', status);
        fd.append('content', content);

        const submitAgreement = async (token = '') => {
            if (token) fd.append('admin_security_token', token);
            const res = await fetch('api/api.php?action=save_agreement', { method: 'POST', body: fd });
            const json = await res.json();

            if (json.success) {
                this.showToast(json.message, 'success');
                const savedId = json.data?.id || (id > 0 ? id : 0);
                await this.loadAgreements();
                if (id === 0 && savedId) {
                    if (confirm(json.message + '\n\nDo you want to send the Digital Signature (E-Sign) link to the client via SMS & Email now?')) {
                        this.openAgreementEsignModal(savedId);
                        return;
                    }
                }
                this.navigateTo('agreements');
            } else {
                alert(json.message);
            }
        };

        if (id > 0) {
            this.requireAdminOtp(`Update Agreement #${id}: ${title}`, submitAgreement);
        } else {
            submitAgreement();
        }
    },

    async deleteAgreement(id) {
        this.requireAdminOtp(`Delete Agreement #${id}`, async (token) => {
            const fd = new FormData();
            fd.append('id', id);
            fd.append('admin_security_token', token);
            const res = await fetch('api/api.php?action=delete_agreement', { method: 'POST', body: fd });
            const json = await res.json();
            this.showToast(json.message, json.success ? 'success' : 'error');
            if (json.success) {
                this.loadAgreements();
            }
        });
    },

    // -------------------------------------------------------------------
    // AGREEMENT DIGITAL SIGNATURE (E-SIGN) WORKFLOW & MODAL
    // -------------------------------------------------------------------

    async openAgreementEsignModal(id) {
        try {
            const [aRes, sRes, tRes] = await Promise.all([
                fetch('api/api.php?action=get_agreements').then(r => r.json()),
                fetch('api/api.php?action=get_communication_settings').then(r => r.json()),
                fetch('api/api.php?action=get_communication_templates').then(r => r.json())
            ]);

            const list = aRes.data || [];
            const a = list.find(item => item.id == id);
            if (!a) {
                alert('Agreement not found.');
                return;
            }

            const settings = sRes.data || {};
            const templates = tRes.data || [];
            const assignedTplId = settings.agreement_sms_template_id;
            const currentTpl = templates.find(t => t.id == assignedTplId) || templates.find(t => t.title.includes('Agreement') || t.fast2sms_message_id === '225497') || templates[0];

            const curOrigin = window.location.origin;
            const curPath = window.location.pathname.substring(0, window.location.pathname.lastIndexOf('/'));
            const esignUrl = `${curOrigin}${curPath}/e_sign.php?token=${a.sign_token}`;

            const isSigned = a.status === 'Signed';

            const bodyHtml = `
                <div style="font-family: inherit;">
                    ${isSigned ? `
                    <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
                        <div style="display:flex; align-items:center; gap:8px; color: #15803d; font-weight:700; font-size:1.05rem;">
                            <i class="fa-solid fa-circle-check"></i> Agreement Digitally Signed & Legally Verified
                        </div>
                        <div style="margin-top: 8px; font-size: 0.88rem; color: #166534; line-height: 1.5;">
                            Signed By: <strong>${a.signed_by_name || a.customer_name}</strong> (${a.signed_by_designation || 'Authorized Signatory'})<br>
                            Execution Timestamp: <strong>${a.signed_at || 'Verified'}</strong><br>
                            Signed IP: <span style="font-family: monospace; font-size: 0.8rem; background: rgba(255,255,255,0.7); padding: 2px 6px; border-radius: 4px;">${a.signed_by_ip || 'Captured'}</span>
                        </div>
                        ${a.client_signature_image ? `
                        <div style="margin-top: 12px; padding: 8px 12px; background: white; border-radius: 8px; display: inline-block; border: 1px solid #cbd5e1; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                            <div style="font-size: 0.72rem; color: #64748b; margin-bottom: 4px; font-weight: 600;">Digital Signature Preview:</div>
                            <img src="${a.client_signature_image}" alt="Client Signature" style="max-height: 60px; max-width: 240px; display: block;">
                        </div>` : ''}
                        <div style="margin-top: 14px;">
                            <a href="print_agreement.php?id=${a.id}" target="_blank" class="btn btn-primary" style="padding: 7px 16px; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 6px;">
                                🖨️ View / Print Signed Agreement
                            </a>
                        </div>
                    </div>
                    ` : `
                    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
                        <div style="display:flex; justify-content: space-between; align-items: flex-start; gap: 10px;">
                            <div>
                                <h4 style="margin: 0 0 4px 0; color: #0f172a; font-size: 1.1rem;">${a.customer_name}</h4>
                                ${a.company_name ? `<div style="color: #64748b; font-size: 0.85rem;">${a.company_name}</div>` : ''}
                                <div style="margin-top: 6px; font-size: 0.85rem; color: #334155; display: flex; gap: 14px; flex-wrap: wrap;">
                                    <span>📱 <strong>${a.customer_mobile || 'No Mobile'}</strong></span>
                                    <span>✉️ <strong>${a.customer_email || 'No Email'}</strong></span>
                                </div>
                            </div>
                            <span class="badge" style="background:${a.status==='Sent'?'#e0e7ff':'#f1f5f9'}; color:${a.status==='Sent'?'#3730a3':'#475569'}; font-size: 0.82rem; padding: 4px 10px;">
                                Status: ${a.status}
                            </span>
                        </div>
                        <div style="margin-top: 10px; padding-top: 10px; border-top: 1px dashed #cbd5e1; font-size: 0.85rem; color: #64748b;">
                            Title: <strong>${a.agreement_title}</strong> &bull; Value: <strong>₹ ${parseFloat(a.total_amount || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</strong>
                        </div>
                    </div>
                    `}

                    <!-- Public E-Sign URL Box -->
                    <div style="margin-bottom: 20px;">
                        <label class="form-label" style="font-weight: 700; font-size: 0.88rem; color: #1e293b; margin-bottom: 6px; display: block;">
                            🔗 Client Public E-Sign Link:
                        </label>
                        <div style="display: flex; gap: 8px;">
                            <input type="text" id="modal-esign-link-input" class="form-control" value="${esignUrl}" readonly style="background: #f1f5f9; font-family: monospace; font-size: 0.82rem; color: #334155;">
                            <button type="button" class="btn btn-outline" onclick="App.copyEsignLink('${esignUrl}')" style="white-space: nowrap; padding: 6px 14px; font-weight: 600;">
                                📋 Copy
                            </button>
                            <a href="${esignUrl}" target="_blank" class="btn btn-outline" style="white-space: nowrap; padding: 6px 14px; font-weight: 600;">
                                ↗️ Open
                            </a>
                        </div>
                        <small style="color: #64748b; font-size: 0.76rem; margin-top: 4px; display: block;">
                            The client can open this link on their mobile or desktop browser to review the agreement and draw their signature on the digital canvas.
                        </small>
                    </div>

                    <!-- Dispatch Box -->
                    <div style="background: #ffffff; border: 1.5px solid #2563eb; border-radius: 12px; padding: 18px; box-shadow: 0 4px 12px rgba(37,99,235,0.06);">
                        <h4 style="margin: 0 0 10px 0; color: #1e3a8a; font-size: 1rem; display: flex; align-items: center; gap: 8px;">
                            <i class="fa-solid fa-paper-plane" style="color: #2563eb;"></i> 
                            ${isSigned ? 'Re-send E-Sign Link' : 'Send E-Sign Invitation to Client'}
                        </h4>

                        <!-- Channel Checkboxes -->
                        <div style="display: flex; gap: 18px; margin-bottom: 14px; flex-wrap: wrap;">
                            <label style="display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 0.88rem; cursor: pointer; color: #166534; background: #f0fdf4; padding: 6px 12px; border-radius: 8px; border: 1px solid #bbf7d0;">
                                <input type="checkbox" id="send-ch-whatsapp" checked style="accent-color: #16a34a; width: 17px; height: 17px;">
                                <span>💬 Official WhatsApp (Template: <strong>agreement</strong>) to <strong>${a.customer_mobile || 'Mobile'}</strong></span>
                            </label>
                            <label style="display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 0.88rem; cursor: pointer; background: #f8fafc; padding: 6px 12px; border-radius: 8px; border: 1px solid #e2e8f0;">
                                <input type="checkbox" id="send-ch-sms" checked style="accent-color: #2563eb; width: 17px; height: 17px;">
                                <span>📱 SMS to <strong>${a.customer_mobile || 'Mobile'}</strong></span>
                            </label>
                            <label style="display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 0.88rem; cursor: pointer; background: #f8fafc; padding: 6px 12px; border-radius: 8px; border: 1px solid #e2e8f0;">
                                <input type="checkbox" id="send-ch-email" checked style="accent-color: #2563eb; width: 17px; height: 17px;">
                                <span>✉️ Email to <strong>${a.customer_email || 'Email'}</strong></span>
                            </label>
                        </div>

                        <!-- SMS Template Selection -->
                        <div style="margin-bottom: 16px; background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0;">
                            <label class="form-label" style="font-weight: 600; font-size: 0.82rem; margin-bottom: 4px; display: block;">
                                SMS DLT Template (Configured in Settings):
                            </label>
                            <select id="modal-esign-tpl-id" class="form-control" style="font-size: 0.85rem;">
                                ${templates.map(t => `
                                    <option value="${t.id}" ${(currentTpl && currentTpl.id == t.id) ? 'selected' : ''}>
                                        ${t.title} [Header: ${t.dlt_header || 'KKWMRT'} | Fast2SMS ID: ${t.fast2sms_message_id || 'N/A'}]
                                    </option>
                                `).join('')}
                            </select>
                            <small style="color: #64748b; font-size: 0.74rem; display: block; margin-top: 4px;">
                                WhatsApp template uses approved meta template <code>agreement</code> via <strong>waba.kkwebmart.in</strong>.
                            </small>
                        </div>

                        <!-- Action Buttons -->
                        <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
                            <button type="button" id="btn-dispatch-esign" onclick="App.sendAgreementEsign(${a.id})" class="btn btn-primary" style="padding: 10px 20px; font-weight: 700; display: flex; align-items: center; gap: 8px;">
                                <span>🚀 Send (Selected Channels)</span>
                            </button>
                            <button type="button" id="btn-send-whatsapp-modal" onclick="App.sendAgreementWhatsApp(${a.id})" class="btn" style="background: #16a34a; color: white; border: none; padding: 10px 18px; font-weight: 700; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 2px 6px rgba(22, 163, 74, 0.25);">
                                <i class="fa-brands fa-whatsapp" style="font-size: 1.15rem;"></i> Send via WhatsApp API
                            </button>
                            <button type="button" onclick="App.shareEsignWhatsApp('${encodeURIComponent(esignUrl)}', '${encodeURIComponent(a.customer_name)}', '${encodeURIComponent(a.agreement_no)}', '${a.customer_mobile || ''}', ${a.id})" class="btn btn-outline" style="color: #15803d; border-color: #86efac; background: #f0fdf4; padding: 10px 14px; font-weight: 600; display: flex; align-items: center; gap: 6px;" title="Open in WhatsApp Web">
                                <i class="fa-solid fa-arrow-up-right-from-square"></i> Open WhatsApp Web
                            </button>
                        </div>

                        <div id="esign-dispatch-status" style="margin-top: 12px; font-size: 0.86rem;"></div>
                    </div>
                </div>
            `;

            const footerHtml = `
                <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Close</button>
            `;

            this.showAppModal(`✍️ Digital Signature (E-Sign) - ${a.agreement_no}`, bodyHtml, footerHtml);
        } catch (err) {
            console.error('Error opening esign modal:', err);
            alert('Failed to load agreement details: ' + err.message);
        }
    },

    copyEsignLink(url) {
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(url).then(() => {
                this.showToast('E-Sign link copied to clipboard!');
            }).catch(() => {
                this.fallbackCopyText(url);
            });
        } else {
            this.fallbackCopyText(url);
        }
    },

    fallbackCopyText(text) {
        const input = document.getElementById('modal-esign-link-input');
        if (input) {
            input.select();
            document.execCommand('copy');
            this.showToast('E-Sign link copied to clipboard!');
        } else {
            prompt('Copy this E-Sign Link:', text);
        }
    },

    shareEsignWhatsApp(encodedUrl, encodedName, encodedNo, mobile, agreementId = null) {
        const url = decodeURIComponent(encodedUrl);
        const name = decodeURIComponent(encodedName);
        const no = decodeURIComponent(encodedNo);
        const cleanMobile = (mobile || '').replace(/[^0-9]/g, '');
        const phoneParam = cleanMobile ? `phone=91${cleanMobile.length === 10 ? cleanMobile : cleanMobile.replace(/^91/, '')}&` : '';
        const msg = `Dear *${name}*,\n\nPlease review and digitally sign your School Management Software Agreement (*${no}*) using the secure link below:\n\n🔗 ${url}\n\nThank you,\n*KKWebmart*`;
        const waUrl = `https://api.whatsapp.com/send?${phoneParam}text=${encodeURIComponent(msg)}`;
        window.open(waUrl, '_blank');

        // Also trigger official API template if agreementId provided
        if (agreementId) {
            this.sendAgreementWhatsApp(agreementId, false);
        }
    },

    async sendAgreementWhatsApp(agreementId, showAlerts = true) {
        const btn = document.getElementById('btn-send-whatsapp-modal');
        const statusDiv = document.getElementById('esign-dispatch-status');

        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending WhatsApp...';
        }
        if (statusDiv) {
            statusDiv.innerHTML = '<div style="color:#16a34a; padding:8px 0;"><i class="fa-solid fa-spinner fa-spin"></i> Dispatched via WhatsApp Cloud API (waba.kkwebmart.in)...</div>';
        }

        const fd = new FormData();
        fd.append('agreement_id', agreementId);

        try {
            const res = await fetch('api/api.php?action=send_agreement_whatsapp', { method: 'POST', body: fd });
            const json = await res.json();

            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-brands fa-whatsapp" style="font-size: 1.15rem;"></i> Send via WhatsApp API';
            }

            if (json.success) {
                if (statusDiv) {
                    statusDiv.innerHTML = `
                        <div style="background: #ecfdf5; border: 1.5px solid #86efac; color: #065f46; padding: 12px 14px; border-radius: 8px;">
                            <strong style="font-size: 0.92rem;"><i class="fa-solid fa-circle-check" style="color: #16a34a;"></i> ${json.message}</strong>
                            <div style="margin-top: 4px; font-size: 0.8rem; color: #15803d;">
                                Recipient: <strong>${json.data?.recipient_mobile || ''}</strong> &bull; Template: <strong>agreement</strong> (en_US)
                            </div>
                        </div>
                    `;
                }
                this.showToast('✅ WhatsApp template sent successfully!');
                await this.loadAgreements();
            } else {
                if (statusDiv) {
                    statusDiv.innerHTML = `
                        <div style="background: #fee2e2; border: 1px solid #fca5a5; color: #991b1b; padding: 12px; border-radius: 8px;">
                            <strong>WhatsApp Error:</strong> ${json.message}
                        </div>
                    `;
                }
                if (showAlerts) alert('WhatsApp Dispatch Notice: ' + json.message);
            }
        } catch (err) {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-brands fa-whatsapp" style="font-size: 1.15rem;"></i> Send via WhatsApp API';
            }
            if (statusDiv) {
                statusDiv.innerHTML = `<div style="color: #dc2626; padding: 8px 0;">Network error: ${err.message}</div>`;
            }
            if (showAlerts) alert('Error: ' + err.message);
        }
    },

    async sendAgreementEsign(agreementId) {
        const sendWhatsApp = document.getElementById('send-ch-whatsapp')?.checked ?? true;
        const sendSms = document.getElementById('send-ch-sms')?.checked ?? true;
        const sendEmail = document.getElementById('send-ch-email')?.checked ?? true;
        const templateId = document.getElementById('modal-esign-tpl-id')?.value || '';

        if (!sendWhatsApp && !sendSms && !sendEmail) {
            alert('Please select at least one channel (WhatsApp, SMS, or Email) to send.');
            return;
        }

        const btn = document.getElementById('btn-dispatch-esign');
        const statusDiv = document.getElementById('esign-dispatch-status');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Dispatching...';
        }
        if (statusDiv) {
            statusDiv.innerHTML = '<div style="color:#2563eb; padding:8px 0;"><i class="fa-solid fa-spinner fa-spin"></i> Dispatching E-Sign invitation across selected channels...</div>';
        }

        const fd = new FormData();
        fd.append('agreement_id', agreementId);
        fd.append('channel', 'All');
        if (sendWhatsApp) fd.append('send_whatsapp', '1');
        if (sendSms) fd.append('send_sms', '1');
        if (sendEmail) fd.append('send_email', '1');
        if (templateId) fd.append('template_id', templateId);

        try {
            const res = await fetch('api/api.php?action=send_agreement_esign', { method: 'POST', body: fd });
            const json = await res.json();

            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '🚀 Send (Selected Channels)';
            }

            if (json.success) {
                const d = json.data || {};
                const waInfo = d.whatsapp_status === 'Delivered' ? '✅ WhatsApp: Delivered via Official Cloud API (Template: agreement)' : (d.whatsapp_status === 'Failed' ? '⚠️ WhatsApp: Failed' : '');
                const smsInfo = d.sms_status === 'Delivered' ? '✅ SMS: Sent via Fast2SMS DLT' : (d.sms_status === 'Failed' ? '⚠️ SMS: Failed' : '');
                const emailInfo = d.email_status === 'Sent' ? '✅ Email: Sent successfully' : (d.email_status === 'Failed' ? '⚠️ Email: Failed' : '');

                if (statusDiv) {
                    statusDiv.innerHTML = `
                        <div style="background: #ecfdf5; border: 1.5px solid #86efac; color: #065f46; padding: 12px; border-radius: 8px;">
                            <strong style="font-size: 0.92rem;"><i class="fa-solid fa-circle-check" style="color: #16a34a;"></i> ${json.message}</strong>
                            <div style="margin-top: 6px; font-size: 0.82rem; color: #047857; line-height: 1.6;">
                                ${[waInfo, smsInfo, emailInfo].filter(Boolean).join('<br>')}
                            </div>
                        </div>
                    `;
                }
                this.showToast('E-Sign invitation dispatched successfully!');
                await this.loadAgreements();
            } else {
                if (statusDiv) {
                    statusDiv.innerHTML = `
                        <div style="background: #fee2e2; border: 1px solid #fca5a5; color: #991b1b; padding: 12px; border-radius: 8px;">
                            <strong>Failed:</strong> ${json.message}
                        </div>
                    `;
                }
                alert('Dispatch error: ' + json.message);
            }
        } catch (err) {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '🚀 Send (Selected Channels)';
            }
            if (statusDiv) {
                statusDiv.innerHTML = `<div style="color: #dc2626; padding: 8px 0;">Network error: ${err.message}</div>`;
            }
            alert('Error: ' + err.message);
        }
    },

    async loadPayments() {
        const res = await fetch('api/api.php?action=get_payments');
        const list = (await res.json()).data || [];
        document.getElementById('view-container').innerHTML = `
            <div class="card-table">
                <div class="table-header">
                    <h3>Payments Ledger</h3>
                </div>
                <table class="custom-table">
                    <thead>
                        <tr>
                            <th>Receipt #</th>
                            <th>Date</th>
                            <th>Type</th>
                            <th>Party</th>
                            <th>Allocated Invoice</th>
                            <th>Mode</th>
                            <th>Amount</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>${list.map(p => `
                        <tr>
                            <td><strong>${p.receipt_no}</strong></td>
                            <td>${p.payment_date}</td>
                            <td><span class="badge" style="background:${p.payment_type==='RECEIVED'?'#dcfce7':'#fee2e2'}; color:${p.payment_type==='RECEIVED'?'#15803d':'#991b1b'};">${p.payment_type}</span></td>
                            <td>${p.party_name}</td>
                            <td>${p.allocated_invoices ? `<span style="font-size:0.8rem; color:#475569; font-weight:600;">#${p.allocated_invoices}</span>` : '<span style="color:#94a3b8;">-</span>'}</td>
                            <td>${p.mode}</td>
                            <td><strong>₹ ${parseFloat(p.amount).toFixed(2)}</strong></td>
                            <td>
                                <button onclick="App.printReceiptDirect(${p.id})" class="btn btn-outline" style="padding: 3px 8px; font-size: 0.74rem; color: #15803d; border-color: #86efac;" title="View & Print Receipt">🖨️ Receipt</button>
                                ${p.payment_type === 'RECEIVED' ? `<button onclick="App.openSendPaymentReceiptModal(${p.id}, '${p.receipt_no}', '${(p.party_name||'').replace(/'/g, "\\'")}', '${p.party_mobile||''}', '${p.party_email||''}', ${p.amount})" class="btn btn-primary" style="padding: 3px 8px; font-size: 0.74rem; margin-left: 4px; background: #16a34a; border-color: #16a34a;" title="Send via WhatsApp & Email">📤 Send</button>` : ''}
                            </td>
                        </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;">No payments recorded.</td></tr>'}
                    </tbody>
                </table>
            </div>`;
    },

    async loadExpenses() {
        const res = await fetch('api/api.php?action=get_expenses');
        const list = (await res.json()).data || [];
        document.getElementById('view-container').innerHTML = `
            <div class="card-table">
                <div class="table-header">
                    <h3>Expense Manager</h3>
                    <button class="btn btn-primary" onclick="App.openExpenseModal()">+ Record Expense</button>
                </div>
                <table class="custom-table">
                    <thead><tr><th>Date</th><th>Category</th><th>Vendor</th><th>Description</th><th>Amount</th></tr></thead>
                    <tbody>${list.map(e => `<tr><td>${e.expense_date}</td><td>${e.category_name}</td><td>${e.vendor_name||'-'}</td><td>${e.description||'-'}</td><td><strong>₹ ${parseFloat(e.amount).toFixed(2)}</strong></td></tr>`).join('')}</tbody>
                </table>
            </div>`;
    },

    async loadAuditLogs() {
        const res = await fetch('api/api.php?action=get_audit_logs');
        const list = (await res.json()).data || [];
        document.getElementById('view-container').innerHTML = `
            <div class="card-table">
                <div class="table-header">
                    <h3>System Audit Logs</h3>
                </div>
                <table class="custom-table">
                    <thead><tr><th>Timestamp</th><th>User</th><th>Action</th><th>Module</th><th>IP</th></tr></thead>
                    <tbody>${list.map(a => `<tr><td>${a.created_at}</td><td>${a.user_name||'System'}</td><td><strong>${a.action}</strong></td><td>${a.module}</td><td>${a.ip_address}</td></tr>`).join('')}</tbody>
                </table>
            </div>`;
    },

    // -------------------------------------------------------------------
    // TOAST NOTIFICATIONS & MODERN CUSTOM FORM MODALS
    // -------------------------------------------------------------------

    showToast(message, type = 'success') {
        let container = document.getElementById('toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toast-container';
            container.style.cssText = 'position: fixed; top: 24px; right: 24px; z-index: 10000005; display: flex; flex-direction: column; gap: 10px; pointer-events: none;';
            document.body.appendChild(container);
        }
        const toast = document.createElement('div');
        toast.style.cssText = `
            background: ${type === 'error' ? '#ef4444' : '#10b981'};
            color: #ffffff;
            padding: 12px 20px;
            border-radius: 10px;
            font-weight: 700;
            font-size: 0.88rem;
            box-shadow: 0 10px 25px rgba(0,0,0,0.2);
            display: flex;
            align-items: center;
            gap: 10px;
            pointer-events: auto;
            opacity: 0;
            transform: translateY(-10px);
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        `;
        toast.innerHTML = `<span>${type === 'error' ? '⚠️' : '✅'}</span> <span>${message}</span>`;
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '1';
            toast.style.transform = 'translateY(0)';
        }, 10);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(-10px)';
            setTimeout(() => toast.remove(), 300);
        }, 3500);
    },

    closeAppModal() {
        const overlay = document.getElementById('app-global-modal');
        if (overlay) {
            overlay.classList.remove('active');
            setTimeout(() => overlay.remove(), 250);
        }
    },

    showAppModal(titleHtml, bodyHtml, footerHtml = '') {
        this.closeAppModal();
        const modalDiv = document.createElement('div');
        modalDiv.id = 'app-global-modal';
        modalDiv.className = 'modal-overlay active';
        modalDiv.innerHTML = `
            <div class="modal-card">
                <div class="modal-header">
                    <div class="modal-title">${titleHtml}</div>
                    <button type="button" class="modal-close" onclick="App.closeAppModal()">&times;</button>
                </div>
                <div class="modal-body">${bodyHtml}</div>
                ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
            </div>
        `;
        document.body.appendChild(modalDiv);
    },

    markInvoicePaid(invoiceId, invoiceNo, dueAmount) {
        const today = new Date().toISOString().split('T')[0];
        const bodyHtml = `
            <form id="payment-form">
                <input type="hidden" id="pay-inv-id" value="${invoiceId}">
                <div style="background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; border-radius: 10px; padding: 12px; margin-bottom: 16px;">
                    Invoice <strong>#${invoiceNo}</strong> &bull; Total Amount Due: <strong>₹ ${parseFloat(dueAmount).toFixed(2)}</strong>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Payment Mode *</label>
                        <select id="pay-mode" class="form-control">
                            <option value="Cash" selected>Cash</option>
                            <option value="Bank Transfer">Bank Transfer / NEFT / IMPS</option>
                            <option value="UPI">UPI / GPay / PhonePe</option>
                            <option value="Cheque">Cheque</option>
                            <option value="Card">Credit / Debit Card</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Amount Paid (₹) *</label>
                        <input type="number" step="0.01" id="pay-amount" class="form-control" value="${dueAmount}" required>
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Payment Date</label>
                        <input type="date" id="pay-date" class="form-control" value="${today}" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Transaction / Reference ID</label>
                        <input type="text" id="pay-ref" class="form-control" placeholder="e.g. UTR12345678">
                    </div>
                </div>
                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; margin-top: 14px;">
                    <div style="font-weight: 700; font-size: 0.84rem; color: #334155; margin-bottom: 8px;">
                        <i class="fa-solid fa-paper-plane" style="color: #16a34a; margin-right: 5px;"></i> Send Payment Receipt Automatically:
                    </div>
                    <div style="display: flex; gap: 20px; align-items: center; font-size: 0.88rem;">
                        <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; color: #15803d; font-weight: 600;">
                            <input type="checkbox" id="pay-send-whatsapp" checked style="accent-color: #16a34a; width: 16px; height: 16px;">
                            <i class="fa-brands fa-whatsapp" style="color: #16a34a; font-size: 1.05rem;"></i> WhatsApp
                        </label>
                        <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; color: #2563eb; font-weight: 600;">
                            <input type="checkbox" id="pay-send-email" checked style="accent-color: #2563eb; width: 16px; height: 16px;">
                            <i class="fa-solid fa-envelope" style="color: #2563eb; font-size: 0.95rem;"></i> Email
                        </label>
                    </div>
                    <div style="font-size: 0.74rem; color: #64748b; margin-top: 6px;">
                        Generates official receipt #REC-XXXXX and dispatches receipt link & confirmation immediately to client.
                    </div>
                </div>
            </form>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
            <button type="button" class="btn btn-success" onclick="App.savePaymentSubmit()">💳 Mark as Paid</button>
        `;

        this.showAppModal(`💳 Record Payment for Invoice #${invoiceNo}`, bodyHtml, footerHtml);
    },

    async savePaymentSubmit() {
        const invId = document.getElementById('pay-inv-id').value;
        const mode = document.getElementById('pay-mode').value;
        const amount = document.getElementById('pay-amount').value;

        if (!amount || parseFloat(amount) <= 0) {
            this.showToast('Please enter a valid payment amount.', 'error');
            return;
        }

        const sendWa = document.getElementById('pay-send-whatsapp')?.checked ? '1' : '0';
        const sendEm = document.getElementById('pay-send-email')?.checked ? '1' : '0';

        const fd = new FormData();
        fd.append('invoice_id', invId);
        fd.append('mode', mode);
        fd.append('amount', amount);
        fd.append('payment_date', document.getElementById('pay-date').value);
        fd.append('reference_no', document.getElementById('pay-ref').value.trim());
        fd.append('send_whatsapp', sendWa);
        fd.append('send_email', sendEm);

        this.closeAppModal();
        this.showToast('Recording payment and generating receipt...', 'info');

        try {
            const res = await fetch('api/api.php?action=mark_invoice_paid', { method: 'POST', body: fd });
            const json = await res.json();
            
            if (json.success) {
                this.showToast(json.message, 'success');
                if (this.currentView === 'sales') {
                    this.loadSalesInvoices();
                } else if (this.currentView === 'payments') {
                    this.loadPayments();
                } else {
                    this.navigateTo(this.currentView);
                }

                // Show Receipt Confirmation & Dispatch Modal
                this.showPaymentReceiptSuccessModal(json.data);
            } else {
                this.showToast(json.message, 'error');
            }
        } catch (err) {
            this.showToast('Failed to record payment: ' + err.message, 'error');
        }
    },

    showPaymentReceiptSuccessModal(data) {
        if (!data || !data.receipt_no) return;
        const receiptNo = data.receipt_no;
        const paymentId = data.payment_id;
        const receiptUrl = data.receipt_url || `print_receipt.php?id=${paymentId}`;
        const waWebUrl = data.whatsapp_web_url;
        const dispatch = data.dispatch_results || {};

        let waStatusHtml = '';
        if (dispatch.whatsapp) {
            waStatusHtml = dispatch.whatsapp.success 
                ? `<span class="badge" style="background:#dcfce7; color:#15803d;"><i class="fa-brands fa-whatsapp"></i> WhatsApp: Dispatched</span>`
                : `<span class="badge" style="background:#fee2e2; color:#991b1b;"><i class="fa-brands fa-whatsapp"></i> WhatsApp: ${dispatch.whatsapp.message || 'Notice'}</span>`;
        }

        let emStatusHtml = '';
        if (dispatch.email) {
            emStatusHtml = dispatch.email.success 
                ? `<span class="badge" style="background:#dbeafe; color:#1e40af;"><i class="fa-solid fa-envelope"></i> Email: Sent</span>`
                : `<span class="badge" style="background:#fee2e2; color:#991b1b;"><i class="fa-solid fa-envelope"></i> Email: ${dispatch.email.message || 'Notice'}</span>`;
        }

        const bodyHtml = `
            <div style="text-align: center; padding: 10px 0;">
                <div style="width: 64px; height: 64px; border-radius: 50%; background: #dcfce7; color: #16a34a; display: flex; align-items: center; justify-content: center; font-size: 2rem; margin: 0 auto 16px auto;">
                    <i class="fa-solid fa-circle-check"></i>
                </div>
                <h4 style="margin: 0 0 6px 0; font-size: 1.25rem; font-weight: 800; color: #0f172a;">Payment Successfully Recorded!</h4>
                <p style="color: #64748b; font-size: 0.88rem; margin: 0 0 16px 0;">Official Payment Receipt has been generated.</p>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 18px; margin-bottom: 20px; text-align: left;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                        <span style="color: #64748b; font-size: 0.85rem;">Receipt Number:</span>
                        <strong style="color: #16a34a; font-size: 0.95rem;">${receiptNo}</strong>
                    </div>
                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                        <span style="color: #64748b; font-size: 0.85rem;">Amount Received:</span>
                        <strong style="color: #0f172a; font-size: 1.05rem;">₹ ${parseFloat(data.amount || 0).toFixed(2)}</strong>
                    </div>
                    ${(waStatusHtml || emStatusHtml) ? `
                        <div style="border-top: 1px solid #e2e8f0; padding-top: 8px; display: flex; gap: 8px; flex-wrap: wrap;">
                            ${waStatusHtml}
                            ${emStatusHtml}
                        </div>
                    ` : ''}
                </div>

                <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
                    <a href="${receiptUrl}" target="_blank" class="btn btn-success" style="padding: 10px 18px; font-weight: 700; text-decoration: none; display: inline-flex; align-items: center; gap: 6px;">
                        <i class="fa-solid fa-print"></i> View & Print Receipt
                    </a>
                    ${waWebUrl ? `
                        <a href="${waWebUrl}" target="_blank" class="btn btn-outline" style="padding: 10px 18px; font-weight: 600; color: #16a34a; border-color: #86efac; text-decoration: none; display: inline-flex; align-items: center; gap: 6px;">
                            <i class="fa-brands fa-whatsapp"></i> Open WhatsApp Web
                        </a>
                    ` : ''}
                </div>
            </div>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-primary" onclick="App.closeAppModal()">Done</button>
        `;

        this.showAppModal(`🧾 Payment Receipt Confirmed`, bodyHtml, footerHtml);
    },

    printReceiptDirect(paymentId, invoiceId = 0) {
        if (paymentId && paymentId > 0) {
            window.open(`print_receipt.php?id=${paymentId}`, '_blank');
        } else if (invoiceId && invoiceId > 0) {
            window.open(`print_receipt.php?invoice_id=${invoiceId}`, '_blank');
        } else {
            this.showToast('Receipt details unavailable.', 'error');
        }
    },

    openSendPaymentReceiptModal(paymentId, receiptNo, partyName, mobile, email, amount) {
        const bodyHtml = `
            <form id="send-receipt-form">
                <input type="hidden" id="send-rec-id" value="${paymentId}">
                <div style="background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534; border-radius: 8px; padding: 12px; margin-bottom: 16px;">
                    Send Payment Receipt <strong>#${receiptNo}</strong> (₹ ${parseFloat(amount||0).toFixed(2)}) to <strong>${partyName || 'Client'}</strong>
                </div>
                <div class="form-group">
                    <label class="form-label">Client Mobile (WhatsApp)</label>
                    <input type="text" id="send-rec-mobile" class="form-control" value="${mobile || ''}" placeholder="10-digit mobile">
                </div>
                <div class="form-group">
                    <label class="form-label">Client Email</label>
                    <input type="email" id="send-rec-email" class="form-control" value="${email || ''}" placeholder="client@example.com">
                </div>
                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin-top: 10px;">
                    <div style="font-weight: 700; font-size: 0.85rem; color: #334155; margin-bottom: 8px;">Delivery Channels:</div>
                    <div style="display: flex; gap: 20px;">
                        <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; color: #16a34a; font-weight: 600;">
                            <input type="checkbox" id="send-rec-ch-wa" checked style="accent-color: #16a34a;"> <i class="fa-brands fa-whatsapp"></i> WhatsApp
                        </label>
                        <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; color: #2563eb; font-weight: 600;">
                            <input type="checkbox" id="send-rec-ch-em" checked style="accent-color: #2563eb;"> <i class="fa-solid fa-envelope"></i> Email
                        </label>
                    </div>
                </div>
            </form>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
            <button type="button" class="btn btn-success" onclick="App.submitSendPaymentReceipt()">📤 Send Receipt</button>
        `;

        this.showAppModal(`📤 Send Payment Receipt #${receiptNo}`, bodyHtml, footerHtml);
    },

    async submitSendPaymentReceipt() {
        const paymentId = document.getElementById('send-rec-id').value;
        const chWa = document.getElementById('send-rec-ch-wa')?.checked;
        const chEm = document.getElementById('send-rec-ch-em')?.checked;

        const channels = [];
        if (chWa) channels.push('whatsapp');
        if (chEm) channels.push('email');

        if (channels.length === 0) {
            this.showToast('Please select at least one delivery channel (WhatsApp or Email).', 'error');
            return;
        }

        const fd = new FormData();
        fd.append('payment_id', paymentId);
        fd.append('channels', JSON.stringify(channels));

        this.closeAppModal();
        this.showToast('Dispatching receipt notification...', 'info');

        try {
            const res = await fetch('api/api.php?action=send_payment_receipt', { method: 'POST', body: fd });
            const json = await res.json();
            if (json.success) {
                this.showToast(json.message, 'success');
                this.showPaymentReceiptSuccessModal(json.data);
            } else {
                this.showToast(json.message, 'error');
            }
        } catch (err) {
            this.showToast('Dispatch error: ' + err.message, 'error');
        }
    },

    toggleGstModalFields(val) {
        const box = document.getElementById('gst-verification-box');
        if (box) {
            box.style.display = (val == '1') ? 'block' : 'none';
        }
    },

    setCustStateByName(stateName) {
        if (!stateName) return;
        const select = document.getElementById('cust-state-select');
        if (!select) return;
        const cleanName = stateName.trim().toLowerCase();
        for (let i = 0; i < select.options.length; i++) {
            if (select.options[i].value.toLowerCase() === cleanName || select.options[i].getAttribute('data-code') === cleanName) {
                select.selectedIndex = i;
                break;
            }
        }
    },

    extractGstAddress(d) {
        if (!d || typeof d !== 'object') return { address: '', pincode: '', state: '' };

        let fullAddr = '';
        let pinCode = d.pncd || d.pincode || d.pin_code || d.pin || '';
        let stateVal = d.stcd || d.state || d.state_name || d.state_code || '';

        const candidates = [
            d.pradr?.addr, d.pradr,
            d.principal_place_of_business?.addr, d.principal_place_of_business,
            d.principal_address?.addr, d.principal_address,
            d.registered_address?.addr, d.registered_address,
            d.badr?.addr, d.badr, d.adadr?.[0]?.addr, d.adadr?.[0],
            d.address?.addr, d.address
        ];

        for (const obj of candidates) {
            if (!obj) continue;
            if (typeof obj === 'string' && obj.trim().length > 3) {
                fullAddr = obj.trim();
                break;
            } else if (typeof obj === 'object') {
                const bno = obj.bno || obj.building_no || obj.building_number || obj.door_no || '';
                const bnm = obj.bnm || obj.building_name || obj.premise_name || '';
                const flno = obj.flno || obj.floor_no || obj.flat_no || '';
                const st = obj.st || obj.street || obj.street_name || obj.road || '';
                const loc = obj.loc || obj.locality || obj.location || obj.area || obj.sub_locality || '';
                const vtc = obj.vtc || obj.city || obj.village || obj.town || '';
                const dst = obj.dst || obj.district || obj.dist || '';
                const stcd = obj.stcd || obj.state || obj.state_name || '';
                const pncd = obj.pncd || obj.pincode || obj.pin_code || obj.pin || '';

                const parts = [bno, bnm, flno, st, loc, vtc, dst, stcd, pncd].filter(val => val && typeof val === 'string' && val.trim() !== '');
                if (parts.length > 0) {
                    fullAddr = parts.join(', ');
                    if (!pinCode) pinCode = pncd;
                    if (!stateVal) stateVal = stcd;
                    break;
                } else {
                    const strValues = Object.values(obj).filter(val => val && typeof val === 'string' && val.trim().length > 1);
                    if (strValues.length > 0) {
                        fullAddr = strValues.join(', ');
                        break;
                    }
                }
            }
        }

        if (!fullAddr) {
            const topParts = [
                d.building_name || d.building_no || d.bno,
                d.street || d.st,
                d.locality || d.location || d.loc,
                d.city || d.vtc,
                d.district || d.dst,
                d.state || d.stcd,
                d.pincode || d.pncd
            ].filter(val => val && typeof val === 'string' && val.trim() !== '');
            
            if (topParts.length > 0) {
                fullAddr = topParts.join(', ');
            }
        }

        return {
            address: fullAddr,
            pincode: pinCode,
            state: stateVal
        };
    },

    async verifyGstNumber() {
        const gstinEl = document.getElementById('cust-gstin');
        const gstin = gstinEl ? gstinEl.value.trim().toUpperCase() : '';
        if (!gstin || gstin.length !== 15) {
            this.showToast('Please enter a valid 15-digit GSTIN.', 'error');
            return;
        }

        const panEl = document.getElementById('cust-pan');
        if (panEl && !panEl.value) {
            panEl.value = gstin.substring(2, 12);
        }

        const btn = document.getElementById('btn-verify-gst');
        const resDiv = document.getElementById('gst-verify-result');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '⏳ Verifying...';
        }
        if (resDiv) {
            resDiv.style.display = 'block';
            resDiv.style.color = '#2563eb';
            resDiv.innerHTML = '⏳ Verifying GST credentials with government records...';
        }

        try {
            const fd = new FormData();
            fd.append('gstin', gstin);
            const res = await fetch('api/api.php?action=verify_gst', { method: 'POST', body: fd });
            const json = await res.json();

            if (json.success) {
                console.log('GST Verification API Response:', json);
                const rawData = json.data || {};
                let d = rawData.data || rawData.result || rawData.details || rawData.response || rawData;
                if (d && d.data && typeof d.data === 'object') d = d.data;

                const legalName = d.lgnm || d.legal_name || d.legalName || d.legalname || d.name || d.company_name || d.tradeNam || d.trade_name || '';
                const tradeName = d.tradeNam || d.trade_name || d.tradeName || d.business_name || d.lgnm || d.legal_name || d.name || '';
                const finalClientName = tradeName || legalName;
                const finalLegalName = legalName || tradeName;

                if (finalClientName) {
                    const nameInput = document.getElementById('cust-name');
                    if (nameInput) nameInput.value = finalClientName;
                }
                if (finalLegalName) {
                    const compInput = document.getElementById('cust-company');
                    if (compInput) compInput.value = finalLegalName;
                }

                const dty = (d.dty || d.gst_type || d.taxpayer_type || d.cmp || d.ctb || '').toString().toLowerCase();
                const gstTypeSelect = document.getElementById('cust-gst-type');
                if (gstTypeSelect) {
                    if (dty.includes('composition') || dty.includes('cmp')) {
                        gstTypeSelect.value = 'Composition';
                    } else {
                        gstTypeSelect.value = 'Regular';
                    }
                }

                const addrData = this.extractGstAddress(d);

                if (addrData.address) {
                    const addrInput = document.getElementById('cust-address');
                    if (addrInput) addrInput.value = addrData.address;
                }
                if (addrData.state) {
                    this.setCustStateByName(addrData.state);
                }
                if (addrData.pincode) {
                    const pinEl = document.getElementById('cust-pincode');
                    if (pinEl) pinEl.value = addrData.pincode;
                }

                if (resDiv) {
                    resDiv.style.color = '#059669';
                    resDiv.innerHTML = `✅ <strong>GST Verified!</strong> Legal Name: <strong>${finalLegalName}</strong> | Type: <strong>${gstTypeSelect ? gstTypeSelect.value : 'Regular'}</strong>`;
                }
                this.showToast('GST details verified and auto-populated successfully!', 'success');
            } else {
                if (resDiv) {
                    resDiv.style.color = '#dc2626';
                    resDiv.innerHTML = `❌ <strong>Verification Failed:</strong> ${json.message || 'Invalid GSTIN or API credentials.'}`;
                }
                this.showToast(json.message || 'GST verification failed.', 'error');
            }
        } catch (err) {
            if (resDiv) {
                resDiv.style.color = '#dc2626';
                resDiv.innerHTML = `❌ <strong>Error:</strong> Failed to connect to GST verification service.`;
            }
            this.showToast('GST verification error: ' + err.message, 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '🔍 Verify GST';
            }
        }
    },

    async openCustomerModal(id = null) {
        let c = { id: 0, name: '', company_name: '', mobile: '', email: '', gstin: '', pan: '', address: '', state: 'Assam', state_code: '18', pincode: '', is_gst_registered: 0, gst_type: 'Regular' };
        if (id) {
            const res = await fetch(`api/api.php?action=get_customers`);
            const list = (await res.json()).data || [];
            c = list.find(item => item.id == id) || c;
        }

        const isGstReg = c.is_gst_registered || (c.gstin && c.gstin.trim() !== '');

        const bodyHtml = `
            <form id="customer-form">
                <input type="hidden" id="cust-id" value="${c.id || 0}">

                <!-- GST Registration Selection -->
                <div style="background: #f8fafc; padding: 14px 16px; border-radius: 8px; border: 1px solid #cbd5e1; margin-bottom: 18px;">
                    <label class="form-label" style="font-weight: 700; color: #0f172a; margin-bottom: 8px; display: block;">
                        Is Client GST Registered? *
                    </label>
                    <div style="display: flex; gap: 24px; align-items: center;">
                        <label style="display: inline-flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 600; color: #334155;">
                            <input type="radio" name="cust_is_gst" value="0" ${!isGstReg ? 'checked' : ''} onchange="App.toggleGstModalFields(this.value)">
                            <span>No (Unregistered Client / B2C)</span>
                        </label>
                        <label style="display: inline-flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 600; color: #2563eb;">
                            <input type="radio" name="cust_is_gst" value="1" ${isGstReg ? 'checked' : ''} onchange="App.toggleGstModalFields(this.value)">
                            <span>Yes (GST Registered / B2B)</span>
                        </label>
                    </div>
                </div>

                <!-- GST Input & Verification Section (Hidden if Not Registered) -->
                <div id="gst-verification-box" style="display: ${isGstReg ? 'block' : 'none'}; background: #eff6ff; padding: 16px; border-radius: 8px; border: 1px solid #93c5fd; margin-bottom: 18px;">
                    <label class="form-label" style="font-weight: 700; color: #1e40af;">Enter 15-Digit GSTIN *</label>
                    <div style="display: flex; gap: 10px; margin-bottom: 10px;">
                        <input type="text" id="cust-gstin" class="form-control" value="${c.gstin || ''}" placeholder="e.g. 18AAAAA0000A1Z5" maxlength="15" style="text-transform: uppercase; font-weight: 700; letter-spacing: 1px;">
                        <button type="button" class="btn btn-primary" id="btn-verify-gst" onclick="App.verifyGstNumber()" style="white-space: nowrap; font-weight: 600; min-width: 140px;">
                            🔍 Verify GST
                        </button>
                    </div>
                    <div id="gst-verify-result" style="font-size: 0.85rem; margin-bottom: 10px; display: none;"></div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
                        <div>
                            <label class="form-label" style="font-weight: 600;">GST Type *</label>
                            <select id="cust-gst-type" class="form-control">
                                <option value="Regular" ${c.gst_type === 'Regular' || !c.gst_type ? 'selected' : ''}>Regular Taxpayer</option>
                                <option value="Composition" ${c.gst_type === 'Composition' ? 'selected' : ''}>Composition Scheme</option>
                            </select>
                        </div>
                        <div>
                            <label class="form-label" style="font-weight: 600;">PAN Number</label>
                            <input type="text" id="cust-pan" class="form-control" value="${c.pan || ''}" placeholder="10 Digit PAN" maxlength="10" style="text-transform: uppercase;">
                        </div>
                    </div>
                </div>

                <!-- Client Information Fields -->
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Client Name *</label>
                        <input type="text" id="cust-name" class="form-control" value="${c.name || ''}" placeholder="e.g. John Doe / Acme Corp" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Legal / Company Name</label>
                        <input type="text" id="cust-company" class="form-control" value="${c.company_name || ''}" placeholder="Company Pvt Ltd">
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Mobile Number</label>
                        <input type="text" id="cust-mobile" class="form-control" value="${c.mobile || ''}" placeholder="9876543210">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Email Address</label>
                        <input type="email" id="cust-email" class="form-control" value="${c.email || ''}" placeholder="client@example.com">
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">State Name *</label>
                        <select id="cust-state-select" class="form-control">
                            ${Object.entries(Helpers_StateCodes).map(([code, st]) => `
                                <option value="${st}" data-code="${code}" ${st.toLowerCase() === (c.state || 'Assam').toLowerCase() ? 'selected' : ''}>${st} (${code})</option>
                            `).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Pincode</label>
                        <input type="text" id="cust-pincode" class="form-control" value="${c.pincode || ''}" placeholder="e.g. 781005">
                    </div>
                </div>

                <div class="form-group">
                    <label class="form-label">Address (Auto-populated from GST)</label>
                    <textarea id="cust-address" class="form-control" rows="2" placeholder="Billing & Registered Address">${c.billing_address || c.address || ''}</textarea>
                </div>
            </form>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
            <button type="button" class="btn btn-primary" onclick="App.saveCustomerSubmit()">💾 Save Client</button>
        `;

        this.showAppModal(`👥 ${id ? 'Edit Client / Party' : 'Add New Client / Party'}`, bodyHtml, footerHtml);
    },

    async saveCustomerSubmit() {
        const id = document.getElementById('cust-id').value;
        const name = document.getElementById('cust-name').value.trim();
        if (!name) {
            this.showToast('Client Name is required.', 'error');
            return;
        }

        const isGstRadio = document.querySelector('input[name="cust_is_gst"]:checked');
        const isGst = isGstRadio ? parseInt(isGstRadio.value) : 0;
        const gstin = isGst ? document.getElementById('cust-gstin').value.trim().toUpperCase() : '';

        if (isGst && !gstin) {
            this.showToast('Please enter 15-digit GSTIN for GST Registered client.', 'error');
            return;
        }
        if (isGst && gstin.length !== 15) {
            this.showToast('GSTIN must be exactly 15 characters long.', 'error');
            return;
        }

        const stateSelect = document.getElementById('cust-state-select');
        const stateName = stateSelect ? stateSelect.value : 'Assam';
        const stateOption = stateSelect ? stateSelect.options[stateSelect.selectedIndex] : null;
        const stateCode = stateOption ? stateOption.getAttribute('data-code') || '18' : '18';

        const fd = new FormData();
        if (id && id != 0) fd.append('id', id);
        fd.append('name', name);
        fd.append('company_name', document.getElementById('cust-company').value.trim());
        fd.append('mobile', document.getElementById('cust-mobile').value.trim());
        fd.append('email', document.getElementById('cust-email').value.trim());
        fd.append('is_gst_registered', isGst);
        fd.append('gstin', gstin);
        if (isGst) {
            fd.append('gst_type', document.getElementById('cust-gst-type').value);
            fd.append('pan', document.getElementById('cust-pan').value.trim());
        }
        fd.append('billing_address', document.getElementById('cust-address').value.trim());
        fd.append('state', stateName);
        fd.append('state_code', stateCode);
        const pinEl = document.getElementById('cust-pincode');
        if (pinEl) fd.append('pincode', pinEl.value.trim());

        const executeCustSave = async (token = '') => {
            if (token) fd.append('admin_security_token', token);
            const res = await fetch('api/api.php?action=save_customer', { method: 'POST', body: fd });
            const json = await res.json();
            
            if (json.success) {
                this.showToast(json.message, 'success');
                this.closeAppModal();

                // Refresh available customers
                const custRes = await fetch('api/api.php?action=get_customers');
                const custJson = await custRes.json();
                this.availableCustomers = custJson.data || [];

                const newId = json.data ? json.data.id : null;

                // If on Create Invoice screen, update dropdown & auto-select
                const invSelect = document.getElementById('inv-customer-select');
                if (invSelect) {
                    invSelect.innerHTML = `
                        <option value="">-- Select Client --</option>
                        <option value="NEW" style="font-weight: bold; color: #2563eb;">+ Add New Client</option>
                        ${this.availableCustomers.map(c => `<option value="${c.id}">${c.name} ${c.gstin ? '('+c.gstin+')' : ''}</option>`).join('')}
                    `;
                    if (newId) {
                        invSelect.value = newId;
                        this.onCustomerSelectChange(newId);
                    }
                }

                // If on Create Quotation screen, update dropdown & auto-select
                const quoteSelect = document.getElementById('quote-cust-select');
                if (quoteSelect) {
                    quoteSelect.innerHTML = `
                        <option value="">-- Select Client --</option>
                        <option value="NEW" style="font-weight: bold; color: #2563eb;">+ Add New Client</option>
                        ${this.availableCustomers.map(c => `<option value="${c.id}">${c.name} (${c.mobile || 'No Mobile'}) - ${c.gstin || 'URP'}</option>`).join('')}
                    `;
                    if (newId) {
                        quoteSelect.value = newId;
                        this.onClientSelectChange(newId);
                    }
                }

                if (this.currentView === 'customers') {
                    this.loadCustomers();
                }
            } else {
                this.showToast(json.message || 'Error saving client.', 'error');
            }
        };

        if (id && id != '0') {
            this.requireAdminOtp(`Update Client / Party: ${name}`, executeCustSave);
        } else {
            executeCustSave();
        }
    },

    async openProductModal(id = null) {
        let p = { id: 0, name: '', type: 'Service', selling_price: 0, purchase_price: 0, gst_rate: 18, unit: 'Service', hsn_sac: '' };
        if (id) {
            const res = await fetch(`api/api.php?action=get_products`);
            const list = (await res.json()).data || [];
            p = list.find(item => item.id == id) || p;
        }

        const bodyHtml = `
            <form id="product-form">
                <input type="hidden" id="prod-id" value="${p.id || 0}">
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Service / Product Name *</label>
                        <input type="text" id="prod-name" class="form-control" value="${p.name || ''}" placeholder="e.g. Web Development / Hosting" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Type</label>
                        <select id="prod-type" class="form-control">
                            <option value="Service" ${p.type==='Service'?'selected':''}>Service</option>
                            <option value="Product" ${p.type==='Product'?'selected':''}>Product / Goods</option>
                        </select>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Selling Price (₹) *</label>
                        <input type="number" step="0.01" id="prod-selling" class="form-control" value="${p.selling_price || 0}" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Purchase Price (₹)</label>
                        <input type="number" step="0.01" id="prod-purchase" class="form-control" value="${p.purchase_price || 0}">
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">GST Tax Rate (%)</label>
                        <select id="prod-gst" class="form-control">
                            <option value="0" ${p.gst_rate==0?'selected':''}>0%</option>
                            <option value="5" ${p.gst_rate==5?'selected':''}>5%</option>
                            <option value="12" ${p.gst_rate==12?'selected':''}>12%</option>
                            <option value="18" ${p.gst_rate==18||!p.gst_rate?'selected':''}>18%</option>
                            <option value="28" ${p.gst_rate==28?'selected':''}>28%</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">HSN / SAC Code</label>
                        <input type="text" id="prod-hsn" class="form-control" value="${p.hsn_sac || ''}" placeholder="998314">
                    </div>
                </div>
            </form>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
            <button type="button" class="btn btn-primary" onclick="App.saveProductSubmit()">💾 Save Service</button>
        `;

        this.showAppModal(`📦 ${id ? 'Edit Service / Product' : 'Add New Service / Product'}`, bodyHtml, footerHtml);
    },

    async saveProductSubmit() {
        const id = document.getElementById('prod-id').value;
        const name = document.getElementById('prod-name').value.trim();
        if (!name) {
            this.showToast('Service Name is required.', 'error');
            return;
        }

        const fd = new FormData();
        if (id && id != 0) fd.append('id', id);
        fd.append('name', name);
        fd.append('type', document.getElementById('prod-type').value);
        fd.append('selling_price', document.getElementById('prod-selling').value || 0);
        fd.append('purchase_price', document.getElementById('prod-purchase').value || 0);
        fd.append('gst_rate', document.getElementById('prod-gst').value || 18);
        fd.append('hsn_sac', document.getElementById('prod-hsn').value.trim());
        fd.append('unit', document.getElementById('prod-type').value === 'Service' ? 'Service' : 'PCS');

        const executeProductSave = async (token = '') => {
            if (token) fd.append('admin_security_token', token);
            const res = await fetch('api/api.php?action=save_product', { method: 'POST', body: fd });
            const json = await res.json();
            this.showToast(json.message, json.success ? 'success' : 'error');
            if (json.success) {
                this.closeAppModal();
                if (this.currentView === 'products') {
                    this.loadProducts();
                }
            }
        };

        if (id && id != '0') {
            this.requireAdminOtp(`Update Service / Product: ${name}`, executeProductSave);
        } else {
            executeProductSave();
        }
    },

    async openSupplierModal(id = null) {
        let s = { id: 0, name: '', company_name: '', mobile: '', email: '', gstin: '', address: '', state: 'Assam', state_code: '18', opening_balance: 0 };
        if (id) {
            const res = await fetch(`api/api.php?action=get_suppliers`);
            const list = (await res.json()).data || [];
            s = list.find(item => item.id == id) || s;
        }

        const bodyHtml = `
            <form id="supplier-form">
                <input type="hidden" id="supp-id" value="${s.id || 0}">
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Vendor / Supplier Name *</label>
                        <input type="text" id="supp-name" class="form-control" value="${s.name || ''}" placeholder="e.g. Acme Software Services" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Company Name</label>
                        <input type="text" id="supp-company" class="form-control" value="${s.company_name || ''}" placeholder="Company Ltd">
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Mobile Number</label>
                        <input type="text" id="supp-mobile" class="form-control" value="${s.mobile || ''}" placeholder="9876543210">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Email Address</label>
                        <input type="email" id="supp-email" class="form-control" value="${s.email || ''}" placeholder="vendor@example.com">
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">GSTIN (Optional)</label>
                        <input type="text" id="supp-gstin" class="form-control" value="${s.gstin || ''}" placeholder="18ABCDE1234F1Z5">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Opening Balance Payable (₹)</label>
                        <input type="number" step="0.01" id="supp-balance" class="form-control" value="${s.opening_balance || 0}" placeholder="0.00">
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Address</label>
                    <textarea id="supp-address" class="form-control" rows="2" placeholder="Full Address">${s.address || ''}</textarea>
                </div>
            </form>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
            <button type="button" class="btn btn-primary" onclick="App.saveSupplierSubmit()">💾 Save Vendor</button>
        `;

        this.showAppModal(`🏬 ${id ? 'Edit Vendor / Supplier' : 'Add New Vendor / Supplier'}`, bodyHtml, footerHtml);
    },

    async saveSupplierSubmit() {
        const id = document.getElementById('supp-id').value;
        const name = document.getElementById('supp-name').value.trim();
        if (!name) {
            this.showToast('Vendor Name is required.', 'error');
            return;
        }

        const fd = new FormData();
        if (id && id != 0) fd.append('id', id);
        fd.append('name', name);
        fd.append('company_name', document.getElementById('supp-company').value.trim());
        fd.append('mobile', document.getElementById('supp-mobile').value.trim());
        fd.append('email', document.getElementById('supp-email').value.trim());
        fd.append('gstin', document.getElementById('supp-gstin').value.trim());
        fd.append('address', document.getElementById('supp-address').value.trim());
        fd.append('opening_balance', document.getElementById('supp-balance').value || 0);

        const res = await fetch('api/api.php?action=save_supplier', { method: 'POST', body: fd });
        const json = await res.json();
        this.showToast(json.message, json.success ? 'success' : 'error');
        this.closeAppModal();
        if (this.currentView === 'suppliers') {
            this.loadSuppliers();
        }
    },

    async openCreatePurchaseModal() {
        const suppRes = await fetch('api/api.php?action=get_suppliers');
        const suppliers = (await suppRes.json()).data || [];
        
        const prodRes = await fetch('api/api.php?action=get_products');
        const products = (await prodRes.json()).data || [];

        const supplierOptions = suppliers.length === 0 
            ? '<option value="">-- No Vendors Found (Click + Add Vendor) --</option>'
            : suppliers.map(s => `<option value="${s.id}">${s.name} ${s.company_name ? '('+s.company_name+')' : ''}</option>`).join('');

        const productOptions = products.map(p => `<option value="${p.id}" data-price="${p.purchase_price || p.selling_price || 0}" data-gst="${p.gst_rate || 18}">${p.name} (Rate: ₹${p.purchase_price || p.selling_price || 0}, GST: ${p.gst_rate || 18}%)</option>`).join('');

        const defaultBillNo = "BILL-" + Math.floor(10000 + Math.random() * 90000);
        const today = new Date().toISOString().split('T')[0];

        const bodyHtml = `
            <form id="purchase-bill-form">
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Vendor / Supplier *</label>
                        <div style="display: flex; gap: 8px;">
                            <select id="pur-supplier-id" class="form-control" required style="flex: 1;">
                                ${supplierOptions}
                            </select>
                            <button type="button" class="btn btn-outline" onclick="App.openSupplierModal()" style="padding: 6px 10px; font-size: 0.8rem;" title="Add New Vendor">+ New Vendor</button>
                        </div>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Vendor Invoice / Bill No *</label>
                        <input type="text" id="pur-bill-no" class="form-control" value="${defaultBillNo}" required>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Purchase Date</label>
                        <input type="date" id="pur-date" class="form-control" value="${today}" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Place of Supply</label>
                        <select id="pur-pos" class="form-control">
                            <option value="Assam" data-code="18" selected>Assam (18)</option>
                            <option value="Delhi" data-code="07">Delhi (07)</option>
                            <option value="Maharashtra" data-code="27">Maharashtra (27)</option>
                            <option value="Karnataka" data-code="29">Karnataka (29)</option>
                            <option value="West Bengal" data-code="19">West Bengal (19)</option>
                        </select>
                    </div>
                </div>

                <h4 style="margin: 20px 0 12px 0; font-size: 0.88rem; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">Purchase Bill Items</h4>

                <div style="display: grid; grid-template-columns: 2.5fr 1fr 1fr 1fr 40px; gap: 10px; font-weight: 700; font-size: 0.75rem; color: #64748b; text-transform: uppercase; margin-bottom: 6px; padding: 0 2px;">
                    <div>Item / Service</div>
                    <div>Rate (₹)</div>
                    <div>Qty</div>
                    <div>GST %</div>
                    <div></div>
                </div>

                <div id="pur-items-container">
                    <div class="pur-item-row" style="display: grid; grid-template-columns: 2.5fr 1fr 1fr 1fr 40px; gap: 10px; align-items: center; margin-bottom: 10px;">
                        <select class="form-control pur-item-prod" onchange="App.onPurItemSelect(this)" required>
                            <option value="">-- Select Item / Service --</option>
                            ${productOptions}
                        </select>
                        <input type="number" step="0.01" class="form-control pur-item-rate" placeholder="0.00" oninput="App.calcPurTotal()" required>
                        <input type="number" step="0.1" class="form-control pur-item-qty" placeholder="1" value="1" oninput="App.calcPurTotal()" required>
                        <select class="form-control pur-item-gst" onchange="App.calcPurTotal()">
                            <option value="0">0%</option>
                            <option value="5">5%</option>
                            <option value="12">12%</option>
                            <option value="18" selected>18%</option>
                            <option value="28">28%</option>
                        </select>
                        <button type="button" onclick="this.parentElement.remove(); App.calcPurTotal();" class="btn btn-outline" style="padding: 8px; color: #ef4444; text-align: center; border-color: #fee2e2; background: #fff5f5;" title="Remove Item">&times;</button>
                    </div>
                </div>

                <div style="margin-top: 12px;">
                    <button type="button" class="btn btn-outline" onclick="App.addPurItemRow()" style="font-size: 0.82rem; border-style: dashed; border-color: #cbd5e1;">➕ Add Line Item</button>
                </div>

                <div style="margin-top: 20px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center;">
                    <span style="font-weight: 700; color: #166534; font-size: 0.9rem;">Grand Total Bill Amount:</span>
                    <strong id="pur-grand-total" style="font-size: 1.4rem; color: #15803d; font-weight: 800;">₹ 0.00</strong>
                </div>
            </form>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
            <button type="button" class="btn btn-primary" onclick="App.savePurchaseSubmit()">💾 Save Purchase Bill</button>
        `;

        this.showAppModal(`🛒 Record Vendor Purchase Bill`, bodyHtml, footerHtml);
        this.calcPurTotal();
    },

    onPurItemSelect(selectElem) {
        const row = selectElem.parentElement;
        const opt = selectElem.options[selectElem.selectedIndex];
        if (opt && opt.dataset) {
            row.querySelector('.pur-item-rate').value = opt.dataset.price || 0;
            row.querySelector('.pur-item-gst').value = opt.dataset.gst || 18;
        }
        this.calcPurTotal();
    },

    addPurItemRow() {
        const prodSelect = document.querySelector('.pur-item-prod');
        if (!prodSelect) return;
        const container = document.getElementById('pur-items-container');
        const newRow = document.createElement('div');
        newRow.className = 'pur-item-row';
        newRow.style.cssText = 'display: grid; grid-template-columns: 2.5fr 1fr 1fr 1fr 40px; gap: 10px; align-items: center; margin-bottom: 10px;';
        newRow.innerHTML = `
            <select class="form-control pur-item-prod" onchange="App.onPurItemSelect(this)" required>
                ${prodSelect.innerHTML}
            </select>
            <input type="number" step="0.01" class="form-control pur-item-rate" placeholder="Rate ₹" oninput="App.calcPurTotal()" required>
            <input type="number" step="0.1" class="form-control pur-item-qty" placeholder="Qty" value="1" oninput="App.calcPurTotal()" required>
            <select class="form-control pur-item-gst" onchange="App.calcPurTotal()">
                <option value="0">0%</option>
                <option value="5">5%</option>
                <option value="12">12%</option>
                <option value="18" selected>18%</option>
                <option value="28">28%</option>
            </select>
            <button type="button" onclick="this.parentElement.remove(); App.calcPurTotal();" class="btn btn-outline" style="padding: 6px; color: #ef4444; text-align: center;">&times;</button>
        `;
        container.appendChild(newRow);
        this.calcPurTotal();
    },

    calcPurTotal() {
        let total = 0;
        const rows = document.querySelectorAll('.pur-item-row');
        rows.forEach(r => {
            const rate = parseFloat(r.querySelector('.pur-item-rate')?.value || 0);
            const qty = parseFloat(r.querySelector('.pur-item-qty')?.value || 0);
            const gst = parseFloat(r.querySelector('.pur-item-gst')?.value || 0);
            const taxable = rate * qty;
            const tax = (taxable * gst) / 100;
            total += (taxable + tax);
        });
        const gtElem = document.getElementById('pur-grand-total');
        if (gtElem) gtElem.textContent = `₹ ${total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
    },

    async savePurchaseSubmit() {
        const suppId = document.getElementById('pur-supplier-id').value;
        if (!suppId) {
            this.showToast('Please select or add a vendor/supplier.', 'error');
            return;
        }

        const billNo = document.getElementById('pur-bill-no').value.trim();
        if (!billNo) {
            this.showToast('Vendor Bill Number is required.', 'error');
            return;
        }

        const items = [];
        const rows = document.querySelectorAll('.pur-item-row');
        rows.forEach(r => {
            const prodId = r.querySelector('.pur-item-prod').value;
            const rate = parseFloat(r.querySelector('.pur-item-rate').value || 0);
            const qty = parseFloat(r.querySelector('.pur-item-qty').value || 0);
            const gst = parseFloat(r.querySelector('.pur-item-gst').value || 18);
            if (prodId && rate > 0 && qty > 0) {
                items.push({
                    product_id: prodId,
                    rate: rate,
                    quantity: qty,
                    discount: 0,
                    gst_rate: gst
                });
            }
        });

        if (items.length === 0) {
            this.showToast('Please select at least one valid item to add to the purchase bill.', 'error');
            return;
        }

        const posSelect = document.getElementById('pur-pos');
        const posOpt = posSelect.options[posSelect.selectedIndex];

        const fd = new FormData();
        fd.append('supplier_id', suppId);
        fd.append('supplier_invoice_no', billNo);
        fd.append('purchase_date', document.getElementById('pur-date').value);
        fd.append('place_of_supply', posSelect.value);
        fd.append('place_of_supply_code', posOpt.dataset.code || '18');
        fd.append('items', JSON.stringify(items));

        const res = await fetch('api/api.php?action=create_purchase', { method: 'POST', body: fd });
        const json = await res.json();
        this.showToast(json.message, json.success ? 'success' : 'error');
        this.closeAppModal();
        if (this.currentView === 'purchases') {
            this.loadPurchases();
        }
    },

    // ====================================================
    // 🏦 MULTI-ACCOUNT ACCOUNTING & FINANCIAL MANAGEMENT
    // ====================================================

    // Helper: Currency Formatter (INR)
    formatInr(val) {
        return '₹ ' + (parseFloat(val) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },

    // 1. BANK & CASH ACCOUNTS MANAGEMENT
    async loadAccountingAccounts() {
        const container = document.getElementById('view-container');
        try {
            const [res, splitsRes] = await Promise.all([
                fetch('api/api.php?action=get_bank_accounts'),
                fetch('api/api.php?action=get_partner_splits_history')
            ]);
            const json = await res.json();
            const splitsJson = await splitsRes.json();
            const data = json.data || { accounts: [], financial_accounts: [], partner_accounts: [], stats: {} };
            const financialAccounts = data.financial_accounts || data.accounts || [];
            const partnerAccounts = data.partner_accounts || [];
            const allAccounts = data.all_accounts || [...financialAccounts, ...partnerAccounts];
            const stats = data.stats || {};
            const splitHistory = (splitsJson.data && splitsJson.data.splits) || [];

            const currentFy = data.current_financial_year || this.currentFinancialYear;
            const fyName = currentFy ? currentFy.name : (stats.financial_year_name || 'Active FY');
            const fyRange = (data.financial_year_scope && data.financial_year_scope.start_date)
                ? `${data.financial_year_scope.start_date} to ${data.financial_year_scope.end_date}`
                : (currentFy ? `${currentFy.start_date} to ${currentFy.end_date}` : '');

            const fmt = this.formatInr;

            const html = `
                <div style="max-width: 1250px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px;">
                    <!-- Top Action Bar -->
                    <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; background: #ffffff; padding: 18px 24px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); flex-wrap: wrap; gap: 12px;">
                        <div>
                            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                                <h3 style="margin: 0; font-size: 1.25rem; font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 10px;">
                                    <i class="fa-solid fa-building-columns" style="color: #2563eb;"></i> Bank & Cash Accounts
                                </h3>
                                <span style="background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; font-size: 0.78rem; font-weight: 700; padding: 4px 10px; border-radius: 20px; display: inline-flex; align-items: center; gap: 6px;">
                                    <i class="fa-solid fa-calendar-check"></i> Session: FY ${fyName} ${fyRange ? `(${fyRange})` : ''}
                                </span>
                            </div>
                            <p style="margin: 4px 0 0 0; color: #64748b; font-size: 0.85rem;">Showing opening balances, period inflows/outflows & net closing balances scoped to FY ${fyName}.</p>
                        </div>
                        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                            <button onclick="App.openAccountModal(null, 'financial')" class="btn btn-primary" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-circle-plus"></i> + Add Financial Account
                            </button>
                            <button onclick="App.openAccountModal(null, 'partner')" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px; border-color: #8b5cf6; color: #6d28d9; font-weight: 600;">
                                <i class="fa-solid fa-user-plus"></i> + Add Partner Sub-Account
                            </button>
                            <button onclick="App.openPartnerSplitModal()" class="btn" style="display: inline-flex; align-items: center; gap: 6px; background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); color: #ffffff; border: none; font-weight: 700; box-shadow: 0 4px 12px rgba(124, 58, 237, 0.25); border-radius: 8px;">
                                <i class="fa-solid fa-bolt-lightning" style="color: #facc15;"></i> ⚡ Profit Split (20/48/32)
                            </button>
                            <button onclick="App.openTransferModal()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px; border-color: #f59e0b; color: #d97706;">
                                <i class="fa-solid fa-money-bill-transfer"></i> ⇄ Transfer Funds
                            </button>
                            <button onclick="App.navigateTo('accounting_transactions')" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-receipt"></i> All Transactions
                            </button>
                            <button onclick="App.navigateTo('accounting_partner_report')" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px; border-color: #0284c7; color: #0369a1; font-weight: 700;">
                                <i class="fa-solid fa-chart-pie"></i> Partner & Expense Report
                            </button>
                            <button onclick="App.loadAccountingAccounts()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-arrows-rotate"></i>
                            </button>
                        </div>
                    </div>

                    <!-- KPI Summary Cards (Financial Accounts Only vs Partner Distributed) -->
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px;">
                        <div style="background: linear-gradient(135deg, #059669 0%, #10b981 100%); color: white; padding: 20px; border-radius: 12px; box-shadow: var(--shadow);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.9;">Total Company Liquidity</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-vault"></i></span>
                            </div>
                            <div style="font-size: 1.6rem; font-weight: 800; letter-spacing: -0.5px;">${fmt(stats.total_liquidity || 0)}</div>
                            <span style="font-size: 0.76rem; opacity: 0.9;"><i class="fa-solid fa-circle-check"></i> Net across ${stats.total_accounts || financialAccounts.length} operational financial accounts</span>
                        </div>

                        <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Bank Accounts Balance</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: #eff6ff; color: #2563eb; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-building-columns"></i></span>
                            </div>
                            <div style="font-size: 1.45rem; font-weight: 800; color: #0f172a;">${fmt(stats.total_bank || 0)}</div>
                            <span style="font-size: 0.76rem; color: #2563eb; font-weight: 600;"><i class="fa-solid fa-shield-halved"></i> Institutional Bank Funds</span>
                        </div>

                        <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Cash & Wallets</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: #f0fdfa; color: #0d9488; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-money-bill-wave"></i></span>
                            </div>
                            <div style="font-size: 1.45rem; font-weight: 800; color: #0f172a;">${fmt(stats.total_cash || 0)}</div>
                            <span style="font-size: 0.76rem; color: #0d9488; font-weight: 600;"><i class="fa-solid fa-wallet"></i> Cash in Hand & Digital</span>
                        </div>

                        <div style="background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); color: white; padding: 20px; border-radius: 12px; box-shadow: var(--shadow);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.95;">Partner Distributed Capital</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-handshake"></i></span>
                            </div>
                            <div style="font-size: 1.6rem; font-weight: 800; letter-spacing: -0.5px;">${fmt(stats.total_partner_distributed || 0)}</div>
                            <span style="font-size: 0.72rem; background: rgba(255,255,255,0.2); padding: 3px 8px; border-radius: 9999px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; margin-top: 4px;">
                                <i class="fa-solid fa-shield-halved"></i> 100% Separate from Company Liquidity
                            </span>
                        </div>
                    </div>

                    <!-- Section 1: Operational Financial Accounts -->
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; flex-wrap: wrap; gap: 10px;">
                            <div>
                                <h4 style="margin: 0; font-size: 1.1rem; font-weight: 700; color: #1e293b; display: flex; align-items: center; gap: 8px;">
                                    <i class="fa-solid fa-building-columns" style="color: #2563eb;"></i> Operational Financial Accounts
                                    <span class="badge" style="background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; font-size: 0.72rem; padding: 2px 8px; border-radius: 9999px;">${financialAccounts.length} Active</span>
                                </h4>
                                <p style="margin: 3px 0 0 0; color: #64748b; font-size: 0.82rem;">Primary operating accounts for business sales, client invoice receipts, vendor payouts & operational overheads.</p>
                            </div>
                            <button onclick="App.openAccountModal(null, 'financial')" class="btn btn-primary" style="padding: 6px 14px; font-size: 0.82rem; display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-plus"></i> Add Financial Account
                            </button>
                        </div>

                        ${financialAccounts.length === 0 ? `
                            <div style="background: #ffffff; border: 1px dashed #cbd5e1; border-radius: 12px; padding: 28px; text-align: center; color: #64748b;">
                                <p style="margin: 0 0 12px 0;">No operational financial accounts set up yet.</p>
                                <button onclick="App.openAccountModal(null, 'financial')" class="btn btn-primary">+ Add First Account</button>
                            </div>
                        ` : `
                            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 20px;">
                                ${financialAccounts.map(acc => {
                                    const isBank = acc.account_type === 'Bank';
                                    const isCash = acc.account_type === 'Cash';
                                    const iconClass = isBank ? 'fa-building-columns' : (isCash ? 'fa-money-bill-wave' : 'fa-wallet');
                                    const iconBg = isBank ? '#eff6ff' : (isCash ? '#ecfdf5' : '#fffbeb');
                                    const iconColor = isBank ? '#2563eb' : (isCash ? '#059669' : '#d97706');
                                    const balColor = acc.current_balance >= 0 ? '#059669' : '#ef4444';

                                    return `
                                        <div style="background: #ffffff; border-radius: 14px; border: 1px solid #e2e8f0; padding: 20px; box-shadow: var(--shadow-sm); display: flex; flex-direction: column; justify-content: space-between; transition: transform 0.2s, box-shadow 0.2s;" onmouseenter="this.style.boxShadow='var(--shadow)'" onmouseleave="this.style.boxShadow='var(--shadow-sm)'">
                                            <div>
                                                <!-- Card Header -->
                                                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
                                                    <div style="display: flex; align-items: center; gap: 12px;">
                                                        <div style="width: 42px; height: 42px; border-radius: 10px; background: ${iconBg}; color: ${iconColor}; display: flex; align-items: center; justify-content: center; font-size: 1.15rem;">
                                                            <i class="fa-solid ${iconClass}"></i>
                                                        </div>
                                                        <div>
                                                            <h4 style="margin: 0; font-size: 1.05rem; font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 6px;">
                                                                ${acc.account_name}
                                                                ${acc.is_default == 1 ? '<span class="badge" style="background: #dbeafe; color: #1e40af; font-size: 0.65rem; padding: 2px 6px;">Primary</span>' : ''}
                                                            </h4>
                                                            <span style="font-size: 0.78rem; color: #64748b; font-weight: 500;">
                                                                ${acc.account_type} ${acc.bank_name ? '&bull; ' + acc.bank_name : ''}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div style="display: flex; gap: 4px;">
                                                        <button onclick='App.openAccountModal(${JSON.stringify(acc).replace(/'/g, "&apos;")})' class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem;" title="Edit Account">
                                                            <i class="fa-solid fa-pen"></i>
                                                        </button>
                                                        ${acc.is_default != 1 ? `
                                                            <button onclick="App.deleteAccount(${acc.id}, '${acc.account_name.replace(/'/g, "\\'")}')" class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem; color: #ef4444; border-color: #fecaca;" title="Delete Account">
                                                                <i class="fa-solid fa-trash"></i>
                                                            </button>
                                                        ` : ''}
                                                    </div>
                                                </div>

                                                <!-- Bank Meta details if bank -->
                                                ${isBank && acc.account_number ? `
                                                    <div style="background: #f8fafc; border-radius: 8px; padding: 8px 12px; margin-bottom: 14px; font-size: 0.8rem; color: #475569; display: flex; flex-direction: column; gap: 3px;">
                                                        <div style="display: flex; justify-content: space-between;">
                                                            <span>A/c No:</span>
                                                            <strong style="color: #0f172a; letter-spacing: 0.5px;">${acc.account_number}</strong>
                                                        </div>
                                                        ${acc.ifsc_code ? `
                                                            <div style="display: flex; justify-content: space-between;">
                                                                <span>IFSC:</span>
                                                                <strong style="color: #0f172a;">${acc.ifsc_code}</strong>
                                                            </div>
                                                        ` : ''}
                                                        ${acc.branch ? `
                                                            <div style="display: flex; justify-content: space-between;">
                                                                <span>Branch:</span>
                                                                <span>${acc.branch}</span>
                                                            </div>
                                                        ` : ''}
                                                    </div>
                                                ` : '<div style="height: 10px;"></div>'}

                                                <!-- Balance Display -->
                                                <div style="margin-bottom: 14px;">
                                                    <span style="font-size: 0.75rem; font-weight: 600; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px;">Available Real-Time Balance</span>
                                                    <div style="font-size: 1.65rem; font-weight: 800; color: ${balColor}; letter-spacing: -0.5px;">
                                                        ${fmt(acc.current_balance)}
                                                    </div>
                                                </div>

                                                <!-- Flow Stats Bar -->
                                                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; border-top: 1px solid #f1f5f9; padding-top: 10px; margin-bottom: 16px; font-size: 0.78rem;">
                                                    <div>
                                                        <span style="color: #64748b; display: block;">Total Inflow</span>
                                                        <strong style="color: #059669;">+ ${fmt(acc.total_income + acc.transfers_in + acc.payments_in)}</strong>
                                                    </div>
                                                    <div>
                                                        <span style="color: #64748b; display: block;">Total Outflow</span>
                                                        <strong style="color: #dc2626;">- ${fmt(acc.total_expense + acc.transfers_out + acc.payments_out)}</strong>
                                                    </div>
                                                </div>
                                            </div>

                                            <!-- Card Footer Actions -->
                                            <div style="display: flex; gap: 6px; border-top: 1px solid #f1f5f9; padding-top: 12px; flex-wrap: wrap;">
                                                <button onclick="App.openIncomeModal(null, ${acc.id})" class="btn btn-outline" style="flex: 1; min-width: 70px; padding: 6px 6px; font-size: 0.75rem; border-color: #10b981; color: #059669; display: flex; align-items: center; justify-content: center; gap: 4px;">
                                                    <i class="fa-solid fa-plus"></i> Income
                                                </button>
                                                <button onclick="App.openExpenseModal(null, ${acc.id})" class="btn btn-outline" style="flex: 1; min-width: 70px; padding: 6px 6px; font-size: 0.75rem; border-color: #ef4444; color: #dc2626; display: flex; align-items: center; justify-content: center; gap: 4px;">
                                                    <i class="fa-solid fa-minus"></i> Expense
                                                </button>
                                                <button onclick="App.openTransferModal(${acc.id})" class="btn btn-outline" style="flex: 1; min-width: 70px; padding: 6px 6px; font-size: 0.75rem; border-color: #f59e0b; color: #d97706; display: flex; align-items: center; justify-content: center; gap: 4px;">
                                                    <i class="fa-solid fa-arrow-right-arrow-left"></i> Transfer
                                                </button>
                                                <button onclick="App.openPartnerSplitModal(${acc.id})" class="btn btn-outline" style="flex: 1; min-width: 70px; padding: 6px 6px; font-size: 0.75rem; border-color: #8b5cf6; color: #7c3aed; display: flex; align-items: center; justify-content: center; gap: 4px;" title="Split Net Profit (20% Company, 48% Koushik, 32% Mumshad)">
                                                    <i class="fa-solid fa-bolt-lightning"></i> Split
                                                </button>
                                                <button onclick="App.loadAccountingTransactions({ account_id: ${acc.id} })" class="btn btn-outline" style="padding: 6px 8px; font-size: 0.75rem;" title="View Statement Ledger">
                                                    <i class="fa-solid fa-book"></i>
                                                </button>
                                            </div>
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        `}
                    </div>

                    <!-- Section 2: Partner Share Sub-Accounts (Separated from Financial Accounts) -->
                    <div style="background: #faf5ff; border: 1px solid #e9d5ff; border-radius: 16px; padding: 22px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 10px;">
                            <div>
                                <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                                    <h4 style="margin: 0; font-size: 1.15rem; font-weight: 800; color: #581c87; display: flex; align-items: center; gap: 8px;">
                                        <i class="fa-solid fa-handshake" style="color: #7c3aed;"></i> Partner Share Sub-Accounts
                                    </h4>
                                    <span class="badge" style="background: #ede9fe; color: #6d28d9; border: 1px solid #c4b5fd; font-weight: 700; font-size: 0.74rem; padding: 3px 10px; border-radius: 9999px;">
                                        <i class="fa-solid fa-shield-halved"></i> Separated from Financial Accounts
                                    </span>
                                    <span class="badge" style="background: #fdf4ff; color: #a21caf; border: 1px solid #f0abfc; font-weight: 700; font-size: 0.74rem; padding: 3px 10px; border-radius: 9999px;">
                                        Sub-Accounts & Equity Ledger
                                    </span>
                                </div>
                                <p style="margin: 4px 0 0 0; color: #6b21a8; font-size: 0.83rem;">
                                    Profit distribution & partner capital sub-accounts. Balances represent distributed shares & owner drawings, kept 100% isolated from company operational liquidity.
                                </p>
                            </div>
                            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                                <button onclick="App.openAccountModal(null, 'partner')" class="btn btn-outline" style="border-color: #8b5cf6; color: #6d28d9; background: #ffffff; font-weight: 700; font-size: 0.82rem; display: inline-flex; align-items: center; gap: 6px;">
                                    <i class="fa-solid fa-user-plus"></i> + Add Partner Sub-Account
                                </button>
                                <button onclick="App.openPartnerSplitModal()" class="btn" style="background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); color: #ffffff; border: none; font-weight: 700; font-size: 0.82rem; padding: 8px 14px; border-radius: 8px; box-shadow: 0 4px 10px rgba(124, 58, 237, 0.25);">
                                    <i class="fa-solid fa-bolt-lightning" style="color: #facc15;"></i> Execute Profit Split
                                </button>
                            </div>
                        </div>

                        ${partnerAccounts.length === 0 ? `
                            <div style="background: #ffffff; border: 1px dashed #d8b4fe; border-radius: 12px; padding: 28px; text-align: center; color: #6b21a8;">
                                <p style="margin: 0 0 12px 0;">No partner share sub-accounts configured yet. Click below to add Koushik (48%) or Mumshad (32%) partner sub-accounts.</p>
                                <button onclick="App.openAccountModal(null, 'partner')" class="btn" style="background: #7c3aed; color: #ffffff;">+ Create Partner Sub-Account</button>
                            </div>
                        ` : `
                            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 20px;">
                                ${partnerAccounts.map(acc => {
                                    const partnerPct = acc.partner_share_pct || (acc.account_name.includes('48') ? '48%' : (acc.account_name.includes('32') ? '32%' : 'Partner'));

                                    return `
                                        <div style="background: #ffffff; border-radius: 14px; border: 1px solid #ddd6fe; border-top: 4px solid #7c3aed; padding: 20px; box-shadow: 0 4px 12px rgba(124, 58, 237, 0.08); display: flex; flex-direction: column; justify-content: space-between; transition: transform 0.2s, box-shadow 0.2s;" onmouseenter="this.style.boxShadow='0 8px 20px rgba(124, 58, 237, 0.16)'" onmouseleave="this.style.boxShadow='0 4px 12px rgba(124, 58, 237, 0.08)'">
                                            <div>
                                                <!-- Partner Header -->
                                                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
                                                    <div style="display: flex; align-items: center; gap: 12px;">
                                                        <div style="width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 1.25rem; box-shadow: 0 4px 10px rgba(124, 58, 237, 0.25);">
                                                            <i class="fa-solid fa-user-check"></i>
                                                        </div>
                                                        <div>
                                                            <h4 style="margin: 0; font-size: 1.05rem; font-weight: 800; color: #0f172a; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                                                                ${acc.account_name}
                                                            </h4>
                                                            <div style="display: flex; gap: 5px; margin-top: 4px; flex-wrap: wrap;">
                                                                <span class="badge" style="background: #f3e8ff; color: #7e22ce; font-weight: 700; font-size: 0.68rem; padding: 2px 7px; border-radius: 9999px;">
                                                                    <i class="fa-solid fa-chart-pie"></i> ${partnerPct.toString().includes('%') ? partnerPct : partnerPct + '%'} Profit Share
                                                                </span>
                                                                <span class="badge" style="background: #ede9fe; color: #4338ca; font-weight: 700; font-size: 0.68rem; padding: 2px 7px; border-radius: 9999px;">
                                                                    Sub-Account
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div style="display: flex; gap: 4px;">
                                                        <button onclick='App.openAccountModal(${JSON.stringify(acc).replace(/'/g, "&apos;")})' class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem; border-color: #c4b5fd; color: #7c3aed;" title="Edit Partner Sub-Account">
                                                            <i class="fa-solid fa-pen"></i>
                                                        </button>
                                                        <button onclick="App.deleteAccount(${acc.id}, '${acc.account_name.replace(/'/g, "\\'")}')" class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem; color: #ef4444; border-color: #fecaca;" title="Delete Sub-Account">
                                                            <i class="fa-solid fa-trash"></i>
                                                        </button>
                                                    </div>
                                                </div>

                                                <!-- Sub-Account Linked Parent Info -->
                                                <div style="background: #f8fafc; border: 1px solid #f1f5f9; border-radius: 8px; padding: 8px 12px; margin-bottom: 14px; font-size: 0.78rem; color: #475569; display: flex; justify-content: space-between; align-items: center;">
                                                    <span style="display: flex; align-items: center; gap: 5px;">
                                                        <i class="fa-solid fa-link" style="color: #7c3aed;"></i> Sub-Account of:
                                                    </span>
                                                    <strong style="color: #1e293b;">${acc.parent_account_name || 'Primary Financial Account'}</strong>
                                                </div>

                                                <!-- Partner Balance Display -->
                                                <div style="margin-bottom: 12px;">
                                                    <span style="font-size: 0.74rem; font-weight: 700; text-transform: uppercase; color: #6b21a8; letter-spacing: 0.5px;">
                                                        Partner Distributed Balance / Capital
                                                    </span>
                                                    <div style="font-size: 1.7rem; font-weight: 800; color: #7c3aed; letter-spacing: -0.5px;">
                                                        ${fmt(acc.current_balance)}
                                                    </div>
                                                </div>

                                                <!-- Recently Credited Amount Display -->
                                                <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 9px 12px; margin-bottom: 14px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                                    <div>
                                                        <span style="font-size: 0.7rem; font-weight: 700; text-transform: uppercase; color: #166534; letter-spacing: 0.5px; display: flex; align-items: center; gap: 5px;">
                                                            <i class="fa-solid fa-arrow-down-left" style="color: #16a34a;"></i> Recently Credited Amount
                                                        </span>
                                                        <div style="font-size: 1.15rem; font-weight: 800; color: #15803d; margin-top: 1px;">
                                                            ${(acc.last_credited_amount && acc.last_credited_amount > 0) ? fmt(acc.last_credited_amount) : '₹ 0.00'}
                                                        </div>
                                                    </div>
                                                    <div style="text-align: right;">
                                                        ${(acc.last_credited_amount && acc.last_credited_amount > 0) ? `
                                                            <span class="badge" style="background: #dcfce7; color: #166534; font-weight: 700; font-size: 0.72rem; padding: 3px 8px; border-radius: 9999px;">
                                                                <i class="fa-solid fa-calendar-check"></i> ${acc.last_credited_date || 'Recent'}
                                                            </span>
                                                            ${acc.last_credited_ref ? `<div style="font-size: 0.68rem; color: #64748b; margin-top: 2px;">Ref: ${acc.last_credited_ref}</div>` : ''}
                                                        ` : `
                                                            <span style="font-size: 0.72rem; color: #94a3b8; font-style: italic;">No credits yet</span>
                                                        `}
                                                    </div>
                                                </div>

                                                <!-- Flow Stats Bar -->
                                                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; border-top: 1px solid #f3e8ff; padding-top: 10px; margin-bottom: 16px; font-size: 0.78rem;">
                                                    <div>
                                                        <span style="color: #64748b; display: block;">Total Share Inflow</span>
                                                        <strong style="color: #7c3aed;">+ ${fmt(acc.transfers_in + acc.total_income)}</strong>
                                                    </div>
                                                    <div>
                                                        <span style="color: #64748b; display: block;">Transfers Out / Draw</span>
                                                        <strong style="color: #dc2626;">- ${fmt(acc.transfers_out + acc.total_expense)}</strong>
                                                    </div>
                                                </div>
                                            </div>

                                            <!-- Card Footer Actions -->
                                            <div style="display: flex; gap: 6px; border-top: 1px solid #f3e8ff; padding-top: 12px; flex-wrap: wrap;">
                                                <button onclick="App.openPartnerSplitModal()" class="btn" style="flex: 1; min-width: 90px; padding: 7px 8px; font-size: 0.76rem; background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); color: #ffffff; border: none; font-weight: 700; border-radius: 8px; display: flex; align-items: center; justify-content: center; gap: 4px;" title="Execute Profit Distribution">
                                                    <i class="fa-solid fa-bolt-lightning" style="color: #facc15;"></i> Split Profit
                                                </button>
                                                <button onclick="App.openTransferModal(${acc.id})" class="btn btn-outline" style="flex: 1; min-width: 80px; padding: 6px 6px; font-size: 0.75rem; border-color: #f59e0b; color: #d97706; display: flex; align-items: center; justify-content: center; gap: 4px;" title="Transfer / Withdraw Funds">
                                                    <i class="fa-solid fa-arrow-right-arrow-left"></i> Transfer
                                                </button>
                                                <button onclick="App.loadAccountingTransactions({ account_id: ${acc.id} })" class="btn btn-outline" style="padding: 6px 10px; font-size: 0.75rem; border-color: #c4b5fd; color: #6d28d9; font-weight: 600; display: flex; align-items: center; gap: 4px;" title="View Partner Statement Ledger">
                                                    <i class="fa-solid fa-book"></i> Ledger
                                                </button>
                                            </div>
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        `}
                    </div>

                    <!-- Partner Profit Splits History Section -->
                    <div style="margin-top: 10px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
                            <h4 style="margin: 0; font-size: 1.05rem; font-weight: 700; color: #1e293b; display: flex; align-items: center; gap: 8px;">
                                <i class="fa-solid fa-clock-rotate-left" style="color: #7c3aed;"></i> Recent Partner Profit Distributions (20% Co / 48% Koushik / 32% Mumshad)
                            </h4>
                            <button onclick="App.openPartnerSplitModal()" class="btn btn-outline" style="font-size: 0.8rem; padding: 4px 10px; border-color: #8b5cf6; color: #7c3aed;">
                                <i class="fa-solid fa-plus"></i> New Profit Split
                            </button>
                        </div>

                        ${splitHistory.length === 0 ? `
                            <div style="background: #ffffff; border: 1px dashed #cbd5e1; border-radius: 12px; padding: 32px 20px; text-align: center; color: #64748b;">
                                <div style="font-size: 2rem; color: #a78bfa; margin-bottom: 8px;"><i class="fa-solid fa-chart-pie"></i></div>
                                <div style="font-weight: 600; font-size: 0.95rem; color: #334155;">No profit share distributions recorded yet</div>
                                <p style="font-size: 0.82rem; margin: 4px 0 16px 0;">Split your company account net profit (20% Company Reserve retained, 48% Koushik transferred, 32% Mumshad transferred) with 1-click authorization.</p>
                                <button onclick="App.openPartnerSplitModal()" class="btn" style="background: #7c3aed; color: #ffffff; font-weight: 600; font-size: 0.85rem; padding: 8px 16px;">
                                    <i class="fa-solid fa-bolt-lightning"></i> ⚡ Start First Profit Split
                                </button>
                            </div>
                        ` : `
                            <div class="card-table" style="background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: var(--shadow-sm);">
                                <table class="data-table" style="width: 100%; border-collapse: collapse; font-size: 0.83rem;">
                                    <thead style="background: #f8fafc; border-bottom: 1px solid #e2e8f0;">
                                        <tr>
                                            <th style="padding: 12px 14px; text-align: left; font-weight: 600; color: #475569;">Date & ID</th>
                                            <th style="padding: 12px 14px; text-align: left; font-weight: 600; color: #475569;">Source Company Account</th>
                                            <th style="padding: 12px 14px; text-align: right; font-weight: 600; color: #475569;">Total Split Base</th>
                                            <th style="padding: 12px 14px; text-align: right; font-weight: 600; color: #059669;">20% Co. Reserve (Retained)</th>
                                            <th style="padding: 12px 14px; text-align: right; font-weight: 600; color: #2563eb;">48% Koushik (Transferred)</th>
                                            <th style="padding: 12px 14px; text-align: right; font-weight: 600; color: #d97706;">32% Mumshad (Transferred)</th>
                                            <th style="padding: 12px 14px; text-align: left; font-weight: 600; color: #475569;">Notes & Reference</th>
                                            <th style="padding: 12px 14px; text-align: center; font-weight: 600; color: #475569;">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${splitHistory.map(sp => `
                                            <tr style="border-bottom: 1px solid #f1f5f9;">
                                                <td style="padding: 12px 14px; font-weight: 600; color: #0f172a;">
                                                    <div>${sp.split_date}</div>
                                                    <span style="font-size: 0.72rem; color: #64748b; font-weight: 500;">#SPLIT-${sp.id}</span>
                                                </td>
                                                <td style="padding: 12px 14px;">
                                                    <strong style="color: #1e293b;">${sp.source_account_name || 'Account #' + sp.source_account_id}</strong>
                                                </td>
                                                <td style="padding: 12px 14px; text-align: right; font-weight: 700; color: #0f172a; font-size: 0.9rem;">
                                                    ${fmt(sp.total_split_amount)}
                                                </td>
                                                <td style="padding: 12px 14px; text-align: right; font-weight: 700; color: #059669;">
                                                    ${fmt(sp.company_amount)}
                                                    <div style="font-size: 0.7rem; color: #64748b; font-weight: 500;">Stays in A/c</div>
                                                </td>
                                                <td style="padding: 12px 14px; text-align: right; font-weight: 700; color: #2563eb;">
                                                    ${fmt(sp.koushik_amount)}
                                                    <div style="font-size: 0.7rem; color: #64748b; font-weight: 500;">Transfer Out</div>
                                                </td>
                                                <td style="padding: 12px 14px; text-align: right; font-weight: 700; color: #d97706;">
                                                    ${fmt(sp.mumshad_amount)}
                                                    <div style="font-size: 0.7rem; color: #64748b; font-weight: 500;">Transfer Out</div>
                                                </td>
                                                <td style="padding: 12px 14px; color: #475569;">
                                                    ${sp.notes ? sp.notes : '<span style="color: #94a3b8; font-style: italic;">Auto Partner Share Split</span>'}
                                                </td>
                                                <td style="padding: 12px 14px; text-align: center;">
                                                    <span class="badge" style="background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; font-size: 0.72rem; padding: 3px 8px; border-radius: 9999px;">
                                                        <i class="fa-solid fa-check"></i> Distributed
                                                    </span>
                                                </td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                        `}
                    </div>
                </div>
            `;
            container.innerHTML = html;
        } catch (err) {
            container.innerHTML = `<div class="card-table" style="padding: 30px; text-align: center; color: #ef4444;"><i class="fa-solid fa-triangle-exclamation"></i> Error loading accounts: ${err.message}</div>`;
        }
    },

    async openAccountModal(acc = null, defaultCategory = 'financial') {
        const isEdit = !!acc;
        const currentCategory = isEdit ? (acc.account_category || 'financial') : defaultCategory;

        // Fetch operational financial accounts for parent dropdown
        let parentAccounts = [];
        try {
            const accRes = await fetch('api/api.php?action=get_bank_accounts');
            const accJson = await accRes.json();
            parentAccounts = (accJson.data && (accJson.data.financial_accounts || accJson.data.accounts)) || [];
        } catch (e) {}

        const bodyHtml = `
            <form id="account-form">
                <input type="hidden" id="acc-id" value="${isEdit ? acc.id : '0'}">

                <!-- Account Category Selection -->
                <div class="form-group" style="margin-bottom: 16px;">
                    <label class="form-label" style="font-weight: 700; color: #1e293b;">Account Classification / Nature *</label>
                    <select id="acc-category" class="form-control" onchange="App.toggleAccountCategoryFields(this.value)" style="font-weight: 700; height: 42px; font-size: 0.92rem; border-color: #cbd5e1;">
                        <option value="financial" ${currentCategory === 'financial' ? 'selected' : ''}>🏢 Company Financial Account (Operational Bank / Cash / Wallet)</option>
                        <option value="partner" ${currentCategory === 'partner' ? 'selected' : ''}>🤝 Partner Share Sub-Account (Separated Profit Distribution / Equity)</option>
                    </select>
                    <small id="acc-cat-hint" style="color: #64748b; font-size: 0.75rem; margin-top: 4px; display: block;">
                        ${currentCategory === 'partner' 
                            ? 'Partner share accounts are kept 100% separate from company operational liquidity.' 
                            : 'Operational accounts are used for day-to-day business billing, income, and company expenses.'}
                    </small>
                </div>

                <!-- Partner-Specific Fields (Only when category is 'partner') -->
                <div id="partner-specific-fields" style="${currentCategory === 'partner' ? 'display: block;' : 'display: none;'} background: #faf5ff; border: 1px solid #e9d5ff; border-radius: 10px; padding: 14px; margin-bottom: 16px;">
                    <div style="font-size: 0.8rem; font-weight: 700; color: #6d28d9; margin-bottom: 10px; display: flex; align-items: center; gap: 6px;">
                        <i class="fa-solid fa-handshake"></i> Partner Sub-Account Configuration
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label class="form-label">Partner Name *</label>
                            <input type="text" id="acc-partner-name" class="form-control" placeholder="e.g. Koushik, Mumshad" value="${isEdit ? (acc.partner_name || '') : ''}">
                        </div>
                        <div class="form-group">
                            <label class="form-label">Profit Split Share (%)</label>
                            <input type="number" step="0.01" min="0" max="100" id="acc-partner-pct" class="form-control" placeholder="e.g. 48.00" value="${isEdit ? (acc.partner_share_pct || '') : ''}">
                        </div>
                    </div>
                    <div class="form-group" style="margin-bottom: 0;">
                        <label class="form-label">Parent Financial Account (Source/Hosting Account)</label>
                        <select id="acc-parent-id" class="form-control">
                            <option value="">-- Standalone Partner Account / Primary Business Account --</option>
                            ${parentAccounts.map(pa => `
                                <option value="${pa.id}" ${isEdit && acc.parent_account_id == pa.id ? 'selected' : ''}>
                                    ${pa.account_name} (${pa.account_type})
                                </option>
                            `).join('')}
                        </select>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group" style="flex: 2;">
                        <label class="form-label">Account Display Name *</label>
                        <input type="text" id="acc-name" class="form-control" placeholder="e.g. HDFC Current A/c, Koushik Partner Share" value="${isEdit ? (acc.account_name || '') : ''}" required>
                    </div>
                    <div class="form-group" style="flex: 1;">
                        <label class="form-label">Account Type *</label>
                        <select id="acc-type" class="form-control" onchange="App.toggleAccountTypeFields(this.value)">
                            <option value="Bank" ${isEdit && acc.account_type === 'Bank' ? 'selected' : (!isEdit ? 'selected' : '')}>Bank Account</option>
                            <option value="Cash" ${isEdit && acc.account_type === 'Cash' ? 'selected' : ''}>Cash in Hand</option>
                            <option value="Wallet" ${isEdit && acc.account_type === 'Wallet' ? 'selected' : ''}>Digital Wallet / UPI</option>
                            <option value="Other" ${isEdit && acc.account_type === 'Other' ? 'selected' : ''}>Other</option>
                        </select>
                    </div>
                </div>

                <div id="acc-bank-fields" style="${isEdit && acc.account_type !== 'Bank' ? 'display: none;' : 'display: block;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label class="form-label">Bank Name</label>
                            <input type="text" id="acc-bank" class="form-control" placeholder="e.g. State Bank of India, HDFC" value="${isEdit ? (acc.bank_name || '') : ''}">
                        </div>
                        <div class="form-group">
                            <label class="form-label">Account Number</label>
                            <input type="text" id="acc-no" class="form-control" placeholder="e.g. 50200012345678" value="${isEdit ? (acc.account_number || '') : ''}">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label class="form-label">IFSC Code</label>
                            <input type="text" id="acc-ifsc" class="form-control" placeholder="e.g. HDFC0000123" value="${isEdit ? (acc.ifsc_code || '') : ''}" style="text-transform: uppercase;">
                        </div>
                        <div class="form-group">
                            <label class="form-label">Branch Name</label>
                            <input type="text" id="acc-branch" class="form-control" placeholder="e.g. Main Branch, Guwahati" value="${isEdit ? (acc.branch || '') : ''}">
                        </div>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Opening Balance (₹)</label>
                        <input type="number" step="0.01" id="acc-open-bal" class="form-control" placeholder="0.00" value="${isEdit ? (acc.opening_balance || 0) : '0.00'}">
                        <small style="color: #64748b; font-size: 0.75rem;">Initial funds in this account at starting date.</small>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Status</label>
                        <select id="acc-status" class="form-control">
                            <option value="active" ${isEdit && acc.status === 'active' ? 'selected' : 'selected'}>Active</option>
                            <option value="inactive" ${isEdit && acc.status === 'inactive' ? 'selected' : ''}>Inactive</option>
                        </select>
                    </div>
                </div>

                <div class="form-group">
                    <label class="form-label">Notes / Remarks</label>
                    <textarea id="acc-notes" class="form-control" rows="2" placeholder="Optional notes about this account">${isEdit ? (acc.notes || '') : ''}</textarea>
                </div>

                <div id="acc-default-group" class="form-group" style="margin-top: 10px; ${currentCategory === 'partner' ? 'display: none;' : 'display: block;'}">
                    <label style="display: flex; align-items: center; gap: 8px; font-size: 0.85rem; cursor: pointer;">
                        <input type="checkbox" id="acc-default" ${isEdit && acc.is_default == 1 ? 'checked' : ''}>
                        <strong>Set as Primary / Default Account</strong> (Auto-selected for new invoices & vouchers)
                    </label>
                </div>
            </form>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
            <button type="button" class="btn btn-primary" onclick="App.saveAccountSubmit()">${isEdit ? 'Update Account' : 'Save Account'}</button>
        `;

        this.showAppModal(isEdit ? `✏️ Edit Account: ${acc.account_name}` : (defaultCategory === 'partner' ? `🤝 Add Partner Share Sub-Account` : `🏦 Add New Financial Account`), bodyHtml, footerHtml);
    },

    toggleAccountCategoryFields(cat) {
        const partnerFields = document.getElementById('partner-specific-fields');
        const defaultGroup = document.getElementById('acc-default-group');
        const hint = document.getElementById('acc-cat-hint');
        if (partnerFields) {
            partnerFields.style.display = (cat === 'partner') ? 'block' : 'none';
        }
        if (defaultGroup) {
            defaultGroup.style.display = (cat === 'partner') ? 'none' : 'block';
        }
        if (hint) {
            hint.textContent = (cat === 'partner')
                ? 'Partner share accounts are kept 100% separate from company operational liquidity.'
                : 'Operational accounts are used for day-to-day business billing, income, and company expenses.';
        }
    },

    toggleAccountTypeFields(type) {
        const bankFields = document.getElementById('acc-bank-fields');
        if (bankFields) {
            bankFields.style.display = (type === 'Bank') ? 'block' : 'none';
        }
    },

    async saveAccountSubmit() {
        const id = document.getElementById('acc-id').value;
        const name = document.getElementById('acc-name').value.trim();
        const type = document.getElementById('acc-type').value;

        if (!name) {
            this.showToast('Please enter an account display name.', 'error');
            return;
        }

        const category = document.getElementById('acc-category') ? document.getElementById('acc-category').value : 'financial';
        const partnerName = document.getElementById('acc-partner-name') ? document.getElementById('acc-partner-name').value.trim() : '';
        const partnerPct = document.getElementById('acc-partner-pct') ? document.getElementById('acc-partner-pct').value : '';
        const parentId = document.getElementById('acc-parent-id') ? document.getElementById('acc-parent-id').value : '';

        const fd = new FormData();
        fd.append('id', id);
        fd.append('account_name', name);
        fd.append('account_type', type);
        fd.append('account_category', category);
        fd.append('partner_name', partnerName);
        fd.append('partner_share_pct', partnerPct);
        fd.append('parent_account_id', parentId);
        fd.append('bank_name', document.getElementById('acc-bank') ? document.getElementById('acc-bank').value.trim() : '');
        fd.append('account_number', document.getElementById('acc-no') ? document.getElementById('acc-no').value.trim() : '');
        fd.append('ifsc_code', document.getElementById('acc-ifsc') ? document.getElementById('acc-ifsc').value.trim() : '');
        fd.append('branch', document.getElementById('acc-branch') ? document.getElementById('acc-branch').value.trim() : '');
        fd.append('opening_balance', document.getElementById('acc-open-bal').value || 0);
        fd.append('status', document.getElementById('acc-status').value);
        fd.append('notes', document.getElementById('acc-notes').value.trim());
        fd.append('is_default', (category !== 'partner' && document.getElementById('acc-default') && document.getElementById('acc-default').checked) ? '1' : '0');

        const submitAcc = async (token = '') => {
            if (token) fd.append('admin_security_token', token);
            const res = await fetch('api/api.php?action=save_bank_account', { method: 'POST', body: fd });
            const json = await res.json();
            this.showToast(json.message, json.success ? 'success' : 'error');
            if (json.success) {
                this.closeAppModal();
                this.loadAccountingAccounts();
            }
        };

        if (id && id != '0') {
            this.requireAdminOtp(`Update Account: ${name}`, submitAcc);
        } else {
            submitAcc();
        }
    },

    async deleteAccount(id, name) {
        this.requireAdminOtp(`Delete Account: ${name}`, async (token) => {
            const fd = new FormData();
            fd.append('id', id);
            fd.append('admin_security_token', token);
            const res = await fetch('api/api.php?action=delete_bank_account', { method: 'POST', body: fd });
            const json = await res.json();
            this.showToast(json.message, json.success ? 'success' : 'error');
            if (json.success) {
                this.loadAccountingAccounts();
            }
        });
    },

    async openTransferModal(fromId = null) {
        const res = await fetch('api/api.php?action=get_bank_accounts');
        const json = await res.json();
        const financialAccounts = (json.data && json.data.financial_accounts) || [];
        const partnerAccounts = (json.data && json.data.partner_accounts) || [];
        const allAccounts = (json.data && json.data.all_accounts) || [...financialAccounts, ...partnerAccounts];

        if (allAccounts.length < 2) {
            this.showToast('You need at least 2 accounts to make a fund transfer.', 'warning');
            return;
        }

        const fmt = this.formatInr;
        const renderAccountOptions = (selectedId) => `
            <optgroup label="🏢 Operational Financial Accounts">
                ${financialAccounts.map(a => `<option value="${a.id}" ${selectedId == a.id ? 'selected' : ''}>${a.account_name} (${fmt(a.current_balance)})</option>`).join('')}
            </optgroup>
            ${partnerAccounts.length > 0 ? `
            <optgroup label="🤝 Partner Share Sub-Accounts">
                ${partnerAccounts.map(a => `<option value="${a.id}" ${selectedId == a.id ? 'selected' : ''}>${a.account_name} (${fmt(a.current_balance)})</option>`).join('')}
            </optgroup>
            ` : ''}
        `;

        const today = new Date().toISOString().split('T')[0];
        const bodyHtml = `
            <form id="transfer-form">
                <div style="background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; border-radius: 8px; padding: 10px 14px; margin-bottom: 16px; font-size: 0.85rem;">
                    <i class="fa-solid fa-circle-info"></i> Transfer money between operational accounts or disburse funds to partner share sub-accounts.
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Transfer From (Debited) *</label>
                        <select id="tr-from" class="form-control" required>
                            <option value="">-- Select Source Account --</option>
                            ${renderAccountOptions(fromId)}
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Transfer To (Credited) *</label>
                        <select id="tr-to" class="form-control" required>
                            <option value="">-- Select Destination Account --</option>
                            ${renderAccountOptions(null)}
                        </select>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Transfer Amount (₹) *</label>
                        <input type="number" step="0.01" id="tr-amount" class="form-control" placeholder="0.00" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Transfer Date *</label>
                        <input type="date" id="tr-date" class="form-control" value="${today}" required>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Reference No / UTR / Cheque</label>
                        <input type="text" id="tr-ref" class="form-control" placeholder="e.g. UTR12345678 or Cheque 9988">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Notes / Purpose</label>
                        <input type="text" id="tr-notes" class="form-control" placeholder="e.g. Cash withdrawal for petty cash, Bank-to-Bank transfer">
                    </div>
                </div>
            </form>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
            <button type="button" class="btn btn-primary" onclick="App.saveTransferSubmit()">⇄ Complete Transfer</button>
        `;

        this.showAppModal(`⇄ Transfer Funds Between Accounts`, bodyHtml, footerHtml);
    },

    async saveTransferSubmit() {
        const fromId = document.getElementById('tr-from').value;
        const toId = document.getElementById('tr-to').value;
        const amount = document.getElementById('tr-amount').value;
        const date = document.getElementById('tr-date').value;
        const ref = document.getElementById('tr-ref').value.trim();
        const notes = document.getElementById('tr-notes').value.trim();

        if (!fromId || !toId) {
            this.showToast('Please select both source and destination accounts.', 'error');
            return;
        }
        if (fromId === toId) {
            this.showToast('Source and destination accounts must be different.', 'error');
            return;
        }
        if (!amount || parseFloat(amount) <= 0) {
            this.showToast('Please enter a valid amount greater than 0.', 'error');
            return;
        }

        const fd = new FormData();
        fd.append('from_account_id', fromId);
        fd.append('to_account_id', toId);
        fd.append('amount', parseFloat(amount));
        fd.append('transfer_date', date);
        fd.append('reference_no', ref);
        fd.append('notes', notes);

        const res = await fetch('api/api.php?action=transfer_account_funds', { method: 'POST', body: fd });
        const json = await res.json();
        this.showToast(json.message, json.success ? 'success' : 'error');
        if (json.success) {
            this.closeAppModal();
            if (this.currentView === 'accounting_accounts') {
                this.loadAccountingAccounts();
            } else if (this.currentView === 'accounting_transactions') {
                this.loadAccountingTransactions();
            }
        }
    },

    // ====================================================
    // ⚡ PARTNER PROFIT SHARE SPLIT (20% COMPANY / 48% KOUSHIK / 32% MUMSHAD)
    // ====================================================
    async openPartnerSplitModal(sourceAccId = null) {
        try {
            const url = sourceAccId ? `api/api.php?action=get_partner_split_preview&source_account_id=${encodeURIComponent(sourceAccId)}` : 'api/api.php?action=get_partner_split_preview';
            const res = await fetch(url);
            const json = await res.json();
            if (!json.success) {
                this.showToast(json.message || 'Failed to initialize partner split', 'error');
                return;
            }

            const data = json.data;
            this._partnerSplitPreview = data;

            const accounts = data.accounts || [];
            const partnerAccounts = (data.partner_accounts && data.partner_accounts.length > 0) ? data.partner_accounts : accounts;
            const src = data.source_account || (accounts[0] || {});
            const netIncome = parseFloat(data.net_income_base) || 0;
            const currentBal = parseFloat(data.current_balance) || 0;
            const suggestedAmt = parseFloat(data.suggested_split_amount) || 0;
            const today = new Date().toISOString().split('T')[0];
            const fmt = this.formatInr;

            // Last Income Net details
            const lastInc = data.last_income_info || null;
            const hasLastInc = lastInc && lastInc.has_income;
            const lastIncGross = hasLastInc ? parseFloat(lastInc.gross_amount) || 0 : 0;
            const lastIncExpenses = hasLastInc ? parseFloat(lastInc.related_expenses) || 0 : 0;
            const lastIncNet = hasLastInc ? parseFloat(lastInc.net_amount) || 0 : 0;

            const koushikAcc = partnerAccounts.find(a => (data.koushik_account_id == a.id) || (a.account_name && a.account_name.toLowerCase().includes('koushik'))) || {};
            const mumshadAcc = partnerAccounts.find(a => (data.mumshad_account_id == a.id) || (a.account_name && a.account_name.toLowerCase().includes('mumshad'))) || {};

            // Initial shares based on suggestedAmt
            const koushikInit = Math.round(suggestedAmt * 0.48 * 100) / 100;
            const mumshadInit = Math.round(suggestedAmt * 0.32 * 100) / 100;
            const companyInit = Math.round((suggestedAmt - koushikInit - mumshadInit) * 100) / 100;
            const transferTotalInit = koushikInit + mumshadInit;

            const bodyHtml = `
                <form id="partner-split-form" onsubmit="event.preventDefault(); App.executePartnerSplitSubmit();" style="display: flex; flex-direction: column; gap: 18px;">
                    <!-- Formula & Process Header Banner -->
                    <div style="background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); color: white; border-radius: 12px; padding: 16px 20px; box-shadow: 0 4px 14px rgba(124, 58, 237, 0.25);">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                            <div style="display: flex; align-items: center; gap: 10px;">
                                <span style="background: rgba(255,255,255,0.2); width: 34px; height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 1.1rem;">
                                    <i class="fa-solid fa-bolt-lightning" style="color: #fde047;"></i>
                                </span>
                                <div>
                                    <h4 style="margin: 0; font-size: 1.05rem; font-weight: 800; color: #ffffff;">Automatic Profit Distribution Engine</h4>
                                    <p style="margin: 2px 0 0 0; font-size: 0.8rem; opacity: 0.9;">Income minus Expenses is split into 20% Company Reserve & 80% Partner Shares</p>
                                </div>
                            </div>
                            <span class="badge" style="background: rgba(255,255,255,0.25); color: #ffffff; font-weight: 700; font-size: 0.72rem; padding: 4px 10px; border-radius: 9999px;">
                                20% Co / 48% Koushik / 32% Mumshad
                            </span>
                        </div>
                    </div>

                    <!-- Source Account & Date Row -->
                    <div class="form-row" style="margin-bottom: 0;">
                        <div class="form-group" style="flex: 2;">
                            <label class="form-label" style="font-weight: 700; color: #1e293b;">Source Business Account (Company Fund) *</label>
                            <select id="split-source-acc" class="form-control" onchange="App.onPartnerSplitSourceChange(this.value)" required style="font-weight: 600;">
                                ${accounts.map(a => `
                                    <option value="${a.id}" ${src && src.id == a.id ? 'selected' : ''}>
                                        ${a.account_name} (${a.account_type}) - Balance: ${fmt(a.current_balance)}
                                    </option>
                                `).join('')}
                            </select>
                            <small style="color: #64748b; font-size: 0.75rem; margin-top: 3px; display: block;">The primary account holding company revenue from which partner transfers will be debited.</small>
                        </div>
                        <div class="form-group" style="flex: 1;">
                            <label class="form-label" style="font-weight: 700; color: #1e293b;">Split Execution Date *</label>
                            <input type="date" id="split-date" class="form-control" value="${today}" required>
                        </div>
                    </div>

                    <!-- Net Financial Baseline Breakdown Card -->
                    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 18px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                            <span style="font-size: 0.78rem; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px;">Financial Position of Selected Account</span>
                            <span style="font-size: 0.75rem; color: #2563eb; font-weight: 600;"><i class="fa-solid fa-calculator"></i> Real-time Ledger Summary</span>
                        </div>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px;">
                            <div style="background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px;">
                                <div style="font-size: 0.72rem; color: #64748b; font-weight: 600;">Total Income</div>
                                <div style="font-size: 1.05rem; font-weight: 800; color: #059669;">+ ${fmt(src.total_income || 0)}</div>
                            </div>
                            <div style="background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px;">
                                <div style="font-size: 0.72rem; color: #64748b; font-weight: 600;">Company Expenses</div>
                                <div style="font-size: 1.05rem; font-weight: 800; color: #dc2626;">- ${fmt(src.total_expense || 0)}</div>
                            </div>
                            <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 10px;">
                                <div style="font-size: 0.72rem; color: #047857; font-weight: 700;">Net Profit (Baseline)</div>
                                <div id="split-baseline-display" style="font-size: 1.15rem; font-weight: 800; color: #065f46;">${fmt(netIncome)}</div>
                            </div>
                            <div style="background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px;">
                                <div style="font-size: 0.72rem; color: #64748b; font-weight: 600;">Available Balance</div>
                                <div style="font-size: 1.05rem; font-weight: 800; color: #0f172a;">${fmt(currentBal)}</div>
                            </div>
                            ${hasLastInc ? `
                            <div style="background: #faf5ff; border: 1px solid #d8b4fe; border-radius: 8px; padding: 10px;">
                                <div style="font-size: 0.72rem; color: #7c3aed; font-weight: 700; display: flex; justify-content: space-between; align-items: center;">
                                    <span>⚡ Last Income Net</span>
                                    <span style="font-size: 0.65rem; color: #6b21a8; font-weight: 500;">${lastInc.income_date}</span>
                                </div>
                                <div style="font-size: 1.15rem; font-weight: 800; color: #6d28d9;">${fmt(lastIncNet)}</div>
                                <span style="font-size: 0.67rem; color: #7e22ce; display: block; margin-top: 1px;">
                                    Gross ${fmt(lastIncGross)} &minus; Exp ${fmt(lastIncExpenses)}
                                </span>
                            </div>
                            ` : ''}
                        </div>
                    </div>

                    <!-- Split Base Amount Input & Quick Chips -->
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; flex-wrap: wrap; gap: 8px;">
                            <label class="form-label" style="margin: 0; font-weight: 700; color: #1e293b;">
                                Distributable Profit / Amount to Split (₹) *
                            </label>
                            <div style="display: flex; align-items: center; gap: 6px;">
                                <span style="font-size: 0.75rem; color: #64748b; font-weight: 600;">Preset:</span>
                                <select id="split-preset-select" class="form-control" onchange="if(this.value) App.setPartnerSplitAmount(parseFloat(this.value))" style="font-size: 0.76rem; padding: 2px 8px; height: 28px; width: auto; font-weight: 600; color: #4338ca; border-color: #c7d2fe; background: #f5f3ff;">
                                    <option value="">-- Choose Distribution Preset --</option>
                                    ${hasLastInc && lastIncNet > 0 ? `
                                        <option value="${lastIncNet}">⚡ Last Income Net: ${fmt(lastIncNet)} (Gross ${fmt(lastIncGross)} - Exp ${fmt(lastIncExpenses)})</option>
                                    ` : ''}
                                    <option value="${netIncome}">100% Net Profit (${fmt(netIncome)})</option>
                                    ${netIncome > 0 ? `<option value="${netIncome / 2}">50% Net Profit (${fmt(netIncome / 2)})</option>` : ''}
                                    <option value="${currentBal}">Max Available Balance (${fmt(currentBal)})</option>
                                </select>
                            </div>
                        </div>
                        <div style="position: relative;">
                            <span style="position: absolute; left: 14px; top: 50%; transform: translateY(-50%); font-weight: 700; font-size: 1.15rem; color: #64748b;">₹</span>
                            <input type="number" step="0.01" min="1" max="${Math.max(1, currentBal)}" id="split-amount" class="form-control" value="${suggestedAmt.toFixed(2)}" oninput="App.calcPartnerSplitShares()" style="padding-left: 34px; font-size: 1.25rem; font-weight: 800; color: #0f172a; height: 46px;" required>
                        </div>
                        <!-- Quick percentage chips & Last Income Net -->
                        <div style="display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap;">
                            ${hasLastInc && lastIncNet > 0 ? `
                                <button type="button" onclick="App.setPartnerSplitAmount(${lastIncNet})" class="btn btn-outline" style="padding: 4px 12px; font-size: 0.76rem; border-color: #8b5cf6; background: #faf5ff; color: #6d28d9; border-radius: 9999px; font-weight: 700; box-shadow: 0 1px 3px rgba(124, 58, 237, 0.15);">
                                    <i class="fa-solid fa-bolt-lightning" style="color: #7c3aed;"></i> Last Income Net (${fmt(lastIncNet)})${lastIncExpenses > 0 ? ` [${fmt(lastIncGross)} - Exp ${fmt(lastIncExpenses)}]` : ''}
                                </button>
                            ` : ''}
                            <button type="button" onclick="App.setPartnerSplitAmount(${netIncome})" class="btn btn-outline" style="padding: 4px 12px; font-size: 0.76rem; border-color: #10b981; color: #047857; border-radius: 9999px;">
                                <i class="fa-solid fa-check"></i> 100% Net Profit (${fmt(netIncome)})
                            </button>
                            ${netIncome > 0 ? `
                            <button type="button" onclick="App.setPartnerSplitAmount(${netIncome / 2})" class="btn btn-outline" style="padding: 4px 12px; font-size: 0.76rem; border-color: #3b82f6; color: #1d4ed8; border-radius: 9999px;">
                                50% Net Profit (${fmt(netIncome / 2)})
                            </button>
                            ` : ''}
                            <button type="button" onclick="App.setPartnerSplitAmount(${currentBal})" class="btn btn-outline" style="padding: 4px 12px; font-size: 0.76rem; border-color: #64748b; color: #475569; border-radius: 9999px;">
                                Max Available Balance (${fmt(currentBal)})
                            </button>
                        </div>
                    </div>

                    <!-- 3-Way Distribution Visual Cards -->
                    <div>
                        <div style="font-size: 0.8rem; font-weight: 700; text-transform: uppercase; color: #475569; letter-spacing: 0.5px; margin-bottom: 10px;">
                            Live Distribution Calculation (Auto-Allocated)
                        </div>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px;">
                            <!-- Company Reserve (20%) -->
                            <div style="background: #f8fafc; border: 2px solid #cbd5e1; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; justify-content: space-between;">
                                <div>
                                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                        <span class="badge" style="background: #e2e8f0; color: #334155; font-size: 0.68rem; font-weight: 700; padding: 2px 7px;">20% RESERVE</span>
                                        <i class="fa-solid fa-building" style="color: #64748b;"></i>
                                    </div>
                                    <h5 style="margin: 0; font-size: 0.92rem; font-weight: 700; color: #1e293b;">Company Account</h5>
                                    <p style="margin: 2px 0 8px 0; font-size: 0.75rem; color: #059669; font-weight: 600;">
                                        <i class="fa-solid fa-shield-halved"></i> Retained in Source A/c
                                    </p>
                                </div>
                                <div>
                                    <div id="split-company-amt" style="font-size: 1.35rem; font-weight: 800; color: #0f172a; letter-spacing: -0.5px;">
                                        ${fmt(companyInit)}
                                    </div>
                                    <span style="font-size: 0.72rem; color: #64748b;">Stays safely in company account</span>
                                </div>
                            </div>

                            <!-- Koushik Partner Share (48%) -->
                            <div style="background: #eff6ff; border: 2px solid #93c5fd; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; justify-content: space-between;">
                                <div>
                                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                        <span class="badge" style="background: #dbeafe; color: #1e40af; font-size: 0.68rem; font-weight: 700; padding: 2px 7px;">48% SHARE</span>
                                        <i class="fa-solid fa-paper-plane" style="color: #2563eb;"></i>
                                    </div>
                                    <h5 style="margin: 0; font-size: 0.92rem; font-weight: 700; color: #1e40af;">Koushik Partner Sub-Account</h5>
                                    <div style="margin-top: 4px;">
                                        <label style="font-size: 0.7rem; color: #475569; display: block; margin-bottom: 2px;">Destination Sub-Account:</label>
                                        <select id="split-koushik-acc" class="form-control" style="font-size: 0.76rem; padding: 4px 6px;" required>
                                            ${partnerAccounts.map(a => `
                                                <option value="${a.id}" ${data.koushik_account_id == a.id ? 'selected' : ''}>
                                                    ${a.account_name}
                                                </option>
                                            `).join('')}
                                        </select>
                                    </div>
                                </div>
                                <div style="margin-top: 10px;">
                                    <div id="split-koushik-amt" style="font-size: 1.35rem; font-weight: 800; color: #1d4ed8; letter-spacing: -0.5px;">
                                        ${fmt(koushikInit)}
                                    </div>
                                    <span style="font-size: 0.72rem; color: #2563eb; font-weight: 600;">Automated Sub-Account Distribution</span>
                                    ${(koushikAcc.last_credited_amount && koushikAcc.last_credited_amount > 0) ? `
                                        <div style="margin-top: 6px; font-size: 0.72rem; color: #1e40af; background: #ffffff; border: 1px solid #bfdbfe; padding: 4px 8px; border-radius: 6px; display: flex; align-items: center; justify-content: space-between;">
                                            <span><i class="fa-solid fa-arrow-down-left"></i> Last Credited:</span>
                                            <strong>${fmt(koushikAcc.last_credited_amount)}</strong>
                                        </div>
                                    ` : ''}
                                </div>
                            </div>

                            <!-- Mumshad Partner Share (32%) -->
                            <div style="background: #fffbeb; border: 2px solid #fcd34d; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; justify-content: space-between;">
                                <div>
                                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                        <span class="badge" style="background: #fef3c7; color: #92400e; font-size: 0.68rem; font-weight: 700; padding: 2px 7px;">32% SHARE</span>
                                        <i class="fa-solid fa-paper-plane" style="color: #d97706;"></i>
                                    </div>
                                    <h5 style="margin: 0; font-size: 0.92rem; font-weight: 700; color: #92400e;">Mumshad Partner Sub-Account</h5>
                                    <div style="margin-top: 4px;">
                                        <label style="font-size: 0.7rem; color: #475569; display: block; margin-bottom: 2px;">Destination Sub-Account:</label>
                                        <select id="split-mumshad-acc" class="form-control" style="font-size: 0.76rem; padding: 4px 6px;" required>
                                            ${partnerAccounts.map(a => `
                                                <option value="${a.id}" ${data.mumshad_account_id == a.id ? 'selected' : ''}>
                                                    ${a.account_name}
                                                </option>
                                            `).join('')}
                                        </select>
                                    </div>
                                </div>
                                <div style="margin-top: 10px;">
                                    <div id="split-mumshad-amt" style="font-size: 1.35rem; font-weight: 800; color: #b45309; letter-spacing: -0.5px;">
                                        ${fmt(mumshadInit)}
                                    </div>
                                    <span style="font-size: 0.72rem; color: #d97706; font-weight: 600;">Automated Sub-Account Distribution</span>
                                    ${(mumshadAcc.last_credited_amount && mumshadAcc.last_credited_amount > 0) ? `
                                        <div style="margin-top: 6px; font-size: 0.72rem; color: #92400e; background: #ffffff; border: 1px solid #fde68a; padding: 4px 8px; border-radius: 6px; display: flex; align-items: center; justify-content: space-between;">
                                            <span><i class="fa-solid fa-arrow-down-left"></i> Last Credited:</span>
                                            <strong>${fmt(mumshadAcc.last_credited_amount)}</strong>
                                        </div>
                                    ` : ''}
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Fund Movement Total Strip -->
                    <div style="background: #f1f5f9; border-radius: 10px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 0.84rem;">
                        <div>
                            <span style="color: #475569;">Total Partner Transfer Out (80%):</span>
                            <strong id="split-total-transfer" style="color: #dc2626; font-size: 1rem; margin-left: 4px;">${fmt(transferTotalInit)}</strong>
                        </div>
                        <div>
                            <span style="color: #475569;">Company Fund Retained (20%):</span>
                            <strong id="split-total-retained" style="color: #059669; font-size: 1rem; margin-left: 4px;">${fmt(companyInit)}</strong>
                        </div>
                    </div>

                    <!-- Split Notes / Purpose -->
                    <div class="form-group" style="margin-bottom: 0;">
                        <label class="form-label" style="font-size: 0.8rem; font-weight: 600; color: #475569;">Distribution Voucher Notes / Purpose</label>
                        <input type="text" id="split-notes" class="form-control" placeholder="e.g. FY 2026-27 Partner Profit Share Distribution (20% Co / 48% Koushik / 32% Mumshad)">
                    </div>

                    <!-- MANDATORY PERMISSION CONFIRMATION BOX ("permission ke baad") -->
                    <div style="background: #fefce8; border: 2px dashed #eab308; border-radius: 12px; padding: 14px 18px;">
                        <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                            <input type="checkbox" id="split-auth-check" onchange="App.toggleSplitSubmitBtn(this.checked)" style="width: 20px; height: 20px; margin-top: 3px; accent-color: #7c3aed; cursor: pointer;">
                            <div>
                                <span style="display: block; font-weight: 800; color: #854d0e; font-size: 0.92rem; margin-bottom: 2px;">
                                    <i class="fa-solid fa-shield-halved"></i> Permission & Fund Transfer Authorization *
                                </span>
                                <span style="font-size: 0.8rem; color: #713f12; line-height: 1.45; display: block;">
                                    I confirm and give permission to execute this profit distribution. I authorize retaining <strong>20%</strong> in the source company account and transferring <strong>48%</strong> to Koushik and <strong>32%</strong> to Mumshad partner accounts. Two debit transfer transactions will be immediately generated and ledger balances updated.
                                </span>
                            </div>
                        </label>
                    </div>
                </form>
            `;

            const footerHtml = `
                <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
                <button type="button" id="split-submit-btn" class="btn" disabled onclick="App.executePartnerSplitSubmit()" style="background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); color: #ffffff; border: none; font-weight: 800; padding: 10px 22px; border-radius: 8px; opacity: 0.5; cursor: not-allowed; transition: all 0.2s; box-shadow: none;">
                    <i class="fa-solid fa-lock" id="split-submit-icon"></i> <span id="split-submit-text">Authorize & Execute Split</span>
                </button>
            `;

            this.showAppModal(`⚡ Profit / Partner Share Split (20% / 48% / 32%)`, bodyHtml, footerHtml);
        } catch (err) {
            this.showToast('Error opening partner split dialog: ' + err.message, 'error');
        }
    },

    async onPartnerSplitSourceChange(sourceAccId) {
        if (!sourceAccId) return;
        this.openPartnerSplitModal(sourceAccId);
    },

    calcPartnerSplitShares() {
        const amtInput = document.getElementById('split-amount');
        if (!amtInput) return;
        const amount = parseFloat(amtInput.value) || 0;

        const koushikAmt = Math.round(amount * 0.48 * 100) / 100;
        const mumshadAmt = Math.round(amount * 0.32 * 100) / 100;
        const companyAmt = Math.round((amount - koushikAmt - mumshadAmt) * 100) / 100;
        const transferTotal = koushikAmt + mumshadAmt;

        const fmt = this.formatInr;
        const elCo = document.getElementById('split-company-amt');
        const elKo = document.getElementById('split-koushik-amt');
        const elMu = document.getElementById('split-mumshad-amt');
        const elTr = document.getElementById('split-total-transfer');
        const elRet = document.getElementById('split-total-retained');

        if (elCo) elCo.innerText = fmt(companyAmt);
        if (elKo) elKo.innerText = fmt(koushikAmt);
        if (elMu) elMu.innerText = fmt(mumshadAmt);
        if (elTr) elTr.innerText = fmt(transferTotal);
        if (elRet) elRet.innerText = fmt(companyAmt);

        const presetSelect = document.getElementById('split-preset-select');
        if (presetSelect && document.activeElement === amtInput) {
            let matched = false;
            const curValStr = amount.toFixed(2);
            for (let i = 0; i < presetSelect.options.length; i++) {
                const optNum = parseFloat(presetSelect.options[i].value);
                if (!isNaN(optNum) && optNum.toFixed(2) === curValStr) {
                    presetSelect.selectedIndex = i;
                    matched = true;
                    break;
                }
            }
            if (!matched) presetSelect.value = '';
        }
    },

    setPartnerSplitAmount(amount) {
        const amtInput = document.getElementById('split-amount');
        if (amtInput) {
            amtInput.value = (parseFloat(amount) || 0).toFixed(2);
            this.calcPartnerSplitShares();
            const presetSelect = document.getElementById('split-preset-select');
            if (presetSelect) {
                let matched = false;
                const curValStr = (parseFloat(amount) || 0).toFixed(2);
                for (let i = 0; i < presetSelect.options.length; i++) {
                    const optNum = parseFloat(presetSelect.options[i].value);
                    if (!isNaN(optNum) && optNum.toFixed(2) === curValStr) {
                        presetSelect.selectedIndex = i;
                        matched = true;
                        break;
                    }
                }
                if (!matched) presetSelect.value = '';
            }
        }
    },

    toggleSplitSubmitBtn(checked) {
        const btn = document.getElementById('split-submit-btn');
        const icon = document.getElementById('split-submit-icon');
        const text = document.getElementById('split-submit-text');
        if (btn) {
            btn.disabled = !checked;
            if (checked) {
                btn.style.opacity = '1';
                btn.style.cursor = 'pointer';
                btn.style.boxShadow = '0 4px 14px rgba(124, 58, 237, 0.35)';
                if (icon) icon.className = 'fa-solid fa-bolt-lightning';
                if (text) text.innerText = '⚡ Confirm & Execute Profit Split';
            } else {
                btn.style.opacity = '0.5';
                btn.style.cursor = 'not-allowed';
                btn.style.boxShadow = 'none';
                if (icon) icon.className = 'fa-solid fa-lock';
                if (text) text.innerText = 'Authorize & Execute Split';
            }
        }
    },

    async executePartnerSplitSubmit() {
        const authCheck = document.getElementById('split-auth-check');
        if (!authCheck || !authCheck.checked) {
            this.showToast('Permission required: Please check the authorization box to confirm fund transfer.', 'warning');
            return;
        }

        const sourceAccId = document.getElementById('split-source-acc').value;
        const splitAmount = parseFloat(document.getElementById('split-amount').value) || 0;
        const koushikAccId = document.getElementById('split-koushik-acc').value;
        const mumshadAccId = document.getElementById('split-mumshad-acc').value;
        const splitDate = document.getElementById('split-date').value;
        const notes = document.getElementById('split-notes') ? document.getElementById('split-notes').value.trim() : '';

        if (!sourceAccId) {
            this.showToast('Please select a valid source company account.', 'error');
            return;
        }

        if (splitAmount <= 0) {
            this.showToast('Please enter a valid split amount greater than 0.', 'error');
            return;
        }

        if (!koushikAccId || !mumshadAccId) {
            this.showToast('Both Koushik and Mumshad partner destination accounts are required.', 'error');
            return;
        }

        if (sourceAccId === koushikAccId || sourceAccId === mumshadAccId) {
            this.showToast('Source company account cannot be the same as partner accounts.', 'error');
            return;
        }

        const btn = document.getElementById('split-submit-btn');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Executing Fund Transfers...`;
        }

        try {
            const fd = new FormData();
            fd.append('source_account_id', sourceAccId);
            fd.append('split_amount', splitAmount);
            fd.append('koushik_account_id', koushikAccId);
            fd.append('mumshad_account_id', mumshadAccId);
            fd.append('split_date', splitDate);
            fd.append('notes', notes);
            fd.append('authorized', '1');

            const res = await fetch('api/api.php?action=execute_partner_split', { method: 'POST', body: fd });
            const json = await res.json();

            if (json.success) {
                this.showToast(json.message || 'Profit split executed successfully!', 'success');
                this.closeAppModal();

                if (this.currentView === 'accounting_accounts') {
                    this.loadAccountingAccounts();
                } else if (this.currentView === 'accounting_income') {
                    this.loadAccountingIncome();
                } else if (this.currentView === 'accounting_transactions') {
                    this.loadAccountingTransactions();
                }
            } else {
                this.showToast(json.message || 'Failed to execute profit split', 'error');
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = `<i class="fa-solid fa-bolt-lightning"></i> ⚡ Confirm & Execute Profit Split`;
                }
            }
        } catch (err) {
            this.showToast('Execution error: ' + err.message, 'error');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<i class="fa-solid fa-bolt-lightning"></i> ⚡ Confirm & Execute Profit Split`;
            }
        }
    },

    // 2. INCOME MANAGEMENT
    async loadAccountingIncome(filters = {}) {
        const container = document.getElementById('view-container');
        try {
            const accRes = await fetch('api/api.php?action=get_bank_accounts');
            const accJson = await accRes.json();
            const accounts = (accJson.data && accJson.data.accounts) || [];

            const catRes = await fetch('api/api.php?action=get_income_categories');
            const catJson = await catRes.json();
            const categories = catJson.data || [];

            const params = new URLSearchParams();
            if (filters.account_id) params.append('account_id', filters.account_id);
            if (filters.category_id) params.append('category_id', filters.category_id);
            if (filters.start_date) params.append('start_date', filters.start_date);
            if (filters.end_date) params.append('end_date', filters.end_date);
            if (filters.search) params.append('search', filters.search);

            const incRes = await fetch(`api/api.php?action=get_incomes&${params.toString()}`);
            const incJson = await incRes.json();
            const data = incJson.data || { incomes: [], summary: {} };
            const incomes = data.incomes || [];
            const summary = data.summary || {};

            const currentFy = incJson.current_financial_year || data.current_financial_year || this.currentFinancialYear;
            const fyName = currentFy ? currentFy.name : '';
            const defaultStart = (currentFy && currentFy.start_date) || '';
            const defaultEnd = (currentFy && currentFy.end_date) || '';

            const fmt = this.formatInr;

            const html = `
                <div style="max-width: 1250px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px;">
                    <!-- Top Action Bar -->
                    <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; background: #ffffff; padding: 18px 24px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); flex-wrap: wrap; gap: 12px;">
                        <div>
                            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                                <h3 style="margin: 0; font-size: 1.25rem; font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 10px;">
                                    <i class="fa-solid fa-circle-arrow-down" style="color: #10b981;"></i> Income & Revenue Management
                                </h3>
                                ${fyName ? `<span style="background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; font-size: 0.78rem; font-weight: 700; padding: 4px 10px; border-radius: 20px; display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-calendar-check"></i> Session: FY ${fyName}</span>` : ''}
                            </div>
                            <p style="margin: 4px 0 0 0; color: #64748b; font-size: 0.85rem;">Record non-invoice income, consulting receipts, interest & revenue deposited into accounts.</p>
                        </div>
                        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                            <button onclick="App.openIncomeModal()" class="btn btn-primary" style="display: inline-flex; align-items: center; gap: 6px; background: #059669; border-color: #059669;">
                                <i class="fa-solid fa-plus"></i> Record Income
                            </button>
                            <button onclick="App.openPartnerSplitModal()" class="btn" style="display: inline-flex; align-items: center; gap: 6px; background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); color: #ffffff; border: none; font-weight: 700; box-shadow: 0 4px 12px rgba(124, 58, 237, 0.25); border-radius: 8px;">
                                <i class="fa-solid fa-bolt-lightning" style="color: #facc15;"></i> ⚡ Profit Split (20/48/32)
                            </button>
                            <button onclick="App.navigateTo('accounting_heads')" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-tags" style="color: #8b5cf6;"></i> Income Heads
                            </button>
                            <button onclick="App.navigateTo('accounting_accounts')" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-building-columns"></i> View Accounts
                            </button>
                            <button onclick="App.loadAccountingIncome()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-arrows-rotate"></i>
                            </button>
                        </div>
                    </div>

                    <!-- Summary Stats Cards -->
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px;">
                        <div style="background: linear-gradient(135deg, #065f46 0%, #059669 100%); color: white; padding: 20px; border-radius: 12px; box-shadow: var(--shadow);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.9;">Total Income</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-hand-holding-dollar"></i></span>
                            </div>
                            <div style="font-size: 1.6rem; font-weight: 800; letter-spacing: -0.5px;">${fmt(summary.total_amount || 0)}</div>
                            <span style="font-size: 0.76rem; opacity: 0.9;"><i class="fa-solid fa-receipt"></i> From ${summary.total_count || 0} recorded vouchers</span>
                        </div>

                        <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Income Entries</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: #ecfdf5; color: #059669; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-list-check"></i></span>
                            </div>
                            <div style="font-size: 1.45rem; font-weight: 800; color: #0f172a;">${summary.total_count || 0}</div>
                            <span style="font-size: 0.76rem; color: #059669; font-weight: 600;">Deposited into business accounts</span>
                        </div>

                        <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Average Inflow</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: #eff6ff; color: #2563eb; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-chart-line"></i></span>
                            </div>
                            <div style="font-size: 1.45rem; font-weight: 800; color: #0f172a;">
                                ${summary.total_count > 0 ? fmt(summary.total_amount / summary.total_count) : '₹ 0.00'}
                            </div>
                            <span style="font-size: 0.76rem; color: #64748b;">Per recorded income entry</span>
                        </div>
                    </div>

                    <!-- Filter Bar -->
                    <div class="no-print" style="background: #ffffff; padding: 16px 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); display: flex; flex-wrap: wrap; gap: 12px; align-items: center;">
                        <div style="flex: 1; min-width: 180px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">Account</label>
                            <select id="inc-filter-acc" class="form-control" style="font-size: 0.85rem;">
                                <option value="all">All Accounts</option>
                                ${accounts.map(a => `<option value="${a.id}" ${filters.account_id == a.id ? 'selected' : ''}>${a.account_name}</option>`).join('')}
                            </select>
                        </div>

                        <div style="flex: 1; min-width: 180px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">Category</label>
                            <select id="inc-filter-cat" class="form-control" style="font-size: 0.85rem;">
                                <option value="all">All Categories</option>
                                ${categories.map(c => `<option value="${c.id}" ${filters.category_id == c.id ? 'selected' : ''}>${c.name}</option>`).join('')}
                            </select>
                        </div>

                        <div style="flex: 1; min-width: 140px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">From Date</label>
                            <input type="date" id="inc-filter-start" class="form-control" value="${filters.start_date !== undefined ? filters.start_date : defaultStart}" style="font-size: 0.85rem;">
                        </div>

                        <div style="flex: 1; min-width: 140px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">To Date</label>
                            <input type="date" id="inc-filter-end" class="form-control" value="${filters.end_date !== undefined ? filters.end_date : defaultEnd}" style="font-size: 0.85rem;">
                        </div>

                        <div style="flex: 1.5; min-width: 180px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">Search</label>
                            <input type="text" id="inc-filter-search" class="form-control" placeholder="Payer, ref, notes..." value="${filters.search || ''}" style="font-size: 0.85rem;">
                        </div>

                        <div style="display: flex; gap: 8px; align-self: flex-end; padding-bottom: 2px;">
                            <button onclick="App.applyIncomeFilters()" class="btn btn-primary" style="padding: 8px 16px; font-size: 0.85rem;">
                                <i class="fa-solid fa-filter"></i> Apply
                            </button>
                            <button onclick="App.loadAccountingIncome()" class="btn btn-outline" style="padding: 8px 12px; font-size: 0.85rem;">
                                Reset
                            </button>
                        </div>
                    </div>

                    <!-- Incomes Table -->
                    <div style="background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); overflow: hidden;">
                        <div style="overflow-x: auto;">
                            <table class="custom-table" style="width: 100%; border-collapse: collapse; font-size: 0.86rem;">
                                <thead>
                                    <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0; text-align: left; color: #475569;">
                                        <th style="padding: 12px 16px;">Date</th>
                                        <th style="padding: 12px 16px;">Voucher #</th>
                                        <th style="padding: 12px 16px;">Received From (Payer)</th>
                                        <th style="padding: 12px 16px;">Category</th>
                                        <th style="padding: 12px 16px;">Deposited To</th>
                                        <th style="padding: 12px 16px;">Mode & Ref</th>
                                        <th style="padding: 12px 16px; text-align: right;">Amount (₹)</th>
                                        <th style="padding: 12px 16px; text-align: center;">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${incomes.length > 0 ? incomes.map(inc => `
                                        <tr style="border-bottom: 1px solid #f1f5f9; transition: background 0.15s;" onmouseenter="this.style.background='#f8fafc'" onmouseleave="this.style.background='#ffffff'">
                                            <td style="padding: 12px 16px; font-weight: 500; color: #0f172a;">${inc.income_date}</td>
                                            <td style="padding: 12px 16px;"><span class="badge" style="background: #f1f5f9; color: #475569; font-weight: 600;">INC-${inc.id}</span></td>
                                            <td style="padding: 12px 16px;">
                                                <strong style="color: #0f172a; display: block;">${inc.payer_name || 'Direct Income'}</strong>
                                                ${inc.description ? `<span style="font-size: 0.76rem; color: #64748b;">${inc.description}</span>` : ''}
                                            </td>
                                            <td style="padding: 12px 16px;">
                                                <span class="badge" style="background: #ecfdf5; color: #065f46; font-size: 0.75rem; border: 1px solid #a7f3d0;">
                                                    <i class="fa-solid fa-tag"></i> ${inc.category_name}
                                                </span>
                                            </td>
                                            <td style="padding: 12px 16px;">
                                                <span style="display: flex; align-items: center; gap: 6px; color: #0f172a; font-weight: 600;">
                                                    <i class="fa-solid ${inc.account_type === 'Bank' ? 'fa-building-columns text-primary' : 'fa-money-bill-wave text-success'}" style="color: #2563eb;"></i>
                                                    ${inc.account_name}
                                                </span>
                                            </td>
                                            <td style="padding: 12px 16px; font-size: 0.8rem; color: #64748b;">
                                                <div><strong style="color: #334155;">${inc.payment_mode}</strong></div>
                                                ${inc.reference_no ? `<span style="color: #64748b;">Ref: ${inc.reference_no}</span>` : ''}
                                            </td>
                                            <td style="padding: 12px 16px; text-align: right;">
                                                <span style="font-size: 1rem; font-weight: 700; color: #059669;">
                                                    + ${fmt(inc.amount)}
                                                </span>
                                            </td>
                                            <td style="padding: 12px 16px; text-align: center;">
                                                <div style="display: inline-flex; gap: 6px;">
                                                    <button onclick='App.openIncomeModal(${JSON.stringify(inc).replace(/'/g, "&apos;")})' class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem;" title="Edit Income">
                                                        <i class="fa-solid fa-pen"></i>
                                                    </button>
                                                    <button onclick="App.deleteIncome(${inc.id})" class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem; color: #ef4444; border-color: #fecaca;" title="Delete Income">
                                                        <i class="fa-solid fa-trash"></i>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('') : `
                                        <tr>
                                            <td colspan="8" style="padding: 40px; text-align: center; color: #64748b;">
                                                <div style="font-size: 1.8rem; margin-bottom: 8px; color: #94a3b8;"><i class="fa-solid fa-hand-holding-dollar"></i></div>
                                                <div>No income records found for the selected criteria.</div>
                                                <button onclick="App.openIncomeModal()" class="btn btn-primary" style="margin-top: 12px; font-size: 0.82rem; background: #059669; border-color: #059669;">+ Record New Income</button>
                                            </td>
                                        </tr>
                                    `}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `;
            container.innerHTML = html;
        } catch (err) {
            container.innerHTML = `<div class="card-table" style="padding: 30px; text-align: center; color: #ef4444;"><i class="fa-solid fa-triangle-exclamation"></i> Error loading income: ${err.message}</div>`;
        }
    },

    applyIncomeFilters() {
        const filters = {
            account_id: document.getElementById('inc-filter-acc').value,
            category_id: document.getElementById('inc-filter-cat').value,
            start_date: document.getElementById('inc-filter-start').value,
            end_date: document.getElementById('inc-filter-end').value,
            search: document.getElementById('inc-filter-search').value.trim()
        };
        this.loadAccountingIncome(filters);
    },

    async openIncomeModal(inc = null, prefillAccountId = null) {
        const isEdit = !!inc;
        const today = new Date().toISOString().split('T')[0];

        const [accRes, catRes] = await Promise.all([
            fetch('api/api.php?action=get_bank_accounts'),
            fetch('api/api.php?action=get_income_categories')
        ]);
        const accounts = ((await accRes.json()).data || {}).accounts || [];
        const categories = (await catRes.json()).data || [];

        const selAccId = isEdit ? inc.account_id : (prefillAccountId || (accounts.find(a => a.is_default == 1) || accounts[0] || {}).id);

        const bodyHtml = `
            <form id="income-form">
                <input type="hidden" id="inc-id" value="${isEdit ? inc.id : '0'}">
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Income Date *</label>
                        <input type="date" id="inc-date" class="form-control" value="${isEdit ? inc.income_date : today}" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Income Amount (₹) *</label>
                        <input type="number" step="0.01" id="inc-amount" class="form-control" placeholder="0.00" value="${isEdit ? inc.amount : ''}" style="font-weight: 700; font-size: 1.1rem; color: #059669;" required>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Deposit To Account *</label>
                        <select id="inc-acc" class="form-control" required>
                            ${accounts.map(a => `<option value="${a.id}" ${selAccId == a.id ? 'selected' : ''}>${a.account_name} (${this.formatInr(a.current_balance)})</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Category / Income Head *</label>
                        <div style="display: flex; gap: 6px;">
                            <select id="inc-cat" class="form-control" required>
                                ${categories.map(c => `<option value="${c.id}" ${isEdit && inc.income_category_id == c.id ? 'selected' : ''}>${c.name} (${c.head_type || 'General'})</option>`).join('')}
                            </select>
                            <button type="button" onclick="App.openHeadModal('income')" class="btn btn-outline" style="padding: 0 10px;" title="Add Income Head">+</button>
                        </div>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Payment Mode</label>
                        <select id="inc-mode" class="form-control">
                            <option value="Bank" ${isEdit && inc.payment_mode === 'Bank' ? 'selected' : 'selected'}>Bank Transfer / NEFT / IMPS</option>
                            <option value="UPI" ${isEdit && inc.payment_mode === 'UPI' ? 'selected' : ''}>UPI (GPay / PhonePe / Paytm)</option>
                            <option value="Cash" ${isEdit && inc.payment_mode === 'Cash' ? 'selected' : ''}>Cash</option>
                            <option value="Cheque" ${isEdit && inc.payment_mode === 'Cheque' ? 'selected' : ''}>Cheque</option>
                            <option value="Card" ${isEdit && inc.payment_mode === 'Card' ? 'selected' : ''}>Credit / Debit Card</option>
                            <option value="Other" ${isEdit && inc.payment_mode === 'Other' ? 'selected' : ''}>Other</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Received From (Payer / Client)</label>
                        <input type="text" id="inc-payer" class="form-control" placeholder="Client or Payer Name" value="${isEdit ? (inc.payer_name || '') : ''}">
                    </div>
                </div>

                <div class="form-group">
                    <label class="form-label">Reference / UTR / Cheque No.</label>
                    <input type="text" id="inc-ref" class="form-control" placeholder="e.g. UTR12345678 or Cheque #8899" value="${isEdit ? (inc.reference_no || '') : ''}">
                </div>

                <div class="form-group">
                    <label class="form-label">Description / Particulars</label>
                    <textarea id="inc-desc" class="form-control" rows="2" placeholder="Details of income, client project or note">${isEdit ? (inc.description || '') : ''}</textarea>
                </div>
            </form>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
            <button type="button" class="btn btn-primary" onclick="App.saveIncomeSubmit()" style="background: #059669; border-color: #059669;">
                ${isEdit ? 'Update Income' : '💰 Record Income'}
            </button>
        `;

        this.showAppModal(isEdit ? `✏️ Edit Income Record` : `💰 Record Business Income`, bodyHtml, footerHtml);
    },

    async saveIncomeSubmit() {
        const id = document.getElementById('inc-id').value;
        const amount = document.getElementById('inc-amount').value;
        const date = document.getElementById('inc-date').value;
        const accId = document.getElementById('inc-acc').value;
        const catId = document.getElementById('inc-cat').value;

        if (!amount || parseFloat(amount) <= 0) {
            this.showToast('Please enter a valid income amount greater than 0.', 'error');
            return;
        }

        const fd = new FormData();
        fd.append('id', id);
        fd.append('income_date', date);
        fd.append('amount', parseFloat(amount));
        fd.append('account_id', accId);
        fd.append('income_category_id', catId);
        fd.append('payment_mode', document.getElementById('inc-mode').value);
        fd.append('payer_name', document.getElementById('inc-payer').value.trim());
        fd.append('reference_no', document.getElementById('inc-ref').value.trim());
        fd.append('description', document.getElementById('inc-desc').value.trim());

        const submitInc = async (token = '') => {
            if (token) fd.append('admin_security_token', token);
            const res = await fetch('api/api.php?action=save_income', { method: 'POST', body: fd });
            const json = await res.json();
            this.showToast(json.message, json.success ? 'success' : 'error');
            if (json.success) {
                this.closeAppModal();
                if (this.currentView === 'accounting_income') {
                    this.loadAccountingIncome();
                } else if (this.currentView === 'accounting_accounts') {
                    this.loadAccountingAccounts();
                } else if (this.currentView === 'accounting_transactions') {
                    this.loadAccountingTransactions();
                }
            }
        };

        if (id && id != '0') {
            this.requireAdminOtp(`Update Income Entry (₹${parseFloat(amount).toFixed(2)})`, submitInc);
        } else {
            submitInc();
        }
    },

    async deleteIncome(id) {
        this.requireAdminOtp(`Delete Income Entry #${id}`, async (token) => {
            const fd = new FormData();
            fd.append('id', id);
            fd.append('admin_security_token', token);
            const res = await fetch('api/api.php?action=delete_income', { method: 'POST', body: fd });
            const json = await res.json();
            this.showToast(json.message, json.success ? 'success' : 'error');
            if (json.success) {
                if (this.currentView === 'accounting_income') this.loadAccountingIncome();
                else this.loadAccountingTransactions();
            }
        });
    },

    openIncomeCategoryModal() {
        this.openHeadModal('income');
    },

    // 3. EXPENSES MANAGEMENT
    loadExpenses() {
        this.loadAccountingExpenses();
    },

    async loadAccountingExpenses(filters = {}) {
        const container = document.getElementById('view-container');
        try {
            const accRes = await fetch('api/api.php?action=get_bank_accounts');
            const accJson = await accRes.json();
            const accounts = (accJson.data && accJson.data.accounts) || [];

            const catRes = await fetch('api/api.php?action=get_expense_categories');
            const catJson = await catRes.json();
            const categories = catJson.data || [];

            const params = new URLSearchParams();
            if (filters.account_id) params.append('account_id', filters.account_id);
            if (filters.category_id) params.append('category_id', filters.category_id);
            if (filters.start_date) params.append('start_date', filters.start_date);
            if (filters.end_date) params.append('end_date', filters.end_date);
            if (filters.search) params.append('search', filters.search);

            const expRes = await fetch(`api/api.php?action=get_expenses&${params.toString()}`);
            const expJson = await expRes.json();
            const data = expJson.data || { expenses: [], summary: {} };
            const expenses = data.expenses || [];
            const summary = data.summary || {};

            const currentFy = expJson.current_financial_year || data.current_financial_year || this.currentFinancialYear;
            const fyName = currentFy ? currentFy.name : '';
            const defaultStart = (currentFy && currentFy.start_date) || '';
            const defaultEnd = (currentFy && currentFy.end_date) || '';

            const fmt = this.formatInr;

            const html = `
                <div style="max-width: 1250px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px;">
                    <!-- Top Action Bar -->
                    <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; background: #ffffff; padding: 18px 24px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); flex-wrap: wrap; gap: 12px;">
                        <div>
                            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                                <h3 style="margin: 0; font-size: 1.25rem; font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 10px;">
                                    <i class="fa-solid fa-circle-arrow-up" style="color: #ef4444;"></i> Business Expenses Management
                                </h3>
                                ${fyName ? `<span style="background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; font-size: 0.78rem; font-weight: 700; padding: 4px 10px; border-radius: 20px; display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-calendar-check"></i> Session: FY ${fyName}</span>` : ''}
                            </div>
                            <p style="margin: 4px 0 0 0; color: #64748b; font-size: 0.85rem;">Track company operating expenditures, vendor payments, office bills & staff overheads.</p>
                        </div>
                        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                            <button onclick="App.openExpenseModal()" class="btn btn-primary" style="display: inline-flex; align-items: center; gap: 6px; background: #dc2626; border-color: #dc2626;">
                                <i class="fa-solid fa-plus"></i> Record Expense
                            </button>
                            <button onclick="App.navigateTo('accounting_heads')" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-tags" style="color: #8b5cf6;"></i> Expense Heads
                            </button>
                            <button onclick="App.navigateTo('accounting_accounts')" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-building-columns"></i> View Accounts
                            </button>
                            <button onclick="App.loadAccountingExpenses()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-arrows-rotate"></i>
                            </button>
                        </div>
                    </div>

                    <!-- Summary Stats Cards -->
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px;">
                        <div style="background: linear-gradient(135deg, #b91c1c 0%, #ef4444 100%); color: white; padding: 20px; border-radius: 12px; box-shadow: var(--shadow);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.9;">Total Expenses</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-receipt"></i></span>
                            </div>
                            <div style="font-size: 1.6rem; font-weight: 800; letter-spacing: -0.5px;">${fmt(summary.total_amount || 0)}</div>
                            <span style="font-size: 0.76rem; opacity: 0.9;"><i class="fa-solid fa-chart-pie"></i> From ${summary.total_count || 0} recorded vouchers</span>
                        </div>

                        <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">GST Paid on Expenses</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: #eff6ff; color: #2563eb; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-scale-balanced"></i></span>
                            </div>
                            <div style="font-size: 1.45rem; font-weight: 800; color: #0f172a;">${fmt(summary.total_gst || 0)}</div>
                            <span style="font-size: 0.76rem; color: #2563eb; font-weight: 600;">Eligible Input Tax Credit</span>
                        </div>

                        <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Average Outflow</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: #fef2f2; color: #ef4444; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-arrow-trend-down"></i></span>
                            </div>
                            <div style="font-size: 1.45rem; font-weight: 800; color: #0f172a;">
                                ${summary.total_count > 0 ? fmt(summary.total_amount / summary.total_count) : '₹ 0.00'}
                            </div>
                            <span style="font-size: 0.76rem; color: #64748b;">Per recorded expense entry</span>
                        </div>
                    </div>

                    <!-- Filter Bar -->
                    <div class="no-print" style="background: #ffffff; padding: 16px 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); display: flex; flex-wrap: wrap; gap: 12px; align-items: center;">
                        <div style="flex: 1; min-width: 180px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">Paid From Account</label>
                            <select id="exp-filter-acc" class="form-control" style="font-size: 0.85rem;">
                                <option value="all">All Accounts</option>
                                ${accounts.map(a => `<option value="${a.id}" ${filters.account_id == a.id ? 'selected' : ''}>${a.account_name}</option>`).join('')}
                            </select>
                        </div>

                        <div style="flex: 1; min-width: 180px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">Category</label>
                            <select id="exp-filter-cat" class="form-control" style="font-size: 0.85rem;">
                                <option value="all">All Categories</option>
                                ${categories.map(c => `<option value="${c.id}" ${filters.category_id == c.id ? 'selected' : ''}>${c.name}</option>`).join('')}
                            </select>
                        </div>

                        <div style="flex: 1; min-width: 140px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">From Date</label>
                            <input type="date" id="exp-filter-start" class="form-control" value="${filters.start_date !== undefined ? filters.start_date : defaultStart}" style="font-size: 0.85rem;">
                        </div>

                        <div style="flex: 1; min-width: 140px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">To Date</label>
                            <input type="date" id="exp-filter-end" class="form-control" value="${filters.end_date !== undefined ? filters.end_date : defaultEnd}" style="font-size: 0.85rem;">
                        </div>

                        <div style="flex: 1.5; min-width: 180px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">Search</label>
                            <input type="text" id="exp-filter-search" class="form-control" placeholder="Vendor, ref, notes..." value="${filters.search || ''}" style="font-size: 0.85rem;">
                        </div>

                        <div style="display: flex; gap: 8px; align-self: flex-end; padding-bottom: 2px;">
                            <button onclick="App.applyExpenseFilters()" class="btn btn-primary" style="padding: 8px 16px; font-size: 0.85rem;">
                                <i class="fa-solid fa-filter"></i> Apply
                            </button>
                            <button onclick="App.loadAccountingExpenses()" class="btn btn-outline" style="padding: 8px 12px; font-size: 0.85rem;">
                                Reset
                            </button>
                        </div>
                    </div>

                    <!-- Expenses Table -->
                    <div style="background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); overflow: hidden;">
                        <div style="overflow-x: auto;">
                            <table class="custom-table" style="width: 100%; border-collapse: collapse; font-size: 0.86rem;">
                                <thead>
                                    <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0; text-align: left; color: #475569;">
                                        <th style="padding: 12px 16px;">Date</th>
                                        <th style="padding: 12px 16px;">Voucher #</th>
                                        <th style="padding: 12px 16px;">Paid To (Vendor)</th>
                                        <th style="padding: 12px 16px;">Category</th>
                                        <th style="padding: 12px 16px;">Paid From</th>
                                        <th style="padding: 12px 16px;">Mode & Ref</th>
                                        <th style="padding: 12px 16px; text-align: right;">Amount (₹)</th>
                                        <th style="padding: 12px 16px; text-align: center;">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${expenses.length > 0 ? expenses.map(exp => `
                                        <tr style="border-bottom: 1px solid #f1f5f9; transition: background 0.15s;" onmouseenter="this.style.background='#f8fafc'" onmouseleave="this.style.background='#ffffff'">
                                            <td style="padding: 12px 16px; font-weight: 500; color: #0f172a;">${exp.expense_date}</td>
                                            <td style="padding: 12px 16px;"><span class="badge" style="background: #f1f5f9; color: #475569; font-weight: 600;">EXP-${exp.id}</span></td>
                                            <td style="padding: 12px 16px;">
                                                <strong style="color: #0f172a; display: block;">${exp.vendor_name || 'General Vendor'}</strong>
                                                ${exp.description ? `<span style="font-size: 0.76rem; color: #64748b;">${exp.description}</span>` : ''}
                                            </td>
                                            <td style="padding: 12px 16px;">
                                                <span class="badge" style="background: #fef2f2; color: #991b1b; font-size: 0.75rem; border: 1px solid #fecaca;">
                                                    <i class="fa-solid fa-tag"></i> ${exp.category_name}
                                                </span>
                                            </td>
                                            <td style="padding: 12px 16px;">
                                                <span style="display: flex; align-items: center; gap: 6px; color: #0f172a; font-weight: 600;">
                                                    <i class="fa-solid ${exp.account_type === 'Bank' ? 'fa-building-columns text-primary' : 'fa-money-bill-wave text-success'}" style="color: #2563eb;"></i>
                                                    ${exp.account_name}
                                                </span>
                                            </td>
                                            <td style="padding: 12px 16px; font-size: 0.8rem; color: #64748b;">
                                                <div><strong style="color: #334155;">${exp.payment_mode}</strong></div>
                                                ${exp.reference_no ? `<span style="color: #64748b;">Ref: ${exp.reference_no}</span>` : ''}
                                            </td>
                                            <td style="padding: 12px 16px; text-align: right;">
                                                <span style="font-size: 1rem; font-weight: 700; color: #dc2626;">
                                                    - ${fmt(exp.amount)}
                                                </span>
                                                ${exp.gst_applicable == 1 ? `<div style="font-size: 0.72rem; color: #2563eb;">GST: ${fmt(exp.gst_amount || 0)}</div>` : ''}
                                            </td>
                                            <td style="padding: 12px 16px; text-align: center;">
                                                <div style="display: inline-flex; gap: 6px;">
                                                    <button onclick='App.openExpenseModal(${JSON.stringify(exp).replace(/'/g, "&apos;")})' class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem;" title="Edit Expense">
                                                        <i class="fa-solid fa-pen"></i>
                                                    </button>
                                                    <button onclick="App.deleteExpense(${exp.id})" class="btn btn-outline" style="padding: 4px 8px; font-size: 0.75rem; color: #ef4444; border-color: #fecaca;" title="Delete Expense">
                                                        <i class="fa-solid fa-trash"></i>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('') : `
                                        <tr>
                                            <td colspan="8" style="padding: 40px; text-align: center; color: #64748b;">
                                                <div style="font-size: 1.8rem; margin-bottom: 8px; color: #94a3b8;"><i class="fa-solid fa-receipt"></i></div>
                                                <div>No expense records found for the selected criteria.</div>
                                                <button onclick="App.openExpenseModal()" class="btn btn-primary" style="margin-top: 12px; font-size: 0.82rem; background: #dc2626; border-color: #dc2626;">+ Record New Expense</button>
                                            </td>
                                        </tr>
                                    `}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `;
            container.innerHTML = html;
        } catch (err) {
            container.innerHTML = `<div class="card-table" style="padding: 30px; text-align: center; color: #ef4444;"><i class="fa-solid fa-triangle-exclamation"></i> Error loading expenses: ${err.message}</div>`;
        }
    },

    applyExpenseFilters() {
        const filters = {
            account_id: document.getElementById('exp-filter-acc').value,
            category_id: document.getElementById('exp-filter-cat').value,
            start_date: document.getElementById('exp-filter-start').value,
            end_date: document.getElementById('exp-filter-end').value,
            search: document.getElementById('exp-filter-search').value.trim()
        };
        this.loadAccountingExpenses(filters);
    },

    async openExpenseModal(exp = null, prefillAccountId = null) {
        const isEdit = !!exp;
        const today = new Date().toISOString().split('T')[0];

        const [accRes, catRes] = await Promise.all([
            fetch('api/api.php?action=get_bank_accounts'),
            fetch('api/api.php?action=get_expense_categories')
        ]);
        const accounts = ((await accRes.json()).data || {}).accounts || [];
        const categories = (await catRes.json()).data || [];

        const selAccId = isEdit ? exp.account_id : (prefillAccountId || (accounts.find(a => a.is_default == 1) || accounts[0] || {}).id);

        const bodyHtml = `
            <form id="expense-form">
                <input type="hidden" id="exp-id" value="${isEdit ? exp.id : '0'}">
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Expense Date *</label>
                        <input type="date" id="exp-date" class="form-control" value="${isEdit ? exp.expense_date : today}" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Expense Amount (₹) *</label>
                        <input type="number" step="0.01" id="exp-amount" class="form-control" placeholder="0.00" value="${isEdit ? exp.amount : ''}" style="font-weight: 700; font-size: 1.1rem; color: #dc2626;" oninput="App.calcExpenseGst()" required>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Paid From Account *</label>
                        <select id="exp-acc" class="form-control" required>
                            ${accounts.map(a => `<option value="${a.id}" ${selAccId == a.id ? 'selected' : ''}>${a.account_name} (${this.formatInr(a.current_balance)})</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Category / Expense Head *</label>
                        <div style="display: flex; gap: 6px;">
                            <select id="exp-cat" class="form-control" required>
                                ${categories.map(c => `<option value="${c.id}" ${isEdit && exp.expense_category_id == c.id ? 'selected' : ''}>${c.name} (${c.head_type || 'General'})</option>`).join('')}
                            </select>
                            <button type="button" onclick="App.openHeadModal('expense')" class="btn btn-outline" style="padding: 0 10px;" title="Add Expense Head">+</button>
                        </div>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label">Payment Mode</label>
                        <select id="exp-mode" class="form-control">
                            <option value="Cash" ${isEdit && exp.payment_mode === 'Cash' ? 'selected' : 'selected'}>Cash</option>
                            <option value="Bank" ${isEdit && exp.payment_mode === 'Bank' ? 'selected' : ''}>Bank Transfer / NEFT / IMPS</option>
                            <option value="UPI" ${isEdit && exp.payment_mode === 'UPI' ? 'selected' : ''}>UPI (GPay / PhonePe / Paytm)</option>
                            <option value="Card" ${isEdit && exp.payment_mode === 'Card' ? 'selected' : ''}>Credit / Debit Card</option>
                            <option value="Cheque" ${isEdit && exp.payment_mode === 'Cheque' ? 'selected' : ''}>Cheque</option>
                            <option value="Other" ${isEdit && exp.payment_mode === 'Other' ? 'selected' : ''}>Other</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Paid To (Vendor / Staff / Supplier)</label>
                        <input type="text" id="exp-vendor" class="form-control" placeholder="e.g. AWS, Landlord, Stationery Mart" value="${isEdit ? (exp.vendor_name || '') : ''}">
                    </div>
                </div>

                <div class="form-row" style="align-items: center; background: #f8fafc; padding: 10px 14px; border-radius: 8px; margin-bottom: 14px;">
                    <div class="form-group" style="margin-bottom: 0;">
                        <label style="display: flex; align-items: center; gap: 8px; font-size: 0.85rem; cursor: pointer;">
                            <input type="checkbox" id="exp-gst-app" ${isEdit && exp.gst_applicable == 1 ? 'checked' : ''} onchange="App.toggleExpenseGst(this.checked)">
                            <strong>GST Input Tax Credit Applicable?</strong>
                        </label>
                    </div>
                    <div class="form-group" id="exp-gst-amt-wrap" style="margin-bottom: 0; ${isEdit && exp.gst_applicable == 1 ? 'display: block;' : 'display: none;'}">
                        <label class="form-label" style="font-size: 0.75rem;">GST Amount Included (₹)</label>
                        <input type="number" step="0.01" id="exp-gst-amt" class="form-control" placeholder="0.00" value="${isEdit ? (exp.gst_amount || 0) : ''}" style="height: 34px;">
                    </div>
                </div>

                <div class="form-group">
                    <label class="form-label">Reference / Bill No / Transaction ID</label>
                    <input type="text" id="exp-ref" class="form-control" placeholder="e.g. Bill #8812, UTR #4545" value="${isEdit ? (exp.reference_no || '') : ''}">
                </div>

                <div class="form-group">
                    <label class="form-label">Description / Particulars</label>
                    <textarea id="exp-desc" class="form-control" rows="2" placeholder="Details of expense, items purchased or notes">${isEdit ? (exp.description || '') : ''}</textarea>
                </div>
            </form>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
            <button type="button" class="btn btn-primary" onclick="App.saveExpenseSubmit()" style="background: #dc2626; border-color: #dc2626;">
                ${isEdit ? 'Update Expense' : '💸 Record Expense'}
            </button>
        `;

        this.showAppModal(isEdit ? `✏️ Edit Expense Record` : `💸 Record Business Expense`, bodyHtml, footerHtml);
    },

    toggleExpenseGst(checked) {
        const wrap = document.getElementById('exp-gst-amt-wrap');
        if (wrap) {
            wrap.style.display = checked ? 'block' : 'none';
            if (checked) {
                this.calcExpenseGst();
            }
        }
    },

    calcExpenseGst() {
        const gstApp = document.getElementById('exp-gst-app');
        if (gstApp && gstApp.checked) {
            const amt = parseFloat(document.getElementById('exp-amount').value) || 0;
            // standard 18% inclusive GST estimation if not filled
            const gstInput = document.getElementById('exp-gst-amt');
            if (gstInput && (!gstInput.value || parseFloat(gstInput.value) === 0)) {
                const estGst = (amt * 18 / 118).toFixed(2);
                gstInput.value = estGst;
            }
        }
    },

    async saveExpenseSubmit() {
        const id = document.getElementById('exp-id').value;
        const amount = document.getElementById('exp-amount').value;
        const date = document.getElementById('exp-date').value;
        const accId = document.getElementById('exp-acc').value;
        const catId = document.getElementById('exp-cat').value;

        if (!amount || parseFloat(amount) <= 0) {
            this.showToast('Please enter a valid expense amount greater than 0.', 'error');
            return;
        }

        const fd = new FormData();
        fd.append('id', id);
        fd.append('expense_date', date);
        fd.append('amount', parseFloat(amount));
        fd.append('account_id', accId);
        fd.append('expense_category_id', catId);
        fd.append('payment_mode', document.getElementById('exp-mode').value);
        fd.append('vendor_name', document.getElementById('exp-vendor').value.trim());
        fd.append('gst_applicable', document.getElementById('exp-gst-app').checked ? '1' : '0');
        fd.append('gst_amount', document.getElementById('exp-gst-amt') ? (parseFloat(document.getElementById('exp-gst-amt').value) || 0) : 0);
        fd.append('reference_no', document.getElementById('exp-ref').value.trim());
        fd.append('description', document.getElementById('exp-desc').value.trim());

        const submitExp = async (token = '') => {
            if (token) fd.append('admin_security_token', token);
            const res = await fetch('api/api.php?action=save_expense', { method: 'POST', body: fd });
            const json = await res.json();
            this.showToast(json.message, json.success ? 'success' : 'error');
            if (json.success) {
                this.closeAppModal();
                if (this.currentView === 'expenses' || this.currentView === 'accounting_expenses') {
                    this.loadAccountingExpenses();
                } else if (this.currentView === 'accounting_accounts') {
                    this.loadAccountingAccounts();
                } else if (this.currentView === 'accounting_transactions') {
                    this.loadAccountingTransactions();
                }
            }
        };

        if (id && id != '0') {
            this.requireAdminOtp(`Update Expense Entry (₹${parseFloat(amount).toFixed(2)})`, submitExp);
        } else {
            submitExp();
        }
    },

    async deleteExpense(id) {
        this.requireAdminOtp(`Delete Expense Entry #${id}`, async (token) => {
            const fd = new FormData();
            fd.append('id', id);
            fd.append('admin_security_token', token);
            const res = await fetch('api/api.php?action=delete_expense', { method: 'POST', body: fd });
            const json = await res.json();
            this.showToast(json.message, json.success ? 'success' : 'error');
            if (json.success) {
                if (this.currentView === 'expenses' || this.currentView === 'accounting_expenses') {
                    this.loadAccountingExpenses();
                } else {
                    this.loadAccountingTransactions();
                }
            }
        });
    },

    openExpenseCategoryModal() {
        this.openHeadModal('expense');
    },

    // 4. MULTI-ACCOUNT TRANSACTION REPORT & LEDGER
    async loadAccountingTransactions(filters = {}) {
        const container = document.getElementById('view-container');
        try {
            const accRes = await fetch('api/api.php?action=get_bank_accounts');
            const accJson = await accRes.json();
            const allAccounts = (accJson.data && accJson.data.all_accounts) || (accJson.data && accJson.data.accounts) || [];
            const financialAccounts = (accJson.data && accJson.data.financial_accounts) || allAccounts.filter(a => a.account_category !== 'partner');
            const partnerAccounts = (accJson.data && accJson.data.partner_accounts) || allAccounts.filter(a => a.account_category === 'partner');

            const params = new URLSearchParams();
            if (filters.account_id) params.append('account_id', filters.account_id);
            if (filters.type) params.append('type', filters.type);
            if (filters.start_date) params.append('start_date', filters.start_date);
            if (filters.end_date) params.append('end_date', filters.end_date);
            if (filters.search) params.append('search', filters.search);

            const txRes = await fetch(`api/api.php?action=get_account_transactions&${params.toString()}`);
            const txJson = await txRes.json();
            const data = txJson.data || { transactions: [], summary: {} };
            const transactions = data.transactions || [];
            const summary = data.summary || {};

            const currentFy = txJson.current_financial_year || (data.current_financial_year) || this.currentFinancialYear;
            const fyName = currentFy ? currentFy.name : '';
            const defaultStart = (currentFy && currentFy.start_date) || '';
            const defaultEnd = (currentFy && currentFy.end_date) || '';

            const fmt = this.formatInr;
            const isSingleAccount = filters.account_id && filters.account_id !== 'all';
            const selectedAccount = isSingleAccount ? allAccounts.find(a => a.id == filters.account_id) : null;

            const html = `
                <div style="max-width: 1250px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px;">
                    <!-- Top Action Bar -->
                    <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; background: #ffffff; padding: 18px 24px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); flex-wrap: wrap; gap: 12px;">
                        <div>
                            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                                <h3 style="margin: 0; font-size: 1.25rem; font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 10px;">
                                    <i class="fa-solid fa-receipt" style="color: #f59e0b;"></i> Multi-Account Transaction Report
                                </h3>
                                ${fyName ? `<span style="background: #fffbeb; color: #b45309; border: 1px solid #fde68a; font-size: 0.78rem; font-weight: 700; padding: 4px 10px; border-radius: 20px; display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-calendar-check"></i> Session: FY ${fyName}</span>` : ''}
                            </div>
                            <p style="margin: 4px 0 0 0; color: #64748b; font-size: 0.85rem;">
                                ${isSingleAccount && selectedAccount ? `Statement for <strong>${selectedAccount.account_name}</strong> (${selectedAccount.account_type})` : 'Comprehensive chronological statement across all bank and cash accounts.'}
                                ${defaultStart && defaultEnd ? `<span style="color: #94a3b8; font-weight: 600;"> &bull; Period: ${defaultStart} to ${defaultEnd}</span>` : ''}
                            </p>
                        </div>
                        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                            <button onclick="window.print()" class="btn btn-primary" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-print"></i> Print Statement
                            </button>
                            <button onclick="App.exportTransactionReportCsv()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-file-csv"></i> Export CSV
                            </button>
                            <button onclick="App.loadAccountingTransactions()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-arrows-rotate"></i>
                            </button>
                        </div>
                    </div>

                    <!-- Summary Stats Cards -->
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px;">
                        <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Total Credits (Inflow)</span>
                                <span style="width: 32px; height: 32px; border-radius: 8px; background: #ecfdf5; color: #059669; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-arrow-down-long"></i></span>
                            </div>
                            <div style="font-size: 1.45rem; font-weight: 800; color: #059669;">${fmt(summary.total_inflow || 0)}</div>
                            <span style="font-size: 0.75rem; color: #059669; font-weight: 600;">Income & Transfers In</span>
                        </div>

                        <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Total Debits (Outflow)</span>
                                <span style="width: 32px; height: 32px; border-radius: 8px; background: #fef2f2; color: #dc2626; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-arrow-up-long"></i></span>
                            </div>
                            <div style="font-size: 1.45rem; font-weight: 800; color: #dc2626;">${fmt(summary.total_outflow || 0)}</div>
                            <span style="font-size: 0.75rem; color: #dc2626; font-weight: 600;">Expenses & Transfers Out</span>
                        </div>

                        <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Net Period Movement</span>
                                <span style="width: 32px; height: 32px; border-radius: 8px; background: #eff6ff; color: #2563eb; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-scale-balanced"></i></span>
                            </div>
                            <div style="font-size: 1.45rem; font-weight: 800; color: ${(summary.net_cashflow || 0) >= 0 ? '#059669' : '#dc2626'};">
                                ${(summary.net_cashflow || 0) >= 0 ? '+' : ''}${fmt(summary.net_cashflow || 0)}
                            </div>
                            <span style="font-size: 0.75rem; color: #64748b;">Net Cashflow</span>
                        </div>

                        ${isSingleAccount ? `
                            <div style="background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%); color: white; padding: 20px; border-radius: 12px; box-shadow: var(--shadow);">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                    <span style="font-size: 0.82rem; font-weight: 600; opacity: 0.9;">Closing Account Balance</span>
                                    <span style="width: 32px; height: 32px; border-radius: 8px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-wallet"></i></span>
                                </div>
                                <div style="font-size: 1.55rem; font-weight: 800;">${fmt(summary.closing_balance || 0)}</div>
                                <span style="font-size: 0.75rem; opacity: 0.9;">Opening: ${fmt(summary.opening_balance || 0)}</span>
                            </div>
                        ` : `
                            <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                    <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Total Transactions</span>
                                    <span style="width: 32px; height: 32px; border-radius: 8px; background: #fdf2f8; color: #db2777; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-list-ol"></i></span>
                                </div>
                                <div style="font-size: 1.45rem; font-weight: 800; color: #0f172a;">${summary.count || 0}</div>
                                <span style="font-size: 0.75rem; color: #64748b;">Inflows & Outflows</span>
                            </div>
                        `}
                    </div>

                    <!-- Filter Bar -->
                    <div class="no-print" style="background: #ffffff; padding: 16px 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); display: flex; flex-wrap: wrap; gap: 12px; align-items: center;">
                        <div style="flex: 1.2; min-width: 200px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">Account</label>
                            <select id="tx-filter-acc" class="form-control" style="font-size: 0.85rem;">
                                <option value="all">All Accounts (Consolidated)</option>
                                <optgroup label="🏢 Operational Financial Accounts">
                                    ${financialAccounts.map(a => `<option value="${a.id}" ${filters.account_id == a.id ? 'selected' : ''}>${a.account_name} (${a.account_type})</option>`).join('')}
                                </optgroup>
                                ${partnerAccounts.length > 0 ? `
                                <optgroup label="🤝 Partner Share Sub-Accounts">
                                    ${partnerAccounts.map(a => `<option value="${a.id}" ${filters.account_id == a.id ? 'selected' : ''}>${a.account_name} (${a.account_type})</option>`).join('')}
                                </optgroup>
                                ` : ''}
                            </select>
                        </div>

                        <div style="flex: 1; min-width: 140px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">Transaction Type</label>
                            <select id="tx-filter-type" class="form-control" style="font-size: 0.85rem;">
                                <option value="all" ${!filters.type || filters.type === 'all' ? 'selected' : ''}>All Types</option>
                                <option value="income" ${filters.type === 'income' ? 'selected' : ''}>Income Only</option>
                                <option value="expense" ${filters.type === 'expense' ? 'selected' : ''}>Expense Only</option>
                                <option value="transfer" ${filters.type === 'transfer' ? 'selected' : ''}>Transfers Only</option>
                            </select>
                        </div>

                        <div style="flex: 1; min-width: 135px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">From Date</label>
                            <input type="date" id="tx-filter-start" class="form-control" value="${filters.start_date !== undefined ? filters.start_date : defaultStart}" style="font-size: 0.85rem;">
                        </div>

                        <div style="flex: 1; min-width: 135px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">To Date</label>
                            <input type="date" id="tx-filter-end" class="form-control" value="${filters.end_date !== undefined ? filters.end_date : defaultEnd}" style="font-size: 0.85rem;">
                        </div>

                        <div style="flex: 1.5; min-width: 180px;">
                            <label style="display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px;">Search Particulars</label>
                            <input type="text" id="tx-filter-search" class="form-control" placeholder="Search party, category, ref..." value="${filters.search || ''}" style="font-size: 0.85rem;">
                        </div>

                        <div style="display: flex; gap: 8px; align-self: flex-end; padding-bottom: 2px;">
                            <button onclick="App.applyTransactionFilters()" class="btn btn-primary" style="padding: 8px 16px; font-size: 0.85rem;">
                                <i class="fa-solid fa-filter"></i> Apply
                            </button>
                            <button onclick="App.loadAccountingTransactions()" class="btn btn-outline" style="padding: 8px 12px; font-size: 0.85rem;">
                                Reset
                            </button>
                        </div>
                    </div>

                    <!-- Printable Header Section (Shown when printing) -->
                    <div class="print-only" style="display: none; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px;">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                            <div>
                                <h2 style="margin: 0; font-size: 1.4rem; font-weight: 800;">${document.getElementById('business-name-display') ? document.getElementById('business-name-display').textContent : 'Enterprise Solutions'}</h2>
                                <p style="margin: 4px 0 0 0; font-size: 0.85rem; color: #475569;">Official Account Statement & Ledger Report</p>
                            </div>
                            <div style="text-align: right; font-size: 0.85rem;">
                                <div><strong>Date Generated:</strong> ${new Date().toLocaleDateString('en-IN')}</div>
                                <div><strong>Account:</strong> ${isSingleAccount && selectedAccount ? selectedAccount.account_name : 'Consolidated (All Accounts)'}</div>
                            </div>
                        </div>
                    </div>

                    <!-- Ledger Table -->
                    <div style="background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); overflow: hidden;">
                        <div style="overflow-x: auto;">
                            <table class="custom-table" style="width: 100%; border-collapse: collapse; font-size: 0.86rem;">
                                <thead>
                                    <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0; text-align: left; color: #475569;">
                                        <th style="padding: 12px 14px;">Date</th>
                                        <th style="padding: 12px 14px;">Type</th>
                                        <th style="padding: 12px 14px;">Account</th>
                                        <th style="padding: 12px 14px;">Particulars / Description</th>
                                        <th style="padding: 12px 14px;">Party / Payee</th>
                                        <th style="padding: 12px 14px;">Mode & Ref</th>
                                        <th style="padding: 12px 14px; text-align: right; color: #dc2626;">Debit (Outflow)</th>
                                        <th style="padding: 12px 14px; text-align: right; color: #059669;">Credit (Inflow)</th>
                                        ${isSingleAccount ? `<th style="padding: 12px 14px; text-align: right;">Running Balance</th>` : ''}
                                    </tr>
                                </thead>
                                <tbody>
                                    ${transactions.length > 0 ? transactions.map(tx => {
                                        const isInc = tx.type === 'INCOME';
                                        const isExp = tx.type === 'EXPENSE';
                                        const isTrIn = tx.type === 'TRANSFER_IN';
                                        const isTrOut = tx.type === 'TRANSFER_OUT';
                                        
                                        const badgeBg = isInc ? '#ecfdf5' : (isExp ? '#fef2f2' : (isTrIn ? '#eff6ff' : '#fffbeb'));
                                        const badgeColor = isInc ? '#065f46' : (isExp ? '#991b1b' : (isTrIn ? '#1e40af' : '#b45309'));
                                        const badgeBorder = isInc ? '#a7f3d0' : (isExp ? '#fecaca' : (isTrIn ? '#bfdbfe' : '#fde68a'));

                                        return `
                                            <tr style="border-bottom: 1px solid #f1f5f9; transition: background 0.15s;" onmouseenter="this.style.background='#f8fafc'" onmouseleave="this.style.background='#ffffff'">
                                                <td style="padding: 11px 14px; font-weight: 500; color: #0f172a; white-space: nowrap;">${tx.date}</td>
                                                <td style="padding: 11px 14px; white-space: nowrap;">
                                                    <span class="badge" style="background: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${badgeBorder}; font-size: 0.74rem;">
                                                        ${tx.type_label}
                                                    </span>
                                                </td>
                                                <td style="padding: 11px 14px; font-weight: 600; color: #1e293b; white-space: nowrap;">
                                                    ${tx.account_name}
                                                </td>
                                                <td style="padding: 11px 14px;">
                                                    <div style="font-weight: 600; color: #0f172a;">${tx.particulars}</div>
                                                </td>
                                                <td style="padding: 11px 14px; color: #334155;">
                                                    ${tx.party}
                                                </td>
                                                <td style="padding: 11px 14px; font-size: 0.8rem; color: #64748b; white-space: nowrap;">
                                                    <div><strong>${tx.mode}</strong></div>
                                                    ${tx.reference !== '-' ? `<span style="font-size: 0.75rem;">${tx.reference}</span>` : ''}
                                                </td>
                                                <td style="padding: 11px 14px; text-align: right; font-weight: 700; color: #dc2626; white-space: nowrap;">
                                                    ${tx.debit > 0 ? '- ' + fmt(tx.debit) : '-'}
                                                </td>
                                                <td style="padding: 11px 14px; text-align: right; font-weight: 700; color: #059669; white-space: nowrap;">
                                                    ${tx.credit > 0 ? '+ ' + fmt(tx.credit) : '-'}
                                                </td>
                                                ${isSingleAccount ? `
                                                    <td style="padding: 11px 14px; text-align: right; font-weight: 800; color: ${tx.running_balance >= 0 ? '#0f172a' : '#ef4444'}; white-space: nowrap;">
                                                        ${fmt(tx.running_balance)}
                                                    </td>
                                                ` : ''}
                                            </tr>
                                        `;
                                    }).join('') : `
                                        <tr>
                                            <td colspan="${isSingleAccount ? 9 : 8}" style="padding: 40px; text-align: center; color: #64748b;">
                                                <div style="font-size: 1.8rem; margin-bottom: 8px; color: #94a3b8;"><i class="fa-solid fa-receipt"></i></div>
                                                <div>No transactions found matching your criteria.</div>
                                            </td>
                                        </tr>
                                    `}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `;
            container.innerHTML = html;
        } catch (err) {
            container.innerHTML = `<div class="card-table" style="padding: 30px; text-align: center; color: #ef4444;"><i class="fa-solid fa-triangle-exclamation"></i> Error loading report: ${err.message}</div>`;
        }
    },

    applyTransactionFilters() {
        const filters = {
            account_id: document.getElementById('tx-filter-acc').value,
            type: document.getElementById('tx-filter-type').value,
            start_date: document.getElementById('tx-filter-start').value,
            end_date: document.getElementById('tx-filter-end').value,
            search: document.getElementById('tx-filter-search').value.trim()
        };
        this.loadAccountingTransactions(filters);
    },

    exportTransactionReportCsv() {
        const accId = document.getElementById('tx-filter-acc') ? document.getElementById('tx-filter-acc').value : 'all';
        const type = document.getElementById('tx-filter-type') ? document.getElementById('tx-filter-type').value : 'all';
        const start = document.getElementById('tx-filter-start') ? document.getElementById('tx-filter-start').value : '';
        const end = document.getElementById('tx-filter-end') ? document.getElementById('tx-filter-end').value : '';

        const url = `api/api.php?action=export_account_transactions_csv&account_id=${encodeURIComponent(accId)}&type=${encodeURIComponent(type)}&start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}`;
        window.location.href = url;
    },

    // ====================================================
    // 5. INCOME & EXPENSE HEADS (CHART OF ACCOUNTS HEADS)
    // ====================================================
    async loadAccountingHeads(activeTab = 'income', searchTerm = '', filterType = 'all') {
        const container = document.getElementById('view-container');
        try {
            const [incRes, expRes] = await Promise.all([
                fetch('api/api.php?action=get_income_heads'),
                fetch('api/api.php?action=get_expense_heads')
            ]);
            const incomeHeads = (await incRes.json()).data || [];
            const expenseHeads = (await expRes.json()).data || [];

            this._accountingHeads = {
                income: incomeHeads,
                expense: expenseHeads,
                activeTab: activeTab
            };

            const fmt = this.formatInr;

            // Compute statistics
            const totalIncHeads = incomeHeads.length;
            const totalExpHeads = expenseHeads.length;
            const totalIncAmt = incomeHeads.reduce((acc, h) => acc + parseFloat(h.total_amount || 0), 0);
            const totalExpAmt = expenseHeads.reduce((acc, h) => acc + parseFloat(h.total_amount || 0), 0);
            const totalIncEntries = incomeHeads.reduce((acc, h) => acc + parseInt(h.total_entries || 0), 0);
            const totalExpEntries = expenseHeads.reduce((acc, h) => acc + parseInt(h.total_entries || 0), 0);

            // Active list
            const currentList = activeTab === 'income' ? incomeHeads : expenseHeads;
            
            // Available head classifications for filter
            const incomeTypes = ['Direct Income', 'Indirect Income', 'Operating Revenue', 'Other / Non-Operating Income', 'Investment & Interest'];
            const expenseTypes = ['Direct Expense', 'Indirect Expense', 'Operating Expense', 'Administrative Expense', 'Financial & Bank Charges', 'Selling & Distribution'];
            const currentTypes = activeTab === 'income' ? incomeTypes : expenseTypes;

            // Apply search & classification filter
            let filteredList = currentList.filter(h => {
                const matchSearch = !searchTerm || 
                    (h.name && h.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
                    (h.head_type && h.head_type.toLowerCase().includes(searchTerm.toLowerCase())) ||
                    (h.description && h.description.toLowerCase().includes(searchTerm.toLowerCase()));
                const matchType = filterType === 'all' || h.head_type === filterType;
                return matchSearch && matchType;
            });

            // Badge helper
            const getHeadBadge = (type) => {
                const badgeMap = {
                    'Direct Income': 'background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0;',
                    'Indirect Income': 'background: #ccfbf1; color: #0f766e; border: 1px solid #99f6e4;',
                    'Operating Revenue': 'background: #dbeafe; color: #1d4ed8; border: 1px solid #bfdbfe;',
                    'Other / Non-Operating Income': 'background: #f3e8ff; color: #7e22ce; border: 1px solid #e9d5ff;',
                    'Investment & Interest': 'background: #fef3c7; color: #b45309; border: 1px solid #fde68a;',
                    'Direct Expense': 'background: #fee2e2; color: #b91c1c; border: 1px solid #fecaca;',
                    'Indirect Expense': 'background: #ffe4e6; color: #be123c; border: 1px solid #fecdd3;',
                    'Administrative Expense': 'background: #e0e7ff; color: #4338ca; border: 1px solid #c7d2fe;',
                    'Operating Expense': 'background: #dbeafe; color: #1d4ed8; border: 1px solid #bfdbfe;',
                    'Financial & Bank Charges': 'background: #fef3c7; color: #b45309; border: 1px solid #fde68a;',
                    'Selling & Distribution': 'background: #fce7f3; color: #be185d; border: 1px solid #fbcfe8;'
                };
                const style = badgeMap[type] || 'background: #f1f5f9; color: #475569; border: 1px solid #e2e8f0;';
                return `<span style="padding: 4px 10px; border-radius: 9999px; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.3px; ${style}">${type || 'General'}</span>`;
            };

            const html = `
                <div style="max-width: 1250px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px;">
                    <!-- Top Action Bar -->
                    <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; background: #ffffff; padding: 18px 24px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); flex-wrap: wrap; gap: 12px;">
                        <div>
                            <h3 style="margin: 0; font-size: 1.25rem; font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 10px;">
                                <i class="fa-solid fa-tags" style="color: #8b5cf6;"></i> Income & Expense Heads
                            </h3>
                            <p style="margin: 4px 0 0 0; color: #64748b; font-size: 0.85rem;">Define, classify, and track Chart of Accounts heads for revenues and expenditures.</p>
                        </div>
                        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                            <button onclick="App.openHeadModal('income')" class="btn btn-primary" style="display: inline-flex; align-items: center; gap: 6px; background: #059669; border-color: #059669;">
                                <i class="fa-solid fa-circle-plus"></i> + New Income Head
                            </button>
                            <button onclick="App.openHeadModal('expense')" class="btn btn-primary" style="display: inline-flex; align-items: center; gap: 6px; background: #dc2626; border-color: #dc2626;">
                                <i class="fa-solid fa-circle-plus"></i> + New Expense Head
                            </button>
                            <button onclick="App.navigateTo('accounting_income')" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-circle-arrow-down" style="color: #10b981;"></i> Income Vouchers
                            </button>
                            <button onclick="App.navigateTo('accounting_expenses')" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-circle-arrow-up" style="color: #ef4444;"></i> Expense Vouchers
                            </button>
                            <button onclick="App.loadAccountingHeads('${activeTab}')" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-arrows-rotate"></i>
                            </button>
                        </div>
                    </div>

                    <!-- Summary Stats Cards -->
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px;">
                        <div style="background: linear-gradient(135deg, #059669 0%, #10b981 100%); color: white; padding: 20px; border-radius: 12px; box-shadow: var(--shadow);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.9;">Total Income Heads</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-arrow-trend-up"></i></span>
                            </div>
                            <div style="font-size: 1.6rem; font-weight: 800; letter-spacing: -0.5px;">${totalIncHeads} <span style="font-size: 0.95rem; font-weight: 500; opacity: 0.9;">Heads</span></div>
                            <span style="font-size: 0.76rem; opacity: 0.9;"><i class="fa-solid fa-circle-check"></i> ${fmt(totalIncAmt)} tracked across ${totalIncEntries} entries</span>
                        </div>

                        <div style="background: linear-gradient(135deg, #b91c1c 0%, #ef4444 100%); color: white; padding: 20px; border-radius: 12px; box-shadow: var(--shadow);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.9;">Total Expense Heads</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-arrow-trend-down"></i></span>
                            </div>
                            <div style="font-size: 1.6rem; font-weight: 800; letter-spacing: -0.5px;">${totalExpHeads} <span style="font-size: 0.95rem; font-weight: 500; opacity: 0.9;">Heads</span></div>
                            <span style="font-size: 0.76rem; opacity: 0.9;"><i class="fa-solid fa-circle-check"></i> ${fmt(totalExpAmt)} spent across ${totalExpEntries} entries</span>
                        </div>

                        <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Chart of Accounts Heads</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: #f5f3ff; color: #7c3aed; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-sitemap"></i></span>
                            </div>
                            <div style="font-size: 1.45rem; font-weight: 800; color: #0f172a;">${totalIncHeads + totalExpHeads} Total</div>
                            <span style="font-size: 0.76rem; color: #7c3aed; font-weight: 600;"><i class="fa-solid fa-layer-group"></i> Active Classification Groups</span>
                        </div>

                        <div style="background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.82rem; font-weight: 600; color: #64748b;">Net Heads Operating Spread</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: #ecfdf5; color: #059669; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-scale-balanced"></i></span>
                            </div>
                            <div style="font-size: 1.45rem; font-weight: 800; color: ${totalIncAmt >= totalExpAmt ? '#059669' : '#dc2626'};">${fmt(totalIncAmt - totalExpAmt)}</div>
                            <span style="font-size: 0.76rem; color: #64748b; font-weight: 600;">Income minus Expenses tracked</span>
                        </div>
                    </div>

                    <!-- Navigation Tabs & Search Toolbar -->
                    <div style="background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; padding: 16px 20px; box-shadow: var(--shadow-sm); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px;">
                        <!-- Tab Pills -->
                        <div style="display: flex; gap: 8px; background: #f1f5f9; padding: 4px; border-radius: 8px;">
                            <button onclick="App.loadAccountingHeads('income')" style="border: none; outline: none; padding: 8px 18px; border-radius: 6px; font-size: 0.88rem; font-weight: 700; cursor: pointer; display: flex; align-items: center; gap: 8px; transition: all 0.2s ease; ${activeTab === 'income' ? 'background: #059669; color: #ffffff; box-shadow: 0 1px 3px rgba(0,0,0,0.1);' : 'background: transparent; color: #64748b;'}">
                                <i class="fa-solid fa-circle-arrow-down"></i> Income Heads (${totalIncHeads})
                            </button>
                            <button onclick="App.loadAccountingHeads('expense')" style="border: none; outline: none; padding: 8px 18px; border-radius: 6px; font-size: 0.88rem; font-weight: 700; cursor: pointer; display: flex; align-items: center; gap: 8px; transition: all 0.2s ease; ${activeTab === 'expense' ? 'background: #dc2626; color: #ffffff; box-shadow: 0 1px 3px rgba(0,0,0,0.1);' : 'background: transparent; color: #64748b;'}">
                                <i class="fa-solid fa-circle-arrow-up"></i> Expense Heads (${totalExpHeads})
                            </button>
                        </div>

                        <!-- Search & Filter Controls -->
                        <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
                            <select id="head-filter-type" onchange="App.filterHeadsList()" class="form-control" style="width: auto; height: 38px; font-size: 0.85rem; padding: 6px 12px;">
                                <option value="all" ${filterType === 'all' ? 'selected' : ''}>All Classifications</option>
                                ${currentTypes.map(t => `<option value="${t}" ${filterType === t ? 'selected' : ''}>${t}</option>`).join('')}
                            </select>
                            <div style="position: relative;">
                                <input type="text" id="head-search-input" value="${searchTerm}" onkeyup="if(event.key==='Enter') App.filterHeadsList()" placeholder="Search heads..." class="form-control" style="width: 220px; height: 38px; font-size: 0.85rem; padding-left: 32px;">
                                <i class="fa-solid fa-magnifying-glass" style="position: absolute; left: 10px; top: 12px; color: #94a3b8; font-size: 0.85rem;"></i>
                            </div>
                            <button onclick="App.filterHeadsList()" class="btn btn-primary" style="height: 38px; padding: 0 16px; font-size: 0.85rem;">
                                Filter
                            </button>
                            ${searchTerm || filterType !== 'all' ? `<button onclick="App.loadAccountingHeads('${activeTab}')" class="btn btn-outline" style="height: 38px; padding: 0 12px; font-size: 0.85rem;">Reset</button>` : ''}
                        </div>
                    </div>

                    <!-- Heads Table Card -->
                    <div class="card-table" style="background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: var(--shadow-sm);">
                        <div style="padding: 16px 20px; border-bottom: 1px solid #f1f5f9; display: flex; justify-content: space-between; align-items: center;">
                            <h4 style="margin: 0; font-size: 1rem; font-weight: 700; color: #1e293b; display: flex; align-items: center; gap: 8px;">
                                <i class="fa-solid fa-list-check" style="color: ${activeTab === 'income' ? '#059669' : '#dc2626'};"></i>
                                Showing ${filteredList.length} of ${currentList.length} ${activeTab === 'income' ? 'Income' : 'Expense'} Heads
                            </h4>
                            <button onclick="App.openHeadModal('${activeTab}')" class="btn btn-sm" style="font-size: 0.78rem; background: ${activeTab === 'income' ? '#059669' : '#dc2626'}; color: #fff; padding: 6px 12px; border-radius: 6px; border: none; cursor: pointer;">
                                + Add ${activeTab === 'income' ? 'Income' : 'Expense'} Head
                            </button>
                        </div>
                        <div style="overflow-x: auto;">
                            <table class="table" style="width: 100%; border-collapse: collapse; margin-bottom: 0;">
                                <thead>
                                    <tr style="background: #f8fafc; border-bottom: 2px solid #e2e8f0; color: #475569; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.5px;">
                                        <th style="padding: 12px 16px; width: 50px;">#</th>
                                        <th style="padding: 12px 16px;">Head Name</th>
                                        <th style="padding: 12px 16px;">Classification Type</th>
                                        <th style="padding: 12px 16px;">Description / Notes</th>
                                        <th style="padding: 12px 16px; text-align: center;">Transactions</th>
                                        <th style="padding: 12px 16px; text-align: right;">Total Amount</th>
                                        <th style="padding: 12px 16px; text-align: center;">Status</th>
                                        <th style="padding: 12px 16px; text-align: right; width: 120px;">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${filteredList.length === 0 ? `
                                        <tr>
                                            <td colspan="8" style="text-align: center; padding: 48px 20px; color: #64748b;">
                                                <i class="fa-solid fa-tags" style="font-size: 2.5rem; color: #cbd5e1; margin-bottom: 12px;"></i>
                                                <p style="margin: 0; font-weight: 600; font-size: 1rem;">No ${activeTab} heads found</p>
                                                <p style="margin: 4px 0 16px 0; font-size: 0.85rem;">Click the button below to add your first ${activeTab} head.</p>
                                                <button onclick="App.openHeadModal('${activeTab}')" class="btn btn-primary" style="padding: 8px 16px; font-size: 0.85rem; background: ${activeTab === 'income' ? '#059669' : '#dc2626'}; border-color: ${activeTab === 'income' ? '#059669' : '#dc2626'};">
                                                    + Add New ${activeTab === 'income' ? 'Income' : 'Expense'} Head
                                                </button>
                                            </td>
                                        </tr>
                                    ` : filteredList.map((h, idx) => `
                                        <tr style="border-bottom: 1px solid #f1f5f9; transition: background 0.15s ease;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'">
                                            <td style="padding: 12px 16px; color: #94a3b8; font-size: 0.85rem; font-weight: 500;">${idx + 1}</td>
                                            <td style="padding: 12px 16px;">
                                                <div style="font-weight: 700; color: #0f172a; font-size: 0.92rem; display: flex; align-items: center; gap: 8px;">
                                                    <i class="fa-solid fa-tag" style="color: ${activeTab === 'income' ? '#10b981' : '#f87171'}; font-size: 0.82rem;"></i>
                                                    ${h.name}
                                                </div>
                                            </td>
                                            <td style="padding: 12px 16px;">
                                                ${getHeadBadge(h.head_type)}
                                            </td>
                                            <td style="padding: 12px 16px; color: #64748b; font-size: 0.85rem; max-width: 280px;">
                                                ${h.description ? h.description : '<span style="color: #cbd5e1; font-style: italic;">No description</span>'}
                                            </td>
                                            <td style="padding: 12px 16px; text-align: center;">
                                                ${parseInt(h.total_entries || 0) > 0 ? `
                                                    <button onclick="App.navigateTo('${activeTab === 'income' ? 'accounting_income' : 'accounting_expenses'}')" class="btn btn-outline" style="padding: 4px 10px; font-size: 0.76rem; border-radius: 9999px; background: #f8fafc;" title="View linked ${activeTab} records">
                                                        <i class="fa-solid fa-receipt"></i> ${h.total_entries} entries
                                                    </button>
                                                ` : `
                                                    <span style="color: #94a3b8; font-size: 0.82rem;">0 entries</span>
                                                `}
                                            </td>
                                            <td style="padding: 12px 16px; text-align: right; font-weight: 800; font-size: 0.95rem; color: ${activeTab === 'income' ? '#059669' : '#dc2626'};">
                                                ${fmt(h.total_amount || 0)}
                                            </td>
                                            <td style="padding: 12px 16px; text-align: center;">
                                                <span class="badge ${h.status === 'active' ? 'badge-success' : 'badge-danger'}" style="font-size: 0.72rem; text-transform: uppercase;">
                                                    ${h.status || 'active'}
                                                </span>
                                            </td>
                                            <td style="padding: 12px 16px; text-align: right;">
                                                <div style="display: inline-flex; gap: 6px;">
                                                    <button onclick='App.openHeadModal("${activeTab}", ${JSON.stringify(h).replace(/'/g, "&apos;")})' class="btn btn-outline" style="padding: 6px 10px; font-size: 0.76rem;" title="Edit Head">
                                                        <i class="fa-solid fa-pen-to-square"></i>
                                                    </button>
                                                    <button onclick='App.deleteHead("${activeTab}", ${h.id}, "${h.name.replace(/'/g, "\\'")}")' class="btn btn-outline" style="padding: 6px 10px; font-size: 0.76rem; color: #dc2626; border-color: #fecaca;" title="Delete Head">
                                                        <i class="fa-solid fa-trash-can"></i>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `;
            container.innerHTML = html;
        } catch (err) {
            console.error('Error loading accounting heads:', err);
            container.innerHTML = `<div style="padding: 30px; text-align: center; color: #ef4444;"><p>Failed to load heads: ${err.message}</p><button onclick="App.loadAccountingHeads('${activeTab}')" class="btn btn-outline">Retry</button></div>`;
        }
    },

    filterHeadsList() {
        const activeTab = (this._accountingHeads && this._accountingHeads.activeTab) || 'income';
        const search = document.getElementById('head-search-input') ? document.getElementById('head-search-input').value.trim() : '';
        const filterType = document.getElementById('head-filter-type') ? document.getElementById('head-filter-type').value : 'all';
        this.loadAccountingHeads(activeTab, search, filterType);
    },

    openHeadModal(type = 'income', head = null) {
        const isEdit = !!head;
        const incomeTypes = [
            'Direct Income', 
            'Indirect Income', 
            'Operating Revenue', 
            'Other / Non-Operating Income', 
            'Investment & Interest'
        ];
        const expenseTypes = [
            'Direct Expense', 
            'Indirect Expense', 
            'Administrative Expense', 
            'Operating Expense', 
            'Financial & Bank Charges', 
            'Selling & Distribution'
        ];
        const classifications = type === 'income' ? incomeTypes : expenseTypes;
        const defaultClass = type === 'income' ? 'Direct Income' : 'Indirect Expense';
        const curClass = isEdit ? (head.head_type || defaultClass) : defaultClass;

        const bodyHtml = `
            <form id="head-form" onsubmit="event.preventDefault(); App.saveHeadSubmit('${type}');">
                <input type="hidden" id="head-modal-id" value="${isEdit ? head.id : '0'}">
                <input type="hidden" id="head-modal-type" value="${type}">

                <div class="form-group" style="margin-bottom: 16px;">
                    <label class="form-label">${type === 'income' ? 'Income' : 'Expense'} Head Name *</label>
                    <input type="text" id="head-modal-name" class="form-control" placeholder="e.g. ${type === 'income' ? 'Consulting Revenue, Software Licensing, Annual Maintenance' : 'Office Rent, Cloud Server Hosting, Electricity Bill, Staff Welfare'}" value="${isEdit ? (head.name || '') : ''}" required style="font-weight: 600;">
                </div>

                <div class="form-group" style="margin-bottom: 16px;">
                    <label class="form-label">Classification / Accounting Group *</label>
                    <select id="head-modal-classification" class="form-control" required>
                        ${classifications.map(c => `<option value="${c}" ${curClass === c ? 'selected' : ''}>${c}</option>`).join('')}
                    </select>
                    <small style="color: #64748b; font-size: 0.76rem; margin-top: 4px; display: block;">
                        Used for P&L, balance sheet reporting and financial categorization.
                    </small>
                </div>

                <div class="form-group" style="margin-bottom: 16px;">
                    <label class="form-label">Description / Accounting Notes</label>
                    <textarea id="head-modal-desc" class="form-control" rows="2" placeholder="Brief note explaining the purpose of this head">${isEdit ? (head.description || '') : ''}</textarea>
                </div>

                <div class="form-group" style="margin-bottom: 0;">
                    <label class="form-label">Status</label>
                    <select id="head-modal-status" class="form-control">
                        <option value="active" ${!isEdit || head.status === 'active' ? 'selected' : ''}>Active</option>
                        <option value="inactive" ${isEdit && head.status === 'inactive' ? 'selected' : ''}>Inactive</option>
                    </select>
                </div>
            </form>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-outline" onclick="App.closeAppModal()">Cancel</button>
            <button type="button" class="btn btn-primary" onclick="App.saveHeadSubmit('${type}')" style="background: ${type === 'income' ? '#059669' : '#dc2626'}; border-color: ${type === 'income' ? '#059669' : '#dc2626'};">
                ${isEdit ? 'Save Changes' : (type === 'income' ? 'Create Income Head' : 'Create Expense Head')}
            </button>
        `;

        const titleText = isEdit 
            ? `✏️ Edit ${type === 'income' ? 'Income' : 'Expense'} Head` 
            : `🏷️ Add New ${type === 'income' ? 'Income' : 'Expense'} Head`;

        this.showAppModal(titleText, bodyHtml, footerHtml);
    },

    async saveHeadSubmit(type) {
        const id = document.getElementById('head-modal-id').value;
        const name = document.getElementById('head-modal-name').value.trim();
        const headType = document.getElementById('head-modal-classification').value;
        const desc = document.getElementById('head-modal-desc').value.trim();
        const status = document.getElementById('head-modal-status').value;

        if (!name) {
            this.showToast('Please enter a head name.', 'error');
            return;
        }

        const fd = new FormData();
        fd.append('id', id);
        fd.append('name', name);
        fd.append('head_type', headType);
        fd.append('description', desc);
        fd.append('status', status);

        const submitHead = async (token = '') => {
            if (token) fd.append('admin_security_token', token);
            const action = type === 'income' ? 'save_income_head' : 'save_expense_head';
            try {
                const res = await fetch(`api/api.php?action=${action}`, { method: 'POST', body: fd });
                const json = await res.json();
                this.showToast(json.message, json.success ? 'success' : 'error');

                if (json.success) {
                    this.closeAppModal();
                    if (this.currentView === 'accounting_heads' || this.currentView === 'heads') {
                        this.loadAccountingHeads(type);
                    } else if (this.currentView === 'accounting_income' || this.currentView === 'income') {
                        this.loadAccountingIncome();
                    } else if (this.currentView === 'accounting_expenses' || this.currentView === 'expenses') {
                        this.loadAccountingExpenses();
                    }
                }
            } catch (err) {
                this.showToast('Failed to save head: ' + err.message, 'error');
            }
        };

        if (id && id != '0') {
            this.requireAdminOtp(`Update ${type === 'income' ? 'Income' : 'Expense'} Head: ${name}`, submitHead);
        } else {
            submitHead();
        }
    },

    async deleteHead(type, id, name) {
        this.requireAdminOtp(`Delete ${type === 'income' ? 'Income' : 'Expense'} Head: ${name}`, async (token) => {
            const fd = new FormData();
            fd.append('id', id);
            fd.append('admin_security_token', token);
            const action = type === 'income' ? 'delete_income_head' : 'delete_expense_head';

            try {
                const res = await fetch(`api/api.php?action=${action}`, { method: 'POST', body: fd });
                const json = await res.json();
                this.showToast(json.message, json.success ? 'success' : 'error');
                if (json.success) {
                    if (this.currentView === 'accounting_heads' || this.currentView === 'heads') {
                        this.loadAccountingHeads(type);
                    } else if (this.currentView === 'accounting_income') {
                        this.loadAccountingIncome();
                    } else if (this.currentView === 'accounting_expenses') {
                        this.loadAccountingExpenses();
                    }
                }
            } catch (err) {
                this.showToast('Failed to delete head: ' + err.message, 'error');
            }
        });
    },

    // ====================================================
    // 6. FINANCIAL YEAR PARTNER TRANSFER & EXPENSE REPORT
    // ====================================================
    async loadAccountingPartnerReport(filters = {}) {
        const container = document.getElementById('view-container');
        try {
            const params = new URLSearchParams();
            if (filters.financial_year_id) params.append('financial_year_id', filters.financial_year_id);
            if (filters.start_date) params.append('start_date', filters.start_date);
            if (filters.end_date) params.append('end_date', filters.end_date);
            if (filters.all_years) params.append('all_years', '1');

            const res = await fetch(`api/api.php?action=get_accounting_partner_report&${params.toString()}`);
            const json = await res.json();

            if (!json.success) {
                container.innerHTML = `<div class="card-table" style="padding: 30px; text-align: center; color: #ef4444;"><i class="fa-solid fa-triangle-exclamation"></i> Error loading report: ${json.message || 'Unknown error'}</div>`;
                return;
            }

            const data = json.data || {};
            this._accountingPartnerReportData = data;

            const kpis = data.kpis || {};
            const monthlySplits = data.partner_monthly_transfers || [];
            const catExpenses = data.category_expenses || [];
            const topVendors = data.top_vendors || [];
            const monthlyExpenses = data.monthly_expenses || [];
            const vouchers = data.vouchers || [];
            const recentExpenses = data.recent_expenses || [];
            const fys = data.financial_years || [];
            const fyScope = data.financial_year_scope || {};
            const filterState = data.filter || {};

            const fmt = this.formatInr;
            const businessName = document.getElementById('business-name-display') ? document.getElementById('business-name-display').textContent : 'Enterprise Solutions';

            // Calculate monthly splits total
            const totalMonthlySplits = monthlySplits.reduce((acc, m) => acc + parseFloat(m.total_split || 0), 0);
            const totalMonthlyKoushik = monthlySplits.reduce((acc, m) => acc + parseFloat(m.koushik_share || 0), 0);
            const totalMonthlyMumshad = monthlySplits.reduce((acc, m) => acc + parseFloat(m.mumshad_share || 0), 0);
            const totalMonthlyCompany = monthlySplits.reduce((acc, m) => acc + parseFloat(m.company_retained || 0), 0);
            const totalSplitEvents = monthlySplits.reduce((acc, m) => acc + parseInt(m.split_count || 0), 0);

            const activeFyName = fyScope.name || (fyScope.fy ? fyScope.fy.name : 'All Sessions');

            const html = `
                <div style="max-width: 1300px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px;">
                    <!-- Print Only Header -->
                    <div class="print-only" style="display: none; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 20px;">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                            <div>
                                <h1 style="margin: 0; font-size: 1.6rem; font-weight: 800; color: #0f172a;">${businessName}</h1>
                                <p style="margin: 4px 0 0 0; font-size: 0.95rem; color: #475569;">Financial Year Partner Transfers & Operating Expense Analytics Report</p>
                            </div>
                            <div style="text-align: right; font-size: 0.85rem; color: #475569;">
                                <div><strong>Period:</strong> ${filterState.start_date || fyScope.start_date || 'FY Session'} to ${filterState.end_date || fyScope.end_date || 'Present'}</div>
                                <div><strong>Generated on:</strong> ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
                            </div>
                        </div>
                    </div>

                    <!-- Top Action & Filter Bar (No-Print) -->
                    <div class="no-print" style="background: #ffffff; padding: 20px 24px; border-radius: 14px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); display: flex; flex-direction: column; gap: 16px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
                            <div>
                                <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                                    <h3 style="margin: 0; font-size: 1.3rem; font-weight: 800; color: #0f172a; display: flex; align-items: center; gap: 10px;">
                                        <i class="fa-solid fa-chart-pie" style="color: #0284c7;"></i> Partner & Expense Accounting Report
                                    </h3>
                                    <span class="badge" style="background: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; font-size: 0.8rem; font-weight: 700; padding: 4px 10px; border-radius: 20px;">
                                        <i class="fa-solid fa-calendar-check"></i> FY ${activeFyName}
                                    </span>
                                </div>
                                <p style="margin: 4px 0 0 0; color: #64748b; font-size: 0.86rem;">
                                    Track month-by-month partner profit transfers (Koushik 48% / Mumshad 32% / Reserve 20%) and identify highest expense heads.
                                </p>
                            </div>
                            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                                <button onclick="App.openPartnerSplitModal()" class="btn" style="display: inline-flex; align-items: center; gap: 6px; background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); color: #ffffff; border: none; font-weight: 700; box-shadow: 0 4px 12px rgba(124, 58, 237, 0.25); border-radius: 8px; padding: 7px 14px; font-size: 0.84rem;">
                                    <i class="fa-solid fa-bolt-lightning" style="color: #facc15;"></i> ⚡ New Profit Split
                                </button>
                                <button onclick="App.printPartnerReport()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px; border-color: #64748b; color: #334155; font-size: 0.84rem;">
                                    <i class="fa-solid fa-print"></i> Print Report
                                </button>
                                <button onclick="App.exportPartnerReportCsv()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px; border-color: #059669; color: #047857; font-size: 0.84rem;">
                                    <i class="fa-solid fa-file-csv"></i> Export CSV
                                </button>
                                <button onclick="App.loadAccountingPartnerReport()" class="btn btn-outline" style="display: inline-flex; align-items: center; gap: 6px; font-size: 0.84rem;" title="Refresh Report">
                                    <i class="fa-solid fa-arrows-rotate"></i>
                                </button>
                            </div>
                        </div>

                        <!-- Filter Controls -->
                        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 14px;">
                            <div style="display: flex; align-items: center; gap: 8px;">
                                <label style="font-size: 0.78rem; font-weight: 700; color: #475569; text-transform: uppercase;">Financial Year:</label>
                                <select id="rep-fy-select" class="form-control" style="font-size: 0.82rem; padding: 5px 10px; min-width: 170px;" onchange="App.applyPartnerReportFilters()">
                                    <option value="" ${!filterState.financial_year_id && !filterState.is_all ? 'selected' : ''}>Active FY (${activeFyName})</option>
                                    ${fys.map(f => `
                                        <option value="${f.id}" ${filterState.financial_year_id == f.id ? 'selected' : ''}>
                                            FY ${f.name} (${f.start_date.substring(0,4)} - ${f.end_date.substring(0,4)})
                                        </option>
                                    `).join('')}
                                    <option value="all" ${filterState.is_all || filterState.financial_year_id === 'all' ? 'selected' : ''}>All Financial Years (Consolidated)</option>
                                </select>
                            </div>

                            <div style="display: flex; align-items: center; gap: 8px;">
                                <label style="font-size: 0.78rem; font-weight: 700; color: #475569; text-transform: uppercase;">From:</label>
                                <input type="date" id="rep-start-date" class="form-control" style="font-size: 0.82rem; padding: 5px 8px; width: 140px;" value="${filterState.start_date || ''}">
                            </div>

                            <div style="display: flex; align-items: center; gap: 8px;">
                                <label style="font-size: 0.78rem; font-weight: 700; color: #475569; text-transform: uppercase;">To:</label>
                                <input type="date" id="rep-end-date" class="form-control" style="font-size: 0.82rem; padding: 5px 8px; width: 140px;" value="${filterState.end_date || ''}">
                            </div>

                            <button onclick="App.applyPartnerReportFilters()" class="btn btn-primary" style="padding: 6px 14px; font-size: 0.82rem; display: inline-flex; align-items: center; gap: 6px;">
                                <i class="fa-solid fa-filter"></i> Apply Filter
                            </button>
                            <button onclick="App.loadAccountingPartnerReport()" class="btn btn-outline" style="padding: 6px 12px; font-size: 0.82rem;">
                                Reset
                            </button>
                        </div>
                    </div>

                    <!-- KPI Cards Summary Grid -->
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 16px;">
                        <!-- Total Income -->
                        <div style="background: linear-gradient(135deg, #065f46 0%, #059669 100%); color: white; padding: 20px; border-radius: 14px; box-shadow: var(--shadow);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.8rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.95;">Total Income</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-circle-arrow-down"></i></span>
                            </div>
                            <div style="font-size: 1.65rem; font-weight: 800; letter-spacing: -0.5px;">${fmt(kpis.total_income || 0)}</div>
                            <span style="font-size: 0.76rem; opacity: 0.9;"><i class="fa-solid fa-calendar-check"></i> Operational inflows in period</span>
                        </div>

                        <!-- Total Expenses -->
                        <div style="background: linear-gradient(135deg, #991b1b 0%, #dc2626 100%); color: white; padding: 20px; border-radius: 14px; box-shadow: var(--shadow);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.8rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.95;">Total Expenses</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-circle-arrow-up"></i></span>
                            </div>
                            <div style="font-size: 1.65rem; font-weight: 800; letter-spacing: -0.5px;">${fmt(kpis.total_expense || 0)}</div>
                            <span style="font-size: 0.76rem; opacity: 0.9;"><i class="fa-solid fa-tags"></i> Across ${catExpenses.length} expense categories</span>
                        </div>

                        <!-- Net Operating Profit -->
                        <div style="background: #ffffff; padding: 20px; border-radius: 14px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.8rem; font-weight: 700; color: #64748b; text-transform: uppercase;">Net Operating Profit</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: #ecfdf5; color: #059669; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-chart-line"></i></span>
                            </div>
                            <div style="font-size: 1.65rem; font-weight: 800; color: ${kpis.net_profit >= 0 ? '#059669' : '#dc2626'}; letter-spacing: -0.5px;">${fmt(kpis.net_profit || 0)}</div>
                            <span style="font-size: 0.76rem; color: #64748b;">(Total Income - Total Expenses)</span>
                        </div>

                        <!-- Total Partner Profit Split -->
                        <div style="background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); color: white; padding: 20px; border-radius: 14px; box-shadow: var(--shadow);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <span style="font-size: 0.8rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.95;">Total Distributed Split</span>
                                <span style="width: 34px; height: 34px; border-radius: 8px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-handshake"></i></span>
                            </div>
                            <div style="font-size: 1.65rem; font-weight: 800; letter-spacing: -0.5px;">${fmt(kpis.total_split || 0)}</div>
                            <div style="display: flex; gap: 6px; font-size: 0.72rem; opacity: 0.95; flex-wrap: wrap; margin-top: 4px;">
                                <span>Koushik: <strong>${fmt(kpis.koushik_total || 0)}</strong></span> • 
                                <span>Mumshad: <strong>${fmt(kpis.mumshad_total || 0)}</strong></span> • 
                                <span>Reserve: <strong>${fmt(kpis.company_retained_total || 0)}</strong></span>
                            </div>
                        </div>
                    </div>

                    <!-- ========================================================= -->
                    <!-- SECTION 1: PARTNER MONTHLY TRANSFER BREAKDOWN -->
                    <!-- ========================================================= -->
                    <div style="background: #ffffff; border-radius: 14px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); overflow: hidden;">
                        <div style="padding: 18px 24px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; background: #f8fafc;">
                            <div>
                                <h4 style="margin: 0; font-size: 1.15rem; font-weight: 800; color: #0f172a; display: flex; align-items: center; gap: 8px;">
                                    <i class="fa-solid fa-calendar-days" style="color: #2563eb;"></i> Month-by-Month Partner Transfer Breakdown
                                </h4>
                                <p style="margin: 3px 0 0 0; color: #64748b; font-size: 0.84rem;">
                                    Exact monthly fund transfers to Koushik (48%), Mumshad (32%) and retained Company Reserve (20%) within the Financial Year cycle.
                                </p>
                            </div>
                            <div style="display: flex; gap: 8px;">
                                <span class="badge" style="background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; font-size: 0.76rem; font-weight: 700; padding: 4px 10px;">
                                    48% Koushik
                                </span>
                                <span class="badge" style="background: #fffbeb; color: #92400e; border: 1px solid #fde68a; font-size: 0.76rem; font-weight: 700; padding: 4px 10px;">
                                    32% Mumshad
                                </span>
                                <span class="badge" style="background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; font-size: 0.76rem; font-weight: 700; padding: 4px 10px;">
                                    20% Reserve
                                </span>
                            </div>
                        </div>

                        <!-- Monthly Table -->
                        <div style="overflow-x: auto;">
                            <table class="custom-table" style="width: 100%; border-collapse: collapse; font-size: 0.88rem;">
                                <thead>
                                    <tr style="background: #f1f5f9; border-bottom: 1px solid #e2e8f0; text-align: left; color: #334155;">
                                        <th style="padding: 12px 16px; font-weight: 700;">Financial Month</th>
                                        <th style="padding: 12px 14px; text-align: center; font-weight: 700;">Transfers</th>
                                        <th style="padding: 12px 16px; text-align: right; font-weight: 700; color: #1d4ed8; background: #eff6ff;">
                                            Koushik Share (48%)
                                        </th>
                                        <th style="padding: 12px 16px; text-align: right; font-weight: 700; color: #b45309; background: #fffbeb;">
                                            Mumshad Share (32%)
                                        </th>
                                        <th style="padding: 12px 16px; text-align: right; font-weight: 700; color: #15803d; background: #f0fdf4;">
                                            Company Reserve (20%)
                                        </th>
                                        <th style="padding: 12px 16px; text-align: right; font-weight: 800; color: #0f172a;">
                                            Total Transferred (100%)
                                        </th>
                                        <th style="padding: 12px 16px; text-align: center; font-weight: 700;">Share Ratio</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${monthlySplits.length > 0 ? monthlySplits.map(m => {
                                        const tot = parseFloat(m.total_split || 0);
                                        const kVal = parseFloat(m.koushik_share || 0);
                                        const mVal = parseFloat(m.mumshad_share || 0);
                                        const cVal = parseFloat(m.company_retained || 0);
                                        const hasData = tot > 0;

                                        return `
                                            <tr style="border-bottom: 1px solid #f1f5f9; ${hasData ? 'background: #ffffff;' : 'background: #fafafa; opacity: 0.85;'}" onmouseenter="this.style.background='#f8fafc'" onmouseleave="this.style.background='${hasData ? '#ffffff' : '#fafafa'}'">
                                                <td style="padding: 12px 16px; font-weight: 700; color: #0f172a; white-space: nowrap;">
                                                    <i class="fa-regular fa-calendar" style="color: #64748b; margin-right: 6px;"></i>
                                                    ${m.month_label}
                                                </td>
                                                <td style="padding: 12px 14px; text-align: center;">
                                                    ${m.split_count > 0 ? `
                                                        <span class="badge" style="background: #ede9fe; color: #6d28d9; font-weight: 700; padding: 2px 8px; border-radius: 12px;">
                                                            ${m.split_count} voucher${m.split_count > 1 ? 's' : ''}
                                                        </span>
                                                    ` : `<span style="color: #94a3b8; font-size: 0.8rem;">—</span>`}
                                                </td>
                                                <td style="padding: 12px 16px; text-align: right; font-weight: 700; color: #1d4ed8; background: #f8faff; white-space: nowrap;">
                                                    ${hasData ? fmt(kVal) : `<span style="color: #94a3b8; font-weight: 400;">₹ 0.00</span>`}
                                                </td>
                                                <td style="padding: 12px 16px; text-align: right; font-weight: 700; color: #b45309; background: #fffdf7; white-space: nowrap;">
                                                    ${hasData ? fmt(mVal) : `<span style="color: #94a3b8; font-weight: 400;">₹ 0.00</span>`}
                                                </td>
                                                <td style="padding: 12px 16px; text-align: right; font-weight: 700; color: #15803d; background: #f9fefb; white-space: nowrap;">
                                                    ${hasData ? fmt(cVal) : `<span style="color: #94a3b8; font-weight: 400;">₹ 0.00</span>`}
                                                </td>
                                                <td style="padding: 12px 16px; text-align: right; font-weight: 800; color: #0f172a; white-space: nowrap;">
                                                    ${hasData ? fmt(tot) : `<span style="color: #94a3b8; font-weight: 400;">₹ 0.00</span>`}
                                                </td>
                                                <td style="padding: 12px 16px; text-align: center;">
                                                    ${hasData ? `
                                                        <div style="display: flex; height: 10px; border-radius: 6px; overflow: hidden; width: 100px; margin: 0 auto; box-shadow: inset 0 1px 2px rgba(0,0,0,0.1);" title="48% Koushik | 32% Mumshad | 20% Reserve">
                                                            <div style="width: 48%; background: #3b82f6;"></div>
                                                            <div style="width: 32%; background: #f59e0b;"></div>
                                                            <div style="width: 20%; background: #10b981;"></div>
                                                        </div>
                                                    ` : `<span style="color: #cbd5e1; font-size: 0.76rem;">No activity</span>`}
                                                </td>
                                            </tr>
                                        `;
                                    }).join('') : `
                                        <tr>
                                            <td colspan="7" style="padding: 30px; text-align: center; color: #64748b;">
                                                No partner profit transfers recorded in this period.
                                            </td>
                                        </tr>
                                    `}
                                </tbody>
                                <tfoot>
                                    <tr style="background: #f8fafc; border-top: 2px solid #cbd5e1; font-weight: 800; color: #0f172a;">
                                        <td style="padding: 14px 16px; font-size: 0.95rem;">
                                            GRAND TOTAL (Period)
                                        </td>
                                        <td style="padding: 14px 14px; text-align: center;">
                                            <span class="badge" style="background: #334155; color: #ffffff; padding: 3px 8px; border-radius: 12px;">
                                                ${totalSplitEvents}
                                            </span>
                                        </td>
                                        <td style="padding: 14px 16px; text-align: right; color: #1d4ed8; font-size: 1rem; background: #eff6ff;">
                                            ${fmt(totalMonthlyKoushik)}
                                        </td>
                                        <td style="padding: 14px 16px; text-align: right; color: #b45309; font-size: 1rem; background: #fffbeb;">
                                            ${fmt(totalMonthlyMumshad)}
                                        </td>
                                        <td style="padding: 14px 16px; text-align: right; color: #15803d; font-size: 1rem; background: #f0fdf4;">
                                            ${fmt(totalMonthlyCompany)}
                                        </td>
                                        <td style="padding: 14px 16px; text-align: right; font-size: 1.05rem;">
                                            ${fmt(totalMonthlySplits)}
                                        </td>
                                        <td style="padding: 14px 16px; text-align: center; font-size: 0.78rem; color: #64748b;">
                                            100% Split
                                        </td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>

                        <!-- Partner Highlight Cards Strip -->
                        <div style="padding: 20px 24px; background: #ffffff; border-top: 1px solid #e2e8f0; display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px;">
                            <!-- Koushik Card -->
                            <div style="background: #eff6ff; border: 1.5px solid #93c5fd; border-radius: 12px; padding: 16px; display: flex; justify-content: space-between; align-items: center;">
                                <div>
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <span class="badge" style="background: #dbeafe; color: #1e40af; font-size: 0.72rem; font-weight: 700; padding: 2px 7px;">48% SHARE</span>
                                        <h5 style="margin: 0; font-size: 0.98rem; font-weight: 800; color: #1e40af;">Koushik (Partner)</h5>
                                    </div>
                                    <div style="font-size: 1.45rem; font-weight: 800; color: #1d4ed8; margin: 6px 0 2px 0;">
                                        ${fmt(kpis.koushik_total || 0)}
                                    </div>
                                    <span style="font-size: 0.76rem; color: #2563eb; font-weight: 600;">Total credited in session</span>
                                </div>
                                <div style="width: 44px; height: 44px; border-radius: 12px; background: #dbeafe; color: #2563eb; display: flex; align-items: center; justify-content: center; font-size: 1.25rem;">
                                    <i class="fa-solid fa-user-check"></i>
                                </div>
                            </div>

                            <!-- Mumshad Card -->
                            <div style="background: #fffbeb; border: 1.5px solid #fcd34d; border-radius: 12px; padding: 16px; display: flex; justify-content: space-between; align-items: center;">
                                <div>
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <span class="badge" style="background: #fef3c7; color: #92400e; font-size: 0.72rem; font-weight: 700; padding: 2px 7px;">32% SHARE</span>
                                        <h5 style="margin: 0; font-size: 0.98rem; font-weight: 800; color: #92400e;">Mumshad (Partner)</h5>
                                    </div>
                                    <div style="font-size: 1.45rem; font-weight: 800; color: #b45309; margin: 6px 0 2px 0;">
                                        ${fmt(kpis.mumshad_total || 0)}
                                    </div>
                                    <span style="font-size: 0.76rem; color: #d97706; font-weight: 600;">Total credited in session</span>
                                </div>
                                <div style="width: 44px; height: 44px; border-radius: 12px; background: #fef3c7; color: #d97706; display: flex; align-items: center; justify-content: center; font-size: 1.25rem;">
                                    <i class="fa-solid fa-user-check"></i>
                                </div>
                            </div>

                            <!-- Company 20% Card -->
                            <div style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 12px; padding: 16px; display: flex; justify-content: space-between; align-items: center;">
                                <div>
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <span class="badge" style="background: #dcfce7; color: #166534; font-size: 0.72rem; font-weight: 700; padding: 2px 7px;">20% RESERVE</span>
                                        <h5 style="margin: 0; font-size: 0.98rem; font-weight: 800; color: #166534;">Company Retained Reserve</h5>
                                    </div>
                                    <div style="font-size: 1.45rem; font-weight: 800; color: #15803d; margin: 6px 0 2px 0;">
                                        ${fmt(kpis.company_retained_total || 0)}
                                    </div>
                                    <span style="font-size: 0.76rem; color: #16a34a; font-weight: 600;">Retained in operating account</span>
                                </div>
                                <div style="width: 44px; height: 44px; border-radius: 12px; background: #dcfce7; color: #16a34a; display: flex; align-items: center; justify-content: center; font-size: 1.25rem;">
                                    <i class="fa-solid fa-vault"></i>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- ========================================================= -->
                    <!-- SECTION 2: EXPENSE CATEGORY RANKING & ANALYSIS -->
                    <!-- ========================================================= -->
                    <div style="background: #ffffff; border-radius: 14px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); overflow: hidden;">
                        <div style="padding: 18px 24px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; background: #fff1f2;">
                            <div>
                                <h4 style="margin: 0; font-size: 1.15rem; font-weight: 800; color: #9f1239; display: flex; align-items: center; gap: 8px;">
                                    <i class="fa-solid fa-arrow-trend-up" style="color: #e11d48;"></i> Expense Head Analysis (Highest Expenditure First)
                                </h4>
                                <p style="margin: 3px 0 0 0; color: #881337; font-size: 0.84rem;">
                                    "Kis cheez me jyada kharcha hua" — Categories ranked in descending order by total expenditure with percentage impact.
                                </p>
                            </div>
                            <span class="badge" style="background: #fecdd3; color: #9f1239; font-weight: 700; font-size: 0.78rem; padding: 4px 10px;">
                                Total Spent: ${fmt(kpis.total_expense || 0)}
                            </span>
                        </div>

                        <div style="padding: 20px 24px;">
                            ${catExpenses.length === 0 ? `
                                <div style="padding: 30px; text-align: center; color: #64748b;">
                                    <i class="fa-solid fa-receipt" style="font-size: 2rem; color: #cbd5e1; margin-bottom: 8px;"></i>
                                    <div>No expenses recorded in the selected period.</div>
                                </div>
                            ` : `
                                <div style="display: flex; flex-direction: column; gap: 14px;">
                                    ${catExpenses.map(c => {
                                        const rankColors = {
                                            1: { bg: '#fee2e2', text: '#991b1b', border: '#fca5a5', bar: '#ef4444' },
                                            2: { bg: '#ffedd5', text: '#9a3412', border: '#fdba74', bar: '#f97316' },
                                            3: { bg: '#fef3c7', text: '#92400e', border: '#fcd34d', bar: '#f59e0b' }
                                        };
                                        const colors = rankColors[c.rank] || { bg: '#f1f5f9', text: '#334155', border: '#cbd5e1', bar: '#64748b' };

                                        return `
                                            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.03); transition: transform 0.15s, box-shadow 0.15s;" onmouseenter="this.style.boxShadow='var(--shadow)'" onmouseleave="this.style.boxShadow='0 1px 3px rgba(0,0,0,0.03)'">
                                                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px; flex-wrap: wrap; gap: 8px;">
                                                    <div style="display: flex; align-items: center; gap: 12px;">
                                                        <span style="background: ${colors.bg}; color: ${colors.text}; border: 1.5px solid ${colors.border}; width: 34px; height: 34px; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 0.9rem;">
                                                            #${c.rank}
                                                        </span>
                                                        <div>
                                                            <div style="display: flex; align-items: center; gap: 8px;">
                                                                <h5 style="margin: 0; font-size: 1.02rem; font-weight: 800; color: #0f172a;">${c.category_name}</h5>
                                                                <span class="badge" style="background: #f1f5f9; color: #475569; font-size: 0.68rem; padding: 2px 7px;">${c.head_type}</span>
                                                            </div>
                                                            <span style="font-size: 0.78rem; color: #64748b;">
                                                                ${c.expense_count} entry/vouchers &bull; Average: <strong>${fmt(c.avg_per_entry)}</strong> per entry
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div style="text-align: right;">
                                                        <div style="font-size: 1.35rem; font-weight: 800; color: #0f172a; letter-spacing: -0.5px;">
                                                            ${fmt(c.total_spent)}
                                                        </div>
                                                        <span style="font-size: 0.8rem; font-weight: 700; color: ${colors.text}; background: ${colors.bg}; padding: 2px 8px; border-radius: 12px;">
                                                            ${c.percentage}% of all expenses
                                                        </span>
                                                    </div>
                                                </div>

                                                <!-- Progress Bar -->
                                                <div style="background: #f1f5f9; height: 8px; border-radius: 9999px; overflow: hidden; position: relative;">
                                                    <div style="background: ${colors.bar}; width: ${c.percentage}%; height: 100%; border-radius: 9999px; transition: width 0.5s ease;"></div>
                                                </div>
                                            </div>
                                        `;
                                    }).join('')}
                                </div>
                            `}
                        </div>

                        <!-- Top Vendors & Monthly Spending Row -->
                        <div style="border-top: 1px solid #e2e8f0; padding: 20px 24px; display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 20px; background: #fafafa;">
                            <!-- Top Payees -->
                            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px;">
                                <h5 style="margin: 0 0 12px 0; font-size: 0.95rem; font-weight: 800; color: #0f172a; display: flex; align-items: center; gap: 8px;">
                                    <i class="fa-solid fa-users" style="color: #6366f1;"></i> Top Payees / Vendors
                                </h5>
                                ${topVendors.length === 0 ? `<p style="color: #94a3b8; font-size: 0.8rem;">No payee records.</p>` : `
                                    <div style="display: flex; flex-direction: column; gap: 8px;">
                                        ${topVendors.map(v => `
                                            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.84rem; padding: 6px 0; border-bottom: 1px dashed #f1f5f9;">
                                                <span style="font-weight: 600; color: #334155;">${v.vendor_name} (${v.count} payments)</span>
                                                <strong style="color: #0f172a;">${fmt(v.total_paid)}</strong>
                                            </div>
                                        `).join('')}
                                    </div>
                                `}
                            </div>

                            <!-- Monthly Expense Outflow Trend -->
                            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px;">
                                <h5 style="margin: 0 0 12px 0; font-size: 0.95rem; font-weight: 800; color: #0f172a; display: flex; align-items: center; gap: 8px;">
                                    <i class="fa-solid fa-calendar-check" style="color: #dc2626;"></i> Monthly Expense Outflow Trend
                                </h5>
                                ${monthlyExpenses.length === 0 ? `<p style="color: #94a3b8; font-size: 0.8rem;">No monthly expense records.</p>` : `
                                    <div style="display: flex; flex-direction: column; gap: 8px;">
                                        ${monthlyExpenses.map(me => `
                                            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.84rem; padding: 6px 0; border-bottom: 1px dashed #f1f5f9;">
                                                <span style="font-weight: 600; color: #334155;">${me.month_label} (${me.count} bills)</span>
                                                <strong style="color: #dc2626;">- ${fmt(me.total_amount)}</strong>
                                            </div>
                                        `).join('')}
                                    </div>
                                `}
                            </div>
                        </div>
                    </div>

                    <!-- ========================================================= -->
                    <!-- SECTION 3: PARTNER SPLIT VOUCHERS LEDGER -->
                    <!-- ========================================================= -->
                    <div style="background: #ffffff; border-radius: 14px; border: 1px solid #e2e8f0; box-shadow: var(--shadow-sm); overflow: hidden;">
                        <div style="padding: 16px 24px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                            <div>
                                <h4 style="margin: 0; font-size: 1.05rem; font-weight: 800; color: #0f172a; display: flex; align-items: center; gap: 8px;">
                                    <i class="fa-solid fa-receipt" style="color: #7c3aed;"></i> Executed Profit Split Vouchers History
                                </h4>
                                <span style="font-size: 0.78rem; color: #64748b;">Detailed authorization ledger of all executed profit distribution transfers</span>
                            </div>
                            <span class="badge" style="background: #ede9fe; color: #6d28d9; font-size: 0.76rem; font-weight: 700; padding: 3px 9px;">
                                ${vouchers.length} Total Vouchers
                            </span>
                        </div>

                        <div style="overflow-x: auto;">
                            <table class="custom-table" style="width: 100%; border-collapse: collapse; font-size: 0.84rem;">
                                <thead>
                                    <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0; text-align: left; color: #475569;">
                                        <th style="padding: 11px 14px;">Voucher #</th>
                                        <th style="padding: 11px 14px;">Date</th>
                                        <th style="padding: 11px 14px;">Source Account</th>
                                        <th style="padding: 11px 14px; text-align: right; color: #1d4ed8;">Koushik (48%)</th>
                                        <th style="padding: 11px 14px; text-align: right; color: #b45309;">Mumshad (32%)</th>
                                        <th style="padding: 11px 14px; text-align: right; color: #15803d;">Reserve (20%)</th>
                                        <th style="padding: 11px 14px; text-align: right; font-weight: 800;">Total Split</th>
                                        <th style="padding: 11px 14px;">Notes</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${vouchers.length > 0 ? vouchers.map(v => `
                                        <tr style="border-bottom: 1px solid #f1f5f9;">
                                            <td style="padding: 11px 14px; font-weight: 700; color: #7c3aed; white-space: nowrap;">
                                                SPLIT-#${v.id}
                                            </td>
                                            <td style="padding: 11px 14px; font-weight: 600; color: #0f172a; white-space: nowrap;">
                                                ${v.split_date}
                                            </td>
                                            <td style="padding: 11px 14px; color: #334155; white-space: nowrap;">
                                                ${v.source_account_name || 'Operating Account'}
                                            </td>
                                            <td style="padding: 11px 14px; text-align: right; font-weight: 700; color: #1d4ed8; white-space: nowrap;">
                                                ${fmt(v.koushik_amount)}
                                            </td>
                                            <td style="padding: 11px 14px; text-align: right; font-weight: 700; color: #b45309; white-space: nowrap;">
                                                ${fmt(v.mumshad_amount)}
                                            </td>
                                            <td style="padding: 11px 14px; text-align: right; font-weight: 700; color: #15803d; white-space: nowrap;">
                                                ${fmt(v.company_amount)}
                                            </td>
                                            <td style="padding: 11px 14px; text-align: right; font-weight: 800; color: #0f172a; white-space: nowrap;">
                                                ${fmt(v.total_split_amount)}
                                            </td>
                                            <td style="padding: 11px 14px; color: #64748b; font-size: 0.8rem;">
                                                ${v.notes || 'Automated Partner Share'}
                                            </td>
                                        </tr>
                                    `).join('') : `
                                        <tr>
                                            <td colspan="8" style="padding: 24px; text-align: center; color: #64748b;">
                                                No profit split vouchers executed yet.
                                            </td>
                                        </tr>
                                    `}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <!-- Print Only Signatures -->
                    <div class="print-only" style="display: none; margin-top: 40px; padding-top: 30px; border-top: 1px dashed #94a3b8;">
                        <div style="display: flex; justify-content: space-between; align-items: flex-end; padding: 0 40px;">
                            <div style="text-align: center;">
                                <div style="height: 50px;"></div>
                                <div style="border-top: 1px solid #334155; width: 180px; padding-top: 4px; font-size: 0.82rem; font-weight: 700;">Partner (Koushik Deka)</div>
                            </div>
                            <div style="text-align: center;">
                                <div style="height: 50px;"></div>
                                <div style="border-top: 1px solid #334155; width: 180px; padding-top: 4px; font-size: 0.82rem; font-weight: 700;">Partner (Mumshad Ali)</div>
                            </div>
                            <div style="text-align: center;">
                                <div style="height: 50px;"></div>
                                <div style="border-top: 1px solid #334155; width: 180px; padding-top: 4px; font-size: 0.82rem; font-weight: 700;">Authorized Signatory / Accountant</div>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            container.innerHTML = html;
        } catch (err) {
            container.innerHTML = `<div class="card-table" style="padding: 30px; text-align: center; color: #ef4444;"><i class="fa-solid fa-triangle-exclamation"></i> Error loading report: ${err.message}</div>`;
        }
    },

    applyPartnerReportFilters() {
        const fySelect = document.getElementById('rep-fy-select');
        const fyVal = fySelect ? fySelect.value : '';
        const startDate = document.getElementById('rep-start-date') ? document.getElementById('rep-start-date').value : '';
        const endDate = document.getElementById('rep-end-date') ? document.getElementById('rep-end-date').value : '';

        const filters = {
            financial_year_id: fyVal,
            start_date: startDate,
            end_date: endDate,
            all_years: fyVal === 'all'
        };

        this.loadAccountingPartnerReport(filters);
    },

    printPartnerReport() {
        window.print();
    },

    exportPartnerReportCsv() {
        const data = this._accountingPartnerReportData;
        if (!data) {
            this.showToast('No report data available to export.', 'warning');
            return;
        }

        const monthly = data.partner_monthly_transfers || [];
        const cats = data.category_expenses || [];

        let csv = "FINANCIAL YEAR PARTNER TRANSFER & EXPENSE ANALYTICS REPORT\r\n";
        csv += `Financial Year Scope,${data.financial_year_scope ? data.financial_year_scope.name : 'All'}\r\n`;
        csv += `Exported Date,${new Date().toLocaleDateString('en-IN')}\r\n\r\n`;

        // Section 1: Monthly Partner Transfers
        csv += "--- MONTHLY PARTNER PROFIT TRANSFERS ---\r\n";
        csv += "Month,Transfer Count,Koushik Share (48%),Mumshad Share (32%),Company Reserve (20%),Total Split Amount (100%)\r\n";
        monthly.forEach(m => {
            csv += `"${m.month_label}",${m.split_count},${m.koushik_share},${m.mumshad_share},${m.company_retained},${m.total_split}\r\n`;
        });
        csv += `\r\nTotal In Period,,${data.kpis.koushik_total},${data.kpis.mumshad_total},${data.kpis.company_retained_total},${data.kpis.total_split}\r\n\r\n`;

        // Section 2: Expense Categories Ranked
        csv += "--- EXPENSE HEADS & CATEGORIES (HIGHEST EXPENDITURE FIRST) ---\r\n";
        csv += "Rank,Category Name,Classification,Entries Count,Total Spent (INR),Percentage of Total Expenses,Average per Entry\r\n";
        cats.forEach(c => {
            csv += `${c.rank},"${c.category_name.replace(/"/g, '""')}","${c.head_type}",${c.expense_count},${c.total_spent},${c.percentage}%,${c.avg_per_entry}\r\n`;
        });
        csv += `\r\nTotal Expenses,,,,,${data.kpis.total_expense}\r\n`;

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", `accounting_partner_report_${Date.now()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        this.showToast('Report CSV exported successfully!', 'success');
    },

    openQuotationModal() {
        this.navigateTo('create_quotation');
    },

    async loadSettingsView() {
        const res = await fetch('api/api.php?action=get_business_settings');
        const b = (await res.json()).data || {};

        const html = `
            <div class="card-table" style="padding: 24px; max-width: 900px; margin: auto;">
                <div style="border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 24px;">
                    <h3 style="margin: 0; color: #0f172a;">⚙️ Printable Tax Invoice Customization & Settings</h3>
                    <p style="color: #64748b; font-size: 0.85rem; margin-top: 4px;">Upload Business Logo, Authorized Signature Image, Bank Details & Terms & Conditions</p>
                </div>

                <form id="settings-form" enctype="multipart/form-data" onsubmit="event.preventDefault(); App.submitSettings();">
                    <!-- Company Branding Section -->
                    <h4 style="color: #2563eb; margin-bottom: 14px;">1. Company & Branding Details</h4>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px;">
                        <div>
                            <label class="form-label">Business / Company Name *</label>
                            <input type="text" id="set-name" class="form-control" value="${b.business_name || ''}" required>
                        </div>
                        <div>
                            <label class="form-label">Legal Name</label>
                            <input type="text" id="set-legal-name" class="form-control" value="${b.legal_name || ''}">
                        </div>
                        
                        <!-- Logo Upload Field -->
                        <div>
                            <label class="form-label">Upload Company Logo Image</label>
                            <input type="file" id="set-logo-file" class="form-control" accept="image/*">
                            ${b.business_logo ? `<div style="margin-top: 6px;"><small>Current Logo:</small><br><img src="${b.business_logo}" style="max-height: 45px; border: 1px solid #e2e8f0; padding: 4px; border-radius: 4px;"></div>` : ''}
                        </div>

                        <!-- Signature Upload Field -->
                        <div>
                            <label class="form-label">Upload Authorized Signature Image</label>
                            <input type="file" id="set-sig-file" class="form-control" accept="image/*">
                            ${b.signature_image ? `<div style="margin-top: 6px;"><small>Current Signature:</small><br><img src="${b.signature_image}" style="max-height: 45px; border: 1px solid #e2e8f0; padding: 4px; border-radius: 4px;"></div>` : ''}
                        </div>

                        <div style="grid-column: span 2;">
                            <label class="form-label">Business Address</label>
                            <textarea id="set-address" class="form-control" rows="2">${b.address || ''}</textarea>
                        </div>
                        <div>
                            <label class="form-label">Phone Number</label>
                            <input type="text" id="set-phone" class="form-control" value="${b.phone || ''}">
                        </div>
                        <div>
                            <label class="form-label">Email Address</label>
                            <input type="email" id="set-email" class="form-control" value="${b.email || ''}">
                        </div>
                        <div>
                            <label class="form-label">GSTIN</label>
                            <input type="text" id="set-gstin" class="form-control" value="${b.gstin || ''}">
                        </div>
                        <div>
                            <label class="form-label">PAN Number</label>
                            <input type="text" id="set-pan" class="form-control" value="${b.pan || ''}">
                        </div>
                    </div>

                    <!-- Payment & UPI QR Code Section -->
                    <h4 style="color: #059669; margin-bottom: 14px; margin-top: 24px;">2. Bank Details & Payment UPI QR Code</h4>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px;">
                        <div>
                            <label class="form-label">UPI ID for Payment QR Code (Exact Invoice Amount)</label>
                            <input type="text" id="set-upi" class="form-control" placeholder="e.g. business@upi or 9876543210@paytm" value="${b.upi_id || ''}">
                            <small style="color: #64748b;">Generates live QR code on invoice with exact invoice amount.</small>
                        </div>
                        <div>
                            <label class="form-label">Bank Name</label>
                            <input type="text" id="set-bank" class="form-control" value="${b.bank_name || ''}">
                        </div>
                        <div>
                            <label class="form-label">Account Number</label>
                            <input type="text" id="set-account" class="form-control" value="${b.account_no || ''}">
                        </div>
                        <div>
                            <label class="form-label">IFSC Code</label>
                            <input type="text" id="set-ifsc" class="form-control" value="${b.ifsc_code || ''}">
                        </div>
                    </div>

                    <!-- Invoice Signature & Terms Section -->
                    <h4 style="color: #4f46e5; margin-bottom: 14px; margin-top: 24px;">3. Invoice Signature & GST API Integration</h4>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px;">
                        <div>
                            <label class="form-label">Authorized Signatory Name & Title</label>
                            <input type="text" id="set-signatory" class="form-control" placeholder="e.g. Rajesh Sharma (Director)" value="${b.authorized_person || ''}">
                        </div>
                        <div>
                            <label class="form-label">Invoice Number Prefix</label>
                            <input type="text" id="set-prefix" class="form-control" value="${b.invoice_prefix || 'INV-'}">
                        </div>
                        <div style="grid-column: span 2;">
                            <label class="form-label">Finpay Ultra GST Verification API Key</label>
                            <input type="text" id="set-finpay-key" class="form-control" placeholder="Enter Finpay API Key" value="${b.finpay_api_key || ''}">
                        </div>
                        <div style="grid-column: span 2;">
                            <label class="form-label">Custom Terms & Conditions (Appears on Invoice Footer)</label>
                            <textarea id="set-terms" class="form-control" rows="4" placeholder="1. Goods/Services once billed are non-refundable.&#10;2. Interest @ 18% p.a. charged on overdue invoices.">${b.terms_and_conditions || ''}</textarea>
                        </div>
                    </div>

                    <!-- Account Security & Credentials Section -->
                    <h4 style="color: #dc2626; margin-bottom: 14px; margin-top: 24px;">🔑 4. Account Security (Username & Password)</h4>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px;">
                        <div>
                            <label class="form-label">Username / Login Email Address *</label>
                            <input type="email" id="set-account-email" class="form-control" value="${b.user_email || b.email || ''}" required>
                            <small style="color: #64748b;">This email/username is used to log in to the system.</small>
                        </div>
                        <div>
                            <label class="form-label">New Password (Leave blank to keep unchanged)</label>
                            <input type="password" id="set-new-pass" class="form-control" placeholder="Enter new password (min 4 chars)">
                            <small style="color: #64748b;">Only fill if you want to change your current login password.</small>
                        </div>
                    </div>

                    <div style="text-align: right; border-top: 1px solid #e2e8f0; padding-top: 16px;">
                        <button type="submit" class="btn btn-primary" style="padding: 10px 30px; font-size: 1rem;">💾 Save All Settings & Credentials</button>
                    </div>
                </form>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async submitSettings() {
        const fd = new FormData();
        fd.append('business_name', document.getElementById('set-name').value.trim());
        fd.append('legal_name', document.getElementById('set-legal-name').value.trim());
        fd.append('address', document.getElementById('set-address').value.trim());
        fd.append('phone', document.getElementById('set-phone').value.trim());
        fd.append('email', document.getElementById('set-email').value.trim());
        fd.append('gstin', document.getElementById('set-gstin').value.trim());
        fd.append('pan', document.getElementById('set-pan').value.trim());
        fd.append('upi_id', document.getElementById('set-upi').value.trim());
        fd.append('bank_name', document.getElementById('set-bank').value.trim());
        fd.append('account_no', document.getElementById('set-account').value.trim());
        fd.append('ifsc_code', document.getElementById('set-ifsc').value.trim());
        fd.append('authorized_person', document.getElementById('set-signatory').value.trim());
        fd.append('invoice_prefix', document.getElementById('set-prefix').value.trim());
        fd.append('terms_and_conditions', document.getElementById('set-terms').value.trim());
        const finpayKey = document.getElementById('set-finpay-key');
        if (finpayKey) fd.append('finpay_api_key', finpayKey.value.trim());

        const accEmail = document.getElementById('set-account-email');
        if (accEmail) fd.append('account_email', accEmail.value.trim());
        const newPass = document.getElementById('set-new-pass');
        if (newPass && newPass.value) fd.append('new_password', newPass.value);

        const smtpHost = document.getElementById('set-smtp-host');
        if (smtpHost) fd.append('smtp_host', smtpHost.value.trim());
        const smtpPort = document.getElementById('set-smtp-port');
        if (smtpPort) fd.append('smtp_port', smtpPort.value.trim());
        const smtpEnc = document.getElementById('set-smtp-enc');
        if (smtpEnc) fd.append('smtp_encryption', smtpEnc.value);
        const smtpUser = document.getElementById('set-smtp-user');
        if (smtpUser) fd.append('smtp_username', smtpUser.value.trim());
        const smtpPass = document.getElementById('set-smtp-pass');
        if (smtpPass) fd.append('smtp_password', smtpPass.value);
        const smtpFromEmail = document.getElementById('set-smtp-from-email');
        if (smtpFromEmail) fd.append('smtp_from_email', smtpFromEmail.value.trim());
        const smtpFromName = document.getElementById('set-smtp-from-name');
        if (smtpFromName) fd.append('smtp_from_name', smtpFromName.value.trim());

        const logoInput = document.getElementById('set-logo-file');
        if (logoInput && logoInput.files[0]) {
            fd.append('logo_file', logoInput.files[0]);
        }

        const sigInput = document.getElementById('set-sig-file');
        if (sigInput && sigInput.files[0]) {
            fd.append('signature_file', sigInput.files[0]);
        }

        const res = await fetch('api/api.php?action=update_business_settings', { method: 'POST', body: fd });
        const json = await res.json();
        alert(json.message);
        if (json.success) {
            const bizDisplay = document.getElementById('business-name-display');
            if (bizDisplay) bizDisplay.textContent = document.getElementById('set-name').value.trim();
            if (this.currentView === 'smtp_setup') {
                this.loadSmtpSetupView();
            } else {
                this.loadSettingsView();
            }
        }
    },

    async loadSmtpSetupView() {
        const res = await fetch('api/api.php?action=get_business_settings');
        const b = (await res.json()).data || {};

        const html = `
            <div class="card-table" style="padding: 28px; max-width: 850px; margin: 0 auto;">
                <div style="border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center;">
                    <h3 style="margin: 0; color: #0f172a; font-size: 1.3rem;">📧 SMTP Email Server Setup & Configuration</h3>
                    <span class="badge" style="background: #dbeafe; color: #1e40af; font-size: 0.8rem;">Email Engine</span>
                </div>

                <form id="smtp-setup-form" onsubmit="event.preventDefault(); App.submitSettings();">
                    <div style="background: #f8fafc; border: 1px solid #cbd5e1; padding: 20px; border-radius: 8px; margin-bottom: 24px;">
                        <h4 style="margin-top: 0; color: #1e293b; font-size: 1.05rem;">1. Outgoing Mail Server Details</h4>
                        <div style="display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 16px; margin-bottom: 16px;">
                            <div>
                                <label class="form-label" style="font-weight: 600;">SMTP Server Host *</label>
                                <input type="text" id="set-smtp-host" class="form-control" placeholder="e.g. smtp.gmail.com or smtp.mailtrap.io" value="${b.smtp_host || ''}" required>
                            </div>
                            <div>
                                <label class="form-label" style="font-weight: 600;">Port *</label>
                                <input type="number" id="set-smtp-port" class="form-control" placeholder="587" value="${b.smtp_port || 587}" required>
                            </div>
                            <div>
                                <label class="form-label" style="font-weight: 600;">Encryption</label>
                                <select id="set-smtp-enc" class="form-control">
                                    <option value="tls" ${b.smtp_encryption === 'tls' ? 'selected' : ''}>TLS (Port 587)</option>
                                    <option value="ssl" ${b.smtp_encryption === 'ssl' ? 'selected' : ''}>SSL (Port 465)</option>
                                    <option value="none" ${b.smtp_encryption === 'none' ? 'selected' : ''}>None (Port 25)</option>
                                </select>
                            </div>
                        </div>

                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
                            <div>
                                <label class="form-label" style="font-weight: 600;">SMTP Username / Email *</label>
                                <input type="text" id="set-smtp-user" class="form-control" placeholder="billing@yourdomain.com" value="${b.smtp_username || ''}">
                            </div>
                            <div>
                                <label class="form-label" style="font-weight: 600;">SMTP Password / App Password *</label>
                                <input type="password" id="set-smtp-pass" class="form-control" placeholder="••••••••••••••••" value="${b.smtp_password || ''}">
                            </div>
                        </div>
                    </div>

                    <div style="background: #f8fafc; border: 1px solid #cbd5e1; padding: 20px; border-radius: 8px; margin-bottom: 24px;">
                        <h4 style="margin-top: 0; color: #1e293b; font-size: 1.05rem;">2. Sender Email Profile</h4>
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
                            <div>
                                <label class="form-label" style="font-weight: 600;">From Email Address</label>
                                <input type="email" id="set-smtp-from-email" class="form-control" placeholder="invoices@yourcompany.com" value="${b.smtp_from_email || b.email || ''}">
                            </div>
                            <div>
                                <label class="form-label" style="font-weight: 600;">Sender Display Name</label>
                                <input type="text" id="set-smtp-from-name" class="form-control" placeholder="Billing Team - GST Enterprise" value="${b.smtp_from_name || b.business_name || ''}">
                            </div>
                        </div>
                    </div>

                    <!-- Hidden business setting fields -->
                    <input type="hidden" id="set-name" value="${b.business_name || ''}">
                    <input type="hidden" id="set-legal-name" value="${b.legal_name || ''}">
                    <input type="hidden" id="set-address" value="${b.address || ''}">
                    <input type="hidden" id="set-phone" value="${b.phone || ''}">
                    <input type="hidden" id="set-email" value="${b.email || ''}">
                    <input type="hidden" id="set-gstin" value="${b.gstin || ''}">
                    <input type="hidden" id="set-pan" value="${b.pan || ''}">
                    <input type="hidden" id="set-upi" value="${b.upi_id || ''}">
                    <input type="hidden" id="set-bank" value="${b.bank_name || ''}">
                    <input type="hidden" id="set-account" value="${b.account_no || ''}">
                    <input type="hidden" id="set-ifsc" value="${b.ifsc_code || ''}">
                    <input type="hidden" id="set-signatory" value="${b.authorized_person || ''}">
                    <input type="hidden" id="set-prefix" value="${b.invoice_prefix || 'INV-'}">
                    <input type="hidden" id="set-terms" value="${b.terms_and_conditions || ''}">

                    <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #e2e8f0; padding-top: 18px;">
                        <button type="button" class="btn btn-outline" onclick="App.testSmtpConnection()" style="padding: 10px 20px;">⚡ Test SMTP Connection</button>
                        <button type="submit" class="btn btn-primary" style="padding: 10px 30px; font-size: 1rem;">💾 Save SMTP Settings</button>
                    </div>
                </form>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async loadChangeCredentialsView() {
        let user = {};
        try {
            const res = await fetch('api/api.php?action=get_current_user');
            const data = await res.json();
            if (data.success && data.data && data.data.user) {
                user = data.data.user;
            }
        } catch (e) {
            console.error('Error fetching user profile:', e);
        }

        const html = `
            <div class="card-table" style="padding: 28px; max-width: 650px; margin: 30px auto; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); background: #ffffff;">
                <div style="border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 24px; display: flex; align-items: center; gap: 14px;">
                    <div style="width: 48px; height: 48px; border-radius: 10px; background: rgba(239, 68, 68, 0.1); display: flex; align-items: center; justify-content: center;">
                        <i class="fa-solid fa-user-lock" style="font-size: 1.4rem; color: #ef4444;"></i>
                    </div>
                    <div>
                        <h3 style="margin: 0; color: #0f172a; font-size: 1.25rem;">Account Security & Login Credentials</h3>
                        <p style="color: #64748b; font-size: 0.85rem; margin-top: 4px; margin-bottom: 0;">Change login username (email) and password for your account</p>
                    </div>
                </div>

                <form id="change-credentials-form" onsubmit="event.preventDefault(); App.submitChangeCredentials();">
                    <div style="margin-bottom: 18px;">
                        <label class="form-label" style="font-weight: 600; color: #334155;">Full Name / Display Name</label>
                        <div style="position: relative;">
                            <i class="fa-regular fa-user" style="position: absolute; left: 14px; top: 12px; color: #94a3b8;"></i>
                            <input type="text" id="cred-name" class="form-control" style="padding-left: 38px;" value="${user.name || 'Administrator'}" required>
                        </div>
                    </div>

                    <div style="margin-bottom: 18px;">
                        <label class="form-label" style="font-weight: 600; color: #334155;">Login Email Address (Username) *</label>
                        <div style="position: relative;">
                            <i class="fa-regular fa-envelope" style="position: absolute; left: 14px; top: 12px; color: #94a3b8;"></i>
                            <input type="email" id="cred-email" class="form-control" style="padding-left: 38px;" value="${user.email || ''}" placeholder="admin@example.com" required>
                        </div>
                        <small style="color: #64748b; font-size: 0.8rem; margin-top: 4px; display: block;">This email address is required to sign in to the billing software.</small>
                    </div>

                    <div style="border-top: 1px dashed #e2e8f0; margin: 24px 0 20px 0; padding-top: 18px;">
                        <span style="display: inline-block; font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #ef4444; background: #fee2e2; padding: 3px 10px; border-radius: 4px; margin-bottom: 16px;">
                            <i class="fa-solid fa-key" style="margin-right: 4px;"></i> Change Password
                        </span>

                        <div style="margin-bottom: 18px;">
                            <label class="form-label" style="font-weight: 600; color: #334155;">New Password</label>
                            <div style="position: relative;">
                                <i class="fa-solid fa-lock" style="position: absolute; left: 14px; top: 12px; color: #94a3b8;"></i>
                                <input type="password" id="cred-new-pass" class="form-control" style="padding-left: 38px; padding-right: 40px;" placeholder="Leave blank to keep unchanged">
                                <button type="button" onclick="App.togglePasswordVisibility('cred-new-pass', this)" style="position: absolute; right: 10px; top: 8px; background: none; border: none; color: #94a3b8; cursor: pointer; padding: 4px;">
                                    <i class="fa-regular fa-eye"></i>
                                </button>
                            </div>
                            <small style="color: #64748b; font-size: 0.8rem; margin-top: 4px; display: block;">Leave blank if you do not want to change your current password (min. 4 characters).</small>
                        </div>

                        <div style="margin-bottom: 22px;">
                            <label class="form-label" style="font-weight: 600; color: #334155;">Confirm New Password</label>
                            <div style="position: relative;">
                                <i class="fa-solid fa-shield-halved" style="position: absolute; left: 14px; top: 12px; color: #94a3b8;"></i>
                                <input type="password" id="cred-confirm-pass" class="form-control" style="padding-left: 38px; padding-right: 40px;" placeholder="Re-enter new password">
                                <button type="button" onclick="App.togglePasswordVisibility('cred-confirm-pass', this)" style="position: absolute; right: 10px; top: 8px; background: none; border: none; color: #94a3b8; cursor: pointer; padding: 4px;">
                                    <i class="fa-regular fa-eye"></i>
                                </button>
                            </div>
                        </div>
                    </div>

                    <div style="display: flex; justify-content: flex-end; gap: 12px; border-top: 1px solid #e2e8f0; padding-top: 18px;">
                        <button type="submit" id="btn-save-credentials" class="btn btn-primary" style="padding: 10px 28px; font-size: 0.95rem; background: #ef4444; border-color: #ef4444;">
                            <i class="fa-solid fa-floppy-disk" style="margin-right: 6px;"></i> Update Login Credentials
                        </button>
                    </div>
                </form>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    togglePasswordVisibility(inputId, btnEl) {
        const input = document.getElementById(inputId);
        if (!input) return;
        const icon = btnEl.querySelector('i');
        if (input.type === 'password') {
            input.type = 'text';
            if (icon) {
                icon.classList.remove('fa-eye');
                icon.classList.add('fa-eye-slash');
            }
        } else {
            input.type = 'password';
            if (icon) {
                icon.classList.remove('fa-eye-slash');
                icon.classList.add('fa-eye');
            }
        }
    },

    async submitChangeCredentials() {
        const name = document.getElementById('cred-name')?.value.trim();
        const email = document.getElementById('cred-email')?.value.trim();
        const newPass = document.getElementById('cred-new-pass')?.value;
        const confirmPass = document.getElementById('cred-confirm-pass')?.value;
        const btn = document.getElementById('btn-save-credentials');

        if (!email) {
            alert('Please enter a valid login email address.');
            return;
        }

        if (newPass) {
            if (newPass.length < 4) {
                alert('New password must be at least 4 characters long.');
                return;
            }
            if (newPass !== confirmPass) {
                alert('New password and confirm password do not match.');
                return;
            }
        }

        const fd = new FormData();
        fd.append('name', name);
        fd.append('email', email);
        if (newPass) {
            fd.append('new_password', newPass);
        }

        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Updating...';
        }

        try {
            const res = await fetch('api/api.php?action=update_user_credentials', {
                method: 'POST',
                body: fd
            });
            const data = await res.json();
            if (data.success) {
                alert('✅ ' + (data.message || 'Login credentials updated successfully!'));
                const userNameDisplay = document.getElementById('user-name-display');
                if (userNameDisplay && name) userNameDisplay.innerText = name;
                const p1 = document.getElementById('cred-new-pass');
                const p2 = document.getElementById('cred-confirm-pass');
                if (p1) p1.value = '';
                if (p2) p2.value = '';
            } else {
                alert('❌ ' + (data.message || 'Failed to update credentials.'));
            }
        } catch (err) {
            console.error(err);
            alert('Server error while updating credentials.');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-solid fa-floppy-disk" style="margin-right: 6px;"></i> Update Login Credentials';
            }
        }
    },

    async testSmtpConnection() {
        const host = document.getElementById('set-smtp-host')?.value.trim();
        const port = document.getElementById('set-smtp-port')?.value.trim();
        const encryption = document.getElementById('set-smtp-enc')?.value;

        if (!host) {
            alert("Please enter SMTP Host Server first.");
            return;
        }

        const fd = new FormData();
        fd.append('smtp_host', host);
        fd.append('smtp_port', port);
        fd.append('smtp_encryption', encryption);

        const res = await fetch('api/api.php?action=test_smtp_connection', { method: 'POST', body: fd });
        const json = await res.json();
        alert(json.message);
    },

    // -------------------------------------------------------------------
    // GEMINI AI ASSISTANT & CHATBOT ENGINE
    // -------------------------------------------------------------------
    toggleGeminiChat() {
        const box = document.getElementById('gemini-chat-box');
        if (!box) return;
        if (box.style.display === 'none' || !box.style.display) {
            box.style.display = 'flex';
            document.getElementById('gemini-chat-input')?.focus();
        } else {
            box.style.display = 'none';
        }
    },

    askGeminiQuick(promptText) {
        const input = document.getElementById('gemini-chat-input');
        if (input) {
            input.value = promptText;
            this.sendGeminiMessage();
        } else {
            const mainInput = document.getElementById('page-gemini-input');
            if (mainInput) {
                mainInput.value = promptText;
                this.sendPageGeminiMessage();
            }
        }
    },

    formatMarkdownHtml(text) {
        if (!text) return '';
        let html = text;
        // Convert **bold** to <strong>bold</strong>
        html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        // Convert leading * bullet points to •
        html = html.replace(/^\s*\*\s+(.*)$/gm, '• $1');
        // Convert *italic*
        html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
        // Convert line breaks
        html = html.replace(/\n/g, '<br>');
        return html;
    },

    async sendGeminiMessage(customPrompt = null) {
        const input = document.getElementById('gemini-chat-input');
        const prompt = customPrompt || (input ? input.value.trim() : '');
        if (!prompt) return;

        if (input) input.value = '';

        const msgContainer = document.getElementById('gemini-chat-messages');
        if (msgContainer) {
            msgContainer.innerHTML += `
                <div style="align-self: flex-end; background: #10a37f; color: white; padding: 10px 14px; border-radius: 10px; max-width: 85%; word-break: break-word;">
                    ${prompt}
                </div>
                <div id="gemini-loading-bubble" style="align-self: flex-start; background: #e2e8f0; color: #475569; padding: 8px 12px; border-radius: 10px; font-style: italic;">
                    ⌛ ChatGPT is analyzing your ledger data...
                </div>
            `;
            msgContainer.scrollTop = msgContainer.scrollHeight;
        }

        const fd = new FormData();
        fd.append('prompt', prompt);

        const res = await fetch('api/api.php?action=ask_gemini_bot', { method: 'POST', body: fd });
        const json = await res.json();

        const loadingBubble = document.getElementById('gemini-loading-bubble');
        if (loadingBubble) loadingBubble.remove();

        const formattedAnswer = this.formatMarkdownHtml(json.data?.answer || json.message || 'No response received.');
        const providerName = json.data?.provider || 'ChatGPT';

        if (msgContainer) {
            msgContainer.innerHTML += `
                <div style="align-self: flex-start; background: #ffffff; color: #0f172a; border: 1px solid #cbd5e1; padding: 12px 14px; border-radius: 10px; max-width: 90%; word-break: break-word; box-shadow: 0 2px 6px rgba(0,0,0,0.04);">
                    <strong style="color: #10a37f; display: block; margin-bottom: 4px; font-size: 0.8rem;">🤖 ${providerName} Financial CA</strong>
                    ${formattedAnswer}
                </div>
            `;
            msgContainer.scrollTop = msgContainer.scrollHeight;
        }
    },

    async loadGeminiBotView() {
        const res = await fetch('api/api.php?action=get_business_settings');
        const b = (await res.json()).data || {};
        const selectedModel = b.openai_model || 'gpt-5.4-mini';

        const html = `
            <div style="display: grid; grid-template-columns: 1fr 360px; gap: 24px;">
                <!-- Left Main AI Chat Screen -->
                <div class="card-table" style="padding: 24px; display: flex; flex-direction: column; height: 680px;">
                    <div style="border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center;">
                        <div>
                            <h3 style="margin: 0; color: #0f172a; font-size: 1.25rem;">🤖 ChatGPT AI GST & Financial CA Assistant</h3>
                            <p style="margin: 4px 0 0 0; color: #64748b; font-size: 0.85rem;">Real-Time Financial Analytics, Tax Optimizer & Accounting Advisor (Powered by OpenAI)</p>
                        </div>
                        <span class="badge" style="background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; font-size: 0.8rem;">● Live Ledger Connected</span>
                    </div>

                    <div id="page-gemini-messages" style="flex: 1; padding: 16px; background: #f8fafc; border-radius: 10px; border: 1px solid #e2e8f0; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; margin-bottom: 16px;">
                        <div style="background: #ffffff; border: 1px solid #a7f3d0; padding: 16px; border-radius: 10px; color: #065f46; max-width: 85%;">
                            <h4 style="margin: 0 0 6px 0; font-size: 1rem; color: #047857;">👋 Welcome to ChatGPT AI CA Assistant!</h4>
                            <p style="margin: 0; font-size: 0.9rem; line-height: 1.5; color: #064e3b;">
                                I am powered by OpenAI ChatGPT and synchronized in real-time with your business ledger, GSTR-1 / GSTR-3B tax calculations, client receivables, and profit & loss statements.<br>
                                Type a question below in Hindi, English, or Hinglish, or click one of the quick prompts!
                            </p>
                        </div>
                    </div>

                    <!-- Quick Prompts Chips -->
                    <div style="display: flex; gap: 8px; margin-bottom: 12px; overflow-x: auto; padding-bottom: 4px;">
                        <button onclick="App.sendPageGeminiMessage('Give me a complete GST liability breakdown')" class="btn btn-outline" style="font-size: 0.8rem; padding: 6px 12px; border-radius: 16px;">📑 GST Liability Summary</button>
                        <button onclick="App.sendPageGeminiMessage('What is my net Profit and Loss breakdown?')" class="btn btn-outline" style="font-size: 0.8rem; padding: 6px 12px; border-radius: 16px;">📊 Net Profit & Loss</button>
                        <button onclick="App.sendPageGeminiMessage('List my top pending client receivables')" class="btn btn-outline" style="font-size: 0.8rem; padding: 6px 12px; border-radius: 16px;">💰 Top Debtors</button>
                        <button onclick="App.sendPageGeminiMessage('Mera is mahine ka kul munafa kitna hua?')" class="btn btn-outline" style="font-size: 0.8rem; padding: 6px 12px; border-radius: 16px;">🇮🇳 Hinglish Check</button>
                    </div>

                    <form onsubmit="event.preventDefault(); App.sendPageGeminiMessage();" style="display: flex; gap: 12px;">
                        <input type="text" id="page-gemini-input" class="form-control" placeholder="Ask ChatGPT (e.g. 'How much GST do I owe?', 'Kaunse client ka paisa baki hai?')..." style="padding: 12px 16px; font-size: 0.95rem;" required>
                        <button type="submit" class="btn btn-primary" style="background: #10a37f; border-color: #10a37f; padding: 12px 28px; font-size: 1rem; white-space: nowrap;">🤖 Ask ChatGPT</button>
                    </form>
                </div>

                <!-- Right Sidebar Settings & Info -->
                <div style="display: flex; flex-direction: column; gap: 20px;">
                    <div class="card-table" style="padding: 20px;">
                        <h4 style="margin-top: 0; color: #0f172a; font-size: 1rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px;">🔑 OpenAI ChatGPT Configuration</h4>
                        <p style="font-size: 0.82rem; color: #64748b; margin-bottom: 12px; line-height: 1.4;">
                            Configure your <strong>OpenAI ChatGPT API Key</strong> to power the AI Assistant directly via official OpenAI models.
                        </p>
                        <form onsubmit="event.preventDefault(); App.saveGeminiApiKey();">
                            <label class="form-label" style="font-weight: 600; font-size: 0.85rem;">OpenAI API Key (sk-...)</label>
                            <input type="password" id="set-openai-key" class="form-control" placeholder="sk-proj-..." value="${b.openai_api_key || ''}" style="margin-bottom: 12px; font-size: 0.85rem;">

                            <label class="form-label" style="font-weight: 600; font-size: 0.85rem;">ChatGPT Model</label>
                            <select id="set-openai-model" class="form-control" style="margin-bottom: 12px; font-size: 0.85rem;">
                                <option value="gpt-5.4-mini" ${selectedModel === 'gpt-5.4-mini' ? 'selected' : ''}>gpt-5.4-mini (Recommended - High Speed & Accuracy)</option>
                                <option value="gpt-4o-mini" ${selectedModel === 'gpt-4o-mini' ? 'selected' : ''}>gpt-4o-mini</option>
                                <option value="gpt-4o" ${selectedModel === 'gpt-4o' ? 'selected' : ''}>gpt-4o (Flagship Intelligence)</option>
                                <option value="gpt-3.5-turbo" ${selectedModel === 'gpt-3.5-turbo' ? 'selected' : ''}>gpt-3.5-turbo</option>
                            </select>

                            <label class="form-label" style="font-weight: 600; font-size: 0.85rem; color: #64748b;">Gemini API Key (Optional Backup)</label>
                            <input type="password" id="set-gemini-key" class="form-control" placeholder="AIzaSy... (optional)" value="${b.gemini_api_key || ''}" style="margin-bottom: 16px; font-size: 0.85rem;">

                            <div style="display: flex; gap: 8px;">
                                <button type="submit" class="btn btn-primary" style="flex: 1; background: #10a37f; border-color: #10a37f; padding: 8px; font-size: 0.85rem;">💾 Save AI Settings</button>
                                <button type="button" onclick="App.testOpenAiKey()" class="btn btn-outline" style="padding: 8px 12px; font-size: 0.85rem;">🧪 Test Key</button>
                            </div>
                        </form>
                    </div>

                    <div class="card-table" style="padding: 20px; background: #f8fafc;">
                        <h4 style="margin-top: 0; color: #0f172a; font-size: 1rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px;">💡 What ChatGPT Can Do</h4>
                        <ul style="padding-left: 18px; margin: 0; font-size: 0.83rem; color: #334155; line-height: 1.6;">
                            <li><strong>GST Tax Advice</strong>: GSTR-1 & GSTR-3B liability, CMP-08 calculations.</li>
                            <li><strong>Profit & Loss Insights</strong>: Net margins, revenue vs COGS, operational expenses.</li>
                            <li><strong>Debt Collection</strong>: Identify clients with pending dues over 30 days.</li>
                            <li><strong>Multi-lingual</strong>: Chat fluently in Hindi, Hinglish, or English.</li>
                        </ul>
                    </div>
                </div>
            </div>
        `;
        document.getElementById('view-container').innerHTML = html;
    },

    async testOpenAiKey() {
        const key = document.getElementById('set-openai-key')?.value.trim();
        const model = document.getElementById('set-openai-model')?.value || 'gpt-5.4-mini';

        if (!key) {
            alert('Please enter an OpenAI API Key starting with sk-... to test.');
            return;
        }

        const fd = new FormData();
        fd.append('openai_api_key', key);
        fd.append('openai_model', model);

        this.showToast ? this.showToast('Testing OpenAI ChatGPT API Key...', 'info') : null;

        try {
            const res = await fetch('api/api.php?action=test_openai_key', { method: 'POST', body: fd });
            const json = await res.json();
            alert(json.message);
        } catch (e) {
            alert('Connection test failed: ' + e.message);
        }
    },

    async sendPageGeminiMessage(customPrompt = null) {
        const input = document.getElementById('page-gemini-input');
        const prompt = customPrompt || (input ? input.value.trim() : '');
        if (!prompt) return;

        if (input) input.value = '';

        const msgContainer = document.getElementById('page-gemini-messages');
        if (msgContainer) {
            msgContainer.innerHTML += `
                <div style="align-self: flex-end; background: #10a37f; color: white; padding: 12px 18px; border-radius: 12px; max-width: 80%; word-break: break-word; font-size: 0.95rem;">
                    ${prompt}
                </div>
                <div id="page-gemini-loading" style="align-self: flex-start; background: #e2e8f0; color: #475569; padding: 10px 16px; border-radius: 12px; font-style: italic; font-size: 0.9rem;">
                    ⌛ ChatGPT is generating response...
                </div>
            `;
            msgContainer.scrollTop = msgContainer.scrollHeight;
        }

        const fd = new FormData();
        fd.append('prompt', prompt);

        const res = await fetch('api/api.php?action=ask_gemini_bot', { method: 'POST', body: fd });
        const json = await res.json();

        const loading = document.getElementById('page-gemini-loading');
        if (loading) loading.remove();

        const formattedAnswer = this.formatMarkdownHtml(json.data?.answer || json.message || 'No response received.');
        const providerName = json.data?.provider || 'ChatGPT';

        if (msgContainer) {
            msgContainer.innerHTML += `
                <div style="align-self: flex-start; background: #ffffff; color: #0f172a; border: 1px solid #cbd5e1; padding: 16px 20px; border-radius: 12px; max-width: 85%; word-break: break-word; box-shadow: 0 4px 12px rgba(0,0,0,0.05); font-size: 0.95rem; line-height: 1.6;">
                    <strong style="color: #10a37f; display: block; margin-bottom: 6px; font-size: 0.9rem;">🤖 ${providerName} Financial CA</strong>
                    ${formattedAnswer}
                </div>
            `;
            msgContainer.scrollTop = msgContainer.scrollHeight;
        }
    },

    async saveGeminiApiKey() {
        const openaiKey = document.getElementById('set-openai-key')?.value.trim();
        const openaiModel = document.getElementById('set-openai-model')?.value || 'gpt-5.4-mini';
        const geminiKey = document.getElementById('set-gemini-key')?.value.trim();
        const fd = new FormData();
        
        // Fetch current settings to avoid overwriting business info
        const bRes = await fetch('api/api.php?action=get_business_settings');
        const b = (await bRes.json()).data || {};

        fd.append('business_name', b.business_name || '');
        fd.append('legal_name', b.legal_name || '');
        fd.append('address', b.address || '');
        fd.append('phone', b.phone || '');
        fd.append('email', b.email || '');
        fd.append('gstin', b.gstin || '');
        fd.append('pan', b.pan || '');
        fd.append('upi_id', b.upi_id || '');
        fd.append('bank_name', b.bank_name || '');
        fd.append('account_no', b.account_no || '');
        fd.append('ifsc_code', b.ifsc_code || '');
        fd.append('authorized_person', b.authorized_person || '');
        fd.append('invoice_prefix', b.invoice_prefix || 'INV-');
        fd.append('terms_and_conditions', b.terms_and_conditions || '');
        fd.append('smtp_host', b.smtp_host || '');
        fd.append('smtp_port', b.smtp_port || 587);
        fd.append('smtp_encryption', b.smtp_encryption || 'tls');
        fd.append('smtp_username', b.smtp_username || '');
        fd.append('smtp_password', b.smtp_password || '');
        fd.append('smtp_from_email', b.smtp_from_email || '');
        fd.append('smtp_from_name', b.smtp_from_name || '');
        fd.append('openai_api_key', openaiKey || '');
        fd.append('openai_model', openaiModel || 'gpt-5.4-mini');
        fd.append('gemini_api_key', geminiKey || '');

        const res = await fetch('api/api.php?action=update_business_settings', { method: 'POST', body: fd });
        const json = await res.json();
        alert(json.message);
    },

    async loadGstAdvanceReportView() {
        const html = `
            <div class="card-table" style="padding: 24px; max-width: 1100px; margin: auto;">
                <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 24px;">
                    <div>
                        <h3 style="margin: 0; color: #0f172a; font-size: 1.4rem;">🔍 Advance GST Audit & Verification Report</h3>
                        <p style="color: #64748b; font-size: 0.85rem; margin-top: 4px; margin-bottom: 0;">Comprehensive GSTIN Audit — Deep Legal, Compliance & Return Filing History Report</p>
                    </div>
                    <button type="button" class="btn btn-outline" onclick="window.print()" style="font-weight: 600;">🖨️ Print Report</button>
                </div>

                <!-- GST Search Form -->
                <form id="advance-gst-form" onsubmit="event.preventDefault(); App.fetchGstAdvanceReport();" style="background: #f8fafc; padding: 20px; border-radius: 10px; border: 1px solid #cbd5e1; margin-bottom: 24px;">
                    <label class="form-label" style="font-weight: 700; color: #1e3a8a; font-size: 0.95rem;">Enter 15-Digit GSTIN to Search & Audit *</label>
                    <div style="display: flex; gap: 12px; margin-top: 6px;">
                        <input type="text" id="adv-gstin-input" class="form-control" placeholder="e.g. 18AAAAA0000A1Z5" maxlength="15" style="text-transform: uppercase; font-weight: 700; font-size: 1.1rem; letter-spacing: 1.5px;" required>
                        <button type="submit" id="btn-adv-gst-search" class="btn btn-primary" style="padding: 10px 28px; font-weight: 700; white-space: nowrap; font-size: 1rem;">
                            🔍 Fetch Advance GST Report
                        </button>
                    </div>
                </form>

                <!-- Result Container -->
                <div id="adv-gst-report-container" style="display: none;">
                    <!-- Rendered dynamically -->
                </div>
            </div>
        `;

        document.getElementById('view-container').innerHTML = html;
    },

    async fetchGstAdvanceReport() {
        const input = document.getElementById('adv-gstin-input');
        const gstin = input ? input.value.trim().toUpperCase() : '';
        if (!gstin || gstin.length !== 15) {
            this.showToast('Please enter a valid 15-digit GSTIN.', 'error');
            return;
        }

        const btn = document.getElementById('btn-adv-gst-search');
        const container = document.getElementById('adv-gst-report-container');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '⏳ Fetching Advance Audit Report...';
        }
        if (container) {
            container.style.display = 'block';
            container.innerHTML = '<div style="padding: 40px; text-align: center; color: #2563eb; font-weight: 600;">⌛ Connecting to Government GST Database & Compiling Advance Report...</div>';
        }

        try {
            const fd = new FormData();
            fd.append('gstin', gstin);
            const res = await fetch('api/api.php?action=get_gst_advance_report', { method: 'POST', body: fd });
            const json = await res.json();

            if (json.success) {
                this.renderAdvanceGstReport(json.data || {}, gstin);
            } else {
                if (container) {
                    container.innerHTML = `<div style="padding: 24px; background: #fef2f2; border: 1px solid #fca5a5; color: #991b1b; border-radius: 8px; font-weight: 600;">❌ Verification Error: ${json.message || 'Failed to fetch GST Advance report.'}</div>`;
                }
                this.showToast(json.message || 'Error fetching report.', 'error');
            }
        } catch (err) {
            if (container) {
                container.innerHTML = `<div style="padding: 24px; background: #fef2f2; border: 1px solid #fca5a5; color: #991b1b; border-radius: 8px; font-weight: 600;">❌ Connection Error: ${err.message}</div>`;
            }
            this.showToast('Connection error: ' + err.message, 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '🔍 Fetch Advance GST Report';
            }
        }
    },

    renderAdvanceGstReport(rawData, searchedGstin) {
        let d = rawData.data || rawData.result || rawData.details || rawData.response || rawData;
        if (d && d.data && typeof d.data === 'object') d = d.data;

        const gstin = d.gstin || d.GstNumber || searchedGstin;
        const pan = d.pan || d.pan_number || (gstin.length === 15 ? gstin.substring(2, 12) : 'N/A');
        const legalName = d.lgnm || d.legal_name || d.legalName || d.name || 'N/A';
        const tradeName = d.tradeNam || d.trade_name || d.tradeName || d.business_name || legalName;
        const status = (d.sts || d.status || d.gst_status || 'Active').toString().toUpperCase();
        const regDate = d.rgdt || d.registration_date || d.reg_date || 'N/A';
        const taxpayerType = d.dty || d.taxpayer_type || d.gst_type || 'Regular';
        const constitution = d.ctb || d.constitution_of_business || d.constitution || 'N/A';
        const stateJur = d.stj || d.state_jurisdiction || d.stjCd || 'N/A';
        const centerJur = d.ctj || d.center_jurisdiction || d.ctjCd || 'N/A';

        const isCancelled = status.includes('CANCEL') || status.includes('INACTIVE');
        const statusBadge = isCancelled 
            ? `<span style="background: #fef2f2; color: #dc2626; border: 1px solid #fca5a5; padding: 4px 12px; border-radius: 20px; font-size: 0.85rem; font-weight: 700;">🔴 CANCELLED / INACTIVE</span>`
            : `<span style="background: #ecfdf5; color: #059669; border: 1px solid #6ee7b7; padding: 4px 12px; border-radius: 20px; font-size: 0.85rem; font-weight: 700;">🟢 ACTIVE TAXPAYER</span>`;

        // Principal Address
        const addrData = this.extractGstAddress(d);
        const principalAddress = addrData.address || 'N/A';

        // Additional Addresses
        let additionalAddrList = [];
        if (Array.isArray(d.adadr)) {
            additionalAddrList = d.adadr.map(a => this.extractGstAddress({ pradr: a }).address).filter(Boolean);
        } else if (Array.isArray(d.additional_places_of_business)) {
            additionalAddrList = d.additional_places_of_business.map(a => typeof a === 'string' ? a : this.extractGstAddress(a).address).filter(Boolean);
        }

        // Nature of Business
        let nbaList = [];
        if (Array.isArray(d.nba)) {
            nbaList = d.nba;
        } else if (typeof d.nba === 'string') {
            nbaList = d.nba.split(',').map(s => s.trim());
        } else if (Array.isArray(d.nature_of_business)) {
            nbaList = d.nature_of_business;
        }
        if (nbaList.length === 0) nbaList = ['Retail / Wholesale Trade & Services'];

        // Return Filing History
        const efiledList = d.efiledlist || d.filing_status || d.returns || d.filingHistory || d.filingDetails || [];

        const html = `
            <div style="background: #ffffff; border: 2px solid #2563eb; border-radius: 12px; padding: 24px; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
                
                <!-- Report Header & Status Badge -->
                <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px; margin-bottom: 20px;">
                    <div>
                        <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 6px;">
                            <h2 style="margin: 0; color: #1e3a8a; font-size: 1.5rem;">${legalName}</h2>
                            ${statusBadge}
                        </div>
                        <p style="margin: 0; color: #475569; font-size: 0.95rem;"><strong>Trade Name:</strong> ${tradeName}</p>
                    </div>
                    <div style="text-align: right;">
                        <div style="font-size: 1.2rem; font-weight: 800; color: #2563eb; font-family: monospace; letter-spacing: 1px;">${gstin}</div>
                        <span style="font-size: 0.8rem; color: #64748b;">PAN: ${pan}</span>
                    </div>
                </div>

                <!-- 1. Key Business Information Cards Grid -->
                <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 24px;">
                    <div style="background: #f8fafc; padding: 14px; border-radius: 8px; border: 1px solid #e2e8f0;">
                        <small style="color: #64748b; font-size: 0.75rem; text-transform: uppercase; font-weight: 700;">Registration Date</small>
                        <div style="font-weight: 700; color: #0f172a; margin-top: 4px; font-size: 0.95rem;">📅 ${regDate}</div>
                    </div>
                    <div style="background: #f8fafc; padding: 14px; border-radius: 8px; border: 1px solid #e2e8f0;">
                        <small style="color: #64748b; font-size: 0.75rem; text-transform: uppercase; font-weight: 700;">Taxpayer Type</small>
                        <div style="font-weight: 700; color: #2563eb; margin-top: 4px; font-size: 0.95rem;">🏷️ ${taxpayerType}</div>
                    </div>
                    <div style="background: #f8fafc; padding: 14px; border-radius: 8px; border: 1px solid #e2e8f0;">
                        <small style="color: #64748b; font-size: 0.75rem; text-transform: uppercase; font-weight: 700;">Constitution of Business</small>
                        <div style="font-weight: 700; color: #0f172a; margin-top: 4px; font-size: 0.95rem;">🏢 ${constitution}</div>
                    </div>
                    <div style="background: #f8fafc; padding: 14px; border-radius: 8px; border: 1px solid #e2e8f0;">
                        <small style="color: #64748b; font-size: 0.75rem; text-transform: uppercase; font-weight: 700;">Jurisdiction</small>
                        <div style="font-weight: 600; color: #334155; margin-top: 4px; font-size: 0.8rem; line-height: 1.3;">
                            State: ${stateJur}<br>Center: ${centerJur}
                        </div>
                    </div>
                </div>

                <!-- 2. Address & Business Activities -->
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 24px;">
                    <!-- Principal Business Address -->
                    <div style="background: #eff6ff; padding: 18px; border-radius: 10px; border: 1px solid #bfdbfe;">
                        <h4 style="margin: 0 0 10px 0; color: #1e40af; font-size: 1rem; display: flex; align-items: center; gap: 8px;">
                            📍 Principal Place of Business Address
                        </h4>
                        <p style="margin: 0; color: #1e293b; font-weight: 500; font-size: 0.92rem; line-height: 1.5;">${principalAddress}</p>
                    </div>

                    <!-- Business / Nature of Activities -->
                    <div style="background: #f0fdf4; padding: 18px; border-radius: 10px; border: 1px solid #bbf7d0;">
                        <h4 style="margin: 0 0 10px 0; color: #166534; font-size: 1rem; display: flex; align-items: center; gap: 8px;">
                            ⚙️ Business & Nature of Activities
                        </h4>
                        <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                            ${nbaList.map(act => `<span style="background: #ffffff; color: #15803d; border: 1px solid #86efac; padding: 4px 10px; border-radius: 14px; font-size: 0.8rem; font-weight: 600;">• ${act}</span>`).join('')}
                        </div>
                    </div>
                </div>

                ${additionalAddrList.length > 0 ? `
                    <div style="background: #faf5ff; padding: 16px; border-radius: 10px; border: 1px solid #e9d5ff; margin-bottom: 24px;">
                        <h4 style="margin: 0 0 10px 0; color: #6b21a8; font-size: 0.95rem;">🏬 Additional Places of Business (${additionalAddrList.length})</h4>
                        <ul style="margin: 0; padding-left: 20px; color: #374151; font-size: 0.88rem;">
                            ${additionalAddrList.map(a => `<li style="margin-bottom: 4px;">${a}</li>`).join('')}
                        </ul>
                    </div>
                ` : ''}

                <!-- 3. Return Filing History & Compliance Details Table -->
                <div style="margin-bottom: 16px;">
                    <h4 style="margin: 0 0 14px 0; color: #0f172a; font-size: 1.1rem; display: flex; align-items: center; gap: 8px;">
                        📋 GST Return Filing History & Compliance Record
                    </h4>
                    ${Array.isArray(efiledList) && efiledList.length > 0 ? `
                        <table class="custom-table" style="font-size: 0.88rem;">
                            <thead>
                                <tr>
                                    <th>Return Type</th>
                                    <th>Tax Period</th>
                                    <th>Filing Date</th>
                                    <th>ARN Number</th>
                                    <th style="text-align: center;">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${efiledList.map(ret => `
                                    <tr>
                                        <td><strong style="color: #2563eb;">${ret.rtntype || ret.return_type || ret.form || 'GSTR'}</strong></td>
                                        <td>${ret.taxp || ret.tax_period || ret.period || 'N/A'}</td>
                                        <td>${ret.dof || ret.date_of_filing || ret.filing_date || 'N/A'}</td>
                                        <td style="font-family: monospace; font-size: 0.82rem;">${ret.arn || ret.arn_no || 'N/A'}</td>
                                        <td style="text-align: center;">
                                            <span style="background: #ecfdf5; color: #059669; border: 1px solid #6ee7b7; padding: 2px 8px; border-radius: 12px; font-size: 0.75rem; font-weight: 700;">
                                                ${(ret.status || 'FILED').toUpperCase()}
                                            </span>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    ` : `
                        <div style="padding: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; text-align: center; color: #64748b; font-size: 0.9rem;">
                            No return filing history records available or taxpayer is freshly registered.
                        </div>
                    `}
                </div>

                <!-- Footer Summary Note -->
                <div style="text-align: right; border-top: 1px solid #e2e8f0; padding-top: 14px; font-size: 0.75rem; color: #94a3b8;">
                    Report generated live via GST Portal & Finpay Advance Verification API on ${new Date().toLocaleString()}
                </div>
            </div>
        `;

        const container = document.getElementById('adv-gst-report-container');
        if (container) {
            container.innerHTML = html;
        }
    },

    // -------------------------------------------------------------------
    // CLIENT COMMUNICATION HUB (SMS & EMAIL AUTOMATION)
    // -------------------------------------------------------------------

    commState: {
        channel: 'Both', // 'SMS', 'Email', 'Both'
        step: 1, // 1: Recipient & Channel, 2: Template & Message
        activeTab: 'compose', // 'compose', 'logs', 'templates', 'settings'
        recipientType: 'client', // 'client' or 'custom'
        selectedClient: null,
        customRecipient: { name: '', mobile: '', email: '' },
        templates: [],
        settings: null,
        selectedTemplateId: null,
        customers: [],
        lastDeliveryResult: null
    },

    async loadCommunicationView(tab = 'compose') {
        this.commState.activeTab = tab;
        this.commState.step = 1;
        this.commState.lastDeliveryResult = null;

        const content = document.getElementById('view-container');
        content.innerHTML = '<div style="padding: 40px; text-align: center;"><i class="fa-solid fa-spinner fa-spin"></i> Loading Communication Hub...</div>';

        try {
            // Load settings, templates, customers in parallel
            const [setRes, tplRes, custRes] = await Promise.all([
                fetch('api/api.php?action=get_communication_settings').then(r => r.json()),
                fetch('api/api.php?action=get_communication_templates').then(r => r.json()),
                fetch('api/api.php?action=get_customers').then(r => r.json())
            ]);

            if (setRes.success) this.commState.settings = setRes.data;
            if (tplRes.success) this.commState.templates = tplRes.data;
            if (custRes.success) this.commState.customers = custRes.data;
            if (!this.availableCustomers || this.availableCustomers.length === 0) {
                this.availableCustomers = this.commState.customers;
            }

            // Auto-select first client if available
            if (this.commState.customers && this.commState.customers.length > 0 && !this.commState.selectedClient) {
                this.commState.selectedClient = this.commState.customers[0];
            }

            this.renderCommunicationShell();
        } catch (err) {
            console.error('Error loading communication hub:', err);
            content.innerHTML = `<div class="card-table" style="padding: 24px; color: #ef4444;">Failed to load Communication Hub: ${err.message}</div>`;
        }
    },

    loadCommunicationLogsView() {
        this.loadCommunicationView('logs');
    },

    loadCommunicationTemplatesView() {
        this.loadCommunicationView('templates');
    },

    renderCommunicationShell() {
        const s = this.commState.settings || {};
        const headerId = s.sms_header || 'GSTENT';
        const entityId = s.sms_dlt_entity_id || '1101524380000028741';

        const html = `
            <div style="max-width: 1200px; margin: 0 auto;">
                <!-- Header Banner with Badges -->
                <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: white; padding: 24px 28px; border-radius: 16px; margin-bottom: 20px; box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.2); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px;">
                    <div>
                        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 6px;">
                            <span style="background: linear-gradient(135deg, #2563eb, #3b82f6); color: white; width: 34px; height: 34px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; font-size: 1rem;">
                                <i class="fa-solid fa-paper-plane"></i>
                            </span>
                            <h2 style="margin: 0; font-size: 1.45rem; font-weight: 800; color: #ffffff;">Client Communication Center</h2>
                        </div>
                        <p style="margin: 0; color: #94a3b8; font-size: 0.88rem;">Automate SMS notifications with DLT Entity ID & Header, plus branded rich HTML Email templates.</p>
                    </div>

                    <!-- Status Badges -->
                    <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                        <div style="background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); padding: 6px 14px; border-radius: 20px; font-size: 0.82rem;">
                            <span style="color: #94a3b8;">DLT Header:</span> <strong style="color: #38bdf8;">${headerId}</strong>
                        </div>
                        <div style="background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.3); padding: 6px 14px; border-radius: 20px; font-size: 0.82rem; color: #34d399;">
                            <i class="fa-solid fa-circle-check"></i> DLT Entity: <strong>${entityId}</strong>
                        </div>
                        <div style="background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); padding: 6px 14px; border-radius: 20px; font-size: 0.82rem;">
                            <span style="color: #94a3b8;">SMS Gateway:</span> <strong style="color: #f59e0b;">${(s.sms_gateway_provider || 'fast2sms').toUpperCase()}</strong>
                        </div>
                    </div>
                </div>

                <!-- Navigation Tabs (Same Page Switcher) -->
                <div style="display: flex; gap: 10px; border-bottom: 2px solid #e2e8f0; margin-bottom: 24px; background: white; padding: 6px 14px 0 14px; border-radius: 12px 12px 0 0;">
                    <button class="btn ${this.commState.activeTab === 'compose' ? 'btn-primary' : 'btn-outline'}" 
                            onclick="App.commSwitchTab('compose')" 
                            style="border-bottom-left-radius: 0; border-bottom-right-radius: 0; padding: 10px 20px; display: flex; align-items: center; gap: 8px;">
                        <i class="fa-solid fa-comment-dots"></i> Compose & Send Message
                    </button>
                    <button class="btn ${this.commState.activeTab === 'logs' ? 'btn-primary' : 'btn-outline'}" 
                            onclick="App.commSwitchTab('logs')" 
                            style="border-bottom-left-radius: 0; border-bottom-right-radius: 0; padding: 10px 20px; display: flex; align-items: center; gap: 8px;">
                        <i class="fa-solid fa-clock-rotate-left"></i> Delivery Logs & History
                    </button>
                    <button class="btn ${this.commState.activeTab === 'templates' ? 'btn-primary' : 'btn-outline'}" 
                            onclick="App.commSwitchTab('templates')" 
                            style="border-bottom-left-radius: 0; border-bottom-right-radius: 0; padding: 10px 20px; display: flex; align-items: center; gap: 8px;">
                        <i class="fa-solid fa-layer-group"></i> DLT Templates & Templates Library
                    </button>
                    <button class="btn ${this.commState.activeTab === 'settings' ? 'btn-primary' : 'btn-outline'}" 
                            onclick="App.commSwitchTab('settings')" 
                            style="border-bottom-left-radius: 0; border-bottom-right-radius: 0; padding: 10px 20px; display: flex; align-items: center; gap: 8px;">
                        <i class="fa-solid fa-sliders"></i> DLT & Gateway Setup
                    </button>
                </div>

                <!-- Tab Content Mount -->
                <div id="comm-tab-content">
                    ${this.renderCommTabContent()}
                </div>
            </div>
        `;

        document.getElementById('view-container').innerHTML = html;
        if (this.commState.activeTab === 'compose' && this.commState.step === 2) {
            this.commInitStep2Form();
        }
    },

    commSwitchTab(tabName) {
        this.commState.activeTab = tabName;
        if (tabName === 'compose') {
            this.commState.step = 1;
            this.commState.lastDeliveryResult = null;
        }
        this.renderCommunicationShell();
    },

    renderCommTabContent() {
        switch (this.commState.activeTab) {
            case 'compose':
                return this.renderCommComposeTab();
            case 'logs':
                return this.renderCommLogsTab();
            case 'templates':
                return this.renderCommTemplatesTab();
            case 'settings':
                return this.renderCommSettingsTab();
            default:
                return '<div>Tab under development</div>';
        }
    },

    // -------------------------------------------------------------------
    // TAB 1: COMPOSE & SEND (SAME-PAGE STEPPER)
    // -------------------------------------------------------------------

    renderCommComposeTab() {
        if (this.commState.lastDeliveryResult) {
            return this.renderCommSuccessReceipt();
        }

        if (this.commState.step === 1) {
            return this.renderCommStep1();
        } else {
            return this.renderCommStep2();
        }
    },

    renderCommStep1() {
        const curChannel = this.commState.channel;
        const curClient = this.commState.selectedClient;
        const clients = this.commState.customers || [];

        return `
            <div class="card-table" style="padding: 32px; background: white; border-radius: 16px; box-shadow: 0 4px 20px rgba(0,0,0,0.05); max-width: 960px; margin: 0 auto;">
                <!-- Stepper Progress Bar -->
                <div style="display: flex; align-items: center; justify-content: center; margin-bottom: 30px; gap: 14px;">
                    <div style="display: flex; align-items: center; gap: 8px; font-weight: 700; color: #2563eb;">
                        <span style="background: #2563eb; color: white; width: 28px; height: 28px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 0.85rem;">1</span>
                        <span>Channel & Recipient</span>
                    </div>
                    <div style="width: 50px; height: 2px; background: #cbd5e1;"></div>
                    <div style="display: flex; align-items: center; gap: 8px; font-weight: 600; color: #94a3b8;">
                        <span style="background: #f1f5f9; color: #94a3b8; border: 1px solid #cbd5e1; width: 28px; height: 28px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 0.85rem;">2</span>
                        <span>DLT Header & Template</span>
                    </div>
                </div>

                <div style="margin-bottom: 28px; text-align: center;">
                    <h3 style="margin: 0 0 6px 0; color: #0f172a; font-size: 1.35rem;">Step 1: Choose Communication Channel & Client</h3>
                    <p style="margin: 0; color: #64748b; font-size: 0.9rem;">Select whether you want to send SMS, Email, or Both channels simultaneously.</p>
                </div>

                <!-- 1. Channel Selector Cards -->
                <div style="margin-bottom: 32px;">
                    <label class="form-label" style="font-weight: 700; font-size: 0.95rem; margin-bottom: 12px; display: block;">
                        Select Communication Channel:
                    </label>
                    <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px;">
                        <!-- SMS Only -->
                        <div onclick="App.commSetChannel('SMS')" 
                             style="cursor: pointer; padding: 20px 18px; border-radius: 12px; border: 2px solid ${curChannel === 'SMS' ? '#2563eb' : '#e2e8f0'}; background: ${curChannel === 'SMS' ? '#eff6ff' : '#ffffff'}; transition: all 0.2s; position: relative;">
                            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;">
                                <span style="font-size: 1.5rem; color: #2563eb;"><i class="fa-solid fa-mobile-screen-button"></i></span>
                                <input type="radio" name="comm-ch" ${curChannel === 'SMS' ? 'checked' : ''} style="accent-color: #2563eb; width: 18px; height: 18px;">
                            </div>
                            <h4 style="margin: 0 0 4px 0; font-size: 1.05rem; color: #1e293b;">SMS Only</h4>
                            <p style="margin: 0; font-size: 0.82rem; color: #64748b;">Direct to client mobile via verified DLT Header & Entity ID.</p>
                        </div>

                        <!-- Email Only -->
                        <div onclick="App.commSetChannel('Email')" 
                             style="cursor: pointer; padding: 20px 18px; border-radius: 12px; border: 2px solid ${curChannel === 'Email' ? '#2563eb' : '#e2e8f0'}; background: ${curChannel === 'Email' ? '#eff6ff' : '#ffffff'}; transition: all 0.2s; position: relative;">
                            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;">
                                <span style="font-size: 1.5rem; color: #0284c7;"><i class="fa-solid fa-envelope"></i></span>
                                <input type="radio" name="comm-ch" ${curChannel === 'Email' ? 'checked' : ''} style="accent-color: #2563eb; width: 18px; height: 18px;">
                            </div>
                            <h4 style="margin: 0 0 4px 0; font-size: 1.05rem; color: #1e293b;">Email Only</h4>
                            <p style="margin: 0; font-size: 0.82rem; color: #64748b;">Full rich HTML email with business branding, header and footer.</p>
                        </div>

                        <!-- Both SMS & Email (Default & Highlighted) -->
                        <div onclick="App.commSetChannel('Both')" 
                             style="cursor: pointer; padding: 20px 18px; border-radius: 12px; border: 2px solid ${curChannel === 'Both' ? '#10b981' : '#e2e8f0'}; background: ${curChannel === 'Both' ? '#ecfdf5' : '#ffffff'}; transition: all 0.2s; position: relative; box-shadow: ${curChannel === 'Both' ? '0 4px 14px rgba(16, 185, 129, 0.15)' : 'none'};">
                            <span style="position: absolute; top: 8px; right: 8px; background: #10b981; color: white; font-size: 0.68rem; font-weight: 800; padding: 2px 8px; border-radius: 10px; text-transform: uppercase;">Recommended</span>
                            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;">
                                <span style="font-size: 1.5rem; color: #10b981;"><i class="fa-solid fa-bolt-lightning"></i></span>
                                <input type="radio" name="comm-ch" ${curChannel === 'Both' ? 'checked' : ''} style="accent-color: #10b981; width: 18px; height: 18px; margin-top: 14px;">
                            </div>
                            <h4 style="margin: 0 0 4px 0; font-size: 1.05rem; color: #065f46;">Both (SMS & Email)</h4>
                            <p style="margin: 0; font-size: 0.82rem; color: #047857;">Omnichannel reach: dispatches instant SMS and detailed email together.</p>
                        </div>
                    </div>
                </div>

                <!-- 2. Recipient Mode Selector -->
                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 22px; margin-bottom: 28px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
                        <label class="form-label" style="font-weight: 700; margin: 0; font-size: 0.95rem;">Select Recipient Client / Contact:</label>
                        <div style="display: flex; gap: 8px; font-size: 0.82rem;">
                            <button type="button" class="btn ${this.commState.recipientType === 'client' ? 'btn-primary' : 'btn-outline'}" style="padding: 4px 12px; font-size: 0.8rem;" onclick="App.commSetRecipientType('client')">
                                <i class="fa-solid fa-users"></i> From Clients Book
                            </button>
                            <button type="button" class="btn ${this.commState.recipientType === 'custom' ? 'btn-primary' : 'btn-outline'}" style="padding: 4px 12px; font-size: 0.8rem;" onclick="App.commSetRecipientType('custom')">
                                <i class="fa-solid fa-pen-to-square"></i> Enter Custom Contact
                            </button>
                        </div>
                    </div>

                    ${this.commState.recipientType === 'client' ? `
                        <div>
                            <select id="comm-client-select" class="form-control" style="padding: 10px 14px; font-size: 0.95rem;" onchange="App.commOnClientSelected(this.value)">
                                <option value="">-- Choose a Client / Party --</option>
                                ${clients.map(c => `
                                    <option value="${c.id}" ${curClient && curClient.id == c.id ? 'selected' : ''}>
                                        ${c.name} ${c.company_name ? `(${c.company_name})` : ''} - Mobile: ${c.mobile || 'None'} | Email: ${c.email || 'None'}
                                    </option>
                                `).join('')}
                            </select>
                        </div>

                        ${curClient ? `
                            <div style="margin-top: 16px; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
                                <div>
                                    <strong style="font-size: 1.05rem; color: #1e293b;">${curClient.name}</strong>
                                    ${curClient.company_name ? `<span style="color: #64748b; font-size: 0.85rem;"> &bull; ${curClient.company_name}</span>` : ''}
                                    <div style="display: flex; gap: 14px; margin-top: 4px; font-size: 0.85rem; color: #475569;">
                                        <span><i class="fa-solid fa-mobile-screen" style="color: #2563eb;"></i> <strong>${curClient.mobile || '<span style=\"color:#ef4444;\">No Mobile</span>'}</strong></span>
                                        <span><i class="fa-solid fa-envelope" style="color: #0284c7;"></i> <strong>${curClient.email || '<span style=\"color:#ef4444;\">No Email</span>'}</strong></span>
                                        <span><i class="fa-solid fa-location-dot" style="color: #10b981;"></i> ${curClient.state || 'Assam'}</span>
                                    </div>
                                </div>
                                <div style="text-align: right;">
                                    <span style="font-size: 0.75rem; color: #64748b; display: block;">Balance</span>
                                    <strong style="font-size: 1rem; color: #0f172a;">₹ ${parseFloat(curClient.opening_balance || 0).toFixed(2)} ${curClient.balance_type || 'Dr'}</strong>
                                </div>
                            </div>
                        ` : ''}
                    ` : `
                        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px;">
                            <div>
                                <label class="form-label" style="font-weight: 600;">Recipient Full Name *</label>
                                <input type="text" id="comm-custom-name" class="form-control" placeholder="e.g. Ramesh Sharma" value="${this.commState.customRecipient.name || ''}" required>
                            </div>
                            <div>
                                <label class="form-label" style="font-weight: 600;">Mobile Number (SMS) *</label>
                                <input type="tel" id="comm-custom-mobile" class="form-control" placeholder="9876543210" value="${this.commState.customRecipient.mobile || ''}" required>
                            </div>
                            <div>
                                <label class="form-label" style="font-weight: 600;">Email Address *</label>
                                <input type="email" id="comm-custom-email" class="form-control" placeholder="client@example.com" value="${this.commState.customRecipient.email || ''}" required>
                            </div>
                        </div>
                    `}
                </div>

                <!-- Next Button -->
                <div style="display: flex; justify-content: flex-end; align-items: center; border-top: 1px solid #e2e8f0; padding-top: 20px;">
                    <button type="button" class="btn btn-primary" onclick="App.commGoToStep2()" style="padding: 12px 32px; font-size: 1rem; font-weight: 700; display: inline-flex; align-items: center; gap: 10px; border-radius: 10px;">
                        <span>Next: Select DLT Template & Message</span>
                        <i class="fa-solid fa-arrow-right"></i>
                    </button>
                </div>
            </div>
        `;
    },

    commSetChannel(ch) {
        this.commState.channel = ch;
        this.renderCommunicationShell();
    },

    commSetRecipientType(type) {
        this.commState.recipientType = type;
        this.renderCommunicationShell();
    },

    commOnClientSelected(clientId) {
        const id = parseInt(clientId, 10);
        this.commState.selectedClient = (this.commState.customers || []).find(c => c.id === id) || null;
        this.renderCommunicationShell();
    },

    commGoToStep1() {
        this.commState.step = 1;
        this.renderCommunicationShell();
    },

    commGoToStep2() {
        // Validate Step 1 selection
        if (this.commState.recipientType === 'client') {
            if (!this.commState.selectedClient) {
                alert('Please select a Client/Party from the dropdown.');
                return;
            }
            if ((this.commState.channel === 'SMS' || this.commState.channel === 'Both') && !this.commState.selectedClient.mobile) {
                if (!confirm('Warning: This client does not have a mobile number saved. Do you still want to proceed? You can enter a mobile number in Step 2.')) {
                    return;
                }
            }
            if ((this.commState.channel === 'Email' || this.commState.channel === 'Both') && !this.commState.selectedClient.email) {
                if (!confirm('Warning: This client does not have an email address saved. Do you still want to proceed? You can enter an email address in Step 2.')) {
                    return;
                }
            }
        } else {
            const name = document.getElementById('comm-custom-name')?.value.trim() || '';
            const mobile = document.getElementById('comm-custom-mobile')?.value.trim() || '';
            const email = document.getElementById('comm-custom-email')?.value.trim() || '';

            if (!name) {
                alert('Please enter Recipient Full Name.');
                return;
            }
            if ((this.commState.channel === 'SMS' || this.commState.channel === 'Both') && !mobile) {
                alert('Please enter Mobile Number for SMS delivery.');
                return;
            }
            if ((this.commState.channel === 'Email' || this.commState.channel === 'Both') && !email) {
                alert('Please enter Email Address for Email delivery.');
                return;
            }

            this.commState.customRecipient = { name, mobile, email };
            this.commState.selectedClient = {
                id: null,
                name: name,
                company_name: '',
                mobile: mobile,
                email: email,
                opening_balance: 0.00,
                balance_type: 'Dr'
            };
        }

        this.commState.step = 2;
        this.renderCommunicationShell();
    },

    // -------------------------------------------------------------------
    // STEP 2: TEMPLATE SELECTOR & MESSAGE COMPOSER
    // -------------------------------------------------------------------

    renderCommStep2() {
        const client = this.commState.selectedClient || {};
        const ch = this.commState.channel;
        const s = this.commState.settings || {};
        const templates = this.commState.templates || [];

        // By default DLT Header & Entity ID
        const defaultHeader = s.sms_header || 'GSTENT';
        const defaultEntityId = s.sms_dlt_entity_id || '1101524380000028741';

        const channelBadge = ch === 'Both' 
            ? '<span class="badge" style="background:#ecfdf5; color:#065f46; border:1px solid #a7f3d0; font-size:0.8rem;"><i class="fa-solid fa-bolt"></i> Both SMS & Email</span>'
            : (ch === 'SMS' 
                ? '<span class="badge" style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; font-size:0.8rem;"><i class="fa-solid fa-mobile-screen"></i> SMS Only</span>'
                : '<span class="badge" style="background:#f0f9ff; color:#0369a1; border:1px solid #bae6fd; font-size:0.8rem;"><i class="fa-solid fa-envelope"></i> Email Only</span>');

        return `
            <div style="background: white; border-radius: 16px; padding: 28px; box-shadow: 0 4px 20px rgba(0,0,0,0.05); margin-bottom: 24px;">
                <!-- Summary bar -->
                <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px; margin-bottom: 24px; flex-wrap: wrap; gap: 12px;">
                    <div>
                        <span style="font-size: 0.8rem; color: #64748b; text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px; display: block;">Recipient</span>
                        <div style="display: flex; align-items: center; gap: 10px; margin-top: 4px;">
                            <strong style="font-size: 1.15rem; color: #0f172a;">${client.name}</strong>
                            ${client.company_name ? `<span style="color: #64748b; font-size: 0.9rem;">(${client.company_name})</span>` : ''}
                            ${channelBadge}
                        </div>
                        <div style="font-size: 0.84rem; color: #475569; margin-top: 4px; display: flex; gap: 16px;">
                            <span><i class="fa-solid fa-mobile-screen" style="color: #2563eb;"></i> Mobile: <strong>${client.mobile || 'Not set'}</strong></span>
                            <span><i class="fa-solid fa-envelope" style="color: #0284c7;"></i> Email: <strong>${client.email || 'Not set'}</strong></span>
                        </div>
                    </div>
                    <button class="btn btn-outline" onclick="App.commGoToStep1()" style="padding: 7px 16px; font-size: 0.85rem; display: flex; align-items: center; gap: 6px;">
                        <i class="fa-solid fa-pen-to-square"></i> Change Recipient / Channel
                    </button>
                </div>

                <!-- Two-Column Composer & Live Preview Grid -->
                <div style="display: grid; grid-template-columns: 1.3fr 1fr; gap: 28px;">
                    <!-- LEFT COLUMN: Form & Template Controls -->
                    <div>
                        <!-- DLT Headers Box (For SMS & Both) - By Default Pre-filled -->
                        ${(ch === 'SMS' || ch === 'Both') ? `
                            <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 18px; margin-bottom: 20px;">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <i class="fa-solid fa-shield-halved" style="color: #10b981; font-size: 1.1rem;"></i>
                                        <strong style="font-size: 0.92rem; color: #1e293b;">DLT Compliance Parameters</strong>
                                    </div>
                                    <span style="background: #ecfdf5; color: #059669; border: 1px solid #6ee7b7; font-size: 0.72rem; font-weight: 700; padding: 2px 8px; border-radius: 12px;">
                                        <i class="fa-solid fa-check"></i> Pre-configured by Default
                                    </span>
                                </div>
                                <div style="display: grid; grid-template-columns: 1fr 1.2fr; gap: 14px;">
                                    <div>
                                        <label class="form-label" style="font-weight: 600; font-size: 0.82rem; margin-bottom: 4px;">SMS Header (Sender ID) *</label>
                                        <input type="text" id="comm-sms-header" class="form-control" value="${defaultHeader}" style="font-weight: 700; letter-spacing: 1px; color: #1e293b;" placeholder="GSTENT" required>
                                    </div>
                                    <div>
                                        <label class="form-label" style="font-weight: 600; font-size: 0.82rem; margin-bottom: 4px;">DLT Principal Entity ID *</label>
                                        <input type="text" id="comm-dlt-entity" class="form-control" value="${defaultEntityId}" style="font-family: monospace; color: #0f172a;" placeholder="1101524380000028741" required>
                                    </div>
                                </div>
                            </div>
                        ` : ''}

                        <!-- Template Selection Box -->
                        <div style="margin-bottom: 18px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <label class="form-label" style="font-weight: 700; font-size: 0.95rem; margin: 0; color: #0f172a;">
                                    <i class="fa-solid fa-layer-group" style="color: #2563eb;"></i> Choose Approved Template:
                                </label>
                                <span id="comm-dlt-tid-badge" style="font-size: 0.75rem; color: #2563eb; font-weight: 700; font-family: monospace;"></span>
                            </div>
                            <select id="comm-template-picker" class="form-control" style="padding: 10px 14px; font-size: 0.92rem; font-weight: 600; border-color: #2563eb; background-color: #f8faff;" onchange="App.commOnTemplateSelect(this.value)">
                                <option value="">-- Click to Choose a Pre-Approved Template --</option>
                                ${templates.map(t => `
                                    <option value="${t.id}" ${this.commState.selectedTemplateId === t.id ? 'selected' : ''}>${t.title} [Header: ${t.dlt_header || 'KKWMRT'}]</option>
                                `).join('')}
                            </select>
                        </div>

                        <!-- Dynamic Variable Field for Fast2SMS DLT Route -->
                        <div id="comm-variable-box" style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 14px 18px; margin-bottom: 20px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                <label class="form-label" style="font-weight: 700; font-size: 0.85rem; color: #166534; margin: 0;">
                                    <i class="fa-solid fa-code"></i> DLT Variables (Fast2SMS variables_values):
                                </label>
                                <span style="font-size: 0.72rem; color: #15803d; font-weight: 600;">E.g. {#alp#} / {#var#}</span>
                            </div>
                            <input type="text" id="comm-var-values" class="form-control" placeholder="e.g. Ramesh|" value="${client.name || 'KKWEBMART'}" style="font-family: monospace; font-size: 0.9rem;" oninput="App.commOnVarValuesInput(this.value)">
                            <small style="color: #15803d; font-size: 0.74rem; display: block; margin-top: 4px;">
                                Value mapped to template variable (ending with pipe <code style="background:#dcfce7; padding:1px 4px; border-radius:3px;">|</code>). Live preview updates below.
                            </small>
                        </div>

                        <!-- SMS Message Box (If SMS or Both) -->
                        ${(ch === 'SMS' || ch === 'Both') ? `
                            <div style="margin-bottom: 22px;">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                    <label class="form-label" style="font-weight: 700; font-size: 0.88rem; margin: 0;">
                                        <i class="fa-solid fa-comment-sms" style="color: #2563eb;"></i> SMS Message Body:
                                    </label>
                                    <span id="comm-sms-char-counter" style="font-size: 0.75rem; color: #64748b; font-weight: 600;">0 / 160 Chars (1 SMS)</span>
                                </div>
                                <textarea id="comm-sms-body" rows="4" class="form-control" style="font-size: 0.9rem; line-height: 1.5; resize: vertical;" placeholder="Type SMS message or pick a template above..." oninput="App.commUpdateSmsLivePreview()"></textarea>

                                <!-- Variable Tags -->
                                <div style="margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap; align-items: center;">
                                    <span style="font-size: 0.75rem; color: #64748b;">Quick Insert:</span>
                                    <button type="button" class="btn btn-outline" style="padding: 2px 8px; font-size: 0.75rem;" onclick="App.commInsertVariable('{client_name}')">+ Client</button>
                                    <button type="button" class="btn btn-outline" style="padding: 2px 8px; font-size: 0.75rem;" onclick="App.commInsertVariable('{amount}')">+ Amount</button>
                                    <button type="button" class="btn btn-outline" style="padding: 2px 8px; font-size: 0.75rem;" onclick="App.commInsertVariable('{invoice_no}')">+ Inv No</button>
                                    <button type="button" class="btn btn-outline" style="padding: 2px 8px; font-size: 0.75rem;" onclick="App.commInsertVariable('{balance}')">+ Balance</button>
                                    <button type="button" class="btn btn-outline" style="padding: 2px 8px; font-size: 0.75rem;" onclick="App.commInsertVariable('{business_name}')">+ Business</button>
                                </div>
                            </div>
                        ` : ''}

                        <!-- Email Subject & Content Box (If Email or Both) -->
                        ${(ch === 'Email' || ch === 'Both') ? `
                            <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 18px; margin-bottom: 22px;">
                                <h4 style="margin: 0 0 14px 0; font-size: 0.95rem; color: #1e293b; display: flex; align-items: center; gap: 8px;">
                                    <i class="fa-solid fa-envelope-open-text" style="color: #0284c7;"></i> Rich Email Parameters
                                </h4>
                                <div style="margin-bottom: 12px;">
                                    <label class="form-label" style="font-weight: 600; font-size: 0.82rem;">Email Subject *</label>
                                    <input type="text" id="comm-email-subject" class="form-control" placeholder="Subject line for email..." oninput="App.commUpdateEmailLivePreview()">
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600; font-size: 0.82rem;">Email Message Content (HTML formatted)</label>
                                    <textarea id="comm-email-body" rows="5" class="form-control" style="font-size: 0.88rem; font-family: monospace;" placeholder="Email message content..." oninput="App.commUpdateEmailLivePreview()"></textarea>
                                </div>
                            </div>
                        ` : ''}

                        <!-- Send Action Button -->
                        <div style="display: flex; gap: 12px; align-items: center; margin-top: 24px;">
                            <button type="button" id="comm-send-btn" class="btn btn-primary" onclick="App.commSendNow()" style="padding: 14px 34px; font-size: 1.05rem; font-weight: 700; border-radius: 10px; display: inline-flex; align-items: center; gap: 10px; flex: 1; justify-content: center; background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);">
                                <i class="fa-solid fa-paper-plane"></i>
                                <span>Send ${ch === 'Both' ? 'SMS & Email' : ch} Now</span>
                            </button>
                        </div>
                    </div>

                    <!-- RIGHT COLUMN: Interactive Smartphone & Email Previews -->
                    <div>
                        <!-- Mobile Mockup (For SMS / Both) -->
                        ${(ch === 'SMS' || ch === 'Both') ? `
                            <div style="margin-bottom: 24px;">
                                <div style="font-weight: 700; font-size: 0.88rem; color: #475569; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
                                    <i class="fa-solid fa-mobile-screen"></i> Real-time Mobile SMS Mockup:
                                </div>
                                <div style="width: 310px; margin: 0 auto; background: #0f172a; border-radius: 36px; padding: 12px; box-shadow: 0 16px 36px rgba(15, 23, 42, 0.25); border: 4px solid #334155;">
                                    <!-- Phone Screen -->
                                    <div style="background: #ffffff; border-radius: 26px; height: 380px; overflow: hidden; display: flex; flex-direction: column;">
                                        <!-- Top Status Bar -->
                                        <div style="background: #f1f5f9; padding: 8px 16px; font-size: 0.7rem; display: flex; justify-content: space-between; color: #475569; align-items: center;">
                                            <span>9:41 AM</span>
                                            <div style="width: 44px; height: 6px; background: #94a3b8; border-radius: 4px;"></div>
                                            <span><i class="fa-solid fa-wifi"></i> <i class="fa-solid fa-battery-full"></i></span>
                                        </div>

                                        <!-- SMS Thread Header -->
                                        <div style="background: #f8fafc; padding: 10px 14px; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; gap: 10px;">
                                            <div style="width: 32px; height: 32px; border-radius: 50%; background: #2563eb; color: white; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; font-weight: 700;">
                                                <span id="mockup-header-initials">KKW</span>
                                            </div>
                                            <div>
                                                <div style="display: flex; align-items: center; gap: 6px;">
                                                    <strong id="mockup-header-title" style="font-size: 0.85rem; color: #0f172a;">${defaultHeader}</strong>
                                                    <i class="fa-solid fa-circle-check" style="color: #10b981; font-size: 0.75rem;"></i>
                                                </div>
                                                <span style="font-size: 0.68rem; color: #64748b;">DLT Verified Sender</span>
                                            </div>
                                        </div>

                                        <!-- Message Bubbles Body -->
                                        <div style="flex: 1; padding: 14px; background: #f8fafc; overflow-y: auto; display: flex; flex-direction: column; justify-content: flex-end;">
                                            <div style="align-self: flex-start; max-width: 90%; background: #ffffff; border: 1px solid #e2e8f0; padding: 10px 14px; border-radius: 14px 14px 14px 2px; box-shadow: 0 2px 6px rgba(0,0,0,0.04); font-size: 0.82rem; color: #1e293b; line-height: 1.45;" id="mockup-sms-bubble">
                                                Select a template or write message to see preview...
                                            </div>
                                            <span style="font-size: 0.65rem; color: #94a3b8; margin-top: 4px; align-self: flex-start;">Just now</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ` : ''}

                        <!-- Email Preview Card (For Email / Both) -->
                        ${(ch === 'Email' || ch === 'Both') ? `
                            <div>
                                <div style="font-weight: 700; font-size: 0.88rem; color: #475569; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
                                    <i class="fa-solid fa-envelope"></i> Email Preview Card:
                                </div>
                                <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.06); font-size: 0.82rem;">
                                    <div style="background: #1e3a8a; color: white; padding: 10px 14px; font-size: 0.78rem;">
                                        <strong>To:</strong> ${client.name} &lt;${client.email || 'client@example.com'}&gt;
                                    </div>
                                    <div style="padding: 10px 14px; background: #f1f5f9; border-bottom: 1px solid #e2e8f0; font-size: 0.82rem;">
                                        <strong>Subject:</strong> <span id="mockup-email-subject">Select template...</span>
                                    </div>
                                    <div style="padding: 14px; max-height: 160px; overflow-y: auto; color: #334155; line-height: 1.45;" id="mockup-email-body">
                                        Email preview will appear here...
                                    </div>
                                </div>
                            </div>
                        ` : ''}
                    </div>
                </div>
            </div>
        `;
    },

    commInitStep2Form() {
        const templates = this.commState.templates || [];
        if (templates.length > 0) {
            const picker = document.getElementById('comm-template-picker');
            if (picker && !picker.value) {
                // If Welcome template exists, prefer it, otherwise first template
                const welcomeTpl = templates.find(t => t.title.includes('Welcome') || t.fast2sms_message_id === '225497');
                const pickId = welcomeTpl ? welcomeTpl.id : templates[0].id;
                picker.value = pickId;
                this.commOnTemplateSelect(pickId);
            }
        }
    },

    commOnTemplateSelect(templateId) {
        if (!templateId) return;
        const tid = parseInt(templateId, 10);
        const t = (this.commState.templates || []).find(item => item.id === tid);
        if (!t) return;

        this.commState.selectedTemplateId = tid;

        const client = this.commState.selectedClient || {};
        if (t.dlt_header) {
            const hdrEl = document.getElementById('comm-sms-header');
            if (hdrEl) hdrEl.value = t.dlt_header;
        }
        if (t.dlt_entity_id) {
            const entEl = document.getElementById('comm-dlt-entity');
            if (entEl) entEl.value = t.dlt_entity_id;
        }

        const tidBadge = document.getElementById('comm-dlt-tid-badge');
        if (tidBadge) {
            const dltPart = t.dlt_template_id ? `DLT ID: ${t.dlt_template_id}` : '';
            const msgPart = t.fast2sms_message_id ? ` | Fast2SMS Msg: ${t.fast2sms_message_id}` : '';
            tidBadge.textContent = dltPart + msgPart;
        }

        const varInput = document.getElementById('comm-var-values');
        if (varInput) {
            varInput.value = client.name || 'Valued Client';
        }

        this.commInterpolateAndRenderTemplate(t);
    },

    commOnVarValuesInput(val) {
        const t = (this.commState.templates || []).find(item => item.id === this.commState.selectedTemplateId);
        if (t) {
            this.commInterpolateAndRenderTemplate(t);
        }
    },

    commInterpolateAndRenderTemplate(t) {
        const client = this.commState.selectedClient || {};
        const biz = this.business || {};
        const varInput = document.getElementById('comm-var-values');
        const customVar = varInput ? varInput.value.replace(/\|/g, '').trim() : (client.name || 'Valued Client');

        const clientName = customVar || client.name || 'Valued Client';
        const companyName = client.company_name || clientName;
        const bizName = biz.business_name || 'KKWEBMART';
        const amount = parseFloat(client.opening_balance || 2500).toFixed(2);
        const invNo = (biz.invoice_prefix || 'INV-') + '2026-001';
        const dateStr = new Date().toLocaleDateString('en-IN');
        const balance = parseFloat(client.opening_balance || 0).toFixed(2);

        let smsText = t.sms_content || '';
        smsText = smsText
            .replace(/{#alp#}/g, clientName)
            .replace(/{client_name}/g, clientName)
            .replace(/{company_name}/g, companyName)
            .replace(/{amount}/g, amount)
            .replace(/{invoice_no}/g, invNo)
            .replace(/{date}/g, dateStr)
            .replace(/{business_name}/g, bizName)
            .replace(/{balance}/g, balance);

        const dltVars = [clientName, invNo, amount, bizName, dateStr, balance];
        let varIdx = 0;
        smsText = smsText.replace(/{#var#}/g, () => {
            const val = dltVars[varIdx % dltVars.length];
            varIdx++;
            return val;
        });

        let emailSub = t.email_subject || ('Notification from ' + bizName);
        emailSub = emailSub
            .replace(/{client_name}/g, clientName)
            .replace(/{company_name}/g, companyName)
            .replace(/{amount}/g, amount)
            .replace(/{invoice_no}/g, invNo)
            .replace(/{date}/g, dateStr)
            .replace(/{business_name}/g, bizName)
            .replace(/{balance}/g, balance);

        let emailBody = t.email_content || '';
        emailBody = emailBody
            .replace(/{client_name}/g, clientName)
            .replace(/{company_name}/g, companyName)
            .replace(/{amount}/g, amount)
            .replace(/{invoice_no}/g, invNo)
            .replace(/{date}/g, dateStr)
            .replace(/{business_name}/g, bizName)
            .replace(/{balance}/g, balance);

        const smsEl = document.getElementById('comm-sms-body');
        if (smsEl) smsEl.value = smsText;

        const subEl = document.getElementById('comm-email-subject');
        if (subEl) subEl.value = emailSub;

        const bodyEl = document.getElementById('comm-email-body');
        if (bodyEl) bodyEl.value = emailBody;

        this.commUpdateSmsLivePreview();
        this.commUpdateEmailLivePreview();
    },

    commUpdateSmsLivePreview() {
        const smsEl = document.getElementById('comm-sms-body');
        const text = smsEl ? smsEl.value : '';

        const counterEl = document.getElementById('comm-sms-char-counter');
        if (counterEl) {
            const len = text.length;
            const parts = Math.max(1, Math.ceil(len / 160));
            counterEl.textContent = `${len} / 160 Chars (${parts} SMS ${parts > 1 ? 'Credits' : 'Credit'})`;
            counterEl.style.color = len > 160 ? '#d97706' : '#64748b';
        }

        const bubble = document.getElementById('mockup-sms-bubble');
        if (bubble) {
            bubble.textContent = text || 'Compose message or choose template...';
        }

        const headerInput = document.getElementById('comm-sms-header');
        if (headerInput) {
            const val = headerInput.value.trim() || 'KKWMRT';
            const titleEl = document.getElementById('mockup-header-title');
            if (titleEl) titleEl.textContent = val;
            const initialsEl = document.getElementById('mockup-header-initials');
            if (initialsEl) initialsEl.textContent = val.substring(0, 3);
        }
    },

    commUpdateEmailLivePreview() {
        const subEl = document.getElementById('comm-email-subject');
        const bodyEl = document.getElementById('comm-email-body');

        const mockSub = document.getElementById('mockup-email-subject');
        if (mockSub && subEl) {
            mockSub.textContent = subEl.value || 'Subject...';
        }

        const mockBody = document.getElementById('mockup-email-body');
        if (mockBody && bodyEl) {
            mockBody.innerHTML = bodyEl.value || 'Email message content will be formatted here...';
        }
    },

    commInsertVariable(varTag) {
        const smsEl = document.getElementById('comm-sms-body');
        if (!smsEl) return;
        const start = smsEl.selectionStart;
        const end = smsEl.selectionEnd;
        const text = smsEl.value;
        smsEl.value = text.substring(0, start) + ' ' + varTag + ' ' + text.substring(end);
        smsEl.focus();
        this.commUpdateSmsLivePreview();
    },

    async commSendNow() {
        const ch = this.commState.channel;
        const client = this.commState.selectedClient || {};
        const s = this.commState.settings || {};

        const header = document.getElementById('comm-sms-header')?.value.trim() || s.sms_header || 'KKWMRT';
        const entityId = document.getElementById('comm-dlt-entity')?.value.trim() || s.sms_dlt_entity_id || '1101524380000028741';
        const smsBody = document.getElementById('comm-sms-body')?.value.trim() || '';
        const emailSubject = document.getElementById('comm-email-subject')?.value.trim() || '';
        const emailBody = document.getElementById('comm-email-body')?.value.trim() || '';

        // Verification
        if ((ch === 'SMS' || ch === 'Both')) {
            if (!client.mobile) {
                const promptMob = prompt('Enter recipient mobile number (10 digits):', '');
                if (!promptMob) return;
                client.mobile = promptMob;
            }
            if (!smsBody) {
                alert('SMS message body cannot be empty.');
                return;
            }
        }

        if ((ch === 'Email' || ch === 'Both')) {
            if (!client.email) {
                const promptMail = prompt('Enter recipient email address:', '');
                if (!promptMail) return;
                client.email = promptMail;
            }
            if (!emailSubject) {
                alert('Email subject cannot be empty.');
                return;
            }
        }

        const sendBtn = document.getElementById('comm-send-btn');
        if (sendBtn) {
            sendBtn.disabled = true;
            sendBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending message via Fast2SMS...';
        }

        try {
            const fd = new FormData();
            fd.append('channel', ch);
            if (client.id) fd.append('customer_id', client.id);
            fd.append('customer_name', client.name || 'Valued Client');
            fd.append('mobile', client.mobile || '');
            fd.append('email', client.email || '');
            fd.append('sms_header', header);
            fd.append('dlt_entity_id', entityId);
            fd.append('sms_body', smsBody);
            fd.append('email_subject', emailSubject);
            fd.append('email_body', emailBody);

            const t = (this.commState.templates || []).find(item => item.id === this.commState.selectedTemplateId);
            if (t) {
                fd.append('template_title', t.title);
                if (t.dlt_template_id) fd.append('dlt_template_id', t.dlt_template_id);
                if (t.fast2sms_message_id) fd.append('fast2sms_message_id', t.fast2sms_message_id);
            }

            const varInput = document.getElementById('comm-var-values');
            let varVal = varInput ? varInput.value.trim() : (client.name || 'Customer');
            if (varVal && !varVal.endsWith('|')) varVal += '|';
            fd.append('variables_values', varVal);

            const res = await fetch('api/api.php?action=send_communication', { method: 'POST', body: fd });
            const json = await res.json();

            if (json.success) {
                this.commState.lastDeliveryResult = {
                    channel: ch,
                    client: client,
                    header: header,
                    entityId: entityId,
                    sms_status: json.data?.sms_status || 'Delivered',
                    email_status: json.data?.email_status || 'Sent',
                    notes: json.data?.notes || json.message,
                    timestamp: new Date().toLocaleTimeString()
                };
                this.renderCommunicationShell();
            } else {
                alert('Send failed: ' + json.message);
                if (sendBtn) {
                    sendBtn.disabled = false;
                    sendBtn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Send ${ch === 'Both' ? 'SMS & Email' : ch} Now`;
                }
            }
        } catch (err) {
            alert('Communication dispatch error: ' + err.message);
            if (sendBtn) {
                sendBtn.disabled = false;
                sendBtn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Send ${ch === 'Both' ? 'SMS & Email' : ch} Now`;
            }
        }
    },

    renderCommSuccessReceipt() {
        const res = this.commState.lastDeliveryResult;
        return `
            <div class="card-table" style="max-width: 650px; margin: 30px auto; padding: 36px; text-align: center; border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.08);">
                <div style="width: 70px; height: 70px; background: #ecfdf5; color: #10b981; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 2.2rem; margin-bottom: 20px;">
                    <i class="fa-solid fa-circle-check"></i>
                </div>
                <h3 style="margin: 0 0 8px 0; color: #065f46; font-size: 1.45rem;">Message Dispatched Successfully!</h3>
                <p style="color: #64748b; font-size: 0.95rem; margin-bottom: 24px;">Your client notification was processed and recorded on the same page.</p>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; text-align: left; margin-bottom: 28px; font-size: 0.9rem;">
                    <div style="display: flex; justify-content: space-between; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; margin-bottom: 10px;">
                        <span style="color: #64748b;">Recipient:</span>
                        <strong style="color: #0f172a;">${res.client?.name}</strong>
                    </div>
                    ${res.channel === 'SMS' || res.channel === 'Both' ? `
                        <div style="display: flex; justify-content: space-between; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; margin-bottom: 10px;">
                            <span style="color: #64748b;">SMS Delivery to ${res.client?.mobile}:</span>
                            <span class="badge" style="background:#ecfdf5; color:#065f46; font-weight:700;">✓ ${res.sms_status} (Header: ${res.header})</span>
                        </div>
                    ` : ''}
                    ${res.channel === 'Email' || res.channel === 'Both' ? `
                        <div style="display: flex; justify-content: space-between; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; margin-bottom: 10px;">
                            <span style="color: #64748b;">Email Delivery to ${res.client?.email}:</span>
                            <span class="badge" style="background:#eff6ff; color:#1d4ed8; font-weight:700;">✓ ${res.email_status}</span>
                        </div>
                    ` : ''}
                    <div style="display: flex; justify-content: space-between; font-size: 0.8rem; color: #94a3b8; padding-top: 4px;">
                        <span>Timestamp:</span>
                        <span>Today at ${res.timestamp}</span>
                    </div>
                </div>

                <div style="display: flex; gap: 14px; justify-content: center;">
                    <button class="btn btn-primary" onclick="App.commResetCompose()" style="padding: 10px 24px;">
                        <i class="fa-solid fa-plus"></i> Send Another Message
                    </button>
                    <button class="btn btn-outline" onclick="App.commSwitchTab('logs')" style="padding: 10px 24px;">
                        <i class="fa-solid fa-clock-rotate-left"></i> View in Delivery Logs
                    </button>
                </div>
            </div>
        `;
    },

    commResetCompose() {
        this.commState.lastDeliveryResult = null;
        this.commState.step = 1;
        this.renderCommunicationShell();
    },

    // -------------------------------------------------------------------
    // TAB 2: DELIVERY LOGS & HISTORY
    // -------------------------------------------------------------------

    async renderCommLogsTab() {
        const container = document.getElementById('comm-tab-content');
        if (container) {
            container.innerHTML = '<div style="padding: 40px; text-align: center;"><i class="fa-solid fa-spinner fa-spin"></i> Loading Delivery Logs...</div>';
        }

        try {
            const res = await fetch('api/api.php?action=get_communication_logs');
            const data = await res.json();
            const logs = data.data || [];

            const html = `
                <div class="card-table" style="background: white; border-radius: 16px; padding: 24px; box-shadow: 0 4px 16px rgba(0,0,0,0.05);">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
                        <div>
                            <h3 style="margin: 0 0 4px 0; font-size: 1.2rem; color: #0f172a;">Communication Delivery Logs</h3>
                            <p style="margin: 0; color: #64748b; font-size: 0.85rem;">Chronological record of SMS and Email dispatches to clients.</p>
                        </div>
                        <button class="btn btn-outline" onclick="App.commSwitchTab('logs')" style="font-size: 0.82rem; padding: 6px 14px;">
                            <i class="fa-solid fa-arrows-rotate"></i> Refresh Logs
                        </button>
                    </div>

                    ${logs.length > 0 ? `
                        <div style="overflow-x: auto;">
                            <table style="width: 100%; border-collapse: collapse; font-size: 0.88rem;">
                                <thead>
                                    <tr style="background: #f8fafc; color: #475569; text-transform: uppercase; font-size: 0.75rem; letter-spacing: 0.5px; border-bottom: 2px solid #e2e8f0;">
                                        <th style="padding: 12px 14px; text-align: left;">Date & Time</th>
                                        <th style="padding: 12px 14px; text-align: left;">Recipient Client</th>
                                        <th style="padding: 12px 14px; text-align: center;">Channel</th>
                                        <th style="padding: 12px 14px; text-align: left;">Template / Subject</th>
                                        <th style="padding: 12px 14px; text-align: center;">SMS Status</th>
                                        <th style="padding: 12px 14px; text-align: center;">Email Status</th>
                                        <th style="padding: 12px 14px; text-align: left;">Details</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${logs.map(log => `
                                        <tr style="border-bottom: 1px solid #f1f5f9;">
                                            <td style="padding: 12px 14px; color: #64748b; font-size: 0.82rem; white-space: nowrap;">
                                                ${new Date(log.created_at).toLocaleString()}
                                            </td>
                                            <td style="padding: 12px 14px;">
                                                <strong style="color: #0f172a;">${log.customer_name}</strong>
                                                <div style="font-size: 0.75rem; color: #64748b;">
                                                    ${log.recipient_mobile ? `📱 ${log.recipient_mobile}` : ''}
                                                    ${log.recipient_email ? ` &bull; 📧 ${log.recipient_email}` : ''}
                                                </div>
                                            </td>
                                            <td style="padding: 12px 14px; text-align: center;">
                                                <span class="badge" style="font-size: 0.75rem; background: ${log.channel === 'Both' ? '#ecfdf5; color:#065f46;' : (log.channel === 'SMS' ? '#eff6ff; color:#1e40af;' : '#f0f9ff; color:#0369a1;')}">
                                                    ${log.channel}
                                                </span>
                                            </td>
                                            <td style="padding: 12px 14px; max-width: 260px;">
                                                <div style="font-weight: 600; color: #1e293b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                                                    ${log.template_title || log.email_subject || 'Direct Message'}
                                                </div>
                                                ${log.sms_body ? `<div style="font-size: 0.75rem; color: #64748b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${log.sms_body}</div>` : ''}
                                            </td>
                                            <td style="padding: 12px 14px; text-align: center;">
                                                ${log.channel === 'SMS' || log.channel === 'Both' ? `
                                                    <span style="background: ${log.sms_status === 'Delivered' || log.sms_status === 'Sent' ? '#ecfdf5' : '#fef2f2'}; color: ${log.sms_status === 'Delivered' || log.sms_status === 'Sent' ? '#059669' : '#dc2626'}; border: 1px solid ${log.sms_status === 'Delivered' || log.sms_status === 'Sent' ? '#6ee7b7' : '#fca5a5'}; padding: 2px 8px; border-radius: 12px; font-size: 0.75rem; font-weight: 700;">
                                                        ${log.sms_status}
                                                    </span>
                                                ` : '<span style="color:#94a3b8; font-size:0.75rem;">N/A</span>'}
                                            </td>
                                            <td style="padding: 12px 14px; text-align: center;">
                                                ${log.channel === 'Email' || log.channel === 'Both' ? `
                                                    <span style="background: ${log.email_status === 'Sent' ? '#ecfdf5' : '#fef2f2'}; color: ${log.email_status === 'Sent' ? '#059669' : '#dc2626'}; border: 1px solid ${log.email_status === 'Sent' ? '#6ee7b7' : '#fca5a5'}; padding: 2px 8px; border-radius: 12px; font-size: 0.75rem; font-weight: 700;">
                                                        ${log.email_status}
                                                    </span>
                                                ` : '<span style="color:#94a3b8; font-size:0.75rem;">N/A</span>'}
                                            </td>
                                            <td style="padding: 12px 14px; font-size: 0.75rem; color: #64748b; max-width: 200px;">
                                                <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${log.response_log || ''}">
                                                    ${log.response_log || 'OK'}
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    ` : `
                        <div style="text-align: center; padding: 48px 20px; color: #64748b;">
                            <i class="fa-solid fa-inbox" style="font-size: 2.5rem; color: #cbd5e1; margin-bottom: 12px; display: block;"></i>
                            <h4 style="margin: 0 0 6px 0; color: #475569;">No communication records found yet</h4>
                            <p style="margin: 0 0 16px 0; font-size: 0.88rem;">Use the Compose & Send tab to dispatch your first SMS or email.</p>
                            <button class="btn btn-primary" onclick="App.commSwitchTab('compose')">
                                <i class="fa-solid fa-plus"></i> Send First Message
                            </button>
                        </div>
                    `}
                </div>
            `;

            if (container) container.innerHTML = html;
        } catch (err) {
            if (container) container.innerHTML = `<div style="padding: 24px; color: #ef4444;">Error loading logs: ${err.message}</div>`;
        }
    },

    // -------------------------------------------------------------------
    // TAB 3: DLT SMS TEMPLATES LIBRARY
    // -------------------------------------------------------------------

    renderCommTemplatesTab() {
        const templates = this.commState.templates || [];
        const s = this.commState.settings || {};
        const assignedAgrTplId = s.agreement_sms_template_id;

        return `
            <div class="card-table" style="background: white; border-radius: 16px; padding: 28px; box-shadow: 0 4px 16px rgba(0,0,0,0.05);">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; flex-wrap: wrap; gap: 12px;">
                    <div>
                        <h3 style="margin: 0 0 4px 0; font-size: 1.25rem; color: #0f172a;">DLT Approved Templates Library</h3>
                        <p style="margin: 0; color: #64748b; font-size: 0.88rem;">Manage pre-approved DLT templates with Sender ID (Header), Fast2SMS Message ID, Telecom DLT ID, and variable patterns.</p>
                    </div>
                    <button class="btn btn-primary" onclick="App.commOpenTemplateModal()" style="font-size: 0.88rem; display: flex; align-items: center; gap: 8px;">
                        <i class="fa-solid fa-circle-plus"></i> Add New Template
                    </button>
                </div>

                <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(460px, 1fr)); gap: 20px;">
                    ${templates.map(t => {
                        const isAssignedAgr = assignedAgrTplId == t.id || (!assignedAgrTplId && (t.title.includes('Agreement') || t.fast2sms_message_id === '225497'));
                        return `
                        <div style="background: #f8fafc; border: ${isAssignedAgr ? '2px solid #6366f1' : '1px solid #e2e8f0'}; border-radius: 14px; padding: 20px; display: flex; flex-direction: column; justify-content: space-between; transition: all 0.2s; position: relative;">
                            <div>
                                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px;">
                                    <div>
                                        <h4 style="margin: 0 0 6px 0; font-size: 1.05rem; color: #0f172a;">${t.title}</h4>
                                        <div style="display: flex; gap: 6px; flex-wrap: wrap; align-items: center;">
                                            <span class="badge" style="background: #eff6ff; color: #1d4ed8; font-size: 0.72rem; font-weight: 700;">Sender: ${t.dlt_header || 'KKWMRT'}</span>
                                            ${t.fast2sms_message_id ? `<span class="badge" style="background: #ecfdf5; color: #065f46; font-size: 0.72rem; font-family: monospace;">Fast2SMS ID: ${t.fast2sms_message_id}</span>` : ''}
                                            ${t.dlt_template_id ? `<span style="font-family: monospace; font-size: 0.72rem; color: #64748b;">DLT ID: ${t.dlt_template_id}</span>` : ''}
                                            ${isAssignedAgr ? `<span class="badge" style="background: #fdf2f8; color: #9d174d; border: 1px solid #fbcfe8; font-size: 0.72rem; font-weight: 700;"><i class="fa-solid fa-file-signature"></i> Assigned for Agreement E-Sign</span>` : ''}
                                        </div>
                                    </div>
                                    <span class="badge" style="background: #f1f5f9; color: #475569; font-size: 0.72rem;">${t.type}</span>
                                </div>

                                <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; margin-bottom: 12px; font-size: 0.85rem; color: #334155; line-height: 1.45; white-space: pre-line;">
                                    <strong>SMS Pattern:</strong>
                                    <span style="color: #475569; display: block; margin-top: 4px;">${t.sms_content || 'No SMS content'}</span>
                                </div>

                                ${t.email_subject ? `
                                    <div style="font-size: 0.8rem; color: #64748b; margin-bottom: 12px;">
                                        <strong>Email Subject:</strong> ${t.email_subject}
                                    </div>
                                ` : ''}
                            </div>

                            <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #e2e8f0; padding-top: 12px; margin-top: 8px; gap: 8px; flex-wrap: wrap;">
                                <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                                    <button class="btn btn-outline" style="padding: 4px 12px; font-size: 0.8rem;" onclick="App.commUseTemplate(${t.id})">
                                        <i class="fa-solid fa-paper-plane"></i> Use in Compose
                                    </button>
                                    ${!isAssignedAgr ? `
                                    <button class="btn btn-outline" style="padding: 4px 12px; font-size: 0.8rem; color: #4338ca; border-color: #c7d2fe;" onclick="App.commAssignAsAgreementTemplate(${t.id})" title="Assign this template for Agreement E-Sign SMS">
                                        <i class="fa-solid fa-check-double"></i> Set as Agreement SMS
                                    </button>` : ''}
                                    <button class="btn btn-outline" style="padding: 4px 12px; font-size: 0.8rem;" onclick="App.commOpenTemplateModal(${t.id})">
                                        <i class="fa-solid fa-pen"></i> Edit
                                    </button>
                                </div>
                                <button class="btn btn-outline" style="padding: 4px 12px; font-size: 0.8rem; color: #ef4444;" onclick="App.commDeleteTemplate(${t.id})">
                                    <i class="fa-solid fa-trash"></i> Delete
                                </button>
                            </div>
                        </div>
                    `;}).join('')}
                </div>
            </div>
        `;
    },

    commUseTemplate(tplId) {
        this.commState.selectedTemplateId = tplId;
        this.commState.activeTab = 'compose';
        this.commState.step = 2;
        this.renderCommunicationShell();
    },

    commOpenTemplateModal(tplId = null) {
        const s = this.commState.settings || {};
        const t = tplId ? (this.commState.templates || []).find(item => item.id === tplId) : null;
        const isEdit = !!t;

        const modalHtml = `
            <div class="modal-overlay active" id="comm-tpl-modal">
                <div class="modal-content" style="max-width: 640px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 20px;">
                        <h3 style="margin: 0; font-size: 1.2rem; color: #0f172a;">${isEdit ? 'Edit DLT Template' : 'Add New DLT Template'}</h3>
                        <button onclick="document.getElementById('comm-tpl-modal').remove()" style="background: none; border: none; font-size: 1.3rem; cursor: pointer;">&times;</button>
                    </div>

                    <form onsubmit="event.preventDefault(); App.commSaveNewTemplate();">
                        <input type="hidden" id="new-tpl-id" value="${t ? t.id : ''}">

                        <div style="margin-bottom: 14px;">
                            <label class="form-label" style="font-weight: 600;">Template Title *</label>
                            <input type="text" id="new-tpl-title" class="form-control" placeholder="e.g. Welcome to KKWEBMART!" value="${t ? t.title : ''}" required>
                        </div>

                        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; margin-bottom: 14px;">
                            <div>
                                <label class="form-label" style="font-weight: 600;">Sender ID (Header) *</label>
                                <input type="text" id="new-tpl-header" class="form-control" value="${t ? (t.dlt_header || 'KKWMRT') : (s.sms_header || 'KKWMRT')}" maxlength="6" required>
                            </div>
                            <div>
                                <label class="form-label" style="font-weight: 600;">Fast2SMS Msg ID *</label>
                                <input type="text" id="new-tpl-fast2sms-id" class="form-control" placeholder="e.g. 225497" value="${t ? (t.fast2sms_message_id || '') : ''}" required>
                                <small style="color: #64748b; font-size: 0.72rem;">Passed in Fast2SMS query</small>
                            </div>
                            <div>
                                <label class="form-label" style="font-weight: 600;">DLT Template ID</label>
                                <input type="text" id="new-tpl-tid" class="form-control" placeholder="177717893980..." value="${t ? (t.dlt_template_id || '') : ''}">
                                <small style="color: #64748b; font-size: 0.72rem;">Telecom 19-digit ID</small>
                            </div>
                        </div>

                        <div style="margin-bottom: 14px;">
                            <label class="form-label" style="font-weight: 600;">Channel Type</label>
                            <select id="new-tpl-type" class="form-control">
                                <option value="Both" ${t && t.type === 'Both' ? 'selected' : ''}>Both (SMS & Email)</option>
                                <option value="SMS" ${t && t.type === 'SMS' ? 'selected' : ''}>SMS Only</option>
                                <option value="Email" ${t && t.type === 'Email' ? 'selected' : ''}>Email Only</option>
                            </select>
                        </div>

                        <div style="margin-bottom: 14px;">
                            <label class="form-label" style="font-weight: 600;">SMS Content Pattern (with {#alp#} or {#var#}) *</label>
                            <textarea id="new-tpl-sms" class="form-control" rows="4" placeholder="Dear {#alp#}, thank you for choosing KKWEBMART..." required>${t ? (t.sms_content || '') : ''}</textarea>
                        </div>

                        <div style="margin-bottom: 14px;">
                            <label class="form-label" style="font-weight: 600;">Email Subject Line</label>
                            <input type="text" id="new-tpl-email-sub" class="form-control" placeholder="Welcome to KKWEBMART!" value="${t ? (t.email_subject || '') : ''}">
                        </div>

                        <div style="margin-bottom: 20px;">
                            <label class="form-label" style="font-weight: 600;">Email HTML Body</label>
                            <textarea id="new-tpl-email-body" class="form-control" rows="4" placeholder="<p>Dear {client_name}, thank you for joining us...</p>">${t ? (t.email_content || '') : ''}</textarea>
                        </div>

                        <div style="display: flex; justify-content: flex-end; gap: 10px;">
                            <button type="button" class="btn btn-outline" onclick="document.getElementById('comm-tpl-modal').remove()">Cancel</button>
                            <button type="submit" class="btn btn-primary">${isEdit ? 'Update Template' : 'Save Template'}</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        const modalDiv = document.createElement('div');
        modalDiv.innerHTML = modalHtml;
        document.body.appendChild(modalDiv.firstElementChild);
    },

    async commSaveNewTemplate() {
        const id = document.getElementById('new-tpl-id')?.value || '';
        const title = document.getElementById('new-tpl-title').value.trim();
        const header = document.getElementById('new-tpl-header').value.trim();
        const fast2smsId = document.getElementById('new-tpl-fast2sms-id').value.trim();
        const tid = document.getElementById('new-tpl-tid').value.trim();
        const type = document.getElementById('new-tpl-type').value;
        const smsContent = document.getElementById('new-tpl-sms').value.trim();
        const emailSub = document.getElementById('new-tpl-email-sub').value.trim();
        const emailBody = document.getElementById('new-tpl-email-body').value.trim();

        const fd = new FormData();
        if (id) fd.append('id', id);
        fd.append('title', title);
        fd.append('dlt_header', header);
        fd.append('fast2sms_message_id', fast2smsId);
        fd.append('dlt_template_id', tid);
        fd.append('type', type);
        fd.append('sms_content', smsContent);
        fd.append('email_subject', emailSub);
        fd.append('email_content', emailBody);

        try {
            const res = await fetch('api/api.php?action=save_communication_template', { method: 'POST', body: fd });
            const json = await res.json();
            if (json.success) {
                alert(json.message);
                const modal = document.getElementById('comm-tpl-modal');
                if (modal) modal.remove();
                await this.loadCommunicationView('templates');
            } else {
                alert(json.message);
            }
        } catch (err) {
            alert('Save error: ' + err.message);
        }
    },

    async commDeleteTemplate(tplId) {
        this.requireAdminOtp(`Delete DLT Template #${tplId}`, async (token) => {
            const fd = new FormData();
            fd.append('id', tplId);
            fd.append('admin_security_token', token);
            try {
                const res = await fetch('api/api.php?action=delete_communication_template', { method: 'POST', body: fd });
                const json = await res.json();
                if (json.success) {
                    await this.loadCommunicationView('templates');
                    this.showToast('DLT Template deleted successfully.');
                } else {
                    alert(json.message);
                }
            } catch (err) {
                alert('Delete error: ' + err.message);
            }
        });
    },

    // -------------------------------------------------------------------
    // TAB 4: DLT & SMS GATEWAY SETTINGS
    // -------------------------------------------------------------------

    async commAssignAsAgreementTemplate(tplId) {
        const s = this.commState.settings || {};
        const fd = new FormData();
        fd.append('sms_dlt_entity_id', s.sms_dlt_entity_id || '1101524380000028741');
        fd.append('sms_header', s.sms_header || 'KKWMRT');
        fd.append('sms_gateway_provider', s.sms_gateway_provider || 'fast2sms');
        fd.append('sms_api_key', s.sms_api_key || '');
        fd.append('sms_gateway_url', s.sms_gateway_url || '');
        fd.append('agreement_sms_template_id', tplId);

        try {
            const res = await fetch('api/api.php?action=save_communication_settings', { method: 'POST', body: fd });
            const json = await res.json();
            if (json.success) {
                this.showToast('Template successfully assigned for Agreement E-Signature SMS!');
                if (this.commState.settings) {
                    this.commState.settings.agreement_sms_template_id = tplId;
                }
                await this.loadCommunicationView('templates');
            } else {
                alert(json.message);
            }
        } catch (err) {
            alert('Assignment error: ' + err.message);
        }
    },

    // -------------------------------------------------------------------
    // TAB 4: DLT & SMS GATEWAY SETTINGS
    // -------------------------------------------------------------------

    renderCommSettingsTab() {
        const s = this.commState.settings || {};

        return `
            <div class="card-table" style="max-width: 800px; margin: 0 auto; background: white; border-radius: 16px; padding: 32px; box-shadow: 0 4px 16px rgba(0,0,0,0.05);">
                <div style="border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
                    <div>
                        <h3 style="margin: 0 0 6px 0; font-size: 1.25rem; color: #0f172a;">⚙️ SMS Gateway & DLT Parameters Configuration</h3>
                        <p style="margin: 0; color: #64748b; font-size: 0.88rem;">Configure your business DLT Entity ID, default 6-character SMS Header, Fast2SMS API credentials, and default Agreement E-Sign template.</p>
                    </div>
                    <span class="badge" style="background: #ecfdf5; color: #065f46; font-size: 0.82rem; padding: 6px 14px; border: 1px solid #6ee7b7;">
                        <i class="fa-solid fa-circle-check"></i> Fast2SMS Active
                    </span>
                </div>

                <form onsubmit="event.preventDefault(); App.commSaveSettings();">
                    <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
                        <h4 style="margin: 0 0 16px 0; color: #1e293b; font-size: 1rem; display: flex; align-items: center; gap: 8px;">
                            <i class="fa-solid fa-certificate" style="color: #10b981;"></i> 1. DLT Registration Details (India TRAI)
                        </h4>
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
                            <div>
                                <label class="form-label" style="font-weight: 600;">DLT Principal Entity ID *</label>
                                <input type="text" id="cfg-dlt-entity" class="form-control" value="${s.sms_dlt_entity_id || '1101524380000028741'}" required>
                                <small style="color: #64748b; font-size: 0.75rem;">Obtained from DLT portals (Jio, Airtel, Vodafone, etc.)</small>
                            </div>
                            <div>
                                <label class="form-label" style="font-weight: 600;">Default SMS Header (Sender ID) *</label>
                                <input type="text" id="cfg-sms-header" class="form-control" value="${s.sms_header || 'KKWMRT'}" maxlength="6" style="text-transform: uppercase; font-weight: 700;" required>
                                <small style="color: #64748b; font-size: 0.75rem;">Fast2SMS Sender ID e.g. KKWMRT</small>
                            </div>
                        </div>
                    </div>

                    <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
                        <h4 style="margin: 0 0 16px 0; color: #1e293b; font-size: 1rem; display: flex; align-items: center; gap: 8px;">
                            <i class="fa-solid fa-server" style="color: #2563eb;"></i> 2. Fast2SMS Gateway Provider Integration
                        </h4>
                        <div style="margin-bottom: 14px;">
                            <label class="form-label" style="font-weight: 600;">Gateway Provider</label>
                            <select id="cfg-sms-provider" class="form-control">
                                <option value="fast2sms" ${(s.sms_gateway_provider || 'fast2sms') === 'fast2sms' ? 'selected' : ''}>Fast2SMS (DLT Route)</option>
                                <option value="generic_http" ${s.sms_gateway_provider === 'generic_http' ? 'selected' : ''}>Generic REST HTTP Gateway</option>
                            </select>
                        </div>
                        <div style="margin-bottom: 14px;">
                            <label class="form-label" style="font-weight: 600;">Fast2SMS Authorization API Key *</label>
                            <input type="text" id="cfg-sms-key" class="form-control" value="${s.sms_api_key || ''}" placeholder="x6FSy3L0Rt8ADfE5QWKqlMiuN7zdgjHmpwIJobhZ1naOXVc2TB10zSnBDxcN4LH2Qv5jb9CtfEYVMhTK" style="font-family: monospace; font-size: 0.85rem;">
                            <small style="color: #64748b; font-size: 0.75rem;">Fast2SMS Dev API Key for Dev/BulkV2 DLT Route.</small>
                        </div>
                        <div>
                            <label class="form-label" style="font-weight: 600;">Custom Gateway HTTP URL (Optional, For Generic REST)</label>
                            <input type="text" id="cfg-sms-url" class="form-control" value="${s.sms_gateway_url || ''}" placeholder="https://api.smsprovider.com/send?apikey={api_key}&sender={sender}&number={mobile}&message={message}">
                        </div>
                    </div>

                    <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
                        <h4 style="margin: 0 0 16px 0; color: #1e293b; font-size: 1rem; display: flex; align-items: center; gap: 8px;">
                            <i class="fa-solid fa-file-signature" style="color: #4f46e5;"></i> 3. Agreement Digital Signature (E-Sign) SMS Template Assignment
                        </h4>
                        <div>
                            <label class="form-label" style="font-weight: 600;">Assigned SMS Template for Agreement E-Sign *</label>
                            <select id="cfg-agreement-template-id" class="form-control" style="font-size: 0.9rem;">
                                <option value="">-- Select Template --</option>
                                ${(this.commState.templates || []).map(t => `
                                    <option value="${t.id}" ${(s.agreement_sms_template_id == t.id || (!s.agreement_sms_template_id && (t.title.includes('Agreement') || t.fast2sms_message_id === '225497'))) ? 'selected' : ''}>
                                        ${t.title} [DLT ID: ${t.dlt_template_id || 'N/A'} | Fast2SMS ID: ${t.fast2sms_message_id || 'N/A'} | Header: ${t.dlt_header || 'KKWMRT'}]
                                    </option>
                                `).join('')}
                            </select>
                            <small style="color: #64748b; font-size: 0.76rem; display: block; margin-top: 6px;">
                                This Fast2SMS DLT template is automatically used when sending the Digital Signature (E-Sign) link to clients via SMS. You can add or edit templates anytime in the "DLT Templates & Templates Library" tab.
                            </small>
                        </div>
                    </div>

                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
                        <span style="font-size: 0.82rem; color: #10b981; font-weight: 600;">
                            <i class="fa-solid fa-shield-check"></i> Fast2SMS DLT Route configured with Sender KKWMRT
                        </span>
                        <button type="submit" class="btn btn-primary" style="padding: 10px 28px; font-weight: 700;">
                            💾 Save Gateway & DLT Settings
                        </button>
                    </div>
                </form>
            </div>
        `;
    },

    async commSaveSettings() {
        const entityId = document.getElementById('cfg-dlt-entity').value.trim();
        const header = document.getElementById('cfg-sms-header').value.trim();
        const provider = document.getElementById('cfg-sms-provider').value;
        const apiKey = document.getElementById('cfg-sms-key').value.trim();
        const url = document.getElementById('cfg-sms-url').value.trim();
        const agreementTemplateId = document.getElementById('cfg-agreement-template-id')?.value || '';

        const fd = new FormData();
        fd.append('sms_dlt_entity_id', entityId);
        fd.append('sms_header', header);
        fd.append('sms_gateway_provider', provider);
        fd.append('sms_api_key', apiKey);
        fd.append('sms_gateway_url', url);
        fd.append('agreement_sms_template_id', agreementTemplateId);

        try {
            const res = await fetch('api/api.php?action=save_communication_settings', { method: 'POST', body: fd });
            const json = await res.json();
            if (json.success) {
                this.showToast(json.message);
                if (this.commState.settings) {
                    this.commState.settings.agreement_sms_template_id = agreementTemplateId;
                }
                await this.loadCommunicationView('settings');
            } else {
                alert(json.message);
            }
        } catch (err) {
            alert('Settings save error: ' + err.message);
        }
    },

    // ===================================================================
    // CENTRALIZED GATEWAY & SETTINGS HUB (WHATSAPP, SMS, EMAIL, TRIGGERS)
    // ===================================================================

    escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    },

    async loadCommApiSettingsView() {
        const content = document.getElementById('view-container');
        content.innerHTML = '<div style="padding: 40px; text-align: center;"><i class="fa-solid fa-spinner fa-spin"></i> Loading API & Gateway Settings...</div>';

        try {
            const res = await fetch('api/api.php?action=get_api_gateway_settings');
            const json = await res.json();
            if (!json.success) throw new Error(json.message);
            const s = json.data || {};

            const html = `
                <div style="max-width: 1100px; margin: 0 auto; padding-bottom: 50px;">
                    <!-- Header Banner -->
                    <div style="background: linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%); color: white; padding: 28px 32px; border-radius: 16px; margin-bottom: 24px; box-shadow: 0 10px 25px -5px rgba(30, 27, 75, 0.3); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px;">
                        <div>
                            <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 6px;">
                                <span style="background: rgba(255,255,255,0.15); backdrop-filter: blur(8px); width: 40px; height: 40px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; font-size: 1.2rem; color: #fbbf24;">
                                    <i class="fa-solid fa-key"></i>
                                </span>
                                <h2 style="margin: 0; font-size: 1.55rem; font-weight: 800; color: #ffffff;">API Keys & Gateway Integrations</h2>
                            </div>
                            <p style="margin: 0; color: #c7d2fe; font-size: 0.92rem;">
                                Centralized configuration for Official WhatsApp Cloud API (WABA), Fast2SMS DLT SMS Gateway, and SMTP Email Server.
                            </p>
                        </div>
                        <div style="display: flex; gap: 10px;">
                            <button onclick="App.saveCommApiSettings()" class="btn btn-primary" style="background: #10b981; border: none; padding: 10px 24px; font-weight: 700; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.4);">
                                <i class="fa-solid fa-floppy-disk"></i> Save All Gateway Keys
                            </button>
                        </div>
                    </div>

                    <form id="comm-api-settings-form" onsubmit="event.preventDefault(); App.saveCommApiSettings();">
                        <!-- 1. WHATSAPP CLOUD API CARD -->
                        <div class="card-table" style="background: white; border-radius: 16px; padding: 26px 30px; margin-bottom: 22px; box-shadow: 0 4px 16px rgba(0,0,0,0.04); border-left: 5px solid #22c55e;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; flex-wrap: wrap; gap: 12px;">
                                <div style="display: flex; align-items: center; gap: 12px;">
                                    <span style="background: #ecfdf5; color: #16a34a; width: 42px; height: 42px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 1.35rem;">
                                        <i class="fa-brands fa-whatsapp"></i>
                                    </span>
                                    <div>
                                        <h3 style="margin: 0; font-size: 1.18rem; color: #0f172a; font-weight: 700;">1. WhatsApp Cloud API Configuration (Official WABA)</h3>
                                        <p style="margin: 2px 0 0 0; color: #64748b; font-size: 0.84rem;">Direct integration with WhatsApp Cloud API server for transactional templates & instant customer alerts.</p>
                                    </div>
                                </div>
                                <div style="display: flex; gap: 10px;">
                                    <button type="button" onclick="App.testApiGateway('whatsapp')" class="btn btn-outline" style="border-color: #22c55e; color: #16a34a; padding: 6px 16px; font-size: 0.85rem; font-weight: 600;">
                                        <i class="fa-solid fa-paper-plane"></i> Test WhatsApp Connection
                                    </button>
                                </div>
                            </div>

                            <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 20px;">
                                <div>
                                    <label class="form-label" style="font-weight: 600;">WABA Bearer API Key *</label>
                                    <div style="position: relative;">
                                        <input type="password" id="waba-api-key" class="form-control" value="" placeholder="Leave blank to keep saved server key" style="font-family: monospace; font-size: 0.88rem; padding-right: 40px;">
                                        <button type="button" onclick="App.togglePasswordVisibility('waba-api-key', this)" style="position: absolute; right: 10px; top: 50%; transform: translateY(-50%); background: none; border: none; color: #94a3b8; cursor: pointer;">
                                            <i class="fa-solid fa-eye"></i>
                                        </button>
                                    </div>
                                    <small style="color: #64748b; font-size: 0.76rem;">Permanent System User Token or WABA API Authorization Key.</small>
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">WABA Server Endpoint URL *</label>
                                    <input type="text" id="waba-api-url" class="form-control" value="${s.waba_api_url || 'https://waba.kkwebmart.in/api/v1/messages'}" style="font-family: monospace; font-size: 0.86rem;" required>
                                    <small style="color: #64748b; font-size: 0.76rem;">Default: https://waba.kkwebmart.in/api/v1/messages</small>
                                </div>
                            </div>

                            <div style="margin-top: 14px; background: #f0fdf4; border: 1px dashed #86efac; border-radius: 8px; padding: 10px 16px; display: flex; align-items: center; justify-content: space-between; font-size: 0.82rem; color: #166534;">
                                <span><i class="fa-solid fa-shield-check"></i> Connected to WABA Server KKWEBMART. Ready to dispatch WhatsApp messages without backend changes.</span>
                                <a href="#" onclick="event.preventDefault(); App.loadCommTemplatesByChannel('whatsapp');" style="color: #15803d; font-weight: 700; text-decoration: underline;">Manage WhatsApp Templates &rarr;</a>
                            </div>
                        </div>

                        <!-- 2. SMS GATEWAY & DLT CARD -->
                        <div class="card-table" style="background: white; border-radius: 16px; padding: 26px 30px; margin-bottom: 22px; box-shadow: 0 4px 16px rgba(0,0,0,0.04); border-left: 5px solid #3b82f6;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; flex-wrap: wrap; gap: 12px;">
                                <div style="display: flex; align-items: center; gap: 12px;">
                                    <span style="background: #eff6ff; color: #2563eb; width: 42px; height: 42px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 1.35rem;">
                                        <i class="fa-solid fa-comment-sms"></i>
                                    </span>
                                    <div>
                                        <h3 style="margin: 0; font-size: 1.18rem; color: #0f172a; font-weight: 700;">2. Fast2SMS Gateway & DLT Parameters (India TRAI)</h3>
                                        <p style="margin: 2px 0 0 0; color: #64748b; font-size: 0.84rem;">India TRAI mandated DLT Principal Entity ID, 6-character Approved Sender Header, and Fast2SMS credentials.</p>
                                    </div>
                                </div>
                                <div style="display: flex; gap: 10px;">
                                    <button type="button" onclick="App.testApiGateway('sms')" class="btn btn-outline" style="border-color: #3b82f6; color: #2563eb; padding: 6px 16px; font-size: 0.85rem; font-weight: 600;">
                                        <i class="fa-solid fa-paper-plane"></i> Test SMS Gateway
                                    </button>
                                </div>
                            </div>

                            <div style="display: grid; grid-template-columns: 1fr 1fr 2fr; gap: 18px; margin-bottom: 16px;">
                                <div>
                                    <label class="form-label" style="font-weight: 600;">DLT Principal Entity ID *</label>
                                    <input type="text" id="sms-dlt-entity" class="form-control" value="${s.sms_dlt_entity_id || '1101524380000028741'}" placeholder="1101524380000028741" required>
                                    <small style="color: #64748b; font-size: 0.76rem;">TRAI DLT Entity Number</small>
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">SMS Header (Sender ID) *</label>
                                    <input type="text" id="sms-header-val" class="form-control" value="${s.sms_header || 'KKWMRT'}" maxlength="6" style="text-transform: uppercase; font-weight: 700; letter-spacing: 1px;" required>
                                    <small style="color: #64748b; font-size: 0.76rem;">Approved 6-char Header (e.g. KKWMRT)</small>
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">Fast2SMS Authorization API Key *</label>
                                    <div style="position: relative;">
                                        <input type="password" id="sms-api-key-val" class="form-control" value="${s.sms_api_key || 'x6FSy3L0Rt8ADfE5QWKqlMiuN7zdgjHmpwIJobhZ1naOXVc2TB10zSnBDxcN4LH2Qv5jb9CtfEYVMhTK'}" style="font-family: monospace; font-size: 0.85rem; padding-right: 40px;">
                                        <button type="button" onclick="App.togglePasswordVisibility('sms-api-key-val', this)" style="position: absolute; right: 10px; top: 50%; transform: translateY(-50%); background: none; border: none; color: #94a3b8; cursor: pointer;">
                                            <i class="fa-solid fa-eye"></i>
                                        </button>
                                    </div>
                                    <small style="color: #64748b; font-size: 0.76rem;">Fast2SMS Dev API Key for Dev/BulkV2 DLT Route.</small>
                                </div>
                            </div>

                            <div style="margin-top: 10px; background: #eff6ff; border: 1px dashed #93c5fd; border-radius: 8px; padding: 10px 16px; display: flex; align-items: center; justify-content: space-between; font-size: 0.82rem; color: #1e40af;">
                                <span><i class="fa-solid fa-tower-broadcast"></i> Fast2SMS DLT Route active with Sender Header <strong>${s.sms_header || 'KKWMRT'}</strong>.</span>
                                <a href="#" onclick="event.preventDefault(); App.loadCommTemplatesByChannel('sms');" style="color: #1d4ed8; font-weight: 700; text-decoration: underline;">Manage DLT SMS Templates &rarr;</a>
                            </div>
                        </div>

                        <!-- 3. SMTP EMAIL GATEWAY CARD -->
                        <div class="card-table" style="background: white; border-radius: 16px; padding: 26px 30px; margin-bottom: 24px; box-shadow: 0 4px 16px rgba(0,0,0,0.04); border-left: 5px solid #ec4899;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; flex-wrap: wrap; gap: 12px;">
                                <div style="display: flex; align-items: center; gap: 12px;">
                                    <span style="background: #fdf2f8; color: #db2777; width: 42px; height: 42px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 1.35rem;">
                                        <i class="fa-solid fa-envelope"></i>
                                    </span>
                                    <div>
                                        <h3 style="margin: 0; font-size: 1.18rem; color: #0f172a; font-weight: 700;">3. SMTP Email Server Gateway</h3>
                                        <p style="margin: 2px 0 0 0; color: #64748b; font-size: 0.84rem;">Transactional SMTP credentials for sending invoices, quotations, and contract agreements by email.</p>
                                    </div>
                                </div>
                                <div style="display: flex; gap: 10px;">
                                    <button type="button" onclick="App.testApiGateway('email')" class="btn btn-outline" style="border-color: #ec4899; color: #db2777; padding: 6px 16px; font-size: 0.85rem; font-weight: 600;">
                                        <i class="fa-solid fa-paper-plane"></i> Test SMTP Email
                                    </button>
                                </div>
                            </div>

                            <div style="display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 16px; margin-bottom: 14px;">
                                <div>
                                    <label class="form-label" style="font-weight: 600;">SMTP Host</label>
                                    <input type="text" id="smtp-host-val" class="form-control" value="${s.smtp_host || 'smtp.hostinger.com'}" placeholder="smtp.hostinger.com">
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">SMTP Port</label>
                                    <input type="number" id="smtp-port-val" class="form-control" value="${s.smtp_port || 465}">
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">Encryption</label>
                                    <select id="smtp-enc-val" class="form-control">
                                        <option value="ssl" ${(s.smtp_encryption || 'ssl') === 'ssl' ? 'selected' : ''}>SSL (Port 465)</option>
                                        <option value="tls" ${s.smtp_encryption === 'tls' ? 'selected' : ''}>TLS (Port 587)</option>
                                    </select>
                                </div>
                            </div>

                            <div style="display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 16px;">
                                <div>
                                    <label class="form-label" style="font-weight: 600;">SMTP Username</label>
                                    <input type="text" id="smtp-user-val" class="form-control" value="${s.smtp_username || ''}" placeholder="no-reply@kkwebmart.com">
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">SMTP Password</label>
                                    <div style="position: relative;">
                                        <input type="password" id="smtp-pass-val" class="form-control" value="${s.smtp_password || ''}" style="padding-right: 40px;">
                                        <button type="button" onclick="App.togglePasswordVisibility('smtp-pass-val', this)" style="position: absolute; right: 10px; top: 50%; transform: translateY(-50%); background: none; border: none; color: #94a3b8; cursor: pointer;">
                                            <i class="fa-solid fa-eye"></i>
                                        </button>
                                    </div>
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">From Email</label>
                                    <input type="email" id="smtp-from-email-val" class="form-control" value="${s.smtp_from_email || ''}">
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">From Name</label>
                                    <input type="text" id="smtp-from-name-val" class="form-control" value="${s.smtp_from_name || 'KKWEBMART - BILLING'}">
                                </div>
                            </div>
                        </div>

                        <!-- Action Bar -->
                        <div style="display: flex; justify-content: flex-end; gap: 14px; margin-top: 24px;">
                            <button type="button" onclick="App.renderView('comm_triggers')" class="btn btn-outline" style="padding: 12px 24px;">
                                <i class="fa-solid fa-bolt"></i> View Trigger Automations Matrix
                            </button>
                            <button type="submit" class="btn btn-primary" style="background: linear-gradient(135deg, #2563eb, #1d4ed8); padding: 12px 34px; font-weight: 700; font-size: 1rem; box-shadow: 0 4px 14px rgba(37,99,235,0.4);">
                                💾 Save All Gateway Keys & API Settings
                            </button>
                        </div>
                    </form>
                </div>
            `;
            content.innerHTML = html;
        } catch (err) {
            content.innerHTML = `<div class="card-table" style="padding: 24px; color: #ef4444;">Failed to load API settings: ${err.message}</div>`;
        }
    },

    togglePasswordVisibility(inputId, btn) {
        const input = document.getElementById(inputId);
        if (!input) return;
        if (input.type === 'password') {
            input.type = 'text';
            btn.innerHTML = '<i class="fa-solid fa-eye-slash"></i>';
        } else {
            input.type = 'password';
            btn.innerHTML = '<i class="fa-solid fa-eye"></i>';
        }
    },

    async saveCommApiSettings() {
        const fd = new FormData();
        // WhatsApp
        fd.append('waba_api_key', document.getElementById('waba-api-key')?.value.trim() || '');
        fd.append('waba_api_url', document.getElementById('waba-api-url')?.value.trim() || '');
        // SMS
        fd.append('sms_dlt_entity_id', document.getElementById('sms-dlt-entity')?.value.trim() || '');
        fd.append('sms_header', document.getElementById('sms-header-val')?.value.trim() || '');
        fd.append('sms_api_key', document.getElementById('sms-api-key-val')?.value.trim() || '');
        // SMTP
        fd.append('smtp_host', document.getElementById('smtp-host-val')?.value.trim() || '');
        fd.append('smtp_port', document.getElementById('smtp-port-val')?.value || '465');
        fd.append('smtp_encryption', document.getElementById('smtp-enc-val')?.value || 'ssl');
        fd.append('smtp_username', document.getElementById('smtp-user-val')?.value.trim() || '');
        fd.append('smtp_password', document.getElementById('smtp-pass-val')?.value || '');
        fd.append('smtp_from_email', document.getElementById('smtp-from-email-val')?.value.trim() || '');
        fd.append('smtp_from_name', document.getElementById('smtp-from-name-val')?.value.trim() || '');

        try {
            const res = await fetch('api/api.php?action=save_api_gateway_settings', { method: 'POST', body: fd });
            const json = await res.json();
            if (json.success) {
                this.showToast(json.message);
            } else {
                alert(json.message);
            }
        } catch (err) {
            alert('Error saving settings: ' + err.message);
        }
    },

    async testApiGateway(channel) {
        let recipient = '';
        if (channel === 'whatsapp' || channel === 'sms') {
            recipient = prompt(`Enter a 10-digit mobile number to receive live test ${channel.toUpperCase()}:`, '8822833561');
            if (!recipient) return;
        } else {
            recipient = prompt('Enter recipient email address to receive live test SMTP Email:', 'kkwebmartsolution@gmail.com');
            if (!recipient) return;
        }

        const fd = new FormData();
        fd.append('channel', channel);
        fd.append('recipient', recipient);

        this.showToast(`Sending test ${channel} ping...`);
        try {
            const res = await fetch('api/api.php?action=test_api_gateway_connection', { method: 'POST', body: fd });
            const json = await res.json();
            if (json.success) {
                alert('✅ ' + json.message);
            } else {
                alert('❌ Gateway Error: ' + json.message);
            }
        } catch (err) {
            alert('Test dispatch error: ' + err.message);
        }
    },

    // -------------------------------------------------------------------
    // TEMPLATE LIBRARY BY CHANNEL (WHATSAPP, SMS, EMAIL)
    // -------------------------------------------------------------------

    async loadCommTemplatesByChannel(channel = 'whatsapp') {
        const content = document.getElementById('view-container');
        content.innerHTML = '<div style="padding: 40px; text-align: center;"><i class="fa-solid fa-spinner fa-spin"></i> Loading Templates...</div>';

        try {
            const res = await fetch(`api/api.php?action=get_communication_templates&channel=${channel}`);
            const json = await res.json();
            const templates = json.success ? (json.data || []) : [];

            const channelThemes = {
                whatsapp: {
                    name: 'WhatsApp Templates',
                    color: '#22c55e',
                    bgColor: '#ecfdf5',
                    icon: 'fa-brands fa-whatsapp',
                    desc: 'Official WhatsApp Cloud API templates & direct custom message templates mapped to business trigger events.',
                    btnLabel: '+ Add WhatsApp Template'
                },
                sms: {
                    name: 'DLT SMS Templates',
                    color: '#2563eb',
                    bgColor: '#eff6ff',
                    icon: 'fa-solid fa-comment-sms',
                    desc: 'India TRAI registered DLT templates & Fast2SMS message IDs assigned to automated business triggers.',
                    btnLabel: '+ Add SMS Template'
                },
                email: {
                    name: 'Email Templates',
                    color: '#ec4899',
                    bgColor: '#fdf2f8',
                    icon: 'fa-solid fa-envelope',
                    desc: 'Responsive HTML email templates, formatted subjects, and dynamic placeholders for customer delivery.',
                    btnLabel: '+ Add Email Template'
                }
            };

            const theme = channelThemes[channel] || channelThemes.whatsapp;

            const triggerBadges = {
                invoice_created: '<span class="badge" style="background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe;"><i class="fa-solid fa-file-invoice"></i> Tax Invoice Created</span>',
                quotation_created: '<span class="badge" style="background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0;"><i class="fa-solid fa-file-lines"></i> Quotation Created</span>',
                agreement_created: '<span class="badge" style="background: #fdf4ff; color: #a21caf; border: 1px solid #f5d0fe;"><i class="fa-solid fa-file-contract"></i> Agreement Created</span>',
                agreement_signed: '<span class="badge" style="background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0;"><i class="fa-solid fa-signature"></i> Agreement Signed</span>',
                payment_received: '<span class="badge" style="background: #fefce8; color: #a16207; border: 1px solid #fef08a;"><i class="fa-solid fa-money-bill-check"></i> Payment Received</span>',
                payment_reminder: '<span class="badge" style="background: #fff1f2; color: #be123c; border: 1px solid #fecdd3;"><i class="fa-solid fa-bell"></i> Payment Reminder</span>',
                manual: '<span class="badge" style="background: #f8fafc; color: #475569; border: 1px solid #e2e8f0;"><i class="fa-solid fa-bolt"></i> Manual / On-Demand</span>'
            };

            const rowsHtml = templates.length === 0 ? `
                <tr>
                    <td colspan="5" style="text-align: center; padding: 40px; color: #94a3b8;">
                        <i class="fa-solid fa-folder-open" style="font-size: 2.5rem; margin-bottom: 12px; display: block;"></i>
                        No templates found for ${theme.name}. Click "${theme.btnLabel}" to create one!
                    </td>
                </tr>
            ` : templates.map(t => {
                const trigBadge = triggerBadges[t.trigger_event] || `<span class="badge badge-secondary">${t.trigger_event}</span>`;
                let detailsCol = '';
                if (channel === 'whatsapp') {
                    const isCloudTpl = t.whatsapp_message_type === 'template';
                    detailsCol = `
                        <div>
                            <div style="font-size: 0.8rem; margin-bottom: 4px;">
                                ${isCloudTpl ? `<span style="background: #dcfce7; color: #15803d; padding: 2px 8px; border-radius: 6px; font-weight: 700;">WABA Template: <code>${t.whatsapp_template_name || 'N/A'}</code></span>` : `<span style="background: #e0f2fe; color: #0369a1; padding: 2px 8px; border-radius: 6px; font-weight: 700;">Direct Custom Text</span>`}
                                <span style="color: #64748b; margin-left: 6px;">Lang: ${t.whatsapp_language || 'en_US'}</span>
                            </div>
                            <div style="font-size: 0.82rem; color: #334155; max-height: 48px; overflow: hidden; text-overflow: ellipsis; white-space: pre-wrap; font-family: monospace; background: #f8fafc; padding: 6px 10px; border-radius: 6px;">${this.escapeHtml(t.sms_content || '(Uses Meta Registered Template Layout)')}</div>
                        </div>
                    `;
                } else if (channel === 'sms') {
                    detailsCol = `
                        <div>
                            <div style="font-size: 0.78rem; color: #64748b; margin-bottom: 4px;">
                                <strong>Header:</strong> <span style="color: #0f172a; font-weight: 700;">${t.dlt_header || 'KKWMRT'}</span> &bull; 
                                <strong>Entity ID:</strong> ${t.dlt_entity_id || 'N/A'} &bull; 
                                <strong>Fast2SMS ID:</strong> <span style="color: #2563eb; font-weight: 600;">${t.fast2sms_message_id || '225497'}</span>
                            </div>
                            <div style="font-size: 0.82rem; color: #334155; font-family: monospace; background: #f8fafc; padding: 6px 10px; border-radius: 6px;">${this.escapeHtml(t.sms_content || '')}</div>
                        </div>
                    `;
                } else {
                    detailsCol = `
                        <div>
                            <div style="font-weight: 600; color: #0f172a; font-size: 0.88rem; margin-bottom: 4px;">
                                <i class="fa-solid fa-heading" style="color: #ec4899;"></i> ${this.escapeHtml(t.email_subject || 'No Subject')}
                            </div>
                            <div style="font-size: 0.82rem; color: #475569; max-height: 44px; overflow: hidden; background: #f8fafc; padding: 6px 10px; border-radius: 6px;">${this.escapeHtml(t.email_content ? t.email_content.replace(/<[^>]*>?/gm, '').substring(0, 140) + '...' : '')}</div>
                        </div>
                    `;
                }

                const isActive = parseInt(t.is_active, 10) === 1;
                const statusBadge = isActive ? `
                    <button onclick="App.toggleCommTemplate(${t.id}, '${channel}')" class="btn btn-sm" style="background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; border-radius: 20px; padding: 4px 12px; font-weight: 600; cursor: pointer;">
                        <i class="fa-solid fa-circle-check"></i> Active
                    </button>
                ` : `
                    <button onclick="App.toggleCommTemplate(${t.id}, '${channel}')" class="btn btn-sm" style="background: #f1f5f9; color: #64748b; border: 1px solid #cbd5e1; border-radius: 20px; padding: 4px 12px; font-weight: 600; cursor: pointer;">
                        <i class="fa-solid fa-circle-pause"></i> Inactive
                    </button>
                `;

                return `
                    <tr>
                        <td style="font-weight: 700; color: #0f172a; min-width: 200px;">
                            ${this.escapeHtml(t.title)}
                            <div style="margin-top: 6px;">${trigBadge}</div>
                        </td>
                        <td style="max-width: 440px;">${detailsCol}</td>
                        <td style="text-align: center;">${statusBadge}</td>
                        <td style="text-align: right; white-space: nowrap;">
                            <button onclick='App.openCommTemplateModal("${channel}", ${JSON.stringify(t)})' class="btn btn-sm btn-outline" title="Edit Template" style="margin-right: 4px;">
                                <i class="fa-solid fa-pen-to-square"></i>
                            </button>
                            <button onclick="App.deleteCommTemplate(${t.id}, '${channel}')" class="btn btn-sm btn-danger" title="Delete Template">
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        </td>
                    </tr>
                `;
            }).join('');

            const html = `
                <div style="max-width: 1200px; margin: 0 auto; padding-bottom: 50px;">
                    <!-- Top Submenu Bar Navigation -->
                    <div style="display: flex; gap: 10px; margin-bottom: 20px; flex-wrap: wrap;">
                        <button onclick="App.loadCommApiSettingsView()" class="btn btn-outline" style="border-radius: 10px; font-weight: 600;">
                            <i class="fa-solid fa-key" style="color: #f59e0b;"></i> API & Gateway Keys
                        </button>
                        <button onclick="App.loadCommTemplatesByChannel('whatsapp')" class="btn ${channel === 'whatsapp' ? 'btn-primary' : 'btn-outline'}" style="border-radius: 10px; font-weight: 600; ${channel === 'whatsapp' ? 'background: #22c55e; border-color: #22c55e;' : ''}">
                            <i class="fa-brands fa-whatsapp"></i> WhatsApp Templates
                        </button>
                        <button onclick="App.loadCommTemplatesByChannel('sms')" class="btn ${channel === 'sms' ? 'btn-primary' : 'btn-outline'}" style="border-radius: 10px; font-weight: 600; ${channel === 'sms' ? 'background: #2563eb; border-color: #2563eb;' : ''}">
                            <i class="fa-solid fa-comment-sms"></i> SMS Templates (DLT)
                        </button>
                        <button onclick="App.loadCommTemplatesByChannel('email')" class="btn ${channel === 'email' ? 'btn-primary' : 'btn-outline'}" style="border-radius: 10px; font-weight: 600; ${channel === 'email' ? 'background: #ec4899; border-color: #ec4899;' : ''}">
                            <i class="fa-solid fa-envelope"></i> Email Templates
                        </button>
                        <button onclick="App.loadCommTriggersView()" class="btn btn-outline" style="border-radius: 10px; font-weight: 600;">
                            <i class="fa-solid fa-bolt" style="color: #eab308;"></i> Trigger Automations
                        </button>
                    </div>

                    <!-- Header Banner -->
                    <div style="background: white; border-radius: 16px; padding: 24px 28px; margin-bottom: 20px; box-shadow: 0 4px 16px rgba(0,0,0,0.04); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; border-left: 6px solid ${theme.color};">
                        <div style="display: flex; align-items: center; gap: 16px;">
                            <span style="background: ${theme.bgColor}; color: ${theme.color}; width: 48px; height: 48px; border-radius: 14px; display: flex; align-items: center; justify-content: center; font-size: 1.6rem;">
                                <i class="${theme.icon}"></i>
                            </span>
                            <div>
                                <h2 style="margin: 0; font-size: 1.4rem; color: #0f172a; font-weight: 800;">${theme.name}</h2>
                                <p style="margin: 3px 0 0 0; color: #64748b; font-size: 0.88rem;">${theme.desc}</p>
                            </div>
                        </div>
                        <button onclick="App.openCommTemplateModal('${channel}')" class="btn btn-primary" style="background: ${theme.color}; border: none; padding: 10px 22px; font-weight: 700; box-shadow: 0 4px 14px rgba(0,0,0,0.15);">
                            <i class="fa-solid fa-circle-plus"></i> ${theme.btnLabel}
                        </button>
                    </div>

                    <!-- Templates Table Card -->
                    <div class="card-table" style="background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 16px rgba(0,0,0,0.04);">
                        <table class="table" style="margin: 0;">
                            <thead>
                                <tr style="background: #f8fafc;">
                                    <th>Template Title & Assigned Trigger</th>
                                    <th>Content / Parameters Details</th>
                                    <th style="text-align: center;">Status</th>
                                    <th style="text-align: right;">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rowsHtml}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            content.innerHTML = html;
        } catch (err) {
            content.innerHTML = `<div class="card-table" style="padding: 24px; color: #ef4444;">Error loading templates: ${err.message}</div>`;
        }
    },

    // -------------------------------------------------------------------
    // MODAL: ADD / EDIT TEMPLATE WITH TRIGGER ASSIGNMENT
    // -------------------------------------------------------------------

    openCommTemplateModal(channel = 'whatsapp', tpl = null) {
        const modalId = 'comm-template-modal';
        const existing = document.getElementById(modalId);
        if (existing) existing.remove();

        const isEdit = tpl && tpl.id > 0;
        const currentChannel = (tpl ? tpl.channel : channel) || 'whatsapp';
        const currentTrigger = tpl ? tpl.trigger_event : 'invoice_created';

        const triggers = [
            { id: 'invoice_created', label: '📄 Tax Invoice Generated (Send upon creation/save)' },
            { id: 'quotation_created', label: '📝 Quotation / Estimate Generated (Send upon creation/save)' },
            { id: 'agreement_created', label: '✍️ Digital Agreement Created (Send E-Sign Link to customer)' },
            { id: 'agreement_signed', label: '🔏 Digital Agreement Signed (Send confirmation alert)' },
            { id: 'payment_received', label: '💰 Payment Received (Send receipt confirmation)' },
            { id: 'payment_reminder', label: '🔔 Payment Due Reminder (Send pending balance notice)' },
            { id: 'manual', label: '⚡ Manual / On-Demand Dispatch Only' }
        ];

        const mergeTags = [
            { tag: '{{customer_name}}', desc: 'Customer Full Name' },
            { tag: '{{customer_mobile}}', desc: 'Customer Mobile' },
            { tag: '{{customer_email}}', desc: 'Customer Email' },
            { tag: '{{document_no}}', desc: 'Invoice / Quotation / Agreement No' },
            { tag: '{{document_title}}', desc: 'Document Title' },
            { tag: '{{amount}}', desc: 'Grand Total Amount (₹)' },
            { tag: '{{document_url}}', desc: 'Printable PDF Link' },
            { tag: '{{sign_url}}', desc: 'Digital E-Sign URL' },
            { tag: '{{business_name}}', desc: 'Business Name' },
            { tag: '{{business_phone}}', desc: 'Business Contact Phone' }
        ];

        const pillsHtml = mergeTags.map(m => `
            <button type="button" onclick="App.insertMergeTag('${m.tag}')" class="btn btn-sm" style="background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; font-size: 0.74rem; padding: 2px 8px; border-radius: 6px; font-family: monospace; font-weight: 600;" title="${m.desc}">
                + ${m.tag}
            </button>
        `).join(' ');

        const modalHtml = `
            <div id="${modalId}" style="position: fixed; inset: 0; background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(4px); z-index: 99999; display: flex; align-items: center; justify-content: center; padding: 20px;">
                <div style="background: white; border-radius: 20px; max-width: 820px; width: 100%; max-height: 90vh; overflow-y: auto; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); border: 1px solid #e2e8f0;">
                    <!-- Modal Header -->
                    <div style="background: #f8fafc; padding: 20px 26px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; border-radius: 20px 20px 0 0;">
                        <div>
                            <h3 style="margin: 0; font-size: 1.25rem; font-weight: 800; color: #0f172a;">
                                ${isEdit ? '✏️ Edit Communication Template' : '➕ Create New Communication Template'}
                            </h3>
                            <p style="margin: 2px 0 0 0; font-size: 0.82rem; color: #64748b;">Centralized database template with automated trigger event assignment.</p>
                        </div>
                        <button type="button" onclick="document.getElementById('${modalId}').remove()" style="background: none; border: none; font-size: 1.4rem; color: #94a3b8; cursor: pointer;">
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                    </div>

                    <!-- Form Body -->
                    <form onsubmit="event.preventDefault(); App.saveCommTemplateModal();" style="padding: 24px 26px;">
                        <input type="hidden" id="tpl-id" value="${tpl ? tpl.id : 0}">

                        <!-- 1. Channel & Trigger Operation Selection -->
                        <div style="display: grid; grid-template-columns: 1fr 2fr; gap: 16px; margin-bottom: 18px;">
                            <div>
                                <label class="form-label" style="font-weight: 700;">Delivery Channel *</label>
                                <select id="tpl-channel" class="form-control" onchange="App.onTemplateChannelChange(this.value)" style="font-weight: 600;">
                                    <option value="whatsapp" ${currentChannel === 'whatsapp' ? 'selected' : ''}>💬 WhatsApp</option>
                                    <option value="sms" ${currentChannel === 'sms' ? 'selected' : ''}>📱 SMS (DLT)</option>
                                    <option value="email" ${currentChannel === 'email' ? 'selected' : ''}>✉️ Email</option>
                                </select>
                            </div>
                            <div>
                                <label class="form-label" style="font-weight: 700; color: #1d4ed8;">⚡ Trigger Operation (When to send) *</label>
                                <select id="tpl-trigger-event" class="form-control" style="font-weight: 700; border-color: #93c5fd; background: #eff6ff;">
                                    ${triggers.map(tr => `
                                        <option value="${tr.id}" ${currentTrigger === tr.id ? 'selected' : ''}>${tr.label}</option>
                                    `).join('')}
                                </select>
                                <small style="color: #64748b; font-size: 0.76rem;">This template will automatically be used when this business event fires in the system.</small>
                            </div>
                        </div>

                        <!-- 2. Template Title -->
                        <div style="margin-bottom: 18px;">
                            <label class="form-label" style="font-weight: 700;">Template Title / Name *</label>
                            <input type="text" id="tpl-title" class="form-control" value="${tpl ? this.escapeHtml(tpl.title) : ''}" placeholder="e.g. Tax Invoice WhatsApp Alert" required>
                        </div>

                        <!-- 3. Dynamic Merge Tags Helper Toolbar -->
                        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; margin-bottom: 18px;">
                            <div style="font-size: 0.78rem; font-weight: 700; color: #475569; margin-bottom: 6px;">
                                <i class="fa-solid fa-wand-magic-sparkles" style="color: #6366f1;"></i> Click to Insert Dynamic Merge Tags:
                            </div>
                            <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                                ${pillsHtml}
                            </div>
                        </div>

                        <!-- CHANNEL SPECIFIC FIELDS -->

                        <!-- WHATSAPP FIELDS CONTAINER -->
                        <div id="channel-fields-whatsapp" style="display: ${currentChannel === 'whatsapp' ? 'block' : 'none'};">
                            <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px; margin-bottom: 14px;">
                                <div>
                                    <label class="form-label" style="font-weight: 600;">Message Type</label>
                                    <select id="tpl-wa-type" class="form-control">
                                        <option value="text" ${(tpl?.whatsapp_message_type || 'text') === 'text' ? 'selected' : ''}>Direct Custom Text</option>
                                        <option value="template" ${tpl?.whatsapp_message_type === 'template' ? 'selected' : ''}>WABA Registered Template</option>
                                    </select>
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">WABA Template Name</label>
                                    <input type="text" id="tpl-wa-name" class="form-control" value="${tpl ? this.escapeHtml(tpl.whatsapp_template_name || '') : ''}" placeholder="e.g. agreement">
                                    <small style="color: #64748b; font-size: 0.74rem;">If using Cloud API registered template</small>
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">Language Code</label>
                                    <input type="text" id="tpl-wa-lang" class="form-control" value="${tpl ? this.escapeHtml(tpl.whatsapp_language || 'en_US') : 'en_US'}">
                                </div>
                            </div>
                            <div style="margin-bottom: 16px;">
                                <label class="form-label" style="font-weight: 600;">WhatsApp Message Body *</label>
                                <textarea id="tpl-wa-body" class="form-control" rows="5" style="font-family: monospace; font-size: 0.88rem;" placeholder="Hello *{{customer_name}}*, greetings from *{{business_name}}*! Your {{document_title}} #{{document_no}} for ₹ {{amount}} is ready. View PDF: {{document_url}}">${tpl ? this.escapeHtml(tpl.sms_content || '') : ''}</textarea>
                            </div>
                        </div>

                        <!-- SMS FIELDS CONTAINER -->
                        <div id="channel-fields-sms" style="display: ${currentChannel === 'sms' ? 'block' : 'none'};">
                            <div style="display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 14px; margin-bottom: 14px;">
                                <div>
                                    <label class="form-label" style="font-weight: 600;">SMS Header *</label>
                                    <input type="text" id="tpl-sms-header" class="form-control" value="${tpl ? this.escapeHtml(tpl.dlt_header || 'KKWMRT') : 'KKWMRT'}" maxlength="6" style="text-transform: uppercase;">
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">DLT Entity ID</label>
                                    <input type="text" id="tpl-sms-entity" class="form-control" value="${tpl ? this.escapeHtml(tpl.dlt_entity_id || '1101524380000028741') : '1101524380000028741'}">
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">DLT Template ID</label>
                                    <input type="text" id="tpl-sms-tid" class="form-control" value="${tpl ? this.escapeHtml(tpl.dlt_template_id || '') : ''}" placeholder="1107...">
                                </div>
                                <div>
                                    <label class="form-label" style="font-weight: 600;">Fast2SMS Msg ID *</label>
                                    <input type="text" id="tpl-sms-f2s-id" class="form-control" value="${tpl ? this.escapeHtml(tpl.fast2sms_message_id || '225497') : '225497'}">
                                </div>
                            </div>
                            <div style="margin-bottom: 16px;">
                                <label class="form-label" style="font-weight: 600;">SMS Content *</label>
                                <textarea id="tpl-sms-body" class="form-control" rows="4" style="font-family: monospace; font-size: 0.88rem;" placeholder="Dear {{customer_name}}, your {{document_no}} of Rs.{{amount}} is ready. View: {{document_url}} - {{business_name}}">${tpl ? this.escapeHtml(tpl.sms_content || '') : ''}</textarea>
                            </div>
                        </div>

                        <!-- EMAIL FIELDS CONTAINER -->
                        <div id="channel-fields-email" style="display: ${currentChannel === 'email' ? 'block' : 'none'};">
                            <div style="margin-bottom: 14px;">
                                <label class="form-label" style="font-weight: 600;">Email Subject Line *</label>
                                <input type="text" id="tpl-email-sub" class="form-control" value="${tpl ? this.escapeHtml(tpl.email_subject || '') : ''}" placeholder="e.g. {{document_title}} #{{document_no}} from {{business_name}}">
                            </div>
                            <div style="margin-bottom: 16px;">
                                <label class="form-label" style="font-weight: 600;">Email HTML / Content *</label>
                                <textarea id="tpl-email-body" class="form-control" rows="7" style="font-family: monospace; font-size: 0.88rem;" placeholder="<p>Dear {{customer_name}},</p><p>Thank you for your business. Please find attached {{document_title}} #{{document_no}}.</p>">${tpl ? this.escapeHtml(tpl.email_content || '') : ''}</textarea>
                            </div>
                        </div>

                        <!-- Active Toggle -->
                        <div style="margin-bottom: 22px; display: flex; align-items: center; gap: 10px;">
                            <input type="checkbox" id="tpl-is-active" ${(!tpl || parseInt(tpl.is_active, 10) === 1) ? 'checked' : ''} style="width: 18px; height: 18px; cursor: pointer;">
                            <label for="tpl-is-active" style="font-weight: 600; cursor: pointer; color: #0f172a;">Active Template (Ready to dispatch automatically on assigned trigger)</label>
                        </div>

                        <!-- Buttons -->
                        <div style="display: flex; justify-content: flex-end; gap: 12px; border-top: 1px solid #e2e8f0; padding-top: 18px;">
                            <button type="button" onclick="document.getElementById('${modalId}').remove()" class="btn btn-outline">
                                Cancel
                            </button>
                            <button type="submit" class="btn btn-primary" style="padding: 10px 28px; font-weight: 700;">
                                💾 Save Template
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    onTemplateChannelChange(channel) {
        document.getElementById('channel-fields-whatsapp').style.display = (channel === 'whatsapp') ? 'block' : 'none';
        document.getElementById('channel-fields-sms').style.display = (channel === 'sms') ? 'block' : 'none';
        document.getElementById('channel-fields-email').style.display = (channel === 'email') ? 'block' : 'none';
    },

    insertMergeTag(tag) {
        const channel = document.getElementById('tpl-channel')?.value || 'whatsapp';
        let targetArea = null;
        if (channel === 'whatsapp') targetArea = document.getElementById('tpl-wa-body');
        else if (channel === 'sms') targetArea = document.getElementById('tpl-sms-body');
        else targetArea = document.getElementById('tpl-email-body');

        if (!targetArea) return;

        const startPos = targetArea.selectionStart;
        const endPos = targetArea.selectionEnd;
        targetArea.value = targetArea.value.substring(0, startPos) + tag + targetArea.value.substring(endPos, targetArea.value.length);
        targetArea.focus();
        targetArea.selectionStart = startPos + tag.length;
        targetArea.selectionEnd = startPos + tag.length;
    },

    async saveCommTemplateModal() {
        const id = document.getElementById('tpl-id')?.value || 0;
        const channel = document.getElementById('tpl-channel')?.value || 'whatsapp';
        const triggerEvent = document.getElementById('tpl-trigger-event')?.value || 'manual';
        const title = document.getElementById('tpl-title')?.value.trim() || '';
        const isActive = document.getElementById('tpl-is-active')?.checked ? 1 : 0;

        if (!title) {
            alert('Please enter a template title.');
            return;
        }

        const fd = new FormData();
        if (id > 0) fd.append('id', id);
        fd.append('channel', channel);
        fd.append('trigger_event', triggerEvent);
        fd.append('title', title);
        fd.append('is_active', isActive);

        if (channel === 'whatsapp') {
            fd.append('whatsapp_message_type', document.getElementById('tpl-wa-type')?.value || 'text');
            fd.append('whatsapp_template_name', document.getElementById('tpl-wa-name')?.value.trim() || '');
            fd.append('whatsapp_language', document.getElementById('tpl-wa-lang')?.value.trim() || 'en_US');
            fd.append('sms_content', document.getElementById('tpl-wa-body')?.value.trim() || '');
        } else if (channel === 'sms') {
            fd.append('dlt_header', document.getElementById('tpl-sms-header')?.value.trim() || 'KKWMRT');
            fd.append('dlt_entity_id', document.getElementById('tpl-sms-entity')?.value.trim() || '');
            fd.append('dlt_template_id', document.getElementById('tpl-sms-tid')?.value.trim() || '');
            fd.append('fast2sms_message_id', document.getElementById('tpl-sms-f2s-id')?.value.trim() || '225497');
            fd.append('sms_content', document.getElementById('tpl-sms-body')?.value.trim() || '');
        } else {
            fd.append('email_subject', document.getElementById('tpl-email-sub')?.value.trim() || '');
            fd.append('email_content', document.getElementById('tpl-email-body')?.value.trim() || '');
        }

        const submitTpl = async (token = '') => {
            if (token) fd.append('admin_security_token', token);
            try {
                const res = await fetch('api/api.php?action=save_communication_template', { method: 'POST', body: fd });
                const json = await res.json();
                if (json.success) {
                    this.showToast(json.message);
                    const modal = document.getElementById('comm-template-modal');
                    if (modal) modal.remove();
                    await this.loadCommTemplatesByChannel(channel);
                } else {
                    alert(json.message);
                }
            } catch (err) {
                alert('Error saving template: ' + err.message);
            }
        };

        if (id > 0) {
            this.requireAdminOtp(`Update Communication Template: ${title}`, submitTpl);
        } else {
            submitTpl();
        }
    },

    async toggleCommTemplate(id, channel) {
        const fd = new FormData();
        fd.append('id', id);
        try {
            const res = await fetch('api/api.php?action=toggle_communication_template', { method: 'POST', body: fd });
            const json = await res.json();
            if (json.success) {
                this.showToast(json.message);
                await this.loadCommTemplatesByChannel(channel);
            } else {
                alert(json.message);
            }
        } catch (err) {
            alert('Toggle error: ' + err.message);
        }
    },

    async deleteCommTemplate(id, channel) {
        this.requireAdminOtp(`Delete ${channel.toUpperCase()} Template #${id}`, async (token) => {
            const fd = new FormData();
            fd.append('id', id);
            fd.append('admin_security_token', token);
            try {
                const res = await fetch('api/api.php?action=delete_communication_template', { method: 'POST', body: fd });
                const json = await res.json();
                if (json.success) {
                    this.showToast('Template deleted successfully.');
                    await this.loadCommTemplatesByChannel(channel);
                } else {
                    alert(json.message);
                }
            } catch (err) {
                alert('Delete error: ' + err.message);
            }
        });
    },

    // -------------------------------------------------------------------
    // TRIGGER AUTOMATIONS MATRIX VIEW
    // -------------------------------------------------------------------

    async loadCommTriggersView() {
        const content = document.getElementById('view-container');
        content.innerHTML = '<div style="padding: 40px; text-align: center;"><i class="fa-solid fa-spinner fa-spin"></i> Loading Trigger Automation Matrix...</div>';

        try {
            const res = await fetch('api/api.php?action=get_communication_templates');
            const json = await res.json();
            const allTemplates = json.success ? (json.data || []) : [];

            const triggers = [
                {
                    id: 'invoice_created',
                    title: 'Tax Invoice Generated',
                    desc: 'Triggered when a Tax Invoice or Bill without GST is created and saved.',
                    icon: 'fa-solid fa-file-invoice',
                    iconColor: '#2563eb',
                    bgColor: '#eff6ff'
                },
                {
                    id: 'quotation_created',
                    title: 'Quotation / Estimate Generated',
                    desc: 'Triggered when a Quotation or Estimate proposal is finalized.',
                    icon: 'fa-solid fa-file-lines',
                    iconColor: '#16a34a',
                    bgColor: '#f0fdf4'
                },
                {
                    id: 'agreement_created',
                    title: 'Digital Agreement Created (E-Sign)',
                    desc: 'Triggered when a Digital Contract is drafted and e-sign link is dispatched.',
                    icon: 'fa-solid fa-file-contract',
                    iconColor: '#9333ea',
                    bgColor: '#faf5ff'
                },
                {
                    id: 'agreement_signed',
                    title: 'Agreement Signed by Client',
                    desc: 'Triggered when customer successfully authenticates OTP and signs document.',
                    icon: 'fa-solid fa-signature',
                    iconColor: '#059669',
                    bgColor: '#ecfdf5'
                },
                {
                    id: 'payment_received',
                    title: 'Payment Received Confirmation',
                    desc: 'Triggered when invoice payment is marked as Paid / Cleared.',
                    icon: 'fa-solid fa-money-bill-check',
                    iconColor: '#d97706',
                    bgColor: '#fffbeb'
                },
                {
                    id: 'payment_reminder',
                    title: 'Payment Due Reminder',
                    desc: 'Triggered when overdue payment reminders are dispatched to client.',
                    icon: 'fa-solid fa-bell',
                    iconColor: '#dc2626',
                    bgColor: '#fef2f2'
                }
            ];

            const rowsHtml = triggers.map(tr => {
                const waTpl = allTemplates.find(t => t.channel === 'whatsapp' && t.trigger_event === tr.id && parseInt(t.is_active, 10) === 1);
                const smsTpl = allTemplates.find(t => t.channel === 'sms' && t.trigger_event === tr.id && parseInt(t.is_active, 10) === 1);
                const emTpl = allTemplates.find(t => t.channel === 'email' && t.trigger_event === tr.id && parseInt(t.is_active, 10) === 1);

                return `
                    <div style="background: white; border-radius: 16px; padding: 22px 26px; margin-bottom: 16px; box-shadow: 0 4px 16px rgba(0,0,0,0.04); border: 1px solid #e2e8f0; display: grid; grid-template-columns: 280px 1fr 1fr 1fr; gap: 20px; align-items: center;">
                        <!-- Trigger Event Info -->
                        <div style="display: flex; align-items: center; gap: 14px;">
                            <span style="background: ${tr.bgColor}; color: ${tr.iconColor}; width: 44px; height: 44px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 1.25rem; flex-shrink: 0;">
                                <i class="${tr.icon}"></i>
                            </span>
                            <div>
                                <h4 style="margin: 0; font-size: 1.05rem; color: #0f172a; font-weight: 700;">${tr.title}</h4>
                                <code style="font-size: 0.76rem; color: #64748b; background: #f1f5f9; padding: 1px 6px; border-radius: 4px;">event: ${tr.id}</code>
                            </div>
                        </div>

                        <!-- WhatsApp Assigned Column -->
                        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                <span style="font-size: 0.78rem; font-weight: 700; color: #16a34a;"><i class="fa-brands fa-whatsapp"></i> WhatsApp</span>
                                ${waTpl ? '<span class="badge badge-success" style="font-size: 0.7rem; padding: 2px 6px;">Active</span>' : '<span class="badge badge-secondary" style="font-size: 0.7rem; padding: 2px 6px;">Unassigned</span>'}
                            </div>
                            ${waTpl ? `
                                <div style="font-size: 0.84rem; font-weight: 600; color: #0f172a; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">
                                    ${this.escapeHtml(waTpl.title)}
                                </div>
                                <div style="margin-top: 6px;">
                                    <button onclick='App.openCommTemplateModal("whatsapp", ${JSON.stringify(waTpl)})' class="btn btn-sm btn-outline" style="padding: 2px 8px; font-size: 0.75rem;">Edit</button>
                                </div>
                            ` : `
                                <div style="font-size: 0.8rem; color: #94a3b8; font-style: italic;">No active template</div>
                                <div style="margin-top: 6px;">
                                    <button onclick='App.openCommTemplateModal("whatsapp", {channel: "whatsapp", trigger_event: "${tr.id}", title: "${tr.title} WhatsApp Alert"})' class="btn btn-sm btn-outline" style="padding: 2px 8px; font-size: 0.75rem; border-color: #22c55e; color: #16a34a;">+ Assign</button>
                                </div>
                            `}
                        </div>

                        <!-- SMS Assigned Column -->
                        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                <span style="font-size: 0.78rem; font-weight: 700; color: #2563eb;"><i class="fa-solid fa-comment-sms"></i> SMS (DLT)</span>
                                ${smsTpl ? '<span class="badge badge-success" style="font-size: 0.7rem; padding: 2px 6px;">Active</span>' : '<span class="badge badge-secondary" style="font-size: 0.7rem; padding: 2px 6px;">Unassigned</span>'}
                            </div>
                            ${smsTpl ? `
                                <div style="font-size: 0.84rem; font-weight: 600; color: #0f172a; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">
                                    ${this.escapeHtml(smsTpl.title)}
                                </div>
                                <div style="margin-top: 6px;">
                                    <button onclick='App.openCommTemplateModal("sms", ${JSON.stringify(smsTpl)})' class="btn btn-sm btn-outline" style="padding: 2px 8px; font-size: 0.75rem;">Edit</button>
                                </div>
                            ` : `
                                <div style="font-size: 0.8rem; color: #94a3b8; font-style: italic;">No active template</div>
                                <div style="margin-top: 6px;">
                                    <button onclick='App.openCommTemplateModal("sms", {channel: "sms", trigger_event: "${tr.id}", title: "${tr.title} SMS Notice"})' class="btn btn-sm btn-outline" style="padding: 2px 8px; font-size: 0.75rem; border-color: #3b82f6; color: #2563eb;">+ Assign</button>
                                </div>
                            `}
                        </div>

                        <!-- Email Assigned Column -->
                        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                <span style="font-size: 0.78rem; font-weight: 700; color: #db2777;"><i class="fa-solid fa-envelope"></i> Email</span>
                                ${emTpl ? '<span class="badge badge-success" style="font-size: 0.7rem; padding: 2px 6px;">Active</span>' : '<span class="badge badge-secondary" style="font-size: 0.7rem; padding: 2px 6px;">Unassigned</span>'}
                            </div>
                            ${emTpl ? `
                                <div style="font-size: 0.84rem; font-weight: 600; color: #0f172a; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">
                                    ${this.escapeHtml(emTpl.title)}
                                </div>
                                <div style="margin-top: 6px;">
                                    <button onclick='App.openCommTemplateModal("email", ${JSON.stringify(emTpl)})' class="btn btn-sm btn-outline" style="padding: 2px 8px; font-size: 0.75rem;">Edit</button>
                                </div>
                            ` : `
                                <div style="font-size: 0.8rem; color: #94a3b8; font-style: italic;">No active template</div>
                                <div style="margin-top: 6px;">
                                    <button onclick='App.openCommTemplateModal("email", {channel: "email", trigger_event: "${tr.id}", title: "${tr.title} Email Notice"})' class="btn btn-sm btn-outline" style="padding: 2px 8px; font-size: 0.75rem; border-color: #ec4899; color: #db2777;">+ Assign</button>
                                </div>
                            `}
                        </div>
                    </div>
                `;
            }).join('');

            const html = `
                <div style="max-width: 1200px; margin: 0 auto; padding-bottom: 50px;">
                    <!-- Navigation Submenu Bar -->
                    <div style="display: flex; gap: 10px; margin-bottom: 20px; flex-wrap: wrap;">
                        <button onclick="App.loadCommApiSettingsView()" class="btn btn-outline" style="border-radius: 10px; font-weight: 600;">
                            <i class="fa-solid fa-key" style="color: #f59e0b;"></i> API & Gateway Keys
                        </button>
                        <button onclick="App.loadCommTemplatesByChannel('whatsapp')" class="btn btn-outline" style="border-radius: 10px; font-weight: 600;">
                            <i class="fa-brands fa-whatsapp" style="color: #22c55e;"></i> WhatsApp Templates
                        </button>
                        <button onclick="App.loadCommTemplatesByChannel('sms')" class="btn btn-outline" style="border-radius: 10px; font-weight: 600;">
                            <i class="fa-solid fa-comment-sms" style="color: #2563eb;"></i> SMS Templates (DLT)
                        </button>
                        <button onclick="App.loadCommTemplatesByChannel('email')" class="btn btn-outline" style="border-radius: 10px; font-weight: 600;">
                            <i class="fa-solid fa-envelope" style="color: #ec4899;"></i> Email Templates
                        </button>
                        <button onclick="App.loadCommTriggersView()" class="btn btn-primary" style="background: #eab308; border-color: #eab308; border-radius: 10px; font-weight: 700;">
                            <i class="fa-solid fa-bolt"></i> Trigger Automations Matrix
                        </button>
                    </div>

                    <!-- Header Banner -->
                    <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: white; padding: 26px 30px; border-radius: 16px; margin-bottom: 24px; box-shadow: 0 8px 20px rgba(0,0,0,0.12); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px;">
                        <div>
                            <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 6px;">
                                <span style="background: rgba(234, 179, 8, 0.2); color: #facc15; width: 40px; height: 40px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; font-size: 1.25rem;">
                                    <i class="fa-solid fa-bolt"></i>
                                </span>
                                <h2 style="margin: 0; font-size: 1.45rem; font-weight: 800; color: #ffffff;">Trigger Operation Automations Matrix</h2>
                            </div>
                            <p style="margin: 0; color: #cbd5e1; font-size: 0.9rem;">
                                Centralized dispatch map: whenever an event occurs in the Billing portal, the active template assigned below is dynamically loaded and sent with zero backend code required.
                            </p>
                        </div>
                    </div>

                    <!-- Triggers Rows -->
                    <div>
                        ${rowsHtml}
                    </div>
                </div>
            `;
            content.innerHTML = html;
        } catch (err) {
            content.innerHTML = `<div class="card-table" style="padding: 24px; color: #ef4444;">Failed to load trigger automations: ${err.message}</div>`;
        }
    }
};

