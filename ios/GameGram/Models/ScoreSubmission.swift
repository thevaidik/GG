// Location: ios/GameGram/Models/ScoreSubmission.swift
import Foundation

public struct ScoreSubmissionRequest: Codable, Sendable, Equatable {
    public let gameId: String
    public let playerId: String
    public let playerName: String
    public let score: Int
    public let metadata: [String: String]?
    public let sessionId: String?

    enum CodingKeys: String, CodingKey {
        case gameId = "game_id"
        case altGameId = "gameId"
        case playerId = "player_id"
        case altPlayerId = "playerId"
        case playerName = "player_name"
        case altPlayerName = "playerName"
        case score
        case metadata
        case sessionId = "session_id"
        case altSessionId = "sessionId"
    }

    public init(
        gameId: String,
        playerId: String = "usr_ios_player",
        playerName: String = "iOS Player",
        score: Int,
        metadata: [String: String]? = nil,
        sessionId: String? = nil
    ) {
        self.gameId = gameId
        self.playerId = playerId
        self.playerName = playerName
        self.score = score
        self.metadata = metadata
        self.sessionId = sessionId
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(gameId, forKey: .gameId)
        try container.encode(playerId, forKey: .playerId)
        try container.encode(playerName, forKey: .playerName)
        try container.encode(score, forKey: .score)
        try container.encodeIfPresent(metadata, forKey: .metadata)
        try container.encodeIfPresent(sessionId, forKey: .sessionId)
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        if let g = try container.decodeIfPresent(String.self, forKey: .gameId) {
            self.gameId = g
        } else {
            self.gameId = try container.decode(String.self, forKey: .altGameId)
        }

        if let p = try container.decodeIfPresent(String.self, forKey: .playerId) {
            self.playerId = p
        } else {
            self.playerId = try container.decode(String.self, forKey: .altPlayerId)
        }

        if let n = try container.decodeIfPresent(String.self, forKey: .playerName) {
            self.playerName = n
        } else {
            self.playerName = try container.decodeIfPresent(String.self, forKey: .altPlayerName) ?? "iOS Player"
        }

        self.score = try container.decode(Int.self, forKey: .score)
        self.metadata = try container.decodeIfPresent([String: String].self, forKey: .metadata)

        if let s = try container.decodeIfPresent(String.self, forKey: .sessionId) {
            self.sessionId = s
        } else {
            self.sessionId = try container.decodeIfPresent(String.self, forKey: .altSessionId)
        }
    }
}

public struct ScoreSubmissionResponse: Codable, Sendable, Equatable {
    public let status: String
    public let scoreId: String?
    public let gameId: String
    public let playerId: String
    public let playerName: String
    public let score: Int
    public let rank: Int
    public let isHighScore: Bool
    public let submittedAt: String?

    enum CodingKeys: String, CodingKey {
        case status
        case scoreId = "score_id"
        case altScoreId = "scoreId"
        case gameId = "game_id"
        case altGameId = "gameId"
        case playerId = "player_id"
        case altPlayerId = "playerId"
        case playerName = "player_name"
        case altPlayerName = "playerName"
        case score
        case rank
        case isHighScore = "is_high_score"
        case altIsHighScore = "isHighScore"
        case submittedAt = "submitted_at"
        case altSubmittedAt = "submittedAt"
    }

    public init(
        status: String = "success",
        scoreId: String? = nil,
        gameId: String,
        playerId: String,
        playerName: String,
        score: Int,
        rank: Int = 1,
        isHighScore: Bool = false,
        submittedAt: String? = nil
    ) {
        self.status = status
        self.scoreId = scoreId
        self.gameId = gameId
        self.playerId = playerId
        self.playerName = playerName
        self.score = score
        self.rank = rank
        self.isHighScore = isHighScore
        self.submittedAt = submittedAt
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(status, forKey: .status)
        try container.encodeIfPresent(scoreId, forKey: .scoreId)
        try container.encode(gameId, forKey: .gameId)
        try container.encode(playerId, forKey: .playerId)
        try container.encode(playerName, forKey: .playerName)
        try container.encode(score, forKey: .score)
        try container.encode(rank, forKey: .rank)
        try container.encode(isHighScore, forKey: .isHighScore)
        try container.encodeIfPresent(submittedAt, forKey: .submittedAt)
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.status = try container.decodeIfPresent(String.self, forKey: .status) ?? "success"

        if let sid = try container.decodeIfPresent(String.self, forKey: .scoreId) {
            self.scoreId = sid
        } else {
            self.scoreId = try container.decodeIfPresent(String.self, forKey: .altScoreId)
        }

        if let g = try container.decodeIfPresent(String.self, forKey: .gameId) {
            self.gameId = g
        } else {
            self.gameId = try container.decode(String.self, forKey: .altGameId)
        }

        if let p = try container.decodeIfPresent(String.self, forKey: .playerId) {
            self.playerId = p
        } else {
            self.playerId = try container.decode(String.self, forKey: .altPlayerId)
        }

        if let n = try container.decodeIfPresent(String.self, forKey: .playerName) {
            self.playerName = n
        } else {
            self.playerName = try container.decodeIfPresent(String.self, forKey: .altPlayerName) ?? "Player"
        }

        self.score = try container.decode(Int.self, forKey: .score)
        self.rank = try container.decodeIfPresent(Int.self, forKey: .rank) ?? 1

        if let ihs = try container.decodeIfPresent(Bool.self, forKey: .isHighScore) {
            self.isHighScore = ihs
        } else {
            self.isHighScore = try container.decodeIfPresent(Bool.self, forKey: .altIsHighScore) ?? false
        }

        if let sa = try container.decodeIfPresent(String.self, forKey: .submittedAt) {
            self.submittedAt = sa
        } else {
            self.submittedAt = try container.decodeIfPresent(String.self, forKey: .altSubmittedAt)
        }
    }
}

