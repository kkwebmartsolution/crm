<?php
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/Helpers.php';
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>GST Billing & Business Accounting Software</title>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
    <link rel="stylesheet" href="assets/css/style.css?v=<?= filemtime(__DIR__ . '/assets/css/style.css') ?>">
</head>
<body>
    <!-- Enterprise Login Portal -->
    <div id="login-modal" class="modal-overlay login-overlay">
        <div class="login-card">
            <!-- Brand Header -->
            <div class="login-header">
                <div class="login-brand-badge">
                    <i class="fa-solid fa-bolt-lightning"></i>
                </div>
                <h1 class="login-title">Sign In to Enterprise</h1>
                <p class="login-subtitle">GST Billing, e-Invoicing & Accounting Management</p>
            </div>

            <!-- Inline Alert (Hidden by default) -->
            <div id="login-alert" class="login-alert login-alert-error" style="display: none;">
                <i class="fa-solid fa-circle-exclamation"></i>
                <span id="login-alert-msg"></span>
            </div>

            <!-- Sign In Form -->
            <form id="login-form" onsubmit="event.preventDefault(); App.login(document.getElementById('login-email').value, document.getElementById('login-pass').value);" autocomplete="on">
                <div class="login-field">
                    <div class="login-label-row">
                        <label for="login-email" class="login-label">Email Address</label>
                    </div>
                    <div class="login-input-group">
                        <i class="fa-regular fa-envelope login-input-icon"></i>
                        <input type="email" id="login-email" class="login-input" placeholder="name@company.com" autocomplete="username" required>
                    </div>
                </div>

                <div class="login-field">
                    <div class="login-label-row">
                        <label for="login-pass" class="login-label">Password</label>
                    </div>
                    <div class="login-input-group">
                        <i class="fa-solid fa-lock login-input-icon"></i>
                        <input type="password" id="login-pass" class="login-input login-pass-input" placeholder="Enter your password" autocomplete="current-password" required>
                        <button type="button" class="password-toggle-btn" onclick="App.toggleLoginPassword()" title="Show/Hide Password" tabindex="-1">
                            <i class="fa-regular fa-eye" id="login-eye-icon"></i>
                        </button>
                    </div>
                </div>

                <div class="login-meta-row">
                    <label class="login-checkbox-label">
                        <input type="checkbox" id="login-remember" checked>
                        <span>Remember this device</span>
                    </label>
                    <span class="login-ssl-badge">
                        <i class="fa-solid fa-shield-halved"></i> 256-bit SSL
                    </span>
                </div>

                <button type="submit" id="login-submit-btn" class="login-submit-btn">
                    <span>Sign In to Account</span>
                    <i class="fa-solid fa-arrow-right"></i>
                </button>
            </form>
        </div>
    </div>

    <!-- App Shell -->
    <div id="app-shell" style="display: none; width: 100%;">
        <!-- Sidebar Navigation -->
        <aside class="sidebar">
            <div class="sidebar-header">
                <div class="brand-icon-wrapper">
                    <i class="fa-solid fa-bolt-lightning text-accent"></i>
                </div>
                <div style="overflow: hidden; flex: 1;">
                    <span id="business-name-display" class="sidebar-brand" style="font-size: 1.02rem; line-height: 1.2; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; display: block;">GST Enterprise</span>
                    <span id="sidebar-fy-badge" class="badge" style="font-size: 0.68rem; padding: 2px 7px; margin-top: 3px; display: inline-block; background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 4px;">FY 2026-27</span>
                </div>
            </div>
            <ul class="sidebar-menu">
                <li class="menu-item" style="display:none"><a href="#" class="menu-link" data-view="staff_dashboard"><i class="fa-solid fa-chart-pie menu-icon"></i> <span>My Dashboard</span></a></li>
                <li class="menu-item">
                    <a href="#" class="menu-link active" data-view="dashboard">
                        <i class="fa-solid fa-chart-pie menu-icon"></i> <span>Dashboard</span>
                    </a>
                </li>

                <li class="menu-item"><a href="#" class="menu-link" data-view="pipeline"><i class="fa-solid fa-filter menu-icon"></i> <span>Leads & Pipeline</span></a></li>
                <!-- SALES DROPDOWN -->
                <li class="menu-item has-dropdown open">
                    <a href="#" class="menu-link dropdown-toggle" onclick="App.toggleDropdown(event, this)">
                        <span style="display: flex; align-items: center; gap: 10px;">
                            <i class="fa-solid fa-file-invoice-dollar menu-icon"></i> <span>Sales & Billing</span>
                        </span>
                        <i class="fa-solid fa-chevron-down dropdown-arrow"></i>
                    </a>
                    <ul class="submenu">
                        <li><a href="#" class="menu-link" data-view="sales"><i class="fa-solid fa-receipt menu-icon"></i> <span>Sales Invoices</span></a></li>
                        <li><a href="#" class="menu-link" data-view="create_invoice"><i class="fa-solid fa-circle-plus menu-icon"></i> <span>+ Create Tax Invoice</span></a></li>
                        <li><a href="#" class="menu-link" data-view="quotations"><i class="fa-solid fa-file-lines menu-icon"></i> <span>Estimates / Quotations</span></a></li>
                        <li><a href="#" class="menu-link" data-view="create_quotation"><i class="fa-solid fa-file-circle-plus menu-icon"></i> <span>+ Create Quotation</span></a></li>
                        <li><a href="#" class="menu-link" data-view="agreements"><i class="fa-solid fa-file-contract menu-icon"></i> <span>Client Agreements</span></a></li>
                        <li><a href="#" class="menu-link" data-view="create_agreement"><i class="fa-solid fa-file-pen menu-icon"></i> <span>+ Create Agreement</span></a></li>
                        <li><a href="#" class="menu-link" data-view="customers"><i class="fa-solid fa-users menu-icon"></i> <span>Clients & Parties</span></a></li>
                    </ul>
                </li>

                <!-- PURCHASES DROPDOWN -->
                <li class="menu-item has-dropdown">
                    <a href="#" class="menu-link dropdown-toggle" onclick="App.toggleDropdown(event, this)">
                        <span style="display: flex; align-items: center; gap: 10px;">
                            <i class="fa-solid fa-cart-shopping menu-icon"></i> <span>Purchases & Vendors</span>
                        </span>
                        <i class="fa-solid fa-chevron-right dropdown-arrow"></i>
                    </a>
                    <ul class="submenu" style="display: none;">
                        <li><a href="#" class="menu-link" data-view="purchases"><i class="fa-solid fa-bag-shopping menu-icon"></i> <span>Purchases</span></a></li>
                        <li><a href="#" class="menu-link" data-view="suppliers"><i class="fa-solid fa-building-user menu-icon"></i> <span>Suppliers</span></a></li>
                        <li><a href="#" class="menu-link" data-view="products"><i class="fa-solid fa-boxes-stacked menu-icon"></i> <span>Services Catalog</span></a></li>
                    </ul>
                </li>

                <!-- ACCOUNTING DROPDOWN (PRIMARY ACCOUNTING FOR MULTIPLE ACCOUNTS) -->
                <li class="menu-item has-dropdown">
                    <a href="#" class="menu-link dropdown-toggle" onclick="App.toggleDropdown(event, this)">
                        <span style="display: flex; align-items: center; gap: 10px;">
                            <i class="fa-solid fa-wallet menu-icon" style="color: #10b981;"></i> <span>Accounting</span>
                        </span>
                        <i class="fa-solid fa-chevron-right dropdown-arrow"></i>
                    </a>
                    <ul class="submenu" style="display: none;">
                        <li><a href="#" class="menu-link" data-view="accounting_accounts"><i class="fa-solid fa-building-columns menu-icon" style="color: #3b82f6;"></i> <span>Accounts</span></a></li>
                        <li><a href="#" class="menu-link" data-view="accounting_income"><i class="fa-solid fa-circle-arrow-down menu-icon" style="color: #10b981;"></i> <span>Income</span></a></li>
                        <li><a href="#" class="menu-link" data-view="accounting_expenses"><i class="fa-solid fa-circle-arrow-up menu-icon" style="color: #ef4444;"></i> <span>Expenses</span></a></li>
                        <li><a href="#" class="menu-link" data-view="accounting_heads"><i class="fa-solid fa-tags menu-icon" style="color: #8b5cf6;"></i> <span>Income & Expense Heads</span></a></li>
                        <li><a href="#" class="menu-link" data-view="accounting_transactions"><i class="fa-solid fa-receipt menu-icon" style="color: #f59e0b;"></i> <span>Transaction Report</span></a></li>
                        <li><a href="#" class="menu-link" data-view="accounting_partner_report"><i class="fa-solid fa-chart-pie menu-icon" style="color: #0284c7;"></i> <span>Partner & Expense Report</span></a></li>
                        <li><a href="#" class="menu-link" data-view="accounting"><i class="fa-solid fa-chart-line menu-icon" style="color: #8b5cf6;"></i> <span>Financial Statements</span></a></li>
                    </ul>
                </li>

                <!-- GST REPORTS DROPDOWN -->
                <li class="menu-item has-dropdown">
                    <a href="#" class="menu-link dropdown-toggle" onclick="App.toggleDropdown(event, this)">
                        <span style="display: flex; align-items: center; gap: 10px;">
                            <i class="fa-solid fa-building-columns menu-icon"></i> <span>GST Reports</span>
                        </span>
                        <i class="fa-solid fa-chevron-right dropdown-arrow"></i>
                    </a>
                    <ul class="submenu" style="display: none;">
                        <li><a href="#" class="menu-link" data-view="gst_tax_report"><i class="fa-solid fa-chart-column menu-icon"></i> <span>GST Tax Report</span></a></li>
                        <li><a href="#" class="menu-link" data-view="gst_tax_rate_report"><i class="fa-solid fa-chart-line menu-icon"></i> <span>GST Tax Rate Report</span></a></li>
                        <li><a href="#" class="menu-link" data-view="gstr1_report"><i class="fa-solid fa-file-excel menu-icon"></i> <span>GSTR-1 Report</span></a></li>
                        <li><a href="#" class="menu-link" data-view="gstr3b_report"><i class="fa-solid fa-file-invoice menu-icon"></i> <span>GSTR-3B Report</span></a></li>
                        <li><a href="#" class="menu-link" data-view="gstr9_report"><i class="fa-solid fa-building-flag menu-icon"></i> <span>GSTR-9 Annual Return</span></a></li>
                        <li><a href="#" class="menu-link" data-view="hsn_sale_summary_report"><i class="fa-solid fa-box-archive menu-icon"></i> <span>HSN Wise Sale Summary</span></a></li>
                        <li><a href="#" class="menu-link" data-view="gst_advance_report"><i class="fa-solid fa-magnifying-glass-chart menu-icon"></i> <span>Advance GST Verification Report</span></a></li>
                    </ul>
                </li>

                <!-- REPORTS & AUDIT DROPDOWN -->
                <li class="menu-item has-dropdown">
                    <a href="#" class="menu-link dropdown-toggle" onclick="App.toggleDropdown(event, this)">
                        <span style="display: flex; align-items: center; gap: 10px;">
                            <i class="fa-solid fa-file-lines menu-icon"></i> <span>Reports & Payments</span>
                        </span>
                        <i class="fa-solid fa-chevron-right dropdown-arrow"></i>
                    </a>
                    <ul class="submenu" style="display: none;">
                        <li><a href="#" class="menu-link" data-view="payments"><i class="fa-solid fa-credit-card menu-icon"></i> <span>Payments Ledger</span></a></li>
                        <li><a href="#" class="menu-link" data-view="gst_reports"><i class="fa-solid fa-scale-balanced menu-icon"></i> <span>GST Portal & Summary</span></a></li>
                        <li><a href="#" class="menu-link" data-view="audit_logs"><i class="fa-solid fa-shield-halved menu-icon"></i> <span>Audit Logs</span></a></li>
                    </ul>
                </li>

                <!-- COMMUNICATION DROPDOWN -->
                <li class="menu-item has-dropdown">
                    <a href="#" class="menu-link dropdown-toggle" data-view="communication" onclick="App.toggleDropdown(event, this)">
                        <span style="display: flex; align-items: center; gap: 10px;">
                            <i class="fa-solid fa-paper-plane menu-icon"></i> <span>Communication</span>
                        </span>
                        <i class="fa-solid fa-chevron-right dropdown-arrow"></i>
                    </a>
                    <ul class="submenu" style="display: none;">
                        <li><a href="#" class="menu-link" data-view="communication"><i class="fa-solid fa-comments menu-icon"></i> <span>SMS & Email Center</span></a></li>
                        <li><a href="#" class="menu-link" data-view="communication_logs"><i class="fa-solid fa-clock-rotate-left menu-icon"></i> <span>Message Logs</span></a></li>
                        <li><a href="#" class="menu-link" data-view="comm_whatsapp_templates"><i class="fa-brands fa-whatsapp menu-icon" style="color: #22c55e;"></i> <span>WhatsApp Templates</span></a></li>
                        <li><a href="#" class="menu-link" data-view="comm_sms_templates"><i class="fa-solid fa-layer-group menu-icon" style="color: #3b82f6;"></i> <span>DLT SMS Templates</span></a></li>
                        <li><a href="#" class="menu-link" data-view="comm_email_templates"><i class="fa-solid fa-envelope menu-icon" style="color: #ec4899;"></i> <span>Email Templates</span></a></li>
                    </ul>
                </li>

                <!-- SETTINGS & HUB DROPDOWN -->
                <li class="menu-item has-dropdown">
                    <a href="#" class="menu-link dropdown-toggle" onclick="App.toggleDropdown(event, this)">
                        <span style="display: flex; align-items: center; gap: 10px;">
                            <i class="fa-solid fa-sliders menu-icon" style="color: #6366f1;"></i> <span>Settings & Hub</span>
                        </span>
                        <i class="fa-solid fa-chevron-right dropdown-arrow"></i>
                    </a>
                    <ul class="submenu" style="display: none;">
                        <li><a href="#" class="menu-link" data-view="financial_years"><i class="fa-solid fa-calendar-check menu-icon" style="color: #0284c7;"></i> <span>Financial Years & Sessions</span></a></li>
                        <li><a href="#" class="menu-link" data-view="reminder_settings"><i class="fa-brands fa-whatsapp menu-icon"></i> <span>Follow-up Reminder Settings</span></a></li>
                        <li><a href="#" class="menu-link" data-view="comm_api_settings"><i class="fa-solid fa-key menu-icon" style="color: #f59e0b;"></i> <span>API & Gateway Keys</span></a></li>
                        <li><a href="#" class="menu-link" data-view="comm_whatsapp_templates"><i class="fa-brands fa-whatsapp menu-icon" style="color: #22c55e;"></i> <span>WhatsApp Templates</span></a></li>
                        <li><a href="#" class="menu-link" data-view="comm_sms_templates"><i class="fa-solid fa-comment-sms menu-icon" style="color: #3b82f6;"></i> <span>SMS Templates (DLT)</span></a></li>
                        <li><a href="#" class="menu-link" data-view="comm_email_templates"><i class="fa-solid fa-envelope menu-icon" style="color: #ec4899;"></i> <span>Email Templates</span></a></li>
                        <li><a href="#" class="menu-link" data-view="comm_triggers"><i class="fa-solid fa-bolt menu-icon" style="color: #eab308;"></i> <span>Trigger Automations</span></a></li>
                        <li><a href="#" class="menu-link" data-view="settings"><i class="fa-solid fa-gear menu-icon"></i> <span>Invoice & Business Settings</span></a></li>
                        <li><a href="#" class="menu-link" data-view="smtp_setup"><i class="fa-solid fa-envelope-open-text menu-icon"></i> <span>SMTP Email Setup</span></a></li>
                        <li><a href="#" class="menu-link" data-view="change_credentials"><i class="fa-solid fa-user-lock menu-icon" style="color: #ef4444;"></i> <span>Change Username & Password</span></a></li>
                    </ul>
                </li>
            </ul>

            <!-- Sidebar Footer: User & Logout -->
            <div class="sidebar-footer">
                <div class="sidebar-user">
                    <div class="sidebar-avatar">
                        <i class="fa-solid fa-circle-user"></i>
                    </div>
                    <div class="sidebar-user-meta">
                        <span id="user-name-display" class="sidebar-user-name">Administrator</span>
                        <span class="sidebar-user-role">Online</span>
                    </div>
                </div>
                <button class="sidebar-logout-btn" onclick="App.logout()" title="Logout">
                    <i class="fa-solid fa-right-from-bracket"></i>
                </button>
            </div>
        </aside>

        <!-- Main Wrapper -->
        <div class="main-wrapper">
            <main class="content-body">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 12px;">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <h2 id="page-title" style="font-size: 1.5rem; font-weight: 700; color: #0f172a; margin: 0;">DASHBOARD</h2>
                    </div>

                    <!-- Global Financial Year / Session Switcher (like School ERP) -->
                    <div id="global-session-bar" style="display: flex; align-items: center; gap: 8px; background: white; padding: 6px 14px; border-radius: 12px; border: 1.5px solid #e2e8f0; box-shadow: 0 2px 6px rgba(0,0,0,0.04);">
                        <i class="fa-solid fa-graduation-cap" style="color: #2563eb; font-size: 1.05rem;" title="Academic / Financial Session"></i>
                        <span style="font-size: 0.76rem; font-weight: 700; color: #64748b; text-transform: uppercase;">Session:</span>
                        <select id="global-session-selector" onchange="App.switchFinancialYear(this.value)" style="border: 1px solid #cbd5e1; border-radius: 8px; background: #f8fafc; font-weight: 800; font-size: 0.85rem; color: #1e40af; padding: 4px 8px; cursor: pointer; outline: none;">
                            <option value="1">FY 2026-2027</option>
                        </select>
                        <button onclick="App.navigateTo('financial_years')" class="btn btn-outline" style="padding: 4px 8px; font-size: 0.74rem; border-color: #cbd5e1; color: #475569;" title="Manage Financial Years & Sessions">
                            <i class="fa-solid fa-gear"></i> Manage
                        </button>
                    </div>
                </div>
                
                <div id="view-container">
                    <!-- Dynamic View Content Loaded by App.js -->
                </div>
            </main>
        </div>
    </div>

    <!-- Floating ChatGPT AI Assistant Button -->
    <button id="gemini-toggle-btn" style="display:none" onclick="App.toggleGeminiChat()" class="floating-ai-btn" title="ChatGPT AI Assistant">
        <i class="fa-solid fa-robot"></i>
    </button>

    <!-- Header Dropdown ChatGPT AI Chat Box -->
    <div id="gemini-chat-box" style="display: none; width: 390px; height: 510px; background: white; border-radius: 16px; box-shadow: 0 16px 40px rgba(0,0,0,0.22); border: 1px solid #cbd5e1; flex-direction: column; overflow: hidden; position: fixed; bottom: 80px; right: 24px; z-index: 9999;">
        <div style="background: linear-gradient(135deg, #064e3b 0%, #065f46 100%); color: white; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center;">
            <div style="display: flex; align-items: center; gap: 10px;">
                <i class="fa-solid fa-robot" style="font-size: 1.2rem; color: #6ee7b7;"></i>
                <div>
                    <strong style="display: block; font-size: 0.95rem;">ChatGPT CA & Accounts Bot</strong>
                    <span style="font-size: 0.75rem; color: #6ee7b7;">Live Ledger & GST Access (OpenAI Powered)</span>
                </div>
            </div>
            <button onclick="App.toggleGeminiChat()" style="background: none; border: none; color: white; font-size: 1.2rem; cursor: pointer;">&times;</button>
        </div>

        <div id="gemini-chat-messages" style="flex: 1; padding: 14px; overflow-y: auto; background: #f8fafc; display: flex; flex-direction: column; gap: 10px; font-size: 0.88rem;">
            <div style="background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; padding: 10px 12px; border-radius: 10px; max-width: 88%;">
                Hello! I am your <strong>ChatGPT AI CA & Accounts Bot</strong> (powered by OpenAI). I have full real-time access to your sales, GST liability, profit & loss, and client balances! Ask me anything in English, Hindi, or Hinglish.
            </div>
        </div>

        <!-- Quick Suggestions -->
        <div style="padding: 6px 12px; background: #fff; border-top: 1px solid #f1f5f9; display: flex; gap: 6px; overflow-x: auto; white-space: nowrap;">
            <button onclick="App.askGeminiQuick('Summarize GST payable')" class="btn btn-outline" style="padding: 4px 10px; font-size: 0.75rem; border-radius: 12px; display: flex; align-items: center; gap: 6px;"><i class="fa-solid fa-file-invoice" style="color: #10a37f;"></i> GST Summary</button>
            <button onclick="App.askGeminiQuick('What is my Profit and Loss?')" class="btn btn-outline" style="padding: 4px 10px; font-size: 0.75rem; border-radius: 12px; display: flex; align-items: center; gap: 6px;"><i class="fa-solid fa-chart-line" style="color: #10b981;"></i> P&L Health</button>
            <button onclick="App.askGeminiQuick('Who owes me money?')" class="btn btn-outline" style="padding: 4px 10px; font-size: 0.75rem; border-radius: 12px; display: flex; align-items: center; gap: 6px;"><i class="fa-solid fa-wallet" style="color: #f59e0b;"></i> Unpaid Clients</button>
        </div>

        <form onsubmit="event.preventDefault(); App.sendGeminiMessage();" style="padding: 10px; border-top: 1px solid #e2e8f0; display: flex; gap: 8px; background: white;">
            <input type="text" id="gemini-chat-input" class="form-control" placeholder="Ask ChatGPT about GST, Sales, P&L..." style="font-size: 0.85rem;" required>
            <button type="submit" class="btn btn-primary" style="background: #10a37f; border-color: #10a37f; padding: 6px 14px; font-size: 0.85rem; display: flex; align-items: center; gap: 6px;"><i class="fa-solid fa-paper-plane"></i> Send</button>
        </form>
    </div>

    <!-- Custom App Modal Overlay Container -->
    <div id="app-modal-container"></div>

    <script src="assets/js/app.js?v=<?= filemtime(__DIR__ . '/assets/js/app.js') ?>"></script>
    <script src="assets/js/pipeline.js?v=<?= filemtime(__DIR__ . '/assets/js/pipeline.js') ?>"></script>
    <script src="assets/js/reminders.js?v=<?= filemtime(__DIR__ . '/assets/js/reminders.js') ?>"></script>
</body>
</html>
