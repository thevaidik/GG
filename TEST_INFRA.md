# GameGram Test Infrastructure & Methodology Specification (`TEST_INFRA.md`)

## 1. Overview & Architectural Testing Principles

The GameGram test infrastructure is a comprehensive, opaque-box, multi-tier automated verification system. It ensures that the TikTok-style vertical mini-game feed, standard JavaScript bridge protocol, AWS Lambda-ready Go backend server, and iOS Swift client (`xcodegen`) operate with mathematical precision, memory safety, and high-performance determinism.

### Core Principles
1. **Zero External NPM Dependencies**: The E2E test harness is implemented entirely using Node.js built-in modules (`node:test`, `node:assert`, `node:http`, `node:crypto`, `node:events`, `node:fs`, `node:path`), guaranteeing instant execution and zero supply chain or network proxy vulnerabilities in sandboxed environments.
2. **Four-Tier Verification Matrix**: Every feature is verified across four progressive tiers:
   - **Tier 1: Feature Coverage** (>=5 test cases per feature across all 14 features = >=70 tests)
   - **Tier 2: Boundary & Corner Cases** (>=5 boundary/corner cases per feature across all 14 features = >=70 tests)
   - **Tier 3: Cross-Feature Combinations** (>=14 pairwise cross-component integration tests)
   - **Tier 4: Real-World Application Scenarios** (>=7 end-to-end user workflows and stress scenarios)
   - **Total Minimum Test Count: >=161 Tests**
3. **Progressive Testability & Dual-Mode Execution**: The test harness runs out-of-the-box using an integrated, protocol-accurate in-memory mock server, or against a live Go backend HTTP server (`--live-backend`).
4. **Strict Wire Protocol Validation**: All message envelopes, JSON schemas, HTTP status codes, headers, and Swift model mappings are enforced strictly via `e2e/protocol_validator.js`.

---

## 2. Four-Tier Verification Methodology

```
┌────────────────────────────────────────────────────────────────────────┐
│                   TIER 4: REAL-WORLD SCENARIOS                         │
│           (Full user journeys, doomscrolling stress, tournaments)      │
├────────────────────────────────────────────────────────────────────────┤
│                TIER 3: CROSS-FEATURE INTERACTIONS                      │
│            (Pairwise bridge, router, feed, and store flows)            │
├───────────────────────────────────┬────────────────────────────────────┤
│    TIER 1: FEATURE COVERAGE       │   TIER 2: BOUNDARY & CORNER CASES  │
│   (Happy paths across 14 features)│ (Extremes, fuzzing, error recovery)│
└───────────────────────────────────┴────────────────────────────────────┘
```

### Tier 1: Feature Coverage (70 Tests)
Covers the primary behavior, interface contracts, and core functionality for each of the 14 features defined in the `PROJECT.md` Feature Inventory.

### Tier 2: Boundary & Corner Cases (70 Tests)
Exercises extreme boundary conditions, malformed inputs, rapid event flooding, empty states, security path traversals, concurrency races, and error recovery for each of the 14 features.

### Tier 3: Cross-Feature Combinations (14 Tests)
Validates pairwise interactions between architectural subsystems (e.g. JS Bridge ↔ Swift WebView, Go Router ↔ Static Embedded FS, REST API ↔ Score Store, Feed ViewModel ↔ Bridge Lifecycle).

### Tier 4: Real-World Application Scenarios (7 Tests)
Validates realistic end-to-end multi-step user workflows, offline network failure recovery, AWS Lambda cold starts, memory leak prevention during rapid feed scrolling, and multi-player tournament leaderboard aggregation.

---

## 3. Complete Feature Mapping Matrix (14 Features × 4 Tiers)