public struct LeaderboardEntry: Codable, Identifiable, Hashable, Sendable {
    public var id: String { scoreId ?? "\(rank)-\(playerId)" }
    public let rank: Int
    public let scoreId: String?
    public let playerId: String
    public let playerName: String
    public let score: Int
    public let submittedAt: String?

    enum CodingKeys: String, CodingKey {
        case rank
        case scoreId = "score_id"
        case altScoreId = "scoreId"
        case playerId = "player_id"
        case altPlayerId = "playerId"
        case playerName = "player_name"
        case altPlayerName = "playerName"
        case score
        case submittedAt = "submitted_at"
        case altSubmittedAt = "submittedAt"
    }

    public init(
        rank: Int,
        scoreId: String? = nil,
        playerId: String,
        playerName: String,
        score: Int,
        submittedAt: String? = nil
    ) {
        self.rank = rank
        self.scoreId = scoreId
        self.playerId = playerId
        self.playerName = playerName
        self.score = score
        self.submittedAt = submittedAt
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(rank, forKey: .rank)
        try container.encodeIfPresent(scoreId, forKey: .scoreId)
        try container.encode(playerId, forKey: .playerId)
        try container.encode(playerName, forKey: .playerName)
        try container.encode(score, forKey: .score)
        try container.encodeIfPresent(submittedAt, forKey: .submittedAt)
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.rank = try container.decode(Int.self, forKey: .rank)

        if let sid = try container.decodeIfPresent(String.self, forKey: .scoreId) {
            self.scoreId = sid
        } else {
            self.scoreId = try container.decodeIfPresent(String.self, forKey: .altScoreId)
        }

        if let p = try container.decodeIfPresent(String.self, forKey: .playerId) {
            self.playerId = p
        } else {
            self.playerId = try container.decode(String.self, forKey: .altPlayerId)
        }

        if let n = try container.decodeIfPresent(String.self, forKey: .playerName) {
            self.playerName = n
        } else {
            self.playerName = try container.decodeIfPresent(String.self, forKey: .altPlayerName) ?? "Player"
        }

        self.score = try container.decode(Int.self, forKey: .score)

        if let sa = try container.decodeIfPresent(String.self, forKey: .submittedAt) {
            self.submittedAt = sa
        } else {
            self.submittedAt = try container.decodeIfPresent(String.self, forKey: .altSubmittedAt)
        }
    }
}

public struct LeaderboardResponse: Codable, Sendable, Equatable {
    public let gameId: String
    public let leaderboard: [LeaderboardEntry]
    public let totalEntries: Int?

    enum CodingKeys: String, CodingKey {
        case gameId = "game_id"
        case altGameId = "gameId"
        case leaderboard
        case totalEntries = "total_entries"
        case altTotalEntries = "totalEntries"
    }

    public init(gameId: String, leaderboard: [LeaderboardEntry], totalEntries: Int? = nil) {
        self.gameId = gameId
        self.leaderboard = leaderboard
        self.totalEntries = totalEntries ?? leaderboard.count
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(gameId, forKey: .gameId)
        try container.encode(leaderboard, forKey: .leaderboard)
        try container.encodeIfPresent(totalEntries, forKey: .totalEntries)
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        if let g = try container.decodeIfPresent(String.self, forKey: .gameId) {
            self.gameId = g
        } else {
            self.gameId = try container.decode(String.self, forKey: .altGameId)
        }

        self.leaderboard = try container.decodeIfPresent([LeaderboardEntry].self, forKey: .leaderboard) ?? []

        if let te = try container.decodeIfPresent(Int.self, forKey: .totalEntries) {
            self.totalEntries = te
        } else if let altTe = try container.decodeIfPresent(Int.self, forKey: .altTotalEntries) {
            self.totalEntries = altTe
        } else {
            self.totalEntries = self.leaderboard.count
        }
    }
}

public struct GameOverData: Identifiable, Sendable, Equatable {
    public var id: String { "\(gameId)-\(score)-\(timestamp)" }
    public let gameId: String
    public let score: Int
    public let highScore: Int
    public let isNewHighScore: Bool
    public let rank: Int?
    public let durationSeconds: Int?
    public let timestamp: TimeInterval

    public init(
        gameId: String,
        score: Int,
        highScore: Int,
        isNewHighScore: Bool = false,
        rank: Int? = nil,
        durationSeconds: Int? = nil,
        timestamp: TimeInterval = Date().timeIntervalSince1970
    ) {
        self.gameId = gameId
        self.score = score
        self.highScore = highScore
        self.isNewHighScore = isNewHighScore
        self.rank = rank
        self.durationSeconds = durationSeconds
        self.timestamp = timestamp
    }
}
