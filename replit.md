# Overview

This is a Chrome browser extension that replaces real camera feeds with pre-recorded videos on webcamtests.com. The extension injects scripts into the target website to override the native MediaDevices API, allowing users to use fake video content instead of their actual webcam during camera tests or video calls on the specified domain.

# User Preferences

Preferred communication style: Simple, everyday language.

# Recent Changes

**September 25, 2025**: Added multi-browser compatibility (Chrome, Firefox, Edge)
- Created browser-polyfill.js for cross-browser API compatibility
- Generated manifest-firefox.json with Firefox-specific configurations (background scripts, permissions)
- Generated manifest-edge.json optimized for Edge browser
- Adapted service worker (sw.js) and content script (content.js) to use unified browser APIs
- Built automated build system (build.py) to generate browser-specific extension packages
- Updated development server to serve all browser versions with download links
- Fixed OverconstrainedError by implementing constraint sanitization for all getUserMedia calls
- Added comprehensive fallback system for canvas stream creation with multiple frame rates
- Created build-chrome/, build-firefox/, and build-edge/ directories with ready-to-install extensions
- Enhanced development interface with separate installation instructions for each browser

**September 24, 2025**: Successfully completed Replit environment setup from fresh GitHub import
- Installed Python 3.11 module for development server support
- Configured "Extension Dev Server" workflow to automatically serve files on port 5000 with 0.0.0.0 binding
- Verified all extension files are properly served with HTTP 200 status codes (manifest.json, content.js, injected.js, panel.css, sw.js)
- Set up deployment configuration using autoscale target for production hosting
- Validated development server interface loads correctly with installation instructions
- Confirmed CORS headers and cache control are properly configured for development
- Project ready for Chrome extension installation and testing

**September 23, 2025**: Completed Replit environment setup from GitHub import
- Successfully imported Chrome extension from GitHub repository 
- Created Python development server (server.py) to host extension files and provide testing interface
- Configured workflow "Extension Dev Server" to automatically serve files on port 5000 with 0.0.0.0 binding
- Set up deployment configuration using autoscale target for production hosting
- Built comprehensive HTML interface with installation instructions and file download capabilities
- Verified all extension files (manifest.json, content.js, injected.js, panel.css) are properly served
- Implemented CORS headers and cache control for development environment
- Added responsive design and modern UI styling for the development interface

**September 23, 2025**: Enhanced stealth capabilities and optimized user interface
- Completely rewrote injected.js with advanced stealth techniques to avoid detection by Angular sites
- Removed global Function.prototype.toString override and implemented per-function masking
- Enhanced MediaDeviceInfo object authenticity with realistic device properties
- Redesigned control panel UI to be compact, responsive, and modern
- Added stop button functionality for easy video switching
- Removed all debugging logs for maximum stealth
- Created comprehensive detection test suite to validate improvements
- Added VFS Global site support (https://idnvui.vfsglobal.com/) to all extension permissions
- Changed "Select" buttons to "Switch" for direct video switching without extra steps

**September 22, 2025**: Completed browser extension development
- Created secure MediaDevices API override system with nonce-based communication
- Built floating control panel UI with video upload and management features
- Implemented canvas-based video-to-stream conversion system
- Added comprehensive security measures and resource cleanup
- Fixed timing issues for early API call interception
- Created test environment and installation documentation

# System Architecture

## Content Script Architecture
The extension uses a multi-layer content script injection pattern for security and functionality:
- **Content Script (content.js)**: Acts as a secure bridge between the extension and the web page, handling UI controls and secure communication
- **Injected Script (injected.js)**: Runs in the main world context to override native browser APIs like `navigator.mediaDevices.getUserMedia`
- **Security Layer**: Implements nonce-based validation for secure communication between scripts to prevent unauthorized access

## API Override Strategy
The core functionality relies on intercepting and replacing browser MediaDevices APIs:
- Stores original API references before overriding them
- Creates fake MediaStream objects from HTML video elements
- Implements canvas-based video processing to convert pre-recorded videos into live streams
- Provides fake device enumeration to make the replacement camera appear as a legitimate input device

## User Interface Design
Features a floating control panel with modern styling:
- Fixed positioning overlay that doesn't interfere with the target website
- Gradient backgrounds with backdrop blur effects for visual appeal
- Draggable interface for user convenience
- CSS-based styling with responsive design principles

## File Processing Architecture
Handles video file input and conversion:
- Accepts user-uploaded video files through file input controls
- Converts video files to data URLs for processing
- Creates HTML video elements that loop continuously
- Uses canvas rendering to capture frames and create MediaStream objects

# External Dependencies

## Browser APIs
- **Chrome Extension APIs**: Uses Manifest V3 with content scripts, web accessible resources, and host permissions
- **MediaDevices API**: Overrides native `getUserMedia` and `enumerateDevices` methods
- **Canvas API**: Used for video frame processing and stream generation
- **File API**: Handles user video file uploads and processing

## Target Integration
- **webcamtests.com**: Specifically designed to work with this camera testing website
- **Host Permissions**: Restricted to the target domain for security

## Development Tools
- **Python HTTP Server**: Development server serving extension files and documentation on port 5000
- **Replit Environment**: Configured with automatic workflow startup and deployment settings
- **Chrome Developer Tools**: For extension installation and debugging

## Security Measures
- **Nonce-based Communication**: Prevents unauthorized script interactions
- **Origin Validation**: Ensures messages only come from trusted sources
- **Content Security Policy**: Implemented through manifest permissions and host restrictions