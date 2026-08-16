// Location: ios/GameGram/Bridge/BridgeMessages.swift
import Foundation

// MARK: - Standard GameGram Bridge Protocol Models (JS ⇄ Swift)
// Protocol Version: 1.0.0 (matches games/cyber-leap/bridge.js)

/// Top-level envelope for upstream messages from Mini-Game to Native Host
public struct BridgeEnvelope: Codable, Equatable {
    public let type: String
    public let gameId: String
    public let version: String
    public let timestamp: Double
    public let payload: AnyCodableDictionary?

    public init(
        type: String,
        gameId: String,
        version: String = "1.0.0",
        timestamp: Double = Date().timeIntervalSince1970 * 1000,
        payload: AnyCodableDictionary? = nil
    ) {
        self.type = type
        self.gameId = gameId
        self.version = version
        self.timestamp = timestamp
        self.payload = payload
    }
}

// MARK: - Upstream Event Payloads (Game -> Host)

public struct ReadyPayload: Codable, Equatable {
    public let title: String
    public let version: String?
    public let aspectRatio: String?
    public let capabilities: [String]?
    public let initialScore: Int?
    public let metadata: [String: String]?

    public init(
        title: String,
        version: String? = "1.0.0",
        aspectRatio: String? = "9:16",
        capabilities: [String]? = ["score", "haptic", "audio", "pause", "resume", "restart", "safeArea"],
        initialScore: Int? = 0,
        metadata: [String: String]? = nil
    ) {
        self.title = title
        self.version = version
        self.aspectRatio = aspectRatio
        self.capabilities = capabilities
        self.initialScore = initialScore
        self.metadata = metadata
    }
}

public struct ScoreUpdatePayload: Codable, Equatable {
    public let score: Int
    public let increment: Int?
    public let combo: Int?
    public let multiplier: Double?

    public init(score: Int, increment: Int? = nil, combo: Int? = nil, multiplier: Double? = nil) {
        self.score = score
        self.increment = increment
        self.combo = combo
        self.multiplier = multiplier
    }
}

public struct GameOverPayload: Codable, Equatable {
    public let finalScore: Int
    public let highScore: Int?
    public let isNewHighScore: Bool?
    public let durationSeconds: Double?

    public init(
        finalScore: Int,
        highScore: Int? = nil,
        isNewHighScore: Bool? = nil,
        durationSeconds: Double? = nil
    ) {
        self.finalScore = finalScore
        self.highScore = highScore
        self.isNewHighScore = isNewHighScore
        self.durationSeconds = durationSeconds
    }
}

public enum HapticStyle: String, Codable, Equatable {
    case light
    case medium
    case heavy
    case success
    case warning
    case error
    case selection
}

public struct HapticPayload: Codable, Equatable {
    public let style: HapticStyle

    public init(style: HapticStyle) {
        self.style = style
    }
}

public struct RequestAudioPayload: Codable, Equatable {
    public let sound: String
    public let volume: Double?

    public init(sound: String, volume: Double? = 1.0) {
        self.sound = sound
        self.volume = volume
    }
}

public enum LogLevel: String, Codable, Equatable {
    case debug
    case info
    case warn
    case error
}

public struct LogPayload: Codable, Equatable {
    public let level: LogLevel
    public let message: String

    public init(level: LogLevel, message: String) {
        self.level = level
        self.message = message
    }
}

// MARK: - Typed Game Event Enum

public enum GameEvent: Equatable {
    case ready(ReadyPayload)
    case scoreUpdate(ScoreUpdatePayload)
    case gameOver(GameOverPayload)
    case haptic(HapticPayload)
    case requestAudio(RequestAudioPayload)
    case log(LogPayload)
    case unknown(type: String, rawData: Data?)
}

// MARK: - Host Commands (Host -> Game)

public enum HostCommand: Equatable {
    case start
    case pause
    case resume
    case restart
    case setSoundEnabled(Bool)
    case setSafeArea(top: Double, bottom: Double, left: Double, right: Double)
    case setTheme(String)
    case custom(command: String, payload: [String: String])

    public var commandName: String {
        switch self {
        case .start: return "start"
        case .pause: return "pause"
        case .resume: return "resume"
        case .restart: return "restart"
        case .setSoundEnabled: return "setSoundEnabled"
        case .setSafeArea: return "setSafeArea"
        case .setTheme: return "setTheme"
        case .custom(let cmd, _): return cmd
        }
    }

    public var payloadJSONString: String {
        switch self {
        case .start, .pause, .resume, .restart:
            return "{}"
        case .setSoundEnabled(let enabled):
            return "{\"enabled\":\(enabled ? "true" : "false")}"
        case .setSafeArea(let top, let bottom, let left, let right):
            let t = top.isFinite ? top : 0.0
            let b = bottom.isFinite ? bottom : 0.0
            let l = left.isFinite ? left : 0.0
            let r = right.isFinite ? right : 0.0
            return "{\"top\":\(t),\"bottom\":\(b),\"left\":\(l),\"right\":\(r)}"
        case .setTheme(let theme):
            if let data = try? JSONEncoder().encode(["theme": theme]),
               let str = String(data: data, encoding: .utf8) {
                return str
            }
            return "{\"theme\":\"\"}"
        case .custom(_, let payload):
            if let data = try? JSONEncoder().encode(payload),
               let str = String(data: data, encoding: .utf8) {
                return str
            }
            return "{}"
        }
    }

