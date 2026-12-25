@echo off
setlocal
set "GIT_GRAPH_TARGET=%~f1"
if "%~1"=="" set "GIT_GRAPH_TARGET=%CD%"
cd /d "%~dp0.."
node server\cli.mjs open "%GIT_GRAPH_TARGET%"