/**
 * Cross-browser polyfill for WebExtensions APIs
 * Supports Chrome, Firefox, Edge, and Safari
 */
(function() {
    'use strict';
    
    // Check if we need to augment existing browser API
    const needsPolyfill = typeof browser === 'undefined' || 
                         !browser.scripting ||
                         !browser.scripting.executeScript;
    
    // Create unified browser API
    const browserAPI = {};
    
    // Use chrome API as base (available in Chrome, Edge, and Firefox compatibility)
    const baseAPI = (typeof chrome !== 'undefined') ? chrome : {};
    
    // Runtime API
    browserAPI.runtime = {
        onMessage: baseAPI.runtime?.onMessage,
        sendMessage: function(message, callback) {
            if (baseAPI.runtime?.sendMessage) {
                if (callback) {
                    // Callback style (Chrome MV2 compatibility)
                    return baseAPI.runtime.sendMessage(message, callback);
                } else {
                    // Promise style (Firefox/Chrome MV3)
                    return new Promise((resolve, reject) => {
                        baseAPI.runtime.sendMessage(message, (response) => {
                            if (baseAPI.runtime.lastError) {
                                reject(new Error(baseAPI.runtime.lastError.message));
                            } else {
                                resolve(response);
                            }
                        });
                    });
                }
            }
        },
        onStartup: baseAPI.runtime?.onStartup,
        onInstalled: baseAPI.runtime?.onInstalled,
        lastError: baseAPI.runtime?.lastError
    };
    
    // Tabs API
    browserAPI.tabs = {
        sendMessage: function(tabId, message, callback) {
            if (baseAPI.tabs?.sendMessage) {
                if (callback) {
                    return baseAPI.tabs.sendMessage(tabId, message, callback);
                } else {
                    return new Promise((resolve, reject) => {
                        baseAPI.tabs.sendMessage(tabId, message, (response) => {
                            if (baseAPI.runtime.lastError) {
                                reject(new Error(baseAPI.runtime.lastError.message));
                            } else {
                                resolve(response);
                            }
                        });
                    });
                }
            }
        },
        onRemoved: baseAPI.tabs?.onRemoved
    };
    
    // Scripting API (for injection) - with Firefox MV2 fallback
    browserAPI.scripting = {
        executeScript: function(details) {
            if (baseAPI.scripting?.executeScript) {
                // Chrome/Edge MV3 scripting API
                return new Promise((resolve, reject) => {
                    baseAPI.scripting.executeScript(details, (result) => {
                        if (baseAPI.runtime.lastError) {
                            reject(new Error(baseAPI.runtime.lastError.message));
                        } else {
                            resolve(result);
                        }
                    });
                });
            }
            // Firefox MV2 fallback using tabs.executeScript or DOM injection
            else if (baseAPI.tabs?.executeScript) {
                return new Promise((resolve, reject) => {
                    const { target, files, func, args, world } = details;
                    const tabId = target.tabId;
                    
                    // For MAIN world injection on Firefox, use DOM injection technique
                    if (world === 'MAIN' && files) {
                        // Inject a content script that creates a script element in the page
                        const domInjectionCode = `
                            (function() {
                                const script = document.createElement('script');
                                script.src = browser.runtime.getURL('${files[0]}');
                                script.onload = function() { this.remove(); };
                                (document.head || document.documentElement).appendChild(script);
                            })();
                        `;
                        
                        baseAPI.tabs.executeScript(tabId, { 
                            code: domInjectionCode,
                            allFrames: target.allFrames || false
                        }, (result) => {
                            if (baseAPI.runtime.lastError) {
                                reject(new Error(baseAPI.runtime.lastError.message));
                            } else {
                                resolve(result);
                            }
                        });
                    } else if (world === 'MAIN' && func) {
                        // For MAIN world function injection, inject via DOM
                        const funcCode = `(${func.toString()})(${args ? args.map(JSON.stringify).join(',') : ''})`;
                        const domInjectionCode = `
                            (function() {
                                const script = document.createElement('script');
                                script.textContent = ${JSON.stringify(funcCode)};
                                script.onload = function() { this.remove(); };
                                (document.head || document.documentElement).appendChild(script);
                            })();
                        `;
                        
                        baseAPI.tabs.executeScript(tabId, { 
                            code: domInjectionCode,
                            allFrames: target.allFrames || false
                        }, (result) => {
                            if (baseAPI.runtime.lastError) {
                                reject(new Error(baseAPI.runtime.lastError.message));
                            } else {
                                resolve(result);
                            }
                        });
                    } else if (files) {
                        // Normal file injection for content world
                        baseAPI.tabs.executeScript(tabId, { 
                            file: files[0],
                            allFrames: target.allFrames || false
                        }, (result) => {
                            if (baseAPI.runtime.lastError) {
                                reject(new Error(baseAPI.runtime.lastError.message));
                            } else {
                                resolve(result);
                            }
                        });
                    } else if (func) {
                        // Normal function injection for content world
                        const code = `(${func.toString()})(${args ? args.map(JSON.stringify).join(',') : ''})`;
                        baseAPI.tabs.executeScript(tabId, { 
                            code,
                            allFrames: target.allFrames || false
                        }, (result) => {
                            if (baseAPI.runtime.lastError) {
                                reject(new Error(baseAPI.runtime.lastError.message));
                            } else {
                                resolve(result);
                            }
                        });
                    } else {
                        reject(new Error('No files or func provided for script execution'));
                    }
                });
            } else {
                return Promise.reject(new Error('No script execution API available'));
            }
        }
    };
    
    // WebNavigation API
    browserAPI.webNavigation = {
        onCommitted: baseAPI.webNavigation?.onCommitted
    };
    
    // Storage API
    browserAPI.storage = {
        local: {
            get: function(keys) {
                if (baseAPI.storage?.local?.get) {
                    return new Promise((resolve, reject) => {
                        baseAPI.storage.local.get(keys, (result) => {
                            if (baseAPI.runtime.lastError) {
                                reject(new Error(baseAPI.runtime.lastError.message));
                            } else {
                                resolve(result);
                            }
                        });
                    });
                }
            },
            set: function(items) {
                if (baseAPI.storage?.local?.set) {
                    return new Promise((resolve, reject) => {
                        baseAPI.storage.local.set(items, () => {
                            if (baseAPI.runtime.lastError) {
                                reject(new Error(baseAPI.runtime.lastError.message));
                            } else {
                                resolve();
                            }
                        });
                    });
                }
            }
        }
    };
    
    // Augment or create browser API
    if (needsPolyfill) {
        // Merge with existing browser object if it exists
        const existingBrowser = (typeof browser !== 'undefined') ? browser : {};
        const finalAPI = { ...existingBrowser, ...browserAPI };
        
        // Override missing APIs only
        for (const [key, value] of Object.entries(browserAPI)) {
            if (!existingBrowser[key] || typeof existingBrowser[key] !== 'object') {
                finalAPI[key] = value;
            } else {
                // Merge sub-APIs
                finalAPI[key] = { ...existingBrowser[key], ...value };
            }
        }
        
        // Make browser API globally available
        if (typeof window !== 'undefined') {
            window.browser = finalAPI;
        }
        
        // For service workers/background scripts
        if (typeof globalThis !== 'undefined') {
            globalThis.browser = finalAPI;
        }
        
        // For content scripts and injected scripts
        if (typeof self !== 'undefined') {
            self.browser = finalAPI;
        }
    }
})();