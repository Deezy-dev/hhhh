// Content script for Fake Camera Extension - Cross-browser compatible  
// Interface isolée pour éviter les conflits CSS

// Use unified browser API (chrome/browser)
const browserAPI = (typeof browser !== 'undefined') ? browser : chrome;

// Authentication state
let authInitialized = false;
let currentUser = null;
let activationStatus = null;
let authService = null;

// Security: Generate random nonce for secure communication (may be updated by service worker)
let COMMUNICATION_NONCE = crypto.randomUUID();

// Track nonce synchronization state
let nonceSynchronized = false;

// FIXED: Enhanced message listener with proper error handling
browserAPI.runtime.onMessage.addListener((message, sender, sendResponse) => {
    try {
        if (message.type === 'FCE_NONCE_UPDATE') {
            console.log('[FCE] Updating nonce from service worker for unified communication');
            COMMUNICATION_NONCE = message.nonce;
            nonceSynchronized = true;
            sendResponse({ success: true, timestamp: Date.now() });
        }
    } catch (error) {
        console.log('[FCE] Error handling runtime message:', error);
        sendResponse({ success: false, error: error.message });
    }
    
    // Return true to indicate we will send a response asynchronously
    return true;
});

// FIXED: Request MAIN world injection with robust error handling and retry logic
function injectScript() {
    const maxRetries = 3;
    const baseDelay = 1000; // 1 second base delay
    
    function attemptInjection(retryCount = 0) {
        try {
            console.log(`[FCE] Requesting MAIN world injection from service worker (attempt ${retryCount + 1}/${maxRetries})`);
            
            // Set up timeout for the request
            const timeoutId = setTimeout(() => {
                console.log('[FCE] Service worker request timed out, trying fallback');
                injectScriptFallback();
            }, 5000); // 5 second timeout
            
            browserAPI.runtime.sendMessage({
                type: 'REQUEST_MAIN_WORLD_INJECTION'
            }, (response) => {
                clearTimeout(timeoutId);
                
                // Check for runtime errors
                if (browserAPI.runtime.lastError) {
                    console.log('[FCE] Runtime error:', browserAPI.runtime.lastError.message);
                    
                    if (retryCount < maxRetries - 1) {
                        // Exponential backoff retry
                        const delay = baseDelay * Math.pow(2, retryCount);
                        console.log(`[FCE] Retrying injection in ${delay}ms`);
                        setTimeout(() => attemptInjection(retryCount + 1), delay);
                        return;
                    } else {
                        console.log('[FCE] Max retries reached, using fallback');
                        injectScriptFallback();
                        return;
                    }
                }
                
                if (response && response.success) {
                    console.log('[FCE] MAIN world injection successful');
                } else {
                    console.log('[FCE] MAIN world injection failed:', response?.error);
                    
                    if (retryCount < maxRetries - 1) {
                        const delay = baseDelay * Math.pow(2, retryCount);
                        setTimeout(() => attemptInjection(retryCount + 1), delay);
                    } else {
                        injectScriptFallback();
                    }
                }
            });
            
        } catch (error) {
            console.log('[FCE] Error requesting injection from service worker:', error);
            
            if (retryCount < maxRetries - 1) {
                const delay = baseDelay * Math.pow(2, retryCount);
                setTimeout(() => attemptInjection(retryCount + 1), delay);
            } else {
                injectScriptFallback();
            }
        }
    }
    
    attemptInjection();
}

// FIXED: CSP-compliant fallback injection (no inline scripts)
function injectScriptFallback() {
    try {
        console.log('[FCE] Service worker injection failed, using CSP-compliant fallback');
        // Only use event-based communication to avoid CSP violations
        setupEventBasedInjection();
    } catch (error) {
        console.log('[FCE] All CSP-compliant injection methods failed:', error);
    }
}

// REMOVED: This function violated CSP by injecting inline scripts
// All script injection now handled by service worker via chrome.scripting API

// REMOVED: This function violated CSP by injecting inline scripts
// Using only CSP-compliant event-based communication

// Event-based injection as final fallback
function setupEventBasedInjection() {
    try {
        // Use CustomEvent as a CSP-safe communication method
        const injectionEvent = new CustomEvent('fce-injection-ready', {
            detail: { nonce: COMMUNICATION_NONCE }
        });
        
        document.dispatchEvent(injectionEvent);
        console.log('[FCE] Event-based injection fallback activated');
    } catch (error) {
        console.log('[FCE] All injection methods exhausted:', error);
    }
}

// OPTIMIZED: Enhanced state management with cleanup tracking
let videoSlots = {
    slot1: { file: null, url: null, name: '', preview: null },
    slot2: { file: null, url: null, name: '', preview: null },
    slot3: { file: null, url: null, name: '', preview: null }
};
let currentActiveSlot = null;
let isActive = false;

// Performance optimization: Track resources for cleanup
const resourceCleanup = {
    intervals: new Set(),
    observers: new Set(),
    timeouts: new Set(),
    blobUrls: new Set()
};

// OPTIMIZED: Automatic cleanup to prevent memory leaks
function scheduleResourceCleanup() {
    // Clean up blob URLs older than 10 minutes
    resourceCleanup.blobUrls.forEach(url => {
        if (url.created && Date.now() - url.created > 600000) {
            URL.revokeObjectURL(url.url);
            resourceCleanup.blobUrls.delete(url);
        }
    });
    
    // Clean up old registry entries
    if (window.fceSlotRegistry) {
        Object.keys(window.fceSlotRegistry).forEach(key => {
            const entry = window.fceSlotRegistry[key];
            if (entry.timestamp && Date.now() - entry.timestamp > 1800000) { // 30 minutes
                delete window.fceSlotRegistry[key];
            }
        });
    }
}

// Run cleanup every 5 minutes
setInterval(scheduleResourceCleanup, 300000);

// Listen for messages from injected script with security validation and error handling
window.addEventListener('message', function(event) {
    try {
        if (event.source !== window) return;
        if (event.origin !== location.origin) return;
        
        // Handle one-time nonce synchronization bootstrap (no nonce validation)
        if (event.data?.type === 'FCE_NONCE_SYNC' && !nonceSynchronized) {
            console.log('[FCE] Bootstrap nonce sync from injected script:', event.data.injectionMethod);
            COMMUNICATION_NONCE = event.data.nonce;
            nonceSynchronized = true;
            return;
        }
        
        // Regular message validation (requires nonce)
        if (!event.data || !event.data.nonce || event.data.nonce !== COMMUNICATION_NONCE) return;
        
        if (event.data.type === 'FAKE_CAMERA_RESPONSE') {
            handleInjectedResponse(event.data);
        }
    } catch (error) {
        console.log('[FCE] Error handling message:', error);
    }
}, false);

// Scoped error isolation for VFS Global hostile environment
function setupHostileEnvironmentProtection() {
    // Only apply protection on VFS Global domains
    const isVFSGlobal = window.location.hostname.includes('vfsglobal.com');
    
    if (!isVFSGlobal) {
        // On other sites, only suppress specific extension-related errors
        window.addEventListener('error', function(event) {
            if (event.message && (
                event.message.includes('Eo.runtime.connect') ||
                event.message.includes('chrome.runtime') && event.message.includes('connect')
            )) {
                console.log('[FCE] Suppressed extension API error:', event.message);
                event.preventDefault();
                return false;
            }
        }, true);
        return;
    }
    
    // Full protection for VFS Global hostile environment
    console.log('[FCE] Activating full hostile environment protection for VFS Global');
    
    window.addEventListener('error', function(event) {
        if (event.message && (
            event.message.includes('chrome.runtime') ||
            event.message.includes('Eo.runtime') ||
            event.message.includes('runtime.connect') ||
            event.message.includes('addListener') ||
            event.message.includes('disconnected port') ||
            event.message.includes('Extension context invalidated')
        )) {
            console.log('[FCE] Suppressed VFS hostile website error:', event.message);
            event.preventDefault();
            return false;
        }
    }, true);
    
    window.addEventListener('unhandledrejection', function(event) {
        if (event.reason && event.reason.message && (
            event.reason.message.includes('chrome.runtime') ||
            event.reason.message.includes('Eo.runtime') ||
            event.reason.message.includes('runtime.connect') ||
            event.reason.message.includes('addListener') ||
            event.reason.message.includes('OverconstrainedError')
        )) {
            console.log('[FCE] Suppressed VFS promise rejection:', event.reason.message);
            event.preventDefault();
            return false;
        }
    }, true);
    
    document.addEventListener('securitypolicyviolation', function(event) {
        console.log('[FCE] VFS CSP violation:', event.violatedDirective);
    }, true);
}

// Initialize hostile environment protection immediately
setupHostileEnvironmentProtection();

function handleInjectedResponse(data) {
    const status = document.getElementById('fce-status');
    if (!status) return;
    
    switch (data.action) {
        case 'ENABLE_SUCCESS':
            updateStatus('success', 'Caméra fake active ✓');
            updateSwitchButtons(true);
            // Enable stop button
            const stopBtn = document.getElementById('fce-stop-fake');
            if (stopBtn) {
                stopBtn.disabled = false;
            }
            break;
        case 'SWITCH_SUCCESS':
            updateStatus('success', `Switched to ${videoSlots[currentActiveSlot].name}`);
            updateActiveSlotUI();
            // Enable stop button
            const stopBtn2 = document.getElementById('fce-stop-fake');
            if (stopBtn2) {
                stopBtn2.disabled = false;
            }
            break;
        case 'DISABLE_SUCCESS':
            updateStatus('info', 'Caméra réelle active');
            updateSwitchButtons(false);
            // Disable stop button
            const stopBtn3 = document.getElementById('fce-stop-fake');
            if (stopBtn3) {
                stopBtn3.disabled = true;
            }
            break;
        case 'INJECTED_READY':
            // Silently handle injection ready
            break;
    }
}

// NO LONGER NEEDED - All UI moved to persistent popup to avoid VFS conflicts
// This function is kept empty for compatibility but does nothing
function createMainPanel() {
    console.log('[FCE] Main panel creation skipped - using popup-only UI for VFS compatibility');
}

