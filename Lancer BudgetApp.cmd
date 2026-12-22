@echo off
setlocal
title BudgetApp
cd /d "%~dp0"
echo.
echo   BudgetApp - lancement de l'application
echo.
where node >nul 2>nul
if errorlevel 1 goto missingnode
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)"
if errorlevel 1 goto missingnode
if exist "node_modules\vite\bin\vite.js" goto build
echo Installation des dependances...
call npm ci
if errorlevel 1 goto failed
:build
echo Preparation de la version a jour...
call npm run build
if errorlevel 1 goto failed
echo.
echo Gardez cette fenetre ouverte pendant l'utilisation.
echo Pour arreter l'application : Ctrl+C ou fermez cette fenetre.
echo.
node --env-file-if-exists=.env server/index.mjs --open
if errorlevel 1 goto failed
exit /b 0
:missingnode
echo Installez Node.js 22.13 ou superieur, puis relancez ce fichier.
echo https://nodejs.org/
pause
exit /b 1
:failed
echo.
echo Le lancement a echoue. Consultez le message ci-dessus.
echo Si le port est occupe, fermez l'autre serveur BudgetApp puis reessayez.
pause
exit /b 1