### Feature 1: Standard JS Bridge Protocol SDK (M1, Survey R3)
- **Tier 1 (Feature Coverage)**:
  - `T1_F1_01_EnvelopeStructure`: Validates that Bridge message envelope contains `type`, `gameId`, `version`, `timestamp`, and `payload` with valid types.
  - `T1_F1_02_ReadyEventDispatch`: Validates that `ready` event emits correct payload with capabilities, aspect ratio, and title.
  - `T1_F1_03_ScoreUpdateDispatch`: Validates that `scoreUpdate` emits valid payload with numeric score, increment, combo, and multiplier.
  - `T1_F1_04_GameOverDispatch`: Validates that `gameOver` emits valid payload with finalScore, highScore, isNewHighScore, duration, and stats.
  - `T1_F1_05_HapticAndAudioDispatch`: Validates that `haptic` and `requestAudio` events emit valid styles and sound names.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F1_01_ZeroAndNegativeScores`: Asserts bridge handles score values of 0, large integers (`Number.MAX_SAFE_INTEGER`), and rejects `NaN`.
  - `T2_F1_02_MalformedHostPayloads`: Asserts `handleHostMessage` safely handles invalid JSON strings, undefined payloads, and null values without throwing unhandled exceptions.
  - `T2_F1_03_RapidEventFlooding`: Asserts bridge listener handles 1,000 rapid event dispatches without dropping messages or corrupting listener sets.
  - `T2_F1_04_UnregisterListeners`: Asserts `off()` and unsubscriber functions properly remove listeners and prevent memory leaks.
  - `T2_F1_05_CustomTransportFallback`: Asserts fallback behavior when `window.webkit` is missing and custom transport or console logger is active.

### Feature 2: Sample Mini-Game ("Cyber Leap") (M1, Survey R3)
- **Tier 1 (Feature Coverage)**:
  - `T1_F2_01_InitialGameState`: Asserts initial state starts at score 0, unpaused, ready for start signal.
  - `T1_F2_02_JumpPhysicsSimulation`: Simulates jump action, asserts upward velocity, gravity acceleration, and platform landing.
  - `T1_F2_03_CollectiblePickupScoreIncrement`: Simulates player colliding with photon orb gem, asserts score increases and combo increments.
  - `T1_F2_04_ObstacleCollisionGameOver`: Simulates collision with hazard barrier, asserts game transitions to `gameOver` state and halts loop.
  - `T1_F2_05_RestartResetState`: Simulates restart command, asserts score, platform state, and physics reset to initial conditions.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F2_01_DoubleJumpExhaustion`: Asserts player cannot jump more than 2 consecutive times in mid-air without landing on a platform.
  - `T2_F2_02_ExtremeDeltaTimeClamping`: Asserts game physics clamps large delta time spikes (e.g. 5000ms tab freeze) to prevent tunneling through platforms.
  - `T2_F2_03_ZeroDPRAndHighDPRScaling`: Asserts canvas scaling calculations handle DPR=1, DPR=2, DPR=3, and fractional DPR values accurately.
  - `T2_F2_04_RapidPauseResumeToggling`: Asserts 50 rapid pause/resume cycles maintain consistent physics state and do not accumulate speed drift.
  - `T2_F2_05_ScreenBoundaryContainment`: Asserts player X position is clamped within 9:16 viewport width (0 to 360 logical units).

### Feature 3: Programmatic Mini-Game Test Suite (M1, Survey R3)
- **Tier 1 (Feature Coverage)**:
  - `T1_F3_01_HeadlessMockEnvironment`: Asserts headless DOM stubs (window, document, canvas, audio) initialize correctly for headless test execution.
  - `T1_F3_02_DeterministicLoopStepping`: Asserts test runner can deterministically step game loop frames with fixed time delta.
  - `T1_F3_03_BridgeMessageCaptureHarness`: Asserts harness captures and queues all outbound bridge messages for assertions.
  - `T1_F3_04_SimulatedInputInjection`: Asserts programmatic tap, double tap, and keypress events trigger appropriate game responses.
  - `T1_F3_05_LifecycleAssertionContract`: Asserts full boot -> play -> score -> death -> restart lifecycle passes all contract checks.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F3_01_MissingCanvasContextErrorHandling`: Asserts headless runner fails gracefully if Canvas 2D context creation returns null.
  - `T2_F3_02_TimeoutOnStalledReadyEvent`: Asserts test harness enforces a strict timeout if a game fails to emit `ready` within allotted window.
  - `T2_F3_03_OutdatedProtocolVersionRejection`: Asserts test harness detects and flags incompatible protocol versions (e.g. "0.9.0" vs "1.0.0").
  - `T2_F3_04_ConcurrentGameInstanceIsolation`: Asserts two separate headless game instances running in the same process do not leak state to each other.
  - `T2_F3_05_NonNumericScorePayloadRejection`: Asserts test validator flags non-numeric or string score payloads in `scoreUpdate`.

### Feature 4: Go Server Backend Core & Routing (M2, Survey R2)
- **Tier 1 (Feature Coverage)**:
  - `T1_F4_01_HealthEndpointStatus`: Asserts `GET /health` returns status 200 with JSON payload `{"status":"ok", ...}`.
  - `T1_F4_02_GoRoutingMatching`: Asserts standard library router correctly matches exact paths and parameterized paths.
  - `T1_F4_03_CorsHeaderValidation`: Asserts all responses include `Access-Control-Allow-Origin: *` and proper preflight headers for `OPTIONS`.
  - `T1_F4_04_NotFoundRouteHandling`: Asserts undefined routes return 404 with standard JSON error response.
  - `T1_F4_05_MethodNotAllowedRejection`: Asserts invalid HTTP methods for an endpoint (e.g. `POST /health`) return 405 Method Not Allowed.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F4_01_MalformedUrlPathDecoding`: Asserts router handles encoded characters, double slashes (`//api//games`), and trailing slashes gracefully.
  - `T2_F4_02_LargeHeaderStress`: Asserts server handles request headers up to 8KB without buffer overflow or connection crash.
  - `T2_F4_03_ConcurrentHealthRequests`: Asserts server handles 100 concurrent `GET /health` requests with 0 errors and sub-10ms response times.
  - `T2_F4_04_PanicRecoveryMiddleware`: Asserts runtime panic in a handler is intercepted by middleware and returns 500 Internal Server Error without killing server.
  - `T2_F4_05_EmptyAndNullBodyHandling`: Asserts POST requests with empty body or null content type receive 400 Bad Request.