// Authentication functions
async function initializeAuth() {
    if (authInitialized) return;
    
    try {
        // Create the AuthService class directly in content script context
        class AuthService {
            constructor() {
                this.apiBaseUrl = 'http://localhost:8000'; // Backend API URL
                this.token = null;
                this.user = null;
                this.isAuthenticated = false;
                this.activationStatus = null;
            }
            
            async loadFromStorage() {
                try {
                    const result = await browserAPI.storage.local.get(['fce_token', 'fce_user']);
                    
                    if (result.fce_token && result.fce_user) {
                        this.token = result.fce_token;
                        this.user = result.fce_user;
                        this.isAuthenticated = true;
                        
                        // Verify token is still valid
                        await this.verifyToken();
                    }
                } catch (error) {
                    console.log('[FCE-Auth] Error loading from storage:', error);
                }
            }
            
            async saveToStorage() {
                try {
                    if (this.token && this.user) {
                        await browserAPI.storage.local.set({
                            fce_token: this.token,
                            fce_user: this.user
                        });
                    }
                } catch (error) {
                    console.log('[FCE-Auth] Error saving to storage:', error);
                }
            }
            
            async clearStorage() {
                try {
                    await browserAPI.storage.local.remove(['fce_token', 'fce_user']);
                    this.token = null;
                    this.user = null;
                    this.isAuthenticated = false;
                    this.activationStatus = null;
                } catch (error) {
                    console.log('[FCE-Auth] Error clearing storage:', error);
                }
            }
            
            async register(email, username, password) {
                try {
                    const response = await fetch(`${this.apiBaseUrl}/auth/register`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ email, username, password })
                    });
                    
                    if (!response.ok) {
                        const error = await response.json();
                        throw new Error(error.detail || 'Registration failed');
                    }
                    
                    const userData = await response.json();
                    return { success: true, user: userData };
                    
                } catch (error) {
                    return { success: false, error: error.message };
                }
            }
            
            async login(email, password) {
                try {
                    const response = await fetch(`${this.apiBaseUrl}/auth/login`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ email, password })
                    });
                    
                    if (!response.ok) {
                        const error = await response.json();
                        throw new Error(error.detail || 'Login failed');
                    }
                    
                    const authData = await response.json();
                    this.token = authData.access_token;
                    
                    // Get user info
                    const userResponse = await fetch(`${this.apiBaseUrl}/auth/me`, {
                        headers: {
                            'Authorization': `Bearer ${this.token}`
                        }
                    });
                    
                    if (userResponse.ok) {
                        this.user = await userResponse.json();
                        this.isAuthenticated = true;
                        await this.saveToStorage();
                        return { success: true, user: this.user };
                    } else {
                        throw new Error('Failed to get user info');
                    }
                    
                } catch (error) {
                    return { success: false, error: error.message };
                }
            }
            
            async logout() {
                await this.clearStorage();
                return { success: true };
            }
            
            async verifyToken() {
                if (!this.token) {
                    this.isAuthenticated = false;
                    return false;
                }
                
                try {
                    const response = await fetch(`${this.apiBaseUrl}/auth/me`, {
                        headers: {
                            'Authorization': `Bearer ${this.token}`
                        }
                    });
                    
                    if (response.ok) {
                        this.user = await response.json();
                        this.isAuthenticated = true;
                        return true;
                    } else {
                        // Token is invalid
                        await this.clearStorage();
                        return false;
                    }
                } catch (error) {
                    console.log('[FCE-Auth] Token verification failed:', error);
                    await this.clearStorage();
                    return false;
                }
            }
            
            async checkActivationStatus() {
                if (!this.isAuthenticated || !this.token) {
                    return { hasActiveToken: false, canUseExtension: false };
                }
                
                try {
                    const response = await fetch(`${this.apiBaseUrl}/activation/status`, {
                        headers: {
                            'Authorization': `Bearer ${this.token}`
                        }
                    });
                    
                    if (response.ok) {
                        this.activationStatus = await response.json();
                        return this.activationStatus;
                    } else {
                        return { hasActiveToken: false, canUseExtension: false };
                    }
                } catch (error) {
                    console.log('[FCE-Auth] Activation check failed:', error);
                    return { hasActiveToken: false, canUseExtension: false };
                }
            }
            
            async requestActivation(browserInfo, deviceInfo) {
                if (!this.isAuthenticated || !this.token) {
                    return { success: false, error: 'Not authenticated' };
                }
                
                try {
                    const response = await fetch(`${this.apiBaseUrl}/activation/request`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${this.token}`
                        },
                        body: JSON.stringify({
                            browser_info: browserInfo,
                            device_info: deviceInfo
                        })
                    });
                    
                    if (response.ok) {
                        const result = await response.json();
                        return { success: true, request: result };
                    } else {
                        const error = await response.json();
                        throw new Error(error.detail || 'Activation request failed');
                    }
                } catch (error) {
                    return { success: false, error: error.message };
                }
            }
            
            async createSubscription() {
                if (!this.isAuthenticated || !this.token) {
                    return { success: false, error: 'Not authenticated' };
                }
                
                try {
                    const response = await fetch(`${this.apiBaseUrl}/subscription/create`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${this.token}`
                        }
                    });
                    
                    if (response.ok) {
                        const result = await response.json();
                        return { success: true, subscription: result };
                    } else {
                        const error = await response.json();
                        throw new Error(error.detail || 'Subscription creation failed');
                    }
                } catch (error) {
                    return { success: false, error: error.message };
                }
            }
            
            canUseExtension() {
                return this.isAuthenticated && 
                       this.activationStatus && 
                       this.activationStatus.hasActiveToken &&
                       this.user && 
                       this.user.subscription_status === 'active';
            }
        }
        
        // Initialize auth service in content script context
        authService = new AuthService();
        await authService.loadFromStorage();
        
        if (authService.isAuthenticated) {
            currentUser = authService.user;
            activationStatus = await authService.checkActivationStatus();
        }
        
        authInitialized = true;
        console.log('[FCE-Auth] Authentication initialized:', { 
            authenticated: authService.isAuthenticated,
            user: currentUser?.email,
            canUse: authService.canUseExtension()
        });
        
    } catch (error) {
        console.log('[FCE-Auth] Authentication initialization failed:', error);
        authInitialized = false;
    }
}

function createAuthPopup() {
    const authPopup = document.createElement('div');
    authPopup.id = 'fce-auth-popup';
    authPopup.className = 'fce-reset';
    authPopup.innerHTML = `
        <div class="fce-popup-content">
            <div class="fce-popup-header">
                <h2 class="fce-popup-title">🔐 Authentification Requise</h2>
                <button class="fce-close-btn" id="fce-close-auth-popup">×</button>
            </div>
            
            <div class="fce-auth-section">
                <div class="fce-auth-tabs">
                    <button class="fce-tab-btn fce-tab-active" data-tab="login">Connexion</button>
                    <button class="fce-tab-btn" data-tab="register">Inscription</button>
                </div>
                
                <!-- Login Form -->
                <div class="fce-auth-form" id="fce-login-form">
                    <div class="fce-form-group">
                        <label>Email:</label>
                        <input type="email" id="fce-login-email" placeholder="votre@email.com" required>
                    </div>
                    <div class="fce-form-group">
                        <label>Mot de passe:</label>
                        <input type="password" id="fce-login-password" placeholder="••••••••" required>
                    </div>
                    <button class="fce-auth-btn" id="fce-login-submit">Se connecter</button>
                </div>
                
                <!-- Register Form -->
                <div class="fce-auth-form fce-hidden" id="fce-register-form">
                    <div class="fce-form-group">
                        <label>Email:</label>
                        <input type="email" id="fce-register-email" placeholder="votre@email.com" required>
                    </div>
                    <div class="fce-form-group">
                        <label>Nom d'utilisateur:</label>
                        <input type="text" id="fce-register-username" placeholder="utilisateur" required>
                    </div>
                    <div class="fce-form-group">
                        <label>Mot de passe:</label>
                        <input type="password" id="fce-register-password" placeholder="••••••••" required>
                    </div>
                    <button class="fce-auth-btn" id="fce-register-submit">S'inscrire</button>
                </div>
                
                <div class="fce-auth-status" id="fce-auth-status"></div>
            </div>
            
            <div class="fce-subscription-info">
                <h3>💳 Abonnement requis</h3>
                <p>Cette extension nécessite un abonnement de <strong>20€/mois</strong> pour fonctionner.</p>
                <p>Après l'inscription, vous pourrez configurer votre abonnement.</p>
            </div>
        </div>
    `;
    
    document.body.appendChild(authPopup);
    setupAuthPopupEvents();
}

function setupAuthPopupEvents() {
    // Tab switching
    document.querySelectorAll('.fce-tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const tab = e.target.dataset.tab;
            
            // Update tab buttons
            document.querySelectorAll('.fce-tab-btn').forEach(b => b.classList.remove('fce-tab-active'));
            e.target.classList.add('fce-tab-active');
            
            // Show/hide forms
            document.getElementById('fce-login-form').classList.toggle('fce-hidden', tab !== 'login');
            document.getElementById('fce-register-form').classList.toggle('fce-hidden', tab !== 'register');
        });
    });
    
    // Login form
    document.getElementById('fce-login-submit').addEventListener('click', async (e) => {
        e.preventDefault();
        const email = document.getElementById('fce-login-email').value;
        const password = document.getElementById('fce-login-password').value;
        const statusDiv = document.getElementById('fce-auth-status');
        
        if (!email || !password) {
            statusDiv.innerHTML = '<div class="fce-error">Veuillez remplir tous les champs</div>';
            return;
        }
        
        statusDiv.innerHTML = '<div class="fce-info">Connexion en cours...</div>';
        
        const result = await authService.login(email, password);
        
        if (result.success) {
            currentUser = result.user;
            statusDiv.innerHTML = '<div class="fce-success">Connexion réussie!</div>';
            
            // Check activation status
            activationStatus = await authService.checkActivationStatus();
            
            // Close auth popup and show main UI
            setTimeout(() => {
                document.getElementById('fce-auth-popup').classList.remove('fce-show');
                updateMainPopupUI();
            }, 1500);
        } else {
            statusDiv.innerHTML = `<div class="fce-error">Erreur: ${result.error}</div>`;
        }
    });
    
    // Register form
    document.getElementById('fce-register-submit').addEventListener('click', async (e) => {
        e.preventDefault();
        const email = document.getElementById('fce-register-email').value;
        const username = document.getElementById('fce-register-username').value;
        const password = document.getElementById('fce-register-password').value;
        const statusDiv = document.getElementById('fce-auth-status');
        
        if (!email || !username || !password) {
            statusDiv.innerHTML = '<div class="fce-error">Veuillez remplir tous les champs</div>';
            return;
        }
        
        statusDiv.innerHTML = '<div class="fce-info">Inscription en cours...</div>';
        
        const result = await authService.register(email, username, password);
        
        if (result.success) {
            statusDiv.innerHTML = '<div class="fce-success">Inscription réussie! Vous pouvez maintenant vous connecter.</div>';
            
            // Switch to login tab
            document.querySelector('[data-tab="login"]').click();
            document.getElementById('fce-login-email').value = email;
        } else {
            statusDiv.innerHTML = `<div class="fce-error">Erreur: ${result.error}</div>`;
        }
    });
    
    // Close button
    document.getElementById('fce-close-auth-popup').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('fce-auth-popup').classList.remove('fce-show');
    });
}

async function updateMainPopupUI() {
    const authCheckDiv = document.getElementById('fce-auth-check');
    const controlSection = document.getElementById('fce-control-section');
    const userInfoDiv = document.getElementById('fce-user-info');
    
    if (!authInitialized) {
        await initializeAuth();
    }
    
    if (!authService.isAuthenticated) {
        authCheckDiv.innerHTML = `
            <div class="fce-auth-required">
                <h3>🔐 Authentification requise</h3>
                <p>Cette extension nécessite un compte et un abonnement actif.</p>
                <button class="fce-auth-btn" id="fce-show-auth">Se connecter / S'inscrire</button>
            </div>
        `;
        
        document.getElementById('fce-show-auth').addEventListener('click', () => {
            if (!document.getElementById('fce-auth-popup')) {
                createAuthPopup();
            }
            document.getElementById('fce-auth-popup').classList.add('fce-show');
        });
        
        controlSection.style.display = 'none';
        return;
    }
    
    // User is authenticated, check activation
    const canUse = authService.canUseExtension();
    
    userInfoDiv.innerHTML = `
        <div class="fce-user-badge">
            <span>👤 ${currentUser.username}</span>
            <button class="fce-logout-btn" id="fce-logout">Déconnexion</button>
        </div>
    `;
    
    document.getElementById('fce-logout').addEventListener('click', async () => {
        await authService.logout();
        currentUser = null;
        activationStatus = null;
        updateMainPopupUI();
    });
    
    if (!canUse) {
        authCheckDiv.innerHTML = `
            <div class="fce-activation-required">
                <h3>📋 Activation requise</h3>
                ${getActivationStatusHTML()}
                <div class="fce-activation-buttons">
                    <button class="fce-auth-btn" id="fce-request-activation">Demander l'activation</button>
                    <button class="fce-auth-btn fce-secondary" id="fce-create-subscription">Gérer l'abonnement</button>
                </div>
            </div>
        `;
        
        // Setup activation buttons
        document.getElementById('fce-request-activation').addEventListener('click', handleActivationRequest);
        document.getElementById('fce-create-subscription').addEventListener('click', handleSubscriptionManagement);
        
        controlSection.style.display = 'none';
        return;
    }
    
    // User can use the extension
    authCheckDiv.innerHTML = `
        <div class="fce-auth-success">
            <div class="fce-status-indicator">✅ Authentifié et activé</div>
            <div class="fce-activation-info">Votre activation expire: ${getActivationExpiryText()}</div>
        </div>
    `;
    
    controlSection.style.display = 'block';
}

