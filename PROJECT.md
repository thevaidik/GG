# Project: GameGram

## Architecture
GameGram is a TikTok-style vertical scrolling mini-game platform composed of:
1. **Sample Mini-Game & Standard JS Bridge SDK (`games/cyber-leap/`)**: Zero-dependency HTML5 Canvas 2D game with responsive 9:16 layout, Web Audio API synthesis, and standardized bidirectional JSON bridge protocol supporting iOS WebKit, standalone browser developer HUD, and Node.js headless testing. (Status: COMPLETED & VERIFIED)
2. **Go Backend Server for AWS Lambda (`backend/`)**: Pure Go standard library server operating dual-mode (AWS Lambda custom runtime `provided.al2023` and standalone local HTTP server), embedding static mini-game assets via `embed.FS`, and exposing REST APIs for game discovery, score submission, and leaderboards. Statically compiles for Linux AMD64 (`GOOS=linux GOARCH=amd64`). (Status: COMPLETED & VERIFIED)
3. **iOS Application via xcodegen (`ios/`)**: Declarative `project.yml` project definition compiling to iOS 17.0+ with SwiftUI `.scrollTargetBehavior(.paging)` vertical feed, `WKWebView` integration with memory-safe `WeakScriptMessageHandler` bridge, game lifecycle management (pause/resume on scroll), and Go backend API integration. (Status: COMPLETED & VERIFIED)
4. **Automated Multi-Tier Verification Track (`e2e/`)**: Automated test suites for all components (Node native `node:test`, Go table-driven tests with race detector, `xcodebuild` test suite for iOS, and end-to-end integration harness across Tiers 1–5). (Status: COMPLETED & VERIFIED)

## Feature Inventory
Every feature from the Survey phase appears here with its assigned milestone.
| # | Feature | Description | Milestone | Source | Status |
|---|---------|-------------|-----------|--------|--------|
| 1 | Standard JS Bridge Protocol SDK | Standardized JSON wire envelope, bidirectional message passing, multi-environment transport (WebKit, browser HUD, headless mock) | M1 | Survey (R3) | DONE |
| 2 | Sample Mini-Game ("Cyber Leap") | High-energy vertical 9:16 HTML5 Canvas hopper game with Web Audio synthesis and full bridge protocol integration | M1 | Survey (R3) | DONE |
| 3 | Programmatic Mini-Game Test Suite | Node.js headless test suite verifying protocol lifecycle, message payloads, and gameplay simulation | M1 | Survey (R3) | DONE |
| 4 | Go Server Backend Core & Routing | Standard library HTTP server with Go 1.22+ routing, dual-mode AWS Lambda custom runtime + local HTTP server | M2 | Survey (R2) | DONE |
| 5 | Embedded Static Mini-Game Asset Serving | `embed.FS` game asset serving with MIME resolution, directory index, path traversal defense, CORS | M2 | Survey (R2) | DONE |
| 6 | REST API for Games & Scores | Endpoints `GET /health`, `GET /api/games`, `GET /api/games/{id}`, `POST /api/scores`, `GET /api/leaderboard` | M2 | Survey (R2) | DONE |
| 7 | AWS Lambda Compilation & Packaging | `GOOS=linux GOARCH=amd64` statically linked bootstrap compilation and zip artifact generation | M2 | Survey (R2) | DONE |
| 8 | Go Backend Automated Unit & Integration Tests | Comprehensive table-driven tests with race detection for static serving, score store, and Lambda adapter | M2 | Survey (R2) | DONE |
| 9 | xcodegen Project Specification (`project.yml`) | Complete iOS project configuration for iOS 17.0+ SwiftUI + WebKit app, test targets, ATS permissions | M3 | Survey (R1) | DONE |
| 10 | iOS TikTok-Style Vertical Paging Feed | SwiftUI full-screen vertical swipe feed with `.scrollTargetBehavior(.paging)` and game state management | M3 | Survey (R1) | DONE |
| 11 | iOS WKWebView Integration & JS Bridge Handler | `WKScriptMessageHandler` with `WeakScriptMessageHandler` memory protection, event dispatch, and JS evaluation | M3 | Survey (R1) | DONE |
| 12 | iOS Game Lifecycle & Backend API Client | Lifecycle management (pause on scroll/background, resume on active), Swift REST API client for game fetching & score submission | M3 | Survey (R1) | DONE |
| 13 | iOS Unit Tests & Build Verification | Swift test bundle verifying bridge decoding, model serialization, view model state transitions, and `xcodebuild` validation | M3 | Survey (R1) | DONE |
| 14 | E2E Integration Verification & Hardening | Full end-to-end multi-tier testing (Tiers 1-5) across game, backend, and iOS host integration | M4 | Survey (Final Acceptance) | DONE |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Mini-Game & JS Bridge SDK | Standard JS bridge SDK, Cyber Leap mini-game, Node programmatic test suite | none | DONE |
| M2 | Go AWS Lambda Backend Server | Go HTTP server, Lambda runtime adapter, embedded asset serving, REST APIs, tests, Linux AMD64 build | M1 | DONE |
| M3 | iOS Application via xcodegen | `project.yml`, SwiftUI vertical feed, WKWebView bridge, lifecycle manager, unit tests, xcodebuild verification | M1, M2 | DONE |
| M4 | E2E Integration & Verification | Comprehensive test runner, dual-track verification, final acceptance criteria pass | M1, M2, M3 | DONE |