### Feature 5: Embedded Static Mini-Game Asset Serving (M2, Survey R2)
- **Tier 1 (Feature Coverage)**:
  - `T1_F5_01_IndexHtmlServing`: Asserts `GET /games/cyber-leap/` and `GET /games/cyber-leap/index.html` return `text/html; charset=utf-8` and 200 OK.
  - `T1_F5_02_JavaScriptMimeServing`: Asserts `GET /games/cyber-leap/game.js` returns `application/javascript; charset=utf-8`.
  - `T1_F5_03_CssMimeServing`: Asserts `GET /games/cyber-leap/style.css` returns `text/css; charset=utf-8`.
  - `T1_F5_04_CacheControlHeaders`: Asserts static assets include `Cache-Control: public, max-age=3600` headers.
  - `T1_F5_05_SecurityNosniffHeader`: Asserts static asset responses include `X-Content-Type-Options: nosniff`.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F5_01_DirectoryTraversalDefense`: Asserts requests with `../` (e.g. `GET /games/cyber-leap/../../etc/passwd`) are blocked with 400 or 404.
  - `T2_F5_02_NonExistentStaticAsset`: Asserts `GET /games/cyber-leap/missing.png` returns 404 Not Found.
  - `T2_F5_03_WasmMimeTypeResolution`: Asserts `.wasm` file requests return `application/wasm` Content-Type.
  - `T2_F5_04_CaseSensitivityHandling`: Asserts case matching behavior on paths (`GET /games/CYBER-LEAP/` vs `/games/cyber-leap/`).
  - `T2_F5_05_ByteRangeRequests`: Asserts static handler handles HTTP Range requests (206 Partial Content / 200 OK) correctly for media streaming.

### Feature 6: REST API for Games & Scores (M2, Survey R2)
- **Tier 1 (Feature Coverage)**:
  - `T1_F6_01_GetGamesList`: Asserts `GET /api/games` returns list of registered games with id, title, entry_point, and orientation.
  - `T1_F6_02_GetGameDetail`: Asserts `GET /api/games/cyber-leap` returns detailed game metadata.
  - `T1_F6_03_PostScoreValid`: Asserts `POST /api/scores` with valid payload creates score, returns 201 Created with rank and is_high_score.
  - `T1_F6_04_GetLeaderboardSorted`: Asserts `GET /api/leaderboard?game_id=cyber-leap` returns scores sorted descending by score value.
  - `T1_F6_05_LeaderboardLimitQuery`: Asserts `GET /api/leaderboard?game_id=cyber-leap&limit=3` returns at most 3 records.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F6_01_ScoreValidationNegative`: Asserts `POST /api/scores` with negative score `-50` returns 400 Bad Request.
  - `T2_F6_02_ScoreValidationMissingFields`: Asserts `POST /api/scores` with missing `game_id` or `player_id` returns 400 Bad Request.
  - `T2_F6_03_ScoreUnknownGameId`: Asserts `POST /api/scores` with unregistered `game_id="unknown_game"` returns 404 Not Found.
  - `T2_F6_04_LeaderboardTiedScores`: Asserts scores with equal points are ranked deterministically by timestamp (earlier timestamp gets higher rank).
  - `T2_F6_05_ExtremelyLongPlayerName`: Asserts player names exceeding 128 characters are either truncated or rejected with 400 Bad Request.

