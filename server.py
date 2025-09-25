#!/usr/bin/env python3
"""
Development server for Fake Camera Extension
Hosts extension files and provides testing interface
"""

import os
import mimetypes
from http.server import HTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

class ExtensionHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        # Add CORS headers for development
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        
        # Disable caching for development
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        
        super().end_headers()

    def do_GET(self):
        parsed_path = urlparse(self.path)
        path = parsed_path.path
        
        # Serve root page with installation instructions
        if path == '/' or path == '/index.html':
            self.serve_index_page()
            return
        
        # Serve extension files
        extension_files = ['manifest.json', 'content.js', 'injected.js', 'panel.css', 'sw.js', 'browser-polyfill.js']
        if path.lstrip('/') in extension_files:
            self.serve_extension_file(path.lstrip('/'))
            return
        
        # Serve build files for different browsers
        if path.startswith('/build-'):
            build_path = path.lstrip('/')
            if os.path.exists(build_path):
                self.serve_extension_file(build_path)
                return
        
        # Serve additional files
        additional_files = ['build.py', 'INSTALLATION.md']
        if path.lstrip('/') in additional_files:
            self.serve_extension_file(path.lstrip('/'))
            return
        
        # Default handling for other files
        super().do_GET()

    def serve_index_page(self):
        """Serve the main installation and testing interface"""
        html_content = """
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Fake Camera Extension - Development Server</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            color: white;
            padding: 20px;
        }
        
        .container {
            max-width: 1200px;
            margin: 0 auto;
        }
        
        .header {
            text-align: center;
            margin-bottom: 40px;
        }
        
        .header h1 {
            font-size: 2.5rem;
            margin-bottom: 10px;
            text-shadow: 0 2px 4px rgba(0,0,0,0.3);
        }
        
        .header p {
            font-size: 1.2rem;
            opacity: 0.9;
        }
        
        .content {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 30px;
            margin-bottom: 40px;
        }
        
        .card {
            background: rgba(255, 255, 255, 0.1);
            border-radius: 16px;
            padding: 30px;
            backdrop-filter: blur(15px);
            border: 1px solid rgba(255, 255, 255, 0.2);
        }
        
        .card h2 {
            font-size: 1.5rem;
            margin-bottom: 20px;
            color: #fff;
        }
        
        .card h3 {
            font-size: 1.2rem;
            margin: 20px 0 10px 0;
            color: #fff;
        }
        
        .step {
            margin-bottom: 15px;
            padding: 10px;
            background: rgba(255, 255, 255, 0.05);
            border-radius: 8px;
            border-left: 3px solid #00c851;
        }
        
        .download-section {
            text-align: center;
            margin: 40px 0;
        }
        
        .download-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 15px;
            margin-top: 20px;
        }
        
        .download-btn {
            display: inline-block;
            padding: 15px 25px;
            background: linear-gradient(135deg, #4CAF50, #45a049);
            color: white;
            text-decoration: none;
            border-radius: 8px;
            font-weight: 600;
            transition: all 0.3s ease;
            border: none;
            cursor: pointer;
        }
        
        .download-btn:hover {
            transform: translateY(-2px);
            box-shadow: 0 8px 25px rgba(0,0,0,0.3);
        }
        
        .status {
            background: rgba(0, 200, 81, 0.2);
            border: 1px solid #00c851;
            border-radius: 8px;
            padding: 15px;
            text-align: center;
            margin: 20px 0;
        }
        
        .warning {
            background: rgba(255, 193, 7, 0.2);
            border: 1px solid #ffc107;
            border-radius: 8px;
            padding: 15px;
            margin: 20px 0;
        }
        
        .error-info {
            background: rgba(220, 53, 69, 0.2);
            border: 1px solid #dc3545;
            border-radius: 8px;
            padding: 15px;
            margin: 20px 0;
        }
        
        .files-list {
            background: rgba(0, 0, 0, 0.2);
            border-radius: 8px;
            padding: 20px;
            margin: 20px 0;
        }
        
        .file-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 10px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }
        
        .file-item:last-child {
            border-bottom: none;
        }
        
        @media (max-width: 768px) {
            .content {
                grid-template-columns: 1fr;
            }
            
            .header h1 {
                font-size: 2rem;
            }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🎥 Fake Camera Extension</h1>
            <p>Development Server - Chrome Extension for Camera Replacement</p>
        </div>
        
        <div class="status">
            <strong>✅ Development Server Active</strong><br>
            All extension files are being served and ready for installation
        </div>
        
        <div class="content">
            <div class="card">
                <h2>📥 Installation Instructions</h2>
                
                <h3>Method 1: Load Unpacked Extension</h3>
                <div class="step">1. Open Chrome and go to chrome://extensions/</div>
                <div class="step">2. Enable "Developer mode" (top right toggle)</div>
                <div class="step">3. Click "Load unpacked"</div>
                <div class="step">4. Select the folder containing the downloaded extension files</div>
                <div class="step">5. The extension will be installed and ready to use</div>
                
                <h3>Method 2: Direct File Download</h3>
                <div class="step">1. Download all extension files using the buttons below</div>
                <div class="step">2. Create a folder and save all files in it</div>
                <div class="step">3. Follow Method 1 steps to load the extension</div>
            </div>
            
            <div class="card">
                <h2>🎯 Target Websites</h2>
                <div class="step">
                    <strong>webcamtests.com</strong><br>
                    Primary target for camera testing
                </div>
                <div class="step">
                    <strong>idnvui.vfsglobal.com</strong><br>
                    VFS Global visa application portal
                </div>
                
                <div class="warning">
                    <strong>⚠️ Known Issues:</strong><br>
                    • Chrome extension API errors on some sites<br>
                    • Content Security Policy violations<br>
                    • Requires proper permissions setup
                </div>
            </div>
        </div>
        
        <div class="download-section">
            <h2>📁 Extensions Multi-Navigateurs</h2>
            
            <div class="content">
                <div class="card">
                    <h2>🌐 Chrome / Chromium</h2>
                    <div class="step">1. Télécharger tous les fichiers Chrome</div>
                    <div class="step">2. Aller dans chrome://extensions/</div>
                    <div class="step">3. Activer "Mode développeur"</div>
                    <div class="step">4. Cliquer "Charger l'extension non empaquetée"</div>
                    <div class="download-grid">
                        <a href="/build-chrome/manifest.json" class="download-btn" download>manifest.json</a>
                        <a href="/build-chrome/content.js" class="download-btn" download>content.js</a>
                        <a href="/build-chrome/injected.js" class="download-btn" download>injected.js</a>
                        <a href="/build-chrome/sw.js" class="download-btn" download>sw.js</a>
                        <a href="/build-chrome/panel.css" class="download-btn" download>panel.css</a>
                        <a href="/build-chrome/browser-polyfill.js" class="download-btn" download>polyfill.js</a>
                    </div>
                </div>
                
                <div class="card">
                    <h2>🦊 Firefox</h2>
                    <div class="step">1. Télécharger tous les fichiers Firefox</div>
                    <div class="step">2. Aller dans about:debugging#/runtime/this-firefox</div>
                    <div class="step">3. Cliquer "Charger un module complémentaire temporaire"</div>
                    <div class="step">4. Sélectionner le manifest.json</div>
                    <div class="download-grid">
                        <a href="/build-firefox/manifest.json" class="download-btn" download>manifest.json</a>
                        <a href="/build-firefox/content.js" class="download-btn" download>content.js</a>
                        <a href="/build-firefox/injected.js" class="download-btn" download>injected.js</a>
                        <a href="/build-firefox/sw.js" class="download-btn" download>sw.js</a>
                        <a href="/build-firefox/panel.css" class="download-btn" download>panel.css</a>
                        <a href="/build-firefox/browser-polyfill.js" class="download-btn" download>polyfill.js</a>
                    </div>
                </div>
            </div>
            
            <div class="content">
                <div class="card">
                    <h2>🌐 Edge</h2>
                    <div class="step">1. Télécharger tous les fichiers Edge</div>
                    <div class="step">2. Aller dans edge://extensions/</div>
                    <div class="step">3. Activer "Mode développeur"</div>
                    <div class="step">4. Cliquer "Charger l'extension décompressée"</div>
                    <div class="download-grid">
                        <a href="/build-edge/manifest.json" class="download-btn" download>manifest.json</a>
                        <a href="/build-edge/content.js" class="download-btn" download>content.js</a>
                        <a href="/build-edge/injected.js" class="download-btn" download>injected.js</a>
                        <a href="/build-edge/sw.js" class="download-btn" download>sw.js</a>
                        <a href="/build-edge/panel.css" class="download-btn" download>panel.css</a>
                        <a href="/build-edge/browser-polyfill.js" class="download-btn" download>polyfill.js</a>
                    </div>
                </div>
                
                <div class="card">
                    <h2>⚡ Build Auto</h2>
                    <div class="step">Script Python pour générer automatiquement toutes les versions</div>
                    <div class="download-grid">
                        <a href="/build.py" class="download-btn" download>build.py</a>
                        <a href="/INSTALLATION.md" class="download-btn" download>Instructions</a>
                    </div>
                </div>
            </div>
        </div>
        
        <div class="error-info">
            <h3>🔧 Current Issues Being Addressed:</h3>
            <ul style="margin-left: 20px; margin-top: 10px;">
                <li>Chrome extension runtime API connection errors</li>
                <li>Content Security Policy violations on target sites</li>
                <li>Canvas optimization warnings for video processing</li>
                <li>OverconstrainedError issues with MediaDevices API</li>
            </ul>
        </div>
        
        <div class="card">
            <h2>🚀 How It Works</h2>
            <div class="step">1. The extension injects scripts into target websites</div>
            <div class="step">2. It overrides the native MediaDevices API</div>
            <div class="step">3. Replaces real camera feed with pre-recorded videos</div>
            <div class="step">4. Provides a floating UI panel for video management</div>
            <div class="step">5. Uses advanced stealth techniques to avoid detection</div>
        </div>
    </div>
</body>
</html>
        """
        
        self.send_response(200)
        self.send_header('Content-type', 'text/html')
        self.end_headers()
        self.wfile.write(html_content.encode('utf-8'))

    def serve_extension_file(self, filename):
        """Serve extension files with proper content types"""
        try:
            with open(filename, 'rb') as f:
                content = f.read()
            
            self.send_response(200)
            
            # Set proper content type
            if filename.endswith('.json'):
                self.send_header('Content-type', 'application/json')
            elif filename.endswith('.js'):
                self.send_header('Content-type', 'application/javascript')
            elif filename.endswith('.css'):
                self.send_header('Content-type', 'text/css')
            else:
                self.send_header('Content-type', 'text/plain')
            
            # Add download headers for extension files
            self.send_header('Content-Disposition', f'attachment; filename="{filename}"')
            
            self.end_headers()
            self.wfile.write(content)
            
        except FileNotFoundError:
            self.send_error(404, f"Extension file not found: {filename}")
        except Exception as e:
            self.send_error(500, f"Error serving file: {str(e)}")

    def log_message(self, format, *args):
        """Custom logging to show requests clearly"""
        print(f"[SERVER] {self.address_string()} - {format % args}")

def run_server():
    """Start the development server"""
    host = '0.0.0.0'
    port = 5000
    
    print(f"🎥 Fake Camera Extension Development Server")
    print(f"📡 Starting server at http://{host}:{port}")
    print(f"📁 Serving extension files and installation interface")
    print(f"🌐 Access via: http://localhost:{port}")
    print(f"🔧 CORS enabled for development")
    print(f"⚡ Cache disabled for development")
    print("=" * 60)
    
    try:
        server = HTTPServer((host, port), ExtensionHandler)
        print(f"✅ Server successfully started!")
        print(f"🚀 Ready to serve extension files...")
        server.serve_forever()
    except KeyboardInterrupt:
        print(f"\n🛑 Server stopped by user")
    except Exception as e:
        print(f"❌ Server error: {e}")

if __name__ == '__main__':
    run_server()