function getActivationStatusHTML() {
    if (!activationStatus) {
        return '<p>Statut d\'activation non disponible.</p>';
    }
    
    let html = `<p>Statut de l'abonnement: <strong>${currentUser.subscription_status}</strong></p>`;
    
    if (activationStatus.latest_request) {
        const request = activationStatus.latest_request;
        html += `<p>Dernière demande: <strong>${request.status}</strong> (${new Date(request.created_at).toLocaleDateString()})</p>`;
    } else {
        html += '<p>Aucune demande d\'activation trouvée.</p>';
    }
    
    return html;
}

function getActivationExpiryText() {
    if (activationStatus && activationStatus.token_expires_at) {
        return new Date(activationStatus.token_expires_at).toLocaleDateString('fr-FR');
    }
    return 'Non disponible';
}

async function handleActivationRequest() {
    const statusDiv = document.querySelector('.fce-activation-required');
    
    // Get browser and device info
    const browserInfo = JSON.stringify({
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        language: navigator.language
    });
    
    const deviceInfo = JSON.stringify({
        screen: `${screen.width}x${screen.height}`,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        url: window.location.href
    });
    
    statusDiv.innerHTML += '<div class="fce-info">Envoi de la demande d\'activation...</div>';
    
    const result = await authService.requestActivation(browserInfo, deviceInfo);
    
    if (result.success) {
        statusDiv.innerHTML += '<div class="fce-success">Demande d\'activation envoyée! Elle sera examinée par un administrateur.</div>';
        // Refresh activation status
        activationStatus = await authService.checkActivationStatus();
    } else {
        statusDiv.innerHTML += `<div class="fce-error">Erreur: ${result.error}</div>`;
    }
}

async function handleSubscriptionManagement() {
    const statusDiv = document.querySelector('.fce-activation-required');
    
    statusDiv.innerHTML += '<div class="fce-info">Création de l\'abonnement...</div>';
    
    const result = await authService.createSubscription();
    
    if (result.success) {
        const subscription = result.subscription;
        statusDiv.innerHTML += `
            <div class="fce-success">
                <p>Abonnement créé! Vous allez être redirigé vers Stripe pour finaliser le paiement.</p>
                <a href="https://checkout.stripe.com/pay/${subscription.client_secret}" target="_blank" class="fce-payment-link">
                    Finaliser le paiement (${subscription.client_secret ? '20€/mois' : 'Stripe'})
                </a>
            </div>
        `;
    } else {
        statusDiv.innerHTML += `<div class="fce-error">Erreur: ${result.error}</div>`;
    }
}

