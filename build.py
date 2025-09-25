#!/usr/bin/env python3
"""
Build script pour générer les extensions multi-navigateurs
Fake Camera Extension - Chrome, Firefox, Edge
"""

import os
import shutil
import json
from pathlib import Path

def create_build_dirs():
    """Créer les dossiers de build"""
    builds = ['build-chrome', 'build-firefox', 'build-edge']
    for build_dir in builds:
        if os.path.exists(build_dir):
            shutil.rmtree(build_dir)
        os.makedirs(build_dir)
    return builds

def copy_common_files(build_dir):
    """Copier les fichiers communs"""
    common_files = [
        'content.js',
        'injected.js', 
        'panel.css',
        'sw.js',
        'browser-polyfill.js'
    ]
    
    for file in common_files:
        if os.path.exists(file):
            shutil.copy2(file, build_dir)

def build_chrome():
    """Build pour Chrome"""
    print("📦 Building Chrome extension...")
    build_dir = 'build-chrome'
    
    # Copier les fichiers communs
    copy_common_files(build_dir)
    
    # Utiliser le manifest original pour Chrome
    shutil.copy2('manifest.json', build_dir)
    
    print("✅ Chrome extension built in build-chrome/")

def build_firefox():
    """Build pour Firefox"""
    print("🦊 Building Firefox extension...")
    build_dir = 'build-firefox'
    
    # Copier les fichiers communs
    copy_common_files(build_dir)
    
    # Utiliser le manifest Firefox
    shutil.copy2('manifest-firefox.json', os.path.join(build_dir, 'manifest.json'))
    
    print("✅ Firefox extension built in build-firefox/")

def build_edge():
    """Build pour Edge"""  
    print("🌐 Building Edge extension...")
    build_dir = 'build-edge'
    
    # Copier les fichiers communs
    copy_common_files(build_dir)
    
    # Utiliser le manifest Edge
    shutil.copy2('manifest-edge.json', os.path.join(build_dir, 'manifest.json'))
    
    print("✅ Edge extension built in build-edge/")

def create_install_instructions():
    """Créer les instructions d'installation"""
    instructions = """
# 🎥 Fake Camera Extension - Installation Multi-Navigateurs

## Chrome / Chromium
1. Aller dans `chrome://extensions/`
2. Activer le "Mode développeur"
3. Cliquer "Charger l'extension non empaquetée"
4. Sélectionner le dossier `build-chrome/`

## Firefox
1. Aller dans `about:debugging#/runtime/this-firefox`
2. Cliquer "Charger un module complémentaire temporaire"
3. Sélectionner le fichier `manifest.json` dans `build-firefox/`

## Edge
1. Aller dans `edge://extensions/`
2. Activer le "Mode développeur"
3. Cliquer "Charger l'extension décompressée"
4. Sélectionner le dossier `build-edge/`

## Utilisation
1. Installer l'extension dans votre navigateur
2. Aller sur webcamtests.com ou un site VFS Global
3. L'extension s'active automatiquement
4. Utiliser le panneau flottant pour charger des vidéos
"""
    
    with open('INSTALLATION.md', 'w', encoding='utf-8') as f:
        f.write(instructions)

def main():
    """Fonction principale"""
    print("🚀 Building Fake Camera Extension for multiple browsers...")
    
    # Créer les dossiers de build
    builds = create_build_dirs()
    
    # Build pour chaque navigateur
    build_chrome()
    build_firefox() 
    build_edge()
    
    # Créer les instructions
    create_install_instructions()
    
    print("\n🎉 Build terminé ! Extensions prêtes dans :")
    print("   📁 build-chrome/   (Chrome/Chromium)")
    print("   📁 build-firefox/  (Firefox)")
    print("   📁 build-edge/     (Edge)")
    print("\n📖 Voir INSTALLATION.md pour les instructions d'installation")

if __name__ == '__main__':
    main()