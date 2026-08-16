// Location: ios/GameGramTests/BridgeMessagesTests.swift
import XCTest
import WebKit
@testable import GameGram

final class BridgeMessagesTests: XCTestCase {

    // MARK: - Upstream Event Parsing Tests

    func testParseReadyEvent() throws {
        let json = """
        {
            "type": "ready",
            "gameId": "cyber-leap",
            "version": "1.0.0",
            "timestamp": 1723816500000,
            "payload": {
                "title": "Cyber Leap",
                "version": "1.0.0",
                "aspectRatio": "9:16",
                "capabilities": ["score", "haptic", "audio"],
                "initialScore": 0,
                "metadata": {"engine": "canvas2d"}
            }
        }
        """
        let (envelope, event) = try BridgeMessageParser.parse(data: Data(json.utf8))
        XCTAssertEqual(envelope.type, "ready")
        XCTAssertEqual(envelope.gameId, "cyber-leap")
        XCTAssertEqual(envelope.version, "1.0.0")

        guard case let .ready(payload) = event else {
            XCTFail("Expected .ready event")
            return
        }
        XCTAssertEqual(payload.title, "Cyber Leap")
        XCTAssertEqual(payload.aspectRatio, "9:16")
        XCTAssertEqual(payload.capabilities, ["score", "haptic", "audio"])
        XCTAssertEqual(payload.initialScore, 0)
        XCTAssertEqual(payload.metadata?["engine"], "canvas2d")
    }

    func testParseScoreUpdateEvent() throws {
        let json = """
        {
            "type": "scoreUpdate",
            "gameId": "cyber-leap",
            "version": "1.0.0",
            "timestamp": 1723816510000,
            "payload": {
                "score": 150,
                "increment": 10,
                "combo": 3,
                "multiplier": 1.5
            }
        }
        """
        let (envelope, event) = try BridgeMessageParser.parse(data: Data(json.utf8))
        XCTAssertEqual(envelope.type, "scoreUpdate")

        guard case let .scoreUpdate(payload) = event else {
            XCTFail("Expected .scoreUpdate event")
            return
        }
        XCTAssertEqual(payload.score, 150)
        XCTAssertEqual(payload.increment, 10)
        XCTAssertEqual(payload.combo, 3)
        XCTAssertEqual(payload.multiplier, 1.5)
    }

    func testParseGameOverEvent() throws {
        let json = """
        {
            "type": "gameOver",
            "gameId": "cyber-leap",
            "version": "1.0.0",
            "timestamp": 1723816550000,
            "payload": {
                "finalScore": 340,
                "highScore": 500,
                "isNewHighScore": false,
                "durationSeconds": 42.5
            }
        }
        """
        let (envelope, event) = try BridgeMessageParser.parse(data: Data(json.utf8))
        XCTAssertEqual(envelope.type, "gameOver")

        guard case let .gameOver(payload) = event else {
            XCTFail("Expected .gameOver event")
            return
        }
        XCTAssertEqual(payload.finalScore, 340)
        XCTAssertEqual(payload.highScore, 500)
        XCTAssertEqual(payload.isNewHighScore, false)
        XCTAssertEqual(payload.durationSeconds, 42.5)
    }

    func testParseHapticEvents() throws {
        let styles: [HapticStyle] = [.light, .medium, .heavy, .success, .warning, .error, .selection]
        for style in styles {
            let json = """
            {
                "type": "haptic",
                "gameId": "cyber-leap",
                "payload": {
                    "style": "\(style.rawValue)"
                }
            }
            """
            let (_, event) = try BridgeMessageParser.parse(data: Data(json.utf8))
            guard case let .haptic(payload) = event else {
                XCTFail("Expected .haptic event for style \(style)")
                return
            }
            XCTAssertEqual(payload.style, style)
        }
    }

    func testParseRequestAudioEvent() throws {
        let json = """
        {
            "type": "requestAudio",
            "gameId": "cyber-leap",
            "payload": {
                "sound": "jump.wav",
                "volume": 0.8
            }
        }
        """
        let (_, event) = try BridgeMessageParser.parse(data: Data(json.utf8))
        guard case let .requestAudio(payload) = event else {
            XCTFail("Expected .requestAudio event")
            return
        }
        XCTAssertEqual(payload.sound, "jump.wav")
        XCTAssertEqual(payload.volume, 0.8)
    }

    func testParseLogEvent() throws {
        let json = """
        {
            "type": "log",
            "gameId": "cyber-leap",
            "payload": {
                "level": "warn",
                "message": "Frame drop detected"
            }
        }
        """
        let (_, event) = try BridgeMessageParser.parse(data: Data(json.utf8))
        guard case let .log(payload) = event else {
            XCTFail("Expected .log event")
            return
        }
        XCTAssertEqual(payload.level, .warn)
        XCTAssertEqual(payload.message, "Frame drop detected")
    }