// Create comprehensive popup with video management AND switching controls
function createVideoPopup() {
    const popup = document.createElement('div');
    popup.id = 'fce-video-popup';
    popup.className = 'fce-reset';
    popup.innerHTML = `
        <div class="fce-popup-content">
            <div class="fce-popup-header">
                <h2 class="fce-popup-title">🎥 Fake Camera Extension</h2>
                <div class="fce-user-info" id="fce-user-info"></div>
                <button class="fce-close-btn" id="fce-close-popup">×</button>
            </div>
            
            <!-- Authentication Check Section -->
            <div class="fce-auth-check" id="fce-auth-check">
                <div class="fce-auth-loading">🔄 Vérification de l'authentification...</div>
            </div>
            
            <!-- Status and Control Section -->
            <div class="fce-control-section" id="fce-control-section" style="display: none;">
                <div id="fce-status" class="fce-status fce-info">Prêt - Uploadez vos vidéos</div>
                
                <div class="fce-switch-section">
                    <div class="fce-section-title">🎬 Videos Switch</div>
                    <div class="fce-switch-grid">
                        <button class="fce-switch-btn" id="fce-switch-1" data-slot="slot1" disabled>
                            <div class="fce-slot-number">1</div>
                            <div class="fce-slot-name">Vide</div>
                        </button>
                        <button class="fce-switch-btn" id="fce-switch-2" data-slot="slot2" disabled>
                            <div class="fce-slot-number">2</div>
                            <div class="fce-slot-name">Vide</div>
                        </button>
                        <button class="fce-switch-btn" id="fce-switch-3" data-slot="slot3" disabled>
                            <div class="fce-slot-number">3</div>
                            <div class="fce-slot-name">Vide</div>
                        </button>
                    </div>
                    <div class="fce-stop-section">
                        <button class="fce-stop-btn" id="fce-stop-fake" disabled>🛑 Arrêter Fake Camera</button>
                    </div>
                </div>
            </div>
            
            <!-- Video Management Section -->
            <div class="fce-management-section">
                <div class="fce-section-title">📁 Gestion des Vidéos</div>
                <div class="fce-video-slots">
                    <div class="fce-slot-item" data-slot="slot1">
                        <div class="fce-slot-header">
                            <div class="fce-slot-number">1</div>
                            <input type="file" class="fce-slot-upload" id="fce-upload-1" accept="video/*">
                        </div>
                        <div class="fce-slot-info" id="fce-info-1">Slot vide - Choisissez une vidéo</div>
                        <video class="fce-slot-preview" id="fce-preview-1" controls muted></video>
                    </div>
                    
                    <div class="fce-slot-item" data-slot="slot2">
                        <div class="fce-slot-header">
                            <div class="fce-slot-number">2</div>
                            <input type="file" class="fce-slot-upload" id="fce-upload-2" accept="video/*">
                        </div>
                        <div class="fce-slot-info" id="fce-info-2">Slot vide - Choisissez une vidéo</div>
                        <video class="fce-slot-preview" id="fce-preview-2" controls muted></video>
                    </div>
                    
                    <div class="fce-slot-item" data-slot="slot3">
                        <div class="fce-slot-header">
                            <div class="fce-slot-number">3</div>
                            <input type="file" class="fce-slot-upload" id="fce-upload-3" accept="video/*">
                        </div>
                        <div class="fce-slot-info" id="fce-info-3">Slot vide - Choisissez une vidéo</div>
                        <video class="fce-slot-preview" id="fce-preview-3" controls muted></video>
                    </div>
                </div>
            </div>
            
            <!-- Instructions Section -->
            <div class="fce-instructions">
                <strong>💡 Instructions d'utilisation:</strong>
                <ol>
                    <li><strong>Upload:</strong> Sélectionnez vos vidéos dans les slots ci-dessus</li>
                    <li><strong>Switch:</strong> Cliquez sur un bouton numéroté pour activer cette vidéo</li>
                    <li><strong>Stop:</strong> Utilisez le bouton "Arrêter" pour revenir à la vraie caméra</li>
                    <li><strong>Raccourci:</strong> Ctrl+Shift+F pour ouvrir/fermer ce popup</li>
                </ol>
                <div style="margin-top: 10px; padding: 8px; background: rgba(255,255,255,0.1); border-radius: 6px; font-size: 11px;">
                    <strong>⚠️ Compatible VFS Global:</strong> Ce popup reste toujours accessible et n'interfère pas avec le site.
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(popup);
    setupPopupEvents();
}

// FIXED: Consolidated file detection system to prevent infinite loops
function setupConsolidatedFileDetection() {
    // Global debouncing and duplicate prevention system
    const fileProcessingState = {
        lastProcessedFiles: {},
        processingTimeouts: {},
        cooldownPeriods: {},
        DEBOUNCE_DELAY: 300, // 300ms debounce
        COOLDOWN_PERIOD: 2000 // 2 second cooldown per file
    };
    
    ['slot1', 'slot2', 'slot3'].forEach((slotId, index) => {
        const uploadInput = document.getElementById(`fce-upload-${index + 1}`);
        const infoDiv = document.getElementById(`fce-info-${index + 1}`);
        const previewVideo = document.getElementById(`fce-preview-${index + 1}`);
        const slotNumber = index + 1;
        
        if (!uploadInput) return;
        
        // Consolidated debounced handler
        const debouncedHandler = (file, source = 'unknown') => {
            const fileKey = `${slotId}_${file.name}_${file.size}_${file.lastModified}`;
            const now = Date.now();
            
            // Check if we're in cooldown period for this exact file
            if (fileProcessingState.cooldownPeriods[fileKey] && 
                now < fileProcessingState.cooldownPeriods[fileKey]) {
                console.log(`[FCE] File ${file.name} in cooldown period, skipping`);
                return;
            }
            
            // Check if this exact file was already processed recently
            if (fileProcessingState.lastProcessedFiles[fileKey] && 
                now - fileProcessingState.lastProcessedFiles[fileKey] < 1000) {
                console.log(`[FCE] File ${file.name} already processed recently, skipping`);
                return;
            }
            
            // Check if file is already loaded in this slot
            if (videoSlots[slotId].file && 
                videoSlots[slotId].file.name === file.name && 
                videoSlots[slotId].file.size === file.size) {
                console.log(`[FCE] File ${file.name} already loaded in slot ${slotNumber}, skipping`);
                return;
            }
            
            // Clear any existing timeout for this slot
            if (fileProcessingState.processingTimeouts[slotId]) {
                clearTimeout(fileProcessingState.processingTimeouts[slotId]);
            }
            
            // Set new debounced timeout
            fileProcessingState.processingTimeouts[slotId] = setTimeout(() => {
                console.log(`[FCE] Processing file ${file.name} for slot ${slotNumber} (source: ${source})`);
                
                // Mark file as processed
                fileProcessingState.lastProcessedFiles[fileKey] = now;
                fileProcessingState.cooldownPeriods[fileKey] = now + fileProcessingState.COOLDOWN_PERIOD;
                
                // Process the file
                handleVideoUpload(file, slotId, slotNumber, infoDiv, previewVideo);
                
                // Clean up old entries to prevent memory leaks
                cleanupFileProcessingState(fileProcessingState, now);
                
            }, fileProcessingState.DEBOUNCE_DELAY);
        };
        
        // Primary event handlers (most reliable)
        uploadInput.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (file) {
                debouncedHandler(file, 'change-event');
            }
        }, { capture: true });
        
        // Fallback for VFS Global compatibility (less frequent polling)
        let lastFileCheck = null;
        const checkForFileChanges = () => {
            const file = uploadInput.files?.[0];
            if (file) {
                const fileSignature = `${file.name}_${file.size}_${file.lastModified}`;
                if (fileSignature !== lastFileCheck) {
                    lastFileCheck = fileSignature;
                    debouncedHandler(file, 'fallback-poll');
                }
            } else {
                lastFileCheck = null;
            }
        };
        
        // Reduced frequency polling to prevent resource exhaustion
        const pollInterval = setInterval(checkForFileChanges, 3000); // Every 3 seconds instead of 1
        uploadInput._fcePollInterval = pollInterval;
    });
}

// Helper function to clean up old file processing state entries
function cleanupFileProcessingState(state, currentTime) {
    const CLEANUP_AGE = 30000; // 30 seconds
    
    // Clean up old processed files
    for (const [key, timestamp] of Object.entries(state.lastProcessedFiles)) {
        if (currentTime - timestamp > CLEANUP_AGE) {
            delete state.lastProcessedFiles[key];
        }
    }
    
    // Clean up expired cooldown periods
    for (const [key, cooldownEnd] of Object.entries(state.cooldownPeriods)) {
        if (currentTime > cooldownEnd) {
            delete state.cooldownPeriods[key];
        }
    }
}

function setupMainPanelEvents() {
    // NO LONGER NEEDED - All functionality moved to popup
    console.log('[FCE] Main panel events setup skipped - using popup-only UI');
}

function setupPopupEvents() {
    const closeBtn = document.getElementById('fce-close-popup');
    const popup = document.getElementById('fce-video-popup');
    
    const closePopup = (e) => {
        e?.preventDefault?.();
        e?.stopPropagation?.();
        popup.classList.remove('fce-show');
        
        // FIXED: Clean up polling intervals to prevent memory leaks
        ['fce-upload-1', 'fce-upload-2', 'fce-upload-3'].forEach(id => {
            const input = document.getElementById(id);
            if (input && input._fcePollInterval) {
                clearInterval(input._fcePollInterval);
                input._fcePollInterval = null;
            }
        });
    };
    
    const openPopup = (e) => {
        e?.preventDefault?.();
        e?.stopPropagation?.();
        popup.classList.add('fce-show');
    };
    
    // Toggle popup function
    const togglePopup = () => {
        if (popup.classList.contains('fce-show')) {
            closePopup();
        } else {
            openPopup();
        }
    };
    
    // Global keyboard shortcut: Ctrl+Shift+F
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.shiftKey && e.key === 'F') {
            e.preventDefault();
            e.stopPropagation();
            togglePopup();
            console.log('[FCE] Popup toggled via keyboard shortcut');
        } else if (e.key === 'Escape' && popup.classList.contains('fce-show')) {
            closePopup(e);
        }
    }, { capture: true });
    
    // Close button handlers
    closeBtn.addEventListener('click', closePopup, { capture: true });
    closeBtn.addEventListener('mousedown', closePopup, { capture: true });
    closeBtn.addEventListener('touchstart', closePopup, { capture: true, passive: false });
    
    // Close on backdrop click
    popup.addEventListener('click', (e) => {
        if (e.target === popup) {
            closePopup(e);
        }
    }, { capture: true });
    
    // Switch buttons event handlers (moved from main panel)
    ['slot1', 'slot2', 'slot3'].forEach((slotId, index) => {
        const switchBtn = document.getElementById(`fce-switch-${index + 1}`);
        const switchAction = (e) => {
            e?.preventDefault?.();
            e?.stopPropagation?.();
            e?.stopImmediatePropagation?.();
            if (videoSlots[slotId].url) {
                selectAndSwitchVideo(slotId, index + 1);
            }
        };
        
        // Multiple event types for VFS compatibility
        switchBtn.addEventListener('click', switchAction, { capture: true });
        switchBtn.addEventListener('mousedown', switchAction, { capture: true });
        switchBtn.addEventListener('touchstart', switchAction, { capture: true, passive: false });
        switchBtn.addEventListener('pointerdown', switchAction, { capture: true });
    });
    
    // Stop button handler
    const stopBtn = document.getElementById('fce-stop-fake');
    const stopAction = (e) => {
        e?.preventDefault?.();
        e?.stopPropagation?.();
        stopFakeCamera();
    };
    
    stopBtn.addEventListener('click', stopAction, { capture: true });
    stopBtn.addEventListener('mousedown', stopAction, { capture: true });
    stopBtn.addEventListener('touchstart', stopAction, { capture: true, passive: false });
    
    // FIXED: Consolidated file detection system with proper debouncing to prevent infinite loops
    setupConsolidatedFileDetection();
}

// FIXED: Guaranteed button update system that bypasses Angular interference
function updateSwitchButtonForVFS(slotNumber, fileName) {
    if (!fileName) return;
    
    console.log(`[FCE] ENHANCED updateSwitchButtonForVFS called for slot ${slotNumber}:`, fileName);
    
    // Global registry for persistence
    if (!window.fceSlotRegistry) {
        window.fceSlotRegistry = {};
    }
    
    const slotId = `slot${slotNumber}`;
    const shortName = fileName.length > 12 ? fileName.substring(0, 10) + '..' : fileName;
    
    // Store in registry with enhanced tracking
    window.fceSlotRegistry[slotId] = {
        slotNumber,
        fileName,
        shortName,
        timestamp: Date.now(),
        updateAttempts: (window.fceSlotRegistry[slotId]?.updateAttempts || 0) + 1
    };
    
    console.log(`[FCE] Enhanced registry entry:`, window.fceSlotRegistry[slotId]);
    
    // Multiple update strategies for maximum reliability
    guaranteedButtonUpdate(slotNumber, shortName, fileName);
}

// FIXED: Guaranteed button update system with multiple fallback strategies
function guaranteedButtonUpdate(slotNumber, shortName, fileName) {
    console.log(`[FCE] GUARANTEED button update initiated for slot ${slotNumber}: ${shortName}`);
    
    const strategies = [
        () => directDOMUpdate(slotNumber, shortName),
        () => forceVisibilityUpdate(slotNumber, shortName), 
        () => replaceButtonElement(slotNumber, shortName),
        () => createNewButtonIfNeeded(slotNumber, shortName)
    ];
    
    // Execute all strategies with delays for maximum reliability
    strategies.forEach((strategy, index) => {
        setTimeout(() => {
            try {
                strategy();
                verifyButtonUpdate(slotNumber, shortName, index + 1);
            } catch (error) {
                console.log(`[FCE] Strategy ${index + 1} failed:`, error);
            }
        }, index * 100); // Stagger execution
    });
    
    // Final verification with MutationObserver protection
    setTimeout(() => {
        installPermanentButtonProtection(slotNumber, shortName, fileName);
    }, 500);
}

// Strategy 1: Direct DOM update with forced styling
function directDOMUpdate(slotNumber, shortName) {
    const button = document.getElementById(`fce-switch-${slotNumber}`);
    if (!button) return false;
    
    const nameDiv = button.querySelector('.fce-slot-name');
    if (!nameDiv) return false;
    
    // Force update with anti-Angular protection
    nameDiv.textContent = shortName;
    nameDiv.setAttribute('data-fce-protected', 'true');
    nameDiv.setAttribute('data-original-text', shortName);
    
    // Apply forced styling that Angular can't override
    nameDiv.style.setProperty('color', '#ffffff', 'important');
    nameDiv.style.setProperty('opacity', '1', 'important');
    nameDiv.style.setProperty('visibility', 'visible', 'important');
    nameDiv.style.setProperty('display', 'block', 'important');
    
    button.disabled = false;
    button.classList.add('fce-has-video');
    button.style.setProperty('opacity', '1', 'important');
    
    console.log(`[FCE] Direct DOM update applied to slot ${slotNumber}`);
    return true;
}

// Strategy 2: Force visibility with aggressive styling
function forceVisibilityUpdate(slotNumber, shortName) {
    const button = document.getElementById(`fce-switch-${slotNumber}`);
    if (!button) return false;
    
    // Create a new text node and replace content
    const nameDiv = button.querySelector('.fce-slot-name');
    if (nameDiv) {
        // Clear and rebuild content
        nameDiv.innerHTML = '';
        const textNode = document.createTextNode(shortName);
        nameDiv.appendChild(textNode);
        
        // Apply ultra-aggressive styling
        const forceStyles = {
            'color': '#ffffff !important',
            'background-color': 'rgba(0,0,0,0.3) !important',
            'padding': '2px !important',
            'border-radius': '2px !important',
            'font-size': '8px !important',
            'font-weight': 'bold !important',
            'text-align': 'center !important',
            'opacity': '1 !important',
            'visibility': 'visible !important',
            'display': 'block !important',
            'position': 'relative !important',
            'z-index': '10000 !important'
        };
        
        Object.entries(forceStyles).forEach(([prop, value]) => {
            nameDiv.style.setProperty(prop.replace('!important', ''), value.replace(' !important', ''), 'important');
        });
    }
    
    console.log(`[FCE] Force visibility update applied to slot ${slotNumber}`);
    return true;
}

// Strategy 3: Replace entire button element
function replaceButtonElement(slotNumber, shortName) {
    const oldButton = document.getElementById(`fce-switch-${slotNumber}`);
    if (!oldButton) return false;
    
    const parent = oldButton.parentElement;
    if (!parent) return false;
    
    // Create completely new button element
    const newButton = document.createElement('button');
    newButton.id = `fce-switch-${slotNumber}`;
    newButton.className = 'fce-switch-btn fce-has-video';
    newButton.setAttribute('data-slot', `slot${slotNumber}`);
    
    // Add number div
    const numberDiv = document.createElement('div');
    numberDiv.className = 'fce-slot-number';
    numberDiv.textContent = slotNumber.toString();
    
    // Add name div with protection
    const nameDiv = document.createElement('div');
    nameDiv.className = 'fce-slot-name';
    nameDiv.textContent = shortName;
    nameDiv.setAttribute('data-fce-protected', 'true');
    
    newButton.appendChild(numberDiv);
    newButton.appendChild(nameDiv);
    
    // Apply comprehensive styling
    newButton.style.cssText = `
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%) !important;
        color: white !important;
        border: none !important;
        width: 50px !important;
        height: 40px !important;
        border-radius: 8px !important;
        cursor: pointer !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: center !important;
        opacity: 1 !important;
        pointer-events: auto !important;
    `;
    
    // Replace old button
    parent.replaceChild(newButton, oldButton);
    
    // Add event listeners
    addEventListenersToSwitchButton(newButton, `slot${slotNumber}`, slotNumber);
    
    console.log(`[FCE] Button element replaced for slot ${slotNumber}`);
    return true;
}

// Strategy 4: Create new button if none exists
function createNewButtonIfNeeded(slotNumber, shortName) {
    let button = document.getElementById(`fce-switch-${slotNumber}`);
    if (button) return true; // Button exists, no need to create
    
    const panel = document.getElementById('fce-main-panel');
    const switchGrid = panel?.querySelector('.fce-switch-grid');
    if (!switchGrid) return false;
    
    // Create new button from scratch
    button = document.createElement('button');
    button.id = `fce-switch-${slotNumber}`;
    button.className = 'fce-switch-btn fce-has-video';
    button.setAttribute('data-slot', `slot${slotNumber}`);
    
    const numberDiv = document.createElement('div');
    numberDiv.className = 'fce-slot-number';
    numberDiv.textContent = slotNumber.toString();
    
    const nameDiv = document.createElement('div');
    nameDiv.className = 'fce-slot-name';
    nameDiv.textContent = shortName;
    
    button.appendChild(numberDiv);
    button.appendChild(nameDiv);
    
    switchGrid.appendChild(button);
    addEventListenersToSwitchButton(button, `slot${slotNumber}`, slotNumber);
    
    console.log(`[FCE] New button created for slot ${slotNumber}`);
    return true;
}

// Verify button update was successful
function verifyButtonUpdate(slotNumber, expectedText, strategyNum) {
    const button = document.getElementById(`fce-switch-${slotNumber}`);
    const nameDiv = button?.querySelector('.fce-slot-name');
    
    if (nameDiv && nameDiv.textContent.trim() === expectedText) {
        console.log(`[FCE] Strategy ${strategyNum} SUCCESS: Button ${slotNumber} shows "${expectedText}"`);
        return true;
    } else {
        console.log(`[FCE] Strategy ${strategyNum} FAILED: Button ${slotNumber} shows "${nameDiv?.textContent}" instead of "${expectedText}"`);
        return false;
    }
}

// Install permanent protection against Angular interference
function installPermanentButtonProtection(slotNumber, shortName, fullFileName) {
    const button = document.getElementById(`fce-switch-${slotNumber}`);
    if (!button) return;
    
    const nameDiv = button.querySelector('.fce-slot-name');
    if (!nameDiv) return;
    
    // Create MutationObserver to watch for Angular interference
    const protectionObserver = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            if (mutation.type === 'childList' || mutation.type === 'characterData') {
                const currentText = nameDiv.textContent;
                if (currentText !== shortName && currentText.trim() !== shortName.trim()) {
                    console.log(`[FCE] PROTECTION: Angular interference detected! Restoring "${shortName}"`);
                    nameDiv.textContent = shortName;
                    
                    // Reapply forced styling
                    nameDiv.style.setProperty('color', '#ffffff', 'important');
                    nameDiv.style.setProperty('opacity', '1', 'important');
                    nameDiv.style.setProperty('visibility', 'visible', 'important');
                }
            }
            
            if (mutation.type === 'attributes' && mutation.attributeName === 'style') {
                // Angular tried to modify styles, restore them
                nameDiv.style.setProperty('color', '#ffffff', 'important');
                nameDiv.style.setProperty('opacity', '1', 'important');
                nameDiv.style.setProperty('visibility', 'visible', 'important');
            }
        });
    });
    
    // Start watching for interference
    protectionObserver.observe(nameDiv, {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class']
    });
    
    // Store observer for cleanup
    nameDiv._fceProtectionObserver = protectionObserver;
    
    console.log(`[FCE] Permanent protection installed for slot ${slotNumber}`);
}

// ENHANCED: Legacy function now uses guaranteed update system
function ensureButtonShowsFileName(slotNumber, fileName) {
    console.log(`[FCE] LEGACY ensureButtonShowsFileName redirecting to guaranteed system for slot ${slotNumber}:`, fileName);
    
    const shortName = fileName.length > 12 ? fileName.substring(0, 10) + '..' : fileName;
    guaranteedButtonUpdate(slotNumber, shortName, fileName);
}

// Créer un bouton complètement nouveau résistant à Angular
function replaceButtonWithAntiAngularVersion(slotNumber, fileName) {
    const panel = document.getElementById('fce-main-panel');
    let switchGrid = panel?.querySelector('.fce-switch-grid');
    
    // Si le grid n'existe pas, tenter de le recréer
    if (!switchGrid && panel) {
        const content = panel.querySelector('.fce-content');
        if (content) {
            const switchSection = document.createElement('div');
            switchSection.className = 'fce-switch-section';
            switchSection.innerHTML = `
                <div class="fce-section-title">Videos Switch</div>
                <div class="fce-switch-grid"></div>
            `;
            // Insérer avant le status si possible
            const statusElement = content.querySelector('.fce-status');
            if (statusElement) {
                content.insertBefore(switchSection, statusElement);
            } else {
                content.appendChild(switchSection);
            }
            switchGrid = panel.querySelector('.fce-switch-grid');
        }
    }
    
    // Si toujours pas de grid, fallback vers la recréation complète
    if (!switchGrid) {
        setTimeout(() => recreateSwitchButton(slotNumber, fileName), 100);
        return;
    }
    
    // Trouver l'ancien bouton (sans le supprimer encore)
    const oldButton = switchGrid.querySelector(`#fce-switch-${slotNumber}`) ||
                     switchGrid.querySelector(`[data-slot="slot${slotNumber}"]`);
    
    // Créer un nouveau bouton avec createElement (plus robuste qu'innerHTML)
    const newButton = document.createElement('button');
    newButton.id = `fce-switch-${slotNumber}`;
    newButton.className = 'fce-switch-btn fce-active-btn';
    newButton.setAttribute('data-slot', `slot${slotNumber}`);
    newButton.type = 'button';
    
    // Créer les éléments internes avec createElement
    const numberDiv = document.createElement('div');
    numberDiv.className = 'fce-slot-number';
    numberDiv.textContent = slotNumber.toString();
    
    const nameDiv = document.createElement('div');
    nameDiv.className = 'fce-slot-name';
    nameDiv.textContent = fileName;
    
    // Assembler le bouton
    newButton.appendChild(numberDiv);
    newButton.appendChild(nameDiv);
    
    // Appliquer des styles en force avec !important
    applyAntiAngularStyles(newButton);
    
    // Attacher l'event listener immédiatement avec protection maximum
    const clickHandler = (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        selectAndSwitchVideo(`slot${slotNumber}`, slotNumber);
    };
    
    newButton.addEventListener('click', clickHandler, { passive: false, capture: true });
    newButton.addEventListener('pointerdown', clickHandler, { passive: false, capture: true });
    newButton.addEventListener('mousedown', clickHandler, { passive: false, capture: true });
    newButton.addEventListener('touchstart', clickHandler, { passive: false, capture: true });
    
    // Insérer/remplacer à la bonne position dans le grid
    if (oldButton) {
        // Nettoyer les anciens watchers avant remplacement
        if (oldButton._fceProtection) {
            oldButton._fceProtection.protectionObserver?.disconnect();
            clearInterval(oldButton._fceProtection.maintenanceInterval);
        }
        // Remplacer directement l'ancien bouton
        switchGrid.replaceChild(newButton, oldButton);
    } else {
        // Pas d'ancien bouton, insérer à la position correcte
        const referenceChild = switchGrid.children[slotNumber - 1] || null;
        switchGrid.insertBefore(newButton, referenceChild);
    }
    
    // Protéger le bouton contre les modifications Angular
    protectElementFromAngular(newButton);
    
    // Installer la surveillance continue du contenu du bouton
    installButtonContentWatcher(newButton, slotNumber, fileName);
    
    // Installer aussi un observer sur le parent pour détecter si le grid/panel disparaît
    installGridAndPanelWatcher(slotNumber, fileName);
}