## Interface Contracts
### Mini-Game ↔ iOS WKWebView (Bridge Protocol)
- Message Handler Name: `gameBridge` (`window.webkit.messageHandlers.gameBridge.postMessage(envelope)`)
- Wire Format (JSON):
  ```json
  {
    "type": "<event_type>",
    "gameId": "cyber-leap",
    "version": "1.0.0",
    "timestamp": 1723816500000,
    "payload": { ... }
  }
  ```
- Game-to-Host Events:
  - `ready`: `{ "gameId": "cyber-leap", "title": "Cyber Leap", "version": "1.0.0" }`
  - `scoreUpdate`: `{ "score": 140, "lines": 14 }`
  - `gameOver`: `{ "finalScore": 420, "highScore": 420, "playDurationMs": 24500 }`
  - `haptic`: `{ "style": "light" | "medium" | "heavy" | "success" | "error" }`
  - `requestAudio`: `{ "sound": "jump" | "score" | "crash" }`
  - `log`: `{ "level": "info" | "warn" | "error", "message": "<str>" }`
- Host-to-Game Commands:
  - Evaluated via: `window.GameGramBridge.receiveCommand('<command>', <json_payload>)`
  - `start`: `{}`
  - `pause`: `{}`
  - `resume`: `{}`
  - `restart`: `{}`
  - `setSoundEnabled`: `{ "enabled": true | false }`
  - `setSafeArea`: `{ "top": 47, "bottom": 34, "left": 0, "right": 0 }`

### iOS App ↔ Go Backend REST API
- `GET /health` -> `200 OK` `{ "status": "ok", "version": "1.0.0" }`
- `GET /api/games` -> `200 OK` `[ { "id": "cyber-leap", "title": "Cyber Leap", "url": "/games/cyber-leap/", "thumbnail": "" } ]`
- `GET /api/games/{id}` -> `200 OK` `{ "id": "cyber-leap", "title": "Cyber Leap", "url": "/games/cyber-leap/" }`
- `POST /api/scores` -> Body: `{ "gameId": "cyber-leap", "playerName": "Player1", "score": 420 }` -> `201 Created` `{ "success": true, "rank": 1, "entry": { ... } }`
- `GET /api/leaderboard?gameId=cyber-leap&limit=10` -> `200 OK` `[ { "rank": 1, "playerName": "Player1", "score": 420, "timestamp": ... } ]`
- `GET /games/cyber-leap/*` -> Static file serving for HTML, JS, CSS, and assets.

## Code Layout
```
/Users/vaidik/Developer/GameGram/
├── games/
│   └── cyber-leap/
│       ├── index.html
│       ├── bridge.js
│       ├── game.js
│       ├── audio.js
│       ├── style.css
│       └── test/
│           └── game_bridge.test.js
├── backend/
│   ├── cmd/
│   │   └── server/
│   │       └── main.go
│   ├── internal/
│   │   ├── api/
│   │   │   ├── router.go
│   │   │   ├── router_test.go
│   │   │   ├── handlers.go
│   │   │   ├── handlers_test.go
│   │   │   ├── static.go
│   │   │   └── static_test.go
│   │   ├── lambda/
│   │   │   ├── adapter.go
│   │   │   └── adapter_test.go
│   │   ├── models/
│   │   │   └── types.go
│   │   └── store/
│   │       ├── store.go
│   │       └── store_test.go
│   ├── static/
│   │   └── games/ (embedded from games/)
│   ├── go.mod
│   └── Makefile
├── ios/
│   ├── project.yml
│   ├── GameGram/
│   │   ├── App/
│   │   │   └── GameGramApp.swift
│   │   ├── Views/
│   │   │   ├── FeedView.swift
│   │   │   ├── GameCardView.swift
│   │   │   ├── GameWebView.swift
│   │   │   ├── GameOverModalView.swift
│   │   │   └── OverlayControlsView.swift
│   │   ├── ViewModels/
│   │   │   └── FeedViewModel.swift
│   │   ├── Bridge/
│   │   │   ├── GameBridgeController.swift
│   │   │   ├── WeakScriptMessageHandler.swift
│   │   │   └── BridgeMessages.swift
│   │   ├── Models/
│   │   │   ├── GameItem.swift
│   │   │   └── ScoreSubmission.swift
│   │   ├── Services/
│   │   │   └── GameGramAPIClient.swift
│   │   └── Resources/
│   │       ├── Assets.xcassets
│   │       └── MiniGames/
│   └── GameGramTests/
│       ├── BridgeMessagesTests.swift
│       ├── GameItemTests.swift
│       └── APIClientTests.swift
├── e2e/
│   ├── test_runner.sh
│   ├── test_e2e.js
│   ├── test_tier5_adversarial.js
│   ├── protocol_validator.js
│   ├── mock_server.js
│   └── harness.js
├── PROJECT.md
├── TEST_INFRA.md
└── TEST_READY.md
```