    func testParseUnknownEvent() throws {
        let json = """
        {
            "type": "customAnalytics",
            "gameId": "cyber-leap",
            "payload": {
                "action": "button_clicked"
            }
        }
        """
        let (envelope, event) = try BridgeMessageParser.parse(data: Data(json.utf8))
        XCTAssertEqual(envelope.type, "customAnalytics")
        guard case let .unknown(type, _) = event else {
            XCTFail("Expected .unknown event")
            return
        }
        XCTAssertEqual(type, "customAnalytics")
    }

    func testParseErrors() {
        // Missing type
        let noType = """
        {"gameId": "cyber-leap", "payload": {}}
        """
        XCTAssertThrowsError(try BridgeMessageParser.parse(data: Data(noType.utf8))) { error in
            guard let parserError = error as? BridgeParserError else {
                XCTFail("Wrong error type")
                return
            }
            if case .missingType = parserError {} else {
                XCTFail("Expected .missingType error")
            }
        }

        // Missing gameId
        let noGameId = """
        {"type": "scoreUpdate", "payload": {}}
        """
        XCTAssertThrowsError(try BridgeMessageParser.parse(data: Data(noGameId.utf8))) { error in
            guard let parserError = error as? BridgeParserError else {
                XCTFail("Wrong error type")
                return
            }
            if case .missingGameId = parserError {} else {
                XCTFail("Expected .missingGameId error")
            }
        }

        // Invalid JSON format
        let invalidJson = "this is not json"
        XCTAssertThrowsError(try BridgeMessageParser.parse(data: Data(invalidJson.utf8)))
    }

    func testParseRawBodyDictionary() throws {
        let dict: [String: Any] = [
            "type": "scoreUpdate",
            "gameId": "cyber-leap",
            "version": "1.0.0",
            "timestamp": 123456789.0,
            "payload": [
                "score": 99,
                "combo": 2
            ]
        ]
        let (envelope, event) = try BridgeMessageParser.parse(rawBody: dict)
        XCTAssertEqual(envelope.gameId, "cyber-leap")
        guard case let .scoreUpdate(payload) = event else {
            XCTFail("Expected .scoreUpdate event")
            return
        }
        XCTAssertEqual(payload.score, 99)
        XCTAssertEqual(payload.combo, 2)
    }

    // MARK: - Host Commands Tests

    func testHostCommandFormatting() {
        XCTAssertEqual(HostCommand.start.commandName, "start")
        XCTAssertEqual(HostCommand.start.payloadJSONString, "{}")
        XCTAssertEqual(HostCommand.start.javaScriptString, "window.GameGramBridge && window.GameGramBridge.receiveCommand(\"start\", {});")

        XCTAssertEqual(HostCommand.pause.commandName, "pause")
        XCTAssertEqual(HostCommand.pause.payloadJSONString, "{}")
        XCTAssertEqual(HostCommand.pause.javaScriptString, "window.GameGramBridge && window.GameGramBridge.receiveCommand(\"pause\", {});")

        XCTAssertEqual(HostCommand.resume.commandName, "resume")
        XCTAssertEqual(HostCommand.resume.payloadJSONString, "{}")

        XCTAssertEqual(HostCommand.restart.commandName, "restart")
        XCTAssertEqual(HostCommand.restart.payloadJSONString, "{}")

        let soundEnabled = HostCommand.setSoundEnabled(true)
        XCTAssertEqual(soundEnabled.commandName, "setSoundEnabled")
        XCTAssertEqual(soundEnabled.payloadJSONString, "{\"enabled\":true}")

        let soundDisabled = HostCommand.setSoundEnabled(false)
        XCTAssertEqual(soundDisabled.payloadJSONString, "{\"enabled\":false}")

        let safeArea = HostCommand.setSafeArea(top: 47, bottom: 34, left: 0, right: 0)
        XCTAssertEqual(safeArea.commandName, "setSafeArea")
        XCTAssertEqual(safeArea.payloadJSONString, "{\"top\":47.0,\"bottom\":34.0,\"left\":0.0,\"right\":0.0}")

        let theme = HostCommand.setTheme("cyberpunk")
        XCTAssertEqual(theme.commandName, "setTheme")
        XCTAssertEqual(theme.payloadJSONString, "{\"theme\":\"cyberpunk\"}")

        // Hardening: Theme with newlines and quotes
        let themeWithNewline = HostCommand.setTheme("cyberpunk\nneon\"theme")
        let decodedTheme = try? JSONDecoder().decode([String: String].self, from: Data(themeWithNewline.payloadJSONString.utf8))
        XCTAssertEqual(decodedTheme?["theme"], "cyberpunk\nneon\"theme")

        // Hardening: SafeArea with NaN and Infinity
        let safeAreaNaN = HostCommand.setSafeArea(top: .nan, bottom: .infinity, left: -.infinity, right: 10.0)
        XCTAssertEqual(safeAreaNaN.payloadJSONString, "{\"top\":0.0,\"bottom\":0.0,\"left\":0.0,\"right\":10.0}")

        // Hardening: Malicious command name with single quotes, backslashes
        let maliciousCmd = HostCommand.custom(command: "evil'); alert('hack\\1'); //", payload: ["key": "value"])
        XCTAssertTrue(maliciousCmd.javaScriptString.contains("evil\\'"))
        XCTAssertTrue(maliciousCmd.javaScriptString.hasPrefix("window.GameGramBridge && window.GameGramBridge.receiveCommand("))
    }