// Appliquer des styles CSS en force pour contrer Angular
function applyAntiAngularStyles(button) {
    // Styles directement sur l'élément avec !important via style.setProperty
    const styles = {
        'pointer-events': 'auto',
        'display': 'flex',
        'opacity': '1',
        'visibility': 'visible',
        'background': 'linear-gradient(135deg, #4CAF50, #45a049)',
        'color': 'white',
        'border': 'none',
        'border-radius': '8px',
        'padding': '12px',
        'cursor': 'pointer',
        'font-family': 'system-ui, -apple-system, sans-serif',
        'font-size': '14px',
        'font-weight': '500',
        'text-align': 'center',
        'transition': 'all 0.2s ease',
        'min-height': '60px',
        'flex-direction': 'column',
        'align-items': 'center',
        'justify-content': 'center',
        'gap': '4px',
        'position': 'relative',
        'z-index': '999999'
    };
    
    Object.entries(styles).forEach(([prop, value]) => {
        button.style.setProperty(prop, value, 'important');
    });
    
    // Styles pour les éléments enfants
    const numberDiv = button.querySelector('.fce-slot-number');
    const nameDiv = button.querySelector('.fce-slot-name');
    
    if (numberDiv) {
        numberDiv.style.setProperty('font-weight', 'bold', 'important');
        numberDiv.style.setProperty('font-size', '16px', 'important');
        numberDiv.style.setProperty('color', 'white', 'important');
        numberDiv.style.setProperty('margin', '0', 'important');
        numberDiv.style.setProperty('padding', '0', 'important');
    }
    
    if (nameDiv) {
        nameDiv.style.setProperty('font-size', '12px', 'important');
        nameDiv.style.setProperty('color', 'rgba(255,255,255,0.9)', 'important');
        nameDiv.style.setProperty('margin', '0', 'important');
        nameDiv.style.setProperty('padding', '0', 'important');
        nameDiv.style.setProperty('text-overflow', 'ellipsis', 'important');
        nameDiv.style.setProperty('overflow', 'hidden', 'important');
        nameDiv.style.setProperty('white-space', 'nowrap', 'important');
        nameDiv.style.setProperty('max-width', '100px', 'important');
    }
}

// Protéger un élément contre les modifications Angular
function protectElementFromAngular(element) {
    // Observer et restaurer immédiatement toute modification
    const protectionObserver = new MutationObserver((mutations) => {
        mutations.forEach(mutation => {
            if (mutation.type === 'attributes') {
                const attrName = mutation.attributeName;
                
                // Restaurer les attributs essentiels s'ils sont modifiés
                if (attrName === 'class' && !element.className.includes('fce-active-btn')) {
                    element.className = 'fce-switch-btn fce-active-btn';
                }
                
                if (attrName === 'style') {
                    // Re-appliquer nos styles
                    requestAnimationFrame(() => applyAntiAngularStyles(element));
                }
                
                if (attrName === 'disabled' && element.hasAttribute('disabled')) {
                    element.removeAttribute('disabled');
                }
            }
            
            // Protéger contre la suppression du contenu
            if (mutation.type === 'childList' && mutation.removedNodes.length > 0) {
                const numberDiv = element.querySelector('.fce-slot-number');
                const nameDiv = element.querySelector('.fce-slot-name');
                
                if (!numberDiv || !nameDiv) {
                    // Reconstruire le contenu
                    const slotNumber = element.id.split('-').pop();
                    const slotInfo = window.fceSlotRegistry[`slot${slotNumber}`];
                    if (slotInfo) {
                        element.innerHTML = '';
                        
                        const newNumberDiv = document.createElement('div');
                        newNumberDiv.className = 'fce-slot-number';
                        newNumberDiv.textContent = slotNumber;
                        
                        const newNameDiv = document.createElement('div');
                        newNameDiv.className = 'fce-slot-name';
                        newNameDiv.textContent = slotInfo.shortName;
                        
                        element.appendChild(newNumberDiv);
                        element.appendChild(newNameDiv);
                        
                        applyAntiAngularStyles(element);
                    }
                }
            }
        });
    });
    
    protectionObserver.observe(element, {
        attributes: true,
        childList: true,
        subtree: true
    });
    
    // Vérification périodique pour maintenir l'intégrité
    const maintenanceInterval = setInterval(() => {
        if (!document.contains(element)) {
            // Élément supprimé par Angular, tenter de le recréer
            const slotNumber = element.id.split('-').pop();
            const slotInfo = window.fceSlotRegistry[`slot${slotNumber}`];
            if (slotInfo) {
                replaceButtonWithAntiAngularVersion(parseInt(slotNumber), slotInfo.shortName);
            }
            protectionObserver.disconnect();
            clearInterval(maintenanceInterval);
            return;
        }
        
        // Vérifier et corriger si nécessaire
        if (element.hasAttribute('disabled')) {
            element.removeAttribute('disabled');
        }
        
        if (!element.className.includes('fce-active-btn')) {
            element.className = 'fce-switch-btn fce-active-btn';
        }
        
        // Re-appliquer les styles si nécessaires
        if (element.style.opacity !== '1') {
            applyAntiAngularStyles(element);
        }
    }, 1000);
    
    // Stocker les références pour nettoyage
    element._fceProtection = { protectionObserver, maintenanceInterval };
}