    public var javaScriptString: String {
        let cmdJSON: String
        if let data = try? JSONEncoder().encode(commandName),
           let str = String(data: data, encoding: .utf8) {
            cmdJSON = str
        } else {
            cmdJSON = "\"\""
        }
        return "window.GameGramBridge && window.GameGramBridge.receiveCommand(\(cmdJSON), \(payloadJSONString));"
    }
}

// MARK: - AnyCodable Dictionary Helper

public struct AnyCodableDictionary: Codable, Equatable {
    public let storage: [String: String]

    public init(storage: [String: String] = [:]) {
        self.storage = storage
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if let dict = try? container.decode([String: String].self) {
            self.storage = dict
        } else {
            self.storage = [:]
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(storage)
    }
}

// MARK: - Bridge Message Parser

public enum BridgeParserError: Error, LocalizedError {
    case invalidMessageFormat
    case missingType
    case missingGameId
    case decodingFailed(String)

    public var errorDescription: String? {
        switch self {
        case .invalidMessageFormat:
            return "Message body is not a valid JSON dictionary or string"
        case .missingType:
            return "Message envelope is missing required 'type' field"
        case .missingGameId:
            return "Message envelope is missing required 'gameId' field"
        case .decodingFailed(let reason):
            return "Failed to decode payload: \(reason)"
        }
    }
}

public struct BridgeMessageParser {
    private static let decoder = JSONDecoder()

    public static func parse(rawBody: Any) throws -> (envelope: BridgeEnvelope, event: GameEvent) {
        let data: Data
        if let dict = rawBody as? [String: Any] {
            guard JSONSerialization.isValidJSONObject(dict) else {
                throw BridgeParserError.invalidMessageFormat
            }
            data = try JSONSerialization.data(withJSONObject: dict, options: [])
        } else if let str = rawBody as? String {
            guard let strData = str.data(using: .utf8) else {
                throw BridgeParserError.invalidMessageFormat
            }
            data = strData
        } else if let rawData = rawBody as? Data {
            data = rawData
        } else {
            throw BridgeParserError.invalidMessageFormat
        }

        return try parse(data: data)
    }

    public static func parse(data: Data) throws -> (envelope: BridgeEnvelope, event: GameEvent) {
        guard let jsonObject = try? JSONSerialization.jsonObject(with: data, options: []) as? [String: Any] else {
            throw BridgeParserError.invalidMessageFormat
        }

        guard let type = jsonObject["type"] as? String, !type.isEmpty else {
            throw BridgeParserError.missingType
        }

        guard let gameId = jsonObject["gameId"] as? String, !gameId.isEmpty else {
            throw BridgeParserError.missingGameId
        }

        let version = jsonObject["version"] as? String ?? "1.0.0"
        let timestamp = (jsonObject["timestamp"] as? NSNumber)?.doubleValue ?? Date().timeIntervalSince1970 * 1000

        let envelope = BridgeEnvelope(
            type: type,
            gameId: gameId,
            version: version,
            timestamp: timestamp,
            payload: nil
        )

        let payloadData: Data
        if let payloadDict = jsonObject["payload"] as? [String: Any] {
            payloadData = (try? JSONSerialization.data(withJSONObject: payloadDict, options: [])) ?? Data()
        } else {
            payloadData = Data("{}".utf8)
        }

        let event: GameEvent
        switch type {
        case "ready":
            if let ready = try? decoder.decode(ReadyPayload.self, from: payloadData) {
                event = .ready(ready)
            } else {
                let title = (jsonObject["payload"] as? [String: Any])?["title"] as? String ?? gameId
                event = .ready(ReadyPayload(title: title))
            }
        case "scoreUpdate":
            let scoreUpdate = try decoder.decode(ScoreUpdatePayload.self, from: payloadData)
            event = .scoreUpdate(scoreUpdate)
        case "gameOver":
            let gameOver = try decoder.decode(GameOverPayload.self, from: payloadData)
            event = .gameOver(gameOver)
        case "haptic":
            let haptic = try decoder.decode(HapticPayload.self, from: payloadData)
            event = .haptic(haptic)
        case "requestAudio":
            let audio = try decoder.decode(RequestAudioPayload.self, from: payloadData)
            event = .requestAudio(audio)
        case "log":
            let log = try decoder.decode(LogPayload.self, from: payloadData)
            event = .log(log)
        default:
            event = .unknown(type: type, rawData: payloadData)
        }

        return (envelope, event)
    }
}