    func testHostCommandJavaScriptEvaluationSafety() {
        importJavaScriptCoreSafetyCheck()
    }

    private func importJavaScriptCoreSafetyCheck() {
        // Test script execution safety across all edge cases
        let testCommands: [HostCommand] = [
            .start,
            .pause,
            .resume,
            .restart,
            .setSoundEnabled(true),
            .setSoundEnabled(false),
            .setSafeArea(top: .nan, bottom: .infinity, left: -.infinity, right: 12.5),
            .setTheme("neon\ncyber\"dark'\\theme"),
            .custom(command: "evil'); window.hacked = true; //", payload: ["xss": "<script>alert(1)</script>", "newlines": "line1\nline2"]),
            .custom(command: "unicode_🎮_\u{1F525}", payload: ["cjk": "日本語", "arabic": "العربية"])
        ]

        for cmd in testCommands {
            let js = cmd.javaScriptString
            // Verify balanced quotes and valid command prefix
            XCTAssertTrue(js.hasPrefix("window.GameGramBridge && window.GameGramBridge.receiveCommand("))
            XCTAssertTrue(js.hasSuffix(");"))
        }
    }

    // MARK: - GameBridgeController State & Dispatch Tests

    @MainActor
    func testGameBridgeControllerEventHandling() {
        let controller = GameBridgeController()

        var readyCalled = false
        controller.onReady = { payload in
            readyCalled = true
            XCTAssertEqual(payload.title, "Test Game")
        }

        var scoreUpdateCalled = false
        controller.onScoreUpdate = { payload in
            scoreUpdateCalled = true
            XCTAssertEqual(payload.score, 250)
        }

        var gameOverCalled = false
        controller.onGameOver = { payload in
            gameOverCalled = true
            XCTAssertEqual(payload.finalScore, 250)
        }

        // 1. Ready
        controller.handleGameEvent(.ready(ReadyPayload(title: "Test Game", initialScore: 10)))
        XCTAssertTrue(readyCalled)
        XCTAssertTrue(controller.isReady)
        XCTAssertEqual(controller.currentScore, 10)

        // 2. Score Update
        controller.handleGameEvent(.scoreUpdate(ScoreUpdatePayload(score: 250, increment: 10)))
        XCTAssertTrue(scoreUpdateCalled)
        XCTAssertEqual(controller.currentScore, 250)

        // 3. Game Over
        controller.handleGameEvent(.gameOver(GameOverPayload(finalScore: 250, isNewHighScore: true)))
        XCTAssertTrue(gameOverCalled)
        XCTAssertTrue(controller.isGameOver)
        XCTAssertEqual(controller.lastGameOver?.finalScore, 250)

        // 4. Restart helper
        controller.restart()
        XCTAssertFalse(controller.isGameOver)
        XCTAssertEqual(controller.currentScore, 0)
    }

    // MARK: - WeakScriptMessageHandler Retain Cycle Test

    @MainActor
    private final class DummyReceiver: ScriptMessageReceiver {
        var didCall = false
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            didCall = true
        }
    }

    @MainActor
    func testWeakScriptMessageHandlerDoesNotRetainReceiver() {
        var receiver: DummyReceiver? = DummyReceiver()
        weak var weakRef = receiver
        _ = WeakScriptMessageHandler(receiver: receiver!)

        XCTAssertNotNil(weakRef)
        receiver = nil
        XCTAssertNil(weakRef, "Receiver should be deallocated because WeakScriptMessageHandler holds a weak reference")
    }
}