// Observer le grid et le panel pour détecter leurs suppressions par Angular
function installGridAndPanelWatcher(slotNumber, fileName) {
    const watcherKey = `gridWatcher_slot${slotNumber}`;
    
    // Éviter les doublons
    if (window[watcherKey]) {
        window[watcherKey].disconnect();
    }
    
    // Observer les changements sur le body pour capturer les suppressions de panel/grid
    const gridWatcher = new MutationObserver((mutations) => {
        mutations.forEach(mutation => {
            if (mutation.type === 'childList' && mutation.removedNodes.length > 0) {
                // Vérifier si notre grid ou panel a été supprimé
                const panel = document.getElementById('fce-main-panel');
                const switchGrid = panel?.querySelector('.fce-switch-grid');
                const ourButton = document.getElementById(`fce-switch-${slotNumber}`);
                
                // Si le panel, le grid ou notre bouton ont disparu, les recréer
                if (!panel) {
                    // Panel complètement disparu
                    setTimeout(() => {
                        createMainPanel();
                        replaceButtonWithAntiAngularVersion(slotNumber, fileName);
                    }, 100);
                } else if (!switchGrid) {
                    // Grid disparu mais panel existe
                    setTimeout(() => replaceButtonWithAntiAngularVersion(slotNumber, fileName), 100);
                } else if (!ourButton) {
                    // Bouton spécifique disparu
                    setTimeout(() => replaceButtonWithAntiAngularVersion(slotNumber, fileName), 100);
                }
            }
        });
    });
    
    // Observer tout le document pour capturer toutes les suppressions
    gridWatcher.observe(document.body, {
        childList: true,
        subtree: true
    });
    
    // Stocker globalement pour pouvoir nettoyer
    window[watcherKey] = gridWatcher;
    
    // Auto-nettoyage après 10 minutes (éviter l'accumulation)
    setTimeout(() => {
        if (window[watcherKey]) {
            window[watcherKey].disconnect();
            delete window[watcherKey];
        }
    }, 600000);
}

// Fonction pour effectuer la mise à jour du bouton de manière robuste
function performButtonUpdate(switchBtn, fileName) {
    if (!switchBtn) return false;
    
    try {
        // Contourner les protections d'Angular
        const originalStyle = switchBtn.style.cssText;
        const originalClass = switchBtn.className;
        
        // Forcer la mise à jour même si Angular interfère
        requestAnimationFrame(() => {
            try {
                // Activation du bouton avec méthodes multiples
                switchBtn.disabled = false;
                switchBtn.removeAttribute('disabled');
                switchBtn.setAttribute('data-enabled', 'true');
                switchBtn.setAttribute('data-updated', Date.now().toString());
                
                // Mise à jour du nom avec stratégies multiples
                let nameDiv = findSlotNameDiv(switchBtn);
                
                if (nameDiv) {
                    // Techniques multiples pour contourner Angular (sécurisé)
                    nameDiv.textContent = fileName;
                    nameDiv.innerText = fileName;
                    nameDiv.setAttribute('data-name', fileName);
                    
                    // Forcer le re-render
                    nameDiv.style.display = 'none';
                    nameDiv.offsetHeight; // Force reflow
                    nameDiv.style.display = '';
                } else {
                    // Si pas de nameDiv, en créer un
                    createSlotNameDiv(switchBtn, fileName);
                }
                
                // Forcer l'activation visuelle
                switchBtn.style.setProperty('opacity', '1', 'important');
                switchBtn.style.setProperty('pointer-events', 'auto', 'important');
                switchBtn.classList.remove('fce-disabled', 'disabled');
                switchBtn.classList.add('fce-enabled', 'active');
                
                // Trigger d'événement personnalisé pour forcer Angular à reconnaître
                switchBtn.dispatchEvent(new CustomEvent('fce-updated', {
                    detail: { fileName, slotNumber: switchBtn.id.split('-').pop() },
                    bubbles: false
                }));
                
            } catch (innerE) {}
        });
        
        return true;
    } catch (e) {
        return false;
    }
}

// Trouver la div du nom avec stratégies multiples
function findSlotNameDiv(switchBtn) {
    const strategies = [
        () => switchBtn.querySelector('.fce-slot-name'),
        () => {
            const children = Array.from(switchBtn.children);
            return children.find(child => 
                child.classList.contains('fce-slot-name') ||
                child.className.includes('fce-slot-name')
            );
        },
        () => {
            // Chercher par pattern dans le texte ou classe partielle
            const children = Array.from(switchBtn.querySelectorAll('div'));
            return children.find(div => 
                div.classList.toString().includes('name') ||
                div.classList.toString().includes('slot')
            );
        }
    ];
    
    for (const strategy of strategies) {
        try {
            const result = strategy();
            if (result) return result;
        } catch (e) {}
    }
    return null;
}

// Créer une div de nom si elle n'existe pas
function createSlotNameDiv(switchBtn, fileName) {
    try {
        const nameDiv = document.createElement('div');
        nameDiv.className = 'fce-slot-name';
        nameDiv.textContent = fileName;
        nameDiv.style.cssText = `
            font-size: 8px !important;
            text-align: center !important;
            opacity: 0.9 !important;
            line-height: 1.2 !important;
            max-width: 100% !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
            white-space: nowrap !important;
            color: white !important;
        `;
        switchBtn.appendChild(nameDiv);
        return nameDiv;
    } catch (e) {
        return null;
    }
}

// Installer un observateur pour maintenir l'état du bouton
function installButtonWatcher(switchBtn, slotNumber, fileName) {
    if (switchBtn._fceWatcher) {
        // Nettoyer l'ancien watcher avant d'installer le nouveau
        cleanupButtonWatcher(switchBtn);
    }
    
    // Observer les changements sur le bouton lui-même
    const buttonObserver = new MutationObserver(() => {
        if (switchBtn.textContent.includes('Vide') || 
            switchBtn.classList.contains('fce-disabled') ||
            switchBtn.disabled) {
            performButtonUpdate(switchBtn, fileName);
        }
    });
    
    buttonObserver.observe(switchBtn, {
        attributes: true,
        childList: true,
        subtree: true,
        characterData: true
    });
    
    // Observer les changements sur le parent panel
    let panelObserver = null;
    const panel = document.getElementById('fce-main-panel');
    if (panel) {
        panelObserver = new MutationObserver(() => {
            const currentBtn = document.getElementById(`fce-switch-${slotNumber}`);
            if (!currentBtn || currentBtn !== switchBtn) {
                // Le bouton a été recréé par Angular, le mettre à jour
                setTimeout(() => updateSwitchButtonForVFS(slotNumber, fileName), 100);
            }
        });
        
        panelObserver.observe(panel, {
            childList: true,
            subtree: true
        });
    }
    
    // Vérification périodique pour maintenir l'état
    const intervalId = setInterval(() => {
        if (!document.contains(switchBtn)) {
            cleanupButtonWatcher(switchBtn);
            return;
        }
        
        const nameDiv = findSlotNameDiv(switchBtn);
        if (!nameDiv || nameDiv.textContent === 'Vide' || switchBtn.disabled) {
            performButtonUpdate(switchBtn, fileName);
        }
    }, 2000);
    
    switchBtn._fceWatcher = { 
        buttonObserver, 
        panelObserver, 
        intervalId,
        slotNumber,
        fileName 
    };
}

// Nettoyer les watchers d'un bouton
function cleanupButtonWatcher(switchBtn) {
    if (switchBtn._fceWatcher) {
        const watcher = switchBtn._fceWatcher;
        
        if (watcher.buttonObserver) {
            watcher.buttonObserver.disconnect();
        }
        
        if (watcher.panelObserver) {
            watcher.panelObserver.disconnect();
        }
        
        if (watcher.intervalId) {
            clearInterval(watcher.intervalId);
        }
        
        delete switchBtn._fceWatcher;
    }
}

// Fonction de backup ultra-robuste pour recréer un bouton switch si nécessaire
function recreateSwitchButton(slotNumber, fileName) {
    try {
        const panel = document.getElementById('fce-main-panel');
        let switchGrid = panel?.querySelector('.fce-switch-grid');
        
        // Si le grid n'existe pas, le recréer dans le panel existant
        if (!switchGrid) {
            if (panel) {
                // Recréer seulement le grid manquant
                const content = panel.querySelector('.fce-content');
                if (content) {
                    const switchSection = document.createElement('div');
                    switchSection.className = 'fce-switch-section';
                    switchSection.innerHTML = `
                        <div class="fce-section-title">Videos Switch</div>
                        <div class="fce-switch-grid"></div>
                    `;
                    content.insertBefore(switchSection, content.querySelector('.fce-status'));
                    switchGrid = panel.querySelector('.fce-switch-grid');
                }
            } else {
                // Panel complètement manquant, le recréer
                createMainPanel();
                switchGrid = document.querySelector('.fce-switch-grid');
            }
            
            if (!switchGrid) return;
        }
        
        // Nettoyer l'ancien bouton avec stratégies multiples
        const cleanupStrategies = [
            () => switchGrid.querySelector(`#fce-switch-${slotNumber}`)?.remove(),
            () => document.getElementById(`fce-switch-${slotNumber}`)?.remove(),
            () => {
                const allBtns = switchGrid.querySelectorAll('.fce-switch-btn');
                Array.from(allBtns).forEach(btn => {
                    if (btn.id === `fce-switch-${slotNumber}` || 
                        btn.dataset.slot === `slot${slotNumber}`) {
                        btn.remove();
                    }
                });
            }
        ];
        
        cleanupStrategies.forEach(strategy => {
            try { strategy(); } catch (e) {}
        });
        
        // Créer le nouveau bouton avec résistance Angular
        const newBtn = document.createElement('button');
        newBtn.className = 'fce-switch-btn fce-enabled fce-recreated';
        newBtn.id = `fce-switch-${slotNumber}`;
        newBtn.setAttribute('data-slot', `slot${slotNumber}`);
        newBtn.setAttribute('data-recreated', Date.now().toString());
        newBtn.setAttribute('data-filename', fileName);
        newBtn.disabled = false;
        
        // Style inline pour résister aux interférences CSS d'Angular
        newBtn.style.cssText = `
            background: rgba(255, 255, 255, 0.1) !important;
            border: 2px solid rgba(255, 255, 255, 0.2) !important;
            color: white !important;
            padding: 8px 4px !important;
            border-radius: 8px !important;
            font-size: 10px !important;
            font-weight: 600 !important;
            cursor: pointer !important;
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
            gap: 4px !important;
            min-height: 50px !important;
            backdrop-filter: blur(5px) !important;
            pointer-events: auto !important;
            opacity: 1 !important;
        `;
        
        // Créer les éléments internes avec résistance
        const slotNumberDiv = document.createElement('div');
        slotNumberDiv.className = 'fce-slot-number';
        slotNumberDiv.textContent = slotNumber;
        slotNumberDiv.style.cssText = `
            background: rgba(255, 255, 255, 0.3) !important;
            color: white !important;
            width: 20px !important;
            height: 20px !important;
            border-radius: 50% !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            font-size: 10px !important;
            font-weight: bold !important;
        `;
        
        const slotNameDiv = document.createElement('div');
        slotNameDiv.className = 'fce-slot-name';
        slotNameDiv.textContent = fileName;
        slotNameDiv.setAttribute('data-original-name', fileName);
        slotNameDiv.style.cssText = `
            font-size: 8px !important;
            text-align: center !important;
            opacity: 0.9 !important;
            line-height: 1.2 !important;
            max-width: 100% !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
            white-space: nowrap !important;
            color: white !important;
        `;
        
        newBtn.appendChild(slotNumberDiv);
        newBtn.appendChild(slotNameDiv);
        
        // Insertion ultra-sécurisée à la bonne position
        const insertButton = () => {
            try {
                const existingButtons = Array.from(switchGrid.querySelectorAll('.fce-switch-btn'))
                    .sort((a, b) => {
                        const aNum = parseInt(a.id?.split('-').pop() || '0');
                        const bNum = parseInt(b.id?.split('-').pop() || '0');
                        return aNum - bNum;
                    });
                
                let inserted = false;
                for (let i = 0; i < existingButtons.length; i++) {
                    const btnNum = parseInt(existingButtons[i].id?.split('-').pop() || '0');
                    if (slotNumber < btnNum) {
                        switchGrid.insertBefore(newBtn, existingButtons[i]);
                        inserted = true;
                        break;
                    }
                }
                
                if (!inserted) {
                    switchGrid.appendChild(newBtn);
                }
            } catch (e) {
                // Fallback: ajout simple
                switchGrid.appendChild(newBtn);
            }
        };
        
        // Insérer avec retry si nécessaire
        insertButton();
        
        // Vérifier l'insertion et retry si nécessaire
        setTimeout(() => {
            if (!switchGrid.contains(newBtn)) {
                insertButton();
            }
        }, 100);
        
        // Ajouter les gestionnaires d'événements ultra-robustes
        addEventListenersToSwitchButton(newBtn, `slot${slotNumber}`, slotNumber);
        
        // Installer la surveillance immédiatement
        setTimeout(() => {
            installButtonWatcher(newBtn, slotNumber, fileName);
            installButtonContentWatcher(newBtn, slotNumber, fileName);
        }, 50);
        
        return newBtn;
    } catch (e) {
        // En cas d'échec total, programmer un retry
        setTimeout(() => recreateSwitchButton(slotNumber, fileName), 1000);
        return null;
    }
}

