# 💼 MamaMoHiligMagApply

A Chrome browser extension that automatically fills job application forms using AI-powered CV parsing.

## Features

- Upload your CV as `.txt` and let AI extract your profile automatically
- Intelligently fills form fields using a confidence scoring system
- Handles split name fields (First Name / Middle Name / Last Name)
- Supports Google Forms, LinkedIn, JobStreet, Indeed, Kalibrr
- Custom fields for any extra info job sites ask for
- MutationObserver auto-fills dynamic modals and multi-step forms
- Falls back to keyword matching if no API key is set

## Tech Stack

- Vanilla JavaScript, HTML, CSS
- Chrome Extension Manifest V3
- Groq API (llama-3.3-70b-versatile) — free tier, no credit card needed

## Setup

1. Clone this repository
2. Open Chrome → `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** → select the project folder
5. Get a free Groq API key at [console.groq.com](https://console.groq.com)
6. Click the extension icon → CV tab → paste your API key
7. Export your CV as `.txt` → upload → Extract Info with AI
8. Go to any job site → Apply tab → Auto-Fill This Page

## Folder Structure