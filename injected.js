// Injected script for Fake Camera Extension - Stealth Mode
// Advanced anti-detection system

(function() {
    'use strict';
    
    // Security: Get nonce from multiple sources (chrome.scripting compatible)
    let COMMUNICATION_NONCE = null;
    
    // Method 1: Check for pre-set global nonce (chrome.scripting injection)
    if (window.__FCE_NONCE) {
        COMMUNICATION_NONCE = window.__FCE_NONCE;
        console.log('[FCE-Injected] Using global nonce from service worker injection');
    } else {
        // Method 2: Try to get from DOM script element (fallback injection)
        const scriptElement = document.querySelector('script[data-nonce]');
        if (scriptElement) {
            COMMUNICATION_NONCE = scriptElement.getAttribute('data-nonce');
            console.log('[FCE-Injected] Using DOM script nonce from content script injection');
        } else {
            // Method 3: Generate a fallback nonce for hostile environments
            COMMUNICATION_NONCE = 'fce_hostile_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            console.log('[FCE-Injected] Generated fallback nonce for hostile environment');
        }
    }
    
    // Always continue - don't exit even without proper nonce in hostile environments
    
    // CRITICAL: Post FCE_NONCE_SYNC message on load to establish communication bridge
    try {
        const injectionMethod = window.__FCE_NONCE ? 'service_worker' : 'fallback';
        console.log('[FCE-Injected] Posting nonce sync message:', injectionMethod);
        
        window.postMessage({
            type: 'FCE_NONCE_SYNC',
            nonce: COMMUNICATION_NONCE,
            injectionMethod: injectionMethod,
            timestamp: Date.now()
        }, window.location.origin);
        
    } catch (error) {
        console.log('[FCE-Injected] Failed to post nonce sync:', error);
    }
    
    // Store original APIs with perfect stealth preservation
    const originalGetUserMedia = navigator.mediaDevices.getUserMedia;
    const originalEnumerateDevices = navigator.mediaDevices.enumerateDevices;
    const originalCanvasCaptureStream = HTMLCanvasElement.prototype.captureStream;
    
    // Perfect toString() masking using WeakMap and global patching
    const originalFunctions = new WeakMap();
    
    // Store original toString method
    const nativeToString = Function.prototype.toString;
    
    // Patch Function.prototype.toString to use mapped originals for wrappers
    Function.prototype.toString = function() {
        const mapped = originalFunctions.get(this);
        return mapped || nativeToString.call(this);
    };
    
    // State management
    let isFakeCameraEnabled = false;
    let persistentStream = null;
    let currentVideoUrl = null;
    let videoConstraints = { width: 640, height: 480 };
    let realDevicesCache = null;
    let fakeDevice = null;
    let realDeviceId = null;
    
    // Create authentic MediaDeviceInfo from real device
    async function createAuthenticDevice() {
        if (fakeDevice) return fakeDevice;
        
        try {
            const realDevices = await originalEnumerateDevices.call(navigator.mediaDevices);
            const realVideoDevice = realDevices.find(d => d.kind === 'videoinput');
            
            if (realVideoDevice) {
                // Clone real MediaDeviceInfo object perfectly
                fakeDevice = Object.create(Object.getPrototypeOf(realVideoDevice));
                // Use real device properties for perfect stealth
                realDeviceId = realVideoDevice.deviceId;
                Object.defineProperties(fakeDevice, {
                    deviceId: { value: realVideoDevice.deviceId, enumerable: true, configurable: false },
                    groupId: { value: realVideoDevice.groupId, enumerable: true, configurable: false },
                    kind: { value: 'videoinput', enumerable: true, configurable: false },
                    label: { value: realVideoDevice.label, enumerable: true, configurable: false }
                });
                
                // Copy any additional methods from the real device
                for (const prop in realVideoDevice) {
                    if (typeof realVideoDevice[prop] === 'function' && !fakeDevice[prop]) {
                        fakeDevice[prop] = realVideoDevice[prop].bind(realVideoDevice);
                    }
                }
            }
        } catch (e) {
            // Silently handle errors
        }
        
        return fakeDevice;
    }
    
    // Advanced canvas masking to prevent detection (safe approach)
    function maskCanvasStream(stream) {
        try {
            // Hide canvas origin by overriding constructor and properties (safe)
            const streamDesc = Object.getOwnPropertyDescriptor(stream, 'constructor');
            if (!streamDesc || streamDesc.configurable) {
                Object.defineProperty(stream, 'constructor', { value: MediaStream });
            }
            
            // Add realistic metadata
            const tracks = stream.getVideoTracks();
            if (tracks.length > 0) {
                const track = tracks[0];
                const trackDesc = Object.getOwnPropertyDescriptor(track, 'constructor');
                if (!trackDesc || trackDesc.configurable) {
                    Object.defineProperty(track, 'constructor', { value: MediaStreamTrack });
                }
            }
        } catch (e) {
            // Silently continue if properties are non-configurable
        }
        
        return stream;
    }
    
    // Add realistic noise and imperfections to simulate real camera (optimized)
    function addRealisticNoise(ctx, canvas) {
        try {
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imageData.data;
            
            // Add subtle noise (simulates sensor noise) - optimized for performance
            for (let i = 0; i < data.length; i += 4) {
                const noise = (Math.random() - 0.5) * 2; // Reduced noise intensity for better performance
                data[i] = Math.max(0, Math.min(255, data[i] + noise));     // R
                data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise)); // G
                data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise)); // B
            }
            
            ctx.putImageData(imageData, 0, 0);
        } catch (error) {
            // Silently handle canvas errors to prevent CSP violations
            console.log('[FCE] Canvas noise operation failed:', error);
        }
    }
    
    // Advanced MediaStream creation with perfect timing and optimized canvas
    async function createStealthStream(videoUrl, constraints = {}) {
        return new Promise((resolve, reject) => {
            const video = document.createElement('video');
            video.src = videoUrl;
            video.loop = true;
            video.muted = true;
            video.playsInline = true;
            video.style.display = 'none';
            
            // Add timeout for video loading
            const loadTimeout = setTimeout(() => {
                reject(new Error('Video loading timeout - file may be corrupted or unsupported'));
            }, 10000); // 10 second timeout
            
            video.addEventListener('error', () => {
                clearTimeout(loadTimeout);
                reject(new Error('Video loading failed - unsupported format or corrupted file'));
            });
            
            video.addEventListener('loadedmetadata', () => {
                clearTimeout(loadTimeout);
                video.play().then(() => {
                    try {
                        const canvas = document.createElement('canvas');
                        // Optimize canvas for frequent readback operations
                        const ctx = canvas.getContext('2d', { willReadFrequently: true });
                        // Ensure valid canvas dimensions (avoid 0 width/height which causes errors)
                        const videoWidth = video.videoWidth || 640;
                        const videoHeight = video.videoHeight || 480;
                        canvas.width = Math.max(constraints.width || videoWidth, 320);
                        canvas.height = Math.max(constraints.height || videoHeight, 240);
                        
                        // Validate canvas is ready
                        if (!ctx || canvas.width <= 0 || canvas.height <= 0) {
                            reject(new Error('Canvas initialization failed - invalid dimensions'));
                            return;
                        }
                        
                        // Apply advanced stealth techniques with fallback frame rates
                        let stream;
                        try {
                            // Try default 30fps first
                            stream = maskCanvasStream(canvas.captureStream(30));
                        } catch (frameRateError) {
                            try {
                                // Fallback to 25fps
                                stream = maskCanvasStream(canvas.captureStream(25));
                            } catch (fallback1Error) {
                                try {
                                    // Fallback to 15fps
                                    stream = maskCanvasStream(canvas.captureStream(15));
                                } catch (fallback2Error) {
                                    try {
                                        // Final fallback - no frame rate specified (browser default)
                                        stream = maskCanvasStream(canvas.captureStream());
                                    } catch (finalError) {
                                        // Ultimate fallback: create a basic static stream
                                        try {
                                            // Draw one frame and create a static stream
                                            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                                            stream = maskCanvasStream(canvas.captureStream(1)); // 1 FPS static
                                        } catch (staticError) {
                                            // If absolutely everything fails, reject
                                            reject(new Error('All canvas stream methods failed - browser may not support video capture'));
                                            return;
                                        }
                                    }
                                }
                            }
                        }
                        
                        // Variable frame timing to simulate real camera (optimized)
                        let frameCount = 0;
                        let currentFPS = 30; // Starting FPS
                        let fpsChangeTimer = 0;
                        
                        function drawFrame() {
                            try {
                                if (video.paused || video.ended) return;
                                
                                // Draw frame
                                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                                
                                // Add realistic noise less frequently to improve performance
                                if (frameCount % 30 === 0) { // Reduced from every 10 frames to every 30 frames
                                    addRealisticNoise(ctx, canvas);
                                }
                                
                                frameCount++;
                                fpsChangeTimer++;
                                
                                // Vary FPS between 28-31 every 60-120 frames for natural variation
                                if (fpsChangeTimer >= 60 + Math.random() * 60) {
                                    currentFPS = 28 + Math.random() * 3; // Random between 28-31 fps
                                    fpsChangeTimer = 0;
                                }
                                
                                // Calculate interval based on current FPS with smooth transition
                                const targetInterval = 1000 / currentFPS;
                                const smoothJitter = (Math.random() - 0.5) * 3; // ±1.5ms jitter
                                const finalInterval = Math.max(1, targetInterval + smoothJitter);
                                
                                setTimeout(() => requestAnimationFrame(drawFrame), finalInterval);
                            } catch (error) {
                                // Silently handle frame drawing errors
                                console.log('[FCE] Frame drawing error:', error);
                            }
                        }
                        
                        video.addEventListener('play', drawFrame);
                        drawFrame();
                        
                        // Add audio if available (stealth mode)
                        try {
                            const videoStream = video.captureStream ? video.captureStream() : 
                                                video.mozCaptureStream ? video.mozCaptureStream() : null;
                            if (videoStream) {
                                const audioTracks = videoStream.getAudioTracks();
                                audioTracks.forEach(track => stream.addTrack(track));
                            }
                        } catch (e) {
                            // Silently ignore audio errors
                        }
                        
                        resolve(stream);
                    } catch (error) {
                        reject(error);
                    }
                }).catch(reject);
            });
            
            video.addEventListener('error', () => {
                reject(new Error('Video load failed'));
            });
        });
    }
    
    // Native-like getUserMedia wrapper (maintains Function constructor)
    function createNativeWrapper(originalFunc, newImplementation) {
        const wrapper = function(...args) {
            return newImplementation.apply(this, args);
        };
        
        // Preserve all original properties perfectly
        Object.defineProperty(wrapper, 'length', { value: originalFunc.length });
        Object.defineProperty(wrapper, 'name', { value: originalFunc.name });
        
        // Map wrapper to original toString (no own toString property)
        originalFunctions.set(wrapper, originalFunc.toString());
        
        return wrapper;
    }
    
    // Store original toString strings before creating wrappers
    originalFunctions.set(originalGetUserMedia, originalGetUserMedia.toString());
    originalFunctions.set(originalEnumerateDevices, originalEnumerateDevices.toString());
    originalFunctions.set(originalCanvasCaptureStream, originalCanvasCaptureStream.toString());
    
    // Enhanced getUserMedia with perfect stealth and constraint handling
    const newGetUserMedia = createNativeWrapper(originalGetUserMedia, async function(constraints) {
        // FORCE constraint sanitization for ALL calls to prevent OverconstrainedError
        if (constraints && constraints.video) {
            // Pre-sanitize ALL constraints to prevent site errors
            if (typeof constraints.video === 'object') {
                const originalConstraints = { ...constraints.video };
                
                // Force safe constraints regardless of fake camera status
                // This prevents the site's apply_maxres function from failing
                constraints.video = {
                    width: { ideal: Math.min(originalConstraints.width?.ideal || originalConstraints.width || 640, 1280) },
                    height: { ideal: Math.min(originalConstraints.height?.ideal || originalConstraints.height || 480, 720) },
                    frameRate: { ideal: Math.min(originalConstraints.frameRate?.ideal || originalConstraints.frameRate || 30, 30) }
                };
            }
        }
        
        if (isFakeCameraEnabled && persistentStream && constraints && constraints.video) {
            try {
                const clonedStream = persistentStream.clone();
                
                // Handle constraints with proper fallbacks
                if (constraints.video && typeof constraints.video === 'object') {
                    const tracks = clonedStream.getVideoTracks();
                    if (tracks.length > 0) {
                        // Create sanitized constraints that our fake camera can handle
                        const sanitizedConstraints = sanitizeConstraints(constraints.video);
                        
                        // Apply constraints with multiple fallback levels
                        try {
                            if (Object.keys(sanitizedConstraints).length > 0) {
                                await tracks[0].applyConstraints(sanitizedConstraints);
                            }
                        } catch (constraintError) {
                            // Level 1: Try basic ideal constraints only
                            try {
                                await tracks[0].applyConstraints({
                                    width: { ideal: 640 },
                                    height: { ideal: 480 },
                                    frameRate: { ideal: 30 }
                                });
                            } catch (basicError) {
                                // Level 2: Try minimal constraints
                                try {
                                    await tracks[0].applyConstraints({
                                        width: { ideal: 480 },
                                        height: { ideal: 360 }
                                    });
                                } catch (minimalError) {
                                    // Level 3: Try just width only
                                    try {
                                        await tracks[0].applyConstraints({
                                            width: { ideal: 320 }
                                        });
                                    } catch (finalError) {
                                        // Final fallback: no constraints at all
                                        // Just use the stream as-is
                                    }
                                }
                            }
                        }
                    }
                }
                
                return clonedStream;
            } catch (error) {
                // If fake camera fails entirely, try real camera as final fallback
                return originalGetUserMedia.call(this, constraints);
            }
        }
        
        return originalGetUserMedia.call(this, constraints);
    });
    
    // Helper function to sanitize constraints for fake camera compatibility
    function sanitizeConstraints(videoConstraints) {
        const sanitized = {};
        
        // Skip all exact constraints completely - they cause OverconstrainedError
        const hasExactConstraints = Object.keys(videoConstraints).some(key => 
            videoConstraints[key] && typeof videoConstraints[key] === 'object' && 
            videoConstraints[key].exact !== undefined
        );
        
        if (hasExactConstraints) {
            // If any exact constraints exist, use safe defaults only
            return {
                width: { ideal: 640 },
                height: { ideal: 480 },
                frameRate: { ideal: 30 }
            };
        }
        
        // Only handle basic constraints conservatively
        if (videoConstraints.width) {
            if (typeof videoConstraints.width === 'number') {
                sanitized.width = { ideal: Math.min(Math.max(videoConstraints.width, 320), 1920) };
            } else if (typeof videoConstraints.width === 'object' && !videoConstraints.width.exact) {
                // Only use ideal, ignore min/max to prevent conflicts
                sanitized.width = { ideal: Math.min(Math.max(videoConstraints.width.ideal || 640, 320), 1920) };
            }
        }
        
        if (videoConstraints.height) {
            if (typeof videoConstraints.height === 'number') {
                sanitized.height = { ideal: Math.min(Math.max(videoConstraints.height, 240), 1080) };
            } else if (typeof videoConstraints.height === 'object' && !videoConstraints.height.exact) {
                sanitized.height = { ideal: Math.min(Math.max(videoConstraints.height.ideal || 480, 240), 1080) };
            }
        }
        
        if (videoConstraints.frameRate) {
            if (typeof videoConstraints.frameRate === 'number') {
                sanitized.frameRate = { ideal: Math.min(Math.max(videoConstraints.frameRate, 15), 60) };
            } else if (typeof videoConstraints.frameRate === 'object' && !videoConstraints.frameRate.exact) {
                sanitized.frameRate = { ideal: Math.min(Math.max(videoConstraints.frameRate.ideal || 30, 15), 60) };
            }
        }
        
        // Skip all other advanced constraints that might cause problems
        // Only allow the most basic ones that canvas streams can handle reliably
        
        return sanitized;
    }
    
    // Enhanced enumerateDevices with perfect stealth (preserve all cameras)
    const newEnumerateDevices = createNativeWrapper(originalEnumerateDevices, async function() {
        if (isFakeCameraEnabled) {
            try {
                const realDevices = await originalEnumerateDevices.call(this);
                const nonVideoDevices = realDevices.filter(device => device.kind !== 'videoinput');
                const videoDevices = realDevices.filter(device => device.kind === 'videoinput');
                const authenticDevice = await createAuthenticDevice();
                
                if (authenticDevice && videoDevices.length > 0) {
                    // Replace the first video device with our authentic one, keep others
                    const modifiedVideoDevices = [authenticDevice, ...videoDevices.slice(1)];
                    return [...nonVideoDevices, ...modifiedVideoDevices];
                }
            } catch (e) {
                // Fallback to real devices
            }
        }
        
        return originalEnumerateDevices.call(this);
    });
    
    // Enhanced canvas masking at prototype level with native wrapper
    const newCaptureStream = createNativeWrapper(originalCanvasCaptureStream, function(...args) {
        const stream = originalCanvasCaptureStream.apply(this, args);
        return maskCanvasStream(stream);
    });
    
    // Preserve original property descriptors
    const captureStreamDesc = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'captureStream');
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
        ...captureStreamDesc,
        value: newCaptureStream
    });
    
    // Perfect property descriptor preservation
    const getUserMediaDescriptor = Object.getOwnPropertyDescriptor(navigator.mediaDevices, 'getUserMedia');
    const enumerateDevicesDescriptor = Object.getOwnPropertyDescriptor(navigator.mediaDevices, 'enumerateDevices');
    
    // Apply overrides with perfect stealth
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        value: newGetUserMedia,
        writable: getUserMediaDescriptor ? getUserMediaDescriptor.writable : true,
        enumerable: getUserMediaDescriptor ? getUserMediaDescriptor.enumerable : true,
        configurable: getUserMediaDescriptor ? getUserMediaDescriptor.configurable : true
    });
    
    Object.defineProperty(navigator.mediaDevices, 'enumerateDevices', {
        value: newEnumerateDevices,
        writable: enumerateDevicesDescriptor ? enumerateDevicesDescriptor.writable : true,
        enumerable: enumerateDevicesDescriptor ? enumerateDevicesDescriptor.enumerable : true,
        configurable: enumerateDevicesDescriptor ? enumerateDevicesDescriptor.configurable : true
    });
    
    // Secure message handler with stealth
    window.addEventListener('message', async function(event) {
        if (event.source !== window || event.origin !== location.origin) return;
        if (!event.data.nonce || event.data.nonce !== COMMUNICATION_NONCE) return;
        
        if (event.data.type === 'FAKE_CAMERA_COMMAND') {
            if (event.data.action === 'ENABLE' && event.data.videoUrl) {
                try {
                    if (persistentStream) {
                        persistentStream.getTracks().forEach(track => track.stop());
                    }
                    
                    // Simulate realistic startup delay
                    await new Promise(resolve => setTimeout(resolve, 100 + Math.random() * 200));
                    
                    isFakeCameraEnabled = true;
                    currentVideoUrl = event.data.videoUrl;
                    videoConstraints = event.data.constraints || { width: 640, height: 480 };
                    persistentStream = await createStealthStream(currentVideoUrl, videoConstraints);
                    
                    // Notify success silently
                    window.postMessage({
                        type: 'FAKE_CAMERA_RESPONSE',
                        action: 'ENABLE_SUCCESS',
                        nonce: COMMUNICATION_NONCE
                    }, location.origin);
                } catch (error) {
                    // Silently handle errors
                    isFakeCameraEnabled = false;
                    persistentStream = null;
                }
            } else if (event.data.action === 'SWITCH' && event.data.videoUrl && isFakeCameraEnabled) {
                // Seamless video switching without stopping
                try {
                    currentVideoUrl = event.data.videoUrl;
                    videoConstraints = event.data.constraints || videoConstraints;
                    
                    // Create new stream
                    const newStream = await createStealthStream(currentVideoUrl, videoConstraints);
                    
                    // Stop old stream
                    if (persistentStream) {
                        persistentStream.getTracks().forEach(track => track.stop());
                    }
                    
                    persistentStream = newStream;
                    
                    window.postMessage({
                        type: 'FAKE_CAMERA_RESPONSE',
                        action: 'SWITCH_SUCCESS',
                        nonce: COMMUNICATION_NONCE
                    }, location.origin);
                } catch (error) {
                    // Silently handle errors, keep existing stream
                }
            } else if (event.data.action === 'DISABLE') {
                isFakeCameraEnabled = false;
                currentVideoUrl = null;
                
                if (persistentStream) {
                    persistentStream.getTracks().forEach(track => track.stop());
                    persistentStream = null;
                }
                
                window.postMessage({
                    type: 'FAKE_CAMERA_RESPONSE',
                    action: 'DISABLE_SUCCESS',
                    nonce: COMMUNICATION_NONCE
                }, location.origin);
            }
        }
    }, false);
    
    // Send one-time bootstrap message that content script accepts without nonce validation
    window.postMessage({
        type: 'FCE_NONCE_SYNC',
        nonce: COMMUNICATION_NONCE,
        injectionMethod: window.__FCE_NONCE ? 'service-worker' : 'content-script'
    }, location.origin);
    
    // Verify injection success and API patching
    const verifyInjection = () => {
        const isPatched = navigator.mediaDevices.getUserMedia !== originalGetUserMedia;
        console.log('[FCE-Injected] Injection verification:', {
            getUserMediaPatched: isPatched,
            nonce: COMMUNICATION_NONCE,
            injectionMethod: window.__FCE_NONCE ? 'service-worker' : 'content-script'
        });
        return isPatched;
    };
    
    // Notify content script that injection is ready with verification
    const injectionVerified = verifyInjection();
    window.postMessage({
        type: 'FAKE_CAMERA_RESPONSE',
        action: 'INJECTED_READY',
        verified: injectionVerified,
        nonce: COMMUNICATION_NONCE
    }, location.origin);
    
})();