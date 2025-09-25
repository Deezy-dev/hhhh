// Service Worker for Fake Camera Extension
// Cross-browser compatible - Chrome, Firefox, Edge
// Handles CSP-bypassing injection using scripting API

// Import browser polyfill if available (for Firefox compatibility)
try {
    if (typeof importScripts !== 'undefined') {
        importScripts('browser-polyfill.js');
    }
} catch (e) {
    // Polyfill already loaded or not needed
}

// Use unified browser API (chrome/browser)
const browserAPI = (typeof browser !== 'undefined') ? browser : chrome;

console.log('[FCE-SW] Service worker starting...');

// Track injected tabs to avoid duplicate injections
const injectedTabs = new Set();

// Listen for navigation to target websites
browserAPI.webNavigation.onCommitted.addListener(async (details) => {
    // Only inject on main frame navigation to target sites
    if (details.frameId !== 0) return;
    
    const url = details.url;
    const tabId = details.tabId;
    
    // Check if this is a target website
    const isTarget = url.includes('webcamtests.com') || 
                    url.includes('vfsglobal.com');
    
    if (!isTarget) return;
    
    console.log('[FCE-SW] Target website detected:', url);
    
    try {
        // Wait a moment for the page to stabilize
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // First, set a global nonce for communication
        const nonce = `fce_sw_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        await browserAPI.scripting.executeScript({
            target: { tabId: tabId },
            func: (nonce) => { window.__FCE_NONCE = nonce; },
            args: [nonce],
            world: 'MAIN'
        });
        
        // FIXED: Send the nonce to content script with retry logic
        let nonceSent = false;
        for (let retry = 0; retry < 3 && !nonceSent; retry++) {
            try {
                await browserAPI.tabs.sendMessage(tabId, {
                    type: 'FCE_NONCE_UPDATE',
                    nonce: nonce,
                    attempt: retry + 1
                });
                nonceSent = true;
            } catch (error) {
                console.log(`[FCE-SW] Nonce send attempt ${retry + 1} failed:`, error.message);
                if (retry < 2) {
                    await new Promise(resolve => setTimeout(resolve, 500 * (retry + 1)));
                }
            }
        }
        
        // Then inject the main script into MAIN world to bypass page CSP
        await browserAPI.scripting.executeScript({
            target: { tabId: tabId },
            files: ['injected.js'],
            world: 'MAIN'
        });
        
        injectedTabs.add(tabId);
        console.log('[FCE-SW] Successfully injected with unified nonce into MAIN world for tab:', tabId);
        
    } catch (error) {
        console.log('[FCE-SW] Injection failed for tab:', tabId, error);
    }
});

// FIXED: Enhanced message listener with robust error handling and retry logic
browserAPI.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'REQUEST_MAIN_WORLD_INJECTION') {
        const tabId = sender.tab?.id;
        
        if (!tabId) {
            console.log('[FCE-SW] No tab ID provided');
            sendResponse({ success: false, error: 'No tab ID' });
            return false;
        }
        
        // Handle injection asynchronously with proper error handling
        (async () => {
            try {
                console.log('[FCE-SW] Processing manual injection request for tab:', tabId);
                
                // First, set a global nonce for communication
                const nonce = `fce_manual_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                
                // Execute script injection with timeout protection
                await Promise.race([
                    browserAPI.scripting.executeScript({
                        target: { tabId: tabId },
                        func: (nonce) => { window.__FCE_NONCE = nonce; },
                        args: [nonce],
                        world: 'MAIN'
                    }),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Nonce injection timeout')), 5000))
                ]);
                
                // Send the nonce to content script with retry logic
                let nonceSent = false;
                for (let retry = 0; retry < 3 && !nonceSent; retry++) {
                    try {
                        await browserAPI.tabs.sendMessage(tabId, {
                            type: 'FCE_NONCE_UPDATE',
                            nonce: nonce,
                            attempt: retry + 1
                        });
                        nonceSent = true;
                    } catch (error) {
                        console.log(`[FCE-SW] Nonce send attempt ${retry + 1} failed:`, error.message);
                        if (retry < 2) {
                            await new Promise(resolve => setTimeout(resolve, 1000 * (retry + 1)));
                        }
                    }
                }
                
                // Inject the main script with timeout protection
                await Promise.race([
                    browserAPI.scripting.executeScript({
                        target: { tabId: tabId },
                        files: ['injected.js'],
                        world: 'MAIN'
                    }),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Script injection timeout')), 10000))
                ]);
                
                injectedTabs.add(tabId);
                sendResponse({ 
                    success: true, 
                    nonceSent: nonceSent,
                    timestamp: Date.now()
                });
                console.log('[FCE-SW] Manual injection with unified nonce successful for tab:', tabId);
                
            } catch (error) {
                console.log('[FCE-SW] Manual injection failed for tab:', tabId, error.message);
                sendResponse({ 
                    success: false, 
                    error: error.message,
                    timestamp: Date.now()
                });
            }
        })();
        
        // Return true to indicate we will send a response asynchronously
        return true;
    }
    
    // Return false for unhandled message types
    return false;
});

// Clean up when tabs are closed
browserAPI.tabs.onRemoved.addListener((tabId) => {
    injectedTabs.delete(tabId);
});

// Handle extension startup/install
browserAPI.runtime.onStartup.addListener(() => {
    console.log('[FCE-SW] Extension startup');
    injectedTabs.clear();
});

browserAPI.runtime.onInstalled.addListener(() => {
    console.log('[FCE-SW] Extension installed/updated');
    injectedTabs.clear();
});

// Keep service worker alive for reliability
let keepAliveInterval;

function keepServiceWorkerAlive() {
    keepAliveInterval = setInterval(() => {
        // Simple operation to keep SW alive
        console.log('[FCE-SW] Keepalive ping');
    }, 20000); // Every 20 seconds
}

function stopKeepAlive() {
    if (keepAliveInterval) {
        clearInterval(keepAliveInterval);
        keepAliveInterval = null;
    }
}

// Start keepalive
keepServiceWorkerAlive();

// Handle SW termination
self.addEventListener('beforeunload', () => {
    stopKeepAlive();
});

console.log('[FCE-SW] Service worker initialized successfully');