// Ajouter les gestionnaires d'événements à un bouton switch
function addEventListenersToSwitchButton(switchBtn, slotId, slotNumber) {
    const switchAction = (e) => {
        e?.preventDefault?.();
        e?.stopPropagation?.();
        e?.stopImmediatePropagation?.();
        if (videoSlots[slotId]?.url) {
            selectAndSwitchVideo(slotId, slotNumber);
        }
    };
    
    // Multiples types d'événements
    switchBtn.addEventListener('click', switchAction, { capture: true });
    switchBtn.addEventListener('mousedown', switchAction, { capture: true });
    switchBtn.addEventListener('touchstart', switchAction, { capture: true, passive: false });
    switchBtn.addEventListener('pointerdown', switchAction, { capture: true });
}

function handleVideoUpload(file, slotId, slotNumber, infoDiv, previewVideo) {
    console.log(`[FCE] Processing video upload for slot ${slotNumber}:`, file.name);
    
    // Clean up previous URL
    if (videoSlots[slotId].url && videoSlots[slotId].url.startsWith('blob:')) {
        URL.revokeObjectURL(videoSlots[slotId].url);
    }
    
    // Store new video
    videoSlots[slotId].file = file;
    videoSlots[slotId].url = URL.createObjectURL(file);
    videoSlots[slotId].name = file.name;
    
    // Update UI
    const fileName = file.name.length > 20 ? file.name.substring(0, 20) + '...' : file.name;
    const fileSize = (file.size / 1024 / 1024).toFixed(1);
    
    infoDiv.textContent = `${fileName} (${fileSize} MB)`;
    infoDiv.style.color = '#00c851';
    
    // Show preview
    previewVideo.src = videoSlots[slotId].url;
    previewVideo.classList.add('fce-show');
    
    // Update slot item style
    const slotItem = document.querySelector(`[data-slot="${slotId}"]`);
    if (slotItem) {
        slotItem.classList.add('fce-slot-active');
    }
    
    // Store slot information for recovery purposes
    storeSlotInformation(slotId, slotNumber, fileName, file);
    
    // Update switch button with multiple fallback strategies for VFS Global
    console.log(`[FCE] Updating switch button for slot ${slotNumber} with name:`, fileName);
    
    // Strategy 1: Direct button update
    updateSwitchButtonForVFS(slotNumber, fileName);
    
    // Strategy 2: Immediate verification and correction
    setTimeout(() => ensureButtonShowsFileName(slotNumber, fileName), 50);
    
    // Strategy 3: Delayed retry in case VFS Global interferes
    setTimeout(() => {
        console.log(`[FCE Debug] Delayed button update for slot ${slotNumber}`);
        updateSwitchButtonForVFS(slotNumber, fileName);
        ensureButtonShowsFileName(slotNumber, fileName);
    }, 100);
    
    // Strategy 4: Final verification
    setTimeout(() => ensureButtonShowsFileName(slotNumber, fileName), 500);
    
    updateStatus('success', `Vidéo ${slotNumber} chargée avec succès`);
}

// Stocker les informations de slot pour récupération automatique
function storeSlotInformation(slotId, slotNumber, fileName, file) {
    if (!window.fceSlotRegistry) {
        window.fceSlotRegistry = {};
    }
    
    window.fceSlotRegistry[slotId] = {
        slotNumber: slotNumber,
        fileName: fileName,
        shortName: fileName.length > 20 ? fileName.substring(0, 20) + '...' : fileName,
        fileSize: (file.size / 1024 / 1024).toFixed(1),
        timestamp: Date.now(),
        url: videoSlots[slotId].url
    };
}

// Stop fake camera and return to real camera
function stopFakeCamera() {
    console.log('[FCE] Stopping fake camera');
    
    window.postMessage({
        type: 'FAKE_CAMERA_COMMAND',
        action: 'DISABLE',
        nonce: COMMUNICATION_NONCE
    }, location.origin);
    
    isActive = false;
    currentActiveSlot = null;
    
    // Update UI
    updateStatus('info', 'Caméra réelle active');
    updateSwitchButtons(false);
    updateActiveSlotUI();
    
    // Update stop button
    const stopBtn = document.getElementById('fce-stop-fake');
    if (stopBtn) {
        stopBtn.disabled = true;
    }
}

function selectAndSwitchVideo(slotId, slotNumber) {
    if (!videoSlots[slotId].url) return;
    
    const wasActive = currentActiveSlot;
    currentActiveSlot = slotId;
    
    // If fake camera is active and we're switching to a different slot, use seamless switch
    if (isActive && wasActive && wasActive !== slotId) {
        const constraints = { width: 640, height: 480 };
        
        window.postMessage({
            type: 'FAKE_CAMERA_COMMAND',
            action: 'SWITCH',
            videoUrl: videoSlots[slotId].url,
            constraints: constraints,
            nonce: COMMUNICATION_NONCE
        }, location.origin);
        
        updateStatus('warning', `Passage à la vidéo ${slotNumber}...`);
    } else {
        // Start fake camera with selected video
        const constraints = { width: 640, height: 480 };
        
        window.postMessage({
            type: 'FAKE_CAMERA_COMMAND',
            action: 'ENABLE',
            videoUrl: videoSlots[slotId].url,
            constraints: constraints,
            nonce: COMMUNICATION_NONCE
        }, location.origin);
        
        updateStatus('warning', `Démarrage avec vidéo ${slotNumber}...`);
    }
    
    updateActiveSlotUI();
}

function updateActiveSlotUI() {
    // Update switch buttons
    document.querySelectorAll('.fce-switch-btn').forEach(btn => {
        btn.classList.remove('fce-active');
    });
    
    if (currentActiveSlot) {
        const slotNumber = currentActiveSlot.replace('slot', '');
        const activeBtn = document.getElementById(`fce-switch-${slotNumber}`);
        if (activeBtn) {
            activeBtn.classList.add('fce-active');
        }
    }
}

function updateSwitchButtons(fakeActive) {
    isActive = fakeActive;
    
    // Enable/disable switch buttons based on video availability
    ['slot1', 'slot2', 'slot3'].forEach((slotId, index) => {
        const switchBtn = document.getElementById(`fce-switch-${index + 1}`);
        if (switchBtn) {
            // Button is enabled if there's a video in the slot
            switchBtn.disabled = !videoSlots[slotId].url;
        }
    });
    
    updateActiveSlotUI();
}

function updateStatus(type, message) {
    const status = document.getElementById('fce-status');
    if (status) {
        status.className = `fce-status fce-${type}`;
        status.textContent = message;
    }
}

function makeDraggable() {
    const panel = document.getElementById('fce-main-panel');
    const header = panel.querySelector('.fce-header');
    let isDragging = false;
    let startX, startY, initialX, initialY;
    
    header.addEventListener('mousedown', (e) => {
        isDragging = true;
        panel.classList.add('fce-dragging');
        
        startX = e.clientX;
        startY = e.clientY;
        
        const rect = panel.getBoundingClientRect();
        initialX = rect.left;
        initialY = rect.top;
        
        e.preventDefault();
    });
    
    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        
        panel.style.left = (initialX + dx) + 'px';
        panel.style.top = (initialY + dy) + 'px';
        panel.style.right = 'auto';
    });
    
    document.addEventListener('mouseup', () => {
        if (isDragging) {
            isDragging = false;
            panel.classList.remove('fce-dragging');
        }
    });
}

// Guards globaux pour intercepter les blocages d'événements de VFS Global
function setupGlobalClickGuards() {
    const handleGlobalEvent = (event) => {
        const target = event.target;
        const isOurElement = target.closest('#fce-main-panel, #fce-video-popup');
        
        if (isOurElement) {
            // Stop la propagation pour empêcher le site de bloquer
            event.stopImmediatePropagation();
            
            // Handle l'action directement
            if (target.id === 'fce-manage-videos' || target.closest('#fce-manage-videos')) {
                const popup = document.getElementById('fce-video-popup');
                popup?.classList.add('fce-show');
            } else if (target.classList.contains('fce-switch-btn') || target.closest('.fce-switch-btn')) {
                const switchBtn = target.classList.contains('fce-switch-btn') ? target : target.closest('.fce-switch-btn');
                const slotId = switchBtn.dataset.slot || switchBtn.getAttribute('data-slot');
                const slotNumber = slotId?.replace('slot', '');
                if (slotId && videoSlots[slotId]?.url) {
                    selectAndSwitchVideo(slotId, parseInt(slotNumber));
                }
            } else if (target.id === 'fce-close-popup' || target.closest('#fce-close-popup')) {
                const popup = document.getElementById('fce-video-popup');
                popup?.classList.remove('fce-show');
            } else if (target.id === 'fce-video-popup' && target === event.target) {
                // Backdrop click
                target.classList.remove('fce-show');
            }
        }
    };
    
    // Attach guards très tôt dans la capture phase
    const events = ['pointerdown', 'mousedown', 'touchstart', 'click'];
    events.forEach(eventType => {
        document.addEventListener(eventType, handleGlobalEvent, { capture: true, passive: false });
        window.addEventListener(eventType, handleGlobalEvent, { capture: true, passive: false });
    });
}

// Maintient les propriétés essentielles sans casser le layout
function maintainPanelProperties() {
    const panel = document.getElementById('fce-main-panel');
    const popup = document.getElementById('fce-video-popup');
    
    if (panel) {
        // Maintient seulement les propriétés essentielles
        panel.style.setProperty('pointer-events', 'auto', 'important');
        panel.style.setProperty('z-index', '2147483647', 'important');
    }
    
    if (popup) {
        popup.style.setProperty('pointer-events', 'auto', 'important');
        popup.style.setProperty('z-index', '2147483647', 'important');
    }
}