### Feature 7: AWS Lambda Compilation & Packaging (M2, Survey R2)
- **Tier 1 (Feature Coverage)**:
  - `T1_F7_01_ApiGatewayV2EventMapping`: Asserts Lambda adapter correctly parses APIGatewayV2HTTPRequest JSON into http.Request.
  - `T1_F7_02_ApiGatewayV2ResponseFormat`: Asserts Lambda adapter correctly formats http.Response into APIGatewayV2HTTPResponse JSON.
  - `T1_F7_03_LambdaBase64BinaryEncoding`: Asserts binary responses (images, wasm) are base64 encoded with `isBase64Encoded: true`.
  - `T1_F7_04_LambdaPathParametersExtraction`: Asserts path parameters in Lambda event (`rawPath: /api/games/cyber-leap`) are preserved.
  - `T1_F7_05_LambdaHeaderMultiValueSupport`: Asserts multi-value headers and cookies in Lambda events are translated properly.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F7_01_LambdaEmptyBody`: Asserts Lambda adapter handles GET requests with empty or null body without panicking.
  - `T2_F7_02_LambdaBase64RequestBody`: Asserts Lambda adapter decodes incoming base64-encoded POST request bodies correctly.
  - `T2_F7_03_LambdaMissingRequestContext`: Asserts adapter provides safe defaults when requestContext is missing or malformed.
  - `T2_F7_04_LambdaFunctionUrlCompat`: Asserts adapter supports AWS Lambda Function URL invocation format.
  - `T2_F7_05_LambdaStatusCodePassthrough`: Asserts custom HTTP status codes (201, 204, 400, 404, 500) are accurately set in Lambda response.

### Feature 8: Go Backend Automated Unit & Integration Tests (M2, Survey R2)
- **Tier 1 (Feature Coverage)**:
  - `T1_F8_01_StoreConcurrentWriteSafety`: Asserts in-memory score store handles concurrent writes with `sync.RWMutex` without data races.
  - `T1_F8_02_StoreRankCalculationAccuracy`: Asserts store computes exact rank when new high scores, median scores, and low scores are inserted.
  - `T1_F8_03_StoreGameLookup`: Asserts store returns existing game metadata and error on missing game.
  - `T1_F8_04_RouterIntegrationWithStore`: Asserts router and handlers interact with store correctly through full request-response cycle.
  - `T1_F8_05_DualModeEnvironmentDetection`: Asserts backend selects Lambda mode if `AWS_LAMBDA_RUNTIME_API` is present and Standalone mode otherwise.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F8_01_StoreMaxEntriesRetention`: Asserts leaderboard store gracefully manages large collections of scores (e.g. 10,000 items) without memory explosion.
  - `T2_F8_02_StoreZeroScoresHandling`: Asserts querying leaderboard for a game with zero submitted scores returns an empty array `[]` (not null).
  - `T2_F8_03_ConcurrentDuplicatePlayerSubmissions`: Asserts multiple simultaneous submissions for the same player update high score cleanly.
  - `T2_F8_04_StoreResetStateMethod`: Asserts store reset/clear helper clears all records cleanly between test runs.
  - `T2_F8_05_SpecialCharactersInQuery`: Asserts leaderboard query params with URL-encoded special characters (e.g. `?game_id=cyber%2Dleap`) decode correctly.

