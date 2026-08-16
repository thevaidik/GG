// Location: ios/GameGram/Services/GameGramAPIClient.swift
import Foundation

public enum APIError: Error, LocalizedError {
    case invalidURL
    case invalidResponse
    case httpError(statusCode: Int, data: Data?)
    case decodingError(Error)
    case networkError(Error)

    public var errorDescription: String? {
        switch self {
        case .invalidURL:
            return "The target URL was invalid."
        case .invalidResponse:
            return "Received an invalid or non-HTTP response from server."
        case .httpError(let statusCode, _):
            return "Server responded with HTTP error status \(statusCode)."
        case .decodingError(let error):
            return "Failed to decode response: \(error.localizedDescription)"
        case .networkError(let error):
            return "Network error: \(error.localizedDescription)"
        }
    }
}

public protocol GameGramAPIClientProtocol: Sendable {
    func fetchGames() async throws -> [GameItem]
    func fetchGame(id: String) async throws -> GameItem
    func submitScore(_ submission: ScoreSubmissionRequest) async throws -> ScoreSubmissionResponse
    func fetchLeaderboard(gameId: String, limit: Int) async throws -> LeaderboardResponse
    func checkHealth() async -> Bool
}

public final class GameGramAPIClient: GameGramAPIClientProtocol, @unchecked Sendable {
    public static let shared = GameGramAPIClient()

    public let baseURL: URL
    private let session: URLSession
    private let lock = NSLock()
    private var localScores: [String: [ScoreSubmissionResponse]] = [:]

    public init(baseURL: URL = URL(string: "http://127.0.0.1:8080")!, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.session = session
    }

    public func fetchGames() async throws -> [GameItem] {
        let url = baseURL.appendingPathComponent("api/games")
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.timeoutInterval = 3.0

        let (data, response): (Data, URLResponse)
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw APIError.networkError(error)
        }

        guard let httpResponse = response as? HTTPURLResponse else {
            throw APIError.invalidResponse
        }

        guard (200...299).contains(httpResponse.statusCode) else {
            throw APIError.httpError(statusCode: httpResponse.statusCode, data: data)
        }

        if let gamesList = try? JSONDecoder().decode([GameItem].self, from: data) {
            return gamesList.isEmpty ? GameItem.sampleGames : gamesList
        } else if let gamesResponse = try? JSONDecoder().decode(GamesResponse.self, from: data) {
            return gamesResponse.games.isEmpty ? GameItem.sampleGames : gamesResponse.games
        } else {
            throw APIError.decodingError(
                DecodingError.dataCorrupted(
                    DecodingError.Context(codingPath: [], debugDescription: "Response did not match [GameItem] or GamesResponse")
                )
            )
        }
    }

    public func fetchGame(id: String) async throws -> GameItem {
        let url = baseURL.appendingPathComponent("api/games/\(id)")
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.timeoutInterval = 3.0

        do {
            let (data, response) = try await session.data(for: request)
            guard let httpResponse = response as? HTTPURLResponse,
                  (200...299).contains(httpResponse.statusCode) else {
                return findSampleGame(id: id)
            }
            return try JSONDecoder().decode(GameItem.self, from: data)
        } catch {
            return findSampleGame(id: id)
        }
    }

    public func submitScore(_ submission: ScoreSubmissionRequest) async throws -> ScoreSubmissionResponse {
        let url = baseURL.appendingPathComponent("api/scores")
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.timeoutInterval = 3.0
        request.httpBody = try JSONEncoder().encode(submission)

        do {
            let (data, response) = try await session.data(for: request)
            guard let httpResponse = response as? HTTPURLResponse,
                  (200...299).contains(httpResponse.statusCode) else {
                return recordLocalScore(submission)
            }
            return try JSONDecoder().decode(ScoreSubmissionResponse.self, from: data)
        } catch {
            return recordLocalScore(submission)
        }
    }

    public func fetchLeaderboard(gameId: String, limit: Int = 10) async throws -> LeaderboardResponse {
        var components = URLComponents(url: baseURL.appendingPathComponent("api/leaderboard"), resolvingAgainstBaseURL: true)
        components?.queryItems = [
            URLQueryItem(name: "game_id", value: gameId),
            URLQueryItem(name: "limit", value: String(limit))
        ]

        guard let url = components?.url else {
            return localLeaderboard(gameId: gameId, limit: limit)
        }

        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.timeoutInterval = 3.0

        do {
            let (data, response) = try await session.data(for: request)
            guard let httpResponse = response as? HTTPURLResponse,
                  (200...299).contains(httpResponse.statusCode) else {
                return localLeaderboard(gameId: gameId, limit: limit)
            }
            return try JSONDecoder().decode(LeaderboardResponse.self, from: data)
        } catch {
            return localLeaderboard(gameId: gameId, limit: limit)
        }
    }

    public func checkHealth() async -> Bool {
        let url = baseURL.appendingPathComponent("health")
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.timeoutInterval = 2.0

        do {
            let (_, response) = try await session.data(for: request)
            guard let httpResponse = response as? HTTPURLResponse else { return false }
            return (200...299).contains(httpResponse.statusCode)
        } catch {
            return false
        }
    }

    private func findSampleGame(id: String) -> GameItem {
        return GameItem.sampleGames.first(where: { $0.id == id }) ?? GameItem(
            id: id,
            title: id.capitalized,
            description: "Mini-game",
            entryPoint: "/games/\(id)/index.html",
            isLocal: true
        )
    }

    private func recordLocalScore(_ submission: ScoreSubmissionRequest) -> ScoreSubmissionResponse {
        lock.lock()
        defer { lock.unlock() }

        var list = localScores[submission.gameId] ?? []
        let newEntry = ScoreSubmissionResponse(
            status: "success",
            scoreId: "local_\(UUID().uuidString.prefix(8))",
            gameId: submission.gameId,
            playerId: submission.playerId,
            playerName: submission.playerName,
            score: submission.score,
            rank: 1,
            isHighScore: true,
            submittedAt: ISO8601DateFormatter().string(from: Date())
        )
        list.append(newEntry)
        list.sort { $0.score > $1.score }

        let rank = (list.firstIndex(where: { $0.scoreId == newEntry.scoreId }) ?? 0) + 1
        let isHighScore = rank == 1

        let finalized = ScoreSubmissionResponse(
            status: "success",
            scoreId: newEntry.scoreId,
            gameId: submission.gameId,
            playerId: submission.playerId,
            playerName: submission.playerName,
            score: submission.score,
            rank: rank,
            isHighScore: isHighScore,
            submittedAt: newEntry.submittedAt
        )

        localScores[submission.gameId] = list
        return finalized
    }

    private func localLeaderboard(gameId: String, limit: Int) -> LeaderboardResponse {
        lock.lock()
        defer { lock.unlock() }

        let list = localScores[gameId] ?? []
        let entries = list.prefix(limit).enumerated().map { idx, item in
            LeaderboardEntry(
                rank: idx + 1,
                scoreId: item.scoreId,
                playerId: item.playerId,
                playerName: item.playerName,
                score: item.score,
                submittedAt: item.submittedAt
            )
        }
        return LeaderboardResponse(gameId: gameId, leaderboard: entries, totalEntries: list.count)
    }
}