// Système de surveillance globale ultra-robuste pour VFS Global
function setupVFSGlobalSurveillance() {
    // Détecter si nous sommes sur VFS Global
    const isVFSGlobal = window.location.hostname.includes('vfsglobal.com');
    
    if (!isVFSGlobal) return;
    
    // Surveillance globale du DOM pour détecter les interférences d'Angular
    const globalObserver = new MutationObserver((mutations) => {
        let needsRecovery = false;
        let affectedSlots = [];
        
        mutations.forEach(mutation => {
            // Détecter si le panel principal a été modifié/supprimé
            if (mutation.type === 'childList') {
                mutation.removedNodes.forEach(node => {
                    if (node.id === 'fce-main-panel' || 
                        (node.nodeType === 1 && node.querySelector && node.querySelector('#fce-main-panel'))) {
                        needsRecovery = true;
                    }
                });
                
                // Détecter si des boutons switch ont été modifiés
                if (mutation.target.querySelectorAll) {
                    mutation.target.querySelectorAll('.fce-switch-btn').forEach(btn => {
                        if (btn.textContent.includes('Vide') || btn.disabled) {
                            const slotNum = parseInt(btn.id?.split('-').pop());
                            if (slotNum && !affectedSlots.includes(slotNum)) {
                                affectedSlots.push(slotNum);
                            }
                        }
                    });
                }
            }
            
            // Détecter les modifications d'attributs sur nos éléments
            if (mutation.type === 'attributes' && mutation.target.id && 
                mutation.target.id.startsWith('fce-')) {
                if (mutation.target.classList.contains('fce-switch-btn') && 
                    (mutation.target.disabled || mutation.target.textContent.includes('Vide'))) {
                    const slotNum = parseInt(mutation.target.id.split('-').pop());
                    if (slotNum && !affectedSlots.includes(slotNum)) {
                        affectedSlots.push(slotNum);
                    }
                }
            }
        });
        
        // Déclencher la récupération si nécessaire
        if (needsRecovery) {
            setTimeout(recoverFullPanel, 100);
        }
        
        if (affectedSlots.length > 0) {
            affectedSlots.forEach(slotNum => {
                setTimeout(() => recoverSlotButton(slotNum), 100 * slotNum);
            });
        }
    });
    
    // Observer tout le document pour capturer toutes les interférences
    globalObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'disabled']
    });
    
    // Surveillance périodique renforcée pour VFS Global uniquement
    const intensiveMonitoring = setInterval(() => {
        verifyAndRecoverAllSlots();
        ensurePanelIntegrity();
    }, 3000);
    
    // Surveillance des changements de route Angular
    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;
    
    if (originalPushState) {
        history.pushState = function(...args) {
            const result = originalPushState.apply(this, args);
            setTimeout(recoverFullPanel, 500);
            return result;
        };
    }
    
    if (originalReplaceState) {
        history.replaceState = function(...args) {
            const result = originalReplaceState.apply(this, args);
            setTimeout(recoverFullPanel, 500);
            return result;
        };
    }
    
    window.addEventListener('popstate', () => {
        setTimeout(recoverFullPanel, 500);
    });
    
    // Nettoyer les observers quand la page se décharge
    window.addEventListener('beforeunload', () => {
        globalObserver.disconnect();
        clearInterval(intensiveMonitoring);
    });
}

// Récupération complète du panel
function recoverFullPanel() {
    const panel = document.getElementById('fce-main-panel');
    
    if (!panel) {
        // Panel complètement disparu, le recréer
        initializeExtension();
        return;
    }
    
    // Vérifier l'intégrité du panel
    const switchGrid = panel.querySelector('.fce-switch-grid');
    if (!switchGrid) {
        panel.remove();
        initializeExtension();
        return;
    }
    
    // Vérifier et récupérer tous les slots
    verifyAndRecoverAllSlots();
}

// Récupérer un bouton de slot spécifique
function recoverSlotButton(slotNumber) {
    if (!window.fceSlotRegistry) return;
    
    const slotId = `slot${slotNumber}`;
    const slotInfo = window.fceSlotRegistry[slotId];
    
    if (slotInfo && videoSlots[slotId] && videoSlots[slotId].url) {
        updateSwitchButtonForVFS(slotNumber, slotInfo.shortName);
    }
}

// Vérifier et récupérer tous les slots
function verifyAndRecoverAllSlots() {
    if (!window.fceSlotRegistry) return;
    
    Object.keys(window.fceSlotRegistry).forEach(slotId => {
        const slotInfo = window.fceSlotRegistry[slotId];
        const slotNumber = slotInfo.slotNumber;
        
        if (videoSlots[slotId] && videoSlots[slotId].url) {
            const btn = document.getElementById(`fce-switch-${slotNumber}`);
            
            if (!btn) {
                // Bouton manquant, le recréer
                recreateSwitchButton(slotNumber, slotInfo.shortName);
            } else {
                // Vérifier l'état du bouton
                const nameDiv = findSlotNameDiv(btn);
                if (!nameDiv || nameDiv.textContent === 'Vide' || btn.disabled) {
                    performButtonUpdate(btn, slotInfo.shortName);
                }
            }
        }
    });
}

// S'assurer de l'intégrité du panel
function ensurePanelIntegrity() {
    const panel = document.getElementById('fce-main-panel');
    if (!panel) {
        initializeExtension();
        return;
    }
    
    // Vérifier les propriétés essentielles
    if (!panel.style.zIndex || parseInt(panel.style.zIndex) < 2147483640) {
        panel.style.setProperty('z-index', '2147483647', 'important');
    }
    
    if (panel.style.pointerEvents !== 'auto') {
        panel.style.setProperty('pointer-events', 'auto', 'important');
    }
    
    // Vérifier la présence des éléments essentiels
    const switchGrid = panel.querySelector('.fce-switch-grid');
    if (!switchGrid) {
        panel.remove();
        initializeExtension();
    }
}

// Surveillance continue pour maintenir les noms des boutons sur VFS Global
function installButtonContentWatcher(button, slotNumber, fileName) {
    if (!button) return;
    
    const shortName = fileName.length > 12 ? fileName.substring(0, 10) + '..' : fileName;
    
    // Observer les changements de contenu du bouton
    const contentObserver = new MutationObserver((mutations) => {
        mutations.forEach(mutation => {
            if (mutation.type === 'childList' || mutation.type === 'characterData') {
                const nameDiv = button.querySelector('.fce-slot-name');
                if (nameDiv && (nameDiv.textContent === 'Vide' || nameDiv.textContent === '' || !nameDiv.textContent.trim())) {
                    console.log(`[FCE Debug] Button ${slotNumber} content reset to empty, restoring:`, shortName);
                    nameDiv.textContent = shortName;
                    nameDiv.style.setProperty('color', 'white', 'important');
                    nameDiv.style.setProperty('opacity', '1', 'important');
                    button.disabled = false;
                    button.classList.add('fce-active-btn');
                }
            }
        });
    });
    
    contentObserver.observe(button, { 
        childList: true, 
        subtree: true, 
        characterData: true 
    });
    
    // Surveillance par polling en cas d'échec de l'observer
    const pollContent = () => {
        const nameDiv = button.querySelector('.fce-slot-name');
        if (nameDiv && (nameDiv.textContent === 'Vide' || nameDiv.textContent === '' || !nameDiv.textContent.trim())) {
            console.log(`[FCE Debug] Polling detected empty button ${slotNumber}, restoring:`, shortName);
            nameDiv.textContent = shortName;
            nameDiv.style.setProperty('color', 'white', 'important');
            nameDiv.style.setProperty('opacity', '1', 'important');
            button.disabled = false;
            button.classList.add('fce-active-btn');
        }
    };
    
    // Poll toutes les 3 secondes (réduit pour performance)
    const pollInterval = setInterval(pollContent, 3000);
    
    // Stocker les références pour nettoyage
    button._fceContentWatcher = {
        observer: contentObserver,
        pollInterval: pollInterval
    };
}

// Surveillance globale pour tous les boutons
function startGlobalButtonMonitoring() {
    const globalMonitor = () => {
        if (!window.fceSlotRegistry) return;
        
        Object.values(window.fceSlotRegistry).forEach(slot => {
            const button = document.getElementById(`fce-switch-${slot.slotNumber}`);
            if (button) {
                const nameDiv = button.querySelector('.fce-slot-name');
                if (nameDiv && (nameDiv.textContent === 'Vide' || nameDiv.textContent === '' || !nameDiv.textContent.trim())) {
                    console.log(`[FCE] Global monitor restoring button ${slot.slotNumber}:`, slot.shortName);
                    nameDiv.textContent = slot.shortName;
                    nameDiv.style.setProperty('color', 'white', 'important');
                    nameDiv.style.setProperty('opacity', '1', 'important');
                    button.disabled = false;
                    button.classList.add('fce-active-btn');
                }
            }
        });
    };
    
    // Surveillance globale toutes les 5 secondes (optimisé pour performance)
    setInterval(globalMonitor, 5000);
}

// Initialize - inject script immediately for early API interception
injectScript();

// Setup guards très tôt pour intercepter les blocages VFS Global
setupGlobalClickGuards();

// Create UI when DOM is ready with hostile environment protection
async function initializeExtension() {
    try {
        console.log('[FCE] Initializing extension in popup-only mode for VFS compatibility');
        
        // Initialize authentication first
        await initializeAuth();
        
        // Create popups
        createVideoPopup();
        
        // Show popup immediately so user can see it
        setTimeout(async () => {
            const popup = document.getElementById('fce-video-popup');
            if (popup) {
                popup.classList.add('fce-show');
                await updateMainPopupUI();
                console.log('[FCE] Popup shown automatically for user access');
            }
        }, 500);
        
        // Set up injection with security measures only if authenticated
        setTimeout(() => {
            if (authService && authService.canUseExtension()) {
                injectScript();
            } else {
                console.log('[FCE] Skipping injection - user not authenticated or activated');
            }
        }, 100);
        
        console.log('[FCE] Extension initialization completed successfully');
    } catch (error) {
        console.log('[FCE] Extension initialization failed:', error);
        // Try minimal recovery
        setTimeout(recoverFromInitializationFailure, 1000);
    }
}

// Recovery function for initialization failures in hostile environments
function recoverFromInitializationFailure() {
    try {
        console.log('[FCE] Attempting initialization recovery');
        // Only try popup creation
        if (!document.getElementById('fce-video-popup')) {
            createVideoPopup();
        }
    } catch (error) {
        console.log('[FCE] Recovery also failed:', error);
    }
}

// Protected initialization with multiple fallback strategies
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
        // Delay initialization to avoid VFS Global interference
        setTimeout(initializeExtension, 100);
    });
} else {
    // DOM already ready, start with protective delay
    setTimeout(initializeExtension, 50);
}

// Periodic maintenance no longer needed - popup-only UI

// Clean up object URLs when page unloads
window.addEventListener('beforeunload', function() {
    Object.values(videoSlots).forEach(slot => {
        if (slot.url && slot.url.startsWith('blob:')) {
            URL.revokeObjectURL(slot.url);
        }
    });
});

window.addEventListener('pagehide', function() {
    Object.values(videoSlots).forEach(slot => {
        if (slot.url && slot.url.startsWith('blob:')) {
            URL.revokeObjectURL(slot.url);
        }
    });
});