### Feature 9: xcodegen Project Specification (`project.yml`) (M3, Survey R1)
- **Tier 1 (Feature Coverage)**:
  - `T1_F9_01_ProjectYmlSchemaValidation`: Asserts `project.yml` contains required keys: `name`, `options`, `targets`, `schemes`.
  - `T1_F9_02_TargetConfigurations`: Asserts targets `GameGram` (application) and `GameGramTests` (bundle.unit-test) are defined.
  - `T1_F9_03_FrameworkDependencies`: Asserts WebKit, SwiftUI, AVFoundation, and AudioToolbox frameworks are linked to application target.
  - `T1_F9_04_AppTransportSecuritySetting`: Asserts `INFOPLIST_KEY_NSAppTransportSecurity_NSAllowsArbitraryLoads: YES` is set for local dev HTTP.
  - `T1_F9_05_DeploymentTargetSettings`: Asserts deployment target is iOS 17.0+ and Swift version is 5.0+.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F9_01_TestTargetBundleLoaderLinkage`: Asserts `TEST_HOST` and `BUNDLE_LOADER` point to `GameGram.app` executable.
  - `T2_F9_02_ExclusionPatternsValidation`: Asserts `.DS_Store` and non-source files are excluded in sources glob.
  - `T2_F9_03_PortraitOrientationConstraint`: Asserts `INFOPLIST_KEY_UISupportedInterfaceOrientations` restricts orientation to Portrait.
  - `T2_F9_04_IntermediateGroupsEnabled`: Asserts `createIntermediateGroups: true` option is specified for deterministic folder mapping.
  - `T2_F9_05_UserScriptSandboxingSetting`: Asserts `ENABLE_USER_SCRIPT_SANDBOXING: NO` is configured to prevent build script execution failures.

### Feature 10: iOS TikTok-Style Vertical Paging Feed (M3, Survey R1)
- **Tier 1 (Feature Coverage)**:
  - `T1_F10_01_PagingScrollBehaviorSpec`: Asserts SwiftUI feed specification utilizes `.scrollTargetBehavior(.paging)`.
  - `T1_F10_02_ContainerRelativeFrameSpec`: Asserts feed cells use `.containerRelativeFrame(.vertical, count: 1, span: 1, spacing: 0)`.
  - `T1_F10_03_FeedViewModelGameListLoading`: Asserts `FeedViewModel` manages an observable list of `GameItem` instances.
  - `T1_F10_04_ActiveGameIdTracking`: Asserts `activeGameId` tracks the currently visible feed cell during scroll.
  - `T1_F10_05_OverlayControlsRendering`: Asserts score badge, mute button, like button, and restart button overlay structure is defined.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F10_01_EmptyFeedStateHandling`: Asserts feed displays empty state / placeholder view when game list is empty.
  - `T2_F10_02_SingleGameFeedBehavior`: Asserts feed functions correctly when only 1 game is present (no out-of-bounds index errors).
  - `T2_F10_03_RapidScrollIndexFlipping`: Asserts feed state machine handles rapid index transitions (e.g. index 0 -> 1 -> 2 -> 1 -> 0) without race conditions.
  - `T2_F10_04_MuteStateGlobalPersistence`: Asserts audio mute toggle state persists across feed cell transitions.
  - `T2_F10_05_SafeAreasInsetsPropagation`: Asserts safe area top/bottom insets (notch / home indicator) are passed into cell layout.

### Feature 11: iOS WKWebView Integration & JS Bridge Handler (M3, Survey R1)
- **Tier 1 (Feature Coverage)**:
  - `T1_F11_01_WeakScriptMessageHandlerProxy`: Asserts `WeakScriptMessageHandler` retains delegate weakly to prevent retain cycles.
  - `T1_F11_02_UserContentControllerRegistration`: Asserts message handler `gameBridge` is registered on `WKUserContentController`.
  - `T1_F11_03_BridgeMessageDecodingInSwift`: Asserts incoming JS message dictionary is decodable into Swift `BridgeMessage` model.
  - `T1_F11_04_EvaluateJavaScriptCommandExecution`: Asserts host commands (`start`, `pause`, `resume`, `restart`) format valid JS evaluation strings.
  - `T1_F11_05_HapticFeedbackTriggerMapping`: Asserts haptic message styles (`light`, `medium`, `heavy`, `success`, `error`) map to native iOS feedback generators.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F11_01_NilDelegateWeakHandlerSafety`: Asserts `WeakScriptMessageHandler` does not crash when delegate is deallocated (nil safe).
  - `T2_F11_02_MalformedScriptMessagePayload`: Asserts Swift receiver gracefully drops messages with missing `type` or corrupt `payload` without crashing.
  - `T2_F11_03_UnrecognizedMessageType`: Asserts receiver ignores unrecognized event types without error.
  - `T2_F11_04_WebContentProcessTerminationRecovery`: Asserts `GameWebViewCoordinator` handles `webViewWebContentProcessDidTerminate` by triggering reload.
  - `T2_F11_05_InjectionAtDocumentStart`: Asserts bridge bootstrap script injection is configured at `.atDocumentStart` on main frame only.

### Feature 12: iOS Game Lifecycle & Backend API Client (M3, Survey R1)
- **Tier 1 (Feature Coverage)**:
  - `T1_F12_01_ScrollOffscreenPauseDispatch`: Asserts scrolling away from a cell triggers `pause` command and mutes cell audio.
  - `T1_F12_02_ScrollOnscreenResumeDispatch`: Asserts scrolling onto a cell triggers `resume` command and restores audio state.
  - `T1_F12_03_AppBackgroundPauseDispatch`: Asserts app entering background (`scenePhase == .background`) triggers `pause` on active game.
  - `T1_F12_04_AppActiveResumeDispatch`: Asserts app returning to active (`scenePhase == .active`) triggers `resume` on active game.
  - `T1_F12_05_ScoreSubmissionOnGameOver`: Asserts `gameOver` bridge event automatically triggers `POST /api/scores` submission via API client.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F12_01_OfflineLocalGameFallback`: Asserts API client falls back to bundled local HTML5 assets when backend server is unreachable.
  - `T2_F12_02_ScoreSubmissionNetworkFailureRetry`: Asserts score submission failure does not block user UI and logs error cleanly.
  - `T2_F12_03_DuplicateResumeIdempotence`: Asserts multiple consecutive `resume` calls on an already active game produce no side effects.
  - `T2_F12_04_SimultaneousBackgroundAndScrollEvent`: Asserts state machine resolves race between backgrounding and scroll transition cleanly.
  - `T2_F12_05_MemoryReclamationOnDeepScroll`: Asserts WebViews beyond adjacent buffer window ($n \pm 1$) are eligible for SwiftUI memory reclamation.

### Feature 13: iOS Unit Tests & Build Verification (M3, Survey R1)
- **Tier 1 (Feature Coverage)**:
  - `T1_F13_01_BridgeMessagesTestsValidation`: Asserts Swift unit tests verify decoding of `ready`, `scoreUpdate`, and `gameOver` JSON payloads.
  - `T1_F13_02_GameItemTestsValidation`: Asserts Swift unit tests verify model serialization, default values, and computed properties.
  - `T1_F13_03_APIClientTestsValidation`: Asserts Swift unit tests verify URLSession request formation and JSON response parsing.
  - `T1_F13_04_FeedViewModelTestsValidation`: Asserts Swift unit tests verify active index transitions, mute toggles, and game load states.
  - `T1_F13_05_XcodebuildTestRunnerFlags`: Asserts test invocation script includes required flags: `DEVELOPER_DIR`, `-derivedDataPath`, `CODE_SIGNING_ALLOWED=NO`.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F13_01_CorruptJsonResponseDecodingError`: Asserts unit tests verify API client error handling on malformed JSON server responses.
  - `T2_F13_02_NilOptionalFieldsInModelDecoding`: Asserts unit tests verify models decode correctly when optional fields (`description`, `author`, `stats`) are null/missing.
  - `T2_F13_03_ZeroDurationGameItemPlayback`: Asserts unit tests verify score calculation when duration is 0 or negative.
  - `T2_F13_04_ParallelTestExecutionIsolation`: Asserts test suite targets run independently without shared mutable static state.
  - `T2_F13_05_MissingLocalResourceBundleHandling`: Asserts unit tests verify fallback behavior when bundled resource file is missing.

### Feature 14: E2E Integration Verification & Hardening (M4, Survey Final Acceptance)
- **Tier 1 (Feature Coverage)**:
  - `T1_F14_01_MultiTierTestRunnerExecution`: Asserts test runner script executes all tiers and outputs structured summary.
  - `T1_F14_02_DualTrackMockAndLiveSupport`: Asserts test harness can switch seamlessly between in-memory mock backend and live HTTP backend.
  - `T1_F14_03_ProtocolContractConsistencyAudit`: Asserts wire format schemas match across JS SDK, Go backend, and iOS Swift models.
  - `T1_F14_04_ZeroDependencyExecutionVerification`: Asserts all tests execute with zero external npm dependencies using Node.js built-in packages.
  - `T1_F14_05_ExitCodeAndSummaryFidelity`: Asserts runner outputs exit code 0 on full success and non-zero on failure.
- **Tier 2 (Boundary & Corner Cases)**:
  - `T2_F14_01_PartialTierExecutionFiltering`: Asserts runner supports executing single tiers (`--tier=1`, `--tier=2`, `--tier=3`, `--tier=4`).
  - `T2_F14_02_ServerPortConflictHandling`: Asserts mock server finds an available ephemeral port if default port is occupied.
  - `T2_F14_03_InvalidCommandLineFlagRejection`: Asserts runner rejects unknown flags with clear usage help and non-zero exit code.
  - `T2_F14_04_HighConcurrencyExecutionSafety`: Asserts test harness runs 50 concurrent test sessions without socket exhaustion or deadlocks.
  - `T2_F14_05_EnvironmentVariableOverrideSupport`: Asserts environment variables (`PORT`, `TEST_TIER`, `LIVE_BACKEND_URL`) override defaults correctly.

---

### Tier 3: Cross-Feature Combinations (14 Pairwise Tests)
- `T3_PAIR_01_BridgeSDK_CyberLeap_GameLoop (F1 + F2)`: Cyber Leap game engine connects to Bridge SDK, boots up, emits `ready`, handles `start`, increments score, emits `scoreUpdate`, and on obstacle collision emits `gameOver` through the bridge.
- `T3_PAIR_02_BridgeSDK_WebKitHandler_Contract (F1 + F11)`: JavaScript Bridge SDK output conforms exactly to Swift `WeakScriptMessageHandler` / `BridgeMessage` decodable dictionary structure.
- `T3_PAIR_03_GoServer_StaticAssetServing_Delivery (F4 + F5)`: Go HTTP router delivers embedded Cyber Leap static assets (`index.html`, `bridge.js`, `game.js`, `style.css`) with correct MIME types and security headers.
- `T3_PAIR_04_StaticServing_RestApi_Coexistence (F5 + F6)`: Both static mini-game files (`/games/cyber-leap/*`) and REST API endpoints (`/api/games`, `/api/scores`) operate seamlessly on the same Go router without route collision.
- `T3_PAIR_05_RestApi_iOSApiClient_Contract (F6 + F12)`: iOS `APIClient` model serialization matches Go server REST API JSON schemas for game discovery and score submissions.
- `T3_PAIR_06_Xcodegen_SwiftUIPagingFeed_Integration (F9 + F10)`: `project.yml` targets and iOS 17 deployment configuration fully support SwiftUI `.scrollTargetBehavior(.paging)` and `.containerRelativeFrame`.
- `T3_PAIR_07_FeedViewModel_WKWebViewBridge_Lifecycle (F10 + F11)`: Scrolling `FeedViewModel` from Game A to Game B invokes `pause` on Game A's WebView bridge and `resume` on Game B's WebView bridge.
- `T3_PAIR_08_WKWebViewBridge_GameLifecycle_Scoring (F11 + F12)`: Bridge `gameOver` event received by native handler triggers `FeedViewModel` score recording and dispatches backend score submission.
- `T3_PAIR_09_GoServer_LambdaAdapter_Transformation (F4 + F7)`: Go server core router executes inside the AWS Lambda custom runtime adapter, processing APIGatewayV2 events and generating valid API Gateway responses.
- `T3_PAIR_10_CyberLeap_RestApi_ScorePipeline (F2 + F6)`: Gameplay session final score from Cyber Leap engine is submitted via `POST /api/scores`, creating a new leaderboard rank verified via `GET /api/leaderboard`.
- `T3_PAIR_11_BridgeSDK_iOSLifecycle_AudioMuteSync (F1 + F12)`: Host toggling sound in iOS UI dispatches `setSoundEnabled` command to Bridge SDK, which mutes audio synthesizer in the mini-game.
- `T3_PAIR_12_RestApi_GoStore_Concurrency (F6 + F8)`: REST API score submission endpoints interact safely with thread-safe `ScoreStore` under high concurrent load.
- `T3_PAIR_13_Xcodegen_SwiftUnitTests_TargetLinkage (F9 + F13)`: `project.yml` correctly links `GameGramTests` test bundle to `GameGram` application target with `TEST_HOST` resolution.
- `T3_PAIR_14_ProgrammaticTestSuite_E2EHardening (F3 + F14)`: Headless game test runner integrates into top-level E2E test runner, validating multi-game suites in unified CI execution.

---

### Tier 4: Real-World Application Scenarios (7 Scenarios)
- `T4_SCENARIO_01_FullUserSession_OnboardingToLeaderboard`: Full end-to-end player journey: App launches, queries `GET /api/games`, loads Cyber Leap game assets, emits `ready`, receives `start`, plays 3 progressive difficulty levels accumulating score, encounters game over, submits score to `POST /api/scores`, and queries `GET /api/leaderboard` to verify rank #1 placement.
- `T4_SCENARIO_02_RapidFeedDoomscrolling_LifecycleStress`: User rapidly swipes through 20 feed items: verifies that offscreen WebViews receive `pause` and `setSoundEnabled(false)`, active WebView receives `resume`, no audio overlap occurs, and memory/message queues remain clean without leakage.
- `T4_SCENARIO_03_OfflineMode_NetworkDisruptionRecovery`: Device starts offline or server drops: iOS client detects connection failure, falls back to bundled local HTML5 game assets, allows offline play and scoring, buffers score submission, and syncs score to backend once connection is restored.
- `T4_SCENARIO_04_AWSLambda_ColdStart_BatchSubmission`: Simulates AWS Lambda cold start: first invocation initializes runtime adapter and router, serves static assets, followed by a burst of 50 concurrent score submissions, validating sub-15ms processing, correct rankings, and binary asset base64 encoding.
- `T4_SCENARIO_05_MemoryLeak_WeakReference_RecycleCycle`: Simulates opening and closing 100 consecutive game WebViews: asserts `WeakScriptMessageHandler` proxy prevents memory retention of deallocated coordinators, event listeners are cleaned up, and zero orphaned timers remain.
- `T4_SCENARIO_06_AdversarialFuzzing_MalformedPayloadRecovery`: Injects heavily corrupted payloads (truncated JSON, SQL/HTML injection strings, NaN/Infinity scores, unexpected types, 1MB strings) into Bridge SDK, REST APIs, and Lambda adapter, asserting all layers reject gracefully with 400 Bad Request / error events without crashing.
- `T4_SCENARIO_07_MultiPlayerTournament_LeaderboardAggregation`: Simulates a multi-player tournament where 10 distinct players submit multiple scores concurrently across multiple games: verifies thread-safe store updates, correct rank calculations, high-score deduplication, and pagination limits across all games.

---

## 4. Test Runner & Execution Commands

### Running the Entire Multi-Tier Test Suite
```bash
# Execute via the unified test runner bash script
bash e2e/test_runner.sh

# Or directly via Node.js native test runner
node --test e2e/test_e2e.js
```

### Running Specific Tiers
```bash
# Run Tier 1: Feature Coverage only (>=70 tests)
bash e2e/test_runner.sh --tier=1

# Run Tier 2: Boundary & Corner Cases only (>=70 tests)
bash e2e/test_runner.sh --tier=2

# Run Tier 3: Cross-Feature Combinations only (>=14 tests)
bash e2e/test_runner.sh --tier=3

# Run Tier 4: Real-World Scenarios only (>=7 tests)
bash e2e/test_runner.sh --tier=4
```

### Running Against a Live Go Backend
```bash
# Launch Go backend in another terminal:
# (cd backend && go run ./cmd/server)

# Execute test suite against live server
bash e2e/test_runner.sh --live-backend=http://localhost:8080
```

### Additional Flags
- `--verbose`: Prints detailed per-test log outputs and payload traces.
- `--bail`: Terminates execution on the first encountered failure.
- `--help`: Displays runner CLI documentation.

---

## 5. Pass / Fail Semantics & Exit Codes

| Exit Code | Meaning | Action |
|---|---|---|
| `0` | **PASS**: All test assertions succeeded across all requested tiers. | CI build passes, ready for milestone promotion. |
| `1` | **FAIL**: One or more assertions failed or raised an unexpected exception. | Inspect failure stack trace, identify feature regression. |
| `2` | **INVALID ARGS**: Unknown CLI flag or invalid tier specified. | Review `bash e2e/test_runner.sh --help`. |
| `3` | **ENV ERROR**: Missing runtime prerequisite (e.g. Node.js not found). | Ensure Node.js 18+ is installed in PATH. |

---

## 6. Test File Architecture

```
e2e/
├── test_runner.sh            # Standalone executable CLI runner with formatted reports
├── test_e2e.js               # Multi-tier test suite using node:test and node:assert
├── harness.js                # Headless game/DOM runtime, WebKit mock host, and API client
├── mock_server.js            # Protocol-compliant in-memory Go Lambda HTTP server
└── protocol_validator.js     # Wire schema, envelope, and contract validator